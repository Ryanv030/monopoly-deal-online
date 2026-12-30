import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { isTrafficLabel } from '../../shared/traffic';
import { SocketEvents } from '../../shared/types';
import { inviteFriends, whatsappConfig } from './whatsapp';
import { whatsappRoutes } from './whatsappRoutes';
import { GameManager } from './game/GameManager';
import { LIMITS, RateLimiter, Counter, clientIp, cleanName, cleanRoomCode, isId } from './abuse';
import {
  bearerToken,
  defaultDisplayName,
  googleClientId,
  signSessionToken,
  toAuthUser,
  verifyGoogleIdToken,
  verifySessionToken,
} from './auth';

dotenv.config();

const app = express();
const httpServer = createServer(app);

// The sites allowed to talk to this server. CLIENT_URL can list several,
// separated by commas (for example a custom domain and the host's own address).
const clientOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map(url => url.trim().replace(/\/+$/, ''))
  .filter(Boolean);

// Configure CORS for Express
const corsOptions = {
  origin: clientOrigins,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

// Apply CORS middleware
app.use(cors(corsOptions));
const prisma = new PrismaClient();
const whatsapp = whatsappConfig(process.env);
if (!whatsapp && process.env.WHATSAPP_PHONE_NUMBER_ID) console.warn('WhatsApp disabled: check server configuration');
// The webhook authenticates the original bytes, before the JSON parser.
app.use('/whatsapp', whatsappRoutes(prisma, whatsapp));
app.use(express.json({ limit: '10kb' }));

// Configure Socket.io with CORS
const io = new Server(httpServer, {
  cors: {
    origin: clientOrigins,
    credentials: true,
    methods: ['GET', 'POST'],
  },
  transports: ['websocket', 'polling'],
  // Game messages are a few hundred bytes; the default allows a megabyte
  maxHttpBufferSize: LIMITS.maxMessageBytes,
});

// ---------- Limits, so a script can't run up the server bill ----------
const openConnections = new Counter();
const roomsByIp = new RateLimiter(LIMITS.roomsPerIp, LIMITS.roomWindowMs);
const roomsByEveryone = new RateLimiter(LIMITS.rooms, LIMITS.roomWindowMs);
const joinsByIp = new RateLimiter(LIMITS.joinsPerIp, 60 * 1000);
const authByIp = new RateLimiter(30, 60 * 1000);
const eventsBySocket = new RateLimiter(LIMITS.eventsPerSocket, LIMITS.eventWindowMs);

io.use((socket, next) => {
  const ip = clientIp(socket.handshake.headers, socket.handshake.address);
  if (openConnections.total >= LIMITS.connections) {
    return next(new Error('The server is full right now. Try again in a few minutes.'));
  }
  if (openConnections.get(ip) >= LIMITS.connectionsPerIp) {
    console.warn(`Refused a connection: ${ip} already has ${openConnections.get(ip)} open`);
    return next(new Error('Too many tabs open from your network. Close a few and try again.'));
  }
  socket.data.ip = ip;
  socket.data.token = socket.handshake.auth?.token;
  openConnections.add(ip);
  socket.on('disconnect', () => {
    openConnections.remove(ip);
    eventsBySocket.forget(socket.id);
  });
  next();
});

const gameManager = new GameManager(prisma, io);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/test-cors', (req, res) => {
  res.json({ 
    message: 'CORS is working!',
    origin: req.headers.origin,
    timestamp: new Date().toISOString()
  });
});

// ---------- Optional Google sign-in and player profile ----------

app.get('/auth/config', (req, res) => {
  const entry = req.query.entry;
  if (isTrafficLabel(entry)) console.log(`Public entry: ${entry}`);
  res.json({ googleClientId: googleClientId(), whatsappEnabled: !!whatsapp });
});

app.post('/auth/google', async (req, res) => {
  const ip = clientIp(req.headers, req.socket.remoteAddress);
  if (!authByIp.take(ip)) {
    res.status(429).json({ error: `Too many sign-in tries. Wait ${authByIp.retryAfter(ip)} seconds and try again.` });
    return;
  }

  const clientId = googleClientId();
  if (!clientId) {
    res.status(503).json({ error: 'Google sign-in is not configured on this server.' });
    return;
  }

  try {
    const identity = await verifyGoogleIdToken(req.body?.credential, clientId);
    const existing = await prisma.user.findUnique({ where: { googleId: identity.googleId } });
    const user = existing
      ? await prisma.user.update({
          where: { id: existing.id },
          data: {
            email: identity.email,
            avatarUrl: identity.avatarUrl,
          },
        })
      : await prisma.user.create({
          data: {
            googleId: identity.googleId,
            email: identity.email,
            displayName: defaultDisplayName(identity.name, identity.givenName, identity.email),
            avatarUrl: identity.avatarUrl,
          },
        });

    const token = signSessionToken(user.id);
    res.json({ token, user: toAuthUser(user) });
  } catch (error) {
    console.error('Google sign-in failed:', error);
    res.status(401).json({ error: error instanceof Error ? error.message : 'Google sign-in failed' });
  }
});

app.get('/auth/me', async (req, res) => {
  const token = bearerToken(req.headers.authorization);
  if (!token) {
    res.json({ user: null });
    return;
  }

  const userId = verifySessionToken(token);
  if (!userId) {
    res.status(401).json({ error: 'Session expired' });
    return;
  }

  try {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      res.status(401).json({ error: 'Account not found' });
      return;
    }
    res.json({ user: toAuthUser(user) });
  } catch (error) {
    console.error('Failed to load profile:', error);
    res.status(500).json({ error: 'Could not load your profile' });
  }
});

app.patch('/auth/profile', async (req, res) => {
  const token = bearerToken(req.headers.authorization);
  const userId = verifySessionToken(token);
  if (!userId) {
    res.status(401).json({ error: 'Sign in first' });
    return;
  }

  let displayName: string;
  try {
    displayName = cleanName(req.body?.displayName);
  } catch (error) {
    res.status(400).json({ error: (error as Error).message });
    return;
  }

  try {
    const user = await prisma.user.update({
      where: { id: userId },
      data: { displayName },
    });
    res.json({ user: toAuthUser(user) });
  } catch (error) {
    console.error('Failed to update profile:', error);
    res.status(500).json({ error: 'Could not save your name' });
  }
});

// Sends every connected player in the room their own view of the game
async function broadcastState(roomCode: string) {
  const players = await gameManager.getPlayersInRoom(roomCode);
  for (const player of players) {
    if (!player.socketId) continue;
    const gameState = await gameManager.getGameState(roomCode, player.id);
    io.to(player.socketId).emit('game-state-update', gameState);
  }
}

// After any move: check for a winner, auto-end if all 3 plays are done,
// then send out the log lines and the new state
async function publish(roomCode: string) {
  const winner = await gameManager.checkWinCondition(roomCode);
  const autoNextPlayerId = winner ? null : await gameManager.endTurnIfDone(roomCode);
  for (const line of gameManager.drainLog(roomCode)) {
    io.to(roomCode).emit('game-log', line);
  }
  await broadcastState(roomCode);
  if (autoNextPlayerId) {
    io.to(roomCode).emit('turn-changed', autoNextPlayerId);
  }
  if (winner) {
    io.to(roomCode).emit('game-won', winner);
  }
}

io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`);
  const ip: string = socket.data.ip;

  // Every message counts against the connection's allowance. Past it, messages
  // are dropped; a connection that keeps going well past it is closed.
  let dropped = 0;
  socket.use((_packet, next) => {
    if (eventsBySocket.take(socket.id)) {
      dropped = 0;
      return next();
    }
    dropped++;
    if (dropped === 1) socket.emit('error', 'Slow down a little. Try that again in a moment.');
    if (dropped > LIMITS.eventsPerSocket) {
      console.warn(`Closed a connection from ${ip} for sending too fast`);
      socket.disconnect(true);
    }
  });

  // Joining looks up rooms by code, so it's capped per network to stop
  // anyone guessing codes
  const allowJoin = () => {
    if (joinsByIp.take(ip)) return true;
    socket.emit('error', `Too many tries. Wait ${joinsByIp.retryAfter(ip)} seconds and try again.`);
    return false;
  };

  // Registers a handler for a move in a game that has started. Moves in the
  // same room run one at a time, and every player gets the new state after.
  const onMove = (
    event: string,
    failMessage: string,
    handler: (roomCode: string, data: any) => Promise<void>
  ) => {
    socket.on(event, async (data: any) => {
      try {
        const roomCode = await gameManager.getRoomBySocketId(socket.id);
        if (!roomCode) {
          socket.emit('error', 'Room not found');
          return;
        }

        await gameManager.runExclusive(roomCode, async () => {
          try {
            await handler(roomCode, data);
          } finally {
            await publish(roomCode);
          }
        });
      } catch (error) {
        console.error(`Error handling ${event}:`, error);
        socket.emit('error', error instanceof Error ? error.message : failMessage);
      }
    });
  };

  // Temporary: what happened to each sound in a player's browser, to find why
  // sounds go missing while the game tab is in the background
  socket.on('sound-report', (report) => {
    if (!report || typeof report !== 'object') return;
    const text = (value: unknown) => String(value ?? '').slice(0, 40);
    const ua = String(socket.handshake.headers['user-agent'] ?? '').slice(0, 160);
    const at = Number(report.at);
    const lag = Number.isFinite(at) ? `${((Date.now() - at) / 1000).toFixed(1)}s late` : 'no time';
    console.log(`Sound report: ${text(report.sound)} ${text(report.outcome)} ` +
      `(audio was ${text(report.stateBefore)}, tab ${report.hidden ? 'hidden' : 'visible'}, ` +
      `${report.focused ? 'focused' : 'not focused'}, ${lag}) socket ${socket.id}, ${ua}`);
  });

  socket.on('authenticate', (data) => {
    socket.data.token = data?.token;
  });

  // Read the current session at seat selection, even when sign-in completed
  // during the socket handshake. Old clients use the handshake token.
  const seatAccount = (data: { token?: unknown }) => {
    if (data?.token !== undefined) socket.data.token = data.token;
    const userId = verifySessionToken(socket.data.token);
    if (socket.data.token && !userId) throw new Error('Session expired. Refresh and sign in again.');
    return userId;
  };

  socket.on('create-room', async (data) => {
    let playerName: string;
    let userId: string | null;
    try {
      userId = seatAccount(data);
      playerName = cleanName(data?.playerName);
    } catch (error) {
      socket.emit('error', (error as Error).message);
      return;
    }
    if (!roomsByIp.take(ip)) {
      console.warn(`Refused a new room: ${ip} is at the limit`);
      socket.emit('error', 'You’ve made a lot of rooms in the last hour. Try again later.');
      return;
    }
    if (!roomsByEveryone.take('all')) {
      console.warn('Refused a new room: the server is at its hourly limit');
      socket.emit('error', 'The server is busy right now. Try again later.');
      return;
    }
    try {
      const result = await gameManager.createRoom(socket.id, playerName, userId);
      socket.join(result.roomCode);
      socket.emit('room-created', result);
      if (whatsapp && userId) {
        // Creating the lobby is the only invitation event. Never hold up play on Meta.
        void inviteFriends(prisma, whatsapp, userId, playerName, result.roomCode)
          .catch(() => console.warn('Could not load WhatsApp recipients'));
      }
      
      // Send the initial game state to the host
      const gameState = await gameManager.getGameState(result.roomCode, result.playerId);
      socket.emit('game-state-update', gameState);
    } catch (error) {
      console.error('Error creating room:', error);
      socket.emit('error', 'Failed to create room');
    }
  });
  
  socket.on('join-room', async (data) => {
    if (!allowJoin()) return;
    try {
      const roomCode = cleanRoomCode(data?.roomCode);
      const playerName = cleanName(data?.playerName);
      const userId = seatAccount(data);
      const player = await gameManager.runExclusive(roomCode, () =>
        gameManager.joinRoom(socket.id, roomCode, playerName, userId)
      );
      socket.join(roomCode);

      // Send player ID back to the joiner
      socket.emit('room-joined', { playerId: player.id });

      // Notify all players in the room about the new player
      io.to(roomCode).emit('player-joined', player);

      await broadcastState(roomCode);
    } catch (error) {
      console.error('Error joining room:', error);
      socket.emit('error', error instanceof Error ? error.message : 'Failed to join room');
    }
  });
  
  socket.on('start-game', async (entry?: unknown) => {
    try {
      const roomCode = await gameManager.getRoomBySocketId(socket.id);
      if (!roomCode) {
        socket.emit('error', 'Room not found');
        return;
      }

      await gameManager.runExclusive(roomCode, () => gameManager.startGame(roomCode, socket.id));
      if (isTrafficLabel(entry)) console.log(`Public game started: ${entry}`);
      io.to(roomCode).emit('game-started');
      await publish(roomCode);
    } catch (error) {
      console.error('Error starting game:', error);
      socket.emit('error', error instanceof Error ? error.message : 'Failed to start game');
    }
  });

  // The host picks US or UK cards in the lobby
  socket.on('set-edition', async (edition) => {
    try {
      const roomCode = await gameManager.getRoomBySocketId(socket.id);
      if (!roomCode) {
        socket.emit('error', 'Room not found');
        return;
      }
      await gameManager.runExclusive(roomCode, () => gameManager.setEdition(roomCode, socket.id, edition));
      await broadcastState(roomCode);
    } catch (error) {
      console.error('Error changing the cards:', error);
      socket.emit('error', error instanceof Error ? error.message : 'Failed to change the cards');
    }
  });

  socket.on('send-taunt', id => gameManager.sendTaunt(socket.id, id));

  // A finished game starts again with the same players, in the same room
  socket.on('play-again', async () => {
    try {
      const roomCode = await gameManager.getRoomBySocketId(socket.id);
      if (!roomCode) {
        socket.emit('error', 'Room not found');
        return;
      }

      const started = await gameManager.runExclusive(roomCode, () => gameManager.playAgain(roomCode, socket.id));
      if (started) {
        io.to(roomCode).emit('game-started');
        await publish(roomCode);
      } else {
        // Still waiting on someone: show everyone who has asked
        await broadcastState(roomCode);
      }
    } catch (error) {
      console.error('Error starting a new game:', error);
      socket.emit('error', error instanceof Error ? error.message : 'Failed to start a new game');
    }
  });

  onMove('draw-cards', 'Failed to draw cards', async () => {
    const cards = await gameManager.drawCards(socket.id);
    socket.emit('cards-drawn', cards);
  });

  onMove('play-card', 'Failed to play card', async (roomCode, data) => {
    const result = await gameManager.playCard(socket.id, data);
    io.to(roomCode).emit('card-played', { playerId: result.playerId, card: result.card });
  });

  onMove('discard-card', 'Failed to discard card', async (_roomCode, data) => {
    await gameManager.discardCard(socket.id, data.cardId);
  });

  onMove('resolve-payment', 'Failed to resolve payment', async (roomCode, data) => {
    const result = await gameManager.resolvePayment(socket.id, data.actionId, data.paymentCardIds);
    io.to(roomCode).emit('payment-resolved', {
      debtorId: result.debtorId,
      creditorId: result.creditorId,
      paidAmount: result.paidAmount,
      actionId: data.actionId,
    });
  });

  // Answer an action played against you: accept it, or play Just Say No
  onMove('respond-action', 'Failed to respond', async (_roomCode, data) => {
    await gameManager.respondToAction(socket.id, data.actionId, data.response);
  });

  // Move one of your wildcards on the table to another color
  onMove('flip-wildcard', 'Failed to move wildcard', async (_roomCode, data) => {
    await gameManager.flipWildcard(socket.id, data.cardId, data.color);
  });

  // Move on without a player who has disconnected
  onMove('skip-player', 'Failed to skip player', async (roomCode, data) => {
    const { nextPlayerId } = await gameManager.skipPlayer(socket.id, data?.playerId);
    if (nextPlayerId) {
      io.to(roomCode).emit('turn-changed', nextPlayerId);
    }
  });

  onMove('end-turn', 'Failed to end turn', async (roomCode) => {
    const nextPlayerId = await gameManager.endTurn(socket.id);
    io.to(roomCode).emit('turn-changed', nextPlayerId);
  });

  socket.on('disconnect', async () => {
    console.log(`Client disconnected: ${socket.id}`);
    try {
      const left = await gameManager.handleDisconnect(socket.id);
      if (left) {
        io.to(left.roomCode).emit('player-left', left.playerId);
        await broadcastState(left.roomCode);
      }
    } catch (error) {
      console.error('Error handling disconnect:', error);
    }
  });
  
  socket.on('reconnect-player', async (playerId, roomCode) => {
    // No join cap here: a player id can't be guessed, and a capped reconnect
    // would sign a real player out of their game
    console.log(`Reconnection attempt - Player ID: ${playerId}, Room: ${roomCode}`);
    if (!isId(playerId) || typeof roomCode !== 'string') {
      socket.emit('reconnect-failed', 'Game not found');
      return;
    }

    try {
      roomCode = cleanRoomCode(roomCode);
      // Verify the player exists in the game
      const player = await gameManager.getPlayerById(playerId);
      if (!player) {
        console.log(`Reconnection failed: Player ${playerId} not found`);
        socket.emit('reconnect-failed', 'Player not found');
        return;
      }
      
      if (player.userId && player.userId !== verifySessionToken(socket.data.token)) {
        socket.emit('reconnect-failed', 'Sign in with the account that joined this game.');
        return;
      }

      // Verify the room exists
      const game = await gameManager.getGameByRoomCode(roomCode);
      if (!game) {
        console.log(`Reconnection failed: Room ${roomCode} not found`);
        socket.emit('reconnect-failed', 'Game not found');
        return;
      }
      
      // Verify the player is in this game
      if (player.gameId !== game.id) {
        console.log(`Reconnection failed: Player ${player.name} not in game ${roomCode}`);
        socket.emit('reconnect-failed', 'Player not in this game');
        return;
      }
      
      // Reconnect the player
      await gameManager.reconnectPlayer(socket.id, playerId, roomCode);
      socket.join(roomCode);
      
      console.log(`Player ${player.name} successfully reconnected to room ${roomCode}`);
      
      // Notify success
      socket.emit('reconnect-success');
      
      // Notify other players
      io.to(roomCode).emit('player-reconnected', playerId);

      // Everyone gets fresh state: the returning player needs the whole game,
      // the others need to see them back online
      await broadcastState(roomCode);
    } catch (error) {
      console.error('Error reconnecting player:', error);
      socket.emit('reconnect-failed', error instanceof Error ? error.message : 'Failed to reconnect');
    }
  });
});

const PORT = process.env.PORT || 3001;

// Deletes games nobody has been at for a while, so the database stays small
async function cleanUp() {
  try {
    const deleted = await gameManager.deleteOldGames();
    if (deleted > 0) console.log(`Deleted ${deleted} old games`);
  } catch (error) {
    console.error('Could not delete old games:', error);
  }
  for (const limiter of [roomsByIp, roomsByEveryone, joinsByIp, authByIp, eventsBySocket]) limiter.sweep();
}

// No browser is connected yet, so nobody should be shown as online
gameManager
  .markEveryoneDisconnected()
  .catch((error) => console.error('Could not reset connection statuses:', error))
  .finally(() => {
    httpServer.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
      // Wins from before the running score existed. Nothing waits on this.
      gameManager
        .mergeAliasedScores()
        .then((moved) => {
          if (moved > 0) console.log(`Wins moved from a nickname to the player's name: ${moved}`);
          return gameManager.restorePastWins();
        })
        .then((added) => console.log(`Past wins added to the score: ${added}`))
        .catch((error) => console.error('Could not add past wins to the score:', error));
      cleanUp();
      setInterval(cleanUp, 60 * 60 * 1000).unref();
    });
  });