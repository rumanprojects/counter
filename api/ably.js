// Hands the browser a short-lived Ably token for one match room, so the real
// key (ABLY_API_KEY in the Vercel project settings) never leaves the server.
import { createHmac, randomBytes } from 'node:crypto';
export default (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const key = (process.env.ABLY_API_KEY || '').trim(), room = String((req.query && req.query.room) || '');
  if (!/^[A-Z2-9]{6}$/.test(room)) return res.status(400).json({ error: 'bad room' });
  const i = key.indexOf(':');
  if (i < 1) return res.status(503).json({ error: 'ABLY_API_KEY is not set' });
  const t = { keyName: key.slice(0, i), ttl: 3600000, capability: JSON.stringify({ [`match:${room}`]: ['publish', 'subscribe'] }), clientId: '', timestamp: Date.now(), nonce: randomBytes(12).toString('hex') };
  const text = [t.keyName, t.ttl, t.capability, t.clientId, t.timestamp, t.nonce].join('\n') + '\n';
  t.mac = createHmac('sha256', key.slice(i + 1)).update(text).digest('base64');
  delete t.clientId;
  return res.status(200).json(t);
};
