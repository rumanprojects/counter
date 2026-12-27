// The moment we see each other again. Written with an explicit offset so the
// countdown hits zero at the same instant in every timezone.
// Currently: midnight starting 6 January 2027, Slovak time (CET, UTC+1).
const REUNION = new Date('2027-01-06T00:00:00+01:00');

(() => {
  const $ = (id) => document.getElementById(id);
  const pad = (n) => String(n).padStart(2, '0');

  // Greeting follows the clock of whoever is looking at the page.
  function greeting() {
    const h = new Date().getHours();
    if (h >= 5 && h < 12) return 'Good morning, my love';
    if (h >= 12 && h < 18) return 'Good afternoon, my love';
    if (h >= 18 && h < 23) return 'Good evening, my love';
    return 'Good night, my love';
  }

  function clock(zone) {
    return new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit', minute: '2-digit', timeZone: zone,
    }).format(new Date());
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
})();
