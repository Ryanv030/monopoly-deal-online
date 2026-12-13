import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { AnyCard, PlayerGameView, PropertySet } from '../../../../shared/types';
import { CardType } from '../../../../shared/types';
import { colorDisplayNames, setInkVar, setVar } from '../../utils/colors';
import { money } from '../../utils/edition';
import { ACTION_NAMES } from '../../utils/playLabel';
import Avatar from '../Avatar';
import Card from '../Card';
import CardBack from '../cards/CardBack';
import type { SetLook } from './setCards';

interface Props {
  game: PlayerGameView;
  me: string;
  promptId?: string;
  hand: AnyCard[];
  active: AnyCard | null;
  canSelect: boolean;
  onSelect: (card: AnyCard) => void;
  onMove: (cardId: string, toCardId: string) => void;
  lookOf: (set: PropertySet, mine: boolean) => SetLook;
  onOpen: (ownerId: string, setId: string) => void;
  panel: ReactNode;
  closePanel: () => void;
  score: ReactNode;
  status: ReactNode;
  history: ReactNode;
  latest?: string;
  controls: ReactNode;
  picking: 'mine' | 'theirs' | null;
}

function title(card: AnyCard) {
  switch (card.type) {
    case CardType.ACTION: return ACTION_NAMES[card.actionType];
    case CardType.PROPERTY: return card.name;
    case CardType.MONEY: return money(card.value);
    case CardType.PROPERTY_WILDCARD: return 'Wild property';
    case CardType.RENT: return 'Rent';
  }
}

type Sheet = { kind: 'history' } | { kind: 'bank'; id: string } | { kind: 'hand' | 'discard'; id: string };

export default function MobileTable({
  game, me, promptId, hand, active, canSelect, onSelect, onMove, lookOf, onOpen, panel, closePanel,
  score, status, history, latest, controls, picking,
}: Props) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const players = [...game.players.filter(p => p.id !== me), ...game.players.filter(p => p.id === me)];
  const bank = sheet?.kind === 'bank' && players.find(p => p.id === sheet.id);
  const discard = game.discardPileTop;
  const index = sheet?.kind === 'hand' ? hand.findIndex(card => card.id === sheet.id) : -1;
  const preview = sheet?.kind === 'discard' && discard?.id === sheet.id ? discard : hand[index];
  const myTurn = game.currentPlayerId === me;

  // Let the player inspect again while peeking, without restoring a previous overlay.
  useEffect(() => {
    setSheet(null);
  }, [game.winnerId, myTurn, promptId]);

  useEffect(() => {
    if (sheet && sheet.kind !== 'history' && !bank && !preview) setSheet(null);
  }, [sheet, bank, preview]);

  const move = (offset: number) => {
    const other = hand[index + offset];
    if (index !== -1 && other) onMove(hand[index].id, other.id);
  };

  // Bring the relevant half of a swap into view on short screens.
  useEffect(() => {
    if (!picking) return;
    board.current?.querySelector('.mt-set.is-target')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [picking]);

  useEffect(() => {
    if (!sheet) return;
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setSheet(null); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [sheet]);

  return (
    <>
      <div className="mt-board" ref={board}>
        {score}
        {players.map(p => {
          const mine = p.id === me;
          const sets = (mine ? game.myProperties : p.propertySets).filter(s => s.properties.length || s.hasHouse || s.hasHotel);
          const full = new Set(sets.filter(s => s.isComplete).map(s => s.color)).size;
          const deciding = game.pendingActions?.some(a => a.awaitingPlayerId === p.id);
          return (
            <section key={p.id} className={`mt-player ${mine ? 'is-mine' : ''}`} aria-label={mine ? 'Your table' : p.name}>
              {mine && (
                <div className="mt-middle">
                  <div className="rt-pile">
                    <CardBack size="tiny" />
                    <span className="rt-pile-count">{game.drawPileCount}</span>
                  </div>
                  <button type="button" className="mt-last" onClick={() => setSheet({ kind: 'history' })}>
                    <strong>Last move ›</strong>
                    <span>{latest || 'Waiting for the first move'}</span>
                  </button>
                  {discard ? (
                    <button type="button" aria-label="Inspect discard" onClick={() => setSheet({ kind: 'discard', id: discard.id })}>
                      <Card card={discard} size="tiny" />
                    </button>
                  ) : <span className="mt-discard">Discard</span>}
                </div>
              )}
              <div className="mt-person">
                <Avatar name={p.name} avatarUrl={p.avatarUrl} className={`rt-avatar ${p.connected ? '' : 'is-away'}`} />
                <div>
                  <strong>{mine ? 'You' : p.name}</strong>
                  <small>{!p.connected ? 'Away · ' : deciding ? 'Deciding · ' : ''}{p.handCount} cards · {full}/3 sets</small>
                </div>
                <button type="button" className="mt-bank" onClick={() => setSheet({ kind: 'bank', id: p.id })}>Bank <b>{money(p.bankValue)}</b></button>
              </div>
              <div className="mt-sets">
                {!sets.length && <span className="mt-empty">{mine ? 'Your properties go here' : 'No properties yet'}</span>}
                {sets.map(s => {
                  const look = lookOf(s, mine);
                  return (
                    <button type="button" key={s.id} className={`mt-set is-${look}`} disabled={look === 'dimmed'}
                      onClick={() => onOpen(p.id, s.id)} aria-label={`${colorDisplayNames[s.color]} set, ${s.properties.length} of ${s.maxSize}, rent ${money(s.rentValue)}`}>
                      <strong style={{ background: setVar(s.color), color: setInkVar(s.color) }}>{colorDisplayNames[s.color]}</strong>
                      <span>{s.isComplete ? '✓ Full' : `${s.properties.length}/${s.maxSize}`}</span>
                      <small>Rent {money(s.rentValue)}</small>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      <div className="mt-dock">
        {status}
        <div className="mt-hand-head">
          <strong>{active ? title(active) : `Your hand · ${hand.length}`}</strong>
          {active && <button type="button" onClick={() => setSheet({ kind: 'hand', id: active.id })}>Inspect</button>}
          <button type="button" className="mt-log-button" onClick={() => setSheet({ kind: 'history' })}>Game log · {game.drawPileCount} left</button>
        </div>
        <div className="mt-hand" aria-label="Your hand">
          {hand.length === 0 && <span className="mt-empty">No cards in hand</span>}
          {hand.map(c => (
            <button type="button" key={c.id} aria-label={title(c)} aria-pressed={active?.id === c.id}
              onClick={e => {
                if (!canSelect) return setSheet({ kind: 'hand', id: c.id });
                e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
                onSelect(c);
              }}>
              <Card card={c} size="small" selected={active?.id === c.id} />
            </button>
          ))}
        </div>
        {controls}
      </div>

      {panel && <div className="ui-backdrop" onClick={closePanel}>{panel}</div>}
      {sheet && (
        <div className="ui-backdrop" onClick={() => setSheet(null)}>
          <div className="ui-dialog ui-pane mt-sheet" role="dialog" aria-modal="true" aria-labelledby="mt-title" onClick={e => e.stopPropagation()}>
            <div className="mt-sheet-head">
              <h3 id="mt-title">{bank ? `${bank.name} · ${money(bank.bankValue)}` : preview ? title(preview) : 'Table activity'}</h3>
              <button type="button" className="ui-btn ui-btn-secondary" onClick={() => setSheet(null)}>Close</button>
            </div>
            {sheet.kind === 'history' && <>
              <p>Deck · {game.drawPileCount} left</p>
              <p>Discard · {discard
                ? <button type="button" className="underline" onClick={() => setSheet({ kind: 'discard', id: discard.id })}>{title(discard)}</button>
                : 'Empty'}</p>
              {history}
            </>}
            {preview && <div className="mt-preview"><Card card={preview} /></div>}
            {index >= 0 && hand.length > 1 && (
              <div className="mt-order">
                <button type="button" className="ui-btn ui-btn-secondary" disabled={index === 0} onClick={() => move(-1)}>Move left</button>
                <span aria-live="polite">{index + 1}/{hand.length}</span>
                <button type="button" className="ui-btn ui-btn-secondary" disabled={index === hand.length - 1} onClick={() => move(1)}>Move right</button>
              </div>
            )}
            {bank && <div className="mt-cash">
              {bank.bankCards.map(c => <Card key={c.id} card={c} size="small" />)}
              {!bank.bankCards.length && <p>Nothing banked yet.</p>}
            </div>}
          </div>
        </div>
      )}
    </>
  );
}
