import type { CSSProperties, ReactNode } from 'react';
import { ActionType } from '../../../../../shared/types';
import { ACTION_ROLE, roleVars } from './cardMeta';
import { money } from '../../../utils/edition';

/*
 * Illustrations for the action cards, 128 x 100, matching the Figma
 * Card/Action art. Colours come from the card's action role: classes f3..f11
 * (fill) and s5..s11 (stroke) read --a3..--a12, which the wrapper points at
 * --action-{role}-n. Set colours and brass use their own tokens.
 */

const set = (slug: string): CSSProperties => ({ fill: `var(--set-${slug})` });
const BRASS: CSSProperties = { fill: 'var(--accent-9)', stroke: 'var(--accent-11)' };

const Bg = ({ c = 'f3' }: { c?: string }) => <rect width="128" height="100" className={c} />;

function Dots({ step, r }: { step: number; r: number }) {
  const out: ReactNode[] = [];
  for (let y = 6, row = 0; y < 100; y += step, row++)
    for (let x = 6 + (row % 2 ? step / 2 : 0); x < 128; x += step) out.push(<circle key={`${x}-${y}`} cx={x} cy={y} r={r} className="f5" />);
  return <>{out}</>;
}

function Stripes() {
  let d = '';
  for (let x = -100; x < 140; x += 18) d += `M${x} 100L${x + 100} 0`;
  return <path d={d} className="s5" strokeWidth={7} fill="none" />;
}

function Grid() {
  let d = '';
  for (let x = 4; x < 128; x += 10) d += `M${x} 0V100`;
  for (let y = 5; y < 100; y += 10) d += `M0 ${y}H128`;
  return <path d={d} className="s5" strokeWidth={0.75} fill="none" />;
}

function Rings() {
  const out: ReactNode[] = [];
  for (let r = 14; r < 90; r += 12) out.push(<circle key={r} cx="64" cy="50" r={r} fill="none" className="s5" strokeWidth={2} />);
  return <>{out}</>;
}

function Rays() {
  const out: ReactNode[] = [];
  const n = 18;
  for (let i = 0; i < n; i += 2) {
    const a = (i / n) * 2 * Math.PI, b = ((i + 1) / n) * 2 * Math.PI;
    out.push(<polygon key={i} className="f10" points={`64,50 ${64 + 140 * Math.cos(a)},${50 + 140 * Math.sin(a)} ${64 + 140 * Math.cos(b)},${50 + 140 * Math.sin(b)}`} />);
  }
  return <>{out}</>;
}

/** A little card: white face, optional set-colour band and two text lines. */
function Mini({ x, y, rot, band, edge = 's7', w = 34, h = 48 }: { x: number; y: number; rot: number; band?: string; edge?: string; w?: number; h?: number }) {
  return (
    <g transform={`rotate(${rot} ${x + w / 2} ${y + h / 2})`}>
      <rect x={x} y={y} width={w} height={h} rx={4} className={`fface ${edge}`} strokeWidth={1.2} />
      {band && (
        <>
          <path d={`M${x + 4} ${y}H${x + w - 4}A4 4 0 0 1 ${x + w} ${y + 4}V${y + 12}H${x}V${y + 4}A4 4 0 0 1 ${x + 4} ${y}Z`} style={set(band)} />
          <rect x={x + 5} y={y + 18} width={w - 14} height={2.5} rx={1} className="fedge" />
          <rect x={x + 5} y={y + 24} width={w - 20} height={2.5} rx={1} className="fedge" />
        </>
      )}
    </g>
  );
}

const Arrow = ({ d }: { d: string }) => (
  <path d={d} fill="none" className="s11" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
);

/** Big number laid over the art, in the role's darkest text step. */
const Over = ({ text, size, x, y }: { text: string; size: number; x: number; y: number }) => (
  <text x={x} y={y} className="f11" fontSize={size} fontWeight={700} letterSpacing={`${-0.02 * size}`} textAnchor="middle" dominantBaseline="central">
    {text}
  </text>
);

const CONFETTI: [number, number, string, number][] = [
  [14, 14, 'orange', 20], [30, 72, 'blue', -30], [100, 18, 'pink', 40], [108, 70, 'yellow', -15], [20, 44, 'brass', 60],
  [90, 44, 'light-blue', 10], [50, 12, 'red', -45], [78, 86, 'green', 25], [116, 44, 'a9', 0], [8, 86, 'a11', 30],
];
const confettiFill = (c: string): CSSProperties => (c === 'brass' ? { fill: 'var(--accent-9)' } : c.startsWith('a') ? { fill: `var(--${c})` } : set(c));

function Art({ type }: { type: ActionType }) {
  switch (type) {
    case ActionType.PASS_GO:
      return (<><Bg /><Stripes /><Mini x={28} y={26} rot={-12} w={36} h={50} /><Mini x={60} y={22} rot={8} edge="s9" w={36} h={50} /><Over text="+2" size={22} x={78} y={50} /></>);
    case ActionType.SLY_DEAL:
      return (<><Bg /><Dots step={12} r={2.2} /><Mini x={78} y={22} rot={10} band="orange" />
        <path d="M74 60C56 80 30 76 20 54" fill="none" className="s11" strokeWidth={2.5} strokeDasharray="4 4" strokeLinecap="round" />
        <Arrow d="M13 60L19 51L28 56" /></>);
    case ActionType.FORCE_DEAL:
      return (<><Bg /><polygon points="0,100 128,0 128,100" className="f5" /><Mini x={16} y={28} rot={-8} band="green" /><Mini x={78} y={28} rot={8} band="pink" />
        <Arrow d="M46 22C56 8 72 8 82 20" /><Arrow d="M76 19L83 21L84 13" /><Arrow d="M82 82C72 94 56 94 46 82" /><Arrow d="M52 83L45 81L44 89" /></>);
    case ActionType.DEAL_BREAKER:
      return (<><Bg c="f9" /><Rays /><Mini x={34} y={30} rot={-14} band="blue" edge="s11" /><Mini x={46} y={25} rot={0} band="blue" edge="s11" /><Mini x={58} y={30} rot={14} band="blue" edge="s11" />
        <path d="M104 8L86 42H98L90 70L114 32H102Z" style={BRASS} strokeWidth={1.2} strokeLinejoin="round" /></>);
    case ActionType.JUST_SAY_NO:
      return (<><Bg /><Dots step={16} r={1.6} />
        <g transform="rotate(-10 64 50)" fill="none" className="s9">
          <rect x="20" y="25" width="88" height="50" rx="10" strokeWidth={3} />
          <rect x="25.5" y="30.5" width="77" height="39" rx="7" strokeWidth={1.2} />
          <path d="M42 64V36L58 64V36" strokeWidth={5.5} strokeLinejoin="round" strokeLinecap="round" />
          <circle cx="80" cy="50" r="12.5" strokeWidth={5.5} />
        </g></>);
    case ActionType.DEBT_COLLECTOR: {
      let lines = '';
      for (let y = 8; y < 100; y += 10) lines += `M0 ${y}H128`;
      return (<><Bg /><path d={lines} className="s5" strokeWidth={1} fill="none" />
        <path d="M40 10H88V84L84 88L80 84L76 88L72 84L68 88L64 84L60 88L56 84L52 88L48 84L44 88L40 84Z" className="fface s7" strokeWidth={1.2} strokeLinejoin="round" />
        <rect x="47" y="18" width="26" height="3" rx="1.5" className="f5" /><rect x="47" y="25" width="18" height="3" rx="1.5" className="f5" />
        <path d="M46 62H82" className="s7" strokeWidth={1} strokeDasharray="3 3" fill="none" /><rect x="47" y="69" width="34" height="3" rx="1.5" className="f5" />
        <Over text={money(5)} size={17} x={64} y={44} /></>);
    }
    case ActionType.ITS_MY_BIRTHDAY:
      return (<><Bg />
        {CONFETTI.map(([x, y, c, r]) => <rect key={`${x}-${y}`} x={x} y={y} width="7" height="4" rx="1" style={confettiFill(c)} transform={`rotate(${r} ${x + 3.5} ${y + 2})`} />)}
        {([[40, 28, 'yellow'], [96, 30, 'green'], [64, 92, 'pink'], [24, 60, 'a7']] as const).map(([x, y, c]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2.5" style={confettiFill(c)} />)}
        <rect x="44" y="48" width="40" height="36" rx="2" className="f9" /><rect x="40" y="40" width="48" height="12" rx="2" className="f11" />
        <rect x="61" y="40" width="6" height="44" className="fface" />
        <path d="M64 40C55 28 46 35 64 40C82 35 73 28 64 40Z" fill="none" className="s11" strokeWidth={2.5} strokeLinejoin="round" /></>);
    case ActionType.DOUBLE_THE_RENT:
      return (<><Bg /><Rings /><Over text="×2" size={40} x={64} y={50} /></>);
    case ActionType.HOUSE:
      return (<><Bg /><Grid /><polygon points="32,52 64,26 96,52" className="f11" /><rect x="40" y="50" width="48" height="34" className="f9" />
        <rect x="58" y="64" width="12" height="20" rx="1" className="fface" /><rect x="46" y="57" width="8" height="8" rx="1" className="fface" /><rect x="74" y="57" width="8" height="8" rx="1" className="fface" />
        <Over text={`+${money(3)}`} size={12} x={108} y={14} /></>);
    case ActionType.HOTEL: {
      const windows: ReactNode[] = [];
      for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) windows.push(<rect key={`${i}-${j}`} x={50 + i * 11} y={24 + j * 10} width="6" height="6" rx="1" className="fface" />);
      return (<><Bg /><Grid /><rect x="44" y="16" width="40" height="72" className="f9" /><rect x="40" y="10" width="48" height="8" rx="2" className="f11" />
        {windows}<rect x="58" y="76" width="12" height="12" rx="1" className="fface" /><Over text={`+${money(4)}`} size={12} x={108} y={14} /></>);
    }
    default:
      return <Bg />;
  }
}

export default function ActionArt({ type, width = 128 }: { type: ActionType; width?: number }) {
  const role = ACTION_ROLE[type] ?? 'draw';
  return (
    <svg className="action-art" width={width} height={(width * 100) / 128} viewBox="0 0 128 100" style={roleVars(role)} aria-hidden="true">
      <Art type={type} />
    </svg>
  );
}
