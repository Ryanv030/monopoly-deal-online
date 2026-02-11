export type CardSize = 'tiny' | 'small' | 'full';

interface CardBaseProps {
  children: React.ReactNode;
  onClick?: () => void;
  selected?: boolean;
  size?: CardSize;
  className?: string;
}

const sizeClassMap: Record<CardSize, string> = {
  tiny: 'w-16 h-[89px]',    // 64x89 - opponent areas
  small: 'w-24 h-[134px]',  // 96x134 - bank, property sets
  full: 'w-36 h-[201px]',   // 144x201 - hand cards
};

export default function CardBase({
  children,
  onClick,
  selected = false,
  size = 'full',
  className = '',
}: CardBaseProps) {
  const sizeClasses = sizeClassMap[size];

  return (
    <div
      onClick={onClick}
      className={`
        card-base
        ${sizeClasses}
        ${onClick ? 'cursor-pointer hover:-translate-y-1 hover:scale-[1.02]' : ''}
        ${selected ? 'ring-[3px] ring-retro-gold shadow-glow-gold -translate-y-2 scale-105' : ''}
        ${className}
      `}
    >
      {/* Inner border frame */}
      {size !== 'tiny' && <div className="card-border-frame" />}
      {children}
    </div>
  );
}
