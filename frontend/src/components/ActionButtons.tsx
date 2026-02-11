import { useGameStore } from '../store/gameStore';
import { CardType, ActionType } from '../../../shared/types';

export default function ActionButtons() {
  const {
    isMyTurn,
    canDrawCards,
    gameState,
    selectedCard,
    drawCards,
    playCard,
    endTurn
  } = useGameStore();

  const hasDrawnCards = gameState?.cardsDrawnThisTurn || false;
  const canPlayCards = isMyTurn && hasDrawnCards && (gameState?.actionsLeft || 0) > 0;
  const canEndTurn = isMyTurn && hasDrawnCards;

  const handlePlayCard = () => {
    if (!selectedCard) return;

    if (selectedCard.type === CardType.MONEY) {
      playCard({ cardId: selectedCard.id });
    } else if (selectedCard.type === CardType.PROPERTY || selectedCard.type === CardType.PROPERTY_WILDCARD) {
      playCard({ cardId: selectedCard.id });
    } else if (selectedCard.type === CardType.ACTION) {
      const actionCard = selectedCard as { actionType: ActionType };
      if (actionCard.actionType === ActionType.PASS_GO) {
        playCard({ cardId: selectedCard.id });
      } else {
        playCard({ cardId: selectedCard.id });
      }
    }
  };

  return (
    <div className="flex flex-wrap gap-3 items-center">
      {canDrawCards && (
        <button
          onClick={drawCards}
          className="btn-retro btn-retro-navy px-5 py-2.5"
        >
          Draw 2 Cards
        </button>
      )}

      {canPlayCards && selectedCard && (
        <button
          onClick={handlePlayCard}
          className="btn-retro btn-retro-secondary px-5 py-2.5"
        >
          Play Card
        </button>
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
          disabled={gameState?.actionsLeft === 3}
          className="btn-retro btn-retro-gold px-5 py-2.5"
        >
          End Turn
        </button>
      )}

      {isMyTurn && !hasDrawnCards && !canDrawCards && (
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
