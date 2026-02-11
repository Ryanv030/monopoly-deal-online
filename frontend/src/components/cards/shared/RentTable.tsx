import { PropertyColor } from '../../../../../shared/types';
import type { CardSize } from '../CardBase';

interface RentTableProps {
  rentValues: number[];
  color: PropertyColor;
  size?: CardSize;
}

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

export default function RentTable({ rentValues, color, size = 'small' }: RentTableProps) {
  const isFull = size === 'full';
  const dotSize = isFull ? 'w-2.5 h-2.5' : 'w-2 h-2';

  return (
    <div className={`rent-table ${isFull ? 'rent-table-full' : ''}`}>
      {rentValues.map((rent, index) => {
        const isFullSet = index === rentValues.length - 1;
        return (
          <div
            key={index}
            className={`rent-table-row ${isFullSet ? 'bg-retro-gold/20 font-bold' : ''}`}
          >
            <span className="flex items-center gap-0.5">
              {Array.from({ length: index + 1 }).map((_, i) => (
                <div
                  key={i}
                  className={`${dotSize} rounded-sm ${colorToBg[color]}`}
                />
              ))}
            </span>
            <span className={isFullSet ? 'text-retro-sepia' : 'text-retro-warm-black'}>
              ${rent}M {isFullSet && '★'}
            </span>
          </div>
        );
      })}
    </div>
  );
}
