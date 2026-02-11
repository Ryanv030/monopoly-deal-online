import CardBase from './CardBase';
import type { CardSize } from './CardBase';
import ValueBadge from './shared/ValueBadge';
import ColorRing from './shared/ColorRing';
import { RentType, PropertyColor } from '../../../../shared/types';
import type { RentCard as RentCardType } from '../../../../shared/types';

const colorToBg: Record<PropertyColor, string> = {
  BROWN: 'bg-property-brown',
  LIGHT_BLUE: 'bg-property-light-blue',
  PINK: 'bg-property-pink',
  ORANGE: 'bg-property-orange',
  RED: 'bg-property-red',
  YELLOW: 'bg-property-yellow',
  GREEN: 'bg-property-green',
  BLUE: 'bg-property-blue',
  RAILROAD: 'bg-property-railroad',
  UTILITY: 'bg-property-utility',
  WILD: 'bg-gray-500',
};

interface RentCardProps {
  card: RentCardType;
  onClick?: () => void;
  selected?: boolean;
  size?: CardSize;
}

export default function RentCard({ card, onClick, selected, size = 'full' }: RentCardProps) {
  const isWildRent = card.rentType === RentType.WILD;
  const bgClass = isWildRent ? 'bg-gradient-wildcard' : 'bg-gradient-rent';

  if (size === 'tiny') {
    return (
      <CardBase onClick={onClick} selected={selected} size={size} className={bgClass}>
        <div className="flex flex-col items-center justify-center h-full text-retro-cream">
          <span className="font-display font-extrabold text-xs">RENT</span>
          {!isWildRent && card.colors && (
            <div className="flex gap-0.5 mt-1">
              {card.colors.map(color => (
                <div
                  key={color}
                  className={`w-2 h-2 rounded-full ${colorToBg[color]}`}
                />
              ))}
            </div>
          )}
          {isWildRent && (
            <div className="text-[7px] mt-0.5">ANY</div>
          )}
        </div>
      </CardBase>
    );
  }

  if (size === 'small') {
    return (
      <CardBase onClick={onClick} selected={selected} size={size} className={bgClass}>
        <div className="card-header-banner bg-black/30">
          <span className="text-[7px] tracking-widest">ACTION CARD</span>
        </div>
        <ValueBadge value={card.value} position="top-left" />
        <ValueBadge value={card.value} position="bottom-right" />
        <div className="flex-1 flex flex-col items-center justify-center relative">
          <ColorRing colors={isWildRent ? 'all' : (card.colors || [])} size="sm" />
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="font-display text-retro-cream font-extrabold text-sm text-shadow-strong bg-black/30 px-1 py-0.5 rounded">
              RENT
            </span>
          </div>
        </div>
      </CardBase>
    );
  }

  return (
    <CardBase onClick={onClick} selected={selected} size={size} className={bgClass}>
      {/* ACTION CARD header */}
      <div className="card-header-banner bg-black/30">
        <span className="text-[10px] tracking-widest">ACTION CARD</span>
      </div>

      {/* Value badges */}
      <ValueBadge value={card.value} position="top-left" />
      <ValueBadge value={card.value} position="bottom-right" />

      {/* Central rent display */}
      <div className="flex-1 flex flex-col items-center justify-center relative">
        <ColorRing colors={isWildRent ? 'all' : (card.colors || [])} size="lg" />

        {/* RENT text overlaid */}
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="font-display text-retro-cream font-extrabold text-xl text-shadow-strong bg-black/30 px-2 py-1 rounded">
            RENT
          </span>
        </div>
      </div>

      {/* Description */}
      <div className="text-retro-cream/90 text-[9px] text-center px-2 pb-2 leading-tight">
        {isWildRent
          ? 'Collect rent for ANY color property set you own.'
          : 'Collect rent for properties in these colors.'}
      </div>
    </CardBase>
  );
}
