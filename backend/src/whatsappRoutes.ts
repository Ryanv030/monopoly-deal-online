import express from 'express';
import type { PrismaClient } from '@prisma/client';
import { bearerToken, verifySessionToken } from './auth';
import { isId, RateLimiter } from './abuse';
import {
  linkUrl, pair, pairCode, pairIds, pairsFor, receiveMessages, validSignature, type WhatsAppConfig,
} from './whatsapp';

export function whatsappRoutes(db: PrismaClient, config: WhatsAppConfig | null) {
  const router = express.Router();

  if (!config) return router;

  router.get('/webhook', (req, res) => {
    const challenge = req.query['hub.challenge'];
    if (req.query['hub.mode'] !== 'subscribe' || req.query['hub.verify_token'] !== config.verifyToken
      || typeof challenge !== 'string') {
      res.sendStatus(403);
      return;
    }
    res.type('text').send(challenge);
  });

  router.post('/webhook', express.raw({ type: 'application/json', limit: '256kb' }), async (req, res) => {
    if (!Buffer.isBuffer(req.body) || !validSignature(req.body, req.get('x-hub-signature-256'), config.secret)) {
      res.sendStatus(403);
      return;
    }
    try {
      await receiveMessages(db, config.phoneId, JSON.parse(req.body.toString('utf8')));
      res.sendStatus(200);
    } catch {
      console.warn('Could not process a WhatsApp webhook');
      res.sendStatus(500);
    }
  });

  const changes = new RateLimiter(12, 60_000);
  setInterval(() => changes.sweep(), 60_000).unref();
  router.use(express.json({ limit: '1kb' }));

  // Keep authorization and Express 4 async error handling common to every preference.
  type Handler = (userId: string, req: express.Request, res: express.Response) => Promise<void>;
  const signedIn = (handle: Handler): express.RequestHandler => async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const userId = verifySessionToken(bearerToken(req.headers.authorization));
    if (!userId) return void res.sendStatus(401);
    if (req.method === 'POST' && !changes.take(userId)) return void res.sendStatus(429);
    try {
      await handle(userId, req, res);
    } catch {
      console.warn('Could not process WhatsApp preferences');
      res.sendStatus(500);
    }
  };

  router.get('/', signedIn(async (userId, _req, res) => {
    const account = await db.whatsAppAccount.findUnique({ where: { userId } });
    const fields = { userId: true, user: { select: { displayName: true } } };
    const pairs = account?.waId ? await db.whatsAppPair.findMany({
      where: pairsFor(userId), select: { first: { select: fields }, second: { select: fields } },
    }) : [];
    const friends = pairs.map(({ first, second }) => {
      const other = first.userId === userId ? second : first;
      return { id: other.userId, name: other.user.displayName };
    });
    res.json({ lastFour: account?.waId?.slice(-4) ?? null, friends });
  }));

  router.post('/link', signedIn(async (userId, _req, res) => {
    const url = await linkUrl(db, userId, config.number);
    if (!url) return void res.sendStatus(409);
    res.json({ url });
  }));

  router.post('/code', signedIn(async (userId, _req, res) => {
    const code = await pairCode(db, userId);
    if (!code) return void res.sendStatus(409);
    res.json({ code });
  }));

  router.delete('/code', signedIn(async (userId, _req, res) => {
    await db.whatsAppAccount.updateMany({ where: { userId }, data: { codeHash: null, codeExpires: null } });
    res.sendStatus(204);
  }));

  router.post('/pair', signedIn(async (userId, req, res) => {
    const code = req.body?.code;
    if (typeof code !== 'string' || !(await pair(db, userId, code.trim().toUpperCase()))) {
      return void res.sendStatus(400);
    }
    res.sendStatus(204);
  }));

  router.delete('/pair', signedIn(async (userId, req, res) => {
    if (!isId(req.body?.id)) return void res.sendStatus(400);
    await db.whatsAppPair.deleteMany({ where: pairIds(userId, req.body.id) });
    res.sendStatus(204);
  }));

  router.delete('/', signedIn(async (userId, _req, res) => {
    await db.whatsAppAccount.deleteMany({ where: { userId } });
    res.sendStatus(204);
  }));
  return router;
}
