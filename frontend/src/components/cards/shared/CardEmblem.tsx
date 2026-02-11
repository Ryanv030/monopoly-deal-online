interface CardEmblemProps {
  icon: string;
  size?: 'sm' | 'md' | 'lg';
}

const sizeClasses = {
  sm: 'w-8 h-8 text-base',
  md: 'w-12 h-12 text-xl',
  lg: 'w-16 h-16 text-3xl',
};

export default function CardEmblem({ icon, size = 'md' }: CardEmblemProps) {
  return (
    <div className={`card-emblem ${sizeClasses[size]}`}>
      <span>{icon}</span>
    </div>
  );
}
