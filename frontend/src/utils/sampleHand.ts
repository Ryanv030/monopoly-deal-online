import { ActionType, CardType, PropertyColor, RentType } from '../../../shared/types';
import type { AnyCard } from '../../../shared/types';

/** The hand fanned over the table edge: one of each kind of card. */
export const HAND: { card: AnyCard; activeColor?: PropertyColor }[] = [
  { card: { id: 'l-money', type: CardType.MONEY, value: 5 } },
  { card: { id: 'l-prop', type: CardType.PROPERTY, value: 4, color: PropertyColor.BLUE, name: 'Boardwalk', rentValues: [3, 8] } },
  { card: { id: 'l-sly', type: CardType.ACTION, value: 3, actionType: ActionType.SLY_DEAL, description: '' } },
  { card: { id: 'l-wild', type: CardType.PROPERTY_WILDCARD, value: 4, colors: [PropertyColor.GREEN, PropertyColor.RAILROAD] }, activeColor: PropertyColor.GREEN },
  { card: { id: 'l-rent', type: CardType.RENT, value: 1, rentType: RentType.STANDARD, colors: [PropertyColor.ORANGE, PropertyColor.PINK] } },
];
