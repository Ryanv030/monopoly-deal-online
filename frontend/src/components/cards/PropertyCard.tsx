import CardBase from './CardBase';
import type { CardSize } from './CardBase';
import ValueBadge from './shared/ValueBadge';
import RentTable from './shared/RentTable';
import { PropertyColor } from '../../../../shared/types';
import type { PropertyCard as PropertyCardType } from '../../../../shared/types';

// Color mapping — all cards get parchment bg (title deed), colored header stays
const propertyColorClasses: Record<PropertyColor, { bg: string; header: string }> = {
  BROWN: { bg: 'bg-retro-parchment', header: 'bg-property-brown' },
  LIGHT_BLUE: { bg: 'bg-retro-parchment', header: 'bg-property-light-blue' },
  PINK: { bg: 'bg-retro-parchment', header: 'bg-property-pink' },
  ORANGE: { bg: 'bg-retro-parchment', header: 'bg-property-orange' },
  RED: { bg: 'bg-retro-parchment', header: 'bg-property-red' },
  YELLOW: { bg: 'bg-retro-parchment', header: 'bg-property-yellow' },
  GREEN: { bg: 'bg-retro-parchment', header: 'bg-property-green' },
  BLUE: { bg: 'bg-retro-parchment', header: 'bg-property-blue' },
  RAILROAD: { bg: 'bg-retro-parchment', header: 'bg-property-railroad' },
  UTILITY: { bg: 'bg-retro-parchment', header: 'bg-property-utility' },
  WILD: { bg: 'bg-gradient-wildcard', header: 'bg-gray-500' },
};

interface PropertyCardProps {
  card: PropertyCardType;
  onClick?: () => void;
  selected?: boolean;
  size?: CardSize;
}

export default function PropertyCard({ card, onClick, selected, size = 'full' }: PropertyCardProps) {
  const colors = propertyColorClasses[card.color] || propertyColorClasses.BROWN;

  if (size === 'tiny') {
    return (
      <CardBase onClick={onClick} selected={selected} size={size} className={colors.bg}>
        <div className={`${colors.header} h-1/4 w-full flex items-center justify-center`}>
          <span className="text-white text-[7px] font-bold truncate px-1">{card.name}</span>
        </div>
        <div className="flex items-center justify-center h-3/4 text-retro-warm-black">
          <span className="text-[8px] font-semibold text-center px-1">${card.value}M</span>
        </div>
      </CardBase>
    );
  }

  if (size === 'small') {
    return (
      <CardBase onClick={onClick} selected={selected} size={size} className={colors.bg}>
        <div className="card-deed-frame" />
        <div className={`card-header-banner ${colors.header}`}>
          <span className="text-[9px] truncate block pl-5">{card.name}</span>
        </div>
        <ValueBadge value={card.value} position="top-left" />
        <div className="p-1 flex-1 flex flex-col justify-center">
          <RentTable rentValues={card.rentValues} color={card.color} />
        </div>
      </CardBase>
    );
  }

  return (
    <CardBase onClick={onClick} selected={selected} size={size} className={colors.bg}>
      {/* Deed inner frame */}
      <div className="card-deed-frame" />

      {/* Color header banner */}
      <div className={`card-header-banner ${colors.header}`}>
        <span className="text-xs truncate block pl-7">{card.name}</span>
      </div>

      {/* Property value badge */}
      <ValueBadge value={card.value} position="top-left" />

      {/* Card body with rent table */}
      <div className="p-2.5 flex-1 flex flex-col justify-center">
        <RentTable rentValues={card.rentValues} color={card.color} size={size} />
      </div>
    </CardBase>
  );
}
