// Checks that the page holds together (headless Chrome): node tools/check.mjs <url>
// - no card prints over the recipe line or the bar; - the burger never jumps between its three reel shots;
// - wheel-scrolling and the header link both land on a readable menu.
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
await Promise.all([[1280, 720], [1440, 900], [1920, 960], [390, 844], [844, 390]].map(async ([w, h]) => {
  const p = await b.newPage({ viewport: { width: w, height: h } }), errs = [], n = `${w}x${h}`;
  p.on('pageerror', e => errs.push(e.message));
  await p.goto(url, { waitUntil: 'load' });
  await p.waitForFunction(() => window.__film?.ready(), null, { timeout: 60000 });
  const r = await p.evaluate(async () => {
    document.documentElement.style.scrollBehavior = 'auto';
    const wait = ms => new Promise(r => setTimeout(r, ms)), at = t => { const c = document.querySelectorAll('[data-film]')[Math.floor(t)]; scrollTo(0, c.getBoundingClientRect().top + scrollY + (t % 1) * c.offsetHeight - innerHeight / 2); };
    const hits = [], q = document.querySelector('.recipe'), bar = document.querySelector('.bar').getBoundingClientRect().bottom;
    for (const [i, s] of [...document.querySelectorAll('.f-film')].entries()) {
      at(i + (s.hasAttribute('data-hold') ? .35 : .5)); await wait(900);
      const c = s.querySelector('.card').getBoundingClientRect(), r = q.getBoundingClientRect(), on = r.width && +getComputedStyle(q).opacity > .5;
      if (c.top < bar - 14) hits.push(`${s.id || 'top'} under the bar`);
      if (on && c.bottom > r.top && c.left < r.right) hits.push(`${s.id || 'top'} over the recipe line`);
    }
    // the burger: biggest change between two neighbouring positions, from the bare bun to the last bacon bit
    const f = document.querySelector('.film'), s = document.createElement('canvas'); s.width = 96; s.height = 60;
    const x = s.getContext('2d', { willReadFrequently: true }); let prev = null, max = 0, where = 0;
    for (let t = 5.4; t < 8; t += .01) {
      __film.set(t); __film.frame(); x.drawImage(f, 0, 0, 96, 60); const d = x.getImageData(0, 0, 96, 60).data;
      if (prev) { let m = 0; for (let i = 0; i < d.length; i++) m += Math.abs(d[i] - prev[i]); m /= d.length * .75; if (m > max) { max = m; where = t; } }
      prev = d;
    }
    __film.release(); at(8.35); await wait(900);
    return { hits, max: +max.toFixed(1), where: +where.toFixed(2) };
  });
  say(!r.hits.length, `${n} cards clear ${r.hits.join(', ')}`);
  say(r.max < 6, `${n} burger continuous: biggest step ${r.max} at t=${r.where}`);
  const board = () => p.evaluate(() => { const v = document.querySelector('.tv'), c = v.getBoundingClientRect(), e = document.elementFromPoint(c.left + c.width / 2, Math.min(c.bottom, innerHeight) - 60); return { top: Math.round(c.top), seen: v.contains(e) && +getComputedStyle(v).opacity > .95 && getComputedStyle(document.querySelector('.flood')).visibility === 'hidden' || Math.round(c.top) > 0 && v.contains(e) }; });
  await p.mouse.move(w / 2, h / 2);
  for (let i = 0; i < 60 && (await board()).top > 130; i++) { await p.mouse.wheel(0, 120); await p.waitForTimeout(40); }
  await p.waitForTimeout(1300); const m = await board(); say(m.seen && m.top < 140, `${n} wheel into the menu: board at ${m.top}px`);
  await p.evaluate(() => { scrollTo(0, 0); location.hash = ''; }); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('a[href="#menu"]').click()); await p.waitForTimeout(1500);
  const l = await board(); say(l.seen && l.top > 40 && l.top < 140, `${n} header link: board at ${l.top}px`);
  say(!errs.length, `${n} no page errors ${errs.join(' | ')}`); await p.close();
}));
await b.close(); console.log(bad ? `${bad} FAILED` : 'all good'); process.exit(bad ? 1 : 0);
