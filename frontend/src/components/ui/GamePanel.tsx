import type { ReactNode } from 'react';

interface GamePanelProps {
  children: ReactNode;
  title?: string;
  variant?: 'default' | 'highlight' | 'player';
  className?: string;
}

const variantClasses = {
  default: 'game-panel',
  highlight: 'game-panel game-panel-highlight',
  player: 'game-panel game-panel-player',
};

export default function GamePanel({
  children,
  title,
  variant = 'default',
  className = '',
}: GamePanelProps) {
  return (
    <div className={`${variantClasses[variant]} ${className}`}>
      {title && (
        <h3 className="font-display text-retro-gold text-lg mb-3 flex items-center gap-2 section-header-retro">
          {title}
        </h3>
      )}
      {children}
    </div>
  );
}
