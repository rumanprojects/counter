// Skinny Bitch Run — a small top-down street with two bars.
// Walk into a bar, then tap as fast as you can to finish the drink.
(() => {
  const cv = document.getElementById('game');
  const wrap = document.getElementById('game-wrap');
  const panel = document.getElementById('panel');
  const ctx = cv.getContext('2d');
  const W = 360, H = 480;
  const HUD = 'Haettenschweiler, "Arial Narrow Bold", Impact, "Arial Narrow", sans-serif';

  const BARS = {
    kozicka: {
      name: 'Kozička', sips: 25, door: { x: 91, y: 184 },
      roof: '#3b2a2a', neon: '#ff4d6d', wall: ['#3a1518', '#1d0a0c'], counter: '#5a3420',
    },
    bukowski: {
      name: 'Bukowski', sips: 40, door: { x: 269, y: 184 },
      roof: '#27332c', neon: '#ffd166', wall: ['#24503a', '#10241a'], counter: '#3d2a1c',
    },
  };
  const P1 = 'Vaneska', P2 = 'Him';

  // ---------- challenge link (?bar=kozicka&t=3.42&by=Name) ----------
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const qs = new URLSearchParams(location.search);
  let challenge = null;
  {
    const t = parseFloat(qs.get('t'));
    const bar = qs.get('bar');
    if (BARS[bar] && t > 0 && t < 600) {
      challenge = { bar, t, by: (qs.get('by') || 'Someone').slice(0, 20) };
      const b = document.getElementById('challenge-banner');
      b.hidden = false;
      b.textContent = `${challenge.by} finished a Skinny Bitch at ${BARS[bar].name} in ${t.toFixed(2)} s. Go beat it!`;
    }
  }

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  };
  const bestOf = (bar) => parseFloat(store.get('sb_best_' + bar)) || null;

  // ---------- state ----------
  let state = 'title'; // title | street | menu | countdown | drink | result
  let bar = null;      // key of the bar we're in
  let mode = 'solo';
  let players = [];
  let tStart = 0, tCount = 0, elapsed = 0;
  let now = 0;

  const player = { x: 180, y: 356, a: -Math.PI / 2, walk: 0 };
  let target = null;
  const keys = new Set();
  const cars = [
    { x: 40, y: 256, dir: -1, v: 46, c: '#b33a3a' }, { x: 240, y: 256, dir: -1, v: 46, c: '#d8c04a' },
    { x: 120, y: 306, dir: 1, v: 54, c: '#3f5f8f' }, { x: 330, y: 306, dir: 1, v: 54, c: '#8a8f98' },
  ];
  const rain = Array.from({ length: 45 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 260 + Math.random() * 160 }));

  // ---------- helpers ----------
  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function text(s, x, y, size, color, align = 'center', font = HUD) {
    ctx.font = `${size}px ${font}`;
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(s, x, y);
  }
  function neon(s, x, y, size, color) {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    const flick = Math.sin(now / 90) > 0.96 ? 0.55 : 1;
    ctx.globalAlpha = flick;
    text(s, x, y, size, color);
    ctx.shadowBlur = 0;
    text(s, x, y, size, 'rgba(255,255,255,.75)');
    ctx.restore();
  }

  function resize() {
    const r = cv.getBoundingClientRect();
    const d = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.max(1, Math.round(r.width * d));
    cv.height = Math.max(1, Math.round(r.width * d * H / W));
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------- panels ----------
  function show(html, full) {
    panel.className = 'panel' + (full ? ' full' : '');
    panel.innerHTML = html;
  }
  function titlePanel() {
    show(`<h3>Skinny Bitch Run</h3>
      <p>Walk into Kozička or Bukowski and drink faster than anyone.</p>
      <div class="btns"><button class="primary" data-act="start">Play</button></div>`, true);
  }
  function menuPanel() {
    const b = BARS[bar], best = bestOf(bar);
    const ch = challenge && challenge.bar === bar
      ? `<p>${esc(challenge.by)}'s time to beat: <b>${challenge.t.toFixed(2)} s</b></p>` : '';
    show(`<h3>${b.name}</h3>
      <p>One Skinny Bitch, ${b.sips} sips. Tap as fast as you can.</p>
      ${best ? `<p>Your best here: <b>${best.toFixed(2)} s</b></p>` : ''}${ch}
      <div class="btns">
        <button class="primary" data-act="solo">Drink solo</button>
        <button data-act="duel">Duel on one phone</button>
        <button data-act="leave">Leave bar</button>
      </div>`);
  }
  function resultPanel() {
    const b = BARS[bar];
    if (mode === 'duel') {
      const w = players[0].done != null ? 0 : 1;
      show(`<h3>${w === 0 ? P1 : P2} wins!</h3>
        <div class="big">${players[w].done.toFixed(2)} s</div>
        <p>${w === 0 ? P2 : P1} still had ${players[1 - w].left} sips left.</p>
        <div class="btns">
          <button class="primary" data-act="duel">Rematch</button>
          <button data-act="menu">Back</button>
        </div>`);
      return;
    }
    const t = players[0].done;
    const prev = bestOf(bar);
    const isBest = !prev || t < prev;
    if (isBest) store.set('sb_best_' + bar, t.toFixed(2));
    let ch = '';
    if (challenge && challenge.bar === bar) {
      ch = t < challenge.t
        ? `<p class="good">You beat ${esc(challenge.by)} by ${(challenge.t - t).toFixed(2)} s!</p>`
        : `<p>${esc(challenge.by)} is still ${(t - challenge.t).toFixed(2)} s faster.</p>`;
    }
    const name = store.get('sb_name') || P1;
    show(`<h3>Glass empty!</h3>
      <div class="big">${t.toFixed(2)} s</div>
      <p>${(b.sips / t).toFixed(1)} sips per second at ${b.name}${isBest ? ' · <span class="good">new best!</span>' : ` · best ${prev.toFixed(2)} s`}</p>
      ${ch}
      <input id="sb-name" maxlength="20" value="${esc(name)}" aria-label="Your name">
      <div class="btns">
        <button class="primary" data-act="share">Send as challenge</button>
        <button data-act="solo">Again</button>
        <button data-act="menu">Back</button>
      </div>`);
  }

  async function share() {
    const input = document.getElementById('sb-name');
    const name = (input && input.value.trim()) || P1;
    store.set('sb_name', name);
    const t = players[0].done.toFixed(2);
    const url = `${location.origin}${location.pathname}?bar=${bar}&t=${t}&by=${encodeURIComponent(name)}`;
    const msg = `I finished a Skinny Bitch at ${BARS[bar].name} in ${t} s. Beat me ❤`;
    const btn = panel.querySelector('[data-act="share"]');
    try {
      if (navigator.share) { await navigator.share({ text: msg, url }); return; }
      await navigator.clipboard.writeText(`${msg} ${url}`);
      if (btn) btn.textContent = 'Link copied!';
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      window.prompt('Copy this link:', url);
    }
  }

  panel.addEventListener('click', (e) => {
    const act = e.target.closest('button')?.dataset.act;
    if (!act) return;
    if (act === 'start') { wrap.classList.add('live'); state = 'street'; show(''); }
    else if (act === 'solo' || act === 'duel') startRound(act);
    else if (act === 'menu') { state = 'menu'; menuPanel(); }
    else if (act === 'leave') leaveBar();
    else if (act === 'share') share();
  });

  // ---------- game flow ----------
  function enterBar(key) {
    bar = key; state = 'menu'; target = null; keys.clear();
    menuPanel();
  }
  function leaveBar() {
    const d = BARS[bar].door;
    player.x = d.x; player.y = d.y + 24; player.a = Math.PI / 2;
    bar = null; state = 'street'; target = null;
    show('');
  }
  function startRound(m) {
    mode = m;
    const n = BARS[bar].sips;
    players = (m === 'duel' ? [0, 1] : [0]).map(() => ({ left: n, done: null, shake: 0 }));
    state = 'countdown'; tCount = performance.now(); elapsed = 0;
    show('');
  }
  function sip(i) {
    const p = players[i];
    if (state !== 'drink' || !p || p.left <= 0) return;
    p.left--; p.shake = 1;
    if (p.left === 0) {
      p.done = (performance.now() - tStart) / 1000;
      elapsed = p.done;
      state = 'result';
      setTimeout(resultPanel, 450);
    }
  }

  // ---------- input ----------
  function pos(e) {
    const r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
  }
  let dragging = false;
  cv.addEventListener('pointerdown', (e) => {
    const p = pos(e);
    if (state === 'street') { dragging = true; target = p; cv.setPointerCapture?.(e.pointerId); }
    else if (state === 'drink') sip(mode === 'duel' && p.x > W / 2 ? 1 : 0);
    if (state !== 'title') e.preventDefault();
  });
  cv.addEventListener('pointermove', (e) => { if (dragging && state === 'street') target = pos(e); });
  const stopDrag = () => { dragging = false; };
  cv.addEventListener('pointerup', stopDrag);
  cv.addEventListener('pointercancel', stopDrag);

  const MOVE = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (state === 'street' && MOVE[k]) { keys.add(k); target = null; e.preventDefault(); }
    if (state === 'drink' && !e.repeat) {
      if (mode === 'solo' && (k === ' ' || k === 'Enter')) { sip(0); e.preventDefault(); }
      if (mode === 'duel' && k === 'a') sip(0);
      if (mode === 'duel' && k === 'l') sip(1);
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));

  // ---------- update ----------
  function update(dt) {
    for (const r of rain) {
      r.y += r.v * dt; r.x -= 40 * dt;
      if (r.y > H) { r.y = -10; r.x = Math.random() * (W + 60); }
    }
    for (const p of players) p.shake = Math.max(0, p.shake - dt * 6);

    if (state === 'countdown' && performance.now() - tCount >= 3000) { state = 'drink'; tStart = performance.now(); }
    if (state === 'drink') elapsed = (performance.now() - tStart) / 1000;
    if (state !== 'street') return;

    // cars wait for pedestrians and for each other
    for (const c of cars) {
      const ahead = (x) => (x - c.x) * c.dir;
      const pedestrian = Math.abs(player.y - c.y) < 24 && ahead(player.x) > 0 && ahead(player.x) < 58;
      const traffic = cars.some((o) => o !== c && o.y === c.y && ahead(o.x) > 0 && ahead(o.x) < 62);
      if (!pedestrian && !traffic) c.x += c.dir * c.v * dt;
      if (c.x < -40) c.x = W + 40;
      if (c.x > W + 40) c.x = -40;
    }

    let dx = 0, dy = 0;
    for (const k of keys) { dx += MOVE[k][0]; dy += MOVE[k][1]; }
    if (!dx && !dy && target) {
      dx = target.x - player.x; dy = target.y - player.y;
      if (Math.hypot(dx, dy) < 3) { target = null; dx = dy = 0; }
    }
    const len = Math.hypot(dx, dy);
    if (len > 0) {
      const sp = 100 * dt;
      player.x += dx / len * Math.min(sp, len);
      player.y += dy / len * Math.min(sp, len);
      player.a = Math.atan2(dy, dx);
      player.walk += dt * 10;
    }
    player.x = Math.max(10, Math.min(W - 10, player.x));
    player.y = Math.max(190, Math.min(H - 12, player.y));

    for (const key in BARS) {
      const d = BARS[key].door;
      if (Math.hypot(player.x - d.x, player.y - d.y) < 13) enterBar(key);
    }
  }

  // ---------- street ----------
  function drawStreet() {
    // sidewalks + road + park
    ctx.fillStyle = '#2b2c31'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#44464d'; ctx.fillRect(0, 180, W, 52); ctx.fillRect(0, 330, W, 50);
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 30) { ctx.beginPath(); ctx.moveTo(x, 180); ctx.lineTo(x, 232); ctx.moveTo(x + 15, 330); ctx.lineTo(x + 15, 380); ctx.stroke(); }
    ctx.fillStyle = '#1e1f23'; ctx.fillRect(0, 232, W, 98);
    ctx.fillStyle = '#c9b45a';
    for (let x = 8; x < W; x += 44) ctx.fillRect(x, 280, 24, 2);
    ctx.fillStyle = '#6b6d75'; ctx.fillRect(0, 230, W, 3); ctx.fillRect(0, 329, W, 3);
    // crosswalk
    ctx.fillStyle = 'rgba(220,220,220,.5)';
    for (let y = 238; y < 326; y += 12) ctx.fillRect(166, y, 28, 6);
    // park
    ctx.fillStyle = '#1f2f24'; ctx.fillRect(0, 380, W, 100);
    ctx.fillStyle = '#35363c'; ctx.fillRect(160, 380, 40, 100);
    for (const [x, y, r] of [[40, 420, 22], [105, 455, 18], [255, 430, 24], [325, 462, 17], [315, 400, 13]]) {
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.arc(x + 4, y + 5, r, 0, 7); ctx.fill();
      ctx.fillStyle = '#2f5238'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      ctx.fillStyle = '#3d6646'; ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * 0.25, r * 0.55, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#6a4a30'; ctx.fillRect(208, 398, 30, 8); // bench

    // buildings (roofs from above) with a lit front edge
    for (const key in BARS) {
      const b = BARS[key], x0 = b.door.x - 79;
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(x0 + 5, 18, 158, 170);
      ctx.fillStyle = b.roof; ctx.fillRect(x0, 12, 158, 150);
      ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.strokeRect(x0 + 5, 17, 148, 140);
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.fillRect(x0 + 18, 30, 26, 18); ctx.fillRect(x0 + 110, 60, 20, 30);
      ctx.fillStyle = '#17171b'; ctx.fillRect(x0, 162, 158, 22); // facade
      ctx.fillStyle = 'rgba(255,200,120,.75)';
      ctx.fillRect(x0 + 10, 170, 34, 10); ctx.fillRect(x0 + 114, 170, 34, 10); // windows
      ctx.fillStyle = '#0a0a0c'; ctx.fillRect(b.door.x - 10, 166, 20, 18);
      ctx.fillStyle = b.neon; ctx.fillRect(b.door.x - 10, 164, 20, 2);
      neon(b.name.toUpperCase(), b.door.x, 150, 26, b.neon);
      // light spilling from the door
      const g = ctx.createRadialGradient(b.door.x, 186, 2, b.door.x, 186, 42);
      g.addColorStop(0, 'rgba(255,190,110,.4)'); g.addColorStop(1, 'rgba(255,190,110,0)');
      ctx.fillStyle = g; ctx.fillRect(b.door.x - 45, 184, 90, 46);
      // bouncing arrow
      const ay = 208 + Math.sin(now / 250) * 4;
      ctx.fillStyle = b.neon;
      ctx.beginPath(); ctx.moveTo(b.door.x, ay - 9); ctx.lineTo(b.door.x - 7, ay); ctx.lineTo(b.door.x + 7, ay); ctx.fill();
    }

    // cars
    for (const c of cars) {
      ctx.save(); ctx.translate(c.x, c.y); if (c.dir < 0) ctx.scale(-1, 1);
      ctx.fillStyle = 'rgba(0,0,0,.4)'; rr(-21, -9, 46, 24, 6); ctx.fill();
      ctx.fillStyle = c.c; rr(-24, -12, 48, 24, 6); ctx.fill();
      ctx.fillStyle = 'rgba(15,20,30,.85)'; rr(-12, -9, 22, 18, 3); ctx.fill();
      ctx.fillStyle = '#fff3c0'; ctx.fillRect(21, -10, 3, 5); ctx.fillRect(21, 5, 3, 5);
      ctx.fillStyle = '#d33'; ctx.fillRect(-24, -10, 2, 5); ctx.fillRect(-24, 5, 2, 5);
      const hl = ctx.createLinearGradient(24, 0, 70, 0);
      hl.addColorStop(0, 'rgba(255,240,180,.28)'); hl.addColorStop(1, 'rgba(255,240,180,0)');
      ctx.fillStyle = hl; ctx.beginPath(); ctx.moveTo(24, -8); ctx.lineTo(70, -18); ctx.lineTo(70, 18); ctx.lineTo(24, 8); ctx.fill();
      ctx.restore();
    }

    // walk target
    if (target) { ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(target.x, target.y, 6 + Math.sin(now / 120) * 1.5, 0, 7); ctx.stroke(); }

    // player, seen from above: long blonde hair, dark sweater
    ctx.save(); ctx.translate(player.x, player.y);
    ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(2, 3, 10, 8, 0, 0, 7); ctx.fill();
    ctx.rotate(player.a);
    const sw = Math.sin(player.walk) * 4;
    ctx.fillStyle = '#20202a'; ctx.fillRect(sw - 2, -6, 6, 4); ctx.fillRect(-sw - 2, 2, 6, 4); // feet
    ctx.fillStyle = '#3b2620'; ctx.beginPath(); ctx.ellipse(0, 0, 6, 10, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#f0d58a'; ctx.beginPath(); ctx.ellipse(-3, 0, 6, 7, 0, 0, 7); ctx.fill(); // hair
    ctx.fillStyle = '#f7e3a6'; ctx.beginPath(); ctx.arc(1, 0, 5, 0, 7); ctx.fill();
    ctx.restore();

    // street lamps
    for (const [x, y] of [[20, 226], [180, 226], [340, 226], [100, 336], [260, 336]]) {
      const g = ctx.createRadialGradient(x, y, 1, x, y, 46);
      g.addColorStop(0, 'rgba(255,170,80,.33)'); g.addColorStop(1, 'rgba(255,170,80,0)');
      ctx.fillStyle = g; ctx.fillRect(x - 46, y - 46, 92, 92);
      ctx.fillStyle = '#ffd9a0'; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); ctx.fill();
    }

    drawRain();
    ctx.fillStyle = 'rgba(0,0,0,.55)'; rr(8, H - 30, W - 16, 22, 6); ctx.fill();
    text('WALK INTO A BAR', W / 2, H - 13, 16, '#f2e6d8');
  }

  function drawRain() {
    ctx.strokeStyle = 'rgba(190,210,235,.22)'; ctx.lineWidth = 1; ctx.beginPath();
    for (const r of rain) { ctx.moveTo(r.x, r.y); ctx.lineTo(r.x - 2, r.y + 9); }
    ctx.stroke();
  }

  // ---------- bar interior ----------
  function drawGlass(cx, base, s, frac, shake, label, left) {
    const h = 150 * s, wt = 37 * s, wb = 30 * s;
    ctx.save();
    ctx.translate(cx, base);
    ctx.rotate(Math.sin(now / 30) * 0.03 * shake);
    ctx.translate(0, -shake * 3);
    const shape = () => { ctx.beginPath(); ctx.moveTo(-wt, -h); ctx.lineTo(wt, -h); ctx.lineTo(wb, 0); ctx.lineTo(-wb, 0); ctx.closePath(); };
    // drink
    ctx.save(); shape(); ctx.clip();
    const lh = (h - 10 * s) * frac;
    ctx.fillStyle = 'rgba(214,240,228,.5)'; ctx.fillRect(-wt, -lh, wt * 2, lh);
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    for (let i = 0; i < 9; i++) {
      const by = -(((now / 14 + i * 37) % 100) / 100) * lh;
      ctx.beginPath(); ctx.arc(Math.sin(i * 2.4) * wb * 0.7, by, 1.4 * s, 0, 7); ctx.fill();
    }
    if (frac > 0.04) { // ice + lime float on top
      ctx.fillStyle = 'rgba(235,248,255,.55)';
      rr(-wb * 0.8, -lh + 3 * s, 20 * s, 18 * s, 3 * s); ctx.fill();
      rr(wb * 0.05, -lh + 8 * s, 19 * s, 17 * s, 3 * s); ctx.fill();
      ctx.fillStyle = '#9bd24f'; ctx.beginPath(); ctx.arc(-wb * 0.1, -lh + 26 * s, 9 * s, 0, Math.PI); ctx.fill();
    }
    ctx.restore();
    // glass
    shape(); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(-wb, -6 * s, wb * 2, 6 * s);
    ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fillRect(-wt * 0.72, -h * 0.9, 4 * s, h * 0.7);
    // straw + lime wedge on the rim
    ctx.strokeStyle = '#ff5d8f'; ctx.lineWidth = 4 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(wb * 0.3, -8 * s); ctx.lineTo(wt * 0.9, -h - 34 * s); ctx.stroke();
    ctx.fillStyle = '#b6e35e'; ctx.beginPath(); ctx.arc(-wt, -h, 13 * s, Math.PI * 0.5, Math.PI * 1.5); ctx.fill();
    ctx.restore();
    if (label) text(label.toUpperCase(), cx, base - h - 48 * s, 20, '#f6ece4');
    text(left > 0 ? `${left} SIPS LEFT` : 'EMPTY!', cx, base + 28, 18, left > 0 ? '#f6ece4' : '#8ef0a8');
  }

  function drawBar() {
    const b = BARS[bar];
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, b.wall[0]); g.addColorStop(1, b.wall[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    if (bar === 'bukowski') { // posters on the green wall
      for (const [x, c] of [[22, '#e8dcc0'], [92, '#d98c8c'], [238, '#e8dcc0'], [300, '#c9c2a8']]) {
        ctx.fillStyle = '#111'; ctx.fillRect(x - 2, 98, 44, 58);
        ctx.fillStyle = c; ctx.fillRect(x, 100, 40, 54);
        ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(x + 6, 106, 28, 6); ctx.beginPath(); ctx.arc(x + 20, 132, 10, 0, 7); ctx.fill();
      }
    } else { // bottle shelves
      for (const y of [128, 178]) {
        ctx.fillStyle = '#2a1410'; ctx.fillRect(16, y, W - 32, 5);
        for (let i = 0; i < 13; i++) {
          const x = 28 + i * 25, bh = 24 + ((i * 7 + y) % 12);
          ctx.fillStyle = ['#7fb08a', '#c98f4a', '#8a6fb0', '#c9c9c9', '#b05a5a'][(i + y) % 5];
          ctx.globalAlpha = 0.8; ctx.fillRect(x, y - bh, 9, bh); ctx.fillRect(x + 3, y - bh - 8, 3, 8); ctx.globalAlpha = 1;
        }
      }
    }
    neon(b.name.toUpperCase(), W / 2, 62, 46, b.neon);
    neon('BAR', W / 2, 86, 18, b.neon);

    // counter
    ctx.fillStyle = b.counter; ctx.fillRect(0, 372, W, 108);
    ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(0, 372, W, 4);
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(0, 398, W, 82);
    // warm lamp
    const l = ctx.createRadialGradient(W / 2, 110, 10, W / 2, 250, 240);
    l.addColorStop(0, 'rgba(255,190,110,.2)'); l.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = l; ctx.fillRect(0, 0, W, H);

    const n = b.sips;
    const live = state === 'countdown' || state === 'drink' || state === 'result';
    if (live && mode === 'duel') {
      ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(W / 2 - 1, 110, 2, H);
      drawGlass(92, 378, 0.9, players[0].left / n, players[0].shake, P1, players[0].left);
      drawGlass(268, 378, 0.9, players[1].left / n, players[1].shake, P2, players[1].left);
    } else if (live) {
      drawGlass(W / 2, 378, 1.25, players[0].left / n, players[0].shake, '', players[0].left);
    } else {
      drawGlass(W / 2, 378, 1.25, 1, 0, '', n);
    }

    if (state === 'countdown') {
      const k = 3 - Math.floor((performance.now() - tCount) / 1000);
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(0, 0, W, H);
      text(String(Math.max(1, k)), W / 2, 290, 150, '#ffb35c');
      text(mode === 'duel' ? 'EACH TAPS THEIR OWN SIDE' : 'GET READY', W / 2, 330, 22, '#f6ece4');
    }
    if (state === 'drink' || state === 'result') {
      ctx.fillStyle = 'rgba(0,0,0,.55)'; rr(W / 2 - 50, 96, 100, 34, 8); ctx.fill();
      text(elapsed.toFixed(2), W / 2, 123, 30, '#ffb35c');
    }
    if (state === 'drink') {
      const a = 0.6 + Math.sin(now / 80) * 0.4;
      ctx.globalAlpha = a; text(elapsed < 0.7 ? 'GO!' : 'TAP! TAP! TAP!', W / 2, 462, 28, '#fff'); ctx.globalAlpha = 1;
    }
  }

  // ---------- loop ----------
  let last = performance.now();
  function frame(t) {
    const dt = Math.min(0.05, (t - last) / 1000); last = t; now = t;
    update(dt);
    ctx.setTransform(cv.width / W, 0, 0, cv.width / W, 0, 0);
    ctx.textBaseline = 'alphabetic';
    if (bar) drawBar(); else drawStreet();
    // vignette
    const v = ctx.createRadialGradient(W / 2, H / 2, 150, W / 2, H / 2, 340);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)');
    ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
    requestAnimationFrame(frame);
  }

  titlePanel();
  requestAnimationFrame(frame);
})();
