import type { TauntId } from './taunts';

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
  // The actual House and Hotel cards sitting on the set, so they can be paid
  // with. Sets saved before these existed only have the two flags above.
  houseCard?: ActionCard;
  hotelCard?: ActionCard;
  isComplete: boolean;
  maxSize: number;
  rentValue: number;
}

export interface AuthUser {
  id: string;
  displayName: string;
  email: string;
  avatarUrl: string | null;
  gamesPlayed: number;
  gamesWon: number;
}

export interface Player {
  id: string;
  userId?: string;
  name: string;
  avatarUrl?: string;
  gamesWon?: number;
  gamesPlayed?: number;
  socketId?: string;
  position: number;
  isHost: boolean;
  isCurrentPlayer: boolean;
  handCount: number;
  bankValue: number;
  bankCards: AnyCard[];      // A bank is face up on the table, so everyone can see it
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
  // Actions that are waiting on a player (payments, steals, Just Say No stand-offs)
  pendingActions: PendingAction[];
  // True after Double The Rent is played and before the rent card it applies to
  doubleRentActive: boolean;
  // The game so far in plain words, oldest first. "— Name's turn —" lines start each turn.
  log: string[];
  // The most recent actions to end, newest last
  finishedActions: FinishedAction[];
  // Which country's cards the game uses. The host picks it in the lobby.
  edition: 'US' | 'UK';
  // Games each player has won against this same group of players, by player
  // id. The group follows accounts across rooms and uses names for guests.
  // Missing in the lobby or when guest identities are ambiguous.
  wins?: Record<string, number>;
  // After a game ends: the players who have asked to play again. A new game
  // starts once every player at the table has.
  playAgainReady?: string[];
}

export interface PlayerGameView extends GameState {
  myHand: AnyCard[];
  myBank: AnyCard[];
  myProperties: PropertySet[];
}

// Socket event types
export interface CreateRoomData {
  token?: string | null;
  playerName: string;
}

export interface JoinRoomData extends CreateRoomData {
  roomCode: string;
}

export interface PlayCardData {
  cardId: string;
  targetPlayerId?: string;
  targetCardId?: string;
  propertySetId?: string;
  paymentCardIds?: string[];
  rentColor?: PropertyColor;  // For rent cards: which color to charge rent for
  playAsMoney?: boolean;      // For action cards: bank as money instead of playing
  myCardId?: string;          // For Force Deal: the property you give up
  propertyColor?: PropertyColor; // For property wildcards: which color to play it as
  doubleRentCardId?: string;  // For rent cards: a Double The Rent played with it (uses a second play)
}

export interface RearrangePropertiesData {
  fromSetId: string;
  toSetId: string;
  cardId: string;
}

export type PendingActionType = 'payment' | 'sly-deal' | 'force-deal' | 'deal-breaker';

export type ActionResponse = 'accept' | 'just-say-no';

// An action played against a player that has not finished resolving yet.
export interface PendingAction {
  actionId: string;
  type: PendingActionType;
  cardName: string;          // What was played, e.g. "Rent" or "Sly Deal"
  fromPlayerId: string;      // The player who played the action
  targetPlayerId: string;    // The player it was played against
  awaitingPlayerId: string;  // The player who has to respond right now
  justSayNoCount: number;    // How many Just Say No cards have been played on it
  amount?: number;           // For payments
  rentColor?: PropertyColor;
  targetCardId?: string;     // Sly Deal / Force Deal: the card being taken
  myCardId?: string;         // Force Deal: the card given in return
  setId?: string;            // Deal Breaker: the set being taken
  detail?: string;           // Plain-words description of what is at stake
  cardId?: string;           // The card that started it
}

/** How an action ended, so the player who started it can be shown the result. */
export interface FinishedAction {
  actionId: string;
  cardId?: string;
  fromPlayerId: string;
  targetPlayerId: string;
  outcome: 'done' | 'blocked';
  type?: PendingActionType;
  /** A steal or swap that went through: the cards that changed hands */
  moved?: MovedCards;
}

/** A card as it sat on the table, with the colour a wildcard was used as. */
export interface MovedCard {
  card: AnyCard;
  activeColor?: PropertyColor;
}

export interface MovedCards {
  /** From the target to the player who played the card */
  taken: MovedCard[];
  /** Forced Deal: from the player who played it to the target */
  given?: MovedCard;
  /** Deal Breaker: the colour of the set taken */
  setColor?: PropertyColor;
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
  'send-taunt': (id: TauntId) => void;
  'create-room': (data: CreateRoomData) => void;
  'join-room': (data: JoinRoomData) => void;
  'start-game': (entry?: string) => void;
  'play-again': () => void;
  'draw-cards': () => void;
  'play-card': (data: PlayCardData) => void;
  'end-turn': () => void;
  'discard-card': (data: { cardId: string }) => void;
  'rearrange-properties': (data: RearrangePropertiesData) => void;
  'just-say-no': (actionId: string) => void;
  'pay-request': (paymentCardIds: string[]) => void;
  'resolve-payment': (data: ResolvePaymentData) => void;
  'respond-action': (data: { actionId: string; response: ActionResponse }) => void;
  'flip-wildcard': (data: { cardId: string; color: PropertyColor }) => void;
  'skip-player': (data: { playerId: string }) => void;
  'reconnect-player': (playerId: string, roomCode: string) => void;
  
  // Server to Client
  'taunt': (data: { playerId: string; id: TauntId }) => void;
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
  'game-log': (message: string) => void;
  'error': (message: string) => void;
}