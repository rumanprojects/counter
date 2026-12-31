// Skinny Bitch Run — third-person night out: walk, run, drive, enter a bar and
// drink against the clock.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Actor } from './actor.js';
import { createStreet, DOORS, END, FRONT, KERB } from './street.js';
import { kozicka, bukowski, makeGlass } from './bars.js';
import { pushOut } from './build.js';
import * as sfx from './audio.js';
import { route } from './nav.js';
import { join, newRoom } from './net.js';
import { createBoard, botMove, lineOf, full } from './ttt.js';

const $ = (id) => document.getElementById(id);
const modal = $('game-modal'), cv = $('game'), panel = $('panel'), fade = $('fade');
const hint = $('hud-hint'), hudTimer = $('hud-timer'), hudBig = $('hud-big'), hudSips = $('hud-sips'), place = $('hud-place');
const pedals = $('pedals'), radar = $('radar'), rctx = radar.getContext('2d'), bAct = $('btn-act');
const BARS = { kozicka: { name: 'Kozička', sips: 25, make: kozicka }, bukowski: { name: 'Bukowski', sips: 40, make: bukowski } };
const CHARS = { vaneska: { name: 'Vaneska', female: true }, erik: { name: 'Erik', glasses: true } };
const GAMES = { drink: 'Skinny Bitch', ttt: 'Tic Tac Toe' };
const { lerp, clamp } = THREE.MathUtils;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// ---------- challenge link (?bar=kozicka&t=3.42&by=Name) ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const qs = new URLSearchParams(location.search);
let challenge = null;
{ const t = parseFloat(qs.get('t')), b = qs.get('bar'); if (Object.hasOwn(BARS, b || '') && t > 0 && t < 600) challenge = { bar: b, t, by: (qs.get('by') || 'Someone').slice(0, 20) }; }
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
// ---------- duel on two phones (?match=ABC234&bar=kozicka&host=erik&game=ttt) ----------
const ROOM = /^[A-Z2-9]{6}$/;
let invite = null, net = null;
{ const m = (qs.get('match') || '').toUpperCase(), b = qs.get('bar'); if (ROOM.test(m) && Object.hasOwn(BARS, b || '')) invite = { room: m, bar: b, who: qs.get('host') === 'vaneska' ? 'erik' : 'vaneska', host: false, game: qs.get('game') === 'ttt' ? 'ttt' : 'drink' }; }
try { const v = JSON.parse(sessionStorage.getItem('sb_match') || 'null'); if (v && ROOM.test(v.room) && Object.hasOwn(BARS, v.bar) && Object.hasOwn(CHARS, v.who) && (!invite || invite.room === v.room)) invite = { ...v, game: v.game === 'ttt' ? 'ttt' : 'drink' }; } catch { /* private mode */ }
const remember = (v) => { try { if (v) sessionStorage.setItem('sb_match', JSON.stringify(v)); else sessionStorage.removeItem('sb_match'); } catch { /* private mode */ } };
const bestOf = (b) => parseFloat(store.get('sb_best_' + b)) || null;

// ---------- renderer ----------
const touch = matchMedia('(pointer: coarse)').matches;
const renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
const cam = new THREE.PerspectiveCamera(60, 1, 0.08, 220);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: touch ? 2 : 4 }));
const pass = new RenderPass(new THREE.Scene(), cam), bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.3, 0.5, 1.0);
composer.addPass(pass); composer.addPass(bloom); composer.addPass(new OutputPass());
let ratio = Math.min(window.devicePixelRatio || 1, touch ? 1.6 : 2), useBloom = true;
function resize() {
  const w = modal.clientWidth, h = modal.clientHeight; if (!w || !h) return;
  ratio = Math.min(ratio, Math.max(0.7, Math.sqrt(2.6e6 / (w * h)))); // big screens: smooth motion beats extra pixels
  renderer.setPixelRatio(ratio); renderer.setSize(w, h, false); composer.setPixelRatio(ratio); composer.setSize(w, h); bloom.setSize(w * ratio / 2, h * ratio / 2);
  cam.aspect = w / h; cam.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
// step quality down on slow phones
let slow = 0, frames = 0, ftime = 0;
function governor(raw) {
  frames++; ftime += raw; if (ftime < 1.5) return;
  const fps = frames / ftime; frames = ftime = 0; slow = fps < 45 ? slow + 1 : 0;
  if (slow < 2) return; slow = 0;
  if (ratio > 1) ratio = Math.max(1, ratio - 0.35); else if (useBloom) useBloom = false; else if (renderer.shadowMap.enabled) { renderer.shadowMap.enabled = false; for (const w of Object.values(worlds)) w.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); }); } else if (ratio > 0.7) ratio = 0.7; else return;
  resize();
}
function environment() { // warm lamps in a blue night, for wet reflections
  const s = new THREE.Scene(); s.background = new THREE.Color(0x0c1420);
  const box = (c, k, w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) })); m.position.set(x, y, z); s.add(m); };
  for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; box(0xff9a40, 9, 0.6, 0.9, 0.6, Math.cos(a) * 9, 1.6 + (i % 3) * 1.3, Math.sin(a) * 9); box(0x5a3a1c, 0.7, 4, 5, 0.4, Math.cos(a + 0.3) * 11, 1.5, Math.sin(a + 0.3) * 11); }
  box(0x2a4060, 1.2, 14, 0.2, 14, 0, 12, 0);
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, 0.03).texture; g.dispose(); return t;
}

// ---------- state ----------
let state = 'loading'; // loading | select | walk | drive | menu | countdown | drink | result
let me = 'vaneska', where = 'street', mode = 'solo', running = false, busy = false, ready = null;
let players = [], tStart = 0, tCount = 0, elapsed = 0, drunk = 0, lastBeep = 0;
const worlds = {}, gltf = {}, actors = {}, peds = [], guests = {}, glasses = [];
let hero, env;
const input = { x: 0, y: 0 }, keys = new Set();
const view = { yaw: 0, pitch: 0.12, idle: 9, pos: V(), look: V(), snap: true, fov: 60, punch: 0 };
const pos = V(-10.5, 0, -5.6); let heading = Math.PI / 2, speed = 0;

const loader = new GLTFLoader();
async function getModel(n) { return gltf[n] || (gltf[n] = await loader.loadAsync(`models/${n}.glb`)); }
function jewellery(a) {
  const gold = new THREE.MeshStandardMaterial({ color: 0xe0aa48, metalness: 1, roughness: 0.25 });
  const wrist = (s, r, t, mat, back = 0.02) => { const h = a.rest[`hand_${s}`], e = a.rest[`lowerarm_${s}`], d = e.clone().sub(h).normalize(), m = new THREE.Mesh(new THREE.TorusGeometry(r, t, 8, 24), mat); m.quaternion.setFromUnitVectors(V(0, 0, 1), d); a.attach(`lowerarm_${s}`, m, h.clone().addScaledVector(d, back)); return m; };
  if (a.female) { fringe(a); wrist('l', 0.0265, 0.0024, new THREE.MeshStandardMaterial({ color: 0xc01a18, roughness: 0.7 })); for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0013, 6, 18), gold); m.rotation.y = Math.PI / 2; a.attach('head', m, V(s * 0.079, a.lm.eyeRi[1] - 0.066, a.lm.eyeRi[2] - 0.105)); } }
  else { const w = wrist('l', 0.031, 0.0052, gold); const f = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.009, 20), new THREE.MeshStandardMaterial({ color: 0x5a1512, metalness: 0.5, roughness: 0.2 })); f.position.set(0.0, 0.033, 0); w.add(f); }
}
// loose strands: swept from the parting over the forehead, some falling past the cheek
function fringe(a) {
  const [, ey, ez] = a.lm.eyeRi, tones = [0xd9a860, 0xb57f3f, 0x8a5a2a].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 })), N = 22;
  for (const s of [-1, 1]) for (let i = 0; i < 15; i++) {
    const k = i / 14, w = (n) => Math.sin(i * 7.3 + n * 2.1 + s) * 0.0035, long = i % 3 === 0, low = (1 - k) * 0.015;
    const pts = [V(0.008 + s * 0.004, ey + 0.092 + k * 0.006, ez - 0.012 - k * 0.022), V(s * 0.03, ey + 0.093 - low + w(1) + k * 0.012, ez - 0.004 - k * 0.026), V(s * (0.056 + w(2)), ey + 0.066 - low + k * 0.012, ez - 0.014 - k * 0.022), V(s * (0.073 + w(3)), ey + 0.026 - low, ez - 0.034 - k * 0.022)];
    if (long) pts.push(V(s * (0.0795 + w(4)), ey - 0.022, ez - 0.04 - k * 0.02), V(s * (0.078 + w(5)), ey - 0.075 - 0.03 * Math.abs(Math.sin(i)), ez - 0.033 - k * 0.02));
    else pts.push(V(s * 0.0775, ey + 0.002, ez - 0.062 - k * 0.018));
    const c = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(c, N, 0.0045, 5), p = g.attributes.position;
    for (let r = 0; r <= N; r++) { const t = r / N, q = c.getPointAt(t), f = Math.min(1, t * 4 + 0.3) * (long ? 1 - t ** 4 * 0.92 : 1 - t ** 6 * 0.6); for (let j = 0; j < 6; j++) { const n = r * 6 + j; p.setXYZ(n, q.x + (p.getX(n) - q.x) * f * 0.55, q.y + (p.getY(n) - q.y) * f, q.z + (p.getZ(n) - q.z) * f); } }
    g.computeVertexNormals(); const m = new THREE.Mesh(g, tones[(i * 2 + (s > 0 ? 1 : 0)) % 3]); m.name = 'hair'; a.attach('head', m, V());
  }
}
function load() {
  return ready || (ready = (async () => {
    show('<h3>Loading the night…</h3>', true);
    await Promise.all([getModel('vaneska'), getModel('erik')]);
    env = environment();
    worlds.street = createStreet(env);
    for (const k in CHARS) { actors[k] = new Actor(gltf[k], { female: CHARS[k].female, glasses: CHARS[k].glasses, jewellery }); }
    if (invite) { toSelect(); joinInvite(); } else toSelect();
    // passers-by arrive a moment later
    Promise.all(['ped_m', 'ped_f', 'barman'].map(getModel)).then(() => {
      [['ped_m', -30, 6.6, 1], ['ped_f', 12, 7.0, -1], ['ped_f', -34, -6.6, 1], ['ped_m', 30, -6.4, -1]].forEach(([k, x, z, d]) => { const a = new Actor(gltf[k], { female: k === 'ped_f' }); a.root.position.set(x, 0.12, z); a.dir = d; a.root.rotation.y = d * Math.PI / 2; a.max = 1.15 + Math.random() * 0.3; worlds.street.scene.add(a.root); peds.push(a); });
      for (const k in BARS) if (worlds[k]) people(k);
    }).catch((e) => console.warn('passers-by', e));
  })());
}
function people(k) {
  const w = worlds[k]; if (guests[k] || !gltf.barman || !gltf.ped_m || !gltf.ped_f) return;
  guests[k] = w.guests.map((g) => { const a = new Actor(gltf[g.kind], { female: g.kind === 'ped_f' }); a.root.position.set(g.x, 0, g.z); a.root.rotation.y = g.h; a.sit = g.sit; w.scene.add(a.root); return a; });
  const m = new Actor(gltf.barman); m.root.position.set(w.bar.man.x, 0, w.bar.man.z); m.root.rotation.y = -w.bar.dir * Math.PI / 2; m.barman = true; w.scene.add(m.root); guests[k].push(m);
}
function world(k) {
  if (!worlds[k]) { worlds[k] = BARS[k].make(env); const w = worlds[k]; w.glasses = [makeGlass(), makeGlass()]; w.glasses.forEach((g) => w.scene.add(g)); w.lift = V(w.spot.x, 0, w.spot.z); w.ring = ring(w.scene, w.spot.x, w.spot.z); w.out = ring(w.scene, w.exit.x, w.exit.z, 0x9fd0ff); people(k); }
  return worlds[k];
}
function ring(scene, x, z, c = 0xffc45e) { const m = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.016, 8, 40), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85 })); m.rotation.x = Math.PI / 2; m.position.set(x, 0.03, z); scene.add(m); return m; }

// ---------- panels ----------
function show(html, full) { panel.className = 'panel' + (full ? ' full' : ''); panel.innerHTML = html; }
function menuPanel() {
  show(`<h3>${BARS[where].name}</h3><p>What are we playing?</p>
    <div class="btns"><button class="primary" data-act="game" data-game="drink">${GAMES.drink}</button><button class="primary" data-act="game" data-game="ttt">${GAMES.ttt}</button><button data-act="stand">Not now</button></div>`);
}
function modePanel() {
  const b = BARS[where], best = bestOf(where), t3 = game === 'ttt', ch = challenge && challenge.bar === where ? `<p>${esc(challenge.by)}'s time to beat: <b>${challenge.t.toFixed(2)} s</b></p>` : '';
  show(`<h3>${GAMES[game]}</h3>${t3 ? '<p>Three in a row wins. The loser takes a sip.</p>' : `<p>One glass, ${b.sips} sips. Tap as fast as you can.</p>${best ? `<p>Your best here: <b>${best.toFixed(2)} s</b></p>` : ''}${ch}`}
    <div class="btns"><button class="primary" data-act="solo">${t3 ? `Play against ${CHARS[other()].name}` : 'Drink solo'}</button><button class="primary" data-act="online">${t3 ? 'Play' : 'Duel'} on two phones</button><button data-act="duel">${t3 ? 'Play' : 'Duel'} on one phone</button><button data-act="menu">Back</button></div>`);
}
function resultPanel() {
  if (game === 'ttt') { tttResult(); return; } const b = BARS[where]; if (mode === 'online') { onlineResult(); return; }
  if (mode === 'duel') {
    const w = players[0].done != null ? 0 : 1, names = ['Vaneska', 'Erik'];
    show(`<h3>${names[w]} wins!</h3><div class="big">${players[w].done.toFixed(2)} s</div><p>${names[1 - w]} still had ${players[1 - w].left} sips left.</p><div class="btns"><button class="primary" data-act="duel">Rematch</button><button data-act="switch">Other game</button><button data-act="stand">Get up</button></div>`); return;
  }
  const t = players[0].done, prev = bestOf(where), isBest = !prev || t < prev; if (isBest) store.set('sb_best_' + where, t.toFixed(2));
  let ch = ''; if (challenge && challenge.bar === where) ch = t < challenge.t ? `<p class="good">You beat ${esc(challenge.by)} by ${(challenge.t - t).toFixed(2)} s!</p>` : `<p>${esc(challenge.by)} is still ${(t - challenge.t).toFixed(2)} s faster.</p>`;
  show(`<h3>Glass empty!</h3><div class="big">${t.toFixed(2)} s</div><p>${(b.sips / t).toFixed(1)} sips per second${isBest ? ' · <span class="good">new best!</span>' : ` · best ${prev.toFixed(2)} s`}</p>${ch}
    <div class="btns"><button class="primary" data-act="share">Send as challenge</button><button data-act="solo">Again</button><button data-act="switch">Other game</button><button data-act="stand">Get up</button></div>`);
}
async function share() {
  const t = players[0].done.toFixed(2), url = `${location.origin}${location.pathname}?bar=${where}&t=${t}&by=${encodeURIComponent(CHARS[me].name)}`, msg = `I finished a Skinny Bitch at ${BARS[where].name} in ${t} s. Beat me ❤`, btn = panel.querySelector('[data-act="share"]');
  try { if (navigator.share) { await navigator.share({ text: msg, url }); return; } await navigator.clipboard.writeText(`${msg} ${url}`); if (btn) btn.textContent = 'Link copied!'; } catch (e) { if (e && e.name === 'AbortError') return; window.prompt('Copy this link:', url); }
}
panel.addEventListener('click', (e) => {
  const btn = e.target.closest('button'), act = btn?.dataset.act; if (!act || busy) return;
  if (act === 'game') { game = btn.dataset.game; modePanel(); } else if (act === 'menu') menuPanel(); else if (act === 'switch') { standUp(); openMenu(); } else if (act === 'online') hostMatch(); else if (act === 'retry') { if (invite) connect(); else hostMatch(); } else if (act === 'invite') sendInvite(); else if (act === 'ready') { net?.setReady(); if (state === 'menu') lobby(); else if (state === 'result') resultPanel(); } else if (act === 'pick') begin(btn.dataset.who); else if (act === 'solo' || act === 'duel') startRound(act); else if (act === 'stand') standUp(); else if (act === 'share') share();
});
panel.addEventListener('pointerover', (e) => { const w = e.target.closest('[data-who]')?.dataset.who; if (w) hover = w; });
let hover = null;

// ---------- two phones ----------
const other = () => (me === 'erik' ? 'vaneska' : 'erik');
let netErr = '', opp = null; // opp: the other player's time in this round
const inviteUrl = () => `${location.origin}${location.pathname}?match=${invite.room}&bar=${invite.bar}&host=${me}${invite.game === 'ttt' ? '&game=ttt' : ''}${qs.get('net') === 'local' ? '&net=local' : ''}`;
const NET_ERR = {
  'no-key': 'The server has no Ably key. Add ABLY_API_KEY in Vercel, then redeploy.',
  'key-format': 'ABLY_API_KEY in Vercel is not a complete Ably key. Copy the whole key, including the part after the colon.',
  'key-refused': 'Ably refused the key in Vercel. Copy it again from the Ably dashboard, then redeploy.',
  'key-rights': 'The Ably key may not send messages. Use the key that has both publish and subscribe.',
  'no-server': 'Two-phone duels only work on the published site.',
};
let attempt = 0;
async function connect() {
  netErr = ''; lobby(); const mine = ++attempt;
  try {
    const n = await join({ room: invite.room, host: invite.host, who: me, on: {
      net: (s) => { netErr = s === 'suspended' || s === 'failed' ? 'No connection. Trying again…' : ''; if (state === 'menu' && mode === 'online') lobby(); },
      peer: (up, _, back) => { if (state === 'ttt') { tttPeer(up, back); return; } if (up && where !== 'street') { sitOnline(); sfx.clink(); } if (state === 'menu' && mode === 'online') lobby(); else if (state === 'result' && mode === 'online' && panel.innerHTML) resultPanel(); },
      ready: () => { if (state === 'menu' && mode === 'online') lobby(); else if (state === 'result' && panel.innerHTML) resultPanel(); },
      full: () => { netErr = 'This match already has two players.'; leaveMatch(); lobby(); },
      start: (round, at) => { opp = null; startRound('online', performance.now() + (at - Date.now()), round); },
      board: tttRemote,
      sip: (left) => { const i = players.findIndex((p) => p.k !== me); if (mode === 'online' && i >= 0 && left < players[i].left) drinkAnim(i, left); },
      done: (t) => { if (mode !== 'online' || opp != null) return; opp = t; const i = players.findIndex((p) => p.k !== me); if (i >= 0) drinkAnim(i, 0); if (state === 'drink') finish(); else if (state === 'result' && panel.innerHTML) resultPanel(); },
    } });
    if (mine !== attempt) { n.close(); return; } net = n; if (n.alive()) sitOnline(); // left the bar meanwhile
  } catch (e) {
    if (mine !== attempt) return; net = null; netErr = (NET_ERR[e.message] || 'Could not connect. Check the internet and try again.') + (e.code ? ` (${e.code})` : ''); }
  if (state === 'menu') lobby();
}
function leaveMatch() { attempt++; net?.close(); net = null; }
function hostMatch() { leaveMatch(); invite = { room: newRoom(), bar: where, who: me, host: true, game }; remember(invite); mode = 'online'; connect(); }
function joinInvite() { // opened from a link: straight to the bar stool
  const v = invite; game = v.game; begin(v.who); remember(v); worldReady(v.bar); where = v.bar; worlds[v.bar].scene.add(hero.root); resetGlasses(worlds[v.bar]); openMenu(); mode = 'online'; sfx.place('bar'); title(BARS[v.bar].name); connect();
}
const worldReady = (k) => world(k);
function seats() { const l = worlds[where].bar.dir > 0 ? 0 : 1; return { vaneska: l, erik: 1 - l }; } // Vaneska always on the left of the picture
function sitOnline() { if (state === 'drink' || state === 'countdown' || state === 'ttt') return; const s = seats(); sitDown(hero, s[me]); if (net?.alive()) sitDown(actors[other()], s[other()]); view.cut = true; }
function lobby() {
  if (state !== 'menu') return; const b = BARS[where], up = net && net.alive(), name = CHARS[other()].name;
  if (netErr) { show(`<h3>${b.name}</h3><p>${netErr}</p><div class="btns">${net ? '' : '<button class="primary" data-act="retry">Try again</button>'}<button data-act="solo">Play solo</button><button data-act="stand">Get up</button></div>`); return; }
  if (!net) { show(`<h3>${b.name}</h3><p>Connecting…</p><div class="btns"><button data-act="stand">Get up</button></div>`); return; }
  if (!up) { show(`<h3>Waiting for ${name}</h3><p>${invite.host ? `Send ${name} the link. It opens right here at the bar.` : `${name} is not at the bar right now.`}</p><div class="btns">${invite.host ? '<button class="primary" data-act="invite">Send the link</button>' : ''}<button data-act="stand">Get up</button></div>`); return; }
  show(`<h3>${name} is here!</h3><p>${net.ready ? `Waiting for ${name} to be ready…` : net.peerReady ? `${name} is ready. Are you?` : game === 'ttt' ? `Tic Tac Toe: you play the ${STONES[me]}.` : `First to finish ${b.sips} sips wins.`}</p><div class="btns">${net.ready ? '' : '<button class="primary" data-act="ready">I\'m ready</button>'}<button data-act="stand">Get up</button></div>`);
}
async function sendInvite() {
  const url = inviteUrl(), msg = `I'm waiting for you at ${BARS[invite.bar].name}. ${invite.game === 'ttt' ? 'One round of Tic Tac Toe' : 'One Skinny Bitch'}, you and me ❤`, btn = panel.querySelector('[data-act="invite"]');
  try { if (navigator.share) { await navigator.share({ text: msg, url }); return; } await navigator.clipboard.writeText(`${msg} ${url}`); if (btn) btn.textContent = 'Link copied!'; } catch (e) { if (e && e.name === 'AbortError') return; window.prompt('Copy this link:', url); }
}
function onlineResult() {
  const name = CHARS[other()].name, mine = players.find((p) => p.k === me)?.done, win = mine != null && (opp == null || mine < opp || (mine === opp && invite.host)), up = net && net.alive();
  const line = mine != null && opp != null ? `You ${mine.toFixed(2)} s · ${name} ${opp.toFixed(2)} s` : win ? `${name} did not finish in time.` : `${name} finished in ${opp.toFixed(2)} s.`;
  show(`<h3>${win ? 'You win!' : `${name} wins!`}</h3><div class="big">${(win ? mine : opp).toFixed(2)} s</div><p>${line}</p>${!up ? `<p>${name} has left the bar.</p>` : net.ready ? `<p>Waiting for ${name}…</p>` : net.peerReady ? `<p class="good">${name} wants a rematch!</p>` : ''}
    <div class="btns">${up && !net.ready ? '<button class="primary" data-act="ready">Rematch</button>' : ''}<button data-act="stand">Get up</button></div>`);
}

// ---------- Tic Tac Toe ----------
const STONES = { vaneska: 'limes', erik: 'straws' }, MARK = { vaneska: 'O', erik: 'X' };
let game = 'drink', tt = null, ttRound = 0, score = { vaneska: 0, erik: 0 };
const board = () => { const w = worlds[where]; if (!w.board) { const b = w.bar; w.board = createBoard(b.dir); w.board.root.position.set(b.glassX + b.dir * 0.02, b.y + 0.002, (b.z[0] + b.z[1]) / 2); w.scene.add(w.board.root); } return w.board; };
const tttOn = () => game === 'ttt' && (state === 'ttt' || state === 'result');
function startTtt(round) {
  ttRound = round || ttRound + 1; board().clear(); tt = { cells: Array(9).fill(null), turn: ttRound % 2 ? 'vaneska' : 'erik', winner: null }; // they take turns starting
  state = 'ttt'; view.cut = true; show(''); hud(); tttHud(); sfx.clink(); bot();
}
function tttHud() {
  const s = hudSips.children; ['vaneska', 'erik'].forEach((k, i) => { s[i].textContent = `${CHARS[k].name}\n${STONES[k]} · ${score[k]}`; s[i].classList.toggle('on', state === 'ttt' && tt.turn === k); });
  if (state === 'ttt') hint.textContent = mode === 'duel' ? `${CHARS[tt.turn].name}'s turn` : tt.turn === me ? 'Your turn' : `${CHARS[tt.turn].name} is thinking…`;
}
function place3(k, i) { // returns true when the move was legal
  if (state !== 'ttt' || tt.turn !== k || !(i >= 0 && i < 9) || tt.cells[i]) return false;
  tt.cells[i] = k; board().put(i, k); sfx.clink(); const line = lineOf(tt.cells);
  if (line || full(tt.cells)) tttEnd(line ? k : null, line); else { tt.turn = k === 'erik' ? 'vaneska' : 'erik'; tttHud(); bot(); }
  return true;
}
function tttTap(i) { const k = mode === 'duel' ? tt.turn : me; if (panel.innerHTML) return; if (place3(k, i) && mode === 'online') net?.move(tt.cells.map((c) => (c ? MARK[c] : '-')).join('')); }
function bot() { if (mode !== 'solo' || tt.turn === me) return; const t = tt; setTimeout(() => { if (tt === t && state === 'ttt' && mode === 'solo') place3(other(), botMove(t.cells, other(), me)); }, 750 + Math.random() * 700); }
function tttRemote(b) { // the other phone's board: accept exactly one new stone of theirs
  if (state !== 'ttt' || mode !== 'online' || !/^[XO-]{9}$/.test(b)) return;
  let add = -1; for (let i = 0; i < 9; i++) { const c = tt.cells[i] ? MARK[tt.cells[i]] : '-'; if (b[i] === c) continue; if (c !== '-' || b[i] !== MARK[other()] || add >= 0) return; add = i; }
  if (add >= 0) place3(other(), add);
}
function tttPeer(up, back) {
  const name = CHARS[other()].name;
  if (back) { state = 'menu'; score = { vaneska: 0, erik: 0 }; sitOnline(); hud(); lobby(); return; } // their page was reloaded: start over
  show(up ? '' : `<h3>${name} is gone</h3><p>Waiting for ${name} to come back…</p><div class="btns"><button data-act="stand">Get up</button></div>`);
}
function tttEnd(winner, line) {
  tt.winner = winner; board().line = line; state = 'result'; if (winner) score[winner]++; hud(); tttHud();
  if (winner) { const d = actors[winner === 'erik' ? 'vaneska' : 'erik'].drink; setTimeout(() => { if (state === 'result' && d) { d.want = 1; d.last = performance.now() + 700; d.kick = 1; d.tiltTo = Math.min(0.6, (d.tiltTo || 0) + 0.3); d.glass.userData.set(1 - d.tiltTo); sfx.sip(); } }, 700); setTimeout(sfx.win, 250); }
  const t = tt; setTimeout(() => { if (tt === t && state === 'result') tttResult(); }, 1500);
}
function tttResult() {
  const w = tt.winner, name = CHARS[other()].name, up = net && net.alive(), online = mode === 'online';
  const head = !w ? 'It\'s a draw!' : mode === 'duel' || w !== me ? `${CHARS[w].name} wins!` : 'You win!', loser = w && (w === 'erik' ? 'vaneska' : 'erik');
  const note = !online ? '' : !up ? `<p>${name} has left the bar.</p>` : net.ready ? `<p>Waiting for ${name}…</p>` : net.peerReady ? `<p class="good">${name} wants to play again!</p>` : '';
  show(`<h3>${head}</h3><p>${w ? (loser === me && mode !== 'duel' ? 'You take a sip.' : `${CHARS[loser].name} takes a sip.`) : 'Nobody drinks.'} Vaneska ${score.vaneska} : ${score.erik} Erik</p>${note}
    <div class="btns">${online ? (up && !net.ready ? '<button class="primary" data-act="ready">Play again</button>' : '') : `<button class="primary" data-act="${mode}">Play again</button><button data-act="switch">Other game</button>`}<button data-act="stand">Get up</button></div>`);
}

function hud() {
  const drinking = state === 'drink' || (state === 'result' && game === 'drink');
  if (where !== 'street' && worlds[where].board) worlds[where].board.root.visible = tttOn();
  for (const c of hudSips.children) c.classList.remove('on');
  radar.hidden = !(where === 'street' && (state === 'walk' || state === 'drive'));
  hudTimer.hidden = !drinking; hudBig.hidden = state !== 'countdown'; hudSips.hidden = !(state === 'drink' || state === 'countdown' || state === 'ttt');
  pedals.hidden = !(state === 'drive' && touch); bAct.hidden = true; if (state !== 'walk') stopWalk();
  if (state !== 'walk' && state !== 'drive') hint.textContent = state === 'drink' ? 'Tap! Tap! Tap!' : '';
  $('hud-seek').hidden = state !== 'drink' || mode !== 'solo';
}
function title(s) { place.textContent = s; place.classList.remove('on'); void place.offsetWidth; place.classList.add('on'); }
function stopInput() { input.x = input.y = 0; keys.clear(); lookId = null; stopWalk(); }

// ---------- flow ----------
function toSelect() {
  state = 'select'; where = 'street'; const s = worlds.street.scene;
  for (const [k, x] of [['vaneska', -14.6], ['erik', -13.4]]) { const a = actors[k]; s.add(a.root); a.root.position.set(x, 0.12, -5.7); a.root.rotation.y = x < -14 ? 0.12 : -0.12; a.speed = 0; a.sit = null; a.drink = null; a.root.visible = true; }
  show(`<h3 class="pick-title">Choose your character</h3><div class="picks">${Object.keys(CHARS).map((k) => `<button data-act="pick" data-who="${k}">${CHARS[k].name}</button>`).join('')}</div>`, 'pick');
  panel.className = 'panel pick'; view.snap = true; hud();
}
function begin(who) {
  sfx.start(); me = who; hero = actors[who];
  for (const k in actors) if (k !== who) actors[k].root.removeFromParent(); // only the chosen one walks the city
  pos.copy(hero.root.position); heading = 0; view.yaw = Math.PI; view.pitch = 0.1; view.idle = 0; heading = Math.PI;
  pos.set(-14, 0, -4.9); heading = Math.PI / 2; view.yaw = Math.PI / 2; state = 'walk'; show(''); hud(); view.snap = false; sfx.place('street'); title('Old Town'); tip = clock + 12;
}
async function transit(fn) { if (busy) return; busy = true; stopInput(); fade.classList.add('on'); sfx.door(); await new Promise((r) => setTimeout(r, 380)); try { fn(); } finally { view.snap = true; busy = false; requestAnimationFrame(() => requestAnimationFrame(() => fade.classList.remove('on'))); } }
function enterBar(k) {
  transit(() => { const w = world(k); where = k; w.scene.add(hero.root); pos.set(w.spawn.x, 0, w.spawn.z); heading = view.yaw = w.spawn.h; view.pitch = 0.08; speed = 0; state = 'walk'; armed = false; resetGlasses(w); hud(); sfx.place('bar'); title(BARS[k].name); });
}
function leaveBar() {
  transit(() => { const d = DOORS[where]; where = 'street'; worlds.street.scene.add(hero.root); pos.set(d.x, 0, d.z + 1.5); heading = view.yaw = 0; view.yaw = pos.x < 0 ? 0.9 : -0.9; heading = view.yaw; speed = 0; state = 'walk'; armed = false; hud(); sfx.place('street'); title('Old Town'); });
}
function resetGlasses(w) { w.glasses.forEach((g, i) => { g.userData.set(1); g.visible = i === 0; g.quaternion.identity(); g.position.set(w.bar.glassX, w.bar.y + 0.075, w.bar.z[i]); }); w.ring.visible = w.out.visible = true; }
function sitDown(a, i) {
  const w = worlds[where], b = w.bar; w.scene.add(a.root); a.root.visible = true; a.speed = 0; a.sit = b.seatY; a.root.position.set(b.seatX, 0, b.z[i]); a.root.rotation.y = b.dir * Math.PI / 2; a.root.updateMatrixWorld();
  const g = w.glasses[i]; g.visible = true; g.userData.set(1);
  a.drink = { rest: V(b.glassX, b.y + 0.075, b.z[i] + b.dir * 0.09), lift: 0, want: 0, tilt: 0, glass: g, last: 0 };
}
function openMenu() { state = 'menu'; mode = 'solo'; ttRound = 0; score = { vaneska: 0, erik: 0 }; stopInput(); const w = worlds[where]; w.ring.visible = w.out.visible = false; sitDown(hero, 0); view.cut = true; hud(); if (invite) return; menuPanel(); }
function standUp() {
  if (mode === 'online') { leaveMatch(); invite = null; remember(null); mode = 'solo'; }
  const w = worlds[where]; for (const k in actors) { actors[k].sit = null; actors[k].drink = null; actors[k].dk = 0; if (actors[k] !== hero) actors[k].root.removeFromParent(); }
  resetGlasses(w); pos.set(w.spot.x, 0, w.spot.z); if (w.bar.dir > 0) pos.x -= 0.5; else pos.x += 0.55; heading = view.yaw = 0; state = 'walk'; armed = false; show(''); view.snap = true; hud();
}
function startRound(m, at = 0, round = 0) {
  if (mode === 'online' && m !== 'online') { leaveMatch(); invite = null; remember(null); }
  mode = m; const n = BARS[where].sips, w = worlds[where];
  if (game === 'ttt') { const s = seats(); for (const k in s) if (!actors[k].drink || actors[k].root.parent !== w.scene || state === 'menu') sitDown(actors[k], s[k]); players = []; startTtt(round); return; }
  players = (m !== 'solo' ? ['vaneska', 'erik'] : [me]).map((k) => ({ k, left: n, done: null }));
  if (m !== 'solo') { const s = seats(); for (const k in s) sitDown(actors[k], s[k]); } else { for (const k in actors) if (k !== me) { actors[k].root.removeFromParent(); actors[k].drink = null; } sitDown(hero, 0); w.glasses[1].visible = false; }
  state = 'countdown'; tCount = at ? at - 3000 : performance.now(); lastBeep = 0; elapsed = 0; view.cut = true; show(''); hud(); sipsHud();
}
function sipsHud() { const s = hudSips.children, l = (p, who) => `${who ? who + '\n' : ''}${p.left ? p.left + ' sips' : 'empty!'}`; if (mode !== 'solo') { s[0].textContent = l(players[0], 'Vaneska'); s[1].textContent = l(players[1], 'Erik'); } else { s[0].textContent = l(players[0], ''); s[1].textContent = ''; } $('hud-seek').firstElementChild.style.width = (100 * (1 - players[0].left / BARS[where].sips)) + '%'; }
function sip(i) {
  const p = players[i]; if (state !== 'drink' || !p || !p.left) return;
  drinkAnim(i, p.left - 1); if (mode === 'online') net?.sip(p.left);
  if (!p.left) { p.done = (performance.now() - tStart) / 1000; if (mode === 'online') { p.done = Math.max(0.01, Math.round(p.done * 1000) / 1000); net?.done(p.done); } finish(); }
}
function drinkAnim(i, left) {
  const p = players[i]; p.left = left; const n = BARS[where].sips, d = actors[p.k].drink; d.want = 1; d.last = performance.now(); d.kick = 1; view.punch = Math.min(1, view.punch + 0.35); sfx.sip();
  d.glass.userData.set(p.left / n); d.tiltTo = 1 - p.left / n;
  sipsHud();
}
function finish() {
  { elapsed = players.find((p) => p.done != null)?.done ?? opp; state = 'result'; drunk = Math.min(1, drunk + (where === 'bukowski' ? 0.55 : 0.4)); hudTimer.textContent = elapsed.toFixed(2); hud(); for (const q of players) actors[q.k].drink.want = 0; setTimeout(() => { sfx.clink(); sfx.win(); }, 420); setTimeout(() => { if (state === 'result') { hudTimer.hidden = true; resultPanel(); } }, 1100); }
}

// ---------- input: tap to walk, drag to look ----------
let lookId = null, lookP = null, armed = true, path = null, goal = null, marker = null, stuck = 0, best = Infinity;
const mySeat = () => (mode === 'online' ? players.findIndex((p) => p.k === me) : 0);
cv.addEventListener('pointerdown', (e) => {
  e.preventDefault(); if (busy) return;
  if (state === 'drink') { sip(mode === 'duel' ? (e.clientX > modal.clientWidth / 2 ? 1 : 0) : mySeat()); return; }
  if (state === 'ttt') { aim(e.clientX, e.clientY); tttTap(board().cell(ray)); return; }
  if ((state !== 'walk' && state !== 'drive') || lookId !== null) return;
  cv.setPointerCapture?.(e.pointerId); lookId = e.pointerId; lookP = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), drag: false };
});
cv.addEventListener('pointermove', (e) => {
  if (e.pointerId !== lookId) return;
  if (!lookP.drag) { if (Math.hypot(e.clientX - lookP.x0, e.clientY - lookP.y0) < 9) return; lookP.drag = true; lookP.x = e.clientX; lookP.y = e.clientY; }
  const k = e.pointerType === 'mouse' ? 0.0045 : 0.0065; view.yaw -= (e.clientX - lookP.x) * k; view.pitch = clamp(view.pitch + (e.clientY - lookP.y) * k * 0.7, -0.25, 0.75); lookP.x = e.clientX; lookP.y = e.clientY; view.idle = 0;
});
cv.addEventListener('pointerup', (e) => { if (e.pointerId !== lookId) return; const tap = !lookP.drag && performance.now() - lookP.t < 700; lookId = null; if (tap && state === 'walk' && !busy) walkTo(e.clientX, e.clientY); });
cv.addEventListener('pointercancel', (e) => { if (e.pointerId === lookId) lookId = null; });
for (const b of pedals.children) { const [ax, v] = b.dataset.p.split(':'); const set = (on) => (e) => { e.preventDefault(); if (on) b.setPointerCapture?.(e.pointerId); input[ax] = on ? +v : 0; b.classList.toggle('on', on); }; b.addEventListener('pointerdown', set(true)); b.addEventListener('pointerup', set(false)); b.addEventListener('pointercancel', set(false)); b.addEventListener('contextmenu', (e) => e.preventDefault()); }

const ray = new THREE.Raycaster();
const box = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(V(x0, y0, z0), V(x1, y1, z1));
function targets() { // big, thumb-friendly things to tap
  if (where === 'street') { const c = worlds.street.drive.box, K = DOORS.kozicka, B = DOORS.bukowski;
    return [[box(K.x - 4.6, 0, -9.3, K.x + 4.6, 5.4, -8.2), 'door', K], [box(8, 0, -9.3, 19, 7.6, -8.2), 'door', B], [box(K.x - 0.8, 0, -8.8, K.x + 0.8, 2.6, -7.3), 'door', K], [box(B.x - 1.2, 0, -8.8, B.x + 1.2, 3, -7.3), 'door', B], [box(c.x0 - 0.15, 0, c.z0 - 0.15, c.x1 + 0.15, 1.7, c.z1 + 0.15), 'car', worlds.street.drive.g.position]]; }
  const w = worlds[where], koz = where === 'kozicka';
  return [[koz ? box(0.35, 0.05, -7, 3, 2.9, 3) : box(-4, 0.05, -3.1, -0.9, 3.2, 2.5), 'seat', w.spot], [box(w.spot.x - 0.45, 0, w.spot.z - 0.45, w.spot.x + 0.45, 0.1, w.spot.z + 0.45), 'seat', w.spot], [box(w.exit.x - 0.9, 0, w.exit.z - 0.35, w.exit.x + 0.9, 2.5, w.exit.z + 0.7), 'exit', w.exit]];
}
const roam = () => { const w = worlds[where]; return where === 'street' ? { x0: -END - 1, x1: END + 1, z0: -FRONT + 0.68, z1: FRONT - 0.68 } : { x0: w.bounds.x0 - 0.1, x1: w.bounds.x1, z0: w.bounds.z0, z1: w.exit.z + 0.05 }; };
function aim(px, py) { const rc = cv.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((px - rc.left) / rc.width * 2 - 1, 1 - (py - rc.top) / rc.height * 2), cam); }
function walkTo(px, py) {
  aim(px, py);
  const o = ray.ray.origin, d = ray.ray.direction, b = roam(), hit = V();
  let far = d.y < -0.001 ? (pos.y - o.y) / d.y : 40; far = Math.min(far, 40); // sky: just walk that way
  for (const [c, lo, hi] of [['x', b.x0, b.x1], ['z', b.z0, b.z1]]) { if (d[c] < 0) far = Math.min(far, Math.max(0, (lo - o[c]) / d[c])); if (d[c] > 0) far = Math.min(far, Math.max(0, (hi - o[c]) / d[c])); }
  let kind = 'floor', to = o.clone().addScaledVector(d, far), near = far + 0.9;
  for (const [bx, k, p] of targets()) { if (bx.containsPoint(o) || !ray.ray.intersectBox(bx, hit)) continue; const t = hit.distanceTo(o); if (t < near) { near = t; kind = k; to = V(p.x, 0, p.z); } }
  go(to, kind);
}
function go(to, kind) {
  if (kind === 'car' && carNear()) { action(); return; }
  const w = worlds[where], street = where === 'street';
  path = route(pos, to, street ? w.solids.concat(w.drive.box) : w.solids, street ? 0.36 : 0.27, roam(), street ? 0.3 : 0.1); goal = { kind, x: to.x, z: to.z }; stuck = 0; best = Infinity;
  if (kind !== 'floor') armed = true; if (!path.length) { goal = path = null; return; }
  let len = 0, a = pos; for (const p of path) { len += Math.hypot(p.x - a.x, p.z - a.z); a = p; } goal.run = street && len > 6;
  if (!marker) { marker = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.25, 32), new THREE.MeshBasicMaterial({ color: 0xffd58a, transparent: true, depthWrite: false })); marker.rotation.x = -Math.PI / 2; }
  w.scene.add(marker); marker.visible = true; marker.position.set(a.x, (street && Math.abs(a.z) > KERB ? 0.12 : 0) + 0.035, a.z);
}
function stopWalk() { path = goal = null; if (marker) marker.visible = false; }
function follow(dt) { // steer along the path; returns wanted heading and speed factor
  while (path.length && Math.hypot(path[0].x - pos.x, path[0].z - pos.z) < (path.length > 1 ? 0.3 : 0.12)) path.shift();
  if (!path.length) { const k = goal.kind; stopWalk(); if (k === 'car' && carNear()) action(); return null; }
  if (goal.kind === 'car' && carNear()) { stopWalk(); action(); return null; }
  let left = 0, a = pos; for (const p of path) { left += Math.hypot(p.x - a.x, p.z - a.z); a = p; }
  if (left < best - 0.05) { best = left; stuck = 0; } else if ((stuck += dt) > 1.6) { stopWalk(); return null; }
  const h = Math.atan2(path[0].x - pos.x, path[0].z - pos.z), off = Math.abs(wrap(h - heading));
  const m = marker.material; m.opacity = 0.65 + 0.3 * Math.sin(clock * 6); marker.scale.setScalar(1 + 0.12 * Math.sin(clock * 6));
  return { h, k: Math.max(0.12, 1 - off / 1.4) * Math.min(1, 0.3 + left * 1.2), run: goal.run && left > 1.5 };
}
bAct.addEventListener('pointerdown', (e) => { e.preventDefault(); action(); });
const norm = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key), MOVE = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 'a', 's', 'd', 'Shift', ' '];
window.addEventListener('keydown', (e) => {
  if (!running) return; const k = norm(e); if (k === 'Escape') { close(); return; }
  if ((state === 'walk' || state === 'drive') && MOVE.includes(k)) { keys.add(k); e.preventDefault(); }
  if (e.repeat) return; if (k === 'e' || k === 'f') action();
  if (state === 'ttt' && k >= '1' && k <= '9') tttTap(k - 1);
  if (state === 'drink') { if (mode === 'solo' && (k === ' ' || k === 'Enter')) { sip(0); e.preventDefault(); } if (mode === 'duel' && k === 'a') sip(0); if (mode === 'duel' && k === 'l') sip(1); }
});
window.addEventListener('keyup', (e) => keys.delete(norm(e))); window.addEventListener('blur', () => keys.clear());
const has = (...k) => k.some((x) => keys.has(x));
function axes() { let x = input.x + (has('ArrowRight', 'd') ? 1 : 0) - (has('ArrowLeft', 'a') ? 1 : 0), y = -input.y + (has('ArrowUp', 'w') ? 1 : 0) - (has('ArrowDown', 's') ? 1 : 0); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } return [x, y]; }

// ---------- car ----------
const carNear = () => where === 'street' && Math.hypot(pos.x - worlds.street.drive.g.position.x, pos.z - worlds.street.drive.g.position.z) < 2.7;
function action() {
  if (busy) return; const d = worlds.street?.drive; if (!d) return;
  if (state === 'walk' && where !== 'street') { leaveBar(); return; }
  if (state === 'walk' && carNear()) { state = 'drive'; hero.root.visible = false; speed = 0; d.v = 0; d.g.userData.beams.forEach((o) => { o.visible = true; }); sfx.door(); view.idle = 9; stopWalk(); hud(); }
  else if (state === 'drive' && Math.abs(d.v) < 4) {
    const h = d.g.rotation.y; d.v = 0; input.x = input.y = 0; d.setBox(); sfx.motor(false); sfx.door();
    for (const s of [1, -1]) { pos.set(d.g.position.x + Math.cos(h) * 1.5 * s, 0, d.g.position.z - Math.sin(h) * 1.5 * s); const t = pos.clone(); pushOut(t, 0.3, worlds.street.solids); if (t.distanceTo(pos) < 0.05) break; pos.copy(t); }
    heading = h; hero.root.visible = true; state = 'walk'; d.g.userData.beams.forEach((o) => { o.visible = false; }); hud();
  }
}
function driveCar(dt) {
  const d = worlds.street.drive, [ix, iy] = axes(), g = d.g, brake = has(' ');
  const acc = iy > 0 ? (d.v < 0 ? 16 : 8.5 * (1 - d.v / 21)) : iy < 0 ? (d.v > 0 ? 15 : 5 * (1 + d.v / 6)) : 0;
  d.v += acc * iy * dt * Math.sign(iy || 1) * Math.sign(iy || 1); if (!iy) d.v *= Math.exp(-dt * 0.7); if (brake) d.v *= Math.exp(-dt * 4);
  d.steer = damp(d.steer, ix * lerp(0.62, 0.2, Math.min(1, Math.abs(d.v) / 18)), 7, dt);
  g.rotation.y -= d.v / 2.5 * Math.tan(d.steer) * dt; const h = g.rotation.y, f = V(Math.sin(h), 0, Math.cos(h)); g.position.addScaledVector(f, d.v * dt);
  const solids = worlds.street.solids.concat(worlds.street.carBoxes()); let hit = false;
  for (const o of [1.15, -1.15]) { const p = g.position.clone().addScaledVector(f, o), q = p.clone(); if (pushOut(p, 0.85, solids)) { hit = true; const push = p.sub(q); g.position.add(push); if (push.length() > 0.001) g.rotation.y += clamp((push.x * Math.cos(h) - push.z * Math.sin(h)) * o * 0.35, -0.06, 0.06); } }
  if (hit && Math.abs(d.v) > 3) { sfx.crash(); view.punch = 1; d.v *= -0.22; } else if (hit) d.v *= 0.8;
  g.position.x = clamp(g.position.x, -END, END); g.position.y = Math.abs(g.position.z) > KERB ? 0.1 : 0; g.rotation.z = damp(g.rotation.z, d.steer * d.v * 0.006, 6, dt); g.rotation.x = damp(g.rotation.x, -acc * iy * 0.0022, 6, dt);
  d.setBox(); pos.copy(g.position); sfx.motor(true, d.v);
  if (view.idle > 0.8 && Math.abs(d.v) > 0.5) view.yaw += wrap(h + (d.v < -0.5 ? Math.PI : 0) - view.yaw) * (1 - Math.exp(-dt * 3));
  hint.textContent = Math.abs(d.v) > 0.4 ? `${Math.round(Math.abs(d.v) * 3.6)} km/h` : (touch ? '' : 'W A S D to drive · E to get out');
  bAct.hidden = Math.abs(d.v) >= 4; bAct.textContent = 'Exit';
}

// ---------- on foot ----------
function walk(dt) {
  const w = worlds[where], indoor = where !== 'street', [ix, iy0] = axes(), mag = Math.hypot(ix, iy0); if (mag > 0.12) stopWalk(); const way = path ? follow(dt) : null, iy = way ? 1 : iy0; if (state !== 'walk') return;
  const run = !indoor && (has('Shift') || (way && way.run)), max = indoor ? 1.45 : run ? 4.7 : 1.75, want = way ? max * way.k : mag > 0.12 ? max * Math.max(0.45, mag) : 0;
  speed = damp(speed, want, want > speed ? 6 : 9, dt);
  if (want) { const wob = drunk * Math.sin(clock * 1.9) * 0.28, a = way ? way.h + wob * 0.6 : view.yaw + Math.atan2(-ix, iy) + wob; heading += wrap(a - heading) * (1 - Math.exp(-dt * (run ? 7 : 9))); }
  const from = { x: pos.x, z: pos.z }; pos.x += Math.sin(heading) * speed * dt; pos.z += Math.cos(heading) * speed * dt;
  let solids = w.solids; if (!indoor) solids = solids.concat(worlds.street.carBoxes(), worlds.street.drive.box);
  pushOut(pos, indoor ? 0.24 : 0.3, solids);
  if (dt > 0) { const real = Math.hypot(pos.x - from.x, pos.z - from.z) / dt; if (real < speed - 0.05) speed = damp(speed, real, 14, dt); } // legs match the way actually covered
  if (!indoor) { pos.x = clamp(pos.x, -END - 2, END + 2); for (const p of peds) { const dx = pos.x - p.root.position.x, dz = pos.z - p.root.position.z, l = Math.hypot(dx, dz); if (l < 0.55 && l > 0.001) { pos.x += dx / l * (0.55 - l); pos.z += dz / l * (0.55 - l); } } }
  pos.y = indoor ? 0 : damp(pos.y, Math.abs(pos.z) > KERB - 0.05 ? 0.12 : 0, 16, dt);
  hero.speed = speed; hero.root.position.copy(pos); hero.root.rotation.y = heading; hero.stagger = drunk;
  if (view.idle > 1.4 && speed > 0.6 && iy > -0.3) view.yaw += wrap(heading - view.yaw) * (1 - Math.exp(-dt * 1.3 * (0.3 + 0.7 * Math.max(0, iy)))); // camera drifts behind you

  let near = null;
  if (indoor) {
    const dS = Math.hypot(pos.x - w.spot.x, pos.z - w.spot.z), dE = Math.hypot(pos.x - w.exit.x, pos.z - w.exit.z);
    if (!armed && dS > 0.75 && dE > 0.75) armed = true;
    const on = (k) => armed && (!goal || goal.kind === k); if (on('seat') && dS < 0.42) { openMenu(); return; } if (on('exit') && (dE < 0.65 || pos.z > w.exit.z - 0.35 && Math.abs(pos.x - w.exit.x) < 0.95)) { leaveBar(); return; }
    near = 'Tap the bar to sit down';
  } else {
    let dm = 99; for (const k in DOORS) { const d = Math.hypot(pos.x - DOORS[k].x, pos.z - DOORS[k].z); dm = Math.min(dm, d); if (armed && (!goal || (goal.kind === 'door' && goal.x === DOORS[k].x)) && d < 0.75) { enterBar(k); return; } } if (dm > 1.2) armed = true;
    near = carNear() ? (touch ? 'Your car' : 'Press E to get in') : drunk > 0.35 ? 'Feeling it? Find the next bar' : clock < tip ? 'Tap where to go · drag to look around' : 'Find Kozička or Bukowski';
  }
  hint.textContent = near; bAct.hidden = !indoor && !carNear(); bAct.textContent = indoor ? 'Leave' : 'Drive';
}

// ---------- camera ----------
let clock = 0, tip = 0;
function camera(dt) {
  view.idle += dt; view.punch = damp(view.punch, 0, 7, dt);
  const tall = cam.aspect < 1; let fov = tall ? 66 : 56;
  const P = V(), L = V();
  if (state === 'select' || state === 'loading') {
    const d = tall ? Math.max(3.7, 2.55 / cam.aspect) : 3.7; P.set(-14 + Math.sin(clock * 0.3) * 0.35, 1.35, -5.7 + d); L.set(-14, tall ? 0.78 : 1.05, -5.7); fov = 42;
  } else if (state === 'walk' || state === 'drive') {
    const inCar = state === 'drive', indoor = where !== 'street', y = view.yaw, fw = V(Math.sin(y), 0, Math.cos(y)), rt = V(-Math.cos(y), 0, Math.sin(y));
    const dist = (inCar ? 6.2 : indoor ? 2.3 : 3.1 + clamp((speed - 2) / 2.5, 0, 1) * 0.5) * (tall ? 1.12 : 1), hgt = inCar ? 1.5 : 1.5, sh = inCar ? 0 : tall ? (indoor ? 0.16 : 0.22) : 0.45, pc = view.pitch + (inCar ? 0.12 : 0);
    L.copy(pos).addScaledVector(rt, sh); L.y += hgt; const target = L.clone();
    P.copy(L).addScaledVector(fw, -Math.cos(pc) * dist); P.y += Math.sin(pc) * dist;
    // keep the camera out of the walls
    const b = indoor ? worlds[where].bounds : { x0: -END - 3, x1: END + 3, z0: -FRONT + 0.75, z1: FRONT - 0.75, top: 30 }; let k = 1;
    for (const [c, lo, hi] of [['x', b.x0, b.x1], ['z', b.z0, b.z1], ['y', 0.3, b.top]]) { const d = P[c] - L[c]; if (P[c] < lo && d < 0) k = Math.min(k, (lo - L[c]) / d); if (P[c] > hi && d > 0) k = Math.min(k, (hi - L[c]) / d); }
    k = clamp(k, 0.22, 1); view.k = view.snap || view.k === undefined ? k : k < view.k ? damp(view.k, k, 22, dt) : damp(view.k, k, 3, dt); k = view.k;
    P.sub(L).multiplyScalar(k).add(L); P.y += Math.max(0, 0.6 - k) * 0.5;
    for (const [c, lo, hi] of [['x', b.x0, b.x1], ['z', b.z0, b.z1]]) P[c] = clamp(P[c], lo - 0.1, hi + 0.1);
    let lift = 0;
    if (!indoor) for (const c of worlds.street.carBoxes().concat(inCar ? [] : worlds.street.drive.box, worlds.street.parked)) if (P.x > c.x0 - 0.4 && P.x < c.x1 + 0.4 && P.z > c.z0 - 0.4 && P.z < c.z1 + 0.4) lift = Math.max(lift, 2.05 - P.y); // look over cars, not through them
    view.lift = view.snap ? lift : damp(view.lift || 0, lift, 5, dt); P.y += view.lift;
    L.copy(target).addScaledVector(fw, 3); L.y -= Math.sin(pc) * 3;
    if (speed > 3) fov += 5; if (inCar) fov += Math.min(12, Math.abs(worlds.street.drive.v) * 0.6);
    if (drunk > 0 && !inCar) { P.y += Math.sin(clock * 1.3) * 0.06 * drunk; L.addScaledVector(rt, Math.sin(clock * 0.9) * 0.5 * drunk); fov += Math.sin(clock * 0.7) * 6 * drunk; }
  } else { // at the bar: cinematic shot from behind the counter
    const w = worlds[where], b = w.bar, duel = (mode === 'duel' && state !== 'menu') || (mode === 'online' && (state !== 'menu' || (net && net.alive()))), cz = duel ? (b.z[0] + b.z[1]) / 2 : hero.root.position.z, k = (tall ? (duel ? 1.75 : 1.15) : duel ? 1.35 : 1);
    const a = (duel ? 0.12 : 0.62) + Math.sin(clock * 0.22) * (duel ? 0.12 : 0.22), r = 1.42 * k;
    P.set(b.seatX + b.dir * Math.min(Math.cos(a) * r, 2.15), 1.52 + (duel ? 0.1 : 0), cz + Math.sin(a) * r); L.set(b.seatX + b.dir * 0.12, b.seatY + 0.60 - (state === 'menu' || state === 'result' ? (tall ? 0.22 : 0.1) : tall ? 0.1 : 0.02), cz); fov = (duel && tall ? 62 : 46) - view.punch * 2.5;
  }
  if (tttOn()) { // from the barman's side, over the board, both players in the picture
    const b = worlds[where].bar, c = board().root.position, done = state === 'result', sw = Math.sin(clock * 0.25) * 0.03;
    P.set(c.x + b.dir * (tall ? 1.2 : 0.86), b.y + (tall ? 0.86 : 0.62), c.z + sw); L.set(c.x - b.dir * 0.3, b.y + (done ? -0.16 : tall ? 0 : 0.04), c.z); fov = tall ? 66 : 56;
  }
  const key = state === 'walk' || state === 'drive' ? 'free' : state === 'select' ? 'sel' : 'bar';
  if (view.snap || view.cut) { view.pos.copy(P); view.look.copy(L); view.fov = fov; view.snap = view.cut = false; view.off = V(); view.offL = V(); }
  else if (key === 'free') { // locked to the character; only a change of mode is eased
    if (view.key !== state + key) { view.off = view.pos.clone().sub(P); view.offL = view.look.clone().sub(L); }
    const k = Math.exp(-dt * 5); view.off.multiplyScalar(k); view.offL.multiplyScalar(k);
    view.pos.copy(P).add(view.off); view.look.copy(L).add(view.offL); view.fov = damp(view.fov, fov, 5, dt);
  } else { const k = 3.5; for (const c of ['x', 'y', 'z']) { view.pos[c] = damp(view.pos[c], P[c], k, dt); view.look[c] = damp(view.look[c], L[c], k, dt); } view.fov = damp(view.fov, fov, 5, dt); }
  view.key = state + key; cam.position.copy(view.pos); const s = view.punch * 0.008; cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s; cam.lookAt(view.look);
  if (drunk > 0 && key === 'free') cam.rotateZ(Math.sin(clock * 0.8) * 0.05 * drunk);
  cam.fov = view.fov; cam.updateProjectionMatrix();
}

// ---------- frame ----------
function drinking(dt) {
  const n = performance.now();
  if (state === 'countdown') { const left = 3 - (n - tCount) / 1000; if (left <= 0) { state = 'drink'; tStart = mode === 'online' ? tCount + 3000 : n; sfx.beep(true); hud(); } else { const c = Math.ceil(left); if (c !== lastBeep) { lastBeep = c; sfx.beep(false); hudBig.innerHTML = `${c}<small>${mode === 'duel' ? 'Each taps their own side' : 'Get ready to tap'}</small>`; } } }
  if (state === 'drink') { elapsed = (n - tStart) / 1000; hudTimer.textContent = elapsed.toFixed(2); }
  for (const k in actors) { const d = actors[k].drink; if (!d) continue; if (n - d.last > 900) d.want = 0; d.lift = clamp(d.lift + (d.want ? 1 : -1) * dt * (d.want ? 5 : 2.4), 0, 1); d.kick = damp(d.kick || 0, 0, 14, dt); d.tilt = damp(d.tilt, (d.tiltTo || 0) + d.kick * 0.1, 12, dt); }
}
let last = 0;
function frame(t) {
  if (!running) return; requestAnimationFrame(frame);
  const raw = Math.min(0.25, (t - last) / 1000 || 0), dt = Math.min(0.1, raw); last = t; clock += dt; if (state === 'loading' || document.hidden) return;
  if (!busy) governor(raw);
  drunk = Math.max(0, drunk - dt / 70);
  const w = worlds[where];
  if (!busy) { if (state === 'walk') walk(dt); else if (state === 'drive') driveCar(dt); }
  if (state === 'countdown' || state === 'drink' || state === 'result' || state === 'menu' || state === 'ttt') drinking(dt);
  if (tttOn()) board().update(dt, clock);
  for (const k in actors) { const a = actors[k]; if (a.root.parent && a.root.visible) { a.look = state === 'select' ? Math.sin(clock * 0.5 + (k === 'erik' ? 2 : 0)) * 0.22 : 0; a.update(dt); } }
  if (hero && state === 'walk' && hero.step) sfx.step(speed > 3);
  if (where === 'street') {
    worlds.street.front.intensity = damp(worlds.street.front.intensity, state === 'select' ? 16 : 0, 4, dt);
    const folk = [pos, ...peds.map((p) => p.root.position)]; worlds.street.update(dt, state === 'select' ? V(-14, 0, -5) : pos, cam.position, state === 'drive' ? folk.slice(1) : folk);
    for (const p of peds) { const q = p.root.position, dx = pos.x - q.x, block = Math.abs(pos.z - q.z) < 0.7 && dx * p.dir > 0 && dx * p.dir < 1.3 && state === 'walk'; p.speed = damp(p.speed, block ? 0 : p.max, 6, dt); p.look = block ? 0.3 : 0; q.x += p.dir * p.speed * dt; if (q.x * p.dir > END) { p.dir *= -1; p.root.rotation.y = p.dir * Math.PI / 2; } if (q.distanceTo(cam.position) < 34) p.update(dt); }
    if (state !== 'select') map();
  } else {
    for (const g of guests[where] || []) { g.look = Math.sin(clock * 0.4 + g.root.position.z) * 0.35; g.update(dt); }
    const h = hero.root.position; w.key.target.position.set(h.x, 0.9, h.z); w.key.position.set(h.x * 0.6 - w.bar.dir * 0.4, 2.7, h.z + 1.4); const s = 1 + Math.sin(clock * 3) * 0.06; w.ring.scale.setScalar(s); w.out.scale.setScalar(s);
  }
  camera(dt);
  renderer.toneMappingExposure = { street: 1.12, kozicka: 0.74, bukowski: 0.8 }[where];
  pass.scene = w.scene; if (useBloom) composer.render(dt); else renderer.render(w.scene, cam);
}
function map() {
  const g = rctx, S = 220, R = 110, sc = 3.1, y = view.yaw, fx = Math.sin(y), fz = Math.cos(y);
  const to = (x, z) => { const dx = x - pos.x, dz = z - pos.z; return [R + (-dx * fz + dz * fx) * sc, R - (dx * fx + dz * fz) * sc]; };
  g.clearRect(0, 0, S, S); g.save(); g.beginPath(); g.arc(R, R, R, 0, 7); g.clip(); g.fillStyle = 'rgba(20,24,30,.86)'; g.fillRect(0, 0, S, S);
  const quad = (x0, z0, x1, z1, c) => { g.fillStyle = c; g.beginPath(); [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].forEach(([x, z], i) => { const p = to(x, z); i ? g.lineTo(...p) : g.moveTo(...p); }); g.fill(); };
  quad(-66, -9, 66, 9, '#6d6a64'); quad(-66, -4.4, 66, 4.4, '#34363c');
  for (const c of worlds.street.traffic) { const p = to(c.g.position.x, c.g.position.z); g.fillStyle = '#c9c9c9'; g.fillRect(p[0] - 3, p[1] - 3, 6, 6); }
  const mark = (x, z, c, ch) => { let [px, py] = to(x, z); const d = Math.hypot(px - R, py - R); if (d > R - 15) { px = R + (px - R) / d * (R - 15); py = R + (py - R) / d * (R - 15); } g.fillStyle = c; g.beginPath(); g.arc(px, py, 12, 0, 7); g.fill(); g.fillStyle = '#111'; g.font = 'bold 16px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, px, py + 1); };
  mark(DOORS.kozicka.x, DOORS.kozicka.z, '#ffb84d', 'K'); mark(DOORS.bukowski.x, DOORS.bukowski.z, '#e8907a', 'B'); if (state === 'walk') mark(worlds.street.drive.g.position.x, worlds.street.drive.g.position.z, '#8fc7ff', '▴');
  g.translate(R, R); g.rotate(-(state === 'drive' ? wrap(worlds.street.drive.g.rotation.y - y) : wrap(heading - y))); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -12); g.lineTo(-8, 9); g.lineTo(0, 4); g.lineTo(8, 9); g.fill(); g.restore();
}
function close() { if (net || mode === 'online') { leaveMatch(); if (mode === 'online' && state !== 'select') standUp(); } running = false; modal.hidden = true; document.body.classList.remove('playing'); stopInput(); sfx.motor(false); sfx.pause(); }
$('game-close').addEventListener('click', close);
export async function open() {
  modal.hidden = false; document.body.classList.add('playing'); resize();
  if (!running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
  if (state !== 'loading') { if (state !== 'select') sfx.start(); return; }
  try { await load(); } catch (e) { ready = null; close(); throw e; }
}
if (qs.has('debug')) window.__game = { pos, view, get state() { return state; }, get where() { return where; }, get net() { return net; }, get goal() { return goal; }, get players() { return players; }, get opp() { return opp; }, get tt() { return tt; }, get score() { return score; }, tttTap, cellAt(i) { const p = board().centre(i).project(cam); return [(p.x + 1) / 2 * cv.clientWidth, (1 - p.y) / 2 * cv.clientHeight]; }, go, walkTo, get slow() { return [ratio, useBloom]; }, enterBar, openMenu, startRound, sip, action, leaveBar, standUp, worlds, actors, renderer, cam, V3: THREE.Vector3, Cam: THREE.PerspectiveCamera, setYaw(y) { heading = view.yaw = y; }, begin, set drunk(v) { drunk = v; } };
