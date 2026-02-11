import type { AnyCard } from '../../../shared/types';
import Card from './Card';
import { trackRenderCount } from '../utils/perfLogger';

interface PlayerBankProps {
  bank: AnyCard[];
}

export default function PlayerBank({ bank }: PlayerBankProps) {
  trackRenderCount('PlayerBank');
  const totalValue = bank.reduce((sum, card) => sum + card.value, 0);

  return (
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
            small
          />
        ))}
      </div>
      {bank.length === 0 && (
        <p className="text-retro-parchment/50 text-sm italic font-body">No money banked yet</p>
      )}
    </div>
  );
}
