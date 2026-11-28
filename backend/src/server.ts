import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { SocketEvents } from '../../shared/types';
import { GameManager } from './game/GameManager';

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
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
};

// Apply CORS middleware
app.use(cors(corsOptions));
app.use(express.json());

// Configure Socket.io with CORS
const io = new Server(httpServer, {
  cors: {
    origin: clientOrigins,
    credentials: true,
    methods: ['GET', 'POST'],
  },
  transports: ['websocket', 'polling'],
});

const prisma = new PrismaClient();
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

// Sends every connected player in the room their own view of the game
async function broadcastState(roomCode: string) {
  const players = await gameManager.getPlayersInRoom(roomCode);
  for (const player of players) {
    if (!player.socketId) continue;
    const gameState = await gameManager.getGameState(roomCode, player.id);
    io.to(player.socketId).emit('game-state-update', gameState);
  }
}

// After any move: check for a winner, send out the log lines and the new state
async function publish(roomCode: string) {
  const winner = await gameManager.checkWinCondition(roomCode);
  for (const line of gameManager.drainLog(roomCode)) {
    io.to(roomCode).emit('game-log', line);
  }
  await broadcastState(roomCode);
  if (winner) {
    io.to(roomCode).emit('game-won', winner);
  }
}

io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`);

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

  socket.on('create-room', async (data) => {
    try {
      const result = await gameManager.createRoom(socket.id, data.playerName);
      socket.join(result.roomCode);
      socket.emit('room-created', result);
      
      // Send the initial game state to the host
      const gameState = await gameManager.getGameState(result.roomCode, result.playerId);
      socket.emit('game-state-update', gameState);
    } catch (error) {
      console.error('Error creating room:', error);
      socket.emit('error', 'Failed to create room');
    }
  });
  
  socket.on('join-room', async (data) => {
    try {
      const roomCode = String(data.roomCode || '').toUpperCase();
      const player = await gameManager.runExclusive(roomCode, () =>
        gameManager.joinRoom(socket.id, roomCode, data.playerName)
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
  
  socket.on('start-game', async () => {
    try {
      const roomCode = await gameManager.getRoomBySocketId(socket.id);
      if (!roomCode) {
        socket.emit('error', 'Room not found');
        return;
      }

      await gameManager.runExclusive(roomCode, () => gameManager.startGame(roomCode, socket.id));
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

  // A finished game starts again with the same players, in the same room
  socket.on('play-again', async () => {
    try {
      const roomCode = await gameManager.getRoomBySocketId(socket.id);
      if (!roomCode) {
        socket.emit('error', 'Room not found');
        return;
      }

      await gameManager.runExclusive(roomCode, () => gameManager.playAgain(roomCode, socket.id));
      io.to(roomCode).emit('game-started');
      await publish(roomCode);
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
    console.log(`Reconnection attempt - Player ID: ${playerId}, Room: ${roomCode}`);
    
    try {
      // Verify the player exists in the game
      const player = await gameManager.getPlayerById(playerId);
      if (!player) {
        console.log(`Reconnection failed: Player ${playerId} not found`);
        socket.emit('reconnect-failed', 'Player not found');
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

// No browser is connected yet, so nobody should be shown as online
gameManager
  .markEveryoneDisconnected()
  .catch((error) => console.error('Could not reset connection statuses:', error))
  .finally(() => {
    httpServer.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  });