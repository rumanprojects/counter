// Hands the browser a short-lived Ably token for one match room, so the real
// key (ABLY_API_KEY in the Vercel project settings) never leaves the server.
// Errors carry a short reason so the game can say what is wrong with the setup.
import { createHmac, randomBytes } from 'node:crypto';

export default async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const fail = (status, reason, code) => res.status(status).json({ reason, code });
  const raw = (process.env.ABLY_API_KEY || '').trim(), room = String((req.query && req.query.room) || '');
  if (!/^[A-Z2-9]{6}$/.test(room)) return fail(400, 'bad-room');
  if (!raw) return fail(503, 'no-key');
  // forgive quotes, spaces or "ABLY_API_KEY=" pasted along with the key
  const key = raw.match(/([\w-]+\.[\w-]+)\s*:\s*([\w-]+)/);
  if (!key) return fail(503, 'key-format');
  const channel = `match:${room}`;
  const t = { keyName: key[1], ttl: 3600000, capability: JSON.stringify({ [channel]: ['publish', 'subscribe'] }), timestamp: Date.now(), nonce: randomBytes(12).toString('hex') };
  t.mac = createHmac('sha256', key[2]).update([t.keyName, t.ttl, t.capability, '', t.timestamp, t.nonce].join('\n') + '\n').digest('base64');
  let r, body;
  try {
    r = await fetch(`https://main.realtime.ably.net/keys/${encodeURIComponent(t.keyName)}/requestToken`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(t), signal: AbortSignal.timeout(6000) });
    body = await r.json();
  } catch { return res.status(200).json(t); } // Ably not reachable from here: let the phone trade the signed request itself
  if (!r.ok || !body.token) { const code = Number(body && body.error && body.error.code) || r.status; return fail(502, code === 40160 ? 'key-rights' : r.status === 401 || r.status === 404 ? 'key-refused' : 'ably', code); }
  let can = []; try { const c = JSON.parse(body.capability); can = c[channel] || c['*'] || []; } catch { /* checked below */ }
  if (!can.includes('*') && !(can.includes('publish') && can.includes('subscribe'))) return fail(502, 'key-rights', 40160);
  return res.status(200).json(body);
};
