// The moment we see each other again. Written with an explicit offset so the
// countdown hits zero at the same instant in every timezone.
// Currently: 6 January 2027, 21:15 Slovak time (CET, UTC+1).
const REUNION = new Date('2027-01-06T21:15:00+01:00');

(() => {
  const $ = (id) => document.getElementById(id);
  const pad = (n) => String(n).padStart(2, '0');

  // ---------- opening animation (tap to skip) ----------
  const love = $('love');
  for (let i = 0; i < 34; i++) {
    const h = document.createElement('i'), r = Math.random;
    h.textContent = '\u2665\uFE0E'; h.setAttribute('aria-hidden', 'true');
    h.style.cssText = `left:${(i * 37 + r() * 12) % 100}%;font-size:${14 + r() * 34}px;color:${['#ff5d8f', '#ffb35c', '#ff8fb1', '#ffd9e4'][i % 4]};--sway:${r() * 80 - 40}px;animation-duration:${2.6 + r() * 1.8}s;animation-delay:${r() * 1.6}s`;
    love.appendChild(h);
  }
  love.addEventListener('click', () => love.classList.add('bye'));
  love.addEventListener('animationend', (e) => { if (e.target === love) love.remove(); });

  // ---------- greeting, clocks, countdown ----------
  // Greeting follows the clock of whoever is looking at the page.
  function greeting() {
    const h = new Date().getHours();
    if (h >= 5 && h < 12) return 'Good morning, my love';
    if (h >= 12 && h < 18) return 'Good afternoon, my love';
    if (h >= 18 && h < 23) return 'Good evening, my love';
    return 'Good night, my love';
  }
  function clock(zone) {
    return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: zone }).format(new Date());
  }
  function tick() {
    $('greeting').textContent = greeting();
    $('clock-phuket').textContent = clock('Asia/Bangkok');
    $('clock-sk').textContent = clock('Europe/Bratislava');

    const ms = REUNION - Date.now();
    if (ms <= 0) {
      $('countdown').classList.add('done');
      $('countdown').textContent = 'Today is the day ❤';
      $('until').textContent = 'No more counting. Come here.';
      return;
    }
    const s = Math.floor(ms / 1000);
    $('cd-d').textContent = Math.floor(s / 86400);
    $('cd-h').textContent = pad(Math.floor(s / 3600) % 24);
    $('cd-m').textContent = pad(Math.floor(s / 60) % 60);
    $('cd-s').textContent = pad(s % 60);
  }
  tick();
  setInterval(tick, 1000);

  // ---------- photo deck: swipe, tap or just watch ----------
  const deck = $('deck');
  const cards = [...deck.children];
  const dots = $('dots');
  cards.forEach(() => dots.appendChild(document.createElement('i')));
  let order = cards.map((_, i) => i); // order[0] is the card on top
  let lastTouch = 0, flingDir = 1, busy = false;

  // on phones the photos are one endless belt that never stops (drag it either way)
  const narrow = matchMedia('(max-width: 899px)'), still = matchMedia('(prefers-reduced-motion: reduce)');
  let belt = null, bx = 0, bv = 0, hold = null, bt = 0;
  function strip() {
    if (narrow.matches === !!belt) return;
    if (belt) { belt.remove(); belt = null; deck.classList.remove('strip'); cards.forEach((c) => { c.style.cssText = ''; deck.appendChild(c); }); dots.hidden = false; layout(); return; }
    deck.classList.add('strip'); dots.hidden = true; belt = document.createElement('div'); belt.className = 'belt';
    cards.forEach((c, i) => { c.style.cssText = `--tilt:${[-2, 1.5, -1, 2, -1.5][i % 5]}deg`; c.classList.remove('top'); belt.appendChild(c); });
    for (let n = 0; n < 2; n++) cards.forEach((c) => { const k = c.cloneNode(true); k.setAttribute('aria-hidden', 'true'); k.querySelector('img').alt = ''; belt.appendChild(k); });
    deck.appendChild(belt); bt = 0; requestAnimationFrame(run);
  }
  function run(t) {
    if (!belt) return; requestAnimationFrame(run);
    const dt = Math.min(0.05, (t - bt) / 1000 || 0); bt = t; if (document.hidden || !$('game-modal').hidden) return;
    if (!hold) { bx += (bv - (still.matches ? 0 : 38)) * dt; bv *= Math.exp(-dt * 2.5); }
    const loop = belt.children[cards.length].offsetLeft - belt.children[0].offsetLeft; if (loop > 0) bx = ((bx % loop) - loop) % loop;
    belt.style.transform = `translate3d(${bx}px,0,0)`;
  }
  deck.addEventListener('pointerdown', (e) => { if (belt) { hold = { id: e.pointerId, x: e.clientX, t: e.timeStamp }; bv = 0; } });
  deck.addEventListener('pointermove', (e) => { if (!belt || !hold || e.pointerId !== hold.id) return; const d = e.clientX - hold.x; bx += d; bv = bv * 0.6 + 0.4 * d / Math.max(0.004, (e.timeStamp - hold.t) / 1000); hold.x = e.clientX; hold.t = e.timeStamp; });
  for (const n of ['pointerup', 'pointercancel']) window.addEventListener(n, (e) => { if (hold && e.pointerId === hold.id) hold = null; });
  narrow.addEventListener('change', strip);

  const SLOTS = [
    'translate(0,0) rotate(-2deg) scale(1)',
    'translate(7%,3%) rotate(5deg) scale(.95)',
    'translate(-7%,5%) rotate(-7deg) scale(.9)',
    'translate(3%,7%) rotate(2deg) scale(.86)',
  ];
  function layout() {
    if (belt) return;
    order.forEach((ci, pos) => {
      const c = cards[ci];
      c.style.transition = '';
      c.style.transform = SLOTS[Math.min(pos, SLOTS.length - 1)];
      c.style.zIndex = String(cards.length - pos);
      c.style.opacity = pos < SLOTS.length ? '1' : '0';
      c.classList.toggle('top', pos === 0);
    });
    [...dots.children].forEach((d, i) => d.classList.toggle('on', i === order[0]));
  }
  function fling(dir) {
    if (busy) return;
    busy = true;
    const c = cards[order[0]];
    c.style.transition = 'transform .32s ease-in';
    c.style.transform = `translate(${dir * 130}%, -6%) rotate(${dir * 22}deg)`;
    setTimeout(() => {
      c.style.transition = 'none';
      order.push(order.shift());
      layout();
      void c.offsetWidth; // restart transitions for the card now at the back
      c.style.transition = '';
      busy = false;
    }, 320);
  }

  let drag = null;
  deck.addEventListener('pointerdown', (e) => {
    if (busy || belt) return;
    drag = { x: e.clientX, y: e.clientY, dx: 0, moved: false, id: e.pointerId };
    lastTouch = Date.now();
  });
  deck.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved) {
      if (Math.abs(dx) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) { drag = null; return; } // let the page scroll
      drag.moved = true;
      deck.setPointerCapture?.(e.pointerId);
    }
    drag.dx = dx;
    const c = cards[order[0]];
    c.style.transition = 'none';
    c.style.transform = `translate(${dx}px, ${dy * 0.3}px) rotate(${dx / 14}deg)`;
  });
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; lastTouch = Date.now();
    if (!d.moved) { fling(flingDir); flingDir = -flingDir; return; }
    if (Math.abs(d.dx) > 60) fling(Math.sign(d.dx));
    else layout();
  };
  deck.addEventListener('pointerup', release);
  deck.addEventListener('pointercancel', () => { drag = null; layout(); });

  layout(); strip();
  setInterval(() => {
    if (belt || drag || document.hidden || !$('game-modal').hidden) return;
    if (Date.now() - lastTouch < 6000) return;
    fling(flingDir); flingDir = -flingDir;
  }, 3800);

  // ---------- game (loaded only when asked for) ----------
  const qs = new URLSearchParams(location.search);
  const ct = parseFloat(qs.get('t'));
  const BAR_NAMES = { kozicka: 'Kozička', bukowski: 'Bukowski' };
  if (BAR_NAMES[qs.get('bar')] && ct > 0 && ct < 600) {
    const b = $('challenge-banner');
    b.hidden = false;
    b.textContent = `${(qs.get('by') || 'Someone').slice(0, 20)} finished a Skinny Bitch at ${BAR_NAMES[qs.get('bar')]} in ${ct.toFixed(2)} s. Beat it!`;
  }

  const match = /^[A-Za-z2-9]{6}$/.test(qs.get('match') || '') && BAR_NAMES[qs.get('bar')];
  if (match) {
    const b = $('challenge-banner'); b.hidden = false;
    b.textContent = `${qs.get('host') === 'vaneska' ? 'Vaneska' : 'Erik'} is waiting for you at ${match}${qs.get('game') === 'ttt' ? ' to play Tic Tac Toe' : ''}. Tap play to sit down.`;
  }

  // ---------- music in the game: another song every time it is opened ----------
  // The files themselves are quiet (about -27 LUFS); iPhones ignore volume set from a page.
  const SONGS = [
    { file: 'calin-superstar.mp3', name: 'Calin – Superstar' },
    { file: 'mc-kenny-jan-koller.mp3', name: 'Mc Kenny – Jan Koller' },
    { file: 'keby-si-vedela.mp3', name: 'Luca Brassi10x – Keby si vedela' },
  ];
  const music = new Audio(), song = $('song'), modal = $('game-modal');
  music.preload = 'none';
  let muted = false, lastSong = -1, wanted = false; // wanted: the game is open and music should be on
  try { muted = localStorage.getItem('sb_muted') === '1'; lastSong = parseInt(localStorage.getItem('sb_song') ?? '-1', 10); } catch { /* private mode */ }
  const keep = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
  function songLabel() {
    song.querySelector('span').textContent = `${muted ? 'Muted' : 'Playing'}: ${SONGS[lastSong].name}`;
    song.classList.toggle('off', muted); song.setAttribute('aria-pressed', String(!muted));
  }
  const resume = () => { if (wanted && !muted && !document.hidden) music.play().catch(() => { /* next tap tries again */ }); };
  function nextSong() {
    const rest = SONGS.map((_, i) => i).filter((i) => i !== lastSong);
    lastSong = rest[Math.floor(Math.random() * rest.length)]; keep('sb_song', lastSong);
    music.src = 'music/' + SONGS[lastSong].file; songLabel(); resume();
  }
  music.addEventListener('ended', nextSong);
  song.addEventListener('click', () => { muted = !muted; keep('sb_muted', muted ? '1' : '0'); songLabel(); if (muted) music.pause(); else resume(); });
  modal.addEventListener('pointerdown', (e) => { if (music.paused && !song.contains(e.target)) resume(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) music.pause(); else resume(); });
  new MutationObserver(() => { if (modal.hidden) { wanted = false; music.pause(); } }).observe(modal, { attributes: true, attributeFilter: ['hidden'] });

  const play = $('play');
  play.addEventListener('click', async () => {
    const label = play.innerHTML;
    wanted = true; nextSong(); // right in the tap, or phones refuse to play
    play.disabled = true;
    play.textContent = 'Loading…';
    try {
      const game = await import('./game.js');
      game.open();
    } catch (err) {
      console.error(err);
      wanted = false; music.pause();
      alert('The game could not start on this device.');
    }
    play.disabled = false;
    play.innerHTML = label;
  });
})();
