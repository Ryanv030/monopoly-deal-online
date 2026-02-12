import { CardType } from '../../../shared/types';
import type { AnyCard } from '../../../shared/types';

export type DropZoneType = 'bank' | 'properties' | 'action' | 'discard';

export function canDropOnBank(card: AnyCard): boolean {
  if (card.type === CardType.MONEY) return true;
  if (card.type === CardType.ACTION && card.value > 0) return true;
  if (card.type === CardType.RENT && card.value > 0) return true;
  return false;
}

export function canDropOnProperties(card: AnyCard): boolean {
  return card.type === CardType.PROPERTY || card.type === CardType.PROPERTY_WILDCARD;
}

export function canDropOnAction(card: AnyCard): boolean {
  return card.type === CardType.ACTION || card.type === CardType.RENT;
}

export function canDropOnDiscard(_card: AnyCard, handSize: number): boolean {
  return handSize > 7;
}

export function getDropZoneValidation(zone: DropZoneType, card: AnyCard, handSize: number): boolean {
  switch (zone) {
    case 'bank': return canDropOnBank(card);
    case 'properties': return canDropOnProperties(card);
    case 'action': return canDropOnAction(card);
    case 'discard': return canDropOnDiscard(card, handSize);
    default: return false;
  }
}
