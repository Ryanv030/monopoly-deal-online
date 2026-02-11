import CardBase from './CardBase';
import type { CardSize } from './CardBase';
import ValueBadge from './shared/ValueBadge';
import type { MoneyCard as MoneyCardType } from '../../../../shared/types';

interface MoneyCardProps {
  card: MoneyCardType;
  onClick?: () => void;
  selected?: boolean;
  size?: CardSize;
}

export default function MoneyCard({ card, onClick, selected, size = 'full' }: MoneyCardProps) {
  if (size === 'tiny') {
    return (
      <CardBase onClick={onClick} selected={selected} size={size} className="bg-gradient-money">
        <div className="flex flex-col items-center justify-center h-full text-retro-cream">
          <div className="font-display font-bold text-base">M</div>
          <div className="font-display font-extrabold text-xl text-shadow-strong">
            {card.value}
          </div>
        </div>
      </CardBase>
    );
  }

  if (size === 'small') {
    return (
      <CardBase onClick={onClick} selected={selected} size={size} className="bg-gradient-money">
        <div className="flex flex-col items-center justify-center h-full text-retro-cream">
          <div className="font-display font-bold text-lg">M</div>
          <div className="font-display font-extrabold text-3xl text-shadow-strong">
            {card.value}
          </div>
          <div className="font-display uppercase tracking-wider text-[9px] text-retro-cream/90">
            Million
          </div>
        </div>
        <ValueBadge value={card.value} position="top-left" />
        <ValueBadge value={card.value} position="bottom-right" />
      </CardBase>
    );
  }

  return (
    <CardBase onClick={onClick} selected={selected} size={size} className="bg-gradient-money">
      <div className="flex flex-col items-center justify-center h-full text-retro-cream">
        {/* Currency Symbol */}
        <div className="font-display font-bold text-3xl text-retro-cream/80">M</div>

        {/* Value */}
        <div className="font-display font-extrabold text-5xl text-shadow-strong">
          {card.value}
        </div>

        {/* Million label */}
        <div className="font-display uppercase tracking-wider text-sm text-retro-cream/90">
          Million
        </div>
      </div>

      {/* Corner value badges */}
      <ValueBadge value={card.value} position="top-left" />
      <ValueBadge value={card.value} position="bottom-right" />
    </CardBase>
  );
}
