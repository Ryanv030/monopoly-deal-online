import {
  type ActionCard,
  type AnyCard,
  type PropertySet,
  CardType,
  ActionType,
  PropertyColor,
  RentType,
} from './types';

export const HOUSE_RENT_BONUS = 3;
export const HOTEL_RENT_BONUS = 4;
// House rule switch. false (the standard rule): a hotel adds $4M on top of the
// house's $3M, $7M in all. true: the hotel replaces the house bonus, $4M in all.
export const HOTEL_REPLACES_HOUSE_BONUS = false;

/**
 * What the buildings on a set add to its rent. They only count while the set
 * is complete, and a hotel only counts while there is a house under it.
 */
export function buildingRentBonus(
  set: Pick<PropertySet, 'hasHouse' | 'hasHotel'>,
  isComplete: boolean
): number {
  if (!isComplete || !set.hasHouse) return 0;
  if (!set.hasHotel) return HOUSE_RENT_BONUS;
  return HOTEL_REPLACES_HOUSE_BONUS ? HOTEL_RENT_BONUS : HOUSE_RENT_BONUS + HOTEL_RENT_BONUS;
}

/**
 * The House and Hotel cards on a set. A set saved before the cards themselves
 * were kept only has the flags, so a stand-in card is made for it.
 */
export function buildingCards(set: PropertySet): ActionCard[] {
  const cards: ActionCard[] = [];
  if (set.hasHouse) {
    cards.push(set.houseCard ?? {
      id: `house-${set.id}`,
      type: CardType.ACTION,
      actionType: ActionType.HOUSE,
      value: 3,
      description: 'Add to a complete property set to increase rent by 3M.',
    });
  }
  if (set.hasHotel) {
    cards.push(set.hotelCard ?? {
      id: `hotel-${set.id}`,
      type: CardType.ACTION,
      actionType: ActionType.HOTEL,
      value: 4,
      description: 'Add to a complete property set with a house to increase rent by 4M.',
    });
  }
  return cards;
}

export const PROPERTY_SET_SIZES: Record<PropertyColor, number> = {
  [PropertyColor.BROWN]: 2,
  [PropertyColor.LIGHT_BLUE]: 3,
  [PropertyColor.PINK]: 3,
  [PropertyColor.ORANGE]: 3,
  [PropertyColor.RED]: 3,
  [PropertyColor.YELLOW]: 3,
  [PropertyColor.GREEN]: 3,
  [PropertyColor.BLUE]: 2,
  [PropertyColor.RAILROAD]: 4,
  [PropertyColor.UTILITY]: 2,
  [PropertyColor.WILD]: 0, // Wildcards don't have their own set
};

export const PROPERTY_RENT_VALUES: Record<PropertyColor, number[]> = {
  [PropertyColor.BROWN]: [1, 2],
  [PropertyColor.LIGHT_BLUE]: [1, 2, 3],
  [PropertyColor.PINK]: [1, 2, 4],
  [PropertyColor.ORANGE]: [1, 3, 5],
  [PropertyColor.RED]: [2, 3, 6],
  [PropertyColor.YELLOW]: [2, 4, 6],
  [PropertyColor.GREEN]: [2, 4, 7],
  [PropertyColor.BLUE]: [3, 8],
  [PropertyColor.RAILROAD]: [1, 2, 3, 4],
  [PropertyColor.UTILITY]: [1, 2],
  [PropertyColor.WILD]: [],
};

let cardIdCounter = 0;

function generateCardId(): string {
  return `card-${++cardIdCounter}`;
}

function createMoneyCards(): AnyCard[] {
  const cards: AnyCard[] = [];
  
  // 1M cards (6 total)
  for (let i = 0; i < 6; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.MONEY,
      value: 1,
    });
  }
  
  // 2M cards (5 total)
  for (let i = 0; i < 5; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.MONEY,
      value: 2,
    });
  }
  
  // 3M cards (3 total)
  for (let i = 0; i < 3; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.MONEY,
      value: 3,
    });
  }
  
  // 4M cards (3 total)
  for (let i = 0; i < 3; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.MONEY,
      value: 4,
    });
  }
  
  // 5M cards (2 total)
  for (let i = 0; i < 2; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.MONEY,
      value: 5,
    });
  }
  
  // 10M card (1 total)
  cards.push({
    id: generateCardId(),
    type: CardType.MONEY,
    value: 10,
  });
  
  return cards;
}

function createPropertyCards(): AnyCard[] {
  const cards: AnyCard[] = [];
  
  // Brown properties (Baltic Avenue, Mediterranean Avenue)
  cards.push(
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.BROWN,
      name: 'Baltic Avenue',
      value: 1,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.BROWN],
    },
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.BROWN,
      name: 'Mediterranean Avenue',
      value: 1,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.BROWN],
    }
  );
  
  // Light Blue properties (Connecticut, Vermont, Oriental)
  cards.push(
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.LIGHT_BLUE,
      name: 'Connecticut Avenue',
      value: 1,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.LIGHT_BLUE],
    },
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.LIGHT_BLUE,
      name: 'Vermont Avenue',
      value: 1,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.LIGHT_BLUE],
    },
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.LIGHT_BLUE,
      name: 'Oriental Avenue',
      value: 1,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.LIGHT_BLUE],
    }
  );
  
  // Pink properties (St. Charles, Virginia, States)
  cards.push(
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.PINK,
      name: 'St. Charles Place',
      value: 2,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.PINK],
    },
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.PINK,
      name: 'Virginia Avenue',
      value: 2,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.PINK],
    },
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.PINK,
      name: 'States Avenue',
      value: 2,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.PINK],
    }
  );
  
  // Orange properties (St. James, New York, Tennessee)
  cards.push(
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.ORANGE,
      name: 'St. James Place',
      value: 2,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.ORANGE],
    },
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.ORANGE,
      name: 'New York Avenue',
      value: 2,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.ORANGE],
    },
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.ORANGE,
      name: 'Tennessee Avenue',
      value: 2,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.ORANGE],
    }
  );
  
  // Red properties (Kentucky, Indiana, Illinois)
  cards.push(
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.RED,
      name: 'Kentucky Avenue',
      value: 3,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.RED],
    },
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.RED,
      name: 'Indiana Avenue',
      value: 3,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.RED],
    },
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.RED,
      name: 'Illinois Avenue',
      value: 3,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.RED],
    }
  );
  
  // Yellow properties (Atlantic, Ventnor, Marvin Gardens)
  cards.push(
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.YELLOW,
      name: 'Atlantic Avenue',
      value: 3,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.YELLOW],
    },
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.YELLOW,
      name: 'Ventnor Avenue',
      value: 3,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.YELLOW],
    },
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.YELLOW,
      name: 'Marvin Gardens',
      value: 3,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.YELLOW],
    }
  );
  
  // Green properties (Pacific, North Carolina, Pennsylvania)
  cards.push(
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.GREEN,
      name: 'Pacific Avenue',
      value: 4,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.GREEN],
    },
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.GREEN,
      name: 'North Carolina Avenue',
      value: 4,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.GREEN],
    },
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.GREEN,
      name: 'Pennsylvania Avenue',
      value: 4,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.GREEN],
    }
  );
  
  // Blue properties (Park Place, Boardwalk)
  cards.push(
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.BLUE,
      name: 'Park Place',
      value: 4,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.BLUE],
    },
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.BLUE,
      name: 'Boardwalk',
      value: 4,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.BLUE],
    }
  );
  
  // Railroad properties (4 railroads)
  const railroads = ['Reading Railroad', 'Pennsylvania Railroad', 'B&O Railroad', 'Short Line Railroad'];
  railroads.forEach(name => {
    cards.push({
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.RAILROAD,
      name,
      value: 2,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.RAILROAD],
    });
  });
  
  // Utility properties (Electric Company, Water Works)
  cards.push(
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.UTILITY,
      name: 'Electric Company',
      value: 2,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.UTILITY],
    },
    {
      id: generateCardId(),
      type: CardType.PROPERTY,
      color: PropertyColor.UTILITY,
      name: 'Water Works',
      value: 2,
      rentValues: PROPERTY_RENT_VALUES[PropertyColor.UTILITY],
    }
  );
  
  return cards;
}

function createPropertyWildcards(): AnyCard[] {
  const cards: AnyCard[] = [];
  
  // 2-color wildcards (value: 4M each)
  // Brown/Light Blue
  cards.push({
    id: generateCardId(),
    type: CardType.PROPERTY_WILDCARD,
    value: 1,
    colors: [PropertyColor.BROWN, PropertyColor.LIGHT_BLUE],
  });
  
  // Pink/Orange
  for (let i = 0; i < 2; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.PROPERTY_WILDCARD,
      value: 2,
      colors: [PropertyColor.PINK, PropertyColor.ORANGE],
    });
  }
  
  // Red/Yellow
  for (let i = 0; i < 2; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.PROPERTY_WILDCARD,
      value: 3,
      colors: [PropertyColor.RED, PropertyColor.YELLOW],
    });
  }
  
  // Green/Blue
  cards.push({
    id: generateCardId(),
    type: CardType.PROPERTY_WILDCARD,
    value: 4,
    colors: [PropertyColor.GREEN, PropertyColor.BLUE],
  });
  
  // Railroad/Green
  cards.push({
    id: generateCardId(),
    type: CardType.PROPERTY_WILDCARD,
    value: 4,
    colors: [PropertyColor.RAILROAD, PropertyColor.GREEN],
  });
  
  // Railroad/Utility
  cards.push({
    id: generateCardId(),
    type: CardType.PROPERTY_WILDCARD,
    value: 2,
    colors: [PropertyColor.RAILROAD, PropertyColor.UTILITY],
  });
  
  // Light Blue/Railroad
  cards.push({
    id: generateCardId(),
    type: CardType.PROPERTY_WILDCARD,
    value: 4,
    colors: [PropertyColor.LIGHT_BLUE, PropertyColor.RAILROAD],
  });
  
  // Multi-color wildcard (can be any color - 2 cards at 0 value)
  for (let i = 0; i < 2; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.PROPERTY_WILDCARD,
      value: 0,
      colors: [
        PropertyColor.BROWN,
        PropertyColor.LIGHT_BLUE,
        PropertyColor.PINK,
        PropertyColor.ORANGE,
        PropertyColor.RED,
        PropertyColor.YELLOW,
        PropertyColor.GREEN,
        PropertyColor.BLUE,
        PropertyColor.RAILROAD,
        PropertyColor.UTILITY,
      ],
    });
  }
  
  return cards;
}

function createActionCards(): AnyCard[] {
  const cards: AnyCard[] = [];
  
  // Pass Go (10 cards, value: 1M)
  for (let i = 0; i < 10; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.ACTION,
      actionType: ActionType.PASS_GO,
      value: 1,
      description: 'Draw 2 extra cards.',
    });
  }
  
  // Sly Deal (3 cards, value: 3M)
  for (let i = 0; i < 3; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.ACTION,
      actionType: ActionType.SLY_DEAL,
      value: 3,
      description: 'Steal a property from another player (not from a complete set).',
      targetType: 'single',
    });
  }
  
  // Force Deal (4 cards, value: 3M)
  for (let i = 0; i < 4; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.ACTION,
      actionType: ActionType.FORCE_DEAL,
      value: 3,
      description: 'Swap a property with another player (not from complete sets).',
      targetType: 'single',
    });
  }
  
  // Deal Breaker (2 cards, value: 5M)
  for (let i = 0; i < 2; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.ACTION,
      actionType: ActionType.DEAL_BREAKER,
      value: 5,
      description: 'Steal a complete property set from another player.',
      targetType: 'single',
    });
  }
  
  // Just Say No (3 cards, value: 4M)
  for (let i = 0; i < 3; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.ACTION,
      actionType: ActionType.JUST_SAY_NO,
      value: 4,
      description: 'Cancel any action played against you.',
    });
  }
  
  // Debt Collector (3 cards, value: 3M)
  for (let i = 0; i < 3; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.ACTION,
      actionType: ActionType.DEBT_COLLECTOR,
      value: 3,
      description: 'Force any player to pay you 5M.',
      targetType: 'single',
    });
  }
  
  // It's My Birthday (3 cards, value: 2M)
  for (let i = 0; i < 3; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.ACTION,
      actionType: ActionType.ITS_MY_BIRTHDAY,
      value: 2,
      description: 'All players pay you 2M.',
      targetType: 'all',
    });
  }
  
  // Double the Rent (2 cards, value: 1M)
  for (let i = 0; i < 2; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.ACTION,
      actionType: ActionType.DOUBLE_THE_RENT,
      value: 1,
      description: 'Double the rent amount on your next rent card.',
    });
  }
  
  // House (3 cards, value: 3M)
  for (let i = 0; i < 3; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.ACTION,
      actionType: ActionType.HOUSE,
      value: 3,
      description: 'Add to a complete property set to increase rent by 3M.',
    });
  }
  
  // Hotel (3 cards, value: 4M)
  for (let i = 0; i < 3; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.ACTION,
      actionType: ActionType.HOTEL,
      value: 4,
      description: 'Add to a complete property set with a house to increase rent by 4M.',
    });
  }
  
  return cards;
}

function createRentCards(): AnyCard[] {
  const cards: AnyCard[] = [];
  
  // Standard color rent cards (2 each for dual colors)
  // Brown/Light Blue
  for (let i = 0; i < 2; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.RENT,
      rentType: RentType.STANDARD,
      value: 1,
      colors: [PropertyColor.BROWN, PropertyColor.LIGHT_BLUE],
    });
  }
  
  // Pink/Orange
  for (let i = 0; i < 2; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.RENT,
      rentType: RentType.STANDARD,
      value: 1,
      colors: [PropertyColor.PINK, PropertyColor.ORANGE],
    });
  }
  
  // Red/Yellow
  for (let i = 0; i < 2; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.RENT,
      rentType: RentType.STANDARD,
      value: 1,
      colors: [PropertyColor.RED, PropertyColor.YELLOW],
    });
  }
  
  // Green/Blue
  for (let i = 0; i < 2; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.RENT,
      rentType: RentType.STANDARD,
      value: 1,
      colors: [PropertyColor.GREEN, PropertyColor.BLUE],
    });
  }
  
  // Railroad/Utility
  for (let i = 0; i < 2; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.RENT,
      rentType: RentType.STANDARD,
      value: 1,
      colors: [PropertyColor.RAILROAD, PropertyColor.UTILITY],
    });
  }
  
  // Wild rent cards (3 total, can charge any color)
  for (let i = 0; i < 3; i++) {
    cards.push({
      id: generateCardId(),
      type: CardType.RENT,
      rentType: RentType.WILD,
      value: 3,
    });
  }
  
  return cards;
}

export function createDeck(): AnyCard[] {
  // Reset counter for consistent IDs
  cardIdCounter = 0;
  
  const deck: AnyCard[] = [
    ...createMoneyCards(),      // 20 cards
    ...createPropertyCards(),   // 28 cards
    ...createPropertyWildcards(), // 11 cards
    ...createActionCards(),     // 34 cards
    ...createRentCards(),       // 13 cards
  ];
  
  // Total: 106 cards
  return shuffleDeck(deck);
}

export function shuffleDeck(deck: AnyCard[]): AnyCard[] {
  const shuffled = [...deck];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}