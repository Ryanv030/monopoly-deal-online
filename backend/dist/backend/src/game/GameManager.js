"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GameManager = void 0;
const cards_1 = require("../../../shared/cards");
const GameEngine_1 = require("./GameEngine");
class GameManager {
    constructor(prisma, io) {
        this.gameEngines = new Map();
        this.socketToRoom = new Map();
        this.socketToPlayer = new Map();
        this.prisma = prisma;
        this.io = io;
    }
    async createRoom(socketId, playerName) {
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
    async joinRoom(socketId, roomCode, playerName) {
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
    async startGame(roomCode) {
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
        const deck = (0, cards_1.createDeck)();
        // Deal 5 cards to each player
        const hands = new Map();
        for (const player of game.players) {
            hands.set(player.id, deck.splice(0, 5));
        }
        // Save initial hands
        for (const [playerId, cards] of hands) {
            await this.prisma.playerHand.update({
                where: { playerId },
                data: { cards: cards },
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
                drawPile: deck,
                discardPile: [],
            },
        });
        // Create game engine instance
        const engine = new GameEngine_1.GameEngine(game.id, this.prisma);
        this.gameEngines.set(roomCode, engine);
    }
    async drawCards(socketId) {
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
    async playCard(socketId, data) {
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
    async endTurn(socketId) {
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
    async getGameState(roomCode, playerId) {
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
        const players = game.players.map(p => ({
            id: p.id,
            name: p.name,
            socketId: p.socketId || undefined,
            position: p.position,
            isHost: p.isHost,
            isCurrentPlayer: p.id === game.currentPlayerId,
            handCount: p.hand?.cards?.length || 0,
            bankValue: p.bank?.total || 0,
            propertySets: p.properties?.propertySets || [],
            connected: p.connectionStatus === 'CONNECTED',
        }));
        const currentPlayerIndex = game.players.findIndex(p => p.id === game.currentPlayerId);
        return {
            roomCode,
            status: game.status,
            players,
            currentPlayerId: game.currentPlayerId,
            currentPlayerIndex,
            turnNumber: game.turnNumber,
            actionsLeft: game.actionsLeft,
            winnerId: game.winnerId,
            drawPileCount: game.gameState?.drawPile?.length || 0,
            discardPileTop: game.gameState?.discardPile?.[0],
            myHand: player.hand?.cards || [],
            myBank: player.bank?.cards || [],
            myProperties: player.properties?.propertySets || [],
        };
    }
    async checkWinCondition(roomCode) {
        const engine = this.gameEngines.get(roomCode);
        if (!engine) {
            throw new Error('Game engine not found');
        }
        return await engine.checkWinner();
    }
    async getPlayersInRoom(roomCode) {
        const game = await this.prisma.game.findUnique({
            where: { roomCode },
            include: { players: true },
        });
        return game?.players || [];
    }
    async getRoomBySocketId(socketId) {
        return this.socketToRoom.get(socketId);
    }
    async getPlayerIdBySocketId(socketId) {
        return this.socketToPlayer.get(socketId);
    }
    async getSocketIdByPlayerId(playerId) {
        const player = await this.prisma.player.findUnique({
            where: { id: playerId },
        });
        return player?.socketId || null;
    }
    async handleDisconnect(socketId) {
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
    async reconnectPlayer(socketId, playerId, roomCode) {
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
    generateRoomCode() {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        let code = '';
        for (let i = 0; i < 6; i++) {
            code += chars[Math.floor(Math.random() * chars.length)];
        }
        return code;
    }
    playerToClientFormat(player, currentPlayerId) {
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
exports.GameManager = GameManager;
//# sourceMappingURL=GameManager.js.map