import type { PropertySet } from '../../../shared/types';
import { PropertyColor } from '../../../shared/types';
import type { CardSize } from './cards/CardBase';
import Card from './Card';

interface PropertySetComponentProps {
  propertySet: PropertySet;
  isMyArea: boolean;
}

const colorDisplayNames: Record<PropertyColor, string> = {
  BROWN: 'Brown',
  LIGHT_BLUE: 'Light Blue',
  PINK: 'Pink',
  ORANGE: 'Orange',
  RED: 'Red',
  YELLOW: 'Yellow',
  GREEN: 'Green',
  BLUE: 'Blue',
  RAILROAD: 'Railroad',
  UTILITY: 'Utility',
  WILD: 'Wild',
};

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

export default function PropertySetComponent({ propertySet, isMyArea }: PropertySetComponentProps) {
  const displayName = colorDisplayNames[propertySet.color] || propertySet.color;
  const bgColor = colorToBg[propertySet.color] || 'bg-gray-500';
  const cardSize: CardSize = isMyArea ? 'small' : 'tiny';

  return (
    <div className={`
      p-3 rounded-xl border-2 transition-all
      ${propertySet.isComplete
        ? 'border-retro-gold shadow-glow-gold bg-retro-gold/10'
        : 'border-retro-gold-dark/20 bg-retro-walnut/20'
      }
    `}>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <div className={`w-3 h-3 rounded ${bgColor}`} />
          <span className="text-retro-cream text-sm font-display font-semibold">
            {displayName}
          </span>
          <span className="text-retro-parchment/60 text-xs">
            ({propertySet.properties.length}/{propertySet.maxSize})
          </span>
        </div>
        {propertySet.isComplete && (
          <span className="text-retro-gold font-display text-xs font-bold flex items-center gap-1">
            COMPLETE
          </span>
        )}
      </div>

      <div className="flex gap-1 mb-2">
        {propertySet.properties.map((prop) => (
          <Card key={prop.id} card={prop} size={cardSize} />
        ))}
      </div>

      <div className="flex items-center justify-between">
        <span className="text-retro-forest-light text-xs font-medium">
          Rent: ${propertySet.rentValue}M
        </span>
        <div className="flex gap-1">
          {propertySet.hasHouse && (
            <span className="bg-retro-forest text-retro-cream text-[10px] px-1.5 py-0.5 rounded flex items-center gap-0.5">
              House
            </span>
          )}
          {propertySet.hasHotel && (
            <span className="bg-retro-burgundy text-retro-cream text-[10px] px-1.5 py-0.5 rounded flex items-center gap-0.5">
              Hotel
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
