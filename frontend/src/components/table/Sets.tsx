import type { CSSProperties, ReactNode } from 'react';
import Card from '../Card';
import Avatar from '../Avatar';
import CardBack from '../cards/CardBack';
import { Pips } from '../cards/shared/parts';
import type { AnyCard, Player, PropertySet } from '../../../../shared/types';
import { CardType } from '../../../../shared/types';
import { setCards } from './setCards';
import { colorDisplayNames, setVar } from '../../utils/colors';


import type { SetLook } from './setCards';
import { money } from '../../utils/edition';

/** A set as a stack of cards, each one showing its top edge. */
export function SetStack({
  set,
  size,
  step,
  look = 'normal',
  open,
  tag,
  className,
  style,
  onClick,
}: {
  set: PropertySet;
  size: 'tiny' | 'small';
  step: number;
  look?: SetLook;
  open?: boolean;
  tag?: string | null;
  className: string;
  style?: CSSProperties;
  onClick?: () => void;
}) {
  const cards = setCards(set);
  const worth = cards.reduce((sum, c) => sum + c.value, 0);
  const [w, h] = size === 'tiny' ? [64, 89] : [96, 134];
  const label = `${colorDisplayNames[set.color]} set, ${set.properties.length} of ${set.maxSize}${set.isComplete ? ', full' : ''}`;
  const clickable = !!onClick && look !== 'dimmed';
  return (
    <div
      className={`${className} ${look !== 'normal' ? `is-${look}` : ''} ${open ? 'is-open' : ''}`}
      style={{ width: w, height: h + step * (cards.length - 1), ...style }}
      role={clickable ? 'button' : undefined}
      tabIndex={clickable ? 0 : undefined}
      aria-label={label}
      aria-expanded={clickable ? !!open : undefined}
      onClick={clickable ? onClick : undefined}
      onKeyDown={clickable ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick?.(); } } : undefined}
    >
      {cards.map((c, i) => (
        <div key={c.id} className="rt-stack-card" style={{ top: i * step, zIndex: i }}>
          <Card card={c} size={size} activeColor={c.type === CardType.PROPERTY_WILDCARD ? set.color : undefined} />
        </div>
      ))}
      {/* On a small stack the front card's own value reads like the set's total,
          so the front shows the rent it charges and what its cards are worth */}
      {size === 'tiny' && cards.length > 0 && (
        <div
          className="rt-set-face"
          style={{ top: (cards.length - 1) * step + (cards[cards.length - 1].type === CardType.PROPERTY_WILDCARD ? 24 : 30), zIndex: cards.length }}
          title={`Rent ${money(set.rentValue)}. The cards are worth ${money(worth)} if paid away.`}
        >
          <b>{money(set.rentValue)}</b>
          <span className="lbl">rent</span>
          <Pips color={set.color} total={set.maxSize} filled={Math.min(set.properties.length, set.maxSize)} size={4} />
          <span className="worth">worth {money(worth)}</span>
        </div>
      )}
      {size === 'tiny' ? (
        tag && <span className={`rt-set-tag ${set.isComplete ? 'is-full' : ''}`}>{tag}</span>
      ) : (
        <span className={`rt-set-tag ${set.isComplete ? 'is-full' : ''}`} title={`Rent ${money(set.rentValue)}`}>
          {tag ? `${tag} · ` : ''}{tag ? '' : 'Rent '}${set.rentValue}M
        </span>
      )}
    </div>
  );
}

/** An opened set: the cards side by side, with the set's name, progress and rent. */
export function OpenSetPanel({
  set,
  below = true,
  pickable,
  pickedId,
  onPick,
  footer,
  onClose,
}: {
  set: PropertySet;
  below?: boolean;
  /** In pick mode: which cards can be chosen. */
  pickable?: (card: AnyCard) => boolean;
  pickedId?: string | null;
  onPick?: (card: AnyCard) => void;
  footer?: ReactNode;
  onClose: () => void;
}) {
  const cards = setCards(set);
  return (
    <div
      className={`rt-openset ui-pane ${below ? '' : 'from-below'}`}
      role="dialog"
      aria-label={`${colorDisplayNames[set.color]} set`}
      onClick={e => e.stopPropagation()}
    >
      <div className="rt-openset-head">
        <span className="ui-swatch" style={{ background: setVar(set.color) }} />
        <strong>{colorDisplayNames[set.color]}</strong>
        <span>· {set.properties.length} of {set.maxSize}{set.isComplete ? ' · full set' : ''}</span>
        <span className="rent">Rent {money(set.rentValue)}</span>
        <button type="button" className="rt-openset-close" aria-label="Close" onClick={onClose}>×</button>
      </div>
      <div className="rt-openset-cards">
        {cards.map(c => {
          const can = !!pickable?.(c);
          return (
            <div key={c.id} className={can && pickedId !== c.id ? 'pickable' : ''}>
              <Card
                card={c}
                size="small"
                activeColor={c.type === CardType.PROPERTY_WILDCARD ? set.color : undefined}
                selected={pickedId === c.id}
                onClick={can ? () => onPick?.(c) : undefined}
              />
            </div>
          );
        })}
      </div>
      {footer && <div className="rt-openset-foot">{footer}</div>}
    </div>
  );
}

/** One opponent at the rim: a chip with who they are, and their sets below it. */
export function Seat({
  player,
  isTurn,
  deciding,
  openSetId,
  lookOf,
  tagOf,
  onToggleSet,
  panel,
  width,
}: {
  /** The room this seat has across the table. Sets overlap to stay inside it. */
  width: number;
  player: Player;
  isTurn: boolean;
  deciding: boolean;
  openSetId: string | null;
  lookOf: (set: PropertySet) => SetLook;
  tagOf: (set: PropertySet) => string | null;
  onToggleSet: (setId: string) => void;
  panel: ReactNode;
}) {
  const sets = player.propertySets.filter(s => s.properties.length > 0 || s.hasHouse || s.hasHotel);
  const full = sets.filter(s => s.isComplete).length;
  const away = !player.connected;
  const bank = player.bankCards ?? [];
  const bankStep = bank.length > 1 ? Math.min(14, 70 / (bank.length - 1)) : 0;
  const bankW = bank.length ? 64 + bankStep * (bank.length - 1) + 12 : 0;
  const room = Math.max(64, width - bankW);
  const natural = sets.length * 64 + Math.max(0, sets.length - 1) * 6;
  // Too many sets for one row: they overlap like a fan, and a hovered one comes to the front
  const stride = natural <= room || sets.length < 2 ? 70 : Math.max(16, (room - 64) / (sets.length - 1));
  return (
    <div className="rt-seat">
      <HandBacks count={player.handCount} />
      <div
        className={`rt-chip ui-pane ${isTurn ? 'is-turn' : ''} ${away ? 'is-away' : ''}`}
        title={
          typeof player.gamesPlayed === 'number' && player.gamesPlayed > 0
            ? `${player.name} · ${player.gamesWon ?? 0} win${player.gamesWon === 1 ? '' : 's'} in ${player.gamesPlayed} game${player.gamesPlayed === 1 ? '' : 's'}`
            : undefined
        }
      >
        <Avatar name={player.name} avatarUrl={player.avatarUrl} className={`rt-avatar ${away ? 'is-away' : ''}`} />
        <span className="min-w-0">
          <span className="rt-chip-name block">{player.name}</span>
          <span className="rt-chip-sub block">
            {away ? 'Away · ' : ''}{player.handCount} card{player.handCount === 1 ? '' : 's'} · {money(player.bankValue)} · {full} set{full === 1 ? '' : 's'}
          </span>
        </span>
        {deciding ? <span className="ui-badge">Deciding</span> : isTurn ? <span className="ui-badge">Turn</span> : null}
      </div>
      <div className="rt-seat-table">
      <div className={`rt-minisets ${stride < 70 ? 'is-tight' : ''}`}>
        {sets.length === 0 && <span className="rt-noprops">No properties yet</span>}
        {sets.map((set, i) => (
          <SetStack
            key={set.id}
            set={set}
            size="tiny"
            step={14}
            className="rt-miniset"
            style={{ marginLeft: i === 0 ? 0 : stride - 64, zIndex: openSetId === set.id ? 30 : i + 1 }}
            look={lookOf(set)}
            tag={tagOf(set)}
            open={openSetId === set.id}
            onClick={() => onToggleSet(set.id)}
          />
        ))}
      </div>
      {bank.length > 0 && <MiniBank cards={bank} total={player.bankValue} />}
      </div>
      {panel}
    </div>
  );
}

const BACK_SCALE = 0.36;
const BACK_W = 96 * BACK_SCALE;

/** An opponent's hand as card backs fanned above their name, one per card. */
function HandBacks({ count }: { count: number }) {
  if (count === 0) return null;
  const mid = (count - 1) / 2;
  const angle = count > 1 ? Math.min(7, 42 / (count - 1)) : 0;
  const step = count > 1 ? Math.min(16, 130 / (count - 1)) : 0;
  return (
    <div className="rt-backs" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => {
        const d = i - mid;
        return (
          <div
            key={i}
            className="rt-back"
            style={{
              left: `calc(50% + ${d * step - BACK_W / 2}px)`,
              top: 2 * d * d * (angle / 7) ** 2,
              transform: `rotate(${d * angle}deg)`,
            }}
          >
            <div style={{ transform: `scale(${BACK_SCALE})`, transformOrigin: '0 0' }}>
              <CardBack size="small" />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** An opponent's bank, face up as it is on a real table. */
function MiniBank({ cards, total }: { cards: AnyCard[]; total: number }) {
  const step = cards.length > 1 ? Math.min(14, 70 / (cards.length - 1)) : 0; // keep in step with bankW in Seat
  return (
    <div className="rt-minibank" title={`Bank: ${cards.map(c => `${money(c.value)}`).join(', ')}`}>
      <span className="rt-minibank-head">Bank <b>{money(total)}</b></span>
      <div className="rt-minibank-fan" style={{ width: 64 + step * (cards.length - 1) }}>
        {cards.map((c, i) => (
          <div key={c.id} style={{ left: i * step, zIndex: i }}>
            <Card card={c} size="tiny" />
          </div>
        ))}
      </div>
    </div>
  );
}
