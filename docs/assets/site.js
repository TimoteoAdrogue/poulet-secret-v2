(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement, still = matchMedia('(prefers-reduced-motion: reduce)');
  const lang = () => root.lang;

  /* ---------------------------------------------------------------- opening hours */
  const LUNCH = ['11:30', '14:00'], HOURS = { 1: [LUNCH, ['18:00', '21:30']], 2: [LUNCH, ['18:00', '21:30']], 3: [LUNCH, ['18:00', '21:30']],
    4: [LUNCH, ['18:00', '21:30']], 5: [LUNCH, ['18:00', '22:00']], 6: [['11:30', '22:00']], 0: [['11:30', '21:30']] };
  const CLOSED = []; // closing days, 'YYYY-MM-DD' in Neuchâtel time (holidays, a festival weekend): every sign skips them
  const mins = hm => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
  const two = n => String(n).padStart(2, '0');
  const WORDS = { // the wording of the status sign on their own site
    fr: { open: 'Ouvert', shut: 'Fermé', t: (h, m) => h + 'h' + (m ? two(m) : ''), till: t => `Ferme à ${t}`, from: (t, d) => `Ouvre ${d}à ${t}`, soon: 'demain ', day: d => d + ' ' },
    de: { open: 'Geöffnet', shut: 'Geschlossen', t: (h, m) => h + (m ? ':' + two(m) : '') + ' Uhr', till: t => `Schliesst um ${t}`, from: (t, d) => `Öffnet ${d}um ${t}`, soon: 'morgen ', day: d => `am ${d} ` },
    en: { open: 'Open', shut: 'Closed', t: (h, m) => (h % 12 || 12) + (m ? ':' + two(m) : '') + (h < 12 ? ' am' : ' pm'), till: t => `Closes at ${t}`, from: (t, d) => `Opens ${d}at ${t}`, soon: 'tomorrow ', day: d => d + ' ' },
  };
  function status(now = new Date(), closed = CLOSED) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now).map(x => [x.type, x.value]));
    const m = +p.hour * 60 + +p.minute, W = WORDS[lang()], say = hm => W.t(...hm.split(':').map(Number));
    for (let k = 0; k < 15; k++) {
      const d = new Date(Date.UTC(p.year, p.month - 1, +p.day + k)), day = d.getUTCDay();
      if (closed.includes(d.toISOString().slice(0, 10))) continue;
      for (const [a, b] of HOURS[day]) {
        if (!k && m >= mins(b)) continue;
        if (!k && m >= mins(a)) return { open: true, word: W.open, sub: W.till(say(b)) };
        return { open: false, word: W.shut, sub: W.from(say(a), k === 0 ? '' : k === 1 ? W.soon : W.day(d.toLocaleDateString(lang(), { weekday: 'long', timeZone: 'UTC' }))) };
      }
    }
  }
  function paintStatus() {
    const s = status(), today = new Date().toLocaleDateString('en-US', { weekday: 'short', timeZone: 'Europe/Zurich' });
    $$('[data-status]').forEach(el => { el.classList.toggle('is-open', s.open); $('.status-txt', el).textContent = `${s.word} · ${s.sub}`; });
    const neon = $('[data-neon]');
    neon.classList.toggle('is-open', s.open);
    $('.neon-word', neon).textContent = s.word; $('.neon-sub', neon).textContent = s.sub;
    $$('.hours [data-day]').forEach(r => r.toggleAttribute('data-today', ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][r.dataset.day] === today));
  }
  setInterval(paintStatus, 30000);

  /* ---------------------------------------------------------------- the burger of the month: countdown, then it bows out by itself */
  const until = Date.parse($('[data-until]').dataset.until);
  function countdown(now = Date.now()) {
    const s = Math.floor((until - now) / 1000), over = s <= 0;
    if (over !== root.hasAttribute('data-secret-over')) {
      root.toggleAttribute('data-secret-over', over);
      $$('[data-secret]').forEach(e => e.hidden = over); $$('[data-after]').forEach(e => e.hidden = !over);
      dispatchEvent(new Event('resize')); // film.js re-measures
    }
    if (!over) for (const [u, v] of [['d', Math.floor(s / 86400)], ['h', two(Math.floor(s % 86400 / 3600))], ['m', two(Math.floor(s % 3600 / 60))], ['s', two(s % 60)]]) $(`[data-u=${u}]`).textContent = v;
  }
  countdown(); setInterval(countdown, 1000);
  window.__site = { status: (iso, closed) => status(new Date(iso), closed), countdown }; // for tools/check.mjs

  /* ---------------------------------------------------------------- languages: the client's own German and English (assets/i18n.json), fetched only when asked for */
  let dict = null, first = true;
  const base = new Map(); // element → its French
  async function speak(l) {
    if (l !== 'fr' && !dict) dict = await fetch('assets/i18n.json').then(r => r.json());
    const k = l === 'de' ? 0 : 1, tr = t => l === 'fr' ? t : dict[t]?.[k] ?? t;
    if (!base.size) {
      $$('main *, .bar *, .foot *, .dock *, .skip').forEach(e => { if (!e.closest('blockquote, svg, [data-status], [data-neon], .count b, .lang') && !e.matches('[data-ing], i[data-p]')) { const t = e.innerHTML.trim(); if (t && t.length < 500 && (!dict || dict[t])) base.set(e, t); } });
      $$('[placeholder]').forEach(e => e.dataset.ph = e.placeholder);
      base.set('*', $('.desc').textContent.trim());
    }
    const swap = () => {
      root.lang = l;
      base.forEach((t, e) => { if (e !== '*' && (l === 'fr' || dict[t])) e.innerHTML = tr(t); });
      const list = (l === 'fr' ? base.get('*') : dict['*'][k]).replace(/\.$/, '').split(', '); // the ingredients: the pieces of their description, same order in every language
      $$('[data-ing]').forEach(e => e.textContent = list[e.dataset.ing]);
      $$('[data-ph]').forEach(e => e.placeholder = tr(e.dataset.ph));
      $('.lang').value = l;
      paintStatus(); paintPrices(); countdown(); dispatchEvent(new Event('resize'));
    };
    if (first || still.matches || !document.startViewTransition) swap(); else document.startViewTransition(swap); // the words cross-fade, nothing jumps
    first = false;
  }
  $('.lang').addEventListener('change', e => { speak(e.target.value); try { localStorage.setItem('ps_lang', e.target.value); } catch {} });

  /* ---------------------------------------------------------------- menu board: tabs + "en menu" prices */
  // every change on the board glides: the board eases to its new height (the page below follows, never jumps), the new rows fade up
  const tv = $('.tv');
  function morph(change, fresh) {
    const h0 = tv.offsetHeight;
    change();
    if (still.matches) return;
    const h1 = tv.offsetHeight;
    if (h0 !== h1) tv.animate({ height: [h0 + 'px', h1 + 'px'] }, { duration: 420, easing: 'cubic-bezier(.2,.7,.2,1)' });
    fresh().forEach((el, i) => el.animate({ opacity: [0, 1], translate: ['0 14px', '0 0'] }, { duration: 380, delay: Math.min(i, 8) * 35, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' }));
  }
  const tabs = $$('.tabs [role=tab]');
  function selectTab(t, focus) {
    if (focus) t.focus();
    if (t.getAttribute('aria-selected') === 'true') return;
    const panel = $('#' + t.getAttribute('aria-controls'));
    morph(() => tabs.forEach(b => { const on = b === t; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; $('#' + b.getAttribute('aria-controls')).hidden = !on; tv.classList.toggle('no-menu', !panel.dataset.plus); }), () => $$('.dish', panel));
    const row = t.parentNode; row.scrollTo({ left: t.offsetLeft - (row.clientWidth - t.offsetWidth) / 2, behavior: still.matches ? 'auto' : 'smooth' }); // phones: the row of tabs scrolls sideways
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => selectTab(t));
    t.addEventListener('keydown', e => {
      const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (d) { e.preventDefault(); selectTab(tabs[(i + d + tabs.length) % tabs.length], true); }
    });
  });
  $$('a[href^="#item-"]').forEach(a => a.addEventListener('click', () => selectTab($('#' + $(a.hash).closest('.panel').getAttribute('aria-labelledby'))))); // open the right tab before the page goes there
  const toggle = $('[data-menu-toggle]');
  function paintPrices() {
    $$('.panel[data-plus]').forEach(p => $$('i[data-p]', p).forEach(i => i.textContent = 'CHF ' + (parseFloat(i.dataset.p) + (toggle.checked ? +p.dataset.plus : 0)).toFixed(2)));
    tv.classList.toggle('en-menu', toggle.checked);
  }
  toggle.addEventListener('change', () => { paintPrices(); if (!still.matches) $$('.panel[data-plus]:not([hidden]) i[data-p]').forEach(el => el.animate({ opacity: [0, 1], translate: ['0 8px', '0 0'] }, { duration: 320, easing: 'ease-out' })); });

  /* ---------------------------------------------------------------- the bar takes the ground of the field under it; the recipe line crosses off what is on the burger */
  const fields = $$('main > section, .foot'), bar = $('.bar'), recipe = $('.recipe'), dock = $('.dock');
  const links = $$('.recipe a'), steps = $$('.step, .done'), board = $('#stars');
  function ink() {
    const at = y => fields.find(f => { const r = f.getBoundingClientRect(); return r.top <= y && r.bottom > y; }), a = at(30);
    bar.dataset.field = !a || a.matches('.f-film') ? 'paper' : a.matches('.f-cheddar') ? 'cheddar' : 'black';
    const mid = innerHeight / 2, cur = at(mid), on = cur && cur.matches('.step');
    const now = on ? +(cur.dataset.of || cur.id.slice(1)) : 0, all = cur && cur.matches('.done');
    // on short screens a tall card reaches down to the line: it steps aside rather than print over the card
    const card = on && $('.card', cur), c = card && card.getBoundingClientRect(), q = recipe.getBoundingClientRect();
    recipe.classList.toggle('is-off', !on || !card || c.bottom > q.top - 16);
    links.forEach(l => { const n = +l.dataset.step; l.classList.toggle('is-now', n === now); l.classList.toggle('is-done', all || n < now); });
    const foot = fields.at(-1).getBoundingClientRect().top;
    dock.classList.toggle('is-on', board.getBoundingClientRect().top < innerHeight * .5 && foot > innerHeight * .9);
  }
  addEventListener('scroll', ink, { passive: true });
  addEventListener('resize', ink);
  ink();

  /* ---------------------------------------------------------------- the yellow pages: each block rises in as it comes up the screen */
  if ('IntersectionObserver' in window && !still.matches) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -4% 0px' });
    $$('.sheet .wrap > :not(.star-list, .quotes), .star-list > li, .quotes > li').forEach(el => { el.classList.add('rv'); el.style.setProperty('--d', [...el.parentNode.children].indexOf(el) % 3 * 110 + 'ms'); io.observe(el); });
  }

  /* ---------------------------------------------------------------- start: ?lang=, the last choice, then the browser's language */
  let l = new URLSearchParams(location.search).get('lang');
  try { l = l || localStorage.getItem('ps_lang'); } catch {}
  l = l || (navigator.language || 'fr').slice(0, 2);
  paintPrices();
  if (l === 'de' || l === 'en') speak(l); else { paintStatus(); first = false; }
})();
