import CardBase from './CardBase';
import type { CardSize } from './CardBase';

const W = 128, H = 184, DW = 36, DH = 46;

/** Emerald argyle with a dotted brass lattice, matching the Figma Card/Back. */
function Argyle() {
  const cx0 = W / 2, cy0 = H / 2, m = DH / DW;
  const diamonds: string[] = [];
  const dots: [number, number][] = [];
  for (let j = -3; j <= 3; j++)
    for (let i = -3; i <= 3; i++) {
      const cx = cx0 + i * DW, cy = cy0 + j * DH;
      diamonds.push(`${cx},${cy - DH / 2} ${cx + DW / 2},${cy} ${cx},${cy + DH / 2} ${cx - DW / 2},${cy}`);
      dots.push([cx + DW / 2, cy]);
    }
  let lattice = '';
  for (let k = -8; k <= 8; k++) {
    const x = cx0 + (k * DW) / 2;
    lattice += `M${x - cy0 / m} 0L${x + (H - cy0) / m} ${H}M${x + cy0 / m} 0L${x - (H - cy0) / m} ${H}`;
  }
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="absolute inset-0" aria-hidden="true">
      <rect width={W} height={H} style={{ fill: 'var(--brand-9)' }} />
      {diamonds.map(p => <polygon key={p} points={p} style={{ fill: 'var(--brand-10)' }} />)}
      <path d={lattice} fill="none" strokeWidth={0.8} strokeDasharray="2 3" style={{ stroke: 'var(--accent-9)' }} />
      {dots.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={1.6} style={{ fill: 'var(--accent-9)' }} />)}
      <rect x={6} y={6} width={W - 12} height={H - 12} rx={5} fill="none" strokeWidth={1} style={{ stroke: 'var(--accent-9)' }} />
    </svg>
  );
}

const Diamond = () => <span className="w-[5px] h-[5px] rotate-45 shrink-0 bg-[var(--accent-9)]" />;

/** Draw pile and opponents' hands. */
export default function CardBack({ size = 'small' }: { size?: CardSize }) {
  return (
    <CardBase size={size} label="Face-down card">
      <div className="p-[6px] flex-1 flex">
        <div className="relative flex-1 rounded-[8px] overflow-hidden flex items-center justify-center">
          <Argyle />
          <div className="relative rotate-[8deg] flex items-center gap-[8px] px-[12px] py-[9px] rounded-[6px] bg-[var(--card-face)] border-[1.5px] border-[var(--accent-9)] shadow-[0_2px_4px_rgba(0,0,0,0.25)]">
            <Diamond />
            <span className="text-[17px] font-bold leading-none tracking-[0.16em] text-[var(--brand-11)]">DEAL</span>
            <Diamond />
          </div>
        </div>
      </div>
    </CardBase>
  );
}
