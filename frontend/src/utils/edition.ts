import { currencySymbol } from '../../../shared/edition';
import type { Edition } from '../../../shared/edition';

/**
 * The edition of the game on screen. The store sets it whenever a new game
 * state arrives, before the table renders, so the helpers below can be called
 * from anywhere without passing it down.
 */
let current: Edition = 'US';

export function setEdition(edition: Edition) {
  current = edition;
}

export function getEdition(): Edition {
  return current;
}

/** "$", or nothing on UK cards */
export const currency = () => currencySymbol(current);

/** "$3M", or "3M" on UK cards */
export const money = (amount: number | string) => `${currency()}${amount}M`;
