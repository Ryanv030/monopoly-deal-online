import { PrismaClient } from '@prisma/client';
import { Server } from 'socket.io';
import { 
  Player, 
  PlayerGameView, 
  PlayCardData, 
  AnyCard,
  PropertySet,
  CardType,
  ActionType,
} from '../../../shared/types';
import { createDeck, PROPERTY_SET_SIZES } from '../../../shared/cards';
import { GameEngine } from './GameEngine';

export class GameManager {
  private prisma: PrismaClient;
  private io: Server;
  private gameEngines: Map<string, GameEngine> = new Map();
  private socketToRoom: Map<string, string> = new Map();
  private socketToPlayer: Map<string, string> = new Map();
  
  constructor(prisma: PrismaClient, io: Server) {
    this.prisma = prisma;
    this.io = io;
  }
  
  async createRoom(socketId: string, playerName: string) {
    const roomCode = this.generateRoomCode();
    
    const game = await this.prisma.game.create({
      data: {
        roomCode,
        status: 'WAITING',
      },
    });
    
    const player = await this.prisma.player.create({
      data: {
        gameId: game.id,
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
  
  async joinRoom(socketId: string, roomCode: string, playerName: string) {
    const game = await this.prisma.game.findUnique({
      where: { roomCode },
      include: { players: true },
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
    
    const player = await this.prisma.player.create({
      data: {
        gameId: game.id,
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
  
  async startGame(roomCode: string) {
    const game = await this.prisma.game.findUnique({
      where: { roomCode },
      include: { players: true },
    });
    
    if (!game) {
      throw new Error('Game not found');
    }
    
    if (game.players.length < 2) {
      throw new Error('Need at least 2 players to start');
    }
    
    // Create and shuffle deck
    const deck = createDeck();
    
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
    
    // Set first player as current
    const firstPlayer = game.players[0];
    
    // Update game state
    await this.prisma.game.update({
      where: { id: game.id },
      data: {
        status: 'IN_PROGRESS',
        currentPlayerId: firstPlayer.id,
        turnNumber: 1,
        actionsLeft: 3,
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
    const engine = new GameEngine(game.id, this.prisma);
    this.gameEngines.set(roomCode, engine);
  }
  
  async drawCards(socketId: string): Promise<AnyCard[]> {
    const playerId = this.socketToPlayer.get(socketId);
    const roomCode = this.socketToRoom.get(socketId);
    
    if (!playerId || !roomCode) {
      throw new Error('Player not found');
    }
    
    const engine = this.gameEngines.get(roomCode);
    if (!engine) {
      throw new Error('Game engine not found');
    }
    
    return await engine.drawCards(playerId);
  }
  
  async playCard(socketId: string, data: PlayCardData) {
    const playerId = this.socketToPlayer.get(socketId);
    const roomCode = this.socketToRoom.get(socketId);
    
    if (!playerId || !roomCode) {
      throw new Error('Player not found');
    }
    
    const engine = this.gameEngines.get(roomCode);
    if (!engine) {
      throw new Error('Game engine not found');
    }
    
    return await engine.playCard(playerId, data);
  }
  
  async resolvePayment(socketId: string, actionId: string, paymentCardIds: string[]) {
    const playerId = this.socketToPlayer.get(socketId);
    const roomCode = this.socketToRoom.get(socketId);

    if (!playerId || !roomCode) {
      throw new Error('Player not found');
    }

    const engine = this.gameEngines.get(roomCode);
    if (!engine) {
      throw new Error('Game engine not found');
    }

    const pendingAction = engine.getPendingAction(actionId);
    if (!pendingAction) {
      throw new Error('Pending action not found');
    }

    if (pendingAction.targetPlayerId !== playerId) {
      throw new Error('This payment is not addressed to you');
    }

    const result = await engine.resolvePayment(
      playerId,
      pendingAction.fromPlayerId,
      pendingAction.amount,
      paymentCardIds
    );

    engine.clearPendingAction(actionId);

    return {
      ...result,
      actionId,
      debtorId: playerId,
      creditorId: pendingAction.fromPlayerId,
    };
  }

  getPendingActionsForPlayer(socketId: string) {
    const playerId = this.socketToPlayer.get(socketId);
    const roomCode = this.socketToRoom.get(socketId);

    if (!playerId || !roomCode) {
      return [];
    }

    const engine = this.gameEngines.get(roomCode);
    if (!engine) {
      return [];
    }

    return engine.getPendingActionsForPlayer(playerId);
  }

  async discardCard(socketId: string, cardId: string) {
    const playerId = this.socketToPlayer.get(socketId);
    const roomCode = this.socketToRoom.get(socketId);

    if (!playerId || !roomCode) {
      throw new Error('Player not found');
    }

    const engine = this.gameEngines.get(roomCode);
    if (!engine) {
      throw new Error('Game engine not found');
    }

    return await engine.discardCard(playerId, cardId);
  }

  async endTurn(socketId: string): Promise<string> {
    const playerId = this.socketToPlayer.get(socketId);
    const roomCode = this.socketToRoom.get(socketId);
    
    if (!playerId || !roomCode) {
      throw new Error('Player not found');
    }
    
    const engine = this.gameEngines.get(roomCode);
    if (!engine) {
      throw new Error('Game engine not found');
    }
    
    return await engine.endTurn(playerId);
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
          },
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
      name: p.name,
      socketId: p.socketId || undefined,
      position: p.position,
      isHost: p.isHost,
      isCurrentPlayer: p.id === game.currentPlayerId,
      handCount: (p.hand?.cards as unknown as AnyCard[])?.length || 0,
      bankValue: p.bank?.total || 0,
      propertySets: (p.properties?.propertySets as unknown as PropertySet[]) || [],
      connected: p.connectionStatus === 'CONNECTED',
    }));
    
    const currentPlayerIndex = game.players.findIndex(p => p.id === game.currentPlayerId);
    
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
      myHand: (player.hand?.cards as unknown as AnyCard[]) || [],
      myBank: (player.bank?.cards as unknown as AnyCard[]) || [],
      myProperties: (player.properties?.propertySets as unknown as PropertySet[]) || [],
    };
  }
  
  async checkWinCondition(roomCode: string): Promise<string | null> {
    const engine = this.gameEngines.get(roomCode);
    if (!engine) {
      throw new Error('Game engine not found');
    }
    
    return await engine.checkWinner();
  }
  
  async getPlayersInRoom(roomCode: string) {
    const game = await this.prisma.game.findUnique({
      where: { roomCode },
      include: { players: true },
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
    
    if (playerId) {
      await this.prisma.player.update({
        where: { id: playerId },
        data: {
          connectionStatus: 'DISCONNECTED',
          socketId: null,
        },
      });
    }
    
    this.socketToRoom.delete(socketId);
    this.socketToPlayer.delete(socketId);
  }
  
  async reconnectPlayer(socketId: string, playerId: string, roomCode: string) {
    await this.prisma.player.update({
      where: { id: playerId },
      data: {
        connectionStatus: 'CONNECTED',
        socketId,
      },
    });
    
    this.socketToRoom.set(socketId, roomCode);
    this.socketToPlayer.set(socketId, playerId);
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
      name: player.name,
      socketId: player.socketId || undefined,
      position: player.position,
      isHost: player.isHost,
      isCurrentPlayer: player.id === currentPlayerId,
      handCount: 0,
      bankValue: 0,
      propertySets: [],
      connected: player.connectionStatus === 'CONNECTED',
    };
  }
}