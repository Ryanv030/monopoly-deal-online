import { useGameStore } from '../store/gameStore';
import { EDITIONS, EDITION_LABELS } from '../../../shared/edition';

export default function LobbyPage() {
  const { roomCode, gameState, playerId, startGame, chooseEdition } = useGameStore();

  const currentPlayer = gameState?.players.find(p => p.id === playerId);
  const isHost = currentPlayer?.isHost || false;
  const canStart = isHost && (gameState?.players.length || 0) >= 2;

  if (!gameState) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-retro-table retro-noise p-8">
        <div className="game-panel art-deco-corners max-w-2xl w-full text-center">
          <h1 className="font-display text-3xl font-bold text-retro-gold mb-4">
            Loading Game...
          </h1>
          <p className="text-retro-parchment/60 font-body">
            Connecting to room <span className="font-mono text-retro-gold">{roomCode}</span>...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-retro-table retro-noise p-8">
      <div className="game-panel art-deco-corners max-w-2xl w-full">
        <h1 className="font-display text-3xl font-bold text-center mb-6 text-retro-gold">
          Game Lobby
        </h1>

        {/* Room Code Display */}
        <div className="bg-retro-walnut/50 rounded-xl p-6 mb-6 border border-retro-gold-dark/30">
          <p className="text-center text-retro-parchment/80 mb-2 font-display uppercase tracking-wide text-sm">Room Code</p>
          <p className="text-center text-5xl font-mono font-bold text-retro-gold tracking-[0.3em]">
            {roomCode}
          </p>
          <div className="mt-4">
            <p className="text-sm text-retro-parchment/75 text-center mb-2 font-body">Share this link to invite players:</p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={`${window.location.origin}/game/${roomCode}`}
                readOnly
                className="flex-1 min-w-0 px-3 py-2 bg-retro-walnut/60 border border-retro-gold-dark/40 rounded-lg text-retro-parchment/90 text-sm font-mono"
                onClick={(e) => e.currentTarget.select()}
              />
              <button
                onClick={() => {
                  navigator.clipboard.writeText(`${window.location.origin}/game/${roomCode}`);
                }}
                className="btn-retro btn-retro-outline text-sm"
              >
                Copy
              </button>
            </div>
          </div>
        </div>

        {/* Players List */}
        <div className="mb-6">
          <h2 className="font-display text-xl font-semibold mb-4 text-retro-cream flex items-center gap-2">
            Players
            <span className="text-retro-parchment/75 text-sm font-normal">
              ({gameState?.players.length || 0}/5)
            </span>
          </h2>

          <div className="space-y-2">
            {gameState?.players.map((player) => (
              <div
                key={player.id}
                className={`flex items-center justify-between bg-retro-walnut/30 rounded-xl p-4 border ${
                  player.id === playerId
                    ? 'border-retro-gold-dark/50 bg-retro-gold/5'
                    : 'border-retro-gold-dark/20'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-3 h-3 rounded-full ${
                    player.connected ? 'bg-retro-money shadow-glow-green' : 'bg-retro-warm-gray'
                  }`} />
                  <span className="font-display font-medium text-retro-cream">
                    {player.name}
                  </span>
                  {player.id === playerId && (
                    <span className="text-sm text-retro-gold font-body">(You)</span>
                  )}
                </div>
                {player.isHost && (
                  <span className="bg-retro-gold/20 text-retro-gold px-3 py-1 rounded-full text-sm font-display font-medium">
                    Host
                  </span>
                )}
              </div>
            ))}

            {/* Empty slots */}
            {Array.from({ length: 5 - (gameState?.players.length || 0) }).map((_, i) => (
              <div
                key={`empty-${i}`}
                className="bg-retro-walnut/20 rounded-xl p-3 text-retro-parchment/55 text-center border-2 border-dashed border-retro-gold-dark/25 font-body"
              >
                Waiting for player...
              </div>
            ))}
          </div>
        </div>

        {/* Which country's cards: the host picks, everyone sees it */}
        <div className="mb-6">
          <h2 className="font-display text-xl font-semibold mb-3 text-retro-cream">Cards</h2>
          <div role="radiogroup" aria-label="Which country's cards" className="grid grid-cols-2 gap-2">
            {EDITIONS.map(edition => {
              const on = (gameState.edition ?? 'US') === edition;
              return (
                <button
                  key={edition}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={!isHost}
                  onClick={() => chooseEdition(edition)}
                  className={`rounded-xl p-3 border text-left font-body transition-colors ${
                    on
                      ? 'border-retro-gold bg-retro-gold/15 text-retro-cream'
                      : 'border-retro-gold-dark/25 bg-retro-walnut/30 text-retro-parchment/75'
                  } ${isHost ? 'hover:border-retro-gold/70 cursor-pointer' : 'cursor-default'}`}
                >
                  <span className="block font-display font-semibold">{EDITION_LABELS[edition]}</span>
                  <span className="block text-sm opacity-80">
                    {edition === 'UK' ? 'Old Kent Road to Mayfair, stations, 3M' : 'Mediterranean to Boardwalk, railroads, $3M'}
                  </span>
                </button>
              );
            })}
          </div>
          {!isHost && <p className="text-sm text-retro-parchment/60 mt-2 font-body">The host picks the cards.</p>}
        </div>

        {/* Start Game Button */}
        {isHost ? (
          <button
            onClick={startGame}
            disabled={!canStart}
            className="w-full btn-retro btn-retro-gold py-4 px-6 text-lg"
          >
            {canStart ? 'Start Game' : `Need ${2 - (gameState?.players.length || 0)} more player(s)`}
          </button>
        ) : (
          <div className="text-center text-retro-parchment/85 bg-retro-walnut/40 border border-retro-gold-dark/30 py-4 px-6 rounded-xl font-body">
            Waiting for host to start the game...
          </div>
        )}

        {/* Game Rules Hint */}
        <div className="mt-6 p-4 bg-retro-gold/5 rounded-xl border border-retro-gold-dark/20">
          <p className="text-sm text-retro-gold-text text-center font-body">
            First player to collect 3 complete property sets wins!
          </p>
        </div>
      </div>
    </div>
  );
}
