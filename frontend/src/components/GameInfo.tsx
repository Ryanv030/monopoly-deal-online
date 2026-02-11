import type { PlayerGameView } from '../../../shared/types';
import { trackRenderCount } from '../utils/perfLogger';

interface GameInfoProps {
  gameState: PlayerGameView;
}

export default function GameInfo({ gameState }: GameInfoProps) {
  trackRenderCount('GameInfo');
  const currentPlayer = gameState.players.find(p => p.id === gameState.currentPlayerId);

  return (
    <div className="game-panel mb-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2 text-retro-cream">
          <span className="font-display font-semibold">Room:</span>
          <span className="bg-retro-walnut/50 px-2 py-1 rounded font-mono text-retro-gold">{gameState.roomCode}</span>
        </div>

        <div className="flex items-center gap-2 text-retro-cream">
          <span className="font-display font-semibold">Turn {gameState.turnNumber}:</span>
          <span className="text-retro-gold font-medium">{currentPlayer?.name}</span>
        </div>

        <div className="flex items-center gap-2 text-retro-cream">
          <span className="font-display font-semibold">Actions:</span>
          <div className="flex gap-1">
            {[...Array(3)].map((_, i) => (
              <div
                key={i}
                className={`w-4 h-4 rounded-full ${
                  i < gameState.actionsLeft
                    ? 'bg-retro-forest shadow-glow-green'
                    : 'bg-retro-warm-gray'
                }`}
              />
            ))}
          </div>
        </div>

        {gameState.winnerId && (
          <div className="bg-gradient-to-r from-retro-gold-dark to-retro-gold-bright text-retro-warm-black px-4 py-2 rounded-lg font-display font-bold flex items-center gap-2 animate-pulse">
            Winner: {gameState.players.find(p => p.id === gameState.winnerId)?.name}!
          </div>
        )}
      </div>
    </div>
  );
}
