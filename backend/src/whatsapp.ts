import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Prisma, PrismaClient } from '@prisma/client';

export function whatsappConfig(env: NodeJS.ProcessEnv) {
  const phoneId = env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const number = env.WHATSAPP_BUSINESS_NUMBER?.trim();
  const token = env.WHATSAPP_ACCESS_TOKEN?.trim();
  const secret = env.WHATSAPP_APP_SECRET?.trim();
  const verifyToken = env.WHATSAPP_VERIFY_TOKEN?.trim();
  const template = env.WHATSAPP_TEMPLATE?.trim();
  const version = env.WHATSAPP_GRAPH_VERSION?.trim();
  const language = env.WHATSAPP_TEMPLATE_LANGUAGE?.trim() || 'en_US';
  const origin = env.CLIENT_URL?.split(',')[0].trim().replace(/\/+$/, '');
  if (!phoneId || !/^\d+$/.test(phoneId) || !number || !/^[1-9]\d{6,14}$/.test(number)
    || !token || !secret || !verifyToken || !template || !version || !/^v\d+\.\d+$/.test(version)
    || !origin || !/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(origin) || !env.AUTH_SECRET?.trim()) return null;
  return { phoneId, number, token, secret, verifyToken, template, version, language, origin };
}

export type WhatsAppConfig = NonNullable<ReturnType<typeof whatsappConfig>>;

export function validSignature(body: Buffer, signature: string | undefined, secret: string) {
  if (!signature || !/^sha256=[a-f\d]{64}$/.test(signature)) return false;
  const expected = createHmac('sha256', secret).update(body).digest();
  return timingSafeEqual(expected, Buffer.from(signature.slice(7), 'hex'));
}

const digest = (code: string) => createHash('sha256').update(code).digest('hex');
const clearCode = { codeHash: null, codeExpires: null };
const expires = () => new Date(Date.now() + 10 * 60_000);
const linkText = 'Link my account for WhatsApp game invites: ';

export async function linkUrl(db: PrismaClient, userId: string, number: string) {
  const code = randomBytes(16).toString('hex');
  const challenge = { codeHash: digest(code), codeExpires: expires() };
  // Never replace an existing registration or use a pairing code to link a phone.
  await db.whatsAppAccount.upsert({ where: { userId }, create: { userId }, update: {} });
  const changed = await db.whatsAppAccount.updateMany({
    where: { userId, waId: null }, data: challenge,
  });
  return changed.count ? `https://wa.me/${number}?text=${encodeURIComponent(linkText + code)}` : null;
}

interface Webhook {
  object?: string;
  entry?: { changes?: { field?: string; value?: {
    metadata?: { phone_number_id?: string };
    messages?: { from?: string; type?: string; text?: { body?: string } }[];
    statuses?: { status?: string; errors?: { code?: number }[] }[];
  } }[] }[];
}

// Called only after authenticating the raw Meta payload. No phone numbers
// or message bodies go into the application logs or a public player view.
export async function receiveMessages(db: PrismaClient, phoneId: string, body: Webhook) {
  if (body?.object !== 'whatsapp_business_account') return;
  for (const entry of body.entry ?? []) {
    for (const { field, value } of entry.changes ?? []) {
      if (field !== 'messages' || value?.metadata?.phone_number_id !== phoneId) continue;
      for (const status of value.statuses ?? []) {
        if (status.status === 'failed') console.warn('WhatsApp delivery failed', status.errors?.[0]?.code);
      }
      for (const message of value.messages ?? []) {
        const waId = message.from;
        const text = message.text?.body?.trim();
        if (message.type !== 'text' || !waId || !/^\d{7,15}$/.test(waId) || !text) continue;
        if (/^(stop|unsubscribe)$/i.test(text)) {
          await db.whatsAppAccount.deleteMany({ where: { waId } });
        } else if (text.startsWith(linkText)) {
          const code = text.slice(linkText.length);
          if (!/^[a-f0-9]{32}$/.test(code)) continue;
          try {
            await db.whatsAppAccount.updateMany({
              where: { waId: null, codeHash: digest(code), codeExpires: { gt: new Date() } },
              data: { waId, linkedAt: new Date(), ...clearCode },
            });
          } catch (error) {
            // A number already linked elsewhere must be unlinked there first.
            if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) throw error;
          }
        }
      }
    }
  }
}

export async function pairCode(db: PrismaClient, userId: string) {
  const code = randomBytes(6).toString('hex').toUpperCase();
  const result = await db.whatsAppAccount.updateMany({
    where: { userId, waId: { not: null } },
    data: { codeHash: digest(code), codeExpires: expires() },
  });
  return result.count ? code : null;
}

export const pairsFor = (userId: string) => ({ OR: [{ firstId: userId }, { secondId: userId }] });
export function pairIds(a: string, b: string) {
  const [firstId, secondId] = [a, b].sort();
  return { firstId, secondId };
}

export async function pair(db: PrismaClient, userId: string, code: string) {
  if (!/^[A-F0-9]{12}$/.test(code)) return false;
  const codeHash = digest(code);
  return db.$transaction(async tx => {
    const friend = await tx.whatsAppAccount.findUnique({ where: { codeHash } });
    if (!friend?.waId || friend.userId === userId) return false;
    const me = await tx.whatsAppAccount.findUnique({ where: { userId } });
    if (!me?.waId) return false;
    // A room has four open seats. Bound fan-out for both sides, including
    // simultaneous attempts to accept different codes.
    for (const id of [userId, friend.userId]) {
      if (await tx.whatsAppPair.count({ where: pairsFor(id) }) >= 4) return false;
    }
    const claimed = await tx.whatsAppAccount.updateMany({
      where: { userId: friend.userId, codeHash, codeExpires: { gt: new Date() } },
      data: clearCode,
    });
    if (!claimed.count) return false;
    // A successful pairing closes both players' pending invitations.
    if (me.codeHash) await tx.whatsAppAccount.update({ where: { userId }, data: clearCode });
    const ids = pairIds(userId, friend.userId);
    await tx.whatsAppPair.upsert({ where: { firstId_secondId: ids }, create: ids, update: {} });
    return true;
  }, { isolationLevel: 'Serializable' });
}

export async function inviteFriends(
  db: PrismaClient, config: WhatsAppConfig, userId: string, name: string, roomCode: string,
) {
  const pairs = await db.whatsAppPair.findMany({
    where: pairsFor(userId),
    select: { firstId: true, first: { select: { waId: true } }, second: { select: { waId: true } } },
  });
  // Only the configured site can supply a link. Don't let a nickname insert another.
  const host = /^[\p{L}\p{M}\d '-]+$/u.test(name) ? name : 'Your friend';
  const link = `${config.origin}/game/${roomCode}`;
  await Promise.all(pairs.map(async row => {
    const to = (row.firstId === userId ? row.second : row.first).waId;
    if (!to) return;
    try {
      const response = await fetch(`https://graph.facebook.com/${config.version}/${config.phoneId}/messages`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          messaging_product: 'whatsapp', to, type: 'template',
          template: {
            name: config.template, language: { code: config.language },
            components: [{ type: 'body', parameters: [host, link].map(text => ({ type: 'text', text })) }],
          },
        }),
      });
      if (!response.ok) console.warn('WhatsApp invitation rejected', response.status);
      await response.body?.cancel();
    } catch {
      console.warn('WhatsApp invitation request failed');
    }
  }));
}
