import type { PlayerGameView } from '../../../shared/types';
import { trackRenderCount } from '../utils/perfLogger';

interface GameInfoProps {
  gameState: PlayerGameView;
  myPlayerId?: string | null;
  /** The newest game log line, so what just happened is always in view. */
  lastEvent?: string;
}

/** Whose turn it is and how many plays are left, always in view. */
export default function GameInfo({ gameState, myPlayerId, lastEvent }: GameInfoProps) {
  trackRenderCount('GameInfo');
  const currentPlayer = gameState.players.find(p => p.id === gameState.currentPlayerId);
  const winner = gameState.players.find(p => p.id === gameState.winnerId);
  const isMyTurn = !!myPlayerId && gameState.currentPlayerId === myPlayerId;
  const drawn = gameState.cardsDrawnThisTurn;

  return (
    <div className={`game-panel !py-2.5 !px-4 ${isMyTurn && !winner ? 'turn-glow' : ''}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="flex items-center gap-2 text-retro-cream min-w-0">
          <span className="font-display text-xs uppercase tracking-wider text-retro-parchment/75">Room</span>
          <span className="bg-retro-walnut/60 px-2 py-0.5 rounded font-mono text-retro-gold-text tracking-wider">{gameState.roomCode}</span>
          <span className="text-retro-parchment/60 text-sm font-body ml-2 hidden sm:inline">Turn {gameState.turnNumber}</span>
        </div>

        {winner ? (
          <div className="bg-gradient-to-r from-retro-gold-dark to-retro-gold-bright text-retro-warm-black px-4 py-1.5 rounded-lg font-display font-bold">
            Winner: {winner.name}!
          </div>
        ) : isMyTurn ? (
          <div className="flex items-center gap-3">
            <span className="bg-retro-gold-bright text-retro-warm-black font-display font-bold text-lg px-4 py-1 rounded-full shadow-glow-gold">
              Your turn
            </span>
            <span className="text-retro-cream font-body text-base">
              {!drawn
                ? 'Start by drawing your cards'
                : gameState.actionsLeft > 0
                  ? `Play up to ${gameState.actionsLeft} more card${gameState.actionsLeft > 1 ? 's' : ''}, or end your turn`
                  : 'No plays left. End your turn.'}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2 font-display text-lg">
            <span className="text-retro-gold-text font-bold">{currentPlayer?.name}</span>
            <span className="text-retro-cream">is playing</span>
          </div>
        )}

        <div className="flex items-center gap-2.5 text-retro-cream" aria-label={`${gameState.actionsLeft} of 3 plays left`}>
          <span className="font-display text-xs uppercase tracking-wider text-retro-parchment/75">Plays left</span>
          <div className="flex gap-1.5">
            {[...Array(3)].map((_, i) => (
              <div
                key={i}
                className={`w-4 h-4 rounded-full border-2 ${
                  i < gameState.actionsLeft
                    ? 'bg-retro-gold-bright border-retro-gold-bright shadow-glow-gold'
                    : 'border-retro-parchment/40 bg-transparent'
                }`}
              />
            ))}
          </div>
          <span className="font-display font-bold tabular-nums w-4 text-center">{gameState.actionsLeft}</span>
        </div>
      </div>
      {lastEvent && !winner && (
        <p className="mt-1 text-center text-sm font-body text-retro-parchment/80 truncate" aria-live="polite">
          <span className="font-display text-[11px] uppercase tracking-wider text-retro-parchment/60 mr-2">Last</span>
          {lastEvent}
        </p>
      )}
    </div>
  );
}
