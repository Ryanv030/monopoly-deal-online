import { useState } from 'react';
import type { CSSProperties } from 'react';
import type { AnyCard } from '../../../../shared/types';
import Card from '../Card';
import DraggableCard from '../DraggableCard';

interface ArcHandProps {
  hand: AnyCard[];
  selectedId: string | null;
  /** Cards can be dragged onto the table. */
  draggable: boolean;
  /** No clicks or drags: a steal is being picked or is waiting on an answer. */
  locked: boolean;
  /** Off between turns: the cards still lift so they can be read. */
  clickable: boolean;
  /** Clicking a card discards it. */
  discarding: boolean;
  onCardClick: (card: AnyCard) => void;
}

const CARD_W = 144;
const WIDTH = 880;
const LIFT = 64;
const NUDGE = 16;

/**
 * The hand as a fan along an arc (Figma Proto/Hand 26:5174). A hovered card
 * rises 64px, loses half its tilt and comes to the front; its neighbours
 * shift 16px out of the way.
 */
export default function ArcHand({ hand, selectedId, draggable, locked, clickable, discarding, onCardClick }: ArcHandProps) {
  const [hovered, setHovered] = useState<string | null>(null);
  const n = hand.length;
  const mid = (n - 1) / 2;
  const angle = n > 1 ? Math.min(4, 24 / (n - 1)) : 0;
  const xStep = n > 1 ? Math.min(119, (WIDTH - CARD_W - 40) / (n - 1)) : 0;
  const hoverIndex = hand.findIndex(c => c.id === hovered);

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
        const click = () => onCardClick(card);
        return (
          <div
            key={card.id}
            className={`rt-hand-card ${up ? 'is-up' : ''} ${discarding ? 'is-discard' : ''}`}
            style={style}
            onMouseEnter={() => setHovered(card.id)}
            onMouseLeave={() => setHovered(h => (h === card.id ? null : h))}
            onFocus={() => setHovered(card.id)}
            onBlur={() => setHovered(h => (h === card.id ? null : h))}
          >
            {draggable && !locked && !discarding ? (
              <DraggableCard card={card} onClick={click} selected={card.id === selectedId} />
            ) : (
              <Card card={card} onClick={locked || !clickable ? undefined : click} selected={!discarding && card.id === selectedId} />
            )}
          </div>
        );
      })}
    </div>
  );
}
