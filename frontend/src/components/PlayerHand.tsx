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
  const { selectedCard, selectCard, isMyTurn, discardCard, discarding } = useGameStore();
  // Discarding only starts once the player has chosen to end their turn
  const mustDiscard = isMyTurn && discarding && hand.length > 7;
  const discardCount = hand.length - 7;

  const handleCardClick = (card: AnyCard) => {
    if (mustDiscard) {
      discardCard(card.id);
    } else {
      selectCard(card.id === selectedCard?.id ? null : card);
    }
  };

  return (
    <div className={`min-w-0 rounded-xl ${mustDiscard ? 'ring-2 ring-retro-burgundy bg-retro-burgundy/10 p-2 -m-2' : ''}`}>
      <h3 className="text-retro-cream font-display font-semibold flex items-center gap-2">
        Your Hand
        <span className={`text-sm tabular-nums ${hand.length > 7 ? 'text-retro-gold-text font-bold' : 'text-retro-parchment/75'}`}>
          ({hand.length}/7)
        </span>
        {mustDiscard && (
          <span className="bg-retro-burgundy text-retro-cream text-xs px-2 py-0.5 rounded-full font-bold">
            Discard {discardCount} card{discardCount > 1 ? 's' : ''}
          </span>
        )}
      </h3>
      <div className="hand-row">
        {hand.map(card => (
          <div key={card.id} className={`hand-slot ${card.id === selectedCard?.id && !mustDiscard ? 'z-10' : ''}`}>
            {mustDiscard && (
              <div className="absolute inset-0 w-36 bg-retro-burgundy/15 rounded-lg pointer-events-none z-10" />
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
        <p className="text-retro-parchment/65 text-sm italic font-body mt-2">No cards in hand</p>
      )}
      {mustDiscard && (
        <p className="text-retro-cream mt-2 text-sm font-medium bg-retro-burgundy/50 px-3 py-2 rounded-lg font-body">
          Click a card to discard it. Your turn ends when you are down to 7 cards.
        </p>
      )}
    </div>
  );
}
