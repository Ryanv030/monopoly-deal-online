const tidy = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

/**
 * Reads PLAYER_ALIASES: other names a player goes by, as "nickname=name"
 * pairs with commas between, for example "becca=bec,bobby=rob". Wins under
 * the nickname count for the name.
 */
export function parseAliases(text: string | undefined): Map<string, string> {
  const known = new Map<string, string>();
  for (const pair of (text ?? '').split(',')) {
    const [nickname, name] = pair.split('=').map(tidy);
    if (nickname && name && nickname !== name) known.set(nickname, name);
  }
  return known;
}

let aliases: Map<string, string> | null = null;
/** The aliases this server was started with. */
export function knownAliases(): Map<string, string> {
  aliases ??= parseAliases(process.env.PLAYER_ALIASES);
  return aliases;
}

/** A name as it is compared: "  BEC " and "Bec" are the same player, and so is a nickname of theirs. */
export function nameKey(name: string, known = knownAliases()): string {
  const key = tidy(name);
  return known.get(key) ?? key;
}

/**
 * What identifies a group of players, or null when two of them have the same
 * name and a win could not be told apart. Names never hold a line break, so
 * one is used to join them.
 */
export function tableKey(names: string[], known = knownAliases()): string | null {
  const keys = names.map(name => nameKey(name, known)).sort();
  if (keys.length < 2 || new Set(keys).size !== keys.length) return null;
  return keys.join('\n');
}

export interface Seat {
  name: string;
  userId?: string | null;
}

// Keep the original keys for all-guest tables. Account tables use a single
// JSON line, disjoint from every legacy (newline-separated) group. Guests
// cannot impersonate an account by typing its id or copying its nickname.
export function scoreKeys(players: Seat[]) {
  if (players.every(p => !p.userId)) {
    const table = tableKey(players.map(p => p.name));
    return table ? { table, playerKey: (p: Seat) => nameKey(p.name) } : null;
  }
  const playerKey = (p: Seat) => p.userId ? `user:${p.userId}` : `guest:${nameKey(p.name)}`;
  const keys = players.map(playerKey).sort();
  if (keys.length < 2 || new Set(keys).size !== keys.length) return null;
  return { table: JSON.stringify(keys), playerKey };
}
