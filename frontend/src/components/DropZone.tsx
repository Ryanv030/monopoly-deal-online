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
  const [{ isOver, canDropItem, fitsDragged }, dropConnector] = useDrop<DragItem, void, { isOver: boolean; canDropItem: boolean; fitsDragged: boolean }>(() => ({
    accept: DndItemTypes.HAND_CARD,
    drop: (item) => {
      onDrop(item.card);
    },
    canDrop: (item) => canDrop(item.card),
    collect: (monitor) => ({
      isOver: monitor.isOver(),
      canDropItem: monitor.isOver() ? !!monitor.canDrop() : false,
      // A card that could go here is being dragged somewhere on the page
      fitsDragged: !!monitor.getItem() && !!monitor.canDrop(),
    }),
  }), [onDrop, canDrop]);

  const ref = useCallback(
    (node: HTMLDivElement | null) => { dropConnector(node); },
    [dropConnector],
  );

  const dropStateClass = isOver
    ? (canDropItem ? activeClassName : invalidClassName)
    : (fitsDragged ? 'drop-hint' : '');

  return (
    <div ref={ref} className={`relative transition-all duration-150 ${className} ${dropStateClass}`}>
      {children}
      {isOver && canDropItem && label && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
          <span className="bg-retro-gold-bright text-retro-warm-black text-sm font-display font-bold px-4 py-2 rounded-full shadow-lg ring-2 ring-retro-warm-black/30">
            {label}
          </span>
        </div>
      )}
    </div>
  );
}
