import { PropertyColor } from '../../../../../shared/types';

const colorMap: Record<PropertyColor, string> = {
  BROWN: '#8B4513',
  LIGHT_BLUE: '#87CEEB',
  PINK: '#FF69B4',
  ORANGE: '#FF8C00',
  RED: '#DC143C',
  YELLOW: '#FFD700',
  GREEN: '#228B22',
  BLUE: '#0000CD',
  RAILROAD: '#2F2F2F',
  UTILITY: '#708090',
  WILD: '#888888',
};

interface ColorRingProps {
  colors: PropertyColor[] | 'all';
  size?: 'sm' | 'md' | 'lg';
}

const sizeClasses = {
  sm: 'w-10 h-10 border-4',
  md: 'w-14 h-14 border-[6px]',
  lg: 'w-20 h-20 border-8',
};

export default function ColorRing({ colors, size = 'md' }: ColorRingProps) {
  const ringColors = colors === 'all'
    ? Object.values(colorMap)
    : colors.map(c => colorMap[c]);

  // Generate conic gradient
  const segmentSize = 360 / ringColors.length;
  const gradientStops = ringColors
    .map(
      (color, i) =>
        `${color} ${i * segmentSize}deg ${(i + 1) * segmentSize}deg`
    )
    .join(', ');

  return (
    <div
      className={`rounded-full border-white/50 shadow-lg ${sizeClasses[size]}`}
      style={{
        background: `conic-gradient(from 0deg, ${gradientStops})`,
      }}
    />
  );
}
