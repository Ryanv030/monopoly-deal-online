import { isTrafficLabel } from '../../../shared/traffic';

// Carry the public landing page and source across guide → home navigation.
// Only this tab, for up to 30 minutes. No player or room identifiers.
const key = 'mdeal-entry';
const windowMs = 30 * 60 * 1000;

export function rememberEntry(label: string) {
  if (!isTrafficLabel(label)) return;
  try {
    sessionStorage.setItem(key, JSON.stringify({ label, at: Date.now() }));
  } catch {
    // The game also works without browser storage.
  }
}

export function recentEntry(): string | undefined {
  try {
    const entry = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    if (isTrafficLabel(entry?.label) && typeof entry.at === 'number') {
      const age = Date.now() - entry.at;
      if (age >= 0 && age < windowMs) return entry.label;
    }
  } catch {
    // Missing or invalid attribution never blocks a game.
  }
}
