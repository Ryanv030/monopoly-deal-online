import { useCallback } from 'react';
import { useDrop } from 'react-dnd';
import { DndItemTypes } from '../dnd/constants';
import type { DragItem } from '../dnd/constants';
import type { AnyCard } from '../../../shared/types';

interface DropZoneProps {
  children: React.ReactNode;
  onDrop: (card: AnyCard) => void;
  canDrop: (card: AnyCard) => boolean;
  className?: string;
  activeClassName?: string;
  invalidClassName?: string;
  label?: string;
}

export default function DropZone({
  children,
  onDrop,
  canDrop,
  className = '',
  activeClassName = 'ring-2 ring-retro-gold shadow-glow-gold',
  invalidClassName = 'ring-2 ring-retro-burgundy shadow-glow-red',
  label,
}: DropZoneProps) {
  const [{ isOver, canDropItem }, dropConnector] = useDrop<DragItem, void, { isOver: boolean; canDropItem: boolean }>(() => ({
    accept: DndItemTypes.HAND_CARD,
    drop: (item) => {
      onDrop(item.card);
    },
    canDrop: (item) => canDrop(item.card),
    collect: (monitor) => ({
      isOver: monitor.isOver(),
      canDropItem: monitor.isOver() ? !!monitor.canDrop() : false,
    }),
  }), [onDrop, canDrop]);

  const ref = useCallback(
    (node: HTMLDivElement | null) => { dropConnector(node); },
    [dropConnector],
  );

  const dropStateClass = isOver
    ? (canDropItem ? activeClassName : invalidClassName)
    : '';

  return (
    <div ref={ref} className={`relative transition-all duration-150 ${className} ${dropStateClass}`}>
      {children}
      {isOver && canDropItem && label && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
          <span className="bg-retro-gold text-retro-warm-black text-xs font-bold px-3 py-1.5 rounded-full shadow-lg">
            {label}
          </span>
        </div>
      )}
    </div>
  );
}
