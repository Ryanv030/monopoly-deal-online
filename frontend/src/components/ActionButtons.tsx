import { useGameStore } from '../store/gameStore';
import { CardType } from '../../../shared/types';

export default function ActionButtons() {
  const {
    isMyTurn,
    canDrawCards,
    isDrawing,
    lastError,
    gameState,
    selectedCard,
    drawCards,
    playCard,
    endTurn
  } = useGameStore();

  const hasDrawnCards = gameState?.cardsDrawnThisTurn || false;
  const canPlayCards = isMyTurn && hasDrawnCards && (gameState?.actionsLeft || 0) > 0;
  const canEndTurn = isMyTurn && hasDrawnCards;
  const handSize = gameState?.myHand?.length || 0;
  const mustDiscard = handSize > 7;

  const isBankableAsAction = selectedCard && (
    (selectedCard.type === CardType.ACTION && selectedCard.value > 0) ||
    (selectedCard.type === CardType.RENT && selectedCard.value > 0)
  );

  const handlePlayCard = () => {
    if (!selectedCard) return;

    if (selectedCard.type === CardType.MONEY) {
      playCard({ cardId: selectedCard.id });
    } else if (selectedCard.type === CardType.PROPERTY || selectedCard.type === CardType.PROPERTY_WILDCARD) {
      playCard({ cardId: selectedCard.id });
    } else if (selectedCard.type === CardType.ACTION) {
      playCard({ cardId: selectedCard.id });
    } else if (selectedCard.type === CardType.RENT) {
      // Rent cards need color selection - for now just play
      playCard({ cardId: selectedCard.id });
    }
  };

  const handleBankCard = () => {
    if (!selectedCard) return;
    playCard({ cardId: selectedCard.id, playAsMoney: true });
  };

  return (
    <div className="flex flex-wrap gap-3 items-center">
      {/* Error toast */}
      {lastError && (
        <div className="w-full bg-retro-burgundy/20 border border-retro-burgundy/40 text-retro-burgundy px-4 py-2 rounded-lg text-sm font-body mb-1">
          {lastError}
        </div>
      )}

      {/* Draw Cards button - shown when can draw or is drawing */}
      {(canDrawCards || isDrawing) && (
        <button
          onClick={drawCards}
          disabled={isDrawing || !canDrawCards}
          className="btn-retro btn-retro-navy px-5 py-2.5"
        >
          {isDrawing ? 'Drawing...' : 'Draw 2 Cards'}
        </button>
      )}

      {canPlayCards && selectedCard && (
        <>
          {isBankableAsAction ? (
            <>
              <button
                onClick={handlePlayCard}
                className="btn-retro btn-retro-secondary px-5 py-2.5"
              >
                Play as Action
              </button>
              <button
                onClick={handleBankCard}
                className="btn-retro btn-retro-gold px-5 py-2.5"
              >
                Bank for ${selectedCard.value}M
              </button>
            </>
          ) : (
            <button
              onClick={handlePlayCard}
              className="btn-retro btn-retro-secondary px-5 py-2.5"
            >
              Play Card
            </button>
          )}
        </>
      )}

      {canPlayCards && !selectedCard && (
        <div className="text-retro-parchment/70 bg-retro-walnut/30 px-4 py-2 rounded-lg flex items-center gap-2 font-body">
          Select a card to play
          <span className="bg-retro-forest/20 text-retro-forest-light px-2 py-0.5 rounded-full text-sm font-medium">
            {gameState?.actionsLeft} left
          </span>
        </div>
      )}

      {canEndTurn && (
        <button
          onClick={endTurn}
          disabled={gameState?.actionsLeft === 3 || mustDiscard}
          className="btn-retro btn-retro-gold px-5 py-2.5"
        >
          End Turn
        </button>
      )}

      {mustDiscard && isMyTurn && hasDrawnCards && (
        <div className="text-retro-burgundy bg-retro-burgundy/10 px-4 py-2 rounded-lg flex items-center gap-2 font-body text-sm font-medium">
          Discard {handSize - 7} more card{handSize - 7 > 1 ? 's' : ''} to end turn
        </div>
      )}

      {isMyTurn && !hasDrawnCards && !canDrawCards && !isDrawing && (
        <div className="text-retro-gold bg-retro-gold/10 px-4 py-2 rounded-lg flex items-center gap-2 font-body">
          Waiting for game state update...
        </div>
      )}

      {!isMyTurn && (
        <div className="text-retro-parchment/70 bg-retro-walnut/30 px-4 py-2 rounded-lg flex items-center gap-2 font-body">
          Waiting for <span className="text-retro-gold font-medium">{gameState?.players.find(p => p.isCurrentPlayer)?.name}</span>'s turn...
        </div>
      )}
    </div>
  );
}
