/*
 * Limits that keep one person (or one script) from running up the server bill:
 * how fast a connection can send, how many rooms a network can make, and what
 * a name or room code may look like. Everything here is in memory, so the
 * counts start again when the server restarts.
 */

const env = (name: string, fallback: number) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

export const LIMITS = {
  /** Open connections from one network at once (a family on one Wi-Fi shares an address) */
  connectionsPerIp: env('MAX_CONNECTIONS_PER_IP', 20),
  /** Open connections in total */
  connections: env('MAX_CONNECTIONS', 1000),
  /** Rooms one network can make in ROOM_WINDOW_MS */
  roomsPerIp: env('MAX_ROOMS_PER_IP', 10),
  /** Rooms everyone together can make in ROOM_WINDOW_MS */
  rooms: env('MAX_ROOMS', 300),
  roomWindowMs: 60 * 60 * 1000,
  /** Joins and reconnects one network can try in a minute (wrong codes count) */
  joinsPerIp: env('MAX_JOINS_PER_IP', 30),
  /** Messages one connection can send in EVENT_WINDOW_MS; a quick player sends a few a second at most */
  eventsPerSocket: env('MAX_EVENTS_PER_SOCKET', 40),
  eventWindowMs: 10 * 1000,
  /** Largest message the server will read, in bytes */
  maxMessageBytes: 16 * 1024,
};

/** Counts events per key over a sliding window. */
export class RateLimiter {
  private hits = new Map<string, number[]>();

  constructor(private limit: number, private windowMs: number) {}

  /** Records one event for the key. False when the key is already at the limit. */
  take(key: string, now = Date.now()): boolean {
    const recent = (this.hits.get(key) ?? []).filter(t => now - t < this.windowMs);
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    return true;
  }

  /** Seconds until the key can send again. */
  retryAfter(key: string, now = Date.now()): number {
    const oldest = this.hits.get(key)?.[0];
    return oldest === undefined ? 0 : Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
  }

  forget(key: string) {
    this.hits.delete(key);
  }

  /** Drops keys with nothing left in the window, so the map doesn't grow forever. */
  sweep(now = Date.now()) {
    for (const [key, times] of this.hits) {
      if (!times.some(t => now - t < this.windowMs)) this.hits.delete(key);
    }
  }
}

/** Counts what's open per key, such as connections per address. */
export class Counter {
  private counts = new Map<string, number>();
  total = 0;

  get(key: string) {
    return this.counts.get(key) ?? 0;
  }

  add(key: string) {
    this.counts.set(key, this.get(key) + 1);
    this.total++;
  }

  remove(key: string) {
    const current = this.get(key);
    if (current === 0) return;
    if (current > 1) this.counts.set(key, current - 1);
    else this.counts.delete(key);
    this.total--;
  }
}

type Headers = Record<string, string | string[] | undefined>;

/**
 * The visitor's address. Railway's proxy passes it in X-Real-IP and as the first
 * X-Forwarded-For entry; without a proxy (local runs) it's the socket's own address.
 */
export function clientIp(headers: Headers, socketAddress: string | undefined): string {
  const first = (value: string | string[] | undefined) =>
    (Array.isArray(value) ? value[0] : value)?.split(',')[0].trim();
  return first(headers['x-real-ip']) || first(headers['x-forwarded-for']) || socketAddress || 'unknown';
}

export const MAX_NAME_LENGTH = 20;

/** A player's name with the spacing tidied, or an error a player can act on. */
export function cleanName(name: unknown): string {
  if (typeof name !== 'string') throw new Error('Enter your name');
  const tidy = name.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
  if (!tidy) throw new Error('Enter your name');
  if (tidy.length > MAX_NAME_LENGTH) throw new Error(`Names can be up to ${MAX_NAME_LENGTH} characters`);
  return tidy;
}

/** A room code in capitals, or an error when it can't be one. */
export function cleanRoomCode(code: unknown): string {
  const upper = typeof code === 'string' ? code.trim().toUpperCase() : '';
  if (!/^[A-Z0-9]{6}$/.test(upper)) throw new Error('Room not found');
  return upper;
}

/** Player and card ids are short strings; anything else is refused before it reaches the database. */
export function isId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 64;
}
