import type { CSSProperties } from 'react';
import type { ActionType } from '../../../../../shared/types';
import { currency } from '../../../utils/edition';

export type CardSize = 'tiny' | 'small' | 'full';

/** Outer size of a card on screen, in px. */
export const CARD_DIMENSIONS: Record<CardSize, [number, number]> = {
  tiny: [64, 89], // pickers and payment
  small: [96, 134], // bank, property sets, piles
  full: [144, 201], // hand
};

/** Faces are drawn at the Figma size (140 x 196) and zoomed to fit. */
export const FACE_WIDTH = 140;

export type ActionRole = 'draw' | 'steal' | 'charge' | 'defend' | 'build';

/** Which colour role each action card uses (see the Colour roles page in Figma). */
export const ACTION_ROLE: Record<ActionType, ActionRole> = {
  PASS_GO: 'draw',
  SLY_DEAL: 'steal',
  FORCE_DEAL: 'steal',
  DEAL_BREAKER: 'steal',
  JUST_SAY_NO: 'defend',
  DEBT_COLLECTOR: 'charge',
  ITS_MY_BIRTHDAY: 'charge',
  DOUBLE_THE_RENT: 'charge',
  HOUSE: 'build',
  HOTEL: 'build',
};

/** CSS variables that point the action art classes at one role. */
export const roleVars = (role: ActionRole) =>
  Object.fromEntries([3, 5, 7, 9, 10, 11, 12].map(n => [`--a${n}`, `var(--action-${role}-${n})`])) as CSSProperties;

/** "$1 · $2 · $4M" */
export const rentLadder = (values: number[]) => `${currency()}${values.join(` · ${currency()}`)}M`;
