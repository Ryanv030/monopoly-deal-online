import { useDrag } from 'react-dnd';
import { DndItemTypes } from '../dnd/constants';
import type { DragItem } from '../dnd/constants';
import type { AnyCard } from '../../../shared/types';
import type { CardSize } from './cards/CardBase';
import Card from './Card';

interface DraggableCardProps {
  card: AnyCard;
  onClick?: () => void;
  selected?: boolean;
  size?: CardSize;
}

export default function DraggableCard({ card, onClick, selected, size }: DraggableCardProps) {
  const [{ isDragging }, dragRef] = useDrag<DragItem, void, { isDragging: boolean }>(() => ({
    type: DndItemTypes.HAND_CARD,
    item: { type: DndItemTypes.HAND_CARD, card },
    collect: (monitor) => ({
      isDragging: monitor.isDragging(),
    }),
  }), [card]);

  return (
    <div
      ref={dragRef}
      style={{ opacity: isDragging ? 0.4 : 1 }}
      className="transition-opacity"
    >
      <Card
        card={card}
        onClick={onClick}
        selected={selected}
        size={size}
      />
    </div>
  );
}
