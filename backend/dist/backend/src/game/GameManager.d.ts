import { PrismaClient } from '../generated/prisma';
import { Server } from 'socket.io';
import { Player, PlayerGameView, PlayCardData, AnyCard } from '../../../shared/types';
export declare class GameManager {
    private prisma;
    private io;
    private gameEngines;
    private socketToRoom;
    private socketToPlayer;
    constructor(prisma: PrismaClient, io: Server);
    createRoom(socketId: string, playerName: string): Promise<{
        roomCode: string;
        playerId: string;
    }>;
    joinRoom(socketId: string, roomCode: string, playerName: string): Promise<Player>;
    startGame(roomCode: string): Promise<void>;
    drawCards(socketId: string): Promise<AnyCard[]>;
    playCard(socketId: string, data: PlayCardData): Promise<any>;
    endTurn(socketId: string): Promise<string>;
    getGameState(roomCode: string, playerId: string): Promise<PlayerGameView>;
    checkWinCondition(roomCode: string): Promise<string | null>;
    getPlayersInRoom(roomCode: string): Promise<{
        name: string;
        id: string;
        createdAt: Date;
        updatedAt: Date;
        gameId: string;
        socketId: string | null;
        position: number;
        connectionStatus: import("../generated/prisma").$Enums.PlayerStatus;
        isHost: boolean;
    }[]>;
    getRoomBySocketId(socketId: string): Promise<string | undefined>;
    getPlayerIdBySocketId(socketId: string): Promise<string | undefined>;
    getSocketIdByPlayerId(playerId: string): Promise<string | null>;
    handleDisconnect(socketId: string): Promise<void>;
    reconnectPlayer(socketId: string, playerId: string, roomCode: string): Promise<void>;
    private generateRoomCode;
    private playerToClientFormat;
}
//# sourceMappingURL=GameManager.d.ts.map