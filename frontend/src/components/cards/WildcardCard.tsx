import CardBase from './CardBase';
import type { CardSize } from './CardBase';
import { PropertyColor } from '../../../../shared/types';
import type { PropertyWildcard } from '../../../../shared/types';

const propertyColorClasses: Record<PropertyColor, string> = {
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

const colorDisplayNames: Record<PropertyColor, string> = {
  BROWN: 'Brown',
  LIGHT_BLUE: 'Lt Blue',
  PINK: 'Pink',
  ORANGE: 'Orange',
  RED: 'Red',
  YELLOW: 'Yellow',
  GREEN: 'Green',
  BLUE: 'Blue',
  RAILROAD: 'Rail',
  UTILITY: 'Util',
  WILD: 'Wild',
};

interface WildcardCardProps {
  card: PropertyWildcard;
  onClick?: () => void;
  selected?: boolean;
  size?: CardSize;
}

export default function WildcardCard({ card, onClick, selected, size = 'full' }: WildcardCardProps) {
  const isMultiColor = card.colors.length > 2 || card.colors.includes(PropertyColor.WILD);

  if (size === 'tiny') {
    return (
      <CardBase onClick={onClick} selected={selected} size={size} className="bg-gradient-wildcard">
        <div className="flex flex-col items-center justify-center h-full text-retro-cream">
          <span className="text-lg">{isMultiColor ? '🌈' : '🔀'}</span>
          <span className="text-[7px] font-bold">WILD</span>
        </div>
      </CardBase>
    );
  }

  if (size === 'small') {
    if (isMultiColor) {
      return (
        <CardBase onClick={onClick} selected={selected} size={size} className="bg-retro-parchment">
          <div className="rainbow-bar" />
          <div className="flex-1 flex flex-col items-center justify-center p-1">
            <div className="text-2xl mb-0.5">🌈</div>
            <div className="font-display font-bold text-retro-warm-black text-xs">WILD</div>
            <div className="text-[7px] text-retro-warm-gray text-center mt-0.5 leading-tight">
              Any property set
            </div>
          </div>
          <div className="rainbow-bar rotate-180" />
        </CardBase>
      );
    }

    const [color1, color2] = card.colors;
    return (
      <CardBase onClick={onClick} selected={selected} size={size} className="bg-retro-parchment">
        <div className={`${propertyColorClasses[color1]} h-6 flex items-center justify-center`}>
          <span className="text-white text-[8px] font-bold">{colorDisplayNames[color1]}</span>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center p-0.5 text-retro-warm-black">
          <div className="font-display tracking-wider text-[6px] font-semibold text-retro-warm-gray">USE EITHER WAY</div>
          <div className="flex items-center gap-0.5 my-0.5">
            <div className={`${propertyColorClasses[color1]} w-3 h-3 rounded`} />
            <span className="text-sm">🔀</span>
            <div className={`${propertyColorClasses[color2]} w-3 h-3 rounded`} />
          </div>
          <div className="text-[7px] text-retro-warm-gray font-medium">${card.value}M</div>
        </div>
        <div className={`${propertyColorClasses[color2]} h-6 flex items-center justify-center rotate-180`}>
          <span className="text-white text-[8px] font-bold">{colorDisplayNames[color2]}</span>
        </div>
      </CardBase>
    );
  }

  // Full size
  if (isMultiColor) {
    return (
      <CardBase onClick={onClick} selected={selected} size={size} className="bg-retro-parchment">
        {/* Rainbow bar header */}
        <div className="rainbow-bar" />

        {/* Wild card content */}
        <div className="flex-1 flex flex-col items-center justify-center p-2">
          <div className="text-4xl mb-1.5">🌈</div>
          <div className="font-display font-bold text-retro-warm-black text-base">WILD</div>
          <div className="text-[10px] text-retro-warm-gray text-center mt-1 leading-tight">
            Use as part of any property set
          </div>
          <div className="text-[10px] text-retro-burgundy font-bold mt-1.5">No monetary value</div>
        </div>

        {/* Bottom rainbow bar (inverted) */}
        <div className="rainbow-bar rotate-180" />
      </CardBase>
    );
  }

  // Two-color wildcard (dual-oriented design)
  const [color1, color2] = card.colors;
  return (
    <CardBase onClick={onClick} selected={selected} size={size} className="bg-retro-parchment">
      {/* Top color header */}
      <div className={`${propertyColorClasses[color1]} h-9 flex items-center justify-center`}>
        <span className="text-white text-[11px] font-bold">{colorDisplayNames[color1]}</span>
      </div>

      {/* Center area */}
      <div className="flex-1 flex flex-col items-center justify-center p-1.5 text-retro-warm-black">
        <div className="font-display tracking-wider text-[8px] font-semibold mb-0.5 text-retro-warm-gray">USE EITHER WAY</div>

        {/* Color indicators */}
        <div className="flex items-center gap-1.5 my-1.5">
          <div className={`${propertyColorClasses[color1]} w-6 h-6 rounded`} />
          <span className="text-2xl">🔀</span>
          <div className={`${propertyColorClasses[color2]} w-6 h-6 rounded`} />
        </div>

        <div className="text-[10px] text-retro-warm-gray font-medium">
          ${card.value}M Value
        </div>
      </div>

      {/* Bottom color header (inverted) */}
      <div className={`${propertyColorClasses[color2]} h-9 flex items-center justify-center rotate-180`}>
        <span className="text-white text-[11px] font-bold">{colorDisplayNames[color2]}</span>
      </div>
    </CardBase>
  );
}
