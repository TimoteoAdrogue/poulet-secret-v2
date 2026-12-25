// Checks that the page holds together (headless Chrome): node tools/check.mjs <url>
// - no card runs under the bar, over the recipe line or off the screen; the match cut (data-join) never jumps;
// - wheel, header link and dish link all land on a readable menu; - the open/closed sign, the countdown and its end;
// - German and English leave no French behind; - nothing is wider than the screen.
import { createRequire } from 'module';
import { existsSync, readdirSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';
const require = createRequire(import.meta.url);
function playwright() { // installed here or on NODE_PATH, else a copy npx fetched once (~/.npm/_npx/*)
  try { return require('playwright'); } catch {}
  const npx = join(homedir(), '.npm/_npx');
  for (const d of existsSync(npx) ? readdirSync(npx) : []) { const m = join(npx, d, 'node_modules/playwright'); if (existsSync(m)) return require(m); }
  throw new Error('playwright not found: npm i -D playwright, or set NODE_PATH to a node_modules that has it');
}
const { chromium } = playwright();
const url = process.argv[2], args = ['--use-mock-keychain', '--password-store=basic'];
const b = await chromium.launch({ channel: 'chrome', args }).catch(() => chromium.launch({ args }));
let bad = 0; const say = (ok, msg) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', msg); };
const open = async (w, h, o = {}) => {
  const p = await b.newPage({ viewport: { width: w, height: h }, locale: 'fr-CH', ...o }); p.errs = [];
  p.on('pageerror', e => p.errs.push(e.message)); p.on('response', r => { if (r.status() >= 400) p.errs.push(r.status() + ' ' + r.url()); });
  await p.goto(url, { waitUntil: 'load' }); await p.waitForFunction(() => window.__film?.all, null, { timeout: 30000 });
  await p.addStyleTag({ content: 'html{scroll-behavior:auto!important}' }); return p;
};
const board = p => p.evaluate(() => { const v = document.querySelector('.tv'), c = v.getBoundingClientRect(), e = document.elementFromPoint(c.left + c.width / 2, Math.min(c.bottom, innerHeight) - 90); return { top: Math.round(c.top), seen: v.contains(e) }; });

const layout = [[1280, 620], [1440, 900], [1920, 1080], [390, 844], [360, 640], [844, 390]].map(async ([w, h]) => {
  const p = await open(w, h), n = `${w}x${h}`;
  const hits = await p.evaluate(async () => {
    const hits = [], q = document.querySelector('.recipe'), bar = document.querySelector('.bar').getBoundingClientRect().bottom;
    for (const s of document.querySelectorAll('.f-film')) {
      if (!s.querySelector('.card')) continue;
      scrollTo(0, s.getBoundingClientRect().top + scrollY + (s.hasAttribute('data-hold') ? .35 : .5) * s.offsetHeight - innerHeight / 2); await new Promise(r => setTimeout(r, 900));
      const c = s.querySelector('.card:not([hidden])').getBoundingClientRect(), r = q.getBoundingClientRect(), on = r.width && +getComputedStyle(q).opacity > .5, id = s.id || s.dataset.film;
      if (c.top < bar - 14) hits.push(`${id} under the bar`);
      if (c.bottom > innerHeight) hits.push(`${id} off the screen`);
      if (on && c.bottom > r.top && c.left < r.right) hits.push(`${id} over the recipe line`);
      for (const e of s.querySelectorAll('.card:not([hidden]) > *')) if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth) hits.push(`${id} text wider than its card`);
    }
    if (document.documentElement.scrollWidth > innerWidth) hits.push('page wider than the screen');
    return hits;
  });
  say(!hits.length, `${n} cards ${hits.join(', ') || 'clear'}`);
  await p.mouse.move(w / 2, h / 2);
  for (let i = 0; i < 90 && (await board(p)).top > 130; i++) { await p.mouse.wheel(0, 120); await p.waitForTimeout(30); }
  await p.waitForTimeout(900); const m = await board(p); say(m.seen && m.top < 140, `${n} wheel into the menu: board at ${m.top}px`);
  for (const a of ['a[href="#menu"]', 'a[href="#item-raclette"]']) {
    await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300); await p.evaluate(a => document.querySelector(a).click(), a); await p.waitForTimeout(1300);
    const t = await p.evaluate(a => Math.round(document.querySelector(a.match(/#[\w-]+/)[0]).getBoundingClientRect().top), a), l = await board(p);
    say(l.seen && t > -20 && t < 150, `${n} link ${a}: lands at ${t}px`);
  }
  say(!p.errs.length, `${n} no errors ${p.errs.join(' | ')}`); await p.close();
});

const joint = (async () => { // the biggest change between two neighbouring positions, across the match cut
  const p = await open(1280, 720); await p.evaluate(() => __film.all()); await p.waitForFunction(() => __film.ready(), null, { timeout: 60000 });
  const r = await p.evaluate(() => {
    const f = document.querySelector('.film'), s = document.createElement('canvas'), k = [...document.querySelectorAll('[data-film]')].findIndex(e => e.hasAttribute('data-join')); s.width = 96; s.height = 60;
    const x = s.getContext('2d', { willReadFrequently: true }); let prev = null, max = 0, where = 0;
    for (let t = k - .2; t < k + .2; t += .01) { // the cut itself: further in, fast tongs move more than any cut would
      __film.set(t); __film.frame(); x.drawImage(f, 0, 0, 96, 60); const d = x.getImageData(0, 0, 96, 60).data;
      if (prev) { let m = 0; for (let i = 0; i < d.length; i++) m += Math.abs(d[i] - prev[i]); m /= d.length * .75; if (m > max) { max = m; where = t; } }
      prev = d;
    }
    return [+max.toFixed(1), +where.toFixed(2)];
  });
  say(r[0] < 6, `match cut continuous: biggest step ${r[0]} at t=${r[1]}`); await p.close();
})();

const signs = (async () => {
  const p = await open(1280, 720), st = (iso, c) => p.evaluate(([i, c]) => { const s = __site.status(i, c); return `${s.word} · ${s.sub}`; }, [iso, c]);
  for (const [iso, want, closed] of [ // Neuchâtel is UTC+1 in winter, UTC+2 in summer
    ['2026-12-28T10:29:00Z', 'Fermé · Ouvre à 11h30'], ['2026-12-28T10:30:00Z', 'Ouvert · Ferme à 14h'], ['2026-12-28T13:00:00Z', 'Fermé · Ouvre à 18h'], ['2026-12-28T20:29:00Z', 'Ouvert · Ferme à 21h30'],
    ['2026-12-28T20:30:00Z', 'Fermé · Ouvre demain à 11h30'], ['2026-08-01T14:00:00Z', 'Ouvert · Ferme à 22h'], ['2026-12-24T22:00:00Z', 'Fermé · Ouvre samedi à 11h30', ['2026-12-25']], ['2026-12-26T21:30:00Z', 'Fermé · Ouvre demain à 11h30']]) {
    const got = await st(iso, closed); say(got === want, `sign ${iso}: ${got}`);
  }
  const c = await p.evaluate(() => { const g = () => ['d', 'h', 'm', 's'].map(u => document.querySelector(`[data-u=${u}]`).textContent).join(' '), end = Date.parse(document.querySelector('[data-until]').dataset.until), out = [];
    __site.countdown(end - 90061000); out.push(g()); __site.countdown(end); out.push([...document.querySelectorAll('[data-secret]')].every(e => e.hidden) && [...document.querySelectorAll('[data-after]')].every(e => !e.hidden)); __site.countdown(end - 1000); out.push([...document.querySelectorAll('[data-secret]')].every(e => !e.hidden)); return out; });
  say(c[0] === '1 01 01 01' && c[1] && c[2], `countdown ${c[0]}, burger bows out at the end: ${c[1]}`);
  await p.evaluate(() => document.querySelector('[data-menu-toggle]').click()); const v = await p.evaluate(() => document.querySelector('#item-raclette i').textContent); say(v === 'CHF 28.00', `raclette en menu: ${v}`);
  await p.close();
})();

const words = ['de', 'en'].map(async l => {
  const p = await open(1280, 720), before = await p.evaluate(() => [...document.querySelectorAll('main :is(h1,h2,h3,p,a,button,dt,dd,span,figcaption)')].filter(e => !e.children.length && !e.closest('blockquote')).map(e => e.textContent.trim()));
  await p.selectOption('.lang', l); await p.waitForFunction(l => document.documentElement.lang === l, l); await p.waitForTimeout(700);
  const left = await p.evaluate(() => [...document.querySelectorAll('main, .bar, .foot, .dock')].map(e => { const c = e.cloneNode(true); c.querySelectorAll('blockquote').forEach(q => q.remove()); return c.textContent; }).join(' ').match(/\b(les|avec|poulet frit|et|sauce au choix|notre|nous|(?<!pommes )frites|boisson|pièces|fermé|ouvre)\b/gi));
  say(!left, `${l}: no French left ${left ? [...new Set(left)].join(', ') : ''}`);
  await p.selectOption('.lang', 'fr'); await p.waitForFunction(() => document.documentElement.lang === 'fr'); await p.waitForTimeout(700);
  say(JSON.stringify(before) === JSON.stringify(await p.evaluate(() => [...document.querySelectorAll('main :is(h1,h2,h3,p,a,button,dt,dd,span,figcaption)')].filter(e => !e.children.length && !e.closest('blockquote')).map(e => e.textContent.trim()))), `${l} → fr comes back word for word`);
  say(!p.errs.length, `${l} no errors ${p.errs.join(' | ')}`); await p.close();
});
await Promise.all([...layout, joint, signs, ...words]);
await b.close(); console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
