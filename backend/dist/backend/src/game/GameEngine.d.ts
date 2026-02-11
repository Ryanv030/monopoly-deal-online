import { PrismaClient } from '../generated/prisma';
import { AnyCard, PlayCardData } from '../../../shared/types';
export declare class GameEngine {
    private gameId;
    private prisma;
    constructor(gameId: string, prisma: PrismaClient);
    drawCards(playerId: string): Promise<AnyCard[]>;
    playCard(playerId: string, data: PlayCardData): Promise<any>;
    private playMoneyCard;
    private playPropertyCard;
    private playActionCard;
    private playRentCard;
    private updatePropertySet;
    private drawExtraCards;
    private stealProperty;
    private swapProperties;
    private stealPropertySet;
    private addBuildingToSet;
    private markDoubleRent;
    endTurn(playerId: string): Promise<string>;
    checkWinner(): Promise<string | null>;
}
//# sourceMappingURL=GameEngine.d.ts.map