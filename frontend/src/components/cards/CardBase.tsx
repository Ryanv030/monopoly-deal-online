import type { CSSProperties, ReactNode } from 'react';

import { CARD_DIMENSIONS, FACE_WIDTH } from './shared/cardMeta';
import type { CardSize } from './shared/cardMeta';

export type { CardSize };

interface CardBaseProps {
  children: ReactNode;
  onClick?: () => void;
  selected?: boolean;
  size?: CardSize;
  /**
   * Tiny cards have their own compact layout drawn at 64 x 89 instead of a
   * zoomed-down full face, which would be unreadable at that size.
   */
  compact?: boolean;
  /** Extra classes and styles for the face (background, token overrides). */
  className?: string;
  style?: CSSProperties;
  label?: string;
}

export default function CardBase({
  children,
  onClick,
  selected = false,
  size = 'full',
  compact = false,
  className = '',
  style,
  label,
}: CardBaseProps) {
  const [w, h] = CARD_DIMENSIONS[size];
  const zoom = compact ? 1 : w / FACE_WIDTH;

  return (
    <div
      onClick={onClick}
      aria-label={label}
      role={onClick ? 'button' : undefined}
      className={`card-shell ${onClick ? 'card-shell-interactive' : ''} ${selected ? 'card-shell-selected' : ''}`}
      style={{ width: w, height: h, '--card-zoom': zoom } as CSSProperties}
    >
      <div className={`card-face ${compact ? 'card-face-compact' : ''} ${className}`} style={style}>
        {children}
      </div>
      {selected && (
        <div className={`card-check card-check-${size}`} aria-hidden="true">
          ✓
        </div>
      )}
    </div>
  );
}
