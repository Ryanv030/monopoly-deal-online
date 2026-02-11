import type { AnyCard } from '../../../shared/types';
import { CardType } from '../../../shared/types';
import { useGameStore } from '../store/gameStore';
import Card from './Card';
import DropZone from './DropZone';
import { canDropOnBank } from '../dnd/dropValidation';
import { trackRenderCount } from '../utils/perfLogger';

interface PlayerBankProps {
  bank: AnyCard[];
}

export default function PlayerBank({ bank }: PlayerBankProps) {
  trackRenderCount('PlayerBank');
  const { playCard, isMyTurn, gameState } = useGameStore();
  const totalValue = bank.reduce((sum, card) => sum + card.value, 0);
  const hasDrawnCards = gameState?.cardsDrawnThisTurn || false;
  const canPlay = isMyTurn && hasDrawnCards && (gameState?.actionsLeft || 0) > 0;

  const handleDrop = (card: AnyCard) => {
    if (!canPlay) return;
    if (card.type === CardType.MONEY) {
      playCard({ cardId: card.id });
    } else {
      // Action or Rent card banked as money
      playCard({ cardId: card.id, playAsMoney: true });
    }
  };

  return (
    <DropZone
      onDrop={handleDrop}
      canDrop={(card) => canPlay && canDropOnBank(card)}
      label="Bank"
    >
      <div className="bg-retro-walnut/30 rounded-xl p-4 border border-retro-gold-dark/20">
        <h3 className="text-retro-cream font-display font-semibold mb-3 flex items-center gap-2">
          Bank
          <span className="bg-retro-forest/20 text-retro-forest-light text-sm px-2 py-0.5 rounded-full font-bold">
            ${totalValue}M
          </span>
        </h3>
        <div className="flex flex-wrap gap-2">
          {bank.map(card => (
            <Card
              key={card.id}
              card={card}
              size="small"
            />
          ))}
        </div>
        {bank.length === 0 && (
          <p className="text-retro-parchment/50 text-sm italic font-body">No money banked yet</p>
        )}
      </div>
    </DropZone>
  );
}
