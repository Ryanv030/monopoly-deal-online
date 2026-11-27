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
  const { playCard, isMyTurn, gameState, discarding } = useGameStore();
  const totalValue = bank.reduce((sum, card) => sum + card.value, 0);
  const hasDrawnCards = gameState?.cardsDrawnThisTurn || false;
  const canPlay = isMyTurn && hasDrawnCards && !discarding && !gameState?.winnerId && (gameState?.actionsLeft || 0) > 0;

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
      className="rounded-xl h-full"
    >
      <div className="bg-retro-walnut/30 rounded-xl p-4 border border-retro-gold-dark/30 h-full">
        <h3 className="text-retro-cream font-display font-semibold mb-3 flex items-center gap-2">
          Bank
          <span className="bg-retro-money/15 text-retro-money text-sm px-2 py-0.5 rounded-full font-bold tabular-nums">
            ${totalValue}M
          </span>
        </h3>
        <div className="pile-row">
          {bank.map(card => (
            <div key={card.id} className="pile-slot">
              <Card card={card} size="small" />
            </div>
          ))}
        </div>
        {bank.length === 0 && (
          <p className="text-retro-parchment/65 text-sm italic font-body">No money banked yet</p>
        )}
      </div>
    </DropZone>
  );
}
