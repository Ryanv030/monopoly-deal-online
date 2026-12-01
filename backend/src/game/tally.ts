// The running score between people who keep playing each other. Player ids are
// new in every room, so a group is recognised by its names: the same names at
// a table, in any order and any capitals, are the same group.

/** A name as it is compared: "  BEC " and "Bec" are the same player. */
export function nameKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * What identifies a group of players, or null when two of them have the same
 * name and a win could not be told apart. Names never hold a line break, so
 * one is used to join them.
 */
export function tableKey(names: string[]): string | null {
  const keys = names.map(nameKey).sort();
  if (keys.length < 2 || new Set(keys).size !== keys.length) return null;
  return keys.join('\n');
}
