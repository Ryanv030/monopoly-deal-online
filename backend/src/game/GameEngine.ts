import { PrismaClient } from '@prisma/client';
import {
  AnyCard,
  PlayCardData,
  PropertySet,
  CardType,
  ActionType,
  PropertyCard,
  PropertyWildcard,
  PropertyColor,
  RentCard,
  RentType,
  PendingAction,
  ActionCard,
} from '../../../shared/types';
import { PROPERTY_SET_SIZES, PROPERTY_RENT_VALUES, shuffleDeck } from '../../../shared/cards';

export class GameEngine {
  private gameId: string;
  private prisma: PrismaClient;
  private pendingActions: Map<string, any> = new Map();

  constructor(gameId: string, prisma: PrismaClient) {
    this.gameId = gameId;
    this.prisma = prisma;
  }

  storePendingAction(actionId: string, action: any) {
    this.pendingActions.set(actionId, action);
  }

  getPendingAction(actionId: string) {
    return this.pendingActions.get(actionId);
  }

  clearPendingAction(actionId: string) {
    this.pendingActions.delete(actionId);
  }

  getPendingActionsForPlayer(playerId: string) {
    const actions: any[] = [];
    for (const [, action] of this.pendingActions) {
      if (action.targetPlayerId === playerId) {
        actions.push(action);
      }
    }
    return actions;
  }
  
  async drawCards(playerId: string): Promise<AnyCard[]> {
    const game = await this.prisma.game.findUnique({
      where: { id: this.gameId },
      include: { gameState: true },
    });
    
    if (!game || game.currentPlayerId !== playerId) {
      throw new Error('Not your turn');
    }
    
    // Check if cards have already been drawn this turn
    if (game.cardsDrawnThisTurn) {
      throw new Error('You have already drawn cards this turn');
    }
    
    const drawPile = (game.gameState?.drawPile as unknown as AnyCard[]) || [];
    const discardPile = (game.gameState?.discardPile as unknown as AnyCard[]) || [];

    // Check player's current hand size to determine draw count
    const playerHand = await this.prisma.playerHand.findUnique({
      where: { playerId },
    });
    const currentHand = (playerHand?.cards as unknown as AnyCard[]) || [];

    // Draw 5 cards if hand is empty, otherwise draw 2
    const cardsToDraw = currentHand.length === 0 ? 5 : 2;
    let drawnCards: AnyCard[] = [];
    let updatedDrawPile = [...drawPile];
    let updatedDiscardPile = [...discardPile];
    
    for (let i = 0; i < cardsToDraw; i++) {
      if (updatedDrawPile.length === 0) {
        // Reshuffle discard pile into draw pile
        updatedDrawPile = shuffleDeck(updatedDiscardPile);
        updatedDiscardPile = [];
      }
      
      if (updatedDrawPile.length > 0) {
        drawnCards.push(updatedDrawPile.shift()!);
      }
    }
    
    // Add drawn cards to player's hand
    const newHand = [...currentHand, ...drawnCards];
    
    await this.prisma.playerHand.update({
      where: { playerId },
      data: { cards: newHand as any },
    });
    
    // Update game state and mark that cards have been drawn (set actionsLeft to 3 to indicate turn has started)
    await this.prisma.gameState.update({
      where: { gameId: this.gameId },
      data: {
        drawPile: updatedDrawPile as any,
        discardPile: updatedDiscardPile as any,
      },
    });
    
    // Update game to indicate cards were drawn
    await this.prisma.game.update({
      where: { id: this.gameId },
      data: { 
        cardsDrawnThisTurn: true,
        actionsLeft: 3  // Player still has 3 actions to play cards
      },
    });
    
    // Record action
    await this.prisma.gameAction.create({
      data: {
        gameId: this.gameId,
        playerId,
        actionType: 'draw',
        payload: { cardsDrawn: drawnCards.length } as any,
      },
    });
    
    return drawnCards;
  }
  
  async playCard(playerId: string, data: PlayCardData) {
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
    
    const hand = (playerHand?.cards as unknown as AnyCard[]) || [];
    const cardIndex = hand.findIndex(c => c.id === data.cardId);
    
    if (cardIndex === -1) {
      throw new Error('Card not in hand');
    }
    
    const card = hand[cardIndex];
    let result: any = { playerId, card };
    
    // Handle different card types
    switch (card.type) {
      case CardType.MONEY:
        await this.playMoneyCard(playerId, card);
        break;
        
      case CardType.PROPERTY:
      case CardType.PROPERTY_WILDCARD:
        await this.playPropertyCard(playerId, card as PropertyCard | PropertyWildcard, data.propertySetId);
        break;
        
      case CardType.ACTION:
        // Check if player wants to bank this action card as money
        if (data.playAsMoney) {
          if (card.value <= 0) {
            throw new Error('This action card has no monetary value and cannot be banked');
          }
          await this.playMoneyCard(playerId, card);
        } else {
          result = await this.playActionCard(playerId, card, data);
        }
        break;

      case CardType.RENT:
        if (data.playAsMoney) {
          if (card.value <= 0) {
            throw new Error('This rent card has no monetary value and cannot be banked');
          }
          await this.playMoneyCard(playerId, card);
        } else {
          result = await this.playRentCard(playerId, card, data);
        }
        break;
    }
    
    // Remove card from hand
    hand.splice(cardIndex, 1);
    await this.prisma.playerHand.update({
      where: { playerId },
      data: { cards: hand as any },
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
        payload: data as any,
      },
    });
    
    return result;
  }
  
  private async playMoneyCard(playerId: string, card: AnyCard) {
    const playerBank = await this.prisma.playerBank.findUnique({
      where: { playerId },
    });
    
    const bankCards = (playerBank?.cards as unknown as AnyCard[]) || [];
    bankCards.push(card);
    
    const totalValue = bankCards.reduce((sum, c) => sum + c.value, 0);
    
    await this.prisma.playerBank.update({
      where: { playerId },
      data: {
        cards: bankCards as any,
        total: totalValue,
      },
    });
  }
  
  private async playPropertyCard(
    playerId: string, 
    card: PropertyCard | PropertyWildcard,
    propertySetId?: string
  ) {
    const playerProps = await this.prisma.playerProperties.findUnique({
      where: { playerId },
    });
    
    let propertySets = (playerProps?.propertySets as unknown as PropertySet[]) || [];
    
    if (propertySetId) {
      // Add to existing set
      const setIndex = propertySets.findIndex(s => s.id === propertySetId);
      if (setIndex !== -1) {
        propertySets[setIndex].properties.push(card);
        propertySets[setIndex] = this.updatePropertySet(propertySets[setIndex]);

        // Handle overflow: if set exceeds max size, move excess to new set
        const set = propertySets[setIndex];
        if (set.properties.length > set.maxSize) {
          const excessCards = set.properties.splice(set.maxSize);
          propertySets[setIndex] = this.updatePropertySet(set);

          // Create new incomplete sets for excess cards
          for (const excessCard of excessCards) {
            const excessColor = excessCard.type === CardType.PROPERTY
              ? (excessCard as PropertyCard).color
              : (excessCard as PropertyWildcard).colors[0];

            const overflowSet: PropertySet = {
              id: `set-overflow-${Date.now()}-${Math.random()}`,
              color: excessColor,
              properties: [excessCard],
              hasHouse: false,
              hasHotel: false,
              isComplete: false,
              maxSize: PROPERTY_SET_SIZES[excessColor],
              rentValue: 0,
            };
            propertySets.push(this.updatePropertySet(overflowSet));
          }
        }
      }
    } else {
      const color = card.type === CardType.PROPERTY
        ? card.color
        : (card as PropertyWildcard).colors[0];

      // Auto-assign to existing incomplete set of same color
      const existingSetIndex = propertySets.findIndex(
        s => s.color === color && !s.isComplete
      );

      if (existingSetIndex !== -1) {
        propertySets[existingSetIndex].properties.push(card);
        propertySets[existingSetIndex] = this.updatePropertySet(propertySets[existingSetIndex]);

        // Handle overflow: if set exceeds max size, move excess to new set
        const set = propertySets[existingSetIndex];
        if (set.properties.length > set.maxSize) {
          const excessCards = set.properties.splice(set.maxSize);
          propertySets[existingSetIndex] = this.updatePropertySet(set);

          for (const excessCard of excessCards) {
            const excessColor = excessCard.type === CardType.PROPERTY
              ? (excessCard as PropertyCard).color
              : (excessCard as PropertyWildcard).colors[0];

            const overflowSet: PropertySet = {
              id: `set-overflow-${Date.now()}-${Math.random()}`,
              color: excessColor,
              properties: [excessCard],
              hasHouse: false,
              hasHotel: false,
              isComplete: false,
              maxSize: PROPERTY_SET_SIZES[excessColor],
              rentValue: 0,
            };
            propertySets.push(this.updatePropertySet(overflowSet));
          }
        }
      } else {
        // Create new set
        const newSet: PropertySet = {
          id: `set-${Date.now()}-${Math.random()}`,
          color,
          properties: [card],
          hasHouse: false,
          hasHotel: false,
          isComplete: false,
          maxSize: PROPERTY_SET_SIZES[color],
          rentValue: 0,
        };

        propertySets.push(this.updatePropertySet(newSet));
      }
    }

    await this.prisma.playerProperties.update({
      where: { playerId },
      data: { propertySets: propertySets as any },
    });
  }
  
  private async playActionCard(playerId: string, card: AnyCard, data: PlayCardData) {
    const actionCard = card as any;
    
    switch (actionCard.actionType) {
      case ActionType.PASS_GO:
        // Draw 2 extra cards
        const extraCards = await this.drawExtraCards(playerId, 2);
        return {
          playerId,
          card,
          extraCardsDrawn: extraCards,
          message: `Drew ${extraCards.length} extra cards!`
        };
        break;
        
      case ActionType.SLY_DEAL:
        // Steal a property (not from complete set)
        if (data.targetPlayerId && data.targetCardId) {
          await this.stealProperty(playerId, data.targetPlayerId, data.targetCardId, false);
        }
        break;
        
      case ActionType.FORCE_DEAL:
        // Swap properties
        if (data.targetPlayerId && data.targetCardId && data.propertySetId) {
          await this.swapProperties(playerId, data.targetPlayerId, data.targetCardId, data.propertySetId);
        }
        break;
        
      case ActionType.DEAL_BREAKER:
        // Steal complete set
        if (data.targetPlayerId && data.propertySetId) {
          await this.stealPropertySet(playerId, data.targetPlayerId, data.propertySetId);
        }
        break;
        
      case ActionType.DEBT_COLLECTOR: {
        // Request 5M from target
        const debtActionRequest = {
          actionId: `action-${Date.now()}`,
          type: 'payment' as const,
          fromPlayerId: playerId,
          targetPlayerId: data.targetPlayerId,
          amount: 5,
        };
        this.storePendingAction(debtActionRequest.actionId, debtActionRequest);
        return {
          playerId,
          card,
          actionRequest: debtActionRequest,
        };
      }
        
      case ActionType.ITS_MY_BIRTHDAY: {
        // Request 2M from all players
        const birthdayPlayers = await this.prisma.player.findMany({
          where: {
            gameId: this.gameId,
            id: { not: playerId },
          },
        });

        const birthdayRequests = birthdayPlayers.map(p => ({
          actionId: `action-${Date.now()}-${p.id}`,
          type: 'payment' as const,
          fromPlayerId: playerId,
          targetPlayerId: p.id,
          amount: 2,
        }));

        for (const req of birthdayRequests) {
          this.storePendingAction(req.actionId, req);
        }

        return {
          playerId,
          card,
          actionRequests: birthdayRequests,
        };
      }
        
      case ActionType.HOUSE:
      case ActionType.HOTEL:
        // Add to complete set
        if (data.propertySetId) {
          await this.addBuildingToSet(playerId, data.propertySetId, actionCard.actionType === ActionType.HOTEL);
        }
        break;
        
      case ActionType.JUST_SAY_NO:
        // This card stays in hand until needed
        break;
        
      case ActionType.DOUBLE_THE_RENT:
        // Validate: Must be played WITH a rent card in same turn
        // This means player needs at least 2 actions left (1 for Double, 1 for Rent)
        const gameForDouble = await this.prisma.game.findUnique({
          where: { id: this.gameId },
        });

        if (!gameForDouble || gameForDouble.actionsLeft < 2) {
          throw new Error('Double The Rent requires at least 2 actions remaining to also play a rent card');
        }

        // Check if player has a rent card in hand to play after this
        const handForDouble = await this.prisma.playerHand.findUnique({
          where: { playerId },
        });
        const cardsInHand = (handForDouble?.cards as unknown as AnyCard[]) || [];
        const hasRentCard = cardsInHand.some(c => c.type === CardType.RENT);

        if (!hasRentCard) {
          throw new Error('Cannot play Double The Rent without a rent card in hand');
        }

        await this.markDoubleRent(playerId);
        break;
    }
    
    // Add action cards to discard pile
    const gameState = await this.prisma.gameState.findUnique({
      where: { gameId: this.gameId },
    });
    
    const discardPile = (gameState?.discardPile as unknown as AnyCard[]) || [];
    discardPile.unshift(card);
    
    await this.prisma.gameState.update({
      where: { gameId: this.gameId },
      data: { discardPile: discardPile as any },
    });
    
    return { playerId, card };
  }
  
  private async playRentCard(playerId: string, card: AnyCard, data: PlayCardData) {
    const rentCard = card as RentCard;
    const rentColor = data.rentColor;

    if (!rentColor) {
      throw new Error('Must specify a color to charge rent for');
    }

    // For standard rent cards, must be one of the colors on the card
    if (rentCard.rentType === RentType.STANDARD) {
      if (!rentCard.colors?.includes(rentColor)) {
        throw new Error('Rent color must match one of the colors on the rent card');
      }
    }

    // Get player's property sets to find rent amount
    const playerProps = await this.prisma.playerProperties.findUnique({
      where: { playerId },
    });

    const propertySets = (playerProps?.propertySets as unknown as PropertySet[]) || [];
    const matchingSet = propertySets.find(s => s.color === rentColor);

    if (!matchingSet || matchingSet.properties.length === 0) {
      throw new Error('Must own at least one property of the chosen color to charge rent');
    }

    // Calculate rent value (already includes house/hotel bonuses from updatePropertySet)
    let rentAmount = matchingSet.rentValue;

    // Check for double rent modifier (will be set by markDoubleRent)
    const game = await this.prisma.game.findUnique({
      where: { id: this.gameId },
    });

    if ((game as any).doubleRentActive) {
      rentAmount *= 2;
      // Clear the double rent flag
      await this.prisma.game.update({
        where: { id: this.gameId },
        data: { doubleRentActive: false } as any,
      });
    }

    // Add card to discard pile
    const gameState = await this.prisma.gameState.findUnique({
      where: { gameId: this.gameId },
    });

    const discardPile = (gameState?.discardPile as unknown as AnyCard[]) || [];
    discardPile.unshift(card);

    await this.prisma.gameState.update({
      where: { gameId: this.gameId },
      data: { discardPile: discardPile as any },
    });

    // Determine targets based on rent type
    if (rentCard.rentType === RentType.WILD) {
      // Wild rent targets a single opponent
      if (!data.targetPlayerId) {
        throw new Error('Wild rent requires a target player');
      }

      const wildRentRequest = {
        actionId: `rent-${Date.now()}`,
        type: 'payment' as const,
        fromPlayerId: playerId,
        targetPlayerId: data.targetPlayerId,
        amount: rentAmount,
        rentColor,
      };
      this.storePendingAction(wildRentRequest.actionId, wildRentRequest);

      return {
        playerId,
        card,
        actionRequest: wildRentRequest,
      };
    } else {
      // Standard rent targets all opponents
      const rentPlayers = await this.prisma.player.findMany({
        where: {
          gameId: this.gameId,
          id: { not: playerId },
        },
      });

      const rentRequests = rentPlayers.map(p => ({
        actionId: `rent-${Date.now()}-${p.id}`,
        type: 'payment' as const,
        fromPlayerId: playerId,
        targetPlayerId: p.id,
        amount: rentAmount,
        rentColor,
      }));

      for (const req of rentRequests) {
        this.storePendingAction(req.actionId, req);
      }

      return {
        playerId,
        card,
        actionRequests: rentRequests,
      };
    }
  }
  
  private updatePropertySet(set: PropertySet): PropertySet {
    const actualProperties = set.properties.filter(p => {
      if (p.type === CardType.PROPERTY) {
        return (p as PropertyCard).color === set.color;
      } else {
        return (p as PropertyWildcard).colors.includes(set.color);
      }
    });
    
    const isComplete = actualProperties.length >= set.maxSize;
    let rentValue = 0;
    
    if (actualProperties.length > 0) {
      const rentValues = PROPERTY_RENT_VALUES[set.color];
      const index = Math.min(actualProperties.length - 1, rentValues.length - 1);
      rentValue = rentValues[index] || 0;
      
      if (set.hasHouse) rentValue += 3;
      if (set.hasHotel) rentValue += 4;
    }
    
    return {
      ...set,
      isComplete,
      rentValue,
    };
  }
  
  private async drawExtraCards(playerId: string, count: number): Promise<AnyCard[]> {
    const gameState = await this.prisma.gameState.findUnique({
      where: { gameId: this.gameId },
    });
    
    let drawPile = (gameState?.drawPile as unknown as AnyCard[]) || [];
    let discardPile = (gameState?.discardPile as unknown as AnyCard[]) || [];
    const drawnCards: AnyCard[] = [];
    
    for (let i = 0; i < count; i++) {
      if (drawPile.length === 0) {
        drawPile = shuffleDeck(discardPile);
        discardPile = [];
      }
      
      if (drawPile.length > 0) {
        drawnCards.push(drawPile.shift()!);
      }
    }
    
    const playerHand = await this.prisma.playerHand.findUnique({
      where: { playerId },
    });
    
    const hand = (playerHand?.cards as unknown as AnyCard[]) || [];
    hand.push(...drawnCards);
    
    await this.prisma.playerHand.update({
      where: { playerId },
      data: { cards: hand as any },
    });
    
    await this.prisma.gameState.update({
      where: { gameId: this.gameId },
      data: { drawPile: drawPile as any, discardPile: discardPile as any },
    });
    
    console.log(`Pass Go: Drew ${drawnCards.length} extra cards for player ${playerId}`);
    return drawnCards;
  }
  
  private async stealProperty(
    playerId: string,
    targetPlayerId: string,
    targetCardId: string,
    allowComplete: boolean
  ) {
    // Get target player's properties
    const targetProps = await this.prisma.playerProperties.findUnique({
      where: { playerId: targetPlayerId },
    });

    const targetSets = (targetProps?.propertySets as unknown as PropertySet[]) || [];

    // Find the card in target's property sets
    let stolenCard: PropertyCard | PropertyWildcard | null = null;
    let sourceSetIndex = -1;
    let cardIndex = -1;

    for (let i = 0; i < targetSets.length; i++) {
      const set = targetSets[i];

      // Check if stealing from complete set is allowed
      if (!allowComplete && set.isComplete) {
        continue; // Skip complete sets for Sly Deal
      }

      const idx = set.properties.findIndex(p => p.id === targetCardId);
      if (idx !== -1) {
        stolenCard = set.properties[idx];
        sourceSetIndex = i;
        cardIndex = idx;
        break;
      }
    }

    if (!stolenCard) {
      throw new Error('Property not found or cannot be stolen from a complete set');
    }

    // Remove card from target's set
    targetSets[sourceSetIndex].properties.splice(cardIndex, 1);
    targetSets[sourceSetIndex] = this.updatePropertySet(targetSets[sourceSetIndex]);

    // Filter out empty sets
    const updatedTargetSets = targetSets.filter(s => s.properties.length > 0);

    await this.prisma.playerProperties.update({
      where: { playerId: targetPlayerId },
      data: { propertySets: updatedTargetSets as any },
    });

    // Add card to thief's properties
    const thiefProps = await this.prisma.playerProperties.findUnique({
      where: { playerId },
    });

    const thiefSets = (thiefProps?.propertySets as unknown as PropertySet[]) || [];

    // Create new set for stolen property
    const color = stolenCard.type === CardType.PROPERTY
      ? (stolenCard as PropertyCard).color
      : (stolenCard as PropertyWildcard).colors[0];

    const newSet: PropertySet = {
      id: `set-${Date.now()}-${Math.random()}`,
      color,
      properties: [stolenCard],
      hasHouse: false,
      hasHotel: false,
      isComplete: false,
      maxSize: PROPERTY_SET_SIZES[color],
      rentValue: 0,
    };

    thiefSets.push(this.updatePropertySet(newSet));

    await this.prisma.playerProperties.update({
      where: { playerId },
      data: { propertySets: thiefSets as any },
    });

    return { stolenCard };
  }

  private async swapProperties(
    playerId: string,
    targetPlayerId: string,
    targetCardId: string,
    myCardId: string
  ) {
    // Get both players' properties
    const myProps = await this.prisma.playerProperties.findUnique({
      where: { playerId },
    });
    const targetProps = await this.prisma.playerProperties.findUnique({
      where: { playerId: targetPlayerId },
    });

    const mySets = (myProps?.propertySets as unknown as PropertySet[]) || [];
    const targetSets = (targetProps?.propertySets as unknown as PropertySet[]) || [];

    // Find my card (cannot be from complete set)
    let myCard: PropertyCard | PropertyWildcard | null = null;
    let mySetIndex = -1;
    let myCardIndex = -1;

    for (let i = 0; i < mySets.length; i++) {
      if (mySets[i].isComplete) continue;
      const idx = mySets[i].properties.findIndex(p => p.id === myCardId);
      if (idx !== -1) {
        myCard = mySets[i].properties[idx];
        mySetIndex = i;
        myCardIndex = idx;
        break;
      }
    }

    if (!myCard) {
      throw new Error('Your card not found or is in a complete set');
    }

    // Find target's card (cannot be from complete set)
    let targetCard: PropertyCard | PropertyWildcard | null = null;
    let targetSetIndex = -1;
    let targetCardIndex = -1;

    for (let i = 0; i < targetSets.length; i++) {
      if (targetSets[i].isComplete) continue;
      const idx = targetSets[i].properties.findIndex(p => p.id === targetCardId);
      if (idx !== -1) {
        targetCard = targetSets[i].properties[idx];
        targetSetIndex = i;
        targetCardIndex = idx;
        break;
      }
    }

    if (!targetCard) {
      throw new Error('Target card not found or is in a complete set');
    }

    // Remove cards from original sets
    mySets[mySetIndex].properties.splice(myCardIndex, 1);
    targetSets[targetSetIndex].properties.splice(targetCardIndex, 1);

    // Add target's card to my properties as new set
    const myNewColor = targetCard.type === CardType.PROPERTY
      ? (targetCard as PropertyCard).color
      : (targetCard as PropertyWildcard).colors[0];

    mySets.push(this.updatePropertySet({
      id: `set-${Date.now()}-${Math.random()}-my`,
      color: myNewColor,
      properties: [targetCard],
      hasHouse: false,
      hasHotel: false,
      isComplete: false,
      maxSize: PROPERTY_SET_SIZES[myNewColor],
      rentValue: 0,
    }));

    // Add my card to target's properties as new set
    const targetNewColor = myCard.type === CardType.PROPERTY
      ? (myCard as PropertyCard).color
      : (myCard as PropertyWildcard).colors[0];

    targetSets.push(this.updatePropertySet({
      id: `set-${Date.now()}-${Math.random()}-target`,
      color: targetNewColor,
      properties: [myCard],
      hasHouse: false,
      hasHotel: false,
      isComplete: false,
      maxSize: PROPERTY_SET_SIZES[targetNewColor],
      rentValue: 0,
    }));

    // Update sets and filter out empty ones
    const updatedMySets = mySets
      .map(s => this.updatePropertySet(s))
      .filter(s => s.properties.length > 0);
    const updatedTargetSets = targetSets
      .map(s => this.updatePropertySet(s))
      .filter(s => s.properties.length > 0);

    await this.prisma.playerProperties.update({
      where: { playerId },
      data: { propertySets: updatedMySets as any },
    });

    await this.prisma.playerProperties.update({
      where: { playerId: targetPlayerId },
      data: { propertySets: updatedTargetSets as any },
    });

    return { myCard, targetCard };
  }

  private async stealPropertySet(
    playerId: string,
    targetPlayerId: string,
    setId: string
  ) {
    // Get target player's properties
    const targetProps = await this.prisma.playerProperties.findUnique({
      where: { playerId: targetPlayerId },
    });

    const targetSets = (targetProps?.propertySets as unknown as PropertySet[]) || [];
    const setIndex = targetSets.findIndex(s => s.id === setId);

    if (setIndex === -1) {
      throw new Error('Property set not found');
    }

    const targetSet = targetSets[setIndex];

    if (!targetSet.isComplete) {
      throw new Error('Can only steal complete property sets with Deal Breaker');
    }

    // Remove set from target
    targetSets.splice(setIndex, 1);

    await this.prisma.playerProperties.update({
      where: { playerId: targetPlayerId },
      data: { propertySets: targetSets as any },
    });

    // Add set to thief's properties (including house/hotel)
    const thiefProps = await this.prisma.playerProperties.findUnique({
      where: { playerId },
    });

    const thiefSets = (thiefProps?.propertySets as unknown as PropertySet[]) || [];

    // Give the stolen set a new ID but keep all properties, house, hotel
    const stolenSet: PropertySet = {
      ...targetSet,
      id: `set-${Date.now()}-${Math.random()}`,
    };

    thiefSets.push(stolenSet);

    await this.prisma.playerProperties.update({
      where: { playerId },
      data: { propertySets: thiefSets as any },
    });

    return { stolenSet };
  }

  /**
   * Play Just Say No to cancel a pending action.
   * This does NOT consume one of the player's 3 actions per turn.
   * Returns the updated pending action state (cancelled or counter-JSN needed).
   */
  async playJustSayNo(
    playerId: string,
    pendingAction: PendingAction
  ): Promise<{ cancelled: boolean; needsCounter: boolean; updatedAction: PendingAction }> {
    // Verify player is the target of the action
    if (pendingAction.targetPlayerId !== playerId) {
      throw new Error('You are not the target of this action');
    }

    // Find Just Say No in player's hand
    const playerHand = await this.prisma.playerHand.findUnique({
      where: { playerId },
    });

    const hand = (playerHand?.cards as unknown as AnyCard[]) || [];
    const jsnIndex = hand.findIndex(
      c => c.type === CardType.ACTION && (c as ActionCard).actionType === ActionType.JUST_SAY_NO
    );

    if (jsnIndex === -1) {
      throw new Error('No Just Say No card in hand');
    }

    const jsnCard = hand[jsnIndex];

    // Remove JSN from hand
    hand.splice(jsnIndex, 1);
    await this.prisma.playerHand.update({
      where: { playerId },
      data: { cards: hand as any },
    });

    // Add JSN to discard pile
    const gameState = await this.prisma.gameState.findUnique({
      where: { gameId: this.gameId },
    });

    const discardPile = (gameState?.discardPile as unknown as AnyCard[]) || [];
    discardPile.unshift(jsnCard);

    await this.prisma.gameState.update({
      where: { gameId: this.gameId },
      data: { discardPile: discardPile as any },
    });

    // Record the JSN action
    await this.prisma.gameAction.create({
      data: {
        gameId: this.gameId,
        playerId,
        actionType: 'just-say-no',
        payload: { actionId: pendingAction.id } as any,
      },
    });

    // Update pending action - swap who needs to respond
    const updatedAction: PendingAction = {
      ...pendingAction,
      justSayNoCount: pendingAction.justSayNoCount + 1,
      // Swap target - now the original attacker needs to counter or accept
      fromPlayerId: playerId,
      targetPlayerId: pendingAction.fromPlayerId,
    };

    // Check if the other player has a JSN to counter
    const otherPlayerHand = await this.prisma.playerHand.findUnique({
      where: { playerId: pendingAction.fromPlayerId },
    });

    const otherHand = (otherPlayerHand?.cards as unknown as AnyCard[]) || [];
    const otherHasJsn = otherHand.some(
      c => c.type === CardType.ACTION && (c as ActionCard).actionType === ActionType.JUST_SAY_NO
    );

    // If odd number of JSN played, action is currently cancelled
    // If even number, action is active again
    const actionCancelled = updatedAction.justSayNoCount % 2 === 1;

    return {
      cancelled: actionCancelled && !otherHasJsn,  // Truly cancelled if other player can't counter
      needsCounter: otherHasJsn,  // Other player could counter
      updatedAction,
    };
  }

  /**
   * Accept an action without playing Just Say No.
   * This confirms the action should proceed.
   */
  async acceptAction(playerId: string, pendingAction: PendingAction): Promise<void> {
    if (pendingAction.targetPlayerId !== playerId) {
      throw new Error('You are not the target of this action');
    }

    // Record acceptance
    await this.prisma.gameAction.create({
      data: {
        gameId: this.gameId,
        playerId,
        actionType: 'accept-action',
        payload: { actionId: pendingAction.id } as any,
      },
    });
  }

  /**
   * Flip a property wildcard to a different color.
   * Can only be done during the player's turn.
   * Does NOT consume an action.
   */
  async flipWildcard(
    playerId: string,
    cardId: string,
    newColor: PropertyColor
  ): Promise<{ success: boolean; oldColor: PropertyColor; newColor: PropertyColor }> {
    // Verify it's the player's turn
    const game = await this.prisma.game.findUnique({
      where: { id: this.gameId },
    });

    if (!game || game.currentPlayerId !== playerId) {
      throw new Error('Can only flip wildcards during your turn');
    }

    // Get player's properties
    const playerProps = await this.prisma.playerProperties.findUnique({
      where: { playerId },
    });

    const propertySets = (playerProps?.propertySets as unknown as PropertySet[]) || [];

    // Find the wildcard
    let foundSetIndex = -1;
    let foundCardIndex = -1;
    let wildcardCard: PropertyWildcard | null = null;

    for (let i = 0; i < propertySets.length; i++) {
      const cardIdx = propertySets[i].properties.findIndex(p => p.id === cardId);
      if (cardIdx !== -1) {
        const card = propertySets[i].properties[cardIdx];
        if (card.type !== CardType.PROPERTY_WILDCARD) {
          throw new Error('Card is not a wildcard');
        }
        wildcardCard = card as PropertyWildcard;
        foundSetIndex = i;
        foundCardIndex = cardIdx;
        break;
      }
    }

    if (!wildcardCard || foundSetIndex === -1) {
      throw new Error('Wildcard not found in your properties');
    }

    // Validate the new color is valid for this wildcard
    if (!wildcardCard.colors.includes(newColor)) {
      throw new Error('Invalid color for this wildcard');
    }

    const oldColor = propertySets[foundSetIndex].color;

    if (oldColor === newColor) {
      throw new Error('Card is already assigned to this color');
    }

    // Remove the wildcard from current set
    propertySets[foundSetIndex].properties.splice(foundCardIndex, 1);
    propertySets[foundSetIndex] = this.updatePropertySet(propertySets[foundSetIndex]);

    // Create a new set with the new color for this wildcard
    const newSet: PropertySet = {
      id: `set-${Date.now()}-${Math.random()}`,
      color: newColor,
      properties: [wildcardCard],
      hasHouse: false,
      hasHotel: false,
      isComplete: false,
      maxSize: PROPERTY_SET_SIZES[newColor],
      rentValue: 0,
    };

    propertySets.push(this.updatePropertySet(newSet));

    // Filter out empty sets
    const updatedSets = propertySets.filter(s => s.properties.length > 0);

    await this.prisma.playerProperties.update({
      where: { playerId },
      data: { propertySets: updatedSets as any },
    });

    // Record the flip action
    await this.prisma.gameAction.create({
      data: {
        gameId: this.gameId,
        playerId,
        actionType: 'flip-wildcard',
        payload: { cardId, oldColor, newColor } as any,
      },
    });

    return { success: true, oldColor, newColor };
  }

  private async addBuildingToSet(
    playerId: string,
    setId: string,
    isHotel: boolean
  ) {
    const playerProps = await this.prisma.playerProperties.findUnique({
      where: { playerId },
    });
    
    const sets = (playerProps?.propertySets as unknown as PropertySet[]) || [];
    const setIndex = sets.findIndex(s => s.id === setId);

    if (setIndex === -1) {
      throw new Error('Property set not found');
    }

    // Cannot place houses or hotels on Railroad or Utility sets
    if (sets[setIndex].color === PropertyColor.RAILROAD ||
        sets[setIndex].color === PropertyColor.UTILITY) {
      throw new Error('Cannot place houses or hotels on Railroad or Utility sets');
    }

    if (!sets[setIndex].isComplete) {
      throw new Error('Can only add buildings to complete property sets');
    }

    // Add building to set
    if (isHotel) {
      if (!sets[setIndex].hasHouse) {
        throw new Error('Must have a house before adding a hotel');
      }
      sets[setIndex].hasHotel = true;
    } else {
      sets[setIndex].hasHouse = true;
    }

    sets[setIndex] = this.updatePropertySet(sets[setIndex]);

    await this.prisma.playerProperties.update({
      where: { playerId },
      data: { propertySets: sets as any },
    });
  }
  
  private async markDoubleRent(playerId: string) {
    // Set flag that next rent card should be doubled
    await this.prisma.game.update({
      where: { id: this.gameId },
      data: { doubleRentActive: true } as any,
    });
  }

  async resolvePayment(
    debtorId: string,
    creditorId: string,
    requiredAmount: number,
    paymentCardIds: string[]
  ): Promise<{ paidAmount: number; paidCards: AnyCard[] }> {
    // Get debtor's bank and properties
    const debtorBank = await this.prisma.playerBank.findUnique({
      where: { playerId: debtorId },
    });
    const debtorProps = await this.prisma.playerProperties.findUnique({
      where: { playerId: debtorId },
    });

    const bankCards = (debtorBank?.cards as unknown as AnyCard[]) || [];
    const propertySets = (debtorProps?.propertySets as unknown as PropertySet[]) || [];

    // Calculate total assets on table (for bankruptcy check)
    const allTableCards: AnyCard[] = [];
    bankCards.forEach(c => allTableCards.push(c));
    propertySets.forEach(set => {
      set.properties.forEach(p => allTableCards.push(p));
    });

    // If debtor has nothing on table, no payment required
    if (allTableCards.length === 0) {
      return { paidAmount: 0, paidCards: [] };
    }

    // Collect the cards being paid
    const paidCards: AnyCard[] = [];
    let paidAmount = 0;

    // Process each payment card
    for (const cardId of paymentCardIds) {
      // Try to find in bank
      const bankIndex = bankCards.findIndex(c => c.id === cardId);
      if (bankIndex !== -1) {
        const card = bankCards[bankIndex];
        paidCards.push(card);
        paidAmount += card.value;
        bankCards.splice(bankIndex, 1);
        continue;
      }

      // Try to find in properties
      let foundInProperties = false;
      for (const set of propertySets) {
        const propIndex = set.properties.findIndex(p => p.id === cardId);
        if (propIndex !== -1) {
          const card = set.properties[propIndex];

          // Cannot use $0 wildcards for payment
          if (card.type === CardType.PROPERTY_WILDCARD && card.value === 0) {
            throw new Error('Cannot use multi-color wildcards ($0 value) for payment');
          }

          paidCards.push(card);
          paidAmount += card.value;
          set.properties.splice(propIndex, 1);
          foundInProperties = true;
          break;
        }
      }

      if (!foundInProperties && bankIndex === -1) {
        throw new Error(`Card ${cardId} not found in bank or properties`);
      }
    }

    // Update debtor's bank
    await this.prisma.playerBank.update({
      where: { playerId: debtorId },
      data: {
        cards: bankCards as any,
        total: bankCards.reduce((sum, c) => sum + c.value, 0),
      },
    });

    // Update debtor's properties (filter out empty sets)
    const updatedSets = propertySets
      .map(set => this.updatePropertySet(set))
      .filter(set => set.properties.length > 0);

    await this.prisma.playerProperties.update({
      where: { playerId: debtorId },
      data: { propertySets: updatedSets as any },
    });

    // Transfer to creditor
    const creditorBank = await this.prisma.playerBank.findUnique({
      where: { playerId: creditorId },
    });
    const creditorProps = await this.prisma.playerProperties.findUnique({
      where: { playerId: creditorId },
    });

    const creditorBankCards = (creditorBank?.cards as unknown as AnyCard[]) || [];
    const creditorPropertySets = (creditorProps?.propertySets as unknown as PropertySet[]) || [];

    // Separate money/action cards from property cards
    for (const card of paidCards) {
      if (card.type === CardType.MONEY || card.type === CardType.ACTION) {
        // Money and action cards go to creditor's bank
        creditorBankCards.push(card);
      } else if (card.type === CardType.PROPERTY || card.type === CardType.PROPERTY_WILDCARD) {
        // Property cards go to creditor's property area as new sets
        const propertyCard = card as PropertyCard | PropertyWildcard;
        const color = propertyCard.type === CardType.PROPERTY
          ? propertyCard.color
          : (propertyCard as PropertyWildcard).colors[0];

        const newSet: PropertySet = {
          id: `set-${Date.now()}-${Math.random()}`,
          color,
          properties: [propertyCard],
          hasHouse: false,
          hasHotel: false,
          isComplete: false,
          maxSize: PROPERTY_SET_SIZES[color],
          rentValue: 0,
        };
        creditorPropertySets.push(this.updatePropertySet(newSet));
      }
    }

    // Update creditor's bank
    await this.prisma.playerBank.update({
      where: { playerId: creditorId },
      data: {
        cards: creditorBankCards as any,
        total: creditorBankCards.reduce((sum, c) => sum + c.value, 0),
      },
    });

    // Update creditor's properties
    await this.prisma.playerProperties.update({
      where: { playerId: creditorId },
      data: { propertySets: creditorPropertySets as any },
    });

    // Record the payment action
    await this.prisma.gameAction.create({
      data: {
        gameId: this.gameId,
        playerId: debtorId,
        actionType: 'payment',
        payload: {
          to: creditorId,
          amount: paidAmount,
          cardIds: paymentCardIds,
        } as any,
      },
    });

    // Note: No change is given - creditor keeps excess
    return { paidAmount, paidCards };
  }

  async discardCard(playerId: string, cardId: string): Promise<AnyCard> {
    const game = await this.prisma.game.findUnique({
      where: { id: this.gameId },
    });

    if (!game || game.currentPlayerId !== playerId) {
      throw new Error('Not your turn');
    }

    const playerHand = await this.prisma.playerHand.findUnique({
      where: { playerId },
    });

    const hand = (playerHand?.cards as unknown as AnyCard[]) || [];

    if (hand.length <= 7) {
      throw new Error('You can only discard when you have more than 7 cards');
    }

    const cardIndex = hand.findIndex(c => c.id === cardId);
    if (cardIndex === -1) {
      throw new Error('Card not in hand');
    }

    const card = hand[cardIndex];
    hand.splice(cardIndex, 1);

    await this.prisma.playerHand.update({
      where: { playerId },
      data: { cards: hand as any },
    });

    // Add to discard pile
    const gameState = await this.prisma.gameState.findUnique({
      where: { gameId: this.gameId },
    });

    const discardPile = (gameState?.discardPile as unknown as AnyCard[]) || [];
    discardPile.unshift(card);

    await this.prisma.gameState.update({
      where: { gameId: this.gameId },
      data: { discardPile: discardPile as any },
    });

    await this.prisma.gameAction.create({
      data: {
        gameId: this.gameId,
        playerId,
        actionType: 'discard',
        payload: { cardId } as any,
      },
    });

    return card;
  }

  async endTurn(playerId: string): Promise<string> {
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
    
    const hand = (playerHand?.cards as unknown as AnyCard[]) || [];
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
        cardsDrawnThisTurn: false,  // Reset for next turn
      },
    });
    
    console.log(`Turn ended. Next player: ${nextPlayer.name}, cardsDrawnThisTurn reset to false`);
    
    // Record action
    await this.prisma.gameAction.create({
      data: {
        gameId: this.gameId,
        playerId,
        actionType: 'end-turn',
        payload: {} as any,
      },
    });
    
    return nextPlayer.id;
  }
  
  async checkWinner(): Promise<string | null> {
    const game = await this.prisma.game.findUnique({
      where: { id: this.gameId },
      include: {
        players: {
          include: { properties: true },
        },
      },
    });
    
    if (!game) return null;
    
    for (const player of game.players) {
      const propertySets = (player.properties?.propertySets as unknown as PropertySet[]) || [];
      const completeSets = propertySets.filter(s => s.isComplete);

      // Win requires 3 complete sets of DIFFERENT colors
      const uniqueCompleteColors = new Set(completeSets.map(s => s.color));
      if (uniqueCompleteColors.size >= 3) {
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