import type { ReactNode } from 'react';
import type { PropertyColor } from '../../../../../shared/types';
import { setVar, setInkVar } from '../../../utils/colors';

/** Bank value in millions. Top-left on every face except money. */
export function Coin({ value }: { value: number }) {
  return <div className="card-coin">{value}M</div>;
}

export function Footer({ children }: { children: ReactNode }) {
  return <div className="card-footer">{children}</div>;
}

/** Full-width colour band at the top of property cards. */
export function Band({ color, label, dim = false }: { color: PropertyColor; label?: string; dim?: boolean }) {
  return (
    <div
      className="card-band"
      style={{ background: setVar(color), color: setInkVar(color), opacity: dim ? 0.4 : 1 }}
    >
      {label && <span className="card-label">{label}</span>}
    </div>
  );
}

/** Set-size pips: one per card in the set, filled up to `filled`. */
export function Pips({ color, total, filled, size = 6 }: { color: PropertyColor; total: number; filled: number; size?: number }) {
  return (
    <span className="flex items-center" style={{ gap: size / 2 }}>
      {Array.from({ length: total }).map((_, i) => (
        <span
          key={i}
          className="rounded-full shrink-0"
          style={{
            width: size,
            height: size,
            background: i < filled ? setVar(color) : 'var(--card-face)',
            boxShadow: `inset 0 0 0 1px ${setVar(color)}`,
          }}
        />
      ))}
    </span>
  );
}

/**
 * Donut split into set colours. Two colours sit left and right; more start
 * at the top and run clockwise.
 */
export function ColourRing({ colors, size = 76, stroke = 12, children }: { colors: PropertyColor[]; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const gap = colors.length > 1 ? 2 : 0;
  const seg = c / colors.length;
  const start = colors.length === 2 ? 90 : -90;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: `rotate(${start}deg)` }} aria-hidden="true">
        {colors.map((col, i) => (
          <circle
            key={col}
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            strokeWidth={stroke}
            strokeDasharray={`${seg - gap} ${c - seg + gap}`}
            strokeDashoffset={-(i * seg + gap / 2)}
            style={{ stroke: setVar(col) }}
          />
        ))}
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}
