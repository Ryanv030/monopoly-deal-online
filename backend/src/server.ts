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

// Configure CORS for Express
const corsOptions = {
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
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
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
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

io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`);
  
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
      const player = await gameManager.joinRoom(socket.id, data.roomCode, data.playerName);
      socket.join(data.roomCode);
      
      // Send player ID back to the joiner
      socket.emit('room-joined', { playerId: player.id });
      
      // Notify all players in the room about the new player
      io.to(data.roomCode).emit('player-joined', player);
      
      // Send updated game state to all players in the room
      const players = await gameManager.getPlayersInRoom(data.roomCode);
      for (const p of players) {
        if (p.socketId) {
          const gameState = await gameManager.getGameState(data.roomCode, p.id);
          io.to(p.socketId).emit('game-state-update', gameState);
        }
      }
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
      
      await gameManager.startGame(roomCode);
      io.to(roomCode).emit('game-started');
      
      const players = await gameManager.getPlayersInRoom(roomCode);
      for (const player of players) {
        const gameState = await gameManager.getGameState(roomCode, player.id);
        io.to(player.socketId!).emit('game-state-update', gameState);
      }
    } catch (error) {
      console.error('Error starting game:', error);
      socket.emit('error', error instanceof Error ? error.message : 'Failed to start game');
    }
  });
  
  socket.on('draw-cards', async () => {
    try {
      const roomCode = await gameManager.getRoomBySocketId(socket.id);
      if (!roomCode) {
        socket.emit('error', 'Room not found');
        return;
      }
      
      const cards = await gameManager.drawCards(socket.id);
      socket.emit('cards-drawn', cards);
      
      // Update game state for all players after drawing
      const players = await gameManager.getPlayersInRoom(roomCode);
      for (const player of players) {
        const gameState = await gameManager.getGameState(roomCode, player.id);
        io.to(player.socketId!).emit('game-state-update', gameState);
      }
    } catch (error) {
      console.error('Error drawing cards:', error);
      socket.emit('error', error instanceof Error ? error.message : 'Failed to draw cards');
    }
  });
  
  socket.on('play-card', async (data) => {
    try {
      const roomCode = await gameManager.getRoomBySocketId(socket.id);
      if (!roomCode) {
        socket.emit('error', 'Room not found');
        return;
      }
      
      const result = await gameManager.playCard(socket.id, data);
      io.to(roomCode).emit('card-played', result);
      
      // Check for action requests (like payment requests)
      if (result.actionRequest) {
        const targetSocket = await gameManager.getSocketIdByPlayerId(result.actionRequest.targetPlayerId);
        if (targetSocket) {
          io.to(targetSocket).emit('action-request', result.actionRequest);
        }
      }

      // Handle plural action requests (standard rent, birthday)
      if (result.actionRequests) {
        for (const actionReq of result.actionRequests) {
          const targetSocket = await gameManager.getSocketIdByPlayerId(actionReq.targetPlayerId);
          if (targetSocket) {
            io.to(targetSocket).emit('action-request', actionReq);
          }
        }
      }
      
      // Update game state for all players
      const players = await gameManager.getPlayersInRoom(roomCode);
      for (const player of players) {
        const gameState = await gameManager.getGameState(roomCode, player.id);
        io.to(player.socketId!).emit('game-state-update', gameState);
      }
      
      // Check for winner
      const winner = await gameManager.checkWinCondition(roomCode);
      if (winner) {
        io.to(roomCode).emit('game-won', winner);
      }
    } catch (error) {
      console.error('Error playing card:', error);
      socket.emit('error', error instanceof Error ? error.message : 'Failed to play card');
    }
  });
  
  socket.on('discard-card', async (data) => {
    try {
      const roomCode = await gameManager.getRoomBySocketId(socket.id);
      if (!roomCode) {
        socket.emit('error', 'Room not found');
        return;
      }

      await gameManager.discardCard(socket.id, data.cardId);

      // Update game state for all players
      const players = await gameManager.getPlayersInRoom(roomCode);
      for (const player of players) {
        const gameState = await gameManager.getGameState(roomCode, player.id);
        io.to(player.socketId!).emit('game-state-update', gameState);
      }
    } catch (error) {
      console.error('Error discarding card:', error);
      socket.emit('error', error instanceof Error ? error.message : 'Failed to discard card');
    }
  });

  socket.on('resolve-payment', async (data) => {
    try {
      const roomCode = await gameManager.getRoomBySocketId(socket.id);
      if (!roomCode) {
        socket.emit('error', 'Room not found');
        return;
      }

      const result = await gameManager.resolvePayment(socket.id, data.actionId, data.paymentCardIds);

      io.to(roomCode).emit('payment-resolved', {
        debtorId: result.debtorId,
        creditorId: result.creditorId,
        paidAmount: result.paidAmount,
        actionId: data.actionId,
      });

      // Update game state for all players
      const players = await gameManager.getPlayersInRoom(roomCode);
      for (const player of players) {
        const gameState = await gameManager.getGameState(roomCode, player.id);
        io.to(player.socketId!).emit('game-state-update', gameState);
      }
    } catch (error) {
      console.error('Error resolving payment:', error);
      socket.emit('error', error instanceof Error ? error.message : 'Failed to resolve payment');
    }
  });

  socket.on('end-turn', async () => {
    try {
      const roomCode = await gameManager.getRoomBySocketId(socket.id);
      if (!roomCode) {
        socket.emit('error', 'Room not found');
        return;
      }
      
      const nextPlayerId = await gameManager.endTurn(socket.id);
      
      // Small delay to ensure database is fully updated
      await new Promise(resolve => setTimeout(resolve, 200));
      
      // Update game state for all players FIRST
      const players = await gameManager.getPlayersInRoom(roomCode);
      for (const player of players) {
        const gameState = await gameManager.getGameState(roomCode, player.id);
        console.log(`Sending game state to ${player.name}:`, {
          isTheirTurn: gameState.currentPlayerId === player.id,
          cardsDrawnThisTurn: gameState.cardsDrawnThisTurn,
          currentPlayerId: gameState.currentPlayerId,
        });
        io.to(player.socketId!).emit('game-state-update', gameState);
      }
      
      // Then emit turn-changed event AFTER game states are sent
      io.to(roomCode).emit('turn-changed', nextPlayerId);
    } catch (error) {
      console.error('Error ending turn:', error);
      socket.emit('error', error instanceof Error ? error.message : 'Failed to end turn');
    }
  });
  
  socket.on('disconnect', async () => {
    console.log(`Client disconnected: ${socket.id}`);
    try {
      await gameManager.handleDisconnect(socket.id);
      const roomCode = await gameManager.getRoomBySocketId(socket.id);
      if (roomCode) {
        const playerId = await gameManager.getPlayerIdBySocketId(socket.id);
        if (playerId) {
          io.to(roomCode).emit('player-left', playerId);
        }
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
      
      console.log(`Found player: ${player.name}`);
      
      // Verify the room exists
      const game = await gameManager.getGameByRoomCode(roomCode);
      if (!game) {
        console.log(`Reconnection failed: Room ${roomCode} not found`);
        socket.emit('reconnect-failed', 'Game not found');
        return;
      }
      
      console.log(`Found game: ${game.roomCode}, Status: ${game.status}`);
      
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
      
      // Send current game state
      const gameState = await gameManager.getGameState(roomCode, playerId);
      socket.emit('game-state-update', gameState);
    } catch (error) {
      console.error('Error reconnecting player:', error);
      socket.emit('reconnect-failed', error instanceof Error ? error.message : 'Failed to reconnect');
    }
  });
});

const PORT = process.env.PORT || 3001;

httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});