// The moment we see each other again. Written with an explicit offset so the
// countdown hits zero at the same instant in every timezone.
// Currently: midnight starting 6 January 2027, Slovak time (CET, UTC+1).
const REUNION = new Date('2027-01-06T00:00:00+01:00');

(() => {
  const $ = (id) => document.getElementById(id);
  const pad = (n) => String(n).padStart(2, '0');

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

  const SLOTS = [
    'translate(0,0) rotate(-2deg) scale(1)',
    'translate(7%,3%) rotate(5deg) scale(.95)',
    'translate(-7%,5%) rotate(-7deg) scale(.9)',
    'translate(3%,7%) rotate(2deg) scale(.86)',
  ];
  function layout() {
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
    if (busy) return;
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

  layout();
  setInterval(() => {
    if (drag || document.hidden || !$('game-modal').hidden) return;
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

  const play = $('play');
  play.addEventListener('click', async () => {
    const label = play.innerHTML;
    play.disabled = true;
    play.textContent = 'Loading…';
    try {
      const game = await import('./game.js');
      game.open();
    } catch (err) {
      console.error(err);
      alert('The game could not start on this device.');
    }
    play.disabled = false;
    play.innerHTML = label;
  });
})();
