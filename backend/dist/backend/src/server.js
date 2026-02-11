"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const http_1 = require("http");
const socket_io_1 = require("socket.io");
const cors_1 = __importDefault(require("cors"));
const dotenv_1 = __importDefault(require("dotenv"));
const prisma_1 = require("./generated/prisma");
const GameManager_1 = require("./game/GameManager");
dotenv_1.default.config();
const app = (0, express_1.default)();
const httpServer = (0, http_1.createServer)(app);
const io = new socket_io_1.Server(httpServer, {
    cors: {
        origin: process.env.CLIENT_URL || 'http://localhost:5173',
        credentials: true,
    },
});
const prisma = new prisma_1.PrismaClient();
const gameManager = new GameManager_1.GameManager(prisma, io);
app.use((0, cors_1.default)());
app.use(express_1.default.json());
app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});
io.on('connection', (socket) => {
    console.log(`Client connected: ${socket.id}`);
    socket.on('create-room', async (data) => {
        try {
            const result = await gameManager.createRoom(socket.id, data.playerName);
            socket.join(result.roomCode);
            socket.emit('room-created', result);
        }
        catch (error) {
            console.error('Error creating room:', error);
            socket.emit('error', 'Failed to create room');
        }
    });
    socket.on('join-room', async (data) => {
        try {
            const player = await gameManager.joinRoom(socket.id, data.roomCode, data.playerName);
            socket.join(data.roomCode);
            socket.emit('player-joined', player);
            socket.to(data.roomCode).emit('player-joined', player);
            const gameState = await gameManager.getGameState(data.roomCode, player.id);
            socket.emit('game-state-update', gameState);
        }
        catch (error) {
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
                io.to(player.socketId).emit('game-state-update', gameState);
            }
        }
        catch (error) {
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
            const playerId = await gameManager.getPlayerIdBySocketId(socket.id);
            if (playerId) {
                const gameState = await gameManager.getGameState(roomCode, playerId);
                io.to(roomCode).emit('game-state-update', gameState);
            }
        }
        catch (error) {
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
            // Update game state for all players
            const players = await gameManager.getPlayersInRoom(roomCode);
            for (const player of players) {
                const gameState = await gameManager.getGameState(roomCode, player.id);
                io.to(player.socketId).emit('game-state-update', gameState);
            }
            // Check for winner
            const winner = await gameManager.checkWinCondition(roomCode);
            if (winner) {
                io.to(roomCode).emit('game-won', winner);
            }
        }
        catch (error) {
            console.error('Error playing card:', error);
            socket.emit('error', error instanceof Error ? error.message : 'Failed to play card');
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
            io.to(roomCode).emit('turn-changed', nextPlayerId);
            // Update game state for all players
            const players = await gameManager.getPlayersInRoom(roomCode);
            for (const player of players) {
                const gameState = await gameManager.getGameState(roomCode, player.id);
                io.to(player.socketId).emit('game-state-update', gameState);
            }
        }
        catch (error) {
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
        }
        catch (error) {
            console.error('Error handling disconnect:', error);
        }
    });
    socket.on('reconnect-player', async (playerId, roomCode) => {
        try {
            await gameManager.reconnectPlayer(socket.id, playerId, roomCode);
            socket.join(roomCode);
            io.to(roomCode).emit('player-reconnected', playerId);
            const gameState = await gameManager.getGameState(roomCode, playerId);
            socket.emit('game-state-update', gameState);
        }
        catch (error) {
            console.error('Error reconnecting player:', error);
            socket.emit('error', error instanceof Error ? error.message : 'Failed to reconnect');
        }
    });
});
const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
//# sourceMappingURL=server.js.map