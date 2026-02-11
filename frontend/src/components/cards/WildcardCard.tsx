import CardBase from './CardBase';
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
  small?: boolean;
}

export default function WildcardCard({ card, onClick, selected, small }: WildcardCardProps) {
  const isMultiColor = card.colors.length > 2 || card.colors.includes(PropertyColor.WILD);

  if (small) {
    return (
      <CardBase onClick={onClick} selected={selected} small={small} className="bg-gradient-wildcard">
        <div className="flex flex-col items-center justify-center h-full text-retro-cream">
          <span className="text-lg">{isMultiColor ? '🌈' : '🔀'}</span>
          <span className="text-[7px] font-bold">WILD</span>
        </div>
      </CardBase>
    );
  }

  // Multi-color wildcard (rainbow design)
  if (isMultiColor) {
    return (
      <CardBase onClick={onClick} selected={selected} small={small} className="bg-retro-parchment">
        {/* Rainbow bar header */}
        <div className="rainbow-bar" />

        {/* Wild card content */}
        <div className="flex-1 flex flex-col items-center justify-center p-1.5">
          <div className="text-3xl mb-1">🌈</div>
          <div className="font-display font-bold text-retro-warm-black text-sm">WILD</div>
          <div className="text-[8px] text-retro-warm-gray text-center mt-0.5 leading-tight">
            Use as part of any property set
          </div>
          <div className="text-[8px] text-retro-burgundy font-bold mt-1">No monetary value</div>
        </div>

        {/* Bottom rainbow bar (inverted) */}
        <div className="rainbow-bar rotate-180" />
      </CardBase>
    );
  }

  // Two-color wildcard (dual-oriented design)
  const [color1, color2] = card.colors;
  return (
    <CardBase onClick={onClick} selected={selected} small={small} className="bg-retro-parchment">
      {/* Top color header */}
      <div className={`${propertyColorClasses[color1]} h-7 flex items-center justify-center`}>
        <span className="text-white text-[9px] font-bold">{colorDisplayNames[color1]}</span>
      </div>

      {/* Center area */}
      <div className="flex-1 flex flex-col items-center justify-center p-1 text-retro-warm-black">
        <div className="font-display tracking-wider text-[7px] font-semibold mb-0.5 text-retro-warm-gray">USE EITHER WAY</div>

        {/* Color indicators */}
        <div className="flex items-center gap-1 my-1">
          <div className={`${propertyColorClasses[color1]} w-4 h-4 rounded`} />
          <span className="text-lg">🔀</span>
          <div className={`${propertyColorClasses[color2]} w-4 h-4 rounded`} />
        </div>

        <div className="text-[8px] text-retro-warm-gray font-medium">
          ${card.value}M Value
        </div>
      </div>

      {/* Bottom color header (inverted) */}
      <div className={`${propertyColorClasses[color2]} h-7 flex items-center justify-center rotate-180`}>
        <span className="text-white text-[9px] font-bold">{colorDisplayNames[color2]}</span>
      </div>
    </CardBase>
  );
}
