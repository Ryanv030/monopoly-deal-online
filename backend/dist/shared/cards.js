"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PROPERTY_RENT_VALUES = exports.PROPERTY_SET_SIZES = void 0;
exports.createDeck = createDeck;
exports.shuffleDeck = shuffleDeck;
const types_1 = require("./types");
exports.PROPERTY_SET_SIZES = {
    [types_1.PropertyColor.BROWN]: 2,
    [types_1.PropertyColor.LIGHT_BLUE]: 3,
    [types_1.PropertyColor.PINK]: 3,
    [types_1.PropertyColor.ORANGE]: 3,
    [types_1.PropertyColor.RED]: 3,
    [types_1.PropertyColor.YELLOW]: 3,
    [types_1.PropertyColor.GREEN]: 3,
    [types_1.PropertyColor.BLUE]: 2,
    [types_1.PropertyColor.RAILROAD]: 4,
    [types_1.PropertyColor.UTILITY]: 2,
    [types_1.PropertyColor.WILD]: 0, // Wildcards don't have their own set
};
exports.PROPERTY_RENT_VALUES = {
    [types_1.PropertyColor.BROWN]: [1, 2],
    [types_1.PropertyColor.LIGHT_BLUE]: [1, 2, 3],
    [types_1.PropertyColor.PINK]: [1, 2, 4],
    [types_1.PropertyColor.ORANGE]: [1, 3, 5],
    [types_1.PropertyColor.RED]: [2, 3, 6],
    [types_1.PropertyColor.YELLOW]: [2, 4, 6],
    [types_1.PropertyColor.GREEN]: [2, 4, 7],
    [types_1.PropertyColor.BLUE]: [3, 8],
    [types_1.PropertyColor.RAILROAD]: [1, 2, 3, 4],
    [types_1.PropertyColor.UTILITY]: [1, 2],
    [types_1.PropertyColor.WILD]: [],
};
let cardIdCounter = 0;
function generateCardId() {
    return `card-${++cardIdCounter}`;
}
function createMoneyCards() {
    const cards = [];
    // 1M cards (6 total)
    for (let i = 0; i < 6; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.MONEY,
            value: 1,
        });
    }
    // 2M cards (5 total)
    for (let i = 0; i < 5; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.MONEY,
            value: 2,
        });
    }
    // 3M cards (3 total)
    for (let i = 0; i < 3; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.MONEY,
            value: 3,
        });
    }
    // 4M cards (3 total)
    for (let i = 0; i < 3; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.MONEY,
            value: 4,
        });
    }
    // 5M cards (2 total)
    for (let i = 0; i < 2; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.MONEY,
            value: 5,
        });
    }
    // 10M card (1 total)
    cards.push({
        id: generateCardId(),
        type: types_1.CardType.MONEY,
        value: 10,
    });
    return cards;
}
function createPropertyCards() {
    const cards = [];
    // Brown properties (Baltic Avenue, Mediterranean Avenue)
    cards.push({
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.BROWN,
        name: 'Baltic Avenue',
        value: 1,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.BROWN],
    }, {
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.BROWN,
        name: 'Mediterranean Avenue',
        value: 1,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.BROWN],
    });
    // Light Blue properties (Connecticut, Vermont, Oriental)
    cards.push({
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.LIGHT_BLUE,
        name: 'Connecticut Avenue',
        value: 1,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.LIGHT_BLUE],
    }, {
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.LIGHT_BLUE,
        name: 'Vermont Avenue',
        value: 1,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.LIGHT_BLUE],
    }, {
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.LIGHT_BLUE,
        name: 'Oriental Avenue',
        value: 1,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.LIGHT_BLUE],
    });
    // Pink properties (St. Charles, Virginia, States)
    cards.push({
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.PINK,
        name: 'St. Charles Place',
        value: 2,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.PINK],
    }, {
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.PINK,
        name: 'Virginia Avenue',
        value: 2,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.PINK],
    }, {
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.PINK,
        name: 'States Avenue',
        value: 2,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.PINK],
    });
    // Orange properties (St. James, New York, Tennessee)
    cards.push({
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.ORANGE,
        name: 'St. James Place',
        value: 2,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.ORANGE],
    }, {
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.ORANGE,
        name: 'New York Avenue',
        value: 2,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.ORANGE],
    }, {
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.ORANGE,
        name: 'Tennessee Avenue',
        value: 2,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.ORANGE],
    });
    // Red properties (Kentucky, Indiana, Illinois)
    cards.push({
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.RED,
        name: 'Kentucky Avenue',
        value: 3,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.RED],
    }, {
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.RED,
        name: 'Indiana Avenue',
        value: 3,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.RED],
    }, {
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.RED,
        name: 'Illinois Avenue',
        value: 3,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.RED],
    });
    // Yellow properties (Atlantic, Ventnor, Marvin Gardens)
    cards.push({
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.YELLOW,
        name: 'Atlantic Avenue',
        value: 3,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.YELLOW],
    }, {
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.YELLOW,
        name: 'Ventnor Avenue',
        value: 3,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.YELLOW],
    }, {
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.YELLOW,
        name: 'Marvin Gardens',
        value: 3,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.YELLOW],
    });
    // Green properties (Pacific, North Carolina, Pennsylvania)
    cards.push({
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.GREEN,
        name: 'Pacific Avenue',
        value: 4,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.GREEN],
    }, {
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.GREEN,
        name: 'North Carolina Avenue',
        value: 4,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.GREEN],
    }, {
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.GREEN,
        name: 'Pennsylvania Avenue',
        value: 4,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.GREEN],
    });
    // Blue properties (Park Place, Boardwalk)
    cards.push({
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.BLUE,
        name: 'Park Place',
        value: 4,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.BLUE],
    }, {
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.BLUE,
        name: 'Boardwalk',
        value: 4,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.BLUE],
    });
    // Railroad properties (4 railroads)
    const railroads = ['Reading Railroad', 'Pennsylvania Railroad', 'B&O Railroad', 'Short Line Railroad'];
    railroads.forEach(name => {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.PROPERTY,
            color: types_1.PropertyColor.RAILROAD,
            name,
            value: 2,
            rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.RAILROAD],
        });
    });
    // Utility properties (Electric Company, Water Works)
    cards.push({
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.UTILITY,
        name: 'Electric Company',
        value: 2,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.UTILITY],
    }, {
        id: generateCardId(),
        type: types_1.CardType.PROPERTY,
        color: types_1.PropertyColor.UTILITY,
        name: 'Water Works',
        value: 2,
        rentValues: exports.PROPERTY_RENT_VALUES[types_1.PropertyColor.UTILITY],
    });
    return cards;
}
function createPropertyWildcards() {
    const cards = [];
    // 2-color wildcards (value: 4M each)
    // Brown/Light Blue
    cards.push({
        id: generateCardId(),
        type: types_1.CardType.PROPERTY_WILDCARD,
        value: 1,
        colors: [types_1.PropertyColor.BROWN, types_1.PropertyColor.LIGHT_BLUE],
    });
    // Pink/Orange
    for (let i = 0; i < 2; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.PROPERTY_WILDCARD,
            value: 2,
            colors: [types_1.PropertyColor.PINK, types_1.PropertyColor.ORANGE],
        });
    }
    // Red/Yellow
    for (let i = 0; i < 2; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.PROPERTY_WILDCARD,
            value: 3,
            colors: [types_1.PropertyColor.RED, types_1.PropertyColor.YELLOW],
        });
    }
    // Green/Blue
    cards.push({
        id: generateCardId(),
        type: types_1.CardType.PROPERTY_WILDCARD,
        value: 4,
        colors: [types_1.PropertyColor.GREEN, types_1.PropertyColor.BLUE],
    });
    // Railroad/Green
    cards.push({
        id: generateCardId(),
        type: types_1.CardType.PROPERTY_WILDCARD,
        value: 4,
        colors: [types_1.PropertyColor.RAILROAD, types_1.PropertyColor.GREEN],
    });
    // Railroad/Utility
    cards.push({
        id: generateCardId(),
        type: types_1.CardType.PROPERTY_WILDCARD,
        value: 2,
        colors: [types_1.PropertyColor.RAILROAD, types_1.PropertyColor.UTILITY],
    });
    // Light Blue/Railroad
    cards.push({
        id: generateCardId(),
        type: types_1.CardType.PROPERTY_WILDCARD,
        value: 4,
        colors: [types_1.PropertyColor.LIGHT_BLUE, types_1.PropertyColor.RAILROAD],
    });
    // Multi-color wildcard (can be any color - 2 cards at 0 value)
    for (let i = 0; i < 2; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.PROPERTY_WILDCARD,
            value: 0,
            colors: [
                types_1.PropertyColor.BROWN,
                types_1.PropertyColor.LIGHT_BLUE,
                types_1.PropertyColor.PINK,
                types_1.PropertyColor.ORANGE,
                types_1.PropertyColor.RED,
                types_1.PropertyColor.YELLOW,
                types_1.PropertyColor.GREEN,
                types_1.PropertyColor.BLUE,
                types_1.PropertyColor.RAILROAD,
                types_1.PropertyColor.UTILITY,
            ],
        });
    }
    return cards;
}
function createActionCards() {
    const cards = [];
    // Pass Go (10 cards, value: 1M)
    for (let i = 0; i < 10; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.ACTION,
            actionType: types_1.ActionType.PASS_GO,
            value: 1,
            description: 'Draw 2 extra cards.',
        });
    }
    // Sly Deal (3 cards, value: 3M)
    for (let i = 0; i < 3; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.ACTION,
            actionType: types_1.ActionType.SLY_DEAL,
            value: 3,
            description: 'Steal a property from another player (not from a complete set).',
            targetType: 'single',
        });
    }
    // Force Deal (4 cards, value: 3M)
    for (let i = 0; i < 4; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.ACTION,
            actionType: types_1.ActionType.FORCE_DEAL,
            value: 3,
            description: 'Swap a property with another player (not from complete sets).',
            targetType: 'single',
        });
    }
    // Deal Breaker (2 cards, value: 5M)
    for (let i = 0; i < 2; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.ACTION,
            actionType: types_1.ActionType.DEAL_BREAKER,
            value: 5,
            description: 'Steal a complete property set from another player.',
            targetType: 'single',
        });
    }
    // Just Say No (3 cards, value: 4M)
    for (let i = 0; i < 3; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.ACTION,
            actionType: types_1.ActionType.JUST_SAY_NO,
            value: 4,
            description: 'Cancel any action played against you.',
        });
    }
    // Debt Collector (3 cards, value: 3M)
    for (let i = 0; i < 3; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.ACTION,
            actionType: types_1.ActionType.DEBT_COLLECTOR,
            value: 3,
            description: 'Force any player to pay you 5M.',
            targetType: 'single',
        });
    }
    // It's My Birthday (3 cards, value: 2M)
    for (let i = 0; i < 3; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.ACTION,
            actionType: types_1.ActionType.ITS_MY_BIRTHDAY,
            value: 2,
            description: 'All players pay you 2M.',
            targetType: 'all',
        });
    }
    // Double the Rent (2 cards, value: 1M)
    for (let i = 0; i < 2; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.ACTION,
            actionType: types_1.ActionType.DOUBLE_THE_RENT,
            value: 1,
            description: 'Double the rent amount on your next rent card.',
        });
    }
    // House (3 cards, value: 3M)
    for (let i = 0; i < 3; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.ACTION,
            actionType: types_1.ActionType.HOUSE,
            value: 3,
            description: 'Add to a complete property set to increase rent by 3M.',
        });
    }
    // Hotel (3 cards, value: 4M)
    for (let i = 0; i < 3; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.ACTION,
            actionType: types_1.ActionType.HOTEL,
            value: 4,
            description: 'Add to a complete property set with a house to increase rent by 4M.',
        });
    }
    return cards;
}
function createRentCards() {
    const cards = [];
    // Standard color rent cards (2 each for dual colors)
    // Brown/Light Blue
    for (let i = 0; i < 2; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.RENT,
            rentType: types_1.RentType.STANDARD,
            value: 1,
            colors: [types_1.PropertyColor.BROWN, types_1.PropertyColor.LIGHT_BLUE],
        });
    }
    // Pink/Orange
    for (let i = 0; i < 2; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.RENT,
            rentType: types_1.RentType.STANDARD,
            value: 1,
            colors: [types_1.PropertyColor.PINK, types_1.PropertyColor.ORANGE],
        });
    }
    // Red/Yellow
    for (let i = 0; i < 2; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.RENT,
            rentType: types_1.RentType.STANDARD,
            value: 1,
            colors: [types_1.PropertyColor.RED, types_1.PropertyColor.YELLOW],
        });
    }
    // Green/Blue
    for (let i = 0; i < 2; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.RENT,
            rentType: types_1.RentType.STANDARD,
            value: 1,
            colors: [types_1.PropertyColor.GREEN, types_1.PropertyColor.BLUE],
        });
    }
    // Railroad/Utility
    for (let i = 0; i < 2; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.RENT,
            rentType: types_1.RentType.STANDARD,
            value: 1,
            colors: [types_1.PropertyColor.RAILROAD, types_1.PropertyColor.UTILITY],
        });
    }
    // Wild rent cards (3 total, can charge any color)
    for (let i = 0; i < 3; i++) {
        cards.push({
            id: generateCardId(),
            type: types_1.CardType.RENT,
            rentType: types_1.RentType.WILD,
            value: 3,
        });
    }
    return cards;
}
function createDeck() {
    // Reset counter for consistent IDs
    cardIdCounter = 0;
    const deck = [
        ...createMoneyCards(), // 20 cards
        ...createPropertyCards(), // 28 cards
        ...createPropertyWildcards(), // 11 cards
        ...createActionCards(), // 34 cards
        ...createRentCards(), // 13 cards
    ];
    // Total: 106 cards
    return shuffleDeck(deck);
}
function shuffleDeck(deck) {
    const shuffled = [...deck];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
}
//# sourceMappingURL=cards.js.map