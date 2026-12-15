// Stable IDs let clients show the same preset without accepting free-form chat.
export const TAUNTS = [
  { id: 'rent', tone: 'Jabs', text: 'Rent’s due, sunshine.' },
  { id: 'set', tone: 'Jabs', text: 'That set looks better on me.' },
  { id: 'bank', tone: 'Jabs', text: 'Is your bank on vacation?' },
  { id: 'plan', tone: 'Jabs', text: 'Was that the plan?' },
  { id: 'receipt', tone: 'Jabs', text: 'Keep the receipt.' },
  { id: 'no', tone: 'Jabs', text: 'I said what I said.' },
  { id: 'play', tone: 'Props', text: 'Nice play!' },
  { id: 'read', tone: 'Props', text: 'You read me perfectly.' },
  { id: 'save', tone: 'Props', text: 'What a save!' },
  { id: 'respect', tone: 'Props', text: 'That hurt. Respect.' },
  { id: 'comeback', tone: 'Props', text: 'What a comeback!' },
  { id: 'gg', tone: 'Props', text: 'Good game, everyone!' },
] as const;

export type TauntId = typeof TAUNTS[number]['id'];
export const TAUNT_COOLDOWN_MS = 4000;
