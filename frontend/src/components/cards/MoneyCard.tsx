import CardBase from './CardBase';
import ValueBadge from './shared/ValueBadge';
import type { MoneyCard as MoneyCardType } from '../../../../shared/types';

interface MoneyCardProps {
  card: MoneyCardType;
  onClick?: () => void;
  selected?: boolean;
  small?: boolean;
}

export default function MoneyCard({ card, onClick, selected, small }: MoneyCardProps) {
  if (small) {
    return (
      <CardBase onClick={onClick} selected={selected} small={small} className="bg-gradient-money">
        <div className="flex flex-col items-center justify-center h-full text-retro-cream">
          <div className="font-display font-bold text-base">M</div>
          <div className="font-display font-extrabold text-xl text-shadow-strong">
            {card.value}
          </div>
        </div>
      </CardBase>
    );
  }

  return (
    <CardBase onClick={onClick} selected={selected} small={small} className="bg-gradient-money">
      <div className="flex flex-col items-center justify-center h-full text-retro-cream">
        {/* Currency Symbol */}
        <div className="font-display font-bold text-2xl text-retro-cream/80">M</div>

        {/* Value */}
        <div className="font-display font-extrabold text-4xl text-shadow-strong">
          {card.value}
        </div>

        {/* Million label */}
        <div className="font-display uppercase tracking-wider text-xs text-retro-cream/90">
          Million
        </div>
      </div>

      {/* Corner value badges */}
      <ValueBadge value={card.value} position="top-left" />
      <ValueBadge value={card.value} position="bottom-right" />
    </CardBase>
  );
}
