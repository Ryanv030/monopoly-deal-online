import type { ReactNode } from 'react';
import type { TurnPlay } from '../../store/gameStore';

const LOG_LINES_SHOWN = 6;

export function GameLog({ log }: { log: string[] }) {
  const shown = log.slice(-LOG_LINES_SHOWN);
  return (
    <section className="rt-log ui-pane" aria-label="Game log">
      <p className="ui-eyebrow">Game log</p>
      {shown.length === 0 ? (
        <ul><li>Nothing yet</li></ul>
      ) : (
        <ul aria-live="polite">
          {shown.map((line, i) => (
            <li key={`${log.length - shown.length + i}-${line}`} className={i === shown.length - 1 ? 'last' : ''}>{line}</li>
          ))}
        </ul>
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
