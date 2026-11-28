import { RateLimiter, Counter, clientIp, cleanName, cleanRoomCode, isId } from '../abuse';

describe('RateLimiter', () => {
  it('allows up to the limit in the window, then refuses', () => {
    const limiter = new RateLimiter(3, 1000);
    expect([0, 10, 20].map(t => limiter.take('a', t))).toEqual([true, true, true]);
    expect(limiter.take('a', 30)).toBe(false);
    // other keys have their own allowance
    expect(limiter.take('b', 30)).toBe(true);
  });

  it('allows again once the oldest event leaves the window', () => {
    const limiter = new RateLimiter(2, 1000);
    limiter.take('a', 0);
    limiter.take('a', 500);
    expect(limiter.take('a', 999)).toBe(false);
    expect(limiter.retryAfter('a', 999)).toBe(1);
    expect(limiter.take('a', 1000)).toBe(true);
  });

  it('sweeps keys with nothing left in the window', () => {
    const limiter = new RateLimiter(1, 1000);
    limiter.take('a', 0);
    limiter.sweep(2000);
    expect(limiter.retryAfter('a', 2000)).toBe(0);
  });
});

describe('Counter', () => {
  it('counts per key and in total', () => {
    const open = new Counter();
    open.add('a');
    open.add('a');
    open.add('b');
    open.remove('a');
    expect(open.get('a')).toBe(1);
    expect(open.total).toBe(2);
    open.remove('a');
    open.remove('a');
    expect(open.get('a')).toBe(0);
    expect(open.total).toBe(1);
  });
});

describe('clientIp', () => {
  it('prefers the proxy headers, then the socket address', () => {
    expect(clientIp({ 'x-real-ip': '1.1.1.1', 'x-forwarded-for': '2.2.2.2' }, '::1')).toBe('1.1.1.1');
    expect(clientIp({ 'x-forwarded-for': '2.2.2.2, 10.0.0.1' }, '::1')).toBe('2.2.2.2');
    expect(clientIp({}, '::1')).toBe('::1');
  });
});

describe('cleanName', () => {
  it('tidies spacing and refuses empty or long names', () => {
    expect(cleanName('  Ann   Lee ')).toBe('Ann Lee');
    expect(() => cleanName('   ')).toThrow('Enter your name');
    expect(() => cleanName(42)).toThrow('Enter your name');
    expect(() => cleanName('x'.repeat(21))).toThrow('up to 20');
    expect(cleanName('x'.repeat(20))).toHaveLength(20);
  });
});

describe('cleanRoomCode', () => {
  it('accepts six letters or digits in any case', () => {
    expect(cleanRoomCode(' abc123 ')).toBe('ABC123');
    expect(() => cleanRoomCode('ABC12')).toThrow('Room not found');
    expect(() => cleanRoomCode({})).toThrow('Room not found');
  });
});

describe('isId', () => {
  it('accepts short strings only', () => {
    expect(isId('cmabc123')).toBe(true);
    expect(isId('')).toBe(false);
    expect(isId('x'.repeat(65))).toBe(false);
    expect(isId(['x'])).toBe(false);
  });
});
