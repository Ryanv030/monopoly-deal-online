export const CardType = {
  MONEY: 'MONEY',
  PROPERTY: 'PROPERTY',
  PROPERTY_WILDCARD: 'PROPERTY_WILDCARD',
  ACTION: 'ACTION',
  RENT: 'RENT',
} as const;

export type CardType = typeof CardType[keyof typeof CardType];

export const ActionType = {
  PASS_GO: 'PASS_GO',
  SLY_DEAL: 'SLY_DEAL',
  FORCE_DEAL: 'FORCE_DEAL',
  DEAL_BREAKER: 'DEAL_BREAKER',
  JUST_SAY_NO: 'JUST_SAY_NO',
  DEBT_COLLECTOR: 'DEBT_COLLECTOR',
  ITS_MY_BIRTHDAY: 'ITS_MY_BIRTHDAY',
  DOUBLE_THE_RENT: 'DOUBLE_THE_RENT',
  HOUSE: 'HOUSE',
  HOTEL: 'HOTEL',
} as const;

export type ActionType = typeof ActionType[keyof typeof ActionType];

export const PropertyColor = {
  BROWN: 'BROWN',
  LIGHT_BLUE: 'LIGHT_BLUE',
  PINK: 'PINK',
  ORANGE: 'ORANGE',
  RED: 'RED',
  YELLOW: 'YELLOW',
  GREEN: 'GREEN',
  BLUE: 'BLUE',
  RAILROAD: 'RAILROAD',
  UTILITY: 'UTILITY',
  WILD: 'WILD',
} as const;

export type PropertyColor = typeof PropertyColor[keyof typeof PropertyColor];

export const RentType = {
  STANDARD: 'STANDARD',
  WILD: 'WILD',
} as const;

export type RentType = typeof RentType[keyof typeof RentType];

export interface Card {
  id: string;
  type: CardType;
  value: number; // Money value or rent amount
}

export interface MoneyCard extends Card {
  type: typeof CardType.MONEY;
}

export interface PropertyCard extends Card {
  type: typeof CardType.PROPERTY;
  color: PropertyColor;
  name: string;
  rentValues: number[]; // Rent values based on set size
}

export interface PropertyWildcard extends Card {
  type: typeof CardType.PROPERTY_WILDCARD;
  colors: PropertyColor[]; // Can be used as any of these colors
}

export interface ActionCard extends Card {
  type: typeof CardType.ACTION;
  actionType: ActionType;
  description: string;
  targetType?: 'single' | 'all'; // Who the action targets
}

export interface RentCard extends Card {
  type: typeof CardType.RENT;
  rentType: RentType;
  colors?: PropertyColor[]; // For standard rent cards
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
  cardsDrawnThisTurn: boolean;
  winnerId: string | null;
  drawPileCount: number;
  discardPileTop?: AnyCard;
}

export interface PlayerGameView extends GameState {
  myHand: AnyCard[];
  myBank: AnyCard[];
  myProperties: PropertySet[];
}

// Socket event types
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
  rentColor?: PropertyColor;  // For rent cards: which color to charge rent for
  playAsMoney?: boolean;      // For action cards: bank as money instead of playing
}

export interface RearrangePropertiesData {
  fromSetId: string;
  toSetId: string;
  cardId: string;
}

export interface PendingAction {
  id: string;
  type: ActionType | 'payment';
  fromPlayerId: string;
  targetPlayerId: string;
  originalPlayerId: string;  // The player who initiated the action chain
  payload: {
    amount?: number;
    cardId?: string;
    setId?: string;
    rentColor?: PropertyColor;
  };
  justSayNoCount: number;  // Track how many times JSN has been played
  canBeCountered: boolean;
}

export interface PaymentActionRequest {
  actionId: string;
  type: 'payment';
  fromPlayerId: string;
  targetPlayerId: string;
  amount: number;
  rentColor?: PropertyColor;
}

export interface ResolvePaymentData {
  actionId: string;
  paymentCardIds: string[];
}

export interface PaymentResolvedData {
  debtorId: string;
  creditorId: string;
  paidAmount: number;
  actionId: string;
}

export interface SocketEvents {
  // Client to Server
  'create-room': (data: CreateRoomData) => void;
  'join-room': (data: JoinRoomData) => void;
  'start-game': () => void;
  'draw-cards': () => void;
  'play-card': (data: PlayCardData) => void;
  'end-turn': () => void;
  'discard-card': (data: { cardId: string }) => void;
  'rearrange-properties': (data: RearrangePropertiesData) => void;
  'just-say-no': (actionId: string) => void;
  'pay-request': (paymentCardIds: string[]) => void;
  'resolve-payment': (data: ResolvePaymentData) => void;
  'reconnect-player': (playerId: string, roomCode: string) => void;
  
  // Server to Client
  'room-created': (data: { roomCode: string; playerId: string }) => void;
  'player-joined': (player: Player) => void;
  'player-left': (playerId: string) => void;
  'player-reconnected': (playerId: string) => void;
  'game-started': () => void;
  'game-state-update': (state: PlayerGameView) => void;
  'cards-drawn': (cards: AnyCard[]) => void;
  'card-played': (data: { playerId: string; card: AnyCard }) => void;
  'turn-changed': (nextPlayerId: string) => void;
  'action-request': (data: { 
    actionId: string; 
    type: string; 
    fromPlayerId: string; 
    amount?: number; 
    card?: AnyCard;
  }) => void;
  'payment-resolved': (data: PaymentResolvedData) => void;
  'game-won': (winnerId: string) => void;
  'error': (message: string) => void;
}