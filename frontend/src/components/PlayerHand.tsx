import type { AnyCard } from '../../../shared/types';
import { useGameStore } from '../store/gameStore';
import DraggableCard from './DraggableCard';
import Card from './Card';
import { trackRenderCount } from '../utils/perfLogger';

interface PlayerHandProps {
  hand: AnyCard[];
}

export default function PlayerHand({ hand }: PlayerHandProps) {
  trackRenderCount('PlayerHand');
  const { selectedCard, selectCard, isMyTurn, discardCard, gameState } = useGameStore();
  const hasDrawnCards = gameState?.cardsDrawnThisTurn || false;
  const mustDiscard = isMyTurn && hasDrawnCards && hand.length > 7;
  const discardCount = hand.length - 7;

  const handleCardClick = (card: AnyCard) => {
    if (mustDiscard) {
      discardCard(card.id);
    } else {
      selectCard(card.id === selectedCard?.id ? null : card);
    }
  };

  return (
    <div className={`bg-retro-walnut/30 rounded-xl p-4 border ${
      mustDiscard ? 'border-retro-burgundy/50' : 'border-retro-gold-dark/20'
    }`}>
      <h3 className="text-retro-cream font-display font-semibold mb-3 flex items-center gap-2">
        Your Hand
        <span className={`text-sm ${hand.length > 7 ? 'text-retro-burgundy' : 'text-retro-parchment/60'}`}>
          ({hand.length}/7)
        </span>
        {mustDiscard && (
          <span className="bg-retro-burgundy/20 text-retro-burgundy text-xs px-2 py-1 rounded-full font-bold animate-pulse">
            Discard {discardCount} card{discardCount > 1 ? 's' : ''}
          </span>
        )}
      </h3>
      <div className="flex flex-wrap gap-3">
        {hand.map(card => (
          <div key={card.id} className={mustDiscard ? 'relative' : ''}>
            {mustDiscard && (
              <div className="absolute inset-0 bg-retro-burgundy/10 rounded-lg pointer-events-none z-10" />
            )}
            {isMyTurn && !mustDiscard ? (
              <DraggableCard
                card={card}
                onClick={() => handleCardClick(card)}
                selected={card.id === selectedCard?.id}
              />
            ) : (
              <Card
                card={card}
                onClick={() => handleCardClick(card)}
                selected={!mustDiscard && card.id === selectedCard?.id}
              />
            )}
          </div>
        ))}
      </div>
      {hand.length === 0 && (
        <p className="text-retro-parchment/50 text-sm italic font-body">No cards in hand</p>
      )}
      {mustDiscard && (
        <p className="text-retro-burgundy mt-3 text-sm font-medium bg-retro-burgundy/10 px-3 py-2 rounded-lg font-body">
          Click a card to discard it. You must discard down to 7 cards before ending your turn.
        </p>
      )}
    </div>
  );
}
