import { lazy, Suspense, useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import SiteHeader from './components/SiteHeader';
import {
  Routes,
  Route,
  Navigate,
  useNavigate,
  useParams,
} from 'react-router-dom';
import { useGameStore } from './store/gameStore';
import { useAuthStore } from './store/authStore';
import LandingPage from './pages/LandingPage';
import { TwoPlayerGuide, JustSayNoGuide, RentGuide } from './pages/QuickGuides';
import LobbyPage from './pages/LobbyPage';
import CardGalleryPage from './pages/CardGalleryPage';
import HowToPlayPage from './pages/HowToPlayPage';
import ShareImagePage from './pages/ShareImagePage';

const GamePage = lazy(() => import('./pages/GamePage'));

/** A waiting screen in the site's style, while the game connects. */
function StatusScreen({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="lp">
      <SiteHeader />
      <main className="lb-main">
        <div className="ui-pane lb-pane" role="status">
          <h1>{title}</h1>
          {children && <p className="lb-sub">{children}</p>}
        </div>
      </main>
    </div>
  );
}

// This component handles the game route with room code parameter
function GameContainer() {
  const { roomCode: urlRoomCode } = useParams<{ roomCode: string }>();
  const reconnectAttempted = useRef(false);
  const {
    gameState,
    roomCode: storeRoomCode,
    playerId,
    playerName,
    connected,
    attemptReconnect,
  } = useGameStore();

  // Handle reconnection once connected
  useEffect(() => {
    console.log('GameContainer - Reconnection check:', {
      connected,
      reconnectAttempted: reconnectAttempted.current,
      urlRoomCode,
      storeRoomCode,
      playerId,
    });

    if (!connected) {
      console.log('Not connected yet, skipping reconnection');
      return;
    }

    if (reconnectAttempted.current) {
      console.log('Reconnection already attempted');
      return;
    }

    // Check for stored session
    const storedSession = localStorage.getItem('monopoly-deal-session');
    if (storedSession) {
      try {
        const session = JSON.parse(storedSession);
        console.log('Found stored session:', session);

        // If we're already connected to this room, don't reconnect
        if (
          storeRoomCode === session.roomCode &&
          playerId === session.playerId
        ) {
          console.log('Already connected to this room');
          return;
        }

        // If URL matches stored session, attempt reconnection ONCE
        if (
          urlRoomCode &&
          session.roomCode === urlRoomCode &&
          session.playerId
        ) {
          console.log(
            'URL matches session, attempting to reconnect to room:',
            urlRoomCode,
          );
          reconnectAttempted.current = true;
          attemptReconnect(
            session.roomCode,
            session.playerId,
            session.playerName,
          );
        } else {
          console.log('URL does not match session or missing data:', {
            urlRoomCode,
            sessionRoomCode: session.roomCode,
            sessionPlayerId: session.playerId,
            match: session.roomCode === urlRoomCode,
          });
        }
      } catch (e) {
        console.error('Error parsing stored session:', e);
        localStorage.removeItem('monopoly-deal-session');
      }
    } else {
      console.log('No stored session found');
    }
  }, [connected, urlRoomCode, storeRoomCode, playerId, attemptReconnect]);

  // Store session data when we have it
  useEffect(() => {
    if (storeRoomCode && playerId && playerName) {
      const session = {
        roomCode: storeRoomCode,
        playerId: playerId,
        playerName: playerName,
        timestamp: Date.now(),
      };
      console.log('Storing session:', session);
      localStorage.setItem('monopoly-deal-session', JSON.stringify(session));
    }
  }, [storeRoomCode, playerId, playerName]);

  // Render game UI

  // While connecting or attempting reconnection, show loading
  if (!connected) {
    return (
      <StatusScreen title="Connecting…" />
    );
  }

  // Check if we're attempting reconnection (have stored session but not connected to room yet)
  const storedSession = localStorage.getItem('monopoly-deal-session');
  if (storedSession && !storeRoomCode) {
    try {
      const session = JSON.parse(storedSession);
      if (session.roomCode === urlRoomCode) {
        // Still attempting reconnection, show loading
        return (
          <StatusScreen title="Reconnecting to your game…">
            You’re <strong>{session.playerName}</strong> in room <strong className="lp-code">{session.roomCode}</strong>.
            If this takes too long, the game may have ended.
          </StatusScreen>
        );
      }
    } catch (e) {
      console.error('Error parsing session in GameContainer:', e);
    }
  }

  // If we don't have a room connection yet, show landing page with room code pre-filled
  if (!storeRoomCode || storeRoomCode !== urlRoomCode) {
    return <LandingPage prefilledRoomCode={urlRoomCode} />;
  }

  // Show lobby or game based on status
  // A finished game stays on the table so everyone can see who won
  if (gameState?.status === 'IN_PROGRESS' || gameState?.status === 'COMPLETED') {
    return (
      <Suspense fallback={<StatusScreen title="Loading table…" />}>
        <GamePage />
      </Suspense>
    );
  } else {
    return <LobbyPage />;
  }
}

// Landing page wrapper that handles navigation after room creation/join
function LandingPageWrapper() {
  const navigate = useNavigate();
  const { roomCode } = useGameStore();

  useEffect(() => {
    // Navigate to game page when room is created or joined
    if (roomCode) {
      navigate(`/game/${roomCode}`);
    }
  }, [roomCode, navigate]);

  return <LandingPage />;
}

// Main router component
function AppRouter() {
  const { connect, disconnect } = useGameStore();
  const initAuth = useAuthStore(s => s.init);

  // Load saved Google login session and connect socket on mount
  useEffect(() => {
    void initAuth();
    connect();
    return () => {
      disconnect();
    };
  }, [initAuth, connect, disconnect]);

  return (
    <Routes>
      <Route path="/" element={<LandingPageWrapper />} />
      <Route path="/how-to-play" element={<HowToPlayPage />} />
      <Route path="/two-player" element={<TwoPlayerGuide />} />
      <Route path="/just-say-no" element={<JustSayNoGuide />} />
      <Route path="/rent-calculator" element={<RentGuide />} />
      <Route path="/game/:roomCode" element={<GameContainer />} />
      {import.meta.env.DEV && <Route path="/dev/cards" element={<CardGalleryPage />} />}
      {import.meta.env.DEV && <Route path="/dev/share-image" element={<ShareImagePage />} />}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

function App() {
  return (
    <div className="min-h-screen bg-retro-table retro-noise">
      <AppRouter />
    </div>
  );
}

export default App;
