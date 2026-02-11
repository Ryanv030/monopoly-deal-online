import type { AnyCard } from '../../../shared/types';

export const DndItemTypes = {
  HAND_CARD: 'HAND_CARD',
} as const;

export interface DragItem {
  type: typeof DndItemTypes.HAND_CARD;
  card: AnyCard;
}
