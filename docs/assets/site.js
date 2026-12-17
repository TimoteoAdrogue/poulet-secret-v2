(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // ponytail: the site's Lightspeed link (mylightspeed.app/PPKJXNGL/C-ordering/menu) answered "page not found"
  // on 3 Nov 2026 and is missing from their Linktree; paste a working ordering URL here to show every "Commander".
  const ORDER_URL = '';
  if (ORDER_URL) $$('[data-order]').forEach(a => { a.href = ORDER_URL; a.hidden = false; });

  /* ---------------------------------------------------------------- opening hours (HORAIRES story, Linktree) */
  const HOURS = { 1: [['11:30', '14:00'], ['18:00', '21:30']], 2: [['11:30', '14:00'], ['18:00', '21:30']], 3: [['11:30', '14:00'], ['18:00', '21:30']],
    4: [['11:30', '14:00'], ['18:00', '21:30']], 5: [['11:30', '14:00'], ['18:00', '22:00']], 6: [['11:30', '22:00']], 0: [['11:30', '21:30']] };
  const mins = hm => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
  function zurich() {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Zurich', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date()).map(p => [p.type, p.value]));
    return { day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday), m: +parts.hour * 60 + +parts.minute };
  }
  function status() {
    const { day, m } = zurich();
    for (const [a, b] of HOURS[day]) if (m >= mins(a) && m < mins(b)) return { open: true, short: `Ouvert · jusqu'à ${b}`, sub: `jusqu'à ${b}`, day };
    const later = HOURS[day].find(([a]) => mins(a) > m);
    const next = later ? `ouvre à ${later[0]}` : `ouvre demain à ${HOURS[(day + 1) % 7][0][0]}`;
    return { open: false, short: `Fermé · ${next}`, sub: next, day };
  }
  function paintStatus() {
    const s = status();
    $$('[data-status]').forEach(el => { el.classList.toggle('is-open', s.open); $('.status-txt', el).textContent = s.short; });
    const neon = $('[data-neon]');
    neon.classList.toggle('is-open', s.open);
    $('.neon-word', neon).textContent = s.open ? 'Ouvert' : 'Fermé';
    $('.neon-sub', neon).textContent = s.sub;
    $$('.hours [data-days]').forEach(r => r.toggleAttribute('data-today', r.dataset.days.split(' ').includes(String(s.day))));
  }
  paintStatus();
  setInterval(paintStatus, 60000);

  /* ---------------------------------------------------------------- menu board: tabs + "en menu" prices */
  // every change on the board glides: the board eases to its new height (the page below follows, never jumps), the new rows fade up
  const tv = $('.tv'), still = matchMedia('(prefers-reduced-motion: reduce)');
  function morph(change, fresh) {
    const h0 = tv.offsetHeight;
    change();
    if (still.matches) return;
    const h1 = tv.offsetHeight;
    if (h0 !== h1) tv.animate({ height: [h0 + 'px', h1 + 'px'] }, { duration: 380, easing: 'cubic-bezier(.2,.7,.2,1)' });
    fresh().forEach(el => el.animate({ opacity: [0, 1], translate: ['0 8px', '0 0'] }, { duration: 320, easing: 'ease-out' }));
  }
  const tabs = $$('.tabs [role=tab]');
  function selectTab(t, focus) {
    if (focus) t.focus();
    if (t.getAttribute('aria-selected') === 'true') return;
    const panel = $('#' + t.getAttribute('aria-controls'));
    morph(() => tabs.forEach(b => { const on = b === t; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; $('#' + b.getAttribute('aria-controls')).hidden = !on; }), () => [panel]);
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => selectTab(t));
    t.addEventListener('keydown', e => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (d) { e.preventDefault(); selectTab(tabs[(i + d + tabs.length) % tabs.length], true); }
    });
  });
  const toggle = $('[data-menu-toggle]');
  function paintPrices() {
    $$('.panel').forEach(p => {
      const plus = toggle.checked ? parseFloat(p.dataset.plus || 0) : 0;
      $$('i[data-p]', p).forEach(i => {
        const v = parseFloat(i.dataset.p) + plus;
        i.innerHTML = `CHF ${v.toFixed(2)}` + (plus ? '<small>en menu</small>' : '');
      });
    });
  }
  toggle.addEventListener('change', () => morph(paintPrices, () => $$('.panel:not([hidden]) i[data-p]')));
  paintPrices();

  /* ---------------------------------------------------------------- the bar and the recipe line take the ink of the field under them */
  const fields = $$('main > section, .foot');
  const dark = el => el.classList.contains('f-paper') || el.classList.contains('f-cheddar');
  const under = y => fields.find(f => { const r = f.getBoundingClientRect(); return r.top <= y && r.bottom > y; });
  const bar = $('.bar'), recipe = $('.recipe');
  const links = $$('.recipe a'), steps = $$('.step, .done');
  function ink() {
    const a = under(30), b = under(innerHeight - 40);
    bar.dataset.ink = a && dark(a) ? 'dark' : '';
    recipe.dataset.ink = b && dark(b) ? 'dark' : '';
    // which step is on screen: the one whose band holds the middle of the viewport
    const mid = innerHeight / 2;
    const cur = steps.findIndex(s => { const r = s.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; });
    const first = steps[0].getBoundingClientRect().top;
    // on short screens a tall card reaches down to the line: it steps aside rather than print over the card
    const card = cur >= 0 && $('.card', steps[cur]), c = card && card.getBoundingClientRect(), q = recipe.getBoundingClientRect();
    const hit = c && c.bottom > q.top - 16 && c.left < q.right && c.right > q.left;
    recipe.classList.toggle('is-off', hit || cur < 0 && first > mid || cur < 0 && first <= mid && steps.at(-1).getBoundingClientRect().bottom < mid);
    links.forEach(l => {
      const n = +l.dataset.step, now = cur + 1;
      l.classList.toggle('is-now', n === now);
      l.classList.toggle('is-done', n < now || (cur < 0 && first <= mid));
    });
  }
  addEventListener('scroll', ink, { passive: true });
  addEventListener('resize', ink);
  ink();

  /* ---------------------------------------------------------------- the yellow pages: each block rises in as it comes up the screen */
  if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -4% 0px' });
    $$('.sheet .wrap > *').forEach(el => { el.classList.add('rv'); el.style.setProperty('--d', [...el.parentNode.children].indexOf(el) * 120 + 'ms'); io.observe(el); });
  }
})();
