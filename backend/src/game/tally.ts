// The running score between people who keep playing each other. Player ids are
// new in every room, so a group is recognised by its names: the same names at
// a table, in any order and any capitals, are the same group.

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

/**
 * The games and wins an account had before it was signed in, worked out from
 * the score: every game finished at a table the account has sat at (the same
 * names), before the account existed. Wins after that were counted as they
 * happened, so they are left out.
 */
export function pastRecord(
  account: { createdAt: Date; names: string[]; tables: string[] },
  results: { id: string; tableKey: string; winnerKey: string; finishedAt: Date }[],
): { played: number; wonIds: string[] } {
  const names = new Set(account.names);
  const tables = new Set(account.tables);
  const before = results.filter(r => tables.has(r.tableKey) && r.finishedAt.getTime() < account.createdAt.getTime());
  return { played: before.length, wonIds: before.filter(r => names.has(r.winnerKey)).map(r => r.id) };
}
