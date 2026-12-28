// A drinking duel between two phones. Both send a small state message every
// second; the host works out the clock difference and names the start moment.
// Every phone times its own player, the lower time wins.
export const newRoom = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');

async function transport(room, onMessage, onState) {
  if (new URLSearchParams(location.search).get('net') === 'local') { // two tabs on one computer, for testing
    const c = new BroadcastChannel('match:' + room); c.onmessage = (e) => onMessage(e.data); onState('connected');
    return { send: (d) => c.postMessage(d), close: () => c.close() };
  }
  const url = `api/ably?room=${room}`, probe = await fetch(url);
  if (probe.status === 503) throw new Error('not-configured');
  if (!probe.ok) throw new Error('no-server');
  let first; try { first = await probe.json(); } catch { throw new Error('no-server'); }
  const { Realtime } = await import('./ably.js');
  const client = new Realtime({ echoMessages: false, authCallback: async (_, done) => { try { const t = first || await (await fetch(url)).json(); first = null; done(null, t); } catch (e) { done(String(e), null); } } });
  client.connection.on((s) => onState(s.current));
  const ch = client.channels.get('match:' + room);
  await ch.subscribe('m', (m) => onMessage(m.data));
  return { send: (d) => { ch.publish('m', d).catch(() => {}); }, close: () => client.close() };
}

export async function join({ room, host, who, on }) {
  const id = Math.random().toString(36).slice(2, 10), peer = { id: null, who: null, seen: 0, ready: 0 };
  let link = null, closed = false, ready = 0, round = 0, offset = 0, bestRtt = Infinity, lastSip = 0, queued = null, late = 0, mine = null;
  const now = () => Date.now(), send = (d) => link && link.send({ ...d, from: id });
  const alive = () => peer.id && now() - peer.seen < 7000;
  const beat = () => { send({ k: 'hi', who, host, peer: peer.id, ready, round, done: mine, at: now() }); const a = alive(); if (peer.id && a !== peer.up) { peer.up = a; on.peer(a, peer); } };
  function begin() { // host only
    if (!host || !alive() || ready !== round + 1 || peer.ready !== round + 1) return;
    round++; mine = null; const at = now() + 4000; send({ k: 'start', round, at: at + offset }); on.start(round, at);
  }
  function receive(m) {
    if (closed || !m || typeof m !== 'object' || m.from === id) return;
    if (m.k === 'hi') {
      if (peer.id && m.from !== peer.id && alive()) return; // someone else in our room
      if (m.host === host) return; // two hosts or two guests cannot play together
      if (!host && m.peer && m.peer !== id && !peer.id) { if (++late > 7) on.full(); return; }
      late = 0; const fresh = peer.id !== m.from || !peer.up;
      if (peer.id !== m.from) { bestRtt = Infinity; peer.id = m.from; }
      peer.who = m.who === 'erik' ? 'erik' : 'vaneska'; peer.seen = now(); peer.up = true;
      const r = Number(m.ready) || 0, changed = r !== peer.ready; peer.ready = r;
      if (fresh) { on.peer(true, peer); send({ k: 'hi', who, host, peer: peer.id, ready, round, done: mine, at: now() }); }
      if (host) { send({ k: 'ping', t: now() }); begin(); } else if (Number(m.round) > round) round = Number(m.round);
      if (changed) on.ready();
      if (Number(m.done) > 0 && m.round === round) on.done(Number(m.done));
      return;
    }
    if (m.from !== peer.id) return; peer.seen = now();
    if (m.k === 'ping') send({ k: 'pong', t: m.t, at: now() });
    if (m.k === 'pong' && host) { const rtt = now() - m.t; if (rtt >= 0 && rtt < bestRtt) { bestRtt = rtt; offset = m.at - (m.t + rtt / 2); } }
    if (m.k === 'start' && !host && Number.isFinite(m.at)) { round = Number(m.round); mine = null; on.start(round, m.at); }
    if (m.k === 'sip' && m.round === round) on.sip(Math.max(0, Number(m.left) || 0));
    if (m.k === 'done' && m.round === round && Number(m.t) > 0) on.done(Number(m.t));
  }
  link = await transport(room, receive, (s) => on.net(s));
  beat(); const timer = setInterval(beat, 1000);
  const api = {
    host, room, peer, alive,
    get ready() { return ready === round + 1; }, get peerReady() { return peer.ready === round + 1; },
    setReady() { ready = round + 1; beat(); begin(); },
    sip(left) { // at most ten a second
      const put = () => { queued = null; lastSip = now(); send({ k: 'sip', left: api.left, round }); }; api.left = left;
      if (queued) return; const wait = 100 - (now() - lastSip); if (wait <= 0) put(); else queued = setTimeout(put, wait);
    },
    left: 0,
    done(t) { mine = t; send({ k: 'done', t, round }); },
    close() { closed = true; clearInterval(timer); clearTimeout(queued); link.close(); },
  };
  return api;
}
