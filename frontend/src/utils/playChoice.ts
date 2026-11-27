import { ActionType, CardType } from '../../../shared/types';
import type { ActionCard, AnyCard } from '../../../shared/types';

/** The kind of choice a card needs from the player before it can be played. */
export type PlayMode =
  | 'wildcard'
  | 'rent'
  | 'debt-collector'
  | 'sly-deal'
  | 'force-deal'
  | 'deal-breaker'
  | 'building';

export function playModeFor(card: AnyCard): PlayMode | null {
  if (card.type === CardType.PROPERTY_WILDCARD) return 'wildcard';
  if (card.type === CardType.RENT) return 'rent';
  if (card.type !== CardType.ACTION) return null;
  switch ((card as ActionCard).actionType) {
    case ActionType.DEBT_COLLECTOR: return 'debt-collector';
    case ActionType.SLY_DEAL: return 'sly-deal';
    case ActionType.FORCE_DEAL: return 'force-deal';
    case ActionType.DEAL_BREAKER: return 'deal-breaker';
    case ActionType.HOUSE:
    case ActionType.HOTEL: return 'building';
    default: return null;
  }
}

/** True if the card needs a choice (a target, a color, a set) before it can be played. */
export function needsPlayChoice(card: AnyCard): boolean {
  return playModeFor(card) !== null;
}
