// Signs a short-lived Ably token request for one player in one match room, so
// the real key (ABLY_API_KEY in the Vercel project settings) never leaves the
// server. The Ably SDK on the phone trades it for a token: accounts billed per
// monthly active user only accept their own SDK and clients with a clientId.
import { createHmac, randomBytes } from 'node:crypto';

export default (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const fail = (status, reason) => res.status(status).json({ reason });
  const q = req.query || {}, raw = (process.env.ABLY_API_KEY || '').trim(), room = String(q.room || ''), who = String(q.who || '');
  if (!/^[A-Z2-9]{6}$/.test(room) || !['vaneska', 'erik'].includes(who)) return fail(400, 'bad-room');
  if (!raw) return fail(503, 'no-key');
  // forgive quotes, spaces or "ABLY_API_KEY=" pasted along with the key
  const key = raw.match(/([\w-]+\.[\w-]+)\s*:\s*([\w-]+)/);
  if (!key) return fail(503, 'key-format');
  const t = { keyName: key[1], ttl: 3600000, capability: JSON.stringify({ [`match:${room}`]: ['publish', 'subscribe'] }), clientId: who, timestamp: Date.now(), nonce: randomBytes(12).toString('hex') };
  t.mac = createHmac('sha256', key[2]).update([t.keyName, t.ttl, t.capability, t.clientId, t.timestamp, t.nonce].join('\n') + '\n').digest('base64');
  return res.status(200).json(t);
};
