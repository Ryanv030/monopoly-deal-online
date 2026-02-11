"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GameEngine = void 0;
const types_1 = require("../../../shared/types");
const cards_1 = require("../../../shared/cards");
class GameEngine {
    constructor(gameId, prisma) {
        this.gameId = gameId;
        this.prisma = prisma;
    }
    async drawCards(playerId) {
        const game = await this.prisma.game.findUnique({
            where: { id: this.gameId },
            include: { gameState: true },
        });
        if (!game || game.currentPlayerId !== playerId) {
            throw new Error('Not your turn');
        }
        if (game.actionsLeft !== 3) {
            throw new Error('You can only draw cards at the start of your turn');
        }
        const drawPile = game.gameState?.drawPile || [];
        const discardPile = game.gameState?.discardPile || [];
        // Draw 2 cards (or reshuffle if needed)
        const cardsToDraw = 2;
        let drawnCards = [];
        let updatedDrawPile = [...drawPile];
        let updatedDiscardPile = [...discardPile];
        for (let i = 0; i < cardsToDraw; i++) {
            if (updatedDrawPile.length === 0) {
                // Reshuffle discard pile into draw pile
                updatedDrawPile = (0, cards_1.shuffleDeck)(updatedDiscardPile);
                updatedDiscardPile = [];
            }
            if (updatedDrawPile.length > 0) {
                drawnCards.push(updatedDrawPile.shift());
            }
        }
        // Add cards to player's hand
        const playerHand = await this.prisma.playerHand.findUnique({
            where: { playerId },
        });
        const currentHand = playerHand?.cards || [];
        const newHand = [...currentHand, ...drawnCards];
        await this.prisma.playerHand.update({
            where: { playerId },
            data: { cards: newHand },
        });
        // Update game state
        await this.prisma.gameState.update({
            where: { gameId: this.gameId },
            data: {
                drawPile: updatedDrawPile,
                discardPile: updatedDiscardPile,
            },
        });
        // Record action
        await this.prisma.gameAction.create({
            data: {
                gameId: this.gameId,
                playerId,
                actionType: 'draw',
                payload: { cardsDrawn: drawnCards.length },
            },
        });
        return drawnCards;
    }
    async playCard(playerId, data) {
        const game = await this.prisma.game.findUnique({
            where: { id: this.gameId },
        });
        if (!game || game.currentPlayerId !== playerId) {
            throw new Error('Not your turn');
        }
        if (game.actionsLeft <= 0) {
            throw new Error('No actions left');
        }
        // Get player's hand
        const playerHand = await this.prisma.playerHand.findUnique({
            where: { playerId },
        });
        const hand = playerHand?.cards || [];
        const cardIndex = hand.findIndex(c => c.id === data.cardId);
        if (cardIndex === -1) {
            throw new Error('Card not in hand');
        }
        const card = hand[cardIndex];
        let result = { playerId, card };
        // Handle different card types
        switch (card.type) {
            case types_1.CardType.MONEY:
                await this.playMoneyCard(playerId, card);
                break;
            case types_1.CardType.PROPERTY:
            case types_1.CardType.PROPERTY_WILDCARD:
                await this.playPropertyCard(playerId, card, data.propertySetId);
                break;
            case types_1.CardType.ACTION:
                result = await this.playActionCard(playerId, card, data);
                break;
            case types_1.CardType.RENT:
                result = await this.playRentCard(playerId, card, data);
                break;
        }
        // Remove card from hand
        hand.splice(cardIndex, 1);
        await this.prisma.playerHand.update({
            where: { playerId },
            data: { cards: hand },
        });
        // Decrement actions left
        await this.prisma.game.update({
            where: { id: this.gameId },
            data: { actionsLeft: game.actionsLeft - 1 },
        });
        // Record action
        await this.prisma.gameAction.create({
            data: {
                gameId: this.gameId,
                playerId,
                actionType: 'play-card',
                payload: data,
            },
        });
        return result;
    }
    async playMoneyCard(playerId, card) {
        const playerBank = await this.prisma.playerBank.findUnique({
            where: { playerId },
        });
        const bankCards = playerBank?.cards || [];
        bankCards.push(card);
        const totalValue = bankCards.reduce((sum, c) => sum + c.value, 0);
        await this.prisma.playerBank.update({
            where: { playerId },
            data: {
                cards: bankCards,
                total: totalValue,
            },
        });
    }
    async playPropertyCard(playerId, card, propertySetId) {
        const playerProps = await this.prisma.playerProperties.findUnique({
            where: { playerId },
        });
        let propertySets = playerProps?.propertySets || [];
        if (propertySetId) {
            // Add to existing set
            const setIndex = propertySets.findIndex(s => s.id === propertySetId);
            if (setIndex !== -1) {
                propertySets[setIndex].properties.push(card);
                propertySets[setIndex] = this.updatePropertySet(propertySets[setIndex]);
            }
        }
        else {
            // Create new set
            const color = card.type === types_1.CardType.PROPERTY
                ? card.color
                : card.colors[0];
            const newSet = {
                id: `set-${Date.now()}-${Math.random()}`,
                color,
                properties: [card],
                hasHouse: false,
                hasHotel: false,
                isComplete: false,
                maxSize: cards_1.PROPERTY_SET_SIZES[color],
                rentValue: 0,
            };
            propertySets.push(this.updatePropertySet(newSet));
        }
        await this.prisma.playerProperties.update({
            where: { playerId },
            data: { propertySets: propertySets },
        });
    }
    async playActionCard(playerId, card, data) {
        const actionCard = card;
        switch (actionCard.actionType) {
            case types_1.ActionType.PASS_GO:
                // Draw 2 extra cards
                await this.drawExtraCards(playerId, 2);
                break;
            case types_1.ActionType.SLY_DEAL:
                // Steal a property (not from complete set)
                if (data.targetPlayerId && data.targetCardId) {
                    await this.stealProperty(playerId, data.targetPlayerId, data.targetCardId, false);
                }
                break;
            case types_1.ActionType.FORCE_DEAL:
                // Swap properties
                if (data.targetPlayerId && data.targetCardId && data.propertySetId) {
                    await this.swapProperties(playerId, data.targetPlayerId, data.targetCardId, data.propertySetId);
                }
                break;
            case types_1.ActionType.DEAL_BREAKER:
                // Steal complete set
                if (data.targetPlayerId && data.propertySetId) {
                    await this.stealPropertySet(playerId, data.targetPlayerId, data.propertySetId);
                }
                break;
            case types_1.ActionType.DEBT_COLLECTOR:
                // Request 5M from target
                return {
                    playerId,
                    card,
                    actionRequest: {
                        actionId: `action-${Date.now()}`,
                        type: 'payment',
                        fromPlayerId: playerId,
                        targetPlayerId: data.targetPlayerId,
                        amount: 5,
                    },
                };
            case types_1.ActionType.ITS_MY_BIRTHDAY:
                // Request 2M from all players
                const players = await this.prisma.player.findMany({
                    where: {
                        gameId: this.gameId,
                        id: { not: playerId },
                    },
                });
                return {
                    playerId,
                    card,
                    actionRequests: players.map(p => ({
                        actionId: `action-${Date.now()}-${p.id}`,
                        type: 'payment',
                        fromPlayerId: playerId,
                        targetPlayerId: p.id,
                        amount: 2,
                    })),
                };
            case types_1.ActionType.HOUSE:
            case types_1.ActionType.HOTEL:
                // Add to complete set
                if (data.propertySetId) {
                    await this.addBuildingToSet(playerId, data.propertySetId, actionCard.actionType === types_1.ActionType.HOTEL);
                }
                break;
            case types_1.ActionType.JUST_SAY_NO:
                // This card stays in hand until needed
                break;
            case types_1.ActionType.DOUBLE_THE_RENT:
                // Mark next rent as doubled
                await this.markDoubleRent(playerId);
                break;
        }
        // Add action cards to discard pile
        const gameState = await this.prisma.gameState.findUnique({
            where: { gameId: this.gameId },
        });
        const discardPile = gameState?.discardPile || [];
        discardPile.unshift(card);
        await this.prisma.gameState.update({
            where: { gameId: this.gameId },
            data: { discardPile: discardPile },
        });
        return { playerId, card };
    }
    async playRentCard(playerId, card, data) {
        // Implementation for rent cards
        // This would calculate rent based on properties and charge other players
        return { playerId, card };
    }
    updatePropertySet(set) {
        const actualProperties = set.properties.filter(p => {
            if (p.type === types_1.CardType.PROPERTY) {
                return p.color === set.color;
            }
            else {
                return p.colors.includes(set.color);
            }
        });
        const isComplete = actualProperties.length >= set.maxSize;
        let rentValue = 0;
        if (actualProperties.length > 0) {
            const rentValues = cards_1.PROPERTY_RENT_VALUES[set.color];
            const index = Math.min(actualProperties.length - 1, rentValues.length - 1);
            rentValue = rentValues[index] || 0;
            if (set.hasHouse)
                rentValue += 3;
            if (set.hasHotel)
                rentValue += 4;
        }
        return {
            ...set,
            isComplete,
            rentValue,
        };
    }
    async drawExtraCards(playerId, count) {
        const gameState = await this.prisma.gameState.findUnique({
            where: { gameId: this.gameId },
        });
        let drawPile = gameState?.drawPile || [];
        let discardPile = gameState?.discardPile || [];
        const drawnCards = [];
        for (let i = 0; i < count; i++) {
            if (drawPile.length === 0) {
                drawPile = (0, cards_1.shuffleDeck)(discardPile);
                discardPile = [];
            }
            if (drawPile.length > 0) {
                drawnCards.push(drawPile.shift());
            }
        }
        const playerHand = await this.prisma.playerHand.findUnique({
            where: { playerId },
        });
        const hand = playerHand?.cards || [];
        hand.push(...drawnCards);
        await this.prisma.playerHand.update({
            where: { playerId },
            data: { cards: hand },
        });
        await this.prisma.gameState.update({
            where: { gameId: this.gameId },
            data: { drawPile: drawPile, discardPile: discardPile },
        });
    }
    async stealProperty(fromPlayerId, targetPlayerId, targetCardId, allowComplete) {
        // Implementation for stealing properties
    }
    async swapProperties(playerId, targetPlayerId, targetCardId, myCardId) {
        // Implementation for swapping properties
    }
    async stealPropertySet(playerId, targetPlayerId, setId) {
        // Implementation for stealing complete sets
    }
    async addBuildingToSet(playerId, setId, isHotel) {
        const playerProps = await this.prisma.playerProperties.findUnique({
            where: { playerId },
        });
        const sets = playerProps?.propertySets || [];
        const setIndex = sets.findIndex(s => s.id === setId);
        if (setIndex !== -1 && sets[setIndex].isComplete) {
            if (isHotel) {
                if (sets[setIndex].hasHouse) {
                    sets[setIndex].hasHotel = true;
                }
            }
            else {
                sets[setIndex].hasHouse = true;
            }
            sets[setIndex] = this.updatePropertySet(sets[setIndex]);
            await this.prisma.playerProperties.update({
                where: { playerId },
                data: { propertySets: sets },
            });
        }
    }
    async markDoubleRent(playerId) {
        // Mark that next rent is doubled
        // This would need additional state tracking
    }
    async endTurn(playerId) {
        const game = await this.prisma.game.findUnique({
            where: { id: this.gameId },
            include: { players: true },
        });
        if (!game || game.currentPlayerId !== playerId) {
            throw new Error('Not your turn');
        }
        // Check hand limit (max 7 cards)
        const playerHand = await this.prisma.playerHand.findUnique({
            where: { playerId },
        });
        const hand = playerHand?.cards || [];
        if (hand.length > 7) {
            throw new Error('Must discard down to 7 cards before ending turn');
        }
        // Find next player
        const currentIndex = game.players.findIndex(p => p.id === playerId);
        const nextIndex = (currentIndex + 1) % game.players.length;
        const nextPlayer = game.players[nextIndex];
        // Update game state
        await this.prisma.game.update({
            where: { id: this.gameId },
            data: {
                currentPlayerId: nextPlayer.id,
                turnNumber: game.turnNumber + 1,
                actionsLeft: 3,
            },
        });
        // Record action
        await this.prisma.gameAction.create({
            data: {
                gameId: this.gameId,
                playerId,
                actionType: 'end-turn',
                payload: {},
            },
        });
        return nextPlayer.id;
    }
    async checkWinner() {
        const game = await this.prisma.game.findUnique({
            where: { id: this.gameId },
            include: {
                players: {
                    include: { properties: true },
                },
            },
        });
        if (!game)
            return null;
        for (const player of game.players) {
            const propertySets = player.properties?.propertySets || [];
            const completeSets = propertySets.filter(s => s.isComplete);
            if (completeSets.length >= 3) {
                await this.prisma.game.update({
                    where: { id: this.gameId },
                    data: {
                        winnerId: player.id,
                        status: 'COMPLETED',
                    },
                });
                return player.id;
            }
        }
        return null;
    }
}
exports.GameEngine = GameEngine;
//# sourceMappingURL=GameEngine.js.map