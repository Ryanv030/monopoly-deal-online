import type { CSSProperties, ReactNode } from 'react';
import Card from '../Card';
import { colorDisplayNames } from '../../utils/colors';
import type { Scene, TableCard } from './sceneData';
import { money } from '../../utils/edition';

const SMALL_W = 96;

/** A real card at the width the scene needs (cards are drawn at 96 and scaled). */
export function StageCard({ tc, w = SMALL_W, className = '', style }: { tc: TableCard; w?: number; className?: string; style?: CSSProperties }) {
  return (
    <div className={`cf-card ${className}`} style={{ width: w, height: Math.round((w * 134) / 96), ...style }}>
      <div style={{ transform: `scale(${w / SMALL_W})` }}>
        <Card card={tc.card} size="small" activeColor={tc.activeColor} />
      </div>
    </div>
  );
}

function star(n: number, rOut: number, rIn: number) {
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? rOut : rIn;
    const a = (Math.PI * i) / n - Math.PI / 2;
    pts.push(`${(80 + r * Math.cos(a)).toFixed(1)},${(80 + r * Math.sin(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}
const BACK_STAR = star(12, 80, 56);
const FRONT_STAR = star(14, 64, 50);

/** The end burst: a spinning yellow star behind a role-coloured one. */
function Burst({ text, size = 21, style }: { text: string; size?: number; style?: CSSProperties }) {
  return (
    <div className="cf-burst" style={{ '--bs': `${size}px`, ...style } as CSSProperties} aria-hidden="true">
      <svg className="back" viewBox="0 0 160 160"><polygon points={BACK_STAR} style={{ fill: 'var(--set-yellow)' }} /></svg>
      <svg viewBox="0 0 160 160"><polygon points={FRONT_STAR} style={{ fill: 'var(--star)' }} /></svg>
      <b>{text}</b>
    </div>
  );
}

const Puff = ({ left, top, d }: { left: number; top: number; d: number }) => (
  <span className="cf-puff" style={{ left, top, '--d': d } as CSSProperties} />
);

/** A card that grows arms and legs and runs off. */
function Walker({ tc, left, top, run, rest }: { tc: TableCard; left: number; top: number; run: string; rest: number }) {
  return (
    <div className="cf-walker" style={{ left, top, '--run': run, '--rest': `${rest}deg` } as CSSProperties}>
      <div className="cf-tilt"><div className="cf-bob">
        <div className="cf-limbs"><div className="cf-arm l" /><div className="cf-arm r" /><div className="cf-leg back" /><div className="cf-leg front" /></div>
        <StageCard tc={tc} className="cf-body" />
        <div className="cf-lines"><i /><i /><i /></div>
      </div></div>
    </div>
  );
}

const Hand = () => (
  <svg className="cf-hand" viewBox="0 0 44 200" aria-hidden="true">
    <rect x="12" y="0" width="20" height="160" style={{ fill: 'var(--violet-light-11)' }} />
    <rect x="9" y="150" width="26" height="12" rx="4" style={{ fill: 'var(--violet-light-12)' }} />
    <ellipse cx="7" cy="171" rx="5.5" ry="9" transform="rotate(-20 7 171)" strokeWidth="2" style={{ fill: 'var(--violet-light-1)', stroke: 'var(--violet-light-12)' }} />
    <ellipse cx="22" cy="177" rx="16" ry="14" strokeWidth="2" style={{ fill: 'var(--violet-light-1)', stroke: 'var(--violet-light-12)' }} />
    <path d="M14 184 q2 6 0 11 M22 186 q2 6 0 11 M30 184 q2 6 0 11" strokeWidth="1.8" fill="none" strokeLinecap="round" style={{ stroke: 'var(--violet-light-12)' }} />
  </svg>
);

const Bolt = () => (
  <svg className="cf-bolt" viewBox="0 0 54 80" aria-hidden="true">
    <polygon points="30,0 6,44 24,44 16,80 48,30 30,30 40,0" strokeWidth="2.5" strokeLinejoin="round" style={{ fill: 'var(--set-yellow)', stroke: 'var(--brass-light-10)' }} />
  </svg>
);

function spiralPath(phase: number) {
  const pts: string[] = [];
  for (let i = 0; i <= 180; i++) {
    const t = (i / 180) * 3 * 2 * Math.PI;
    const r = 4 + (76 * i) / 180;
    pts.push(`${(85 + r * Math.cos(t + phase)).toFixed(1)} ${(85 + r * Math.sin(t + phase)).toFixed(1)}`);
  }
  return 'M' + pts.join(' L');
}
const SPIRAL_A = spiralPath(0);
const SPIRAL_B = spiralPath(Math.PI);

const Swirl = () => (
  <svg className="cf-swirl" viewBox="0 0 170 170" aria-hidden="true">
    <path d={SPIRAL_A} fill="none" strokeWidth="3" strokeLinecap="round" opacity=".55" style={{ stroke: 'var(--violet-light-9)' }} />
    <path d={SPIRAL_B} fill="none" strokeWidth="2.5" strokeLinecap="round" opacity=".6" style={{ stroke: 'var(--violet-light-7)' }} />
  </svg>
);

function Bill({ amount }: { amount: number }) {
  const pts = ['M2 2', 'L74 2', 'L74 88'];
  let x = 74;
  let down = true;
  while (x > 2) {
    x -= 6;
    pts.push(`L${Math.max(x, 2)} ${down ? 96 : 88}`);
    down = !down;
  }
  pts.push('Z');
  return (
    <svg viewBox="0 0 76 100" aria-hidden="true">
      <path d={pts.join(' ')} strokeWidth="2" strokeLinejoin="round" style={{ fill: 'var(--white)', stroke: 'var(--coral-light-7)' }} />
      <rect x="14" y="13" width="30" height="4" rx="2" style={{ fill: 'var(--coral-light-5)' }} />
      <rect x="14" y="21" width="20" height="4" rx="2" style={{ fill: 'var(--coral-light-5)' }} />
      <text x="38" y="56" textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight="800" fontSize="22" style={{ fill: 'var(--coral-light-11)' }}>{money(amount)}</text>
      <line x1="12" y1="66" x2="64" y2="66" strokeWidth="2" strokeDasharray="4 3" style={{ stroke: 'var(--coral-light-7)' }} />
      <rect x="20" y="73" width="36" height="4" rx="2" style={{ fill: 'var(--coral-light-5)' }} />
    </svg>
  );
}

const Plane = () => (
  <svg className="cf-plane" viewBox="0 0 80 52" aria-hidden="true">
    <polygon points="2,26 78,2 36,32" strokeWidth="2" strokeLinejoin="round" style={{ fill: 'var(--white)', stroke: 'var(--coral-light-9)' }} />
    <polygon points="36,32 78,2 46,50" strokeWidth="2" strokeLinejoin="round" style={{ fill: 'var(--coral-light-4)', stroke: 'var(--coral-light-9)' }} />
  </svg>
);

const Balloon = ({ color }: { color: string }) => (
  <svg viewBox="0 0 44 92" aria-hidden="true">
    <ellipse cx="22" cy="24" rx="19" ry="23" style={{ fill: color }} />
    <ellipse cx="14" cy="15" rx="5" ry="8" fill="#fff" opacity=".45" />
    <polygon points="18,46 26,46 22,52" style={{ fill: color }} />
    <path d="M22 52 C 15 63, 29 74, 22 92" strokeWidth="1.4" fill="none" style={{ stroke: 'var(--coral-light-11)' }} />
  </svg>
);
const BALLOON_COLORS = ['var(--set-pink)', 'var(--set-blue)', 'var(--set-orange)', 'var(--set-green)'];

const CONFETTI_COLORS = ['var(--set-orange)', 'var(--set-pink)', 'var(--set-yellow)', 'var(--set-green)', 'var(--set-blue)', 'var(--set-light-blue)', 'var(--set-red)'];
const CONFETTI = Array.from({ length: 22 }, (_, i) => {
  const a = (i / 22) * 2 * Math.PI + 0.3 * Math.sin(i * 7.1);
  const r = 70 + ((i * 37) % 60);
  return {
    '--c': CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    '--dx': `${Math.round(r * Math.cos(a))}px`,
    '--dy': `${Math.round(r * Math.sin(a) * 0.8 + 30)}px`,
    '--r': `${((i * 83) % 540) - 270}deg`,
  } as CSSProperties;
});

/** Spread n things down the stage: -1 at the top, 1 at the bottom. */
const spread = (n: number) => Array.from({ length: n }, (_, i) => (n === 1 ? 0 : (i / (n - 1)) * 2 - 1));

/** The animated stage for one scene. */
export function Stage({ scene }: { scene: Scene }): ReactNode {
  const act = <StageCard tc={{ card: scene.action }} className="cf-act" />;

  switch (scene.kind) {
    case 'sly':
      return (
        <div className="cf-stage">
          <div className="cf-steps"><i /><i /><i /><i /><i /></div>
          {act}
          <Walker tc={scene.target} left={182} top={30} run="cf-runL" rest={6} />
          <Puff left={236} top={176} d={1.22} /><Puff left={176} top={176} d={1.45} /><Puff left={112} top={176} d={1.66} /><Puff left={48} top={176} d={1.86} />
          <div className="cf-from">from {scene.fromName}</div>
          <Burst text="Swiped!" />
        </div>
      );

    case 'fd':
      return (
        <div className="cf-stage">
          {act}
          <div className="cf-carry a" style={{ left: 130, top: 40 }}>
            <Hand />
            <div className="cf-tilt"><StageCard tc={scene.mine} w={78} style={{ transform: 'rotate(-4deg)' }} /></div>
          </div>
          <div className="cf-carry b" style={{ left: 214, top: 44 }}>
            <Hand />
            <div className="cf-tilt"><StageCard tc={scene.theirs} w={78} style={{ transform: 'rotate(5deg)' }} /></div>
          </div>
          <span className="cf-lbl" style={{ left: 150, top: 184 }}>yours</span>
          <span className="cf-lbl" style={{ left: 226, top: 184 }}>{scene.theirName}'s</span>
          <Puff left={206} top={166} d={1.86} /><Puff left={132} top={170} d={1.9} />
          <Burst text="Swapped!" size={15} style={{ left: 184, top: 92, width: 104, height: 104 }} />
        </div>
      );

    case 'db': {
      const spots: [number, number, number, string][] = [[4, 4, -5, 'cf-pullA'], [62, 18, 6, 'cf-pullB'], [34, 34, -2, 'cf-pullC']];
      return (
        <div className="cf-stage">
          {act}
          <Swirl />
          <Bolt />
          <div className="cf-vortex">
            {scene.cards.slice(0, 3).map((tc, i) => (
              <div key={tc.card.id} className="v" style={{ left: spots[i][0], top: spots[i][1], '--pull': spots[i][3] } as CSSProperties}>
                <StageCard tc={tc} w={78} style={{ transform: `rotate(${spots[i][2]}deg)` }} />
              </div>
            ))}
          </div>
          <div className="cf-streaks"><i /><i /><i /></div>
          <div className="cf-from">{scene.against ? 'Your' : `${scene.fromName}'s`} full {colorDisplayNames[scene.setColor].toLowerCase()} set</div>
          <Burst text="Whole set!" size={18} />
        </div>
      );
    }

    case 'dc':
      return (
        <div className="cf-stage lined">
          {act}
          <div className="cf-billw"><Bill amount={scene.amount} /></div>
          <div className="cf-planew"><Plane /></div>
          <Puff left={196} top={44} d={1.42} /><Puff left={250} top={40} d={1.62} /><Puff left={296} top={10} d={1.84} />
          <div className="cf-from">to {scene.toName}</div>
          <Burst text="Billed!" />
        </div>
      );

    case 'rent': {
      const rel = spread(Math.min(scene.payers.length, 4));
      return (
        <div className="cf-stage rings">
          {act}
          <span className="cf-ring" /><span className="cf-ring r2" />
          {rel.map((r, i) => (
            <div
              key={i}
              className="cf-tok"
              style={{
                left: 162 + Math.round(42 * (1 - Math.abs(r))),
                top: 76 + Math.round(r * 36),
                '--gx': '170px',
                '--gy': `${Math.round(r * 114)}px`,
                '--t0': 1.12 + i * 0.06,
              } as CSSProperties}
            >
              <div className="cf-coin">{money(scene.amount)}</div>
            </div>
          ))}
          {rel.map((r, i) => (
            <span key={`l${i}`} className="cf-lbl hide" style={{ right: 12, top: 94 + Math.round(r * 84) }}>{scene.payers[i]}</span>
          ))}
          <Burst text="Rent due!" size={19} />
        </div>
      );
    }

    case 'bday': {
      const n = Math.min(scene.payers.length, 4);
      const step = n > 3 ? 42 : 49;
      return (
        <div className="cf-stage">
          {act}
          <div className="cf-conf">{CONFETTI.map((s, i) => <i key={i} style={s} />)}</div>
          {Array.from({ length: n }, (_, i) => (
            <div
              key={i}
              className="cf-bal"
              style={{
                left: 146 + i * step,
                top: [44, 28, 48, 34][i],
                '--gx': `${40 + i * 30}px`,
                '--gy': `${-250 - (i % 2) * 10}px`,
                '--t0': 1.1 + i * 0.08,
              } as CSSProperties}
            >
              <div className="cf-sway"><Balloon color={BALLOON_COLORS[i]} /><div className="cf-tag">{money(scene.amount)}</div></div>
            </div>
          ))}
          <div className="cf-from">from {n > 1 ? 'everyone' : scene.payers[0]}</div>
          <Burst text="Party!" size={23} />
        </div>
      );
    }

    case 'jsn':
      return (
        <div className="cf-stage">
          {act}
          <div className="cf-whoosh"><i /><i /><i /></div>
          <div className="cf-flick">
            <div className="cf-tilt" style={{ '--rest': '6deg' } as CSSProperties}>
              <StageCard tc={{ card: scene.incoming }} />
              <div className="cf-stamp">NO</div>
            </div>
          </div>
          <Puff left={226} top={150} d={1.5} /><Puff left={276} top={120} d={1.68} />
          <div className="cf-from">from {scene.fromName}</div>
          <Burst text="Nope!" size={22} />
        </div>
      );
  }
}
