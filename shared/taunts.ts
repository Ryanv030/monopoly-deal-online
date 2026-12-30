// Stable IDs let clients show the same preset without accepting free-form chat.
export const TAUNTS = [
  { id: 'hurry', tone: 'Jabs', text: 'Hurry up already!' },
  { id: 'awake', tone: 'Jabs', text: 'You still there?' },
  { id: 'business-day', tone: 'Jabs', text: 'Need another business day?' },
  { id: 'all-that-time', tone: 'Jabs', text: 'All that time for THAT?' },
  { id: 'rent', tone: 'Jabs', text: 'Rent’s due, sunshine.' },
  { id: 'set', tone: 'Jabs', text: 'That set looks better on me.' },
  { id: 'play', tone: 'Props', text: 'Nice play!' },
  { id: 'read', tone: 'Props', text: 'You read me perfectly.' },
  { id: 'save', tone: 'Props', text: 'What a save!' },
  { id: 'respect', tone: 'Props', text: 'That hurt. Respect.' },
  { id: 'comeback', tone: 'Props', text: 'What a comeback!' },
  { id: 'gg', tone: 'Props', text: 'Good game, everyone!' },
] as const;

export type TauntId = typeof TAUNTS[number]['id'];
export const TAUNT_COOLDOWN_MS = 4000;
