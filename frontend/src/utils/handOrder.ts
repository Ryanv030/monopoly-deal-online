import type { AnyCard } from '../../../shared/types';

/**
 * The order a player has dragged their hand into. It lives in this browser
 * only: the server keeps the hand in the order the cards were drawn.
 */
const key = (roomCode: string) => `monopoly-deal-hand-${roomCode}`;

export function loadHandOrder(roomCode: string | null): string[] {
  if (!roomCode) return [];
  try {
    const raw = sessionStorage.getItem(key(roomCode));
    if (raw) return JSON.parse(raw) as string[];
  } catch {
    // Storage can be blocked; the hand just starts in drawn order
  }
  return [];
}

export function saveHandOrder(roomCode: string | null, ids: string[]) {
  if (!roomCode) return;
  try {
    sessionStorage.setItem(key(roomCode), JSON.stringify(ids));
  } catch {
    // Not worth failing over
  }
}

/** The hand in the player's order. New cards go on the right, in drawn order. */
export function applyHandOrder(hand: AnyCard[], order: string[]): AnyCard[] {
  const rank = new Map(order.map((id, i) => [id, i]));
  const known = hand.filter(c => rank.has(c.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
  const fresh = hand.filter(c => !rank.has(c.id));
  return [...known, ...fresh];
}

/** Moves one card to where another one is, shifting the rest along. */
export function moveInHand(hand: AnyCard[], cardId: string, toCardId: string): string[] {
  const ids = hand.map(c => c.id);
  const from = ids.indexOf(cardId);
  const to = ids.indexOf(toCardId);
  if (from < 0 || to < 0 || from === to) return ids;
  ids.splice(from, 1);
  ids.splice(to, 0, cardId);
  return ids;
}
