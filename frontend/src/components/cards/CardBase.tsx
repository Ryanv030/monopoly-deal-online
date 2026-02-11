interface CardBaseProps {
  children: React.ReactNode;
  onClick?: () => void;
  selected?: boolean;
  small?: boolean;
  className?: string;
}

export default function CardBase({
  children,
  onClick,
  selected = false,
  small = false,
  className = '',
}: CardBaseProps) {
  const sizeClasses = small
    ? 'w-16 h-[89px]' // Maintains 2.5:3.5 ratio
    : 'w-24 h-[134px]';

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
      {!small && <div className="card-border-frame" />}
      {children}
    </div>
  );
}
