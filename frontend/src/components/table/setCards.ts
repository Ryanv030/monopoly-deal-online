import type { AnyCard, PropertySet } from '../../../../shared/types';
import { buildingCards } from '../../../../shared/cards';

/** Every card in a set: its properties, then any house and hotel. */
export const setCards = (set: PropertySet): AnyCard[] => [...set.properties, ...buildingCards(set)];

/** How a set looks: a steal target, dimmed while picking, at stake, or just taken. */
export type SetLook = 'normal' | 'target' | 'dimmed' | 'at-stake' | 'new';
