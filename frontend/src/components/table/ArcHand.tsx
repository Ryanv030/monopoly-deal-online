import { useCallback, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { useDrop } from 'react-dnd';
import type { AnyCard } from '../../../../shared/types';
import Card from '../Card';
import DraggableCard from '../DraggableCard';
import { DndItemTypes } from '../../dnd/constants';
import type { DragItem } from '../../dnd/constants';

interface ArcHandProps {
  hand: AnyCard[];
  selectedId: string | null;
  /** No clicks or drags: a steal is being picked or is waiting on an answer. */
  locked: boolean;
  /** Off between turns: the cards still lift so they can be read. */
  clickable: boolean;
  /** Clicking a card discards it. */
  discarding: boolean;
  onCardClick: (card: AnyCard) => void;
  /** A card was dropped on another one in the hand: move it there. */
  onMove: (cardId: string, toCardId: string) => void;
}

const CARD_W = 144;
const WIDTH = 880;
const LIFT = 64;
const NUDGE = 16;

/** One place in the fan. Dropping a hand card on it moves that card here. */
function Slot({
  card,
  index,
  indexOf,
  className,
  style,
  onMove,
  hoverProps,
  children,
}: {
  card: AnyCard;
  index: number;
  indexOf: (id: string) => number;
  className: string;
  style: CSSProperties;
  onMove: (cardId: string, toCardId: string) => void;
  hoverProps: Record<string, () => void>;
  children: ReactNode;
}) {
  const [{ side }, dropConnector] = useDrop<DragItem, void, { side: 'before' | 'after' | null }>(() => ({
    accept: DndItemTypes.HAND_CARD,
    canDrop: item => item.card.id !== card.id,
    drop: item => onMove(item.card.id, card.id),
    collect: monitor => {
      const item = monitor.getItem<DragItem | null>();
      if (!monitor.isOver() || !item || item.card.id === card.id) return { side: null };
      return { side: indexOf(item.card.id) < index ? 'after' : 'before' };
    },
  }), [card.id, index, indexOf, onMove]);

  const ref = useCallback((node: HTMLDivElement | null) => { dropConnector(node); }, [dropConnector]);

  return (
    <div ref={ref} className={`${className} ${side ? `is-drop-${side}` : ''}`} style={style} {...hoverProps}>
      {children}
    </div>
  );
}

/**
 * The hand as a fan along an arc (Figma Proto/Hand 26:5174). A hovered card
 * rises 64px, loses half its tilt and comes to the front; its neighbours
 * shift 16px out of the way. Cards can be dragged onto each other to
 * reorder the hand, at any time, as well as onto the table on a turn.
 */
export default function ArcHand({ hand, selectedId, locked, clickable, discarding, onCardClick, onMove }: ArcHandProps) {
  const [hovered, setHovered] = useState<string | null>(null);
  const n = hand.length;
  const mid = (n - 1) / 2;
  const angle = n > 1 ? Math.min(4, 24 / (n - 1)) : 0;
  const xStep = n > 1 ? Math.min(119, (WIDTH - CARD_W - 40) / (n - 1)) : 0;
  const hoverIndex = hand.findIndex(c => c.id === hovered);
  const indexOf = useCallback((id: string) => hand.findIndex(c => c.id === id), [hand]);

  return (
    <div className={`rt-hand ${locked ? 'is-locked' : ''}`} aria-label={`Your hand, ${n} cards`}>
      {n === 0 && <p className="rt-hand-empty">No cards in your hand</p>}
      {hand.map((card, i) => {
        const d = i - mid;
        const up = card.id === hovered || card.id === selectedId;
        let rot = d * angle;
        let x = WIDTH / 2 - CARD_W / 2 + d * xStep;
        let y = 94 + 4.4 * d * d * (angle / 4) ** 2;
        if (up) {
          rot /= 2;
          y -= LIFT;
        } else if (hoverIndex >= 0 && Math.abs(i - hoverIndex) === 1) {
          x += (i < hoverIndex ? -1 : 1) * NUDGE;
        }
        const style: CSSProperties = {
          left: x,
          top: y,
          transform: `rotate(${rot}deg)`,
          zIndex: up ? 50 : i + 1,
        };
        const click = locked || !clickable ? undefined : () => onCardClick(card);
        const hoverProps = {
          onMouseEnter: () => setHovered(card.id),
          onMouseLeave: () => setHovered(h => (h === card.id ? null : h)),
          onFocus: () => setHovered(card.id),
          onBlur: () => setHovered(h => (h === card.id ? null : h)),
        };
        const selected = !discarding && card.id === selectedId;
        return (
          <Slot
            key={card.id}
            card={card}
            index={i}
            indexOf={indexOf}
            className={`rt-hand-card ${up ? 'is-up' : ''} ${discarding ? 'is-discard' : ''}`}
            style={style}
            onMove={onMove}
            hoverProps={hoverProps}
          >
            {locked ? (
              <Card card={card} selected={selected} />
            ) : (
              <DraggableCard card={card} onClick={click} selected={selected} />
            )}
          </Slot>
        );
      })}
    </div>
  );
}
