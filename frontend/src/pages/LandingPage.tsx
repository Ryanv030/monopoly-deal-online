import { useState, useEffect } from 'react';
import { useGameStore } from '../store/gameStore';

interface LandingPageProps {
  prefilledRoomCode?: string;
}

export default function LandingPage({ prefilledRoomCode }: LandingPageProps) {
  const [playerName, setPlayerName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [mode, setMode] = useState<'create' | 'join' | null>(null);

  const { createRoom, joinRoom } = useGameStore();

  useEffect(() => {
    if (prefilledRoomCode) {
      const storedSession = localStorage.getItem('monopoly-deal-session');
      if (storedSession) {
        try {
          const session = JSON.parse(storedSession);
          if (session.roomCode === prefilledRoomCode.toUpperCase()) {
            console.log('Found matching session for this room, should be reconnecting...');
            return;
          }
          if (session.playerName) {
            setPlayerName(session.playerName);
          }
        } catch (e) {
          console.error('Error parsing stored session:', e);
        }
      }

      setMode('join');
      setRoomCode(prefilledRoomCode.toUpperCase());
    }
  }, [prefilledRoomCode]);

  const handleCreateRoom = () => {
    if (playerName.trim()) {
      createRoom(playerName.trim());
    }
  };

  const handleJoinRoom = () => {
    if (playerName.trim() && roomCode.trim()) {
      joinRoom(roomCode.trim().toUpperCase(), playerName.trim());
    }
  };

  if (mode === null) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-retro-table retro-noise p-8">
        <div className="game-panel art-deco-corners max-w-md w-full">
          {/* Logo/Title */}
          <div className="text-center mb-8">
            <div className="w-20 h-20 mx-auto mb-4 rounded-full bg-gradient-to-br from-retro-gold-bright to-retro-gold-dark flex items-center justify-center shadow-embossed border-2 border-retro-gold/50">
              <span className="font-display text-4xl font-black text-retro-warm-black">M</span>
            </div>
            <h1 className="font-display text-4xl font-bold text-retro-gold mb-2">
              Monopoly Deal
            </h1>
            <p className="text-retro-parchment/60 font-body">Online Multiplayer Card Game</p>
          </div>

          <div className="space-y-4">
            <button
              onClick={() => setMode('create')}
              className="w-full btn-retro btn-retro-primary py-4 px-6"
            >
              Create New Room
            </button>

            <button
              onClick={() => setMode('join')}
              className="w-full btn-retro btn-retro-secondary py-4 px-6"
            >
              Join Existing Room
            </button>
          </div>

          <div className="mt-8 text-center">
            <p className="text-retro-parchment/40 text-sm font-body">
              Collect 3 complete property sets to win!
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-retro-table retro-noise p-8">
      <div className="game-panel art-deco-corners max-w-md w-full">
        <button
          onClick={() => setMode(null)}
          className="mb-6 text-retro-gold/60 hover:text-retro-gold transition-colors flex items-center gap-2 font-display"
        >
          <span>←</span> Back
        </button>

        <h2 className="font-display text-2xl font-bold text-center mb-6 text-retro-gold">
          {mode === 'create' ? 'Create New Room' : 'Join Room'}
        </h2>

        <div className="space-y-4">
          <div>
            <label className="block text-retro-gold/80 font-display uppercase tracking-wide text-sm mb-2">Your Name</label>
            <input
              type="text"
              placeholder="Enter your name..."
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              className="input-retro"
              maxLength={20}
            />
          </div>

          {mode === 'join' && (
            <div>
              <label className="block text-retro-gold/80 font-display uppercase tracking-wide text-sm mb-2">Room Code</label>
              <input
                type="text"
                placeholder="Enter room code..."
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                className="input-retro input-retro-mono"
                maxLength={6}
              />
            </div>
          )}

          <button
            onClick={mode === 'create' ? handleCreateRoom : handleJoinRoom}
            disabled={!playerName.trim() || (mode === 'join' && !roomCode.trim())}
            className="w-full btn-retro btn-retro-primary py-4 px-6 mt-6"
          >
            {mode === 'create' ? 'Create Room' : 'Join Room'}
          </button>
        </div>
      </div>
    </div>
  );
}
