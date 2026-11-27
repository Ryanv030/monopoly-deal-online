import { create } from 'zustand';
import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import type {
  PlayerGameView,
  Player,
  AnyCard,
  PropertySet,
  CreateRoomData,
  JoinRoomData,
  PlayCardData,
  RearrangePropertiesData,
  ActionResponse,
  PropertyColor,
} from '../../../shared/types';

const MAX_LOG_LINES = 30;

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

  // Actions
  connect: () => void;
  disconnect: () => void;
  createRoom: (playerName: string) => Promise<void>;
  joinRoom: (roomCode: string, playerName: string) => Promise<void>;
  attemptReconnect: (roomCode: string, playerId: string, playerName: string) => Promise<void>;
  startGame: () => void;
  drawCards: () => void;
  playCard: (data: PlayCardData) => void;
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

  connect: () => {
    const socket = io(BACKEND_URL, {
      transports: ['websocket', 'polling'],
      withCredentials: true,
    });
    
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

      const { selectedCard, discarding } = get();
      const stillInHand = selectedCard && state.myHand.some(c => c.id === selectedCard.id);

      set({
        gameState: state,
        isMyTurn,
        canDrawCards,
        isDrawing: false,
        selectedCard: stillInHand ? selectedCard : null,
        discarding: discarding && isMyTurn && state.myHand.length > 7,
      });

      // The player asked to end their turn and has now discarded down to 7
      if (discarding && isMyTurn && state.myHand.length <= 7 && !state.winnerId) {
        socket.emit('end-turn');
      }
    });

    socket.on('cards-drawn', (cards: AnyCard[]) => {
      console.log('Drew cards:', cards);
      set({ canDrawCards: false, isDrawing: false });
    });
    
    socket.on('card-played', ({ playerId, card }) => {
      console.log('Card played by', playerId, card);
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
    socket.emit('create-room', { playerName } as CreateRoomData);
  },
  
  joinRoom: async (roomCode: string, playerName: string) => {
    const { socket } = get();
    if (!socket) return;
    
    set({ playerName, roomCode });
    
    // Wait for the room-joined response to get playerId
    socket.once('room-joined', ({ playerId }) => {
      set({ playerId });
      
      // Store session for reconnection
      localStorage.setItem('monopoly-deal-session', JSON.stringify({
        roomCode,
        playerId,
        playerName,
        timestamp: Date.now()
      }));
    });
    
    socket.emit('join-room', { roomCode, playerName } as JoinRoomData);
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
      set({ playerId: null, roomCode: null });
    });
    
    // Try to reconnect with existing player ID
    socket.emit('reconnect-player', playerId, roomCode);
  },
  
  startGame: () => {
    const { socket } = get();
    if (!socket) return;
    
    socket.emit('start-game');
  },
  
  drawCards: () => {
    const { socket, isDrawing } = get();
    if (!socket || isDrawing) return;

    set({ isDrawing: true, canDrawCards: false, lastError: null });
    socket.emit('draw-cards');
  },
  
  playCard: (data: PlayCardData) => {
    const { socket } = get();
    if (!socket) return;
    
    socket.emit('play-card', data);
    set({ selectedCard: null });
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