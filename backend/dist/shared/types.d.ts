export declare enum CardType {
    MONEY = "MONEY",
    PROPERTY = "PROPERTY",
    PROPERTY_WILDCARD = "PROPERTY_WILDCARD",
    ACTION = "ACTION",
    RENT = "RENT"
}
export declare enum ActionType {
    PASS_GO = "PASS_GO",
    SLY_DEAL = "SLY_DEAL",
    FORCE_DEAL = "FORCE_DEAL",
    DEAL_BREAKER = "DEAL_BREAKER",
    JUST_SAY_NO = "JUST_SAY_NO",
    DEBT_COLLECTOR = "DEBT_COLLECTOR",
    ITS_MY_BIRTHDAY = "ITS_MY_BIRTHDAY",
    DOUBLE_THE_RENT = "DOUBLE_THE_RENT",
    HOUSE = "HOUSE",
    HOTEL = "HOTEL"
}
export declare enum PropertyColor {
    BROWN = "BROWN",
    LIGHT_BLUE = "LIGHT_BLUE",
    PINK = "PINK",
    ORANGE = "ORANGE",
    RED = "RED",
    YELLOW = "YELLOW",
    GREEN = "GREEN",
    BLUE = "BLUE",
    RAILROAD = "RAILROAD",
    UTILITY = "UTILITY",
    WILD = "WILD"
}
export declare enum RentType {
    STANDARD = "STANDARD",
    WILD = "WILD"
}
export interface Card {
    id: string;
    type: CardType;
    value: number;
}
export interface MoneyCard extends Card {
    type: CardType.MONEY;
}
export interface PropertyCard extends Card {
    type: CardType.PROPERTY;
    color: PropertyColor;
    name: string;
    rentValues: number[];
}
export interface PropertyWildcard extends Card {
    type: CardType.PROPERTY_WILDCARD;
    colors: PropertyColor[];
}
export interface ActionCard extends Card {
    type: CardType.ACTION;
    actionType: ActionType;
    description: string;
    targetType?: 'single' | 'all';
}
export interface RentCard extends Card {
    type: CardType.RENT;
    rentType: RentType;
    colors?: PropertyColor[];
}
export type AnyCard = MoneyCard | PropertyCard | PropertyWildcard | ActionCard | RentCard;
export interface PropertySet {
    id: string;
    color: PropertyColor;
    properties: (PropertyCard | PropertyWildcard)[];
    hasHouse: boolean;
    hasHotel: boolean;
    isComplete: boolean;
    maxSize: number;
    rentValue: number;
}
export interface Player {
    id: string;
    name: string;
    socketId?: string;
    position: number;
    isHost: boolean;
    isCurrentPlayer: boolean;
    handCount: number;
    bankValue: number;
    propertySets: PropertySet[];
    connected: boolean;
}
export interface GameState {
    roomCode: string;
    status: 'WAITING' | 'IN_PROGRESS' | 'COMPLETED' | 'ABANDONED';
    players: Player[];
    currentPlayerId: string | null;
    currentPlayerIndex: number;
    turnNumber: number;
    actionsLeft: number;
    winnerId: string | null;
    drawPileCount: number;
    discardPileTop?: AnyCard;
}
export interface PlayerGameView extends GameState {
    myHand: AnyCard[];
    myBank: AnyCard[];
    myProperties: PropertySet[];
}
export interface CreateRoomData {
    playerName: string;
}
export interface JoinRoomData {
    roomCode: string;
    playerName: string;
}
export interface PlayCardData {
    cardId: string;
    targetPlayerId?: string;
    targetCardId?: string;
    propertySetId?: string;
    paymentCardIds?: string[];
}
export interface RearrangePropertiesData {
    fromSetId: string;
    toSetId: string;
    cardId: string;
}
export interface SocketEvents {
    'create-room': (data: CreateRoomData) => void;
    'join-room': (data: JoinRoomData) => void;
    'start-game': () => void;
    'draw-cards': () => void;
    'play-card': (data: PlayCardData) => void;
    'end-turn': () => void;
    'rearrange-properties': (data: RearrangePropertiesData) => void;
    'just-say-no': (actionId: string) => void;
    'pay-request': (paymentCardIds: string[]) => void;
    'reconnect-player': (playerId: string, roomCode: string) => void;
    'room-created': (data: {
        roomCode: string;
        playerId: string;
    }) => void;
    'player-joined': (player: Player) => void;
    'player-left': (playerId: string) => void;
    'player-reconnected': (playerId: string) => void;
    'game-started': () => void;
    'game-state-update': (state: PlayerGameView) => void;
    'cards-drawn': (cards: AnyCard[]) => void;
    'card-played': (data: {
        playerId: string;
        card: AnyCard;
    }) => void;
    'turn-changed': (nextPlayerId: string) => void;
    'action-request': (data: {
        actionId: string;
        type: string;
        fromPlayerId: string;
        amount?: number;
        card?: AnyCard;
    }) => void;
    'game-won': (winnerId: string) => void;
    'error': (message: string) => void;
}
//# sourceMappingURL=types.d.ts.map