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
export function GameLog({ log, names }: { log: string[]; names: string[] }) {
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const atBottom = useRef(true);

  useEffect(() => {
    const el = list.current;
    if (el && atBottom.current) el.scrollTop = el.scrollHeight;
  }, [log.length, open]);

  const onScroll = () => {
    const el = list.current;
    if (el) atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
  };

  return (
    <section className={`rt-log ui-pane ${open ? 'is-open' : ''}`} aria-label="Game log">
      <div className="rt-log-head">
        <p className="ui-eyebrow">Game log</p>
        <button type="button" className="rt-log-toggle" onClick={() => setOpen(o => !o)} aria-expanded={open}>
          {open ? 'Smaller' : 'Bigger'}
        </button>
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
