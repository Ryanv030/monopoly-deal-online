import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { TurnPlay } from '../../store/gameStore';

const TURN_LINE = /^— (.+)'s turn —$/;

/** A log line with the player names in it picked out. */
function LogLine({ line, names }: { line: string; names: string[] }) {
  if (names.length === 0) return <>{line}</>;
  const parts: ReactNode[] = [];
  const pattern = new RegExp(`(${names.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'g');
  line.split(pattern).forEach((part, i) => {
    parts.push(names.includes(part) ? <b key={i}>{part}</b> : part);
  });
  return <>{parts}</>;
}

/**
 * The whole game so far, newest at the bottom. It follows new lines unless
 * the player has scrolled up to read back. It can be opened out to read more.
 */
const POS_KEY = 'monopoly-deal-log-pos';
const STAGE_W = 1440;
const STAGE_H = 900;
const SIZE = { closed: [262, 200], open: [340, 420] } as const;

function loadPos(): { x: number; y: number } {
  try {
    const raw = localStorage.getItem(POS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // Storage can be blocked; it starts in its usual place
  }
  // Left of the table, clear of the hand and the opponents
  return { x: 24, y: 250 };
}

export function GameLog({ log, names, scale, embedded }: { log: string[]; names: string[]; scale: number; embedded?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(loadPos);
  const list = useRef<HTMLOListElement>(null);
  const atBottom = useRef(true);
  const [w, h] = open ? SIZE.open : SIZE.closed;
  // Kept on the table whatever its size
  const x = Math.min(Math.max(0, pos.x), STAGE_W - w);
  const y = Math.min(Math.max(0, pos.y), STAGE_H - h);

  // Drag it by its title bar
  const startDrag = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    const from = { px: e.clientX, py: e.clientY, x, y };
    let last = { x, y };
    const move = (ev: PointerEvent) => {
      last = {
        x: Math.min(Math.max(0, from.x + (ev.clientX - from.px) / scale), STAGE_W - w),
        y: Math.min(Math.max(0, from.y + (ev.clientY - from.py) / scale), STAGE_H - h),
      };
      setPos(last);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      try {
        localStorage.setItem(POS_KEY, JSON.stringify(last));
      } catch {
        // Not worth failing over
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  useEffect(() => {
    const el = list.current;
    if (el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [log.length, open]);

  const onScroll = () => {
    const el = list.current;
    if (el) atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
  };

  return (
    <section className={`rt-log ui-pane ${open ? 'is-open' : ''}`} aria-label="Game log" style={embedded ? undefined : { left: x, top: y, width: w, height: h }}>
      <div className="rt-log-head" onPointerDown={embedded ? undefined : startDrag} title={embedded ? undefined : "Drag to move"}>
        <p className="ui-eyebrow">Game log</p>
        {!embedded && <button type="button" className="rt-log-toggle" onClick={() => setOpen(o => !o)} aria-expanded={open}>
          {open ? 'Smaller' : 'Bigger'}
        </button>}
      </div>
      {log.length === 0 ? (
        <ol><li>Nothing yet</li></ol>
      ) : (
        <ol ref={list} onScroll={onScroll} aria-live="polite">
          {log.map((line, i) => {
            const turn = TURN_LINE.exec(line);
            if (turn) return <li key={i} className="turn"><span>{turn[1]}'s turn</span></li>;
            return <li key={i} className={i === log.length - 1 ? 'last' : ''}><LogLine line={line} names={names} /></li>;
          })}
        </ol>
      )}
    </section>
  );
}

export type PlayStatus = { kind: 'done' } | { kind: 'waiting'; name: string } | { kind: 'blocked' };

/**
 * This turn: one slot per play, mirroring the pips in the centre. No count
 * text, so it can't disagree with "2 plays left".
 */
export function ThisTurn({ plays, statusOf, slots = 3 }: { plays: TurnPlay[]; statusOf: (play: TurnPlay) => PlayStatus; slots?: number }) {
  const rows: ReactNode[] = [];
  for (let i = 0; i < Math.max(slots, plays.length); i++) {
    const play = plays[i];
    if (!play) {
      rows.push(
        <li key={`open-${i}`} className="open">
          <span className="n">{i + 1}</span>
          <span className="t"><strong>Play {i + 1} · open</strong></span>
        </li>
      );
      continue;
    }
    const status = statusOf(play);
    rows.push(
      <li key={play.cardId}>
        <span className="n">{i + 1}</span>
        <span className="t">
          <strong title={play.title}>{play.title}</strong>
          {play.sub && <span title={play.sub}>{play.sub}</span>}
        </span>
        {status.kind === 'waiting' ? (
          <span className="ui-badge ui-badge-wait" title={`Waiting for ${status.name}`}>Waiting</span>
        ) : status.kind === 'blocked' ? (
          <span className="ui-badge ui-badge-no">Blocked</span>
        ) : (
          <span className="ui-badge ui-badge-done">Done</span>
        )}
      </li>
    );
  }
  return (
    <section className="rt-turn ui-pane" aria-label="This turn">
      <p className="ui-eyebrow">This turn</p>
      <ol>{rows}</ol>
    </section>
  );
}
