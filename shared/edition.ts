import type { AnyCard, PropertyColor } from './types';

/**
 * Which country's cards a game uses. The rules and the deck are the same; the
 * street names and the railroad set's name change, and UK cards print money
 * as a bare "3M" with no currency symbol.
 */
export type Edition = 'US' | 'UK';
export const EDITIONS: Edition[] = ['US', 'UK'];

export const EDITION_LABELS: Record<Edition, string> = {
  US: 'US (Atlantic City)',
  UK: 'UK (London)',
};

/** The London board, by the US card it replaces. */
const UK_NAMES: Record<string, string> = {
  'Mediterranean Avenue': 'Old Kent Road',
  'Baltic Avenue': 'Whitechapel Road',
  'Oriental Avenue': 'The Angel Islington',
  'Vermont Avenue': 'Euston Road',
  'Connecticut Avenue': 'Pentonville Road',
  'St. Charles Place': 'Pall Mall',
  'States Avenue': 'Whitehall',
  'Virginia Avenue': 'Northumberland Avenue',
  'St. James Place': 'Bow Street',
  'Tennessee Avenue': 'Marlborough Street',
  'New York Avenue': 'Vine Street',
  'Kentucky Avenue': 'Strand',
  'Indiana Avenue': 'Fleet Street',
  'Illinois Avenue': 'Trafalgar Square',
  'Atlantic Avenue': 'Leicester Square',
  'Ventnor Avenue': 'Coventry Street',
  'Marvin Gardens': 'Piccadilly',
  'Pacific Avenue': 'Regent Street',
  'North Carolina Avenue': 'Oxford Street',
  'Pennsylvania Avenue': 'Bond Street',
  'Park Place': 'Park Lane',
  'Boardwalk': 'Mayfair',
  'Reading Railroad': "King's Cross Station",
  'Pennsylvania Railroad': 'Marylebone Station',
  'B&O Railroad': 'Fenchurch St. Station',
  'Short Line Railroad': 'Liverpool St. Station',
  'Electric Company': 'Electric Company',
  'Water Works': 'Water Works',
};

export function isEdition(value: unknown): value is Edition {
  return value === 'US' || value === 'UK';
}

export function propertyName(usName: string, edition: Edition): string {
  return edition === 'UK' ? UK_NAMES[usName] ?? usName : usName;
}

/** Renames the property cards in a fresh deck for the edition. */
export function localiseDeck(deck: AnyCard[], edition: Edition): AnyCard[] {
  if (edition === 'US') return deck;
  return deck.map(card =>
    card.type === 'PROPERTY' && 'name' in card ? { ...card, name: propertyName(card.name, edition) } : card
  );
}

export function currencySymbol(edition: Edition): string {
  return edition === 'UK' ? '' : '$';
}

/** "$3M", or "3M" on UK cards */
export function moneyText(amount: number | string, edition: Edition): string {
  return `${currencySymbol(edition)}${amount}M`;
}

const COLOR_NAMES: Record<string, string> = {
  BROWN: 'Brown',
  LIGHT_BLUE: 'Light Blue',
  PINK: 'Pink',
  ORANGE: 'Orange',
  RED: 'Red',
  YELLOW: 'Yellow',
  GREEN: 'Green',
  BLUE: 'Blue',
  RAILROAD: 'Railroad',
  UTILITY: 'Utility',
  WILD: 'Wild',
};

export function colorName(color: PropertyColor | string, edition: Edition): string {
  if (color === 'RAILROAD' && edition === 'UK') return 'Station';
  return COLOR_NAMES[color] ?? color;
}
