// Screenshots of the film at chosen chapter positions t (headless Chrome).
// node tools/shots.mjs <url> <outdir> <width>x<height> t1 t2 ...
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
const [url, out, size, ...ts] = process.argv.slice(2);
const [w, h] = size.split('x').map(Number);
const args = ['--use-mock-keychain', '--password-store=basic'];
const b = await chromium.launch({ channel: 'chrome', args }).catch(() => chromium.launch({ args })); // installed Chrome, else Playwright's own Chromium
const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, locale: process.env.LOCALE || 'fr-CH' });
const logs = [];
p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.text()); });
p.on('pageerror', e => logs.push('PAGEERROR ' + e.message));
await p.goto(url, { waitUntil: 'load' });
await p.waitForFunction(() => window.__film?.all, null, { timeout: 30000 });
await p.waitForTimeout(400); await p.evaluate(() => window.__film.all()); // every shot, not only the ones near the reader
await p.waitForFunction(() => window.__film.ready(), null, { timeout: 120000 });
await p.waitForTimeout(800);
for (const t of ts.map(Number)) {
  await p.evaluate(t => {
    const ch = [...document.querySelectorAll('[data-film]')], i = Math.min(Math.floor(t), ch.length - 1), u = t - i;
    const top = ch[i].getBoundingClientRect().top + scrollY;
    document.documentElement.style.scrollBehavior = 'auto';
    scrollTo(0, top + u * ch[i].offsetHeight - innerHeight / 2);
    window.__film.set(t); window.__film.frame();
    dispatchEvent(new Event('scroll'));
  }, t);
  await p.waitForTimeout(550);
  await p.screenshot({ path: `${out}/t${t.toFixed(2)}-${w}.png` });
}
console.log(logs.slice(0, 12).join('\n') || 'no console errors');
console.log(await p.evaluate(() => JSON.stringify(window.__errs)));
await b.close();
