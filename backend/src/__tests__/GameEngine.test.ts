import { GameEngine } from '../game/GameEngine';
import {
  CardType,
  ActionType,
  PropertyColor,
  RentType,
  AnyCard,
  PropertyCard,
  PropertyWildcard,
  PropertySet,
  ActionCard,
  RentCard,
  MoneyCard,
  PendingAction,
} from '../../../shared/types';
import { PROPERTY_SET_SIZES, PROPERTY_RENT_VALUES } from '../../../shared/cards';

// ============================================================================
// MOCK SETUP
// ============================================================================

// Mock Prisma client
const mockPrisma = {
  $transaction: (work: (tx: unknown) => unknown): unknown => work(mockPrisma),
  game: {
    findUnique: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
  gameResult: {
    create: jest.fn(),
  },
  gameState: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  player: {
    findMany: jest.fn(),
  },
  playerHand: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  playerBank: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  playerProperties: {
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  gameAction: {
    create: jest.fn(),
  },
};

// Helper to create a fresh GameEngine with mocked Prisma
function createGameEngine(gameId = 'test-game-id'): GameEngine {
  return new GameEngine(gameId, mockPrisma as any);
}

// Helper to create test cards
function createMoneyCard(value: number, id = `money-${value}-${Date.now()}`): MoneyCard {
  return { id, type: CardType.MONEY, value };
}

function createPropertyCard(
  color: PropertyColor,
  name: string,
  id = `prop-${color}-${Date.now()}`
): PropertyCard {
  return {
    id,
    type: CardType.PROPERTY,
    color,
    name,
    value: 2,
    rentValues: PROPERTY_RENT_VALUES[color],
  };
}

function createPropertyWildcard(
  colors: PropertyColor[],
  value: number,
  id = `wildcard-${Date.now()}`
): PropertyWildcard {
  return { id, type: CardType.PROPERTY_WILDCARD, colors, value };
}

function createActionCard(
  actionType: ActionType,
  value: number,
  id = `action-${actionType}-${Date.now()}`
): ActionCard {
  return {
    id,
    type: CardType.ACTION,
    actionType,
    value,
    description: `Test ${actionType}`,
  };
}

function createRentCard(
  rentType: RentType,
  colors?: PropertyColor[],
  id = `rent-${Date.now()}`
): RentCard {
  return {
    id,
    type: CardType.RENT,
    rentType,
    value: rentType === RentType.WILD ? 3 : 1,
    colors,
  };
}

function createPropertySet(
  color: PropertyColor,
  properties: (PropertyCard | PropertyWildcard)[],
  options: Partial<PropertySet> = {}
): PropertySet {
  const maxSize = PROPERTY_SET_SIZES[color];
  return {
    id: `set-${color}-${Date.now()}`,
    color,
    properties,
    hasHouse: false,
    hasHotel: false,
    isComplete: properties.length >= maxSize,
    maxSize,
    rentValue: properties.length > 0 ? PROPERTY_RENT_VALUES[color][Math.min(properties.length - 1, PROPERTY_RENT_VALUES[color].length - 1)] : 0,
    ...options,
  };
}

// Reset mocks before each test
beforeEach(() => {
  jest.clearAllMocks();
});

// ============================================================================
// DRAW PHASE TESTS
// ============================================================================

describe('Draw Phase', () => {
  describe('drawCards', () => {
    it('should draw 2 cards when hand is not empty', async () => {
      const engine = createGameEngine();
      const playerId = 'player-1';

      // Setup: Player has cards in hand
      const existingHand = [createMoneyCard(1), createMoneyCard(2)];
      const drawPile = [createMoneyCard(3), createMoneyCard(4), createMoneyCard(5)];

      mockPrisma.game.findUnique.mockResolvedValue({
        id: 'test-game-id',
        currentPlayerId: playerId,
        cardsDrawnThisTurn: false,
        gameState: { drawPile, discardPile: [] },
      });

      mockPrisma.playerHand.findUnique.mockResolvedValue({
        playerId,
        cards: existingHand,
      });

      mockPrisma.playerHand.update.mockResolvedValue({});
      mockPrisma.gameState.update.mockResolvedValue({});
      mockPrisma.game.update.mockResolvedValue({});
      mockPrisma.gameAction.create.mockResolvedValue({});

      const drawnCards = await engine.drawCards(playerId);

      expect(drawnCards).toHaveLength(2);
      expect(mockPrisma.playerHand.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { playerId },
          data: expect.objectContaining({
            cards: expect.arrayContaining([...existingHand, ...drawnCards]),
          }),
        })
      );
    });

    it('should draw 5 cards when hand is empty', async () => {
      const engine = createGameEngine();
      const playerId = 'player-1';

      // Setup: Player has empty hand
      const drawPile = [
        createMoneyCard(1),
        createMoneyCard(2),
        createMoneyCard(3),
        createMoneyCard(4),
        createMoneyCard(5),
        createMoneyCard(6),
      ];

      mockPrisma.game.findUnique.mockResolvedValue({
        id: 'test-game-id',
        currentPlayerId: playerId,
        cardsDrawnThisTurn: false,
        gameState: { drawPile, discardPile: [] },
      });

      mockPrisma.playerHand.findUnique.mockResolvedValue({
        playerId,
        cards: [], // Empty hand
      });

      mockPrisma.playerHand.update.mockResolvedValue({});
      mockPrisma.gameState.update.mockResolvedValue({});
      mockPrisma.game.update.mockResolvedValue({});
      mockPrisma.gameAction.create.mockResolvedValue({});

      const drawnCards = await engine.drawCards(playerId);

      expect(drawnCards).toHaveLength(5);
    });

    it('should throw error if not player turn', async () => {
      const engine = createGameEngine();

      mockPrisma.game.findUnique.mockResolvedValue({
        id: 'test-game-id',
        currentPlayerId: 'other-player',
        cardsDrawnThisTurn: false,
      });

      await expect(engine.drawCards('player-1')).rejects.toThrow('Not your turn');
    });

    it('should throw error if cards already drawn this turn', async () => {
      const engine = createGameEngine();
      const playerId = 'player-1';

      mockPrisma.game.findUnique.mockResolvedValue({
        id: 'test-game-id',
        currentPlayerId: playerId,
        cardsDrawnThisTurn: true, // Already drawn
      });

      await expect(engine.drawCards(playerId)).rejects.toThrow(
        'You have already drawn cards this turn'
      );
    });

    it('should reshuffle discard pile when draw pile is empty', async () => {
      const engine = createGameEngine();
      const playerId = 'player-1';

      const discardPile = [createMoneyCard(1), createMoneyCard(2), createMoneyCard(3)];

      mockPrisma.game.findUnique.mockResolvedValue({
        id: 'test-game-id',
        currentPlayerId: playerId,
        cardsDrawnThisTurn: false,
        gameState: { drawPile: [], discardPile },
      });

      mockPrisma.playerHand.findUnique.mockResolvedValue({
        playerId,
        cards: [createMoneyCard(4)], // Non-empty hand
      });

      mockPrisma.playerHand.update.mockResolvedValue({});
      mockPrisma.gameState.update.mockResolvedValue({});
      mockPrisma.game.update.mockResolvedValue({});
      mockPrisma.gameAction.create.mockResolvedValue({});

      const drawnCards = await engine.drawCards(playerId);

      expect(drawnCards).toHaveLength(2);
      // Verify discard pile was used
      expect(mockPrisma.gameState.update).toHaveBeenCalled();
    });
  });
});

// ============================================================================
// PLAY PHASE TESTS
// ============================================================================

describe('Play Phase', () => {
  describe('playCard - Money Cards', () => {
    it('should add money card to bank', async () => {
      const engine = createGameEngine();
      const playerId = 'player-1';
      const moneyCard = createMoneyCard(5, 'money-5');

      mockPrisma.game.findUnique.mockResolvedValue({
        id: 'test-game-id',
        currentPlayerId: playerId,
        actionsLeft: 3,
        cardsDrawnThisTurn: true,
      });

      mockPrisma.playerHand.findUnique.mockResolvedValue({
        playerId,
        cards: [moneyCard],
      });

      mockPrisma.playerBank.findUnique.mockResolvedValue({
        playerId,
        cards: [],
        total: 0,
      });

      mockPrisma.playerBank.update.mockResolvedValue({});
      mockPrisma.playerHand.update.mockResolvedValue({});
      mockPrisma.game.update.mockResolvedValue({});
      mockPrisma.gameAction.create.mockResolvedValue({});

      await engine.playCard(playerId, { cardId: 'money-5' });

      expect(mockPrisma.playerBank.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { playerId },
          data: expect.objectContaining({
            cards: expect.arrayContaining([moneyCard]),
            total: 5,
          }),
        })
      );
    });
  });

  describe('playCard - Property Cards', () => {
    it('should create new property set when no set specified', async () => {
      const engine = createGameEngine();
      const playerId = 'player-1';
      const propertyCard = createPropertyCard(PropertyColor.BLUE, 'Boardwalk', 'prop-blue');

      mockPrisma.game.findUnique.mockResolvedValue({
        id: 'test-game-id',
        currentPlayerId: playerId,
        actionsLeft: 3,
        cardsDrawnThisTurn: true,
      });

      mockPrisma.playerHand.findUnique.mockResolvedValue({
        playerId,
        cards: [propertyCard],
      });

      mockPrisma.playerProperties.findUnique.mockResolvedValue({
        playerId,
        propertySets: [],
      });

      mockPrisma.playerProperties.update.mockResolvedValue({});
      mockPrisma.playerHand.update.mockResolvedValue({});
      mockPrisma.game.update.mockResolvedValue({});
      mockPrisma.gameAction.create.mockResolvedValue({});

      await engine.playCard(playerId, { cardId: 'prop-blue' });

      expect(mockPrisma.playerProperties.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { playerId },
          data: expect.objectContaining({
            propertySets: expect.arrayContaining([
              expect.objectContaining({
                color: PropertyColor.BLUE,
                properties: expect.arrayContaining([propertyCard]),
              }),
            ]),
          }),
        })
      );
    });

    it('should add to existing property set when set specified', async () => {
      const engine = createGameEngine();
      const playerId = 'player-1';
      const existingProp = createPropertyCard(PropertyColor.BLUE, 'Park Place', 'prop-blue-1');
      const newProp = createPropertyCard(PropertyColor.BLUE, 'Boardwalk', 'prop-blue-2');
      const existingSet = createPropertySet(PropertyColor.BLUE, [existingProp], { id: 'set-1' });

      mockPrisma.game.findUnique.mockResolvedValue({
        id: 'test-game-id',
        currentPlayerId: playerId,
        actionsLeft: 3,
        cardsDrawnThisTurn: true,
      });

      mockPrisma.playerHand.findUnique.mockResolvedValue({
        playerId,
        cards: [newProp],
      });

      mockPrisma.playerProperties.findUnique.mockResolvedValue({
        playerId,
        propertySets: [existingSet],
      });

      mockPrisma.playerProperties.update.mockResolvedValue({});
      mockPrisma.playerHand.update.mockResolvedValue({});
      mockPrisma.game.update.mockResolvedValue({});
      mockPrisma.gameAction.create.mockResolvedValue({});

      await engine.playCard(playerId, { cardId: 'prop-blue-2', propertySetId: 'set-1' });

      expect(mockPrisma.playerProperties.update).toHaveBeenCalled();
    });

    it('should handle property set overflow', async () => {
      const engine = createGameEngine();
      const playerId = 'player-1';

      // Brown set only needs 2 cards to complete
      const prop1 = createPropertyCard(PropertyColor.BROWN, 'Baltic', 'prop-1');
      const prop2 = createPropertyCard(PropertyColor.BROWN, 'Mediterranean', 'prop-2');
      const prop3 = createPropertyCard(PropertyColor.BROWN, 'Extra', 'prop-3');

      const existingSet = createPropertySet(PropertyColor.BROWN, [prop1, prop2], {
        id: 'set-1',
        isComplete: true,
      });

      mockPrisma.game.findUnique.mockResolvedValue({
        id: 'test-game-id',
        currentPlayerId: playerId,
        actionsLeft: 3,
        cardsDrawnThisTurn: true,
      });

      mockPrisma.playerHand.findUnique.mockResolvedValue({
        playerId,
        cards: [prop3],
      });

      mockPrisma.playerProperties.findUnique.mockResolvedValue({
        playerId,
        propertySets: [existingSet],
      });

      mockPrisma.playerProperties.update.mockResolvedValue({});
      mockPrisma.playerHand.update.mockResolvedValue({});
      mockPrisma.game.update.mockResolvedValue({});
      mockPrisma.gameAction.create.mockResolvedValue({});

      await engine.playCard(playerId, { cardId: 'prop-3', propertySetId: 'set-1' });

      // Should have created overflow set
      expect(mockPrisma.playerProperties.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            propertySets: expect.arrayContaining([
              expect.objectContaining({ color: PropertyColor.BROWN }),
            ]),
          }),
        })
      );
    });
  });

  describe('playCard - Action Limits', () => {
    it('should throw error when no actions left', async () => {
      const engine = createGameEngine();
      const playerId = 'player-1';

      mockPrisma.game.findUnique.mockResolvedValue({
        id: 'test-game-id',
        currentPlayerId: playerId,
        actionsLeft: 0,
        cardsDrawnThisTurn: true, // No actions
      });

      mockPrisma.playerHand.findUnique.mockResolvedValue({
        playerId,
        cards: [createMoneyCard(1, 'card-1')],
      });

      await expect(
        engine.playCard(playerId, { cardId: 'card-1' })
      ).rejects.toThrow('No actions left');
    });

    it('should decrement actions after playing card', async () => {
      const engine = createGameEngine();
      const playerId = 'player-1';
      const moneyCard = createMoneyCard(1, 'money-1');

      mockPrisma.game.findUnique.mockResolvedValue({
        id: 'test-game-id',
        currentPlayerId: playerId,
        actionsLeft: 3,
        cardsDrawnThisTurn: true,
      });

      mockPrisma.playerHand.findUnique.mockResolvedValue({
        playerId,
        cards: [moneyCard],
      });

      mockPrisma.playerBank.findUnique.mockResolvedValue({
        playerId,
        cards: [],
        total: 0,
      });

      mockPrisma.playerBank.update.mockResolvedValue({});
      mockPrisma.playerHand.update.mockResolvedValue({});
      mockPrisma.game.update.mockResolvedValue({});
      mockPrisma.gameAction.create.mockResolvedValue({});

      await engine.playCard(playerId, { cardId: 'money-1' });

      expect(mockPrisma.game.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: { actionsLeft: 2 },
        })
      );
    });
  });

  describe('playCard - Bank Action Card as Money', () => {
    it('should bank action card as money when playAsMoney is true', async () => {
      const engine = createGameEngine();
      const playerId = 'player-1';
      const actionCard = createActionCard(ActionType.PASS_GO, 1, 'action-1');

      mockPrisma.game.findUnique.mockResolvedValue({
        id: 'test-game-id',
        currentPlayerId: playerId,
        actionsLeft: 3,
        cardsDrawnThisTurn: true,
      });

      mockPrisma.playerHand.findUnique.mockResolvedValue({
        playerId,
        cards: [actionCard],
      });

      mockPrisma.playerBank.findUnique.mockResolvedValue({
        playerId,
        cards: [],
        total: 0,
      });

      mockPrisma.playerBank.update.mockResolvedValue({});
      mockPrisma.playerHand.update.mockResolvedValue({});
      mockPrisma.game.update.mockResolvedValue({});
      mockPrisma.gameAction.create.mockResolvedValue({});

      await engine.playCard(playerId, { cardId: 'action-1', playAsMoney: true });

      expect(mockPrisma.playerBank.update).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            cards: expect.arrayContaining([actionCard]),
            total: 1,
          }),
        })
      );
    });
  });
});

// ============================================================================
// ACTION CARD TESTS
// ============================================================================

describe('Action Cards', () => {
  describe('Pass Go', () => {
    it('should draw 2 extra cards', async () => {
      const engine = createGameEngine();
      const playerId = 'player-1';
      const passGoCard = createActionCard(ActionType.PASS_GO, 1, 'pass-go');
      const drawPile = [createMoneyCard(1), createMoneyCard(2), createMoneyCard(3)];

      mockPrisma.game.findUnique.mockResolvedValue({
        id: 'test-game-id',
        currentPlayerId: playerId,
        actionsLeft: 3,
        cardsDrawnThisTurn: true,
      });

      mockPrisma.playerHand.findUnique.mockResolvedValue({
        playerId,
        cards: [passGoCard],
      });

      mockPrisma.gameState.findUnique.mockResolvedValue({
        gameId: 'test-game-id',
        drawPile,
        discardPile: [],
      });

      mockPrisma.playerHand.update.mockResolvedValue({});
      mockPrisma.gameState.update.mockResolvedValue({});
      mockPrisma.game.update.mockResolvedValue({});
      mockPrisma.gameAction.create.mockResolvedValue({});

      const result = await engine.playCard(playerId, { cardId: 'pass-go' });

      expect(result.extraCardsDrawn).toHaveLength(2);
    });
  });

  describe('House and Hotel', () => {
    it('should add house to complete property set', async () => {
      const engine = createGameEngine();
      const playerId = 'player-1';
      const houseCard = createActionCard(ActionType.HOUSE, 3, 'house-1');

      const prop1 = createPropertyCard(PropertyColor.BLUE, 'Park Place');
      const prop2 = createPropertyCard(PropertyColor.BLUE, 'Boardwalk');
      const completeSet = createPropertySet(PropertyColor.BLUE, [prop1, prop2], {
        id: 'set-1',
        isComplete: true,
      });

      mockPrisma.game.findUnique.mockResolvedValue({
        id: 'test-game-id',
        currentPlayerId: playerId,
        actionsLeft: 3,
        cardsDrawnThisTurn: true,
      });

      mockPrisma.playerHand.findUnique.mockResolvedValue({
        playerId,
        cards: [houseCard],
      });

      mockPrisma.playerProperties.findUnique.mockResolvedValue({
        playerId,
        propertySets: [completeSet],
      });

      mockPrisma.gameState.findUnique.mockResolvedValue({
        gameId: 'test-game-id',
        discardPile: [],
      });

      mockPrisma.playerProperties.update.mockResolvedValue({});
      mockPrisma.playerHand.update.mockResolvedValue({});
      mockPrisma.gameState.update.mockResolvedValue({});
      mockPrisma.game.update.mockResolvedValue({});
      mockPrisma.gameAction.create.mockResolvedValue({});

      await engine.playCard(playerId, { cardId: 'house-1', propertySetId: 'set-1' });

      expect(mockPrisma.playerProperties.update).toHaveBeenCalled();
    });

    it('should reject house on Railroad set', async () => {
      const engine = createGameEngine();
      const playerId = 'player-1';
      const houseCard = createActionCard(ActionType.HOUSE, 3, 'house-1');

      const railroads = [
        createPropertyCard(PropertyColor.RAILROAD, 'Reading'),
        createPropertyCard(PropertyColor.RAILROAD, 'Pennsylvania'),
        createPropertyCard(PropertyColor.RAILROAD, 'B&O'),
        createPropertyCard(PropertyColor.RAILROAD, 'Short Line'),
      ];
      const railroadSet = createPropertySet(PropertyColor.RAILROAD, railroads, {
        id: 'set-1',
        isComplete: true,
      });

      mockPrisma.game.findUnique.mockResolvedValue({
        id: 'test-game-id',
        currentPlayerId: playerId,
        actionsLeft: 3,
        cardsDrawnThisTurn: true,
      });

      mockPrisma.playerHand.findUnique.mockResolvedValue({
        playerId,
        cards: [houseCard],
      });

      mockPrisma.playerProperties.findUnique.mockResolvedValue({
        playerId,
        propertySets: [railroadSet],
      });

      mockPrisma.gameState.findUnique.mockResolvedValue({
        gameId: 'test-game-id',
        discardPile: [],
      });

      mockPrisma.playerHand.update.mockResolvedValue({});
      mockPrisma.gameState.update.mockResolvedValue({});
      mockPrisma.game.update.mockResolvedValue({});
      mockPrisma.gameAction.create.mockResolvedValue({});

      await expect(
        engine.playCard(playerId, { cardId: 'house-1', propertySetId: 'set-1' })
      ).rejects.toThrow('Cannot place houses or hotels on Railroad or Utility sets');
    });

    it('should reject house on Utility set', async () => {
      const engine = createGameEngine();
      const playerId = 'player-1';
      const houseCard = createActionCard(ActionType.HOUSE, 3, 'house-1');

      const utilities = [
        createPropertyCard(PropertyColor.UTILITY, 'Electric Company'),
        createPropertyCard(PropertyColor.UTILITY, 'Water Works'),
      ];
      const utilitySet = createPropertySet(PropertyColor.UTILITY, utilities, {
        id: 'set-1',
        isComplete: true,
      });

      mockPrisma.game.findUnique.mockResolvedValue({
        id: 'test-game-id',
        currentPlayerId: playerId,
        actionsLeft: 3,
        cardsDrawnThisTurn: true,
      });

      mockPrisma.playerHand.findUnique.mockResolvedValue({
        playerId,
        cards: [houseCard],
      });

      mockPrisma.playerProperties.findUnique.mockResolvedValue({
        playerId,
        propertySets: [utilitySet],
      });

      mockPrisma.gameState.findUnique.mockResolvedValue({
        gameId: 'test-game-id',
        discardPile: [],
      });

      mockPrisma.playerHand.update.mockResolvedValue({});
      mockPrisma.gameState.update.mockResolvedValue({});
      mockPrisma.game.update.mockResolvedValue({});
      mockPrisma.gameAction.create.mockResolvedValue({});

      await expect(
        engine.playCard(playerId, { cardId: 'house-1', propertySetId: 'set-1' })
      ).rejects.toThrow('Cannot place houses or hotels on Railroad or Utility sets');
    });

    it('should reject hotel without house', async () => {
      const engine = createGameEngine();
      const playerId = 'player-1';
      const hotelCard = createActionCard(ActionType.HOTEL, 4, 'hotel-1');

      const prop1 = createPropertyCard(PropertyColor.BLUE, 'Park Place');
      const prop2 = createPropertyCard(PropertyColor.BLUE, 'Boardwalk');
      const completeSet = createPropertySet(PropertyColor.BLUE, [prop1, prop2], {
        id: 'set-1',
        isComplete: true,
        hasHouse: false, // No house
      });

      mockPrisma.game.findUnique.mockResolvedValue({
        id: 'test-game-id',
        currentPlayerId: playerId,
        actionsLeft: 3,
        cardsDrawnThisTurn: true,
      });

      mockPrisma.playerHand.findUnique.mockResolvedValue({
        playerId,
        cards: [hotelCard],
      });

      mockPrisma.playerProperties.findUnique.mockResolvedValue({
        playerId,
        propertySets: [completeSet],
      });

      mockPrisma.gameState.findUnique.mockResolvedValue({
        gameId: 'test-game-id',
        discardPile: [],
      });

      mockPrisma.playerHand.update.mockResolvedValue({});
      mockPrisma.gameState.update.mockResolvedValue({});
      mockPrisma.game.update.mockResolvedValue({});
      mockPrisma.gameAction.create.mockResolvedValue({});

      await expect(
        engine.playCard(playerId, { cardId: 'hotel-1', propertySetId: 'set-1' })
      ).rejects.toThrow('Must have a house before adding a hotel');
    });
  });

  describe('Double The Rent', () => {
    it('should reject if less than 2 actions remaining', async () => {
      const engine = createGameEngine();
      const playerId = 'player-1';
      const doubleRentCard = createActionCard(ActionType.DOUBLE_THE_RENT, 1, 'double-rent');
      const rentCard = createRentCard(RentType.STANDARD, [PropertyColor.BLUE, PropertyColor.GREEN], 'rent-1');

      mockPrisma.game.findUnique.mockResolvedValue({
        id: 'test-game-id',
        currentPlayerId: playerId,
        actionsLeft: 1,
        cardsDrawnThisTurn: true, // Only 1 action left
      });

      mockPrisma.playerHand.findUnique.mockResolvedValue({
        playerId,
        cards: [doubleRentCard, rentCard],
      });

      mockPrisma.gameState.findUnique.mockResolvedValue({
        gameId: 'test-game-id',
        discardPile: [],
      });

      mockPrisma.playerHand.update.mockResolvedValue({});
      mockPrisma.gameState.update.mockResolvedValue({});
      mockPrisma.game.update.mockResolvedValue({});
      mockPrisma.gameAction.create.mockResolvedValue({});

      await expect(
        engine.playCard(playerId, { cardId: 'double-rent' })
      ).rejects.toThrow('Double The Rent requires at least 2 actions remaining');
    });

    it('should reject if no rent card in hand', async () => {
      const engine = createGameEngine();
      const playerId = 'player-1';
      const doubleRentCard = createActionCard(ActionType.DOUBLE_THE_RENT, 1, 'double-rent');

      mockPrisma.game.findUnique.mockResolvedValue({
        id: 'test-game-id',
        currentPlayerId: playerId,
        actionsLeft: 3,
        cardsDrawnThisTurn: true,
      });

      mockPrisma.playerHand.findUnique.mockResolvedValue({
        playerId,
        cards: [doubleRentCard], // No rent card
      });

      mockPrisma.gameState.findUnique.mockResolvedValue({
        gameId: 'test-game-id',
        discardPile: [],
      });

      mockPrisma.playerHand.update.mockResolvedValue({});
      mockPrisma.gameState.update.mockResolvedValue({});
      mockPrisma.game.update.mockResolvedValue({});
      mockPrisma.gameAction.create.mockResolvedValue({});

      await expect(
        engine.playCard(playerId, { cardId: 'double-rent' })
      ).rejects.toThrow('Cannot play Double The Rent without a rent card in hand');
    });
  });

  describe('Debt Collector', () => {
    it('should return payment request for 5M', async () => {
      const engine = createGameEngine();
      const playerId = 'player-1';
      const targetId = 'player-2';
      const debtCard = createActionCard(ActionType.DEBT_COLLECTOR, 3, 'debt-1');

      mockPrisma.game.findUnique.mockResolvedValue({
        id: 'test-game-id',
        currentPlayerId: playerId,
        actionsLeft: 3,
        cardsDrawnThisTurn: true,
      });

      mockPrisma.playerHand.findUnique.mockResolvedValue({
        playerId,
        cards: [debtCard],
      });

      mockPrisma.gameState.findUnique.mockResolvedValue({
        gameId: 'test-game-id',
        discardPile: [],
      });

      mockPrisma.playerHand.update.mockResolvedValue({});
      mockPrisma.gameState.update.mockResolvedValue({});
      mockPrisma.game.update.mockResolvedValue({});
      mockPrisma.gameAction.create.mockResolvedValue({});

      const result = await engine.playCard(playerId, {
        cardId: 'debt-1',
        targetPlayerId: targetId
      });

      expect(result.actionRequest).toBeDefined();
      expect(result.actionRequest.amount).toBe(5);
      expect(result.actionRequest.targetPlayerId).toBe(targetId);
    });
  });

  describe("It's My Birthday", () => {
    it('should return payment requests for all opponents (2M each)', async () => {
      const engine = createGameEngine();
      const playerId = 'player-1';
      const birthdayCard = createActionCard(ActionType.ITS_MY_BIRTHDAY, 2, 'birthday-1');

      mockPrisma.game.findUnique.mockResolvedValue({
        id: 'test-game-id',
        currentPlayerId: playerId,
        actionsLeft: 3,
        cardsDrawnThisTurn: true,
      });

      mockPrisma.playerHand.findUnique.mockResolvedValue({
        playerId,
        cards: [birthdayCard],
      });

      mockPrisma.player.findMany.mockResolvedValue([
        { id: 'player-2' },
        { id: 'player-3' },
      ]);

      mockPrisma.gameState.findUnique.mockResolvedValue({
        gameId: 'test-game-id',
        discardPile: [],
      });

      mockPrisma.playerHand.update.mockResolvedValue({});
      mockPrisma.gameState.update.mockResolvedValue({});
      mockPrisma.game.update.mockResolvedValue({});
      mockPrisma.gameAction.create.mockResolvedValue({});

      const result = await engine.playCard(playerId, { cardId: 'birthday-1' });

      expect(result.actionRequests).toHaveLength(2);
      result.actionRequests.forEach((req: any) => {
        expect(req.amount).toBe(2);
        expect(req.fromPlayerId).toBe(playerId);
      });
    });
  });
});

// ============================================================================
// RENT AND PAYMENT TESTS
// ============================================================================

describe('Rent Cards', () => {
  it('should require rent color to be specified', async () => {
    const engine = createGameEngine();
    const playerId = 'player-1';
    const rentCard = createRentCard(RentType.STANDARD, [PropertyColor.BLUE, PropertyColor.GREEN], 'rent-1');

    mockPrisma.game.findUnique.mockResolvedValue({
      id: 'test-game-id',
      currentPlayerId: playerId,
      actionsLeft: 3,
        cardsDrawnThisTurn: true,
    });

    mockPrisma.playerHand.findUnique.mockResolvedValue({
      playerId,
      cards: [rentCard],
    });

    mockPrisma.playerHand.update.mockResolvedValue({});
    mockPrisma.game.update.mockResolvedValue({});
    mockPrisma.gameAction.create.mockResolvedValue({});

    await expect(
      engine.playCard(playerId, { cardId: 'rent-1' }) // No rentColor
    ).rejects.toThrow('Must specify a color to charge rent for');
  });

  it('should validate rent color matches card colors for standard rent', async () => {
    const engine = createGameEngine();
    const playerId = 'player-1';
    const rentCard = createRentCard(RentType.STANDARD, [PropertyColor.BLUE, PropertyColor.GREEN], 'rent-1');

    mockPrisma.game.findUnique.mockResolvedValue({
      id: 'test-game-id',
      currentPlayerId: playerId,
      actionsLeft: 3,
        cardsDrawnThisTurn: true,
    });

    mockPrisma.playerHand.findUnique.mockResolvedValue({
      playerId,
      cards: [rentCard],
    });

    mockPrisma.playerHand.update.mockResolvedValue({});
    mockPrisma.game.update.mockResolvedValue({});
    mockPrisma.gameAction.create.mockResolvedValue({});

    await expect(
      engine.playCard(playerId, { cardId: 'rent-1', rentColor: PropertyColor.RED })
    ).rejects.toThrow('Rent color must match one of the colors on the rent card');
  });

  it('should require player to own property of rent color', async () => {
    const engine = createGameEngine();
    const playerId = 'player-1';
    const rentCard = createRentCard(RentType.STANDARD, [PropertyColor.BLUE, PropertyColor.GREEN], 'rent-1');

    mockPrisma.game.findUnique.mockResolvedValue({
      id: 'test-game-id',
      currentPlayerId: playerId,
      actionsLeft: 3,
        cardsDrawnThisTurn: true,
    });

    mockPrisma.playerHand.findUnique.mockResolvedValue({
      playerId,
      cards: [rentCard],
    });

    mockPrisma.playerProperties.findUnique.mockResolvedValue({
      playerId,
      propertySets: [], // No properties
    });

    mockPrisma.playerHand.update.mockResolvedValue({});
    mockPrisma.game.update.mockResolvedValue({});
    mockPrisma.gameAction.create.mockResolvedValue({});

    await expect(
      engine.playCard(playerId, { cardId: 'rent-1', rentColor: PropertyColor.BLUE })
    ).rejects.toThrow('Must own at least one property of the chosen color');
  });

  it('should target all opponents for standard rent', async () => {
    const engine = createGameEngine();
    const playerId = 'player-1';
    const rentCard = createRentCard(RentType.STANDARD, [PropertyColor.BLUE, PropertyColor.GREEN], 'rent-1');
    const blueProps = [createPropertyCard(PropertyColor.BLUE, 'Boardwalk')];
    const blueSet = createPropertySet(PropertyColor.BLUE, blueProps, { rentValue: 3 });

    mockPrisma.game.findUnique.mockResolvedValue({
      id: 'test-game-id',
      currentPlayerId: playerId,
      actionsLeft: 3,
        cardsDrawnThisTurn: true,
      doubleRentActive: false,
    });

    mockPrisma.playerHand.findUnique.mockResolvedValue({
      playerId,
      cards: [rentCard],
    });

    mockPrisma.playerProperties.findUnique.mockResolvedValue({
      playerId,
      propertySets: [blueSet],
    });

    mockPrisma.player.findMany.mockResolvedValue([
      { id: 'player-2' },
      { id: 'player-3' },
    ]);

    mockPrisma.gameState.findUnique.mockResolvedValue({
      gameId: 'test-game-id',
      discardPile: [],
    });

    mockPrisma.gameState.update.mockResolvedValue({});
    mockPrisma.playerHand.update.mockResolvedValue({});
    mockPrisma.game.update.mockResolvedValue({});
    mockPrisma.gameAction.create.mockResolvedValue({});

    const result = await engine.playCard(playerId, {
      cardId: 'rent-1',
      rentColor: PropertyColor.BLUE
    });

    expect(result.actionRequests).toHaveLength(2);
  });

  it('should target single opponent for wild rent', async () => {
    const engine = createGameEngine();
    const playerId = 'player-1';
    const rentCard = createRentCard(RentType.WILD, undefined, 'rent-wild');
    const blueProps = [createPropertyCard(PropertyColor.BLUE, 'Boardwalk')];
    const blueSet = createPropertySet(PropertyColor.BLUE, blueProps, { rentValue: 3 });

    mockPrisma.game.findUnique.mockResolvedValue({
      id: 'test-game-id',
      currentPlayerId: playerId,
      actionsLeft: 3,
        cardsDrawnThisTurn: true,
      doubleRentActive: false,
    });

    mockPrisma.playerHand.findUnique.mockResolvedValue({
      playerId,
      cards: [rentCard],
    });

    mockPrisma.playerProperties.findUnique.mockResolvedValue({
      playerId,
      propertySets: [blueSet],
    });

    mockPrisma.gameState.findUnique.mockResolvedValue({
      gameId: 'test-game-id',
      discardPile: [],
    });

    mockPrisma.gameState.update.mockResolvedValue({});
    mockPrisma.playerHand.update.mockResolvedValue({});
    mockPrisma.game.update.mockResolvedValue({});
    mockPrisma.gameAction.create.mockResolvedValue({});

    const result = await engine.playCard(playerId, {
      cardId: 'rent-wild',
      rentColor: PropertyColor.BLUE,
      targetPlayerId: 'player-2',
    });

    expect(result.actionRequest).toBeDefined();
    expect(result.actionRequest.targetPlayerId).toBe('player-2');
  });
});

describe('Payment System', () => {
  it('joins the two halves of a set once a card paid away leaves both unfinished', async () => {
    const engine = createGameEngine();
    const debtorId = 'player-1';
    const creditorId = 'player-2';
    const ventnor = createPropertyCard(PropertyColor.YELLOW, 'Ventnor Avenue', 'ventnor');
    const atlantic = createPropertyCard(PropertyColor.YELLOW, 'Atlantic Avenue', 'atlantic');
    const wild = createPropertyWildcard([PropertyColor.RED, PropertyColor.YELLOW], 3, 'wild-red-yellow');
    const marvin = createPropertyCard(PropertyColor.YELLOW, 'Marvin Gardens', 'marvin');
    const sets = [
      { ...createPropertySet(PropertyColor.YELLOW, [ventnor, atlantic, wild]), id: 'full-yellow' },
      { ...createPropertySet(PropertyColor.YELLOW, [marvin]), id: 'extra-yellow' },
    ];

    mockPrisma.playerBank.findUnique.mockResolvedValue({ cards: [], total: 0 });
    mockPrisma.playerProperties.findUnique.mockImplementation(({ where }) =>
      Promise.resolve({ propertySets: where.playerId === debtorId ? sets : [] })
    );
    mockPrisma.playerBank.update.mockResolvedValue({});
    mockPrisma.playerProperties.update.mockResolvedValue({});
    mockPrisma.gameAction.create.mockResolvedValue({});

    await engine.resolvePayment(debtorId, creditorId, 3, ['wild-red-yellow']);

    const saved = mockPrisma.playerProperties.update.mock.calls
      .find(([args]) => args.where.playerId === debtorId)![0].data.propertySets as PropertySet[];
    expect(saved).toHaveLength(1);
    expect(saved[0].properties.map(c => c.id).sort()).toEqual(['atlantic', 'marvin', 'ventnor']);
    expect(saved[0].isComplete).toBe(true);
  });

  it('should transfer cards from debtor to creditor', async () => {
    const engine = createGameEngine();
    const debtorId = 'player-1';
    const creditorId = 'player-2';
    const paymentCard = createMoneyCard(5, 'money-5');

    mockPrisma.playerBank.findUnique.mockImplementation(({ where }) => {
      if (where.playerId === debtorId) {
        return Promise.resolve({ playerId: debtorId, cards: [paymentCard], total: 5 });
      }
      return Promise.resolve({ playerId: creditorId, cards: [], total: 0 });
    });

    mockPrisma.playerProperties.findUnique.mockResolvedValue({
      propertySets: [],
    });

    mockPrisma.playerBank.update.mockResolvedValue({});
    mockPrisma.playerProperties.update.mockResolvedValue({});
    mockPrisma.gameAction.create.mockResolvedValue({});

    const result = await engine.resolvePayment(debtorId, creditorId, 5, ['money-5']);

    expect(result.paidAmount).toBe(5);
    expect(result.paidCards).toHaveLength(1);
  });

  it('should reject $0 wildcards for payment', async () => {
    const engine = createGameEngine();
    const debtorId = 'player-1';
    const creditorId = 'player-2';
    const wildcard = createPropertyWildcard(
      [PropertyColor.BROWN, PropertyColor.LIGHT_BLUE, PropertyColor.PINK, PropertyColor.ORANGE],
      0,
      'wildcard-0'
    );
    const wildcardSet = createPropertySet(PropertyColor.BROWN, [wildcard]);

    mockPrisma.playerBank.findUnique.mockResolvedValue({
      playerId: debtorId,
      cards: [],
      total: 0,
    });

    mockPrisma.playerProperties.findUnique.mockResolvedValue({
      playerId: debtorId,
      propertySets: [wildcardSet],
    });

    await expect(
      engine.resolvePayment(debtorId, creditorId, 5, ['wildcard-0'])
    ).rejects.toThrow('Cannot use multi-color wildcards for payment: they have no money value');
  });

  it('should return no payment if debtor has nothing on table', async () => {
    const engine = createGameEngine();
    const debtorId = 'player-1';
    const creditorId = 'player-2';

    mockPrisma.playerBank.findUnique.mockResolvedValue({
      playerId: debtorId,
      cards: [],
      total: 0,
    });

    mockPrisma.playerProperties.findUnique.mockResolvedValue({
      playerId: debtorId,
      propertySets: [],
    });

    const result = await engine.resolvePayment(debtorId, creditorId, 5, []);

    expect(result.paidAmount).toBe(0);
    expect(result.paidCards).toHaveLength(0);
  });
});

// ============================================================================
// WIN CONDITION TESTS
// ============================================================================

describe('Win Condition', () => {
  it('joins a yellow set saved split in two and counts the win', async () => {
    const engine = createGameEngine();
    const blue = createPropertySet(PropertyColor.BLUE, [
      createPropertyCard(PropertyColor.BLUE, 'Park Place', 'park'),
      createPropertyCard(PropertyColor.BLUE, 'Boardwalk', 'boardwalk'),
    ]);
    const green = createPropertySet(PropertyColor.GREEN, [
      createPropertyCard(PropertyColor.GREEN, 'Pacific', 'pacific'),
      createPropertyCard(PropertyColor.GREEN, 'North Carolina', 'nc'),
      createPropertyCard(PropertyColor.GREEN, 'Pennsylvania', 'penn'),
    ]);
    const yellowA = { ...createPropertySet(PropertyColor.YELLOW, [
      createPropertyCard(PropertyColor.YELLOW, 'Marvin Gardens', 'marvin'),
      createPropertyWildcard([PropertyColor.WILD], 0, 'any-colour'),
    ]), id: 'yellow-a' };
    const yellowB = { ...createPropertySet(PropertyColor.YELLOW, [
      createPropertyCard(PropertyColor.YELLOW, 'Ventnor Avenue', 'ventnor'),
      createPropertyCard(PropertyColor.YELLOW, 'Atlantic Avenue', 'atlantic'),
    ]), id: 'yellow-b' };
    // The any-colour wild can be yellow
    (yellowA.properties[1] as PropertyWildcard).colors = Object.values(PropertyColor).filter(c => c !== PropertyColor.WILD);

    let saved: PropertySet[] = [];
    mockPrisma.game.findUnique.mockResolvedValue({
      id: 'test-game-id',
      players: [{ id: 'player-1', name: 'Ryan', properties: { propertySets: [yellowA, blue, yellowB, green] } }],
    });
    mockPrisma.playerProperties.update.mockImplementation(({ data }) => {
      saved = data.propertySets;
      return Promise.resolve({});
    });
    mockPrisma.playerProperties.findUnique.mockImplementation(() => Promise.resolve({ propertySets: saved }));
    mockPrisma.game.updateMany.mockResolvedValue({ count: 1 });

    expect(await engine.checkWinner()).toBe('player-1');
    const yellows = saved.filter(set => set.color === PropertyColor.YELLOW);
    expect(yellows.map(set => set.properties.length).sort()).toEqual([1, 3]);
    expect(yellows.find(set => set.properties.length === 3)!.isComplete).toBe(true);
  });

  it('should detect winner with 3 complete sets of different colors', async () => {
    const engine = createGameEngine();

    const blueSet = createPropertySet(
      PropertyColor.BLUE,
      [
        createPropertyCard(PropertyColor.BLUE, 'Park Place'),
        createPropertyCard(PropertyColor.BLUE, 'Boardwalk'),
      ],
      { isComplete: true }
    );

    const brownSet = createPropertySet(
      PropertyColor.BROWN,
      [
        createPropertyCard(PropertyColor.BROWN, 'Baltic'),
        createPropertyCard(PropertyColor.BROWN, 'Mediterranean'),
      ],
      { isComplete: true }
    );

    const greenSet = createPropertySet(
      PropertyColor.GREEN,
      [
        createPropertyCard(PropertyColor.GREEN, 'Pacific'),
        createPropertyCard(PropertyColor.GREEN, 'North Carolina'),
        createPropertyCard(PropertyColor.GREEN, 'Pennsylvania'),
      ],
      { isComplete: true }
    );

    mockPrisma.game.findUnique.mockResolvedValue({
      id: 'test-game-id',
      players: [
        {
          id: 'player-1',
          name: 'Alice',
          properties: {
            propertySets: [blueSet, brownSet, greenSet],
          },
        },
      ],
    });

    mockPrisma.game.updateMany.mockResolvedValue({ count: 1 });

    const winnerId = await engine.checkWinner();

    expect(winnerId).toBe('player-1');
    expect(mockPrisma.game.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          winnerId: 'player-1',
          status: 'COMPLETED',
        }),
      })
    );
  });

  it('should NOT detect winner with 3 complete sets of same color', async () => {
    const engine = createGameEngine();

    // Three "complete" brown sets (hypothetically if cards were duplicated)
    // This tests the uniqueness check
    const brownSet1 = createPropertySet(
      PropertyColor.BROWN,
      [
        createPropertyCard(PropertyColor.BROWN, 'Baltic'),
        createPropertyCard(PropertyColor.BROWN, 'Mediterranean'),
      ],
      { isComplete: true, id: 'brown-1' }
    );

    const brownSet2 = createPropertySet(
      PropertyColor.BROWN,
      [
        createPropertyCard(PropertyColor.BROWN, 'Baltic2'),
        createPropertyCard(PropertyColor.BROWN, 'Mediterranean2'),
      ],
      { isComplete: true, id: 'brown-2' }
    );

    const brownSet3 = createPropertySet(
      PropertyColor.BROWN,
      [
        createPropertyCard(PropertyColor.BROWN, 'Baltic3'),
        createPropertyCard(PropertyColor.BROWN, 'Mediterranean3'),
      ],
      { isComplete: true, id: 'brown-3' }
    );

    mockPrisma.game.findUnique.mockResolvedValue({
      id: 'test-game-id',
      players: [
        {
          id: 'player-1',
          properties: {
            propertySets: [brownSet1, brownSet2, brownSet3],
          },
        },
      ],
    });

    const winnerId = await engine.checkWinner();

    expect(winnerId).toBeNull();
  });

  it('should NOT detect winner with incomplete sets', async () => {
    const engine = createGameEngine();

    const incompleteBlue = createPropertySet(
      PropertyColor.BLUE,
      [createPropertyCard(PropertyColor.BLUE, 'Boardwalk')],
      { isComplete: false }
    );

    const incompleteBrown = createPropertySet(
      PropertyColor.BROWN,
      [createPropertyCard(PropertyColor.BROWN, 'Baltic')],
      { isComplete: false }
    );

    const incompleteGreen = createPropertySet(
      PropertyColor.GREEN,
      [createPropertyCard(PropertyColor.GREEN, 'Pacific')],
      { isComplete: false }
    );

    mockPrisma.game.findUnique.mockResolvedValue({
      id: 'test-game-id',
      players: [
        {
          id: 'player-1',
          properties: {
            propertySets: [incompleteBlue, incompleteBrown, incompleteGreen],
          },
        },
      ],
    });

    const winnerId = await engine.checkWinner();

    expect(winnerId).toBeNull();
  });
});

// ============================================================================
// JUST SAY NO TESTS
// ============================================================================

describe('Just Say No', () => {
  const pendingPayment = (targetPlayerId: string): PendingAction => ({
    actionId: 'action-1',
    type: 'payment',
    cardName: 'Debt Collector',
    fromPlayerId: 'player-2',
    targetPlayerId,
    awaitingPlayerId: targetPlayerId,
    justSayNoCount: 0,
    amount: 5,
  });

  it('should cancel action when played', async () => {
    const engine = createGameEngine();
    const playerId = 'player-1';
    const jsnCard = createActionCard(ActionType.JUST_SAY_NO, 4, 'jsn-1');

    engine.storePendingAction('action-1', pendingPayment(playerId));

    mockPrisma.playerHand.findUnique.mockImplementation(({ where }) => {
      if (where.playerId === playerId) {
        return Promise.resolve({ playerId, cards: [jsnCard] });
      }
      return Promise.resolve({ playerId: 'player-2', cards: [] });
    });

    mockPrisma.playerHand.update.mockResolvedValue({});
    mockPrisma.gameState.findUnique.mockResolvedValue({
      gameId: 'test-game-id',
      discardPile: [],
    });
    mockPrisma.gameState.update.mockResolvedValue({});
    mockPrisma.gameAction.create.mockResolvedValue({});

    const result = await engine.respondToAction(playerId, 'action-1', 'just-say-no');

    expect(result.status).toBe('cancelled');
    expect(result.action.justSayNoCount).toBe(1);
    expect(engine.getPendingAction('action-1')).toBeUndefined();
  });

  it('should throw error if not target of action', async () => {
    const engine = createGameEngine();
    engine.storePendingAction('action-1', pendingPayment('player-3'));

    await expect(
      engine.respondToAction('player-1', 'action-1', 'just-say-no')
    ).rejects.toThrow('You are not the target of this action');
  });

  it('should throw error if no JSN in hand', async () => {
    const engine = createGameEngine();
    const playerId = 'player-1';
    engine.storePendingAction('action-1', pendingPayment(playerId));

    mockPrisma.playerHand.findUnique.mockResolvedValue({
      playerId,
      cards: [], // No JSN
    });

    await expect(
      engine.respondToAction(playerId, 'action-1', 'just-say-no')
    ).rejects.toThrow('No Just Say No card in hand');
  });
});

// ============================================================================
// END TURN TESTS
// ============================================================================

describe('End Turn', () => {
  it('should advance to next player', async () => {
    const engine = createGameEngine();
    const playerId = 'player-1';

    mockPrisma.game.findUnique.mockResolvedValue({
      id: 'test-game-id',
      currentPlayerId: playerId,
      turnNumber: 1,
      players: [
        { id: 'player-1' },
        { id: 'player-2' },
        { id: 'player-3' },
      ],
    });

    mockPrisma.playerHand.findUnique.mockResolvedValue({
      playerId,
      cards: [createMoneyCard(1), createMoneyCard(2)], // Under limit
    });

    mockPrisma.game.update.mockResolvedValue({});
    mockPrisma.gameAction.create.mockResolvedValue({});

    const nextPlayerId = await engine.endTurn(playerId);

    expect(nextPlayerId).toBe('player-2');
    expect(mockPrisma.game.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          currentPlayerId: 'player-2',
          turnNumber: 2,
          actionsLeft: 3,
          cardsDrawnThisTurn: false,
        }),
      })
    );
  });

  it('should wrap around to first player', async () => {
    const engine = createGameEngine();
    const playerId = 'player-3';

    mockPrisma.game.findUnique.mockResolvedValue({
      id: 'test-game-id',
      currentPlayerId: playerId,
      turnNumber: 3,
      players: [
        { id: 'player-1' },
        { id: 'player-2' },
        { id: 'player-3' },
      ],
    });

    mockPrisma.playerHand.findUnique.mockResolvedValue({
      playerId,
      cards: [],
    });

    mockPrisma.game.update.mockResolvedValue({});
    mockPrisma.gameAction.create.mockResolvedValue({});

    const nextPlayerId = await engine.endTurn(playerId);

    expect(nextPlayerId).toBe('player-1');
  });

  it('should throw error if hand exceeds 7 cards', async () => {
    const engine = createGameEngine();
    const playerId = 'player-1';

    mockPrisma.game.findUnique.mockResolvedValue({
      id: 'test-game-id',
      currentPlayerId: playerId,
      players: [{ id: 'player-1' }],
    });

    mockPrisma.playerHand.findUnique.mockResolvedValue({
      playerId,
      cards: [
        createMoneyCard(1),
        createMoneyCard(2),
        createMoneyCard(3),
        createMoneyCard(4),
        createMoneyCard(5),
        createMoneyCard(1),
        createMoneyCard(2),
        createMoneyCard(3), // 8 cards - over limit
      ],
    });

    await expect(engine.endTurn(playerId)).rejects.toThrow(
      'Must discard down to 7 cards before ending turn'
    );
  });
});

// ============================================================================
// WILDCARD FLIPPING TESTS
// ============================================================================

describe('Wildcard Flipping', () => {
  it('should flip wildcard to different color', async () => {
    const engine = createGameEngine();
    const playerId = 'player-1';
    const wildcard = createPropertyWildcard(
      [PropertyColor.BLUE, PropertyColor.GREEN],
      4,
      'wildcard-1'
    );
    const blueSet = createPropertySet(PropertyColor.BLUE, [wildcard], { id: 'set-1' });

    mockPrisma.game.findUnique.mockResolvedValue({
      id: 'test-game-id',
      currentPlayerId: playerId,
    });

    mockPrisma.playerProperties.findUnique.mockResolvedValue({
      playerId,
      propertySets: [blueSet],
    });

    mockPrisma.playerProperties.update.mockResolvedValue({});
    mockPrisma.gameAction.create.mockResolvedValue({});

    const result = await engine.flipWildcard(playerId, 'wildcard-1', PropertyColor.GREEN);

    expect(result.success).toBe(true);
    expect(result.oldColor).toBe(PropertyColor.BLUE);
    expect(result.newColor).toBe(PropertyColor.GREEN);
  });

  it('should reject flipping to invalid color', async () => {
    const engine = createGameEngine();
    const playerId = 'player-1';
    const wildcard = createPropertyWildcard(
      [PropertyColor.BLUE, PropertyColor.GREEN],
      4,
      'wildcard-1'
    );
    const blueSet = createPropertySet(PropertyColor.BLUE, [wildcard], { id: 'set-1' });

    mockPrisma.game.findUnique.mockResolvedValue({
      id: 'test-game-id',
      currentPlayerId: playerId,
    });

    mockPrisma.playerProperties.findUnique.mockResolvedValue({
      playerId,
      propertySets: [blueSet],
    });

    await expect(
      engine.flipWildcard(playerId, 'wildcard-1', PropertyColor.RED)
    ).rejects.toThrow('Invalid color for this wildcard');
  });

  it('should reject flipping when not player turn', async () => {
    const engine = createGameEngine();

    mockPrisma.game.findUnique.mockResolvedValue({
      id: 'test-game-id',
      currentPlayerId: 'other-player',
    });

    await expect(
      engine.flipWildcard('player-1', 'wildcard-1', PropertyColor.GREEN)
    ).rejects.toThrow('Can only flip wildcards during your turn');
  });
});

// ============================================================================
// STEAL/SWAP TESTS
// ============================================================================

describe('Sly Deal', () => {
  it('should steal property from incomplete set', async () => {
    const engine = createGameEngine();
    const playerId = 'player-1';
    const targetId = 'player-2';
    const slyDealCard = createActionCard(ActionType.SLY_DEAL, 3, 'sly-deal');
    const targetProp = createPropertyCard(PropertyColor.BLUE, 'Boardwalk', 'target-prop');
    const targetSet = createPropertySet(PropertyColor.BLUE, [targetProp], {
      id: 'target-set',
      isComplete: false,
    });

    mockPrisma.game.findUnique.mockResolvedValue({
      id: 'test-game-id',
      currentPlayerId: playerId,
      actionsLeft: 3,
        cardsDrawnThisTurn: true,
    });

    mockPrisma.playerHand.findUnique.mockResolvedValue({
      playerId,
      cards: [slyDealCard],
    });

    mockPrisma.playerProperties.findUnique.mockImplementation(({ where }) => {
      if (where.playerId === targetId) {
        return Promise.resolve({ playerId: targetId, propertySets: [targetSet] });
      }
      return Promise.resolve({ playerId, propertySets: [] });
    });

    mockPrisma.gameState.findUnique.mockResolvedValue({
      gameId: 'test-game-id',
      discardPile: [],
    });

    mockPrisma.playerProperties.update.mockResolvedValue({});
    mockPrisma.playerHand.update.mockResolvedValue({});
    mockPrisma.gameState.update.mockResolvedValue({});
    mockPrisma.game.update.mockResolvedValue({});
    mockPrisma.gameAction.create.mockResolvedValue({});

    await engine.playCard(playerId, {
      cardId: 'sly-deal',
      targetPlayerId: targetId,
      targetCardId: 'target-prop',
    });

    expect(mockPrisma.playerProperties.update).toHaveBeenCalled();
  });
});

describe('Deal Breaker', () => {
  it('should steal complete property set including house/hotel', async () => {
    const engine = createGameEngine();
    const playerId = 'player-1';
    const targetId = 'player-2';
    const dealBreakerCard = createActionCard(ActionType.DEAL_BREAKER, 5, 'deal-breaker');

    const prop1 = createPropertyCard(PropertyColor.BLUE, 'Park Place', 'prop-1');
    const prop2 = createPropertyCard(PropertyColor.BLUE, 'Boardwalk', 'prop-2');
    const completeSet = createPropertySet(PropertyColor.BLUE, [prop1, prop2], {
      id: 'complete-set',
      isComplete: true,
      hasHouse: true,
      hasHotel: true,
    });

    mockPrisma.game.findUnique.mockResolvedValue({
      id: 'test-game-id',
      currentPlayerId: playerId,
      actionsLeft: 3,
        cardsDrawnThisTurn: true,
    });

    mockPrisma.playerHand.findUnique.mockResolvedValue({
      playerId,
      cards: [dealBreakerCard],
    });

    mockPrisma.playerProperties.findUnique.mockImplementation(({ where }) => {
      if (where.playerId === targetId) {
        return Promise.resolve({ playerId: targetId, propertySets: [completeSet] });
      }
      return Promise.resolve({ playerId, propertySets: [] });
    });

    mockPrisma.gameState.findUnique.mockResolvedValue({
      gameId: 'test-game-id',
      discardPile: [],
    });

    mockPrisma.playerProperties.update.mockResolvedValue({});
    mockPrisma.playerHand.update.mockResolvedValue({});
    mockPrisma.gameState.update.mockResolvedValue({});
    mockPrisma.game.update.mockResolvedValue({});
    mockPrisma.gameAction.create.mockResolvedValue({});

    await engine.playCard(playerId, {
      cardId: 'deal-breaker',
      targetPlayerId: targetId,
      propertySetId: 'complete-set',
    });

    expect(mockPrisma.playerProperties.update).toHaveBeenCalled();
  });
});

// ============================================================================
// EDGE CASE TESTS
// ============================================================================

describe('Edge Cases', () => {
  describe('Empty Hand Mid-Turn', () => {
    it('should not allow additional draws during turn after initial draw', async () => {
      const engine = createGameEngine();
      const playerId = 'player-1';

      mockPrisma.game.findUnique.mockResolvedValue({
        id: 'test-game-id',
        currentPlayerId: playerId,
        cardsDrawnThisTurn: true, // Already drawn
      });

      await expect(engine.drawCards(playerId)).rejects.toThrow(
        'You have already drawn cards this turn'
      );
    });
  });

  describe('Property Set Rent Values', () => {
    it('should calculate correct rent for partial sets', () => {
      // Test that PROPERTY_RENT_VALUES are correctly applied
      expect(PROPERTY_RENT_VALUES[PropertyColor.BROWN]).toEqual([1, 2]);
      expect(PROPERTY_RENT_VALUES[PropertyColor.BLUE]).toEqual([3, 8]);
      expect(PROPERTY_RENT_VALUES[PropertyColor.RAILROAD]).toEqual([1, 2, 3, 4]);
    });

    it('should calculate correct set sizes', () => {
      expect(PROPERTY_SET_SIZES[PropertyColor.BROWN]).toBe(2);
      expect(PROPERTY_SET_SIZES[PropertyColor.BLUE]).toBe(2);
      expect(PROPERTY_SET_SIZES[PropertyColor.GREEN]).toBe(3);
      expect(PROPERTY_SET_SIZES[PropertyColor.RAILROAD]).toBe(4);
      expect(PROPERTY_SET_SIZES[PropertyColor.UTILITY]).toBe(2);
    });
  });
});

describe('Waiting on an answer', () => {
  const myPendingSteal = (): PendingAction => ({
    actionId: 'action-9',
    type: 'sly-deal',
    cardName: 'Sly Deal',
    fromPlayerId: 'player-1',
    targetPlayerId: 'player-2',
    awaitingPlayerId: 'player-2',
    justSayNoCount: 0,
    targetCardId: 'target-prop',
  });

  beforeEach(() => {
    mockPrisma.game.findUnique.mockResolvedValue({
      id: 'test-game-id',
      currentPlayerId: 'player-1',
      actionsLeft: 2,
      cardsDrawnThisTurn: true,
      players: [{ id: 'player-1' }, { id: 'player-2' }],
    });
    mockPrisma.player.findMany.mockResolvedValue([
      { id: 'player-1', name: 'Sam' },
      { id: 'player-2', name: 'Alex' },
    ]);
    mockPrisma.playerHand.findUnique.mockResolvedValue({
      playerId: 'player-1',
      cards: [createMoneyCard(1, 'money-1')],
    });
  });

  it('blocks the next play until the target answers', async () => {
    const engine = createGameEngine();
    engine.storePendingAction('action-9', myPendingSteal());

    await expect(engine.playCard('player-1', { cardId: 'money-1' }))
      .rejects.toThrow('Wait for Alex to answer your Sly Deal first');
    expect(mockPrisma.playerHand.update).not.toHaveBeenCalled();
  });

  it('blocks ending the turn until the target answers', async () => {
    const engine = createGameEngine();
    engine.storePendingAction('action-9', myPendingSteal());

    await expect(engine.endTurn('player-1')).rejects.toThrow('Wait for Alex to answer your Sly Deal first');
    expect(mockPrisma.game.update).not.toHaveBeenCalled();
  });

  it('does not block on an action someone else played', async () => {
    const engine = createGameEngine();
    engine.storePendingAction('action-9', { ...myPendingSteal(), fromPlayerId: 'player-3' });
    mockPrisma.playerBank.findUnique.mockResolvedValue({ playerId: 'player-1', cards: [] });
    mockPrisma.playerBank.update.mockResolvedValue({});
    mockPrisma.playerHand.update.mockResolvedValue({});
    mockPrisma.game.update.mockResolvedValue({});
    mockPrisma.gameAction.create.mockResolvedValue({});
    mockPrisma.gameState.findUnique.mockResolvedValue({ gameId: 'test-game-id', discardPile: [] });
    mockPrisma.gameState.update.mockResolvedValue({});

    await engine.playCard('player-1', { cardId: 'money-1' });
    expect(mockPrisma.playerBank.update).toHaveBeenCalled();
  });
});
