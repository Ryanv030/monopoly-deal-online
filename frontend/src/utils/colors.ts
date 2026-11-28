import type { PropertyColor } from '../../../shared/types';
import { getEdition } from './edition';

export const colorDisplayNames: Record<PropertyColor, string> = {
  BROWN: 'Brown',
  LIGHT_BLUE: 'Light Blue',
  PINK: 'Pink',
  ORANGE: 'Orange',
  RED: 'Red',
  YELLOW: 'Yellow',
  GREEN: 'Green',
  BLUE: 'Blue',
  // UK cards call the railroads stations
  get RAILROAD() {
    return getEdition() === 'UK' ? 'Station' : 'Railroad';
  },
  UTILITY: 'Utility',
  WILD: 'Wild',
};

/** Short names for tight spots (small cards, compact tiles). */
export const colorShortNames: Record<PropertyColor, string> = {
  BROWN: 'Brown',
  LIGHT_BLUE: 'Lt Blue',
  PINK: 'Pink',
  ORANGE: 'Orange',
  RED: 'Red',
  YELLOW: 'Yellow',
  GREEN: 'Green',
  BLUE: 'Blue',
  get RAILROAD() {
    return getEdition() === 'UK' ? 'Station' : 'Rail';
  },
  UTILITY: 'Utility',
  WILD: 'Wild',
};

/** Token slug for each set colour: --set-{slug} and --set-{slug}-ink in styles/tokens.css. */
export const colorSlug: Record<PropertyColor, string> = {
  BROWN: 'brown',
  LIGHT_BLUE: 'light-blue',
  PINK: 'pink',
  ORANGE: 'orange',
  RED: 'red',
  YELLOW: 'yellow',
  GREEN: 'green',
  BLUE: 'blue',
  RAILROAD: 'railroad',
  UTILITY: 'utility',
  WILD: 'utility',
};

/** The ten real set colours, in board order. */
export const SET_COLORS = Object.keys(colorSlug).filter(c => c !== 'WILD') as PropertyColor[];

export const setVar = (c: PropertyColor) => `var(--set-${colorSlug[c]})`;
export const setInkVar = (c: PropertyColor) => `var(--set-${colorSlug[c]}-ink)`;

export const colorToBg: Record<PropertyColor, string> = {
  BROWN: 'bg-set-brown',
  LIGHT_BLUE: 'bg-set-light-blue',
  PINK: 'bg-set-pink',
  ORANGE: 'bg-set-orange',
  RED: 'bg-set-red',
  YELLOW: 'bg-set-yellow',
  GREEN: 'bg-set-green',
  BLUE: 'bg-set-blue',
  RAILROAD: 'bg-set-railroad',
  UTILITY: 'bg-set-utility',
  WILD: 'bg-gray-500',
};

/** Text colour that stays readable on each property colour (the set's ink token). */
export const colorToText: Record<PropertyColor, string> = {
  BROWN: 'text-set-brown-ink',
  LIGHT_BLUE: 'text-set-light-blue-ink',
  PINK: 'text-set-pink-ink',
  ORANGE: 'text-set-orange-ink',
  RED: 'text-set-red-ink',
  YELLOW: 'text-set-yellow-ink',
  GREEN: 'text-set-green-ink',
  BLUE: 'text-set-blue-ink',
  RAILROAD: 'text-set-railroad-ink',
  UTILITY: 'text-set-utility-ink',
  WILD: 'text-retro-cream',
};
