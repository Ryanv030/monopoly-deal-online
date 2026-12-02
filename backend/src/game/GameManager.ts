import { PrismaClient } from '@prisma/client';
import { Server } from 'socket.io';
import {
  Player,
  PlayerGameView,
  PlayCardData,
  AnyCard,
  PropertySet,
  PropertyColor,
  ActionResponse,
} from '../../../shared/types';
import { createDeck } from '../../../shared/cards';
import { isEdition, localiseDeck } from '../../../shared/edition';
import type { Edition } from '../../../shared/edition';
import { GameEngine } from './GameEngine';
import { knownAliases, nameKey, pastRecord, tableKey } from './tally';
import { pastWins } from './history';

// How long a player has to be gone before the others may move on without them
const SKIP_GRACE_MS = Number(process.env.SKIP_GRACE_MS ?? 15000);
const DAY_MS = 24 * 60 * 60 * 1000;
// The database change that added the running score
const SCORE_MIGRATION = '20261130000000_add_game_results';
// A win saved as it happened is saved within moments of the move that won it
const SAME_WIN_MS = 5000;
// How long swapping the old server for the one with the score could have taken
const SWAP_MS = 2 * 60 * 1000;

export class GameManager {
  private prisma: PrismaClient;
  private io: Server;
  private gameEngines: Map<string, GameEngine> = new Map();
  private engineLoads: Map<string, Promise<GameEngine>> = new Map();
  private socketToRoom: Map<string, string> = new Map();
  private socketToPlayer: Map<string, string> = new Map();
  private roomLocks: Map<string, Promise<unknown>> = new Map();
  // When each disconnected player dropped. Players with no entry dropped
  // before this server started.
  private disconnectedAt: Map<string, number> = new Map();
  private startedAt = Date.now();
  // Games won so far by each name, for each group of players that was looked
  // up. Emptied whenever a game is won, so it never shows an old score.
  private scores: Map<string, Promise<Map<string, number>>> = new Map();
  // After a game ends, the players in each room who have asked to play again
  private playAgainVotes: Map<string, Set<string>> = new Map();

  constructor(prisma: PrismaClient, io: Server) {
    this.prisma = prisma;
    this.io = io;
  }
  
  /**
   * Runs one piece of game work at a time per room. Every move reads and then
   * rewrites whole hands, banks and property areas, so two moves running at
   * once could overwrite each other.
   */
  async runExclusive<T>(roomCode: string, work: () => Promise<T>): Promise<T> {
    const previous = this.roomLocks.get(roomCode) ?? Promise.resolve();
    const next = previous.then(work, work);
    const tail = next.catch(() => undefined);
    this.roomLocks.set(roomCode, tail);
    // Forget the room once nothing else is queued behind this work
    tail.then(() => {
      if (this.roomLocks.get(roomCode) === tail) this.roomLocks.delete(roomCode);
    });
    return next;
  }

  /**
   * Deletes games nobody is at any more, with everything in them, so the
   * database doesn't keep growing. A lobby or finished game goes after a day
   * without changes; a game in progress after a week. Games with anyone
   * connected are always kept. Returns how many were deleted.
   */
  async deleteOldGames(now = Date.now()): Promise<number> {
    const before = (ms: number) => new Date(now - ms);
    const nobodyHere = { players: { none: { connectionStatus: 'CONNECTED' as const } } };
    const old = await this.prisma.game.findMany({
      where: {
        ...nobodyHere,
        OR: [
          { status: { in: ['WAITING', 'COMPLETED', 'ABANDONED'] }, updatedAt: { lt: before(DAY_MS) } },
          { status: 'IN_PROGRESS', updatedAt: { lt: before(7 * DAY_MS) } },
        ],
      },
      select: { id: true, roomCode: true },
      take: 500,
    });

    let deleted = 0;
    for (const game of old) {
      await this.runExclusive(game.roomCode, async () => {
        // Check again inside the lock, in case someone came back in the meantime
        const result = await this.prisma.game.deleteMany({ where: { id: game.id, ...nobodyHere } });
        if (result.count > 0) {
          deleted++;
          this.gameEngines.delete(game.roomCode);
          this.playAgainVotes.delete(game.roomCode);
        }
      });
    }

    for (const [playerId, at] of this.disconnectedAt) {
      if (now - at > 7 * DAY_MS) this.disconnectedAt.delete(playerId);
    }
    this.scores.clear();
    return deleted;
  }

  /**
   * How many games each player at the table has won against this same group,
   * by player id. The group is recognised by its names, so the score carries
   * over to a new room. Nothing is returned when it can't be worked out; the
   * game goes on without it.
   */
  private async winsFor(players: { id: string; name: string }[]): Promise<Record<string, number> | undefined> {
    const key = tableKey(players.map(p => p.name));
    if (!key) return undefined;

    let score = this.scores.get(key);
    if (!score) {
      score = this.prisma.gameResult
        .groupBy({ by: ['winnerKey'], where: { tableKey: key }, _count: { _all: true } })
        .then(rows => new Map(rows.map(row => [row.winnerKey, row._count._all])));
      this.scores.set(key, score);
    }

    try {
      const wins = await score;
      return Object.fromEntries(players.map(p => [p.id, wins.get(nameKey(p.name)) ?? 0]));
    } catch (error) {
      if (this.scores.get(key) === score) this.scores.delete(key);
      console.error('Could not load the score:', error);
      return undefined;
    }
  }

  /**
   * Moves wins saved under a nickname to the player's name, after
   * PLAYER_ALIASES has been set or changed. Returns how many wins moved.
   */
  async mergeAliasedScores(): Promise<number> {
    if (knownAliases().size === 0) return 0;
    const saved = await this.prisma.gameResult.groupBy({ by: ['tableKey', 'winnerKey'] });
    let moved = 0;
    for (const row of saved) {
      // Null when the nickname and the name sat at the same table: those stay as they are
      const table = tableKey(row.tableKey.split('\n'));
      const winner = nameKey(row.winnerKey);
      if (!table || (table === row.tableKey && winner === row.winnerKey)) continue;
      const changed = await this.prisma.gameResult.updateMany({
        where: { tableKey: row.tableKey, winnerKey: row.winnerKey },
        data: { tableKey: table, winnerKey: winner },
      });
      moved += changed.count;
    }
    if (moved > 0) this.scores.clear();
    return moved;
  }

  /**
   * Adds the wins from before the running score existed, for rooms that are
   * still saved: they are worked out from each room's moves. Safe to run at
   * every start, as a win is only ever added once. It finds nothing once the
   * rooms from before the score are gone, and can be deleted then.
   * Returns how many wins were added.
   */
  async restorePastWins(): Promise<number> {
    const applied = await this.prisma.$queryRaw<{ finished_at: Date | null }[]>`
      SELECT finished_at FROM "_prisma_migrations" WHERE migration_name = ${SCORE_MIGRATION}`;
    const scoreStart = applied[0]?.finished_at;
    if (!scoreStart) return 0;

    const rooms = await this.prisma.game.findMany({
      where: { createdAt: { lt: scoreStart }, status: { not: 'WAITING' } },
      select: {
        id: true,
        roomCode: true,
        status: true,
        winnerId: true,
        turnNumber: true,
        cardsDrawnThisTurn: true,
        players: { select: { id: true, name: true } },
        actions: {
          select: { playerId: true, actionType: true, payload: true, timestamp: true },
          orderBy: [{ timestamp: 'asc' }, { id: 'asc' }],
        },
      },
    });

    const found: { id: string; tableKey: string; winnerKey: string; finishedAt: Date; room: string; number: number }[] = [];
    for (const room of rooms) {
      const key = tableKey(room.players.map(p => p.name));
      if (!key) continue;
      const freshDeal = room.status === 'IN_PROGRESS' && room.turnNumber === 1 && !room.cardsDrawnThisTurn;
      for (const win of pastWins(room.actions, { winnerId: room.winnerId, freshDeal })) {
        const winner = room.players.find(p => p.id === win.winnerId);
        // Wins since the score began were saved as they happened, apart from
        // any in the moments the server was being swapped over
        if (!winner || win.finishedAt.getTime() > scoreStart.getTime() + SWAP_MS) continue;
        found.push({
          id: `past_${room.id}_${win.number}`,
          tableKey: key,
          winnerKey: nameKey(winner.name),
          finishedAt: win.finishedAt,
          room: room.roomCode,
          number: win.number,
        });
      }
    }
    if (found.length === 0) return 0;

    // Leave out any that are already in the score
    const saved = await this.prisma.gameResult.findMany({
      where: { tableKey: { in: [...new Set(found.map(w => w.tableKey))] } },
      select: { id: true, tableKey: true, finishedAt: true },
    });
    const restored = new Set(saved.map(row => row.id));
    // A win saved as it happened answers for one game: the one whose last
    // move came just before it
    const counted = new Set<string>();
    for (const row of saved) {
      if (row.id.startsWith('past_')) continue;
      let closest: { id: string; gap: number } | null = null;
      for (const win of found) {
        const gap = row.finishedAt.getTime() - win.finishedAt.getTime();
        if (win.tableKey !== row.tableKey || counted.has(win.id) || gap < -1000 || gap > SAME_WIN_MS) continue;
        if (!closest || Math.abs(gap) < Math.abs(closest.gap)) closest = { id: win.id, gap };
      }
      if (closest) counted.add(closest.id);
    }
    const missing = found.filter(win => !restored.has(win.id) && !counted.has(win.id));
    if (missing.length === 0) return 0;

    const added = await this.prisma.gameResult.createMany({
      data: missing.map(({ id, tableKey, winnerKey, finishedAt }) => ({ id, tableKey, winnerKey, finishedAt })),
      skipDuplicates: true,
    });
    for (const win of missing) {
      console.log(`Past win: room ${win.room} game ${win.number}, ${win.finishedAt.toISOString()}, ` +
        `[${win.tableKey.replace(/\n/g, ' + ')}] won by ${win.winnerKey}`);
    }
    this.scores.clear();
    return added.count;
  }

  /**
   * Adds the games and wins from before each account was signed in to its
   * record, once per account. The old wins are saved under player names, so
   * the account's names and tables come from the games it has played signed
   * in. Accounts that haven't finished a game signed in yet wait for one.
   * Returns how many accounts were updated.
   */
  async countPastWinsForAccounts(): Promise<number> {
    const users = await this.prisma.user.findMany({
      where: { pastWinsCountedAt: null, players: { some: {} } },
      select: {
        id: true,
        createdAt: true,
        pastGamesAdded: true,
        pastWinsAdded: true,
        players: { select: { name: true, game: { select: { players: { select: { name: true } } } } } },
      },
    });

    let updated = 0;
    for (const user of users) {
      const names = [...new Set(user.players.map(p => nameKey(p.name)))];
      const tables = [...new Set(user.players
        .map(p => tableKey(p.game.players.map(other => other.name)))
        .filter((key): key is string => !!key))];
      const results = await this.prisma.gameResult.findMany({
        where: { tableKey: { in: tables }, finishedAt: { lt: user.createdAt } },
        select: { id: true, tableKey: true, winnerKey: true, finishedAt: true },
      });
      const { played, wonIds } = pastRecord({ createdAt: user.createdAt, names, tables }, results);

      // Only the first run for an account adds anything
      const done = await this.prisma.$transaction(async tx => {
        const claimed = await tx.user.updateMany({
          where: { id: user.id, pastWinsCountedAt: null },
          // Replaces what an earlier run added, if any
          data: {
            pastWinsCountedAt: new Date(),
            gamesPlayed: { increment: played - user.pastGamesAdded },
            gamesWon: { increment: wonIds.length - user.pastWinsAdded },
            pastGamesAdded: played,
            pastWinsAdded: wonIds.length,
          },
        });
        if (claimed.count === 0) return false;
        if (wonIds.length > 0) {
          await tx.gameResult.updateMany({
            where: { id: { in: wonIds }, winnerUserId: null },
            data: { winnerUserId: user.id },
          });
        }
        return true;
      });
      if (!done) continue;
      updated++;
      console.log(`Account ${user.id} (${names.join(', ')}): added ${wonIds.length} past wins in ${played} past games`);
    }
    return updated;
  }

  /**
   * The engine for a room. Engines live in memory, so after a server restart
   * the engine for a game in progress is made again here.
   */
  private async getEngine(roomCode: string): Promise<GameEngine> {
    const existing = this.gameEngines.get(roomCode);
    if (existing) return existing;

    // Several requests can arrive at once after a restart; they must all end
    // up with the same engine.
    let loading = this.engineLoads.get(roomCode);
    if (!loading) {
      loading = this.loadEngine(roomCode).finally(() => this.engineLoads.delete(roomCode));
      this.engineLoads.set(roomCode, loading);
    }
    return loading;
  }

  private async loadEngine(roomCode: string): Promise<GameEngine> {
    const game = await this.prisma.game.findUnique({ where: { roomCode } });
    if (!game || game.status === 'WAITING') {
      throw new Error('Game engine not found');
    }

    // Pick up any payments and steals that were waiting when the server stopped
    const engine = new GameEngine(game.id, this.prisma, editionOf(game));
    await engine.restore();
    this.gameEngines.set(roomCode, engine);
    return engine;
  }

  private async engineFor(socketId: string) {
    const playerId = this.socketToPlayer.get(socketId);
    const roomCode = this.socketToRoom.get(socketId);

    if (!playerId || !roomCode) {
      throw new Error('Player not found');
    }

    return { playerId, roomCode, engine: await this.getEngine(roomCode) };
  }

  private async resolveUser(userId?: string | null): Promise<{ userId: string | null; avatarUrl: string | null }> {
    if (!userId) return { userId: null, avatarUrl: null };
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, avatarUrl: true },
    });
    return user ? { userId: user.id, avatarUrl: user.avatarUrl } : { userId: null, avatarUrl: null };
  }

  async createRoom(socketId: string, playerName: string, userId?: string | null) {
    const roomCode = this.generateRoomCode();
    const account = await this.resolveUser(userId);
    
    const game = await this.prisma.game.create({
      data: {
        roomCode,
        status: 'WAITING',
      },
    });
    
    const player = await this.prisma.player.create({
      data: {
        gameId: game.id,
        userId: account.userId,
        avatarUrl: account.avatarUrl,
        socketId,
        name: playerName,
        position: 0,
        isHost: true,
      },
    });
    
    await this.prisma.playerHand.create({
      data: {
        playerId: player.id,
        cards: [],
      },
    });
    
    await this.prisma.playerBank.create({
      data: {
        playerId: player.id,
        cards: [],
        total: 0,
      },
    });
    
    await this.prisma.playerProperties.create({
      data: {
        playerId: player.id,
        propertySets: [],
      },
    });
    
    this.socketToRoom.set(socketId, roomCode);
    this.socketToPlayer.set(socketId, player.id);
    
    return { roomCode, playerId: player.id };
  }
  
  async joinRoom(socketId: string, roomCode: string, playerName: string, userId?: string | null) {
    const game = await this.prisma.game.findUnique({
      where: { roomCode },
      include: { players: { orderBy: { position: 'asc' } } },
    });
    
    if (!game) {
      throw new Error('Room not found');
    }
    
    if (game.status !== 'WAITING') {
      throw new Error('Game already in progress');
    }
    
    if (game.players.length >= 5) {
      throw new Error('Room is full');
    }
    
    // Check if a player with this socket is already in the game
    const existingPlayer = game.players.find(p => p.socketId === socketId);
    if (existingPlayer) {
      console.log(`Player already in room with socket ${socketId}, returning existing player`);
      return this.playerToClientFormat(existingPlayer, game.currentPlayerId);
    }
    
    // Check if a player with this name already exists in the room
    const duplicateName = game.players.find(p => p.name === playerName);
    if (duplicateName) {
      throw new Error(`Player "${playerName}" already exists in this room`);
    }

    const account = await this.resolveUser(userId);
    
    const player = await this.prisma.player.create({
      data: {
        gameId: game.id,
        userId: account.userId,
        avatarUrl: account.avatarUrl,
        socketId,
        name: playerName,
        position: game.players.length,
        isHost: false,
      },
    });
    
    await this.prisma.playerHand.create({
      data: {
        playerId: player.id,
        cards: [],
      },
    });
    
    await this.prisma.playerBank.create({
      data: {
        playerId: player.id,
        cards: [],
        total: 0,
      },
    });
    
    await this.prisma.playerProperties.create({
      data: {
        playerId: player.id,
        propertySets: [],
      },
    });
    
    this.socketToRoom.set(socketId, roomCode);
    this.socketToPlayer.set(socketId, player.id);
    
    return this.playerToClientFormat(player, game.currentPlayerId);
  }
  
  async startGame(roomCode: string, socketId: string) {
    const game = await this.prisma.game.findUnique({
      where: { roomCode },
      include: { players: { orderBy: { position: 'asc' } } },
    });
    
    if (!game) {
      throw new Error('Game not found');
    }

    if (game.status !== 'WAITING') {
      throw new Error('Game has already started');
    }

    const starterId = this.socketToPlayer.get(socketId);
    const starter = game.players.find(p => p.id === starterId);
    if (!starter?.isHost) {
      throw new Error('Only the host can start the game');
    }
    
    if (game.players.length < 2) {
      throw new Error('Need at least 2 players to start');
    }

    await this.dealNewGame(roomCode, game);
  }

  /**
   * A player asks to play again. A finished game starts again in the same
   * room, with the same players and a fresh deck, once every player at the
   * table has asked. Returns true when the new game was dealt.
   */
  async playAgain(roomCode: string, socketId: string): Promise<boolean> {
    const game = await this.prisma.game.findUnique({
      where: { roomCode },
      include: { players: { orderBy: { position: 'asc' } } },
    });
    if (!game) {
      throw new Error('Game not found');
    }
    if (game.status !== 'COMPLETED') {
      throw new Error('This game is still going');
    }
    const playerId = this.socketToPlayer.get(socketId);
    if (!playerId || !game.players.some(p => p.id === playerId)) {
      throw new Error('You are not in this game');
    }

    const votes = this.playAgainVotes.get(roomCode) ?? new Set<string>();
    votes.add(playerId);
    this.playAgainVotes.set(roomCode, votes);
    if (!game.players.every(p => votes.has(p.id))) return false;
    this.playAgainVotes.delete(roomCode);

    // Clear the table from the last game
    for (const player of game.players) {
      await this.prisma.playerHand.update({ where: { playerId: player.id }, data: { cards: [] as any } });
      await this.prisma.playerBank.update({ where: { playerId: player.id }, data: { cards: [] as any, total: 0 } });
      await this.prisma.playerProperties.update({ where: { playerId: player.id }, data: { propertySets: [] as any } });
    }
    await this.prisma.gameState.deleteMany({ where: { gameId: game.id } });
    await this.prisma.game.update({ where: { id: game.id }, data: { winnerId: null } });
    this.gameEngines.delete(roomCode);

    await this.dealNewGame(roomCode, game);
    return true;
  }

  /** The host picks which country's cards to play with, before the game starts. */
  async setEdition(roomCode: string, socketId: string, edition: unknown) {
    if (!isEdition(edition)) {
      throw new Error('Pick US or UK cards');
    }
    const game = await this.prisma.game.findUnique({
      where: { roomCode },
      include: { players: true },
    });
    if (!game) {
      throw new Error('Game not found');
    }
    const player = game.players.find(p => p.id === this.socketToPlayer.get(socketId));
    if (!player?.isHost) {
      throw new Error('Only the host can choose the cards');
    }
    if (game.status !== 'WAITING') {
      throw new Error('The cards can only be changed before the game starts');
    }
    await this.prisma.game.update({ where: { id: game.id }, data: { edition } });
  }

  private async dealNewGame(roomCode: string, game: { id: string; edition?: string | null; players: { id: string }[] }) {
    // Create and shuffle deck, named for the edition
    const deck = localiseDeck(createDeck(), editionOf(game));
    
    // Deal 5 cards to each player
    const hands: Map<string, AnyCard[]> = new Map();
    for (const player of game.players) {
      hands.set(player.id, deck.splice(0, 5));
    }
    
    // Save initial hands
    for (const [playerId, cards] of hands) {
      await this.prisma.playerHand.update({
        where: { playerId },
        data: { cards: cards as any },
      });
    }
    
    // Who goes first is drawn at random; play then goes round in seat order
    const firstPlayer = game.players[Math.floor(Math.random() * game.players.length)];
    
    // Update game state
    await this.prisma.game.update({
      where: { id: game.id },
      data: {
        status: 'IN_PROGRESS',
        currentPlayerId: firstPlayer.id,
        turnNumber: 1,
        actionsLeft: 3,
        cardsDrawnThisTurn: false,
      },
    });
    
    // Create game state with remaining deck
    await this.prisma.gameState.create({
      data: {
        gameId: game.id,
        drawPile: deck as any,
        discardPile: [] as any,
      },
    });
    
    // Create game engine instance
    const engine = new GameEngine(game.id, this.prisma, editionOf(game));
    this.gameEngines.set(roomCode, engine);
    await engine.announceTurn(firstPlayer.id);
  }
  
  async drawCards(socketId: string): Promise<AnyCard[]> {
    const { playerId, engine } = await this.engineFor(socketId);
    return await engine.drawCards(playerId);
  }

  async playCard(socketId: string, data: PlayCardData) {
    const { playerId, engine } = await this.engineFor(socketId);
    return await engine.playCard(playerId, data);
  }

  async resolvePayment(socketId: string, actionId: string, paymentCardIds: string[]) {
    const { playerId, engine } = await this.engineFor(socketId);
    return await engine.payPendingAction(playerId, actionId, paymentCardIds || []);
  }

  async respondToAction(socketId: string, actionId: string, response: ActionResponse) {
    const { playerId, engine } = await this.engineFor(socketId);
    if (response !== 'accept' && response !== 'just-say-no') {
      throw new Error('Unknown response');
    }
    return await engine.respondToAction(playerId, actionId, response);
  }

  async flipWildcard(socketId: string, cardId: string, color: PropertyColor) {
    const { playerId, engine } = await this.engineFor(socketId);
    return await engine.flipWildcard(playerId, cardId, color);
  }

  async discardCard(socketId: string, cardId: string) {
    const { playerId, engine } = await this.engineFor(socketId);
    return await engine.discardCard(playerId, cardId);
  }

  async endTurn(socketId: string): Promise<string> {
    const { playerId, engine } = await this.engineFor(socketId);
    return await engine.endTurn(playerId);
  }

  /**
   * Moves the game on without a player who has disconnected: anything waiting
   * on them is settled, and if it is their turn it is ended. Any other player
   * at the table can ask for this.
   */
  async skipPlayer(socketId: string, absentPlayerId: string) {
    const { playerId, roomCode, engine } = await this.engineFor(socketId);

    if (playerId === absentPlayerId) {
      throw new Error('You cannot skip yourself');
    }

    const game = await this.prisma.game.findUnique({
      where: { roomCode },
      include: { players: true },
    });
    const absent = game?.players.find(p => p.id === absentPlayerId);
    if (!game || !absent) {
      throw new Error('Player not found');
    }
    if (absent.connectionStatus === 'CONNECTED') {
      throw new Error(`${absent.name} is connected`);
    }

    const goneFor = Date.now() - (this.disconnectedAt.get(absentPlayerId) ?? this.startedAt);
    if (goneFor < SKIP_GRACE_MS) {
      const seconds = Math.ceil((SKIP_GRACE_MS - goneFor) / 1000);
      throw new Error(`${absent.name} just dropped. Give them ${seconds} more seconds to reconnect.`);
    }

    const settled = await engine.answerForAbsentPlayer(absentPlayerId);
    const wasTheirTurn = game.currentPlayerId === absentPlayerId;
    if (!wasTheirTurn && settled === 0) {
      throw new Error(`Nothing is waiting on ${absent.name}`);
    }

    const nextPlayerId = wasTheirTurn ? await engine.skipTurn(absentPlayerId) : null;
    return { nextPlayerId };
  }

  /**
   * Every connection is gone when the server starts, whatever the database
   * says. Players are marked connected again as their browsers reconnect.
   */
  async markEveryoneDisconnected() {
    await this.prisma.player.updateMany({
      where: { connectionStatus: 'CONNECTED' },
      data: { connectionStatus: 'DISCONNECTED', socketId: null },
    });
  }

  /** Log lines written by the engine since the last call. */
  drainLog(roomCode: string): string[] {
    return this.gameEngines.get(roomCode)?.drainLog() ?? [];
  }

  async getGameState(roomCode: string, playerId: string): Promise<PlayerGameView> {
    const game = await this.prisma.game.findUnique({
      where: { roomCode },
      include: {
        players: {
          include: {
            hand: true,
            bank: true,
            properties: true,
            user: {
              select: {
                avatarUrl: true,
                gamesWon: true,
                gamesPlayed: true,
              },
            },
          },
          orderBy: { position: 'asc' },
        },
        gameState: true,
      },
    });
    
    if (!game) {
      throw new Error('Game not found');
    }
    
    const player = game.players.find(p => p.id === playerId);
    if (!player) {
      throw new Error('Player not found');
    }
    
    const players: Player[] = game.players.map(p => ({
      id: p.id,
      userId: p.userId || undefined,
      name: p.name,
      avatarUrl: p.user?.avatarUrl || p.avatarUrl || undefined,
      gamesWon: p.user ? p.user.gamesWon : undefined,
      gamesPlayed: p.user ? p.user.gamesPlayed : undefined,
      socketId: p.socketId || undefined,
      position: p.position,
      isHost: p.isHost,
      isCurrentPlayer: p.id === game.currentPlayerId,
      handCount: (p.hand?.cards as unknown as AnyCard[])?.length || 0,
      bankValue: p.bank?.total || 0,
      bankCards: (p.bank?.cards as unknown as AnyCard[]) || [],
      propertySets: (p.properties?.propertySets as unknown as PropertySet[]) || [],
      connected: p.connectionStatus === 'CONNECTED',
    }));
    
    const currentPlayerIndex = game.players.findIndex(p => p.id === game.currentPlayerId);
    const engine = game.status === 'WAITING' ? undefined : await this.getEngine(roomCode);
    // In the lobby the group is still gathering, so there is no score yet
    const wins = game.status === 'WAITING' ? undefined : await this.winsFor(game.players);

    return {
      roomCode,
      status: game.status as any,
      players,
      currentPlayerId: game.currentPlayerId,
      currentPlayerIndex,
      turnNumber: game.turnNumber,
      actionsLeft: game.actionsLeft,
      cardsDrawnThisTurn: game.cardsDrawnThisTurn || false,
      winnerId: game.winnerId,
      drawPileCount: (game.gameState?.drawPile as unknown as AnyCard[])?.length || 0,
      discardPileTop: (game.gameState?.discardPile as unknown as AnyCard[])?.[0],
      pendingActions: engine?.getPendingActions() ?? [],
      finishedActions: engine?.getFinishedActions() ?? [],
      doubleRentActive: engine?.isDoubleRentActive() ?? false,
      log: engine?.getLog() ?? [],
      edition: editionOf(game),
      wins,
      playAgainReady: game.status === 'COMPLETED' ? [...(this.playAgainVotes.get(roomCode) ?? [])] : undefined,
      myHand: (player.hand?.cards as unknown as AnyCard[]) || [],
      myBank: (player.bank?.cards as unknown as AnyCard[]) || [],
      myProperties: (player.properties?.propertySets as unknown as PropertySet[]) || [],
    };
  }
  
  async checkWinCondition(roomCode: string): Promise<string | null> {
    const engine = this.gameEngines.get(roomCode);
    if (!engine) {
      return null;
    }

    const winnerId = await engine.checkWinner();
    // The score just changed; the next look reads it fresh
    if (winnerId) {
      this.scores.clear();
      // A first game finished signed in shows which old wins are this account's
      this.countPastWinsForAccounts().catch(error => console.error('Could not add past wins to accounts:', error));
    }
    return winnerId;
  }

  async endTurnIfDone(roomCode: string): Promise<string | null> {
    const engine = this.gameEngines.get(roomCode);
    if (!engine) {
      return null;
    }

    return await engine.endTurnIfDone();
  }
  
  async getPlayersInRoom(roomCode: string) {
    const game = await this.prisma.game.findUnique({
      where: { roomCode },
      include: { players: { orderBy: { position: 'asc' } } },
    });
    
    return game?.players || [];
  }
  
  async getRoomBySocketId(socketId: string): Promise<string | undefined> {
    return this.socketToRoom.get(socketId);
  }
  
  async getPlayerIdBySocketId(socketId: string): Promise<string | undefined> {
    return this.socketToPlayer.get(socketId);
  }
  
  async getSocketIdByPlayerId(playerId: string): Promise<string | null> {
    const player = await this.prisma.player.findUnique({
      where: { id: playerId },
    });
    
    return player?.socketId || null;
  }
  
  async handleDisconnect(socketId: string) {
    const playerId = this.socketToPlayer.get(socketId);
    const roomCode = this.socketToRoom.get(socketId);

    this.socketToRoom.delete(socketId);
    this.socketToPlayer.delete(socketId);

    if (!playerId || !roomCode) {
      return null;
    }

    // Only mark the player as gone if this was still their current connection.
    // After a refresh the new connection can arrive before the old one closes.
    const updated = await this.prisma.player.updateMany({
      where: { id: playerId, socketId },
      data: {
        connectionStatus: 'DISCONNECTED',
        socketId: null,
      },
    });

    if (updated.count === 0) return null;

    this.disconnectedAt.set(playerId, Date.now());
    return { playerId, roomCode };
  }
  
  async reconnectPlayer(socketId: string, playerId: string, roomCode: string) {
    // Drop any older connection this player still has on record
    for (const [oldSocketId, id] of this.socketToPlayer) {
      if (id === playerId && oldSocketId !== socketId) {
        this.socketToPlayer.delete(oldSocketId);
        this.socketToRoom.delete(oldSocketId);
      }
    }

    await this.prisma.player.update({
      where: { id: playerId },
      data: {
        connectionStatus: 'CONNECTED',
        socketId,
      },
    });
    
    this.socketToRoom.set(socketId, roomCode);
    this.socketToPlayer.set(socketId, playerId);
    this.disconnectedAt.delete(playerId);
  }
  
  async getPlayerById(playerId: string) {
    return await this.prisma.player.findUnique({
      where: { id: playerId },
    });
  }
  
  async getGameByRoomCode(roomCode: string) {
    return await this.prisma.game.findUnique({
      where: { roomCode },
    });
  }
  
  private generateRoomCode(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    return code;
  }
  
  private playerToClientFormat(player: any, currentPlayerId: string | null): Player {
    return {
      id: player.id,
      userId: player.userId || undefined,
      name: player.name,
      avatarUrl: player.avatarUrl || undefined,
      socketId: player.socketId || undefined,
      position: player.position,
      isHost: player.isHost,
      isCurrentPlayer: player.id === currentPlayerId,
      handCount: 0,
      bankValue: 0,
      bankCards: [],
      propertySets: [],
      connected: player.connectionStatus === 'CONNECTED',
    };
  }
}
/** Games made before editions existed play with US cards. */
function editionOf(game: { edition?: string | null }): Edition {
  return isEdition(game.edition) ? game.edition : 'US';
}
