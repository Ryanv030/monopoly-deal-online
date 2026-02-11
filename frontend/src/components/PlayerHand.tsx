import type { AnyCard } from '../../../shared/types';
import { useGameStore } from '../store/gameStore';
import Card from './Card';
import { trackRenderCount } from '../utils/perfLogger';

interface PlayerHandProps {
  hand: AnyCard[];
}

export default function PlayerHand({ hand }: PlayerHandProps) {
  trackRenderCount('PlayerHand');
  const { selectedCard, selectCard } = useGameStore();

  return (
    <div className="bg-retro-walnut/30 rounded-xl p-4 border border-retro-gold-dark/20">
      <h3 className="text-retro-cream font-display font-semibold mb-3 flex items-center gap-2">
        Your Hand
        <span className="text-retro-parchment/60 text-sm">({hand.length}/7)</span>
      </h3>
      <div className="flex flex-wrap gap-3">
        {hand.map(card => (
          <Card
            key={card.id}
            card={card}
            onClick={() => selectCard(card.id === selectedCard?.id ? null : card)}
            selected={card.id === selectedCard?.id}
          />
        ))}
      </div>
      {hand.length === 0 && (
        <p className="text-retro-parchment/50 text-sm italic font-body">No cards in hand</p>
      )}
      {hand.length > 7 && (
        <p className="text-retro-burgundy mt-3 text-sm font-medium bg-retro-burgundy/10 px-3 py-2 rounded-lg font-body">
          You must discard down to 7 cards before ending your turn!
        </p>
      )}
    </div>
  );
}
