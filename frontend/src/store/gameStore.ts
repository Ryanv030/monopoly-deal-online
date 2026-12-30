import { create } from 'zustand';
import { recentEntry } from '../utils/entry';
import { setSoundReporter } from '../utils/sound';
import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import type {
  PlayerGameView,
  Player,
  AnyCard,
  PropertySet,
  PlayCardData,
  RearrangePropertiesData,
  ActionResponse,
  PropertyColor,
} from '../../../shared/types';
import type { Edition } from '../../../shared/edition';
import { setEdition } from '../utils/edition';
import { useAuthStore } from './authStore';

const MAX_LOG_LINES = 30;

/** One card I played this turn, with the words the This turn panel shows for it. */
export interface TurnPlay {
  cardId: string;
  card: AnyCard;
  title: string;
  sub: string;
}

interface TurnPlays {
  turn: number;
  plays: TurnPlay[];
}

const playsKey = (roomCode: string) => `monopoly-deal-plays-${roomCode}`;

function loadTurnPlays(roomCode: string | null): TurnPlays {
  if (!roomCode) return { turn: -1, plays: [] };
  try {
    const raw = sessionStorage.getItem(playsKey(roomCode));
    if (raw) return JSON.parse(raw) as TurnPlays;
  } catch {
    // Storage can be blocked; the panel just starts empty
  }
  return { turn: -1, plays: [] };
}

function saveTurnPlays(roomCode: string | null, value: TurnPlays) {
  if (!roomCode) return;
  try {
    sessionStorage.setItem(playsKey(roomCode), JSON.stringify(value));
  } catch {
    // Not worth failing a play over
  }
}

interface GameStore {
  // Connection
  socket: Socket | null;
  connected: boolean;

  // Player info
  playerId: string | null;
  playerName: string | null;

  // Game state
  roomCode: string | null;
  gameState: PlayerGameView | null;

  // UI state
  selectedCard: AnyCard | null;
  selectedPropertySet: PropertySet | null;
  isMyTurn: boolean;
  canDrawCards: boolean;
  isDrawing: boolean;
  lastError: string | null;
  // True once the player has asked to end their turn with more than 7 cards
  discarding: boolean;
  // Most recent game events, oldest first
  log: string[];
  // The cards I played on my current turn, for the This turn panel
  turnPlays: TurnPlays;
  // Words for the play I just sent, waiting for the server to confirm it.
  // A Double The Rent sent with a rent card is its own row in This turn.
  sentPlayLabel: { cardId: string; title: string; sub: string; extra?: TurnPlay } | null;

  // Actions
  connect: () => void;
  disconnect: () => void;
  createRoom: (playerName: string) => Promise<void>;
  joinRoom: (roomCode: string, playerName: string) => Promise<void>;
  attemptReconnect: (roomCode: string, playerId: string, playerName: string) => Promise<void>;
  startGame: () => void;
  /** Host only, in the lobby: play with US or UK cards. */
  chooseEdition: (edition: Edition) => void;
  drawCards: () => void;
  playCard: (data: PlayCardData, label?: { title: string; sub: string; extra?: TurnPlay }) => void;
  /** After a game ends: deal a new one in the same room, with the same players. */
  playAgain: () => void;
  endTurn: () => void;
  discardCard: (cardId: string) => void;
  rearrangeProperties: (data: RearrangePropertiesData) => void;
  selectCard: (card: AnyCard | null) => void;
  selectPropertySet: (set: PropertySet | null) => void;
  resolvePayment: (actionId: string, paymentCardIds: string[]) => void;
  respondToAction: (actionId: string, response: ActionResponse) => void;
  flipWildcard: (cardId: string, color: PropertyColor) => void;
  skipPlayer: (playerId: string) => void;
  setDiscarding: (discarding: boolean) => void;
  leaveGame: () => void;
  clearError: () => void;
}

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001';

export const useGameStore = create<GameStore>((set, get) => ({
  // Initial state
  socket: null,
  connected: false,
  playerId: null,
  playerName: null,
  roomCode: null,
  gameState: null,
  selectedCard: null,
  selectedPropertySet: null,
  isMyTurn: false,
  canDrawCards: false,
  isDrawing: false,
  lastError: null,
  discarding: false,
  log: [],
  turnPlays: { turn: -1, plays: [] },
  sentPlayLabel: null,

  connect: () => {
    const socket = io(BACKEND_URL, {
      transports: ['websocket', 'polling'],
      withCredentials: true,
      auth: cb => cb({ token: useAuthStore.getState().token }),
    });
    
    // Temporary: each sound's outcome goes to the server's logs, to find why
    // sounds go missing while the tab is in the background
    setSoundReporter(r => socket.emit('sound-report', r));

    socket.on('connect', () => {
      set({ connected: true });
      console.log('Connected to server');

      // After a dropped connection the socket comes back with a new id, so the
      // server has to be told again which player this is.
      const { roomCode, playerId } = get();
      if (roomCode && playerId) {
        socket.emit('reconnect-player', playerId, roomCode);
      }
    });
    
    socket.on('disconnect', () => {
      set({ connected: false });
      console.log('Disconnected from server');
    });
    
    socket.on('room-created', ({ roomCode, playerId }) => {
      set({ roomCode, playerId });
      console.log('Room created:', roomCode, 'Player ID:', playerId);
      
      // Store session for reconnection
      const playerName = get().playerName;
      localStorage.setItem('monopoly-deal-session', JSON.stringify({
        roomCode,
        playerId,
        playerName,
        timestamp: Date.now()
      }));
    });
    
    socket.on('player-joined', (player: Player) => {
      console.log('Player joined:', player.name);
      // Update game state will handle the new player
    });
    
    socket.on('player-left', (playerId: string) => {
      console.log('Player left:', playerId);
    });
    
    socket.on('game-started', () => {
      console.log('Game started!');
      // A new game in the same room starts its turns from the beginning again
      const { roomCode } = get();
      try {
        if (roomCode) sessionStorage.removeItem(playsKey(roomCode));
      } catch {
        // Nothing saved, then
      }
      set({ turnPlays: { turn: 0, plays: [] }, sentPlayLabel: null, discarding: false, selectedCard: null, log: [] });
    });
    
    socket.on('game-state-update', (state: PlayerGameView) => {
      const { playerId } = get();
      const isMyTurn = state.currentPlayerId === playerId;
      // Can draw cards only if it's my turn and I haven't drawn yet
      const canDrawCards = isMyTurn && !state.cardsDrawnThisTurn;

      console.log('Game state update received:', {
        myPlayerId: playerId,
        currentPlayerId: state.currentPlayerId,
        isMyTurn,
        cardsDrawnThisTurn: state.cardsDrawnThisTurn,
        canDrawCards,
        turnNumber: state.turnNumber,
        actionsLeft: state.actionsLeft,
      });

      const { selectedCard, discarding, gameState } = get();
      const sameTurn = isMyTurn && !state.winnerId && gameState?.turnNumber === state.turnNumber;
      const selection = sameTurn && selectedCard ? state.myHand.find(c => c.id === selectedCard.id) : null;

      set({
        gameState: state,
        isMyTurn,
        canDrawCards,
        isDrawing: false,
        selectedCard: selection ?? null,
        discarding: discarding && sameTurn && state.myHand.length > 7,
        // After a refresh, pick up the plays saved for this turn
        turnPlays: get().turnPlays.turn === -1 ? loadTurnPlays(get().roomCode) : get().turnPlays,
      });

      // The player asked to end their turn and has now discarded down to 7
      if (discarding && sameTurn && state.myHand.length <= 7) {
        socket.emit('end-turn');
      }
    });

    socket.on('cards-drawn', (cards: AnyCard[]) => {
      console.log('Drew cards:', cards);
      set({ canDrawCards: false, isDrawing: false });
    });
    
    socket.on('card-played', ({ playerId, card }: { playerId: string; card: AnyCard }) => {
      const { playerId: me, gameState, roomCode, sentPlayLabel } = get();
      if (playerId !== me || !gameState) return;
      const turn = gameState.turnNumber;
      const current = get().turnPlays.turn === turn ? get().turnPlays : loadTurnPlays(roomCode);
      const plays = current.turn === turn ? current.plays : [];
      if (plays.some(p => p.cardId === card.id)) return;
      const label = sentPlayLabel?.cardId === card.id ? sentPlayLabel : { title: 'A card', sub: '', extra: undefined };
      const extra = label.extra && !plays.some(p => p.cardId === label.extra!.cardId) ? [label.extra] : [];
      const next = { turn, plays: [...plays, ...extra, { cardId: card.id, card, title: label.title, sub: label.sub }] };
      saveTurnPlays(roomCode, next);
      set({ turnPlays: next, sentPlayLabel: null });
    });
    
    socket.on('turn-changed', (nextPlayerId: string) => {
      const { playerId } = get();
      console.log('Turn changed to:', nextPlayerId, 'My ID:', playerId);
      // If it's now my turn, I should be able to draw cards
      if (nextPlayerId === playerId) {
        console.log('It is now my turn!');
      }
    });
    
    // Payments, steals and Just Say No prompts all come from
    // gameState.pendingActions, so they survive a page refresh.
    socket.on('payment-resolved', (data) => {
      console.log('Payment resolved:', data);
    });

    socket.on('game-log', (message: string) => {
      set({ log: [...get().log, message].slice(-MAX_LOG_LINES) });
    });

    socket.on('game-won', (winnerId: string) => {
      console.log('Game won by:', winnerId);
      void useAuthStore.getState().refreshUser();
    });
    
    socket.on('error', (message: string) => {
      console.error('Server error:', message);
      set({ isDrawing: false, lastError: message });
      // Auto-clear error after 4 seconds
      setTimeout(() => {
        if (get().lastError === message) {
          set({ lastError: null });
        }
      }, 4000);
    });
    
    set({ socket });
  },
  
  disconnect: () => {
    const { socket } = get();
    if (socket) {
      socket.disconnect();
      set({ socket: null, connected: false });
    }
  },
  
  createRoom: async (playerName: string) => {
    const { socket } = get();
    if (!socket) return;
    
    set({ playerName });
    socket.emit('create-room', { playerName, token: useAuthStore.getState().token });
  },
  
  joinRoom: async (roomCode: string, playerName: string) => {
    const { socket } = get();
    if (!socket) return;
    
    set({ playerName, lastError: null });

    // Only take the room once the server lets us in, so a wrong code leaves
    // the player on the landing page with the server's reason instead of a
    // lobby that never loads.
    const onError = () => socket.off('room-joined', onJoined);
    const onJoined = ({ playerId }: { playerId: string }) => {
      socket.off('error', onError);
      set({ playerId, roomCode });

      // Store session for reconnection
      localStorage.setItem('monopoly-deal-session', JSON.stringify({
        roomCode,
        playerId,
        playerName,
        timestamp: Date.now()
      }));
    };
    socket.once('room-joined', onJoined);
    socket.once('error', onError);

    socket.emit('join-room', { roomCode, playerName, token: useAuthStore.getState().token });
  },
  
  attemptReconnect: async (roomCode: string, playerId: string, playerName: string) => {
    const { socket } = get();
    if (!socket) return;
    
    console.log('Attempting to reconnect:', { roomCode, playerId, playerName });
    
    // DON'T set roomCode yet - wait for success
    // Only set playerName as it doesn't affect connection state
    set({ playerName });
    
    // Set up timeout for reconnection attempt
    const timeoutId = setTimeout(() => {
      console.log('Reconnection timed out');
      socket.off('reconnect-success');
      socket.off('reconnect-failed');
      
      // Clear stored session and reset state
      localStorage.removeItem('monopoly-deal-session');
      set({ playerId: null, roomCode: null });
    }, 5000); // 5 second timeout
    
    // Listen for reconnection success
    socket.once('reconnect-success', () => {
      clearTimeout(timeoutId);
      console.log('Successfully reconnected to game');
      // NOW set the roomCode and playerId since reconnection succeeded
      set({ roomCode, playerId });
    });
    
    // Listen for reconnection failure (e.g., game not found, player not in game)
    socket.once('reconnect-failed', (reason: string) => {
      clearTimeout(timeoutId);
      console.log('Reconnection failed:', reason);
      
      // Clear stored session if reconnection fails
      localStorage.removeItem('monopoly-deal-session');
      set({ playerId: null, roomCode: null, lastError: reason });
    });
    
    // Try to reconnect with existing player ID
    socket.emit('reconnect-player', playerId, roomCode);
  },
  
  startGame: () => {
    const { socket } = get();
    if (!socket) return;
    
    socket.emit('start-game', recentEntry());
  },

  chooseEdition: (edition: Edition) => {
    get().socket?.emit('set-edition', edition);
  },
  
  drawCards: () => {
    const { socket, isDrawing } = get();
    if (!socket || isDrawing) return;

    set({ isDrawing: true, canDrawCards: false, lastError: null });
    socket.emit('draw-cards');
  },
  
  playCard: (data: PlayCardData, label) => {
    const { socket, roomCode, turnPlays } = get();
    if (!socket) return;

    socket.emit('play-card', data);
    set({
      selectedCard: null,
      sentPlayLabel: label ? { cardId: data.cardId, ...label } : null,
      // Pick up plays saved before a refresh
      turnPlays: turnPlays.turn === -1 ? loadTurnPlays(roomCode) : turnPlays,
    });
  },
  
  playAgain: () => {
    const { socket } = get();
    if (!socket) return;
    socket.emit('play-again');
  },

  endTurn: () => {
    const { socket } = get();
    if (!socket) return;
    
    socket.emit('end-turn');
  },
  
  discardCard: (cardId: string) => {
    const { socket } = get();
    if (!socket) return;

    socket.emit('discard-card', { cardId });
  },

  rearrangeProperties: (data: RearrangePropertiesData) => {
    const { socket } = get();
    if (!socket) return;

    socket.emit('rearrange-properties', data);
  },
  
  selectCard: (card: AnyCard | null) => {
    set({ selectedCard: card });
  },
  
  selectPropertySet: (propertySet: PropertySet | null) => {
    set({ selectedPropertySet: propertySet });
  },

  resolvePayment: (actionId: string, paymentCardIds: string[]) => {
    const { socket } = get();
    if (!socket) return;

    socket.emit('resolve-payment', { actionId, paymentCardIds });
  },

  respondToAction: (actionId: string, response: ActionResponse) => {
    const { socket } = get();
    if (!socket) return;

    socket.emit('respond-action', { actionId, response });
  },

  flipWildcard: (cardId: string, color: PropertyColor) => {
    const { socket } = get();
    if (!socket) return;

    socket.emit('flip-wildcard', { cardId, color });
  },

  skipPlayer: (playerId: string) => {
    const { socket } = get();
    if (!socket) return;

    socket.emit('skip-player', { playerId });
  },

  setDiscarding: (discarding: boolean) => {
    set({ discarding, selectedCard: null });
  },

  leaveGame: () => {
    const { socket } = get();
    localStorage.removeItem('monopoly-deal-session');
    set({
      roomCode: null,
      playerId: null,
      gameState: null,
      selectedCard: null,
      selectedPropertySet: null,
      isMyTurn: false,
      canDrawCards: false,
      discarding: false,
      log: [],
      lastError: null,
      turnPlays: { turn: -1, plays: [] },
      sentPlayLabel: null,
    });

    // A fresh connection, so the server stops sending this game's updates
    if (socket) {
      socket.disconnect();
      socket.connect();
    }
  },

  clearError: () => {
    set({ lastError: null });
  },
}));

// Card names arrive already in the edition; money and the railroad set's name
// are drawn from it, so it is kept up to date before anything renders.
useGameStore.subscribe(state => setEdition(state.gameState?.edition ?? 'US'));

// Keep the live socket's user identity in sync when signing in or out.
useAuthStore.subscribe((state, prev) => {
  if (state.token === prev.token) return;
  const socket = useGameStore.getState().socket;
  if (socket?.connected) {
    socket.emit('authenticate', { token: state.token });
  }
});
