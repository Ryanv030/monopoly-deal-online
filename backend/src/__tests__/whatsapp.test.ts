import { createHmac } from 'node:crypto';
import { inviteFriends, linkUrl, pair, receiveMessages, validSignature, whatsappConfig } from '../whatsapp';

const env = {
  AUTH_SECRET: 'test-session-secret', CLIENT_URL: 'https://play.example/,https://other.example',
  WHATSAPP_PHONE_NUMBER_ID: '123', WHATSAPP_BUSINESS_NUMBER: '12025550100',
  WHATSAPP_APP_SECRET: 'secret', WHATSAPP_ACCESS_TOKEN: 'token', WHATSAPP_VERIFY_TOKEN: 'verify',
  WHATSAPP_TEMPLATE: 'invite', WHATSAPP_GRAPH_VERSION: 'v25.0',
};
const config = whatsappConfig(env)!;

afterEach(() => jest.restoreAllMocks());

describe('WhatsApp registration', () => {
  it('stays disabled without a complete configuration and a trusted HTTPS invite origin', () => {
    expect(whatsappConfig({})).toBeNull();
    expect(whatsappConfig({ ...env, WHATSAPP_APP_SECRET: '' })).toBeNull();
    expect(whatsappConfig({ ...env, CLIENT_URL: 'http://localhost:5173' })).toBeNull();
    expect(config.origin).toBe('https://play.example');
  });

  it('authenticates the original bytes, rejecting altered or missing signatures', () => {
    const body = Buffer.from('{ "entry": [] }');
    const signature = 'sha256=' + createHmac('sha256', config.secret).update(body).digest('hex');
    expect(validSignature(body, signature, config.secret)).toBe(true);
    expect(validSignature(Buffer.from('{"entry":[]}'), signature, config.secret)).toBe(false);
    expect(validSignature(body, undefined, config.secret)).toBe(false);
    expect(validSignature(body, 'sha256=bad', config.secret)).toBe(false);
  });

  it('links only the sender on our business number, then honors STOP', async () => {
    const account = { upsert: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count: 1 }), deleteMany: jest.fn() };
    const db = { whatsAppAccount: account } as never;
    const url = new URL((await linkUrl(db, 'me', config.number))!);
    expect(url.pathname).toBe('/' + config.number);
    const text = url.searchParams.get('text')!;
    const challenge = account.updateMany.mock.calls[0][0].data;
    expect(text).not.toContain(challenge.codeHash);
    const incoming = (body: string, phoneId = config.phoneId) => receiveMessages(db, config.phoneId, {
      object: 'whatsapp_business_account',
      entry: [{ changes: [{ field: 'messages', value: {
        metadata: { phone_number_id: phoneId },
        messages: [{ type: 'text', from: '12025550102', text: { body } }],
      } }] }],
    });
    await incoming(text, '999');
    await incoming('Hello');
    expect(account.updateMany).toHaveBeenCalledTimes(1);
    await incoming(text);
    expect(account.updateMany).toHaveBeenLastCalledWith({
      where: { waId: null, codeHash: challenge.codeHash, codeExpires: { gt: expect.any(Date) } },
      data: { waId: '12025550102', linkedAt: expect.any(Date), codeHash: null, codeExpires: null },
    });
    await incoming(' stop ');
    expect(account.deleteMany).toHaveBeenCalledWith({ where: { waId: '12025550102' } });
  });

  it('requires a different verified account, available seats and a single-use code', async () => {
    const account = { findUnique: jest.fn(), updateMany: jest.fn() };
    const pairs = { count: jest.fn().mockResolvedValue(0), upsert: jest.fn() };
    const tx = { whatsAppAccount: account, whatsAppPair: pairs };
    const db = { $transaction: (work: (client: typeof tx) => unknown) => work(tx) } as never;
    const accept = () => pair(db, 'b', '0123456789AB');
    const a = { userId: 'a', waId: '123456789' };
    const b = { userId: 'b', waId: '987654321' };
    account.findUnique.mockResolvedValueOnce(b);
    expect(await accept()).toBe(false);
    account.findUnique.mockResolvedValueOnce(a).mockResolvedValueOnce({ ...b, waId: null });
    expect(await accept()).toBe(false);
    account.findUnique.mockResolvedValueOnce(a).mockResolvedValueOnce(b);
    pairs.count.mockResolvedValueOnce(4);
    expect(await accept()).toBe(false);
    account.findUnique.mockResolvedValueOnce(a).mockResolvedValueOnce(b);
    account.updateMany.mockResolvedValueOnce({ count: 0 });
    expect(await accept()).toBe(false);
    expect(pairs.upsert).not.toHaveBeenCalled();
    account.findUnique.mockResolvedValueOnce(a).mockResolvedValueOnce(b);
    account.updateMany.mockResolvedValueOnce({ count: 1 });
    expect(await accept()).toBe(true);
    expect(pairs.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: { firstId: 'a', secondId: 'b' } }));
  });
});

it('invites only the opposite account of each pair, isolating provider failures', async () => {
  const db = { whatsAppPair: { findMany: jest.fn().mockResolvedValue([
    { firstId: 'a', first: { waId: 'friend-1' }, second: { waId: 'me' } },
    { firstId: 'b', first: { waId: 'me' }, second: { waId: 'friend-2' } },
  ]) } };
  const send = jest.spyOn(global, 'fetch').mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(new Response(null, { status: 200 }));
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  await inviteFriends(db as never, config, 'b', 'Nickname', 'ROOM12');
  expect(db.whatsAppPair.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: { OR: [{ firstId: 'b' }, { secondId: 'b' }] },
  }));
  expect(send.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).to)).toEqual(['friend-1', 'friend-2']);
  const [url, init] = send.mock.calls[1];
  expect(url).toBe('https://graph.facebook.com/v25.0/123/messages');
  expect(JSON.parse(String(init?.body)).template).toEqual({
    name: 'invite', language: { code: 'en_US' },
    components: [{ type: 'body', parameters: [
      { type: 'text', text: 'Nickname' }, { type: 'text', text: 'https://play.example/game/ROOM12' },
    ] }],
  });
});
