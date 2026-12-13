import type { Player } from '../../../shared/types';

type Seat = Pick<Player, 'id' | 'name' | 'userId' | 'gamesWon'>;

export function scoreboard(players: Seat[], wins?: Record<string, number>) {
  // Never compare a guest's group total with an account's lifetime total.
  const accounts = players.some(p => p.userId)
    ? players.map(p => ({
        id: p.id, name: p.name,
        value: p.userId ? p.gamesWon ?? '—' : 'Guest',
      }))
    : null;
  const group = wins
    ? players.map(p => ({ id: p.id, name: p.name, value: wins[p.id] ?? '—' }))
    : null;
  return { accounts, group };
}
