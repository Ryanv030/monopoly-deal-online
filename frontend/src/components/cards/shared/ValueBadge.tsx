interface ValueBadgeProps {
  value: number;
  position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
}

const positionClasses = {
  'top-left': 'top-1 left-1',
  'top-right': 'top-1 right-1',
  'bottom-left': 'bottom-1 left-1',
  'bottom-right': 'bottom-1 right-1 rotate-180',
};

export default function ValueBadge({ value, position }: ValueBadgeProps) {
  return (
    <div className={`value-badge ${positionClasses[position]}`}>
      {value}M
    </div>
  );
}
