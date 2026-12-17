// The film: real footage drawn frame by frame from the native scroll position. One unit of t per [data-film]
// section; each section plays its shot, neighbouring shots dissolve into each other at the band change, and
// the last shot is held under the price before the cheddar floods the page into the yellow template.
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const seg = (u, a, b) => clamp((u - a) / (b - a));
  const lerp = (a, b, t) => a + (b - a) * t;
  const eio = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const eout = t => 1 - Math.pow(1 - t, 3);

  const ROOT = 'assets/film/';
  const canvas = $('.film'), ctx = canvas.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const chapters = $$('[data-film]').map((el, i) => ({ el, i, shot: el.dataset.film, hold: el.hasAttribute('data-hold'),
    pin: $('.pin', el), left: !!$('.card.at-left', el) }));
  const DONE = chapters.findIndex(c => c.hold), GAP = chapters.findIndex(c => c.shot === 'gap');
  let M = {}, set = '', shots = {};

  /* ---------------------------------------------------------------- loading: the shot under the reader first, then outwards */
  const pickSet = () => innerWidth / innerHeight >= 1 ? 'd' : 'm';
  let queue = [], busy = 0;
  function pump() {
    while (busy < 6 && queue.length) {
      const img = queue.shift();
      busy++;
      img.onload = img.onerror = () => { busy--; img.done = true; img.ok = img.naturalWidth > 0; pump(); };
      img.src = img.dataset.src;
    }
  }
  function load() {
    set = pickSet();
    shots = {};
    for (const [name, s] of Object.entries(M)) {
      const frames = Array.from({ length: s.n }, (_, k) => { const im = new Image(); im.decoding = 'async'; im.dataset.src = `${ROOT}${name}/${set}/${String(k + 1).padStart(3, '0')}.webp`; return im; });
      const bg = set === 'd' && s.kind === 'port' ? Object.assign(new Image(), { src: `${ROOT}${name}/bg.webp` }) : null;
      shots[name] = { ...s, frames, bg };
    }
    const here = Math.max(0, Math.floor(scrollT()));
    const order = chapters.filter(c => shots[c.shot]).sort((a, b) => Math.abs(a.i - here) - Math.abs(b.i - here)).map(c => c.shot);
    queue = [...new Set(order)].flatMap(n => { // first frame, last frame, then every 4th, then the rest
      const f = shots[n].frames, idx = [0, f.length - 1, ...f.keys()].filter((k, j, a) => a.indexOf(k) === j);
      return [...idx.filter(k => k % 4 === 0), ...idx.filter(k => k % 4)].map(k => f[k]);
    });
    pump();
  }
  const nearest = (s, k) => { // the closest frame already in memory
    for (let d = 0; d < s.n; d++) { const a = s.frames[k - d], b = s.frames[k + d]; if (a && a.ok) return a; if (b && b.ok) return b; }
    return null;
  };

  /* ---------------------------------------------------------------- scroll → t */
  let tops = [], hs = [];
  function measure() { tops = chapters.map(c => c.el.getBoundingClientRect().top + scrollY); hs = chapters.map(c => c.el.offsetHeight); }
  function scrollT() {
    const c = scrollY + innerHeight / 2;
    for (let i = chapters.length - 1; i >= 0; i--) if (c >= tops[i]) return Math.min(i + (c - tops[i]) / hs[i], chapters.length);
    return 0;
  }

  /* ---------------------------------------------------------------- drawing */
  let W = 0, H = 0;
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    W = canvas.width = Math.round(innerWidth * dpr); H = canvas.height = Math.round(innerHeight * dpr);
    measure();
    if (M && Object.keys(M).length && pickSet() !== set) load();
  }
  function cover(img, z, fy = .5) { // fill the canvas, zoomed by z around the centre
    const k = Math.max(W / img.naturalWidth, H / img.naturalHeight) * z, w = img.naturalWidth * k, h = img.naturalHeight * k;
    ctx.drawImage(img, (W - w) / 2, (H - h) * fy, w, h);
  }
  // the reel and the crunch are portrait: on wide screens a square of them sits beside the copy, feathered into its blurred backdrop
  const sq = document.createElement('canvas'), sx = sq.getContext('2d');
  let mask = null;
  function feather(n) {
    if (mask && mask.width === n) return mask;
    mask = document.createElement('canvas'); mask.width = mask.height = n;
    const m = mask.getContext('2d'), d = m.createImageData(n, n), e = n * .14;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const t = clamp(Math.min(x, y, n - 1 - x, n - 1 - y) / e), a = t * t * (3 - 2 * t);
      d.data.set([255, 255, 255, a * 255], (y * n + x) * 4);
    }
    m.putImageData(d, 0, 0);
    return mask;
  }
  function drawShot(name, f, alpha, z, left) {
    const s = shots[name];
    if (!s || alpha <= 0) return;
    const k = Math.floor(f), fr = f - k, a = nearest(s, k), b = fr > .02 ? nearest(s, Math.min(s.n - 1, k + 1)) : null;
    if (!a) return;
    if (set === 'm' || s.kind === 'land') { // frame blending makes 8 fps scrub like 60
      ctx.globalAlpha = alpha; cover(a, z, .5);
      if (b && b !== a) { ctx.globalAlpha = alpha * fr; cover(b, z, .5); }
      ctx.globalAlpha = 1;
      return;
    }
    ctx.globalAlpha = alpha;
    if (s.bg && s.bg.complete && s.bg.naturalWidth) cover(s.bg, 1 + (z - 1) * .4);
    else { ctx.fillStyle = '#0E0C0B'; ctx.fillRect(0, 0, W, H); }
    const n = Math.round(Math.min(H * .94, W * .54) * z);
    if (sq.width !== n) sq.width = sq.height = n;
    sx.globalCompositeOperation = 'source-over'; sx.globalAlpha = 1;
    sx.clearRect(0, 0, n, n); sx.drawImage(a, 0, 0, n, n);
    if (b && b !== a) { sx.globalAlpha = fr; sx.drawImage(b, 0, 0, n, n); sx.globalAlpha = 1; }
    sx.globalCompositeOperation = 'destination-in'; sx.drawImage(feather(n), 0, 0);
    const cx = W * (left ? .67 : .33);
    ctx.drawImage(sq, cx - n / 2, H * .53 - n / 2);
    ctx.globalAlpha = 1;
  }
  function frameOf(c, u, time) {
    const s = shots[c.shot];
    if (!s) return 0;
    if (c.hold) return s.n - 1;
    if (c.i === 0 && !reduce) return (time * s.fps * .8) % (s.n - 6); // the hero loops on its own; its last frames dissolve into the first
    return (s.n - 1) * eio(seg(u, .08, .92));
  }
  function chapterShot(c, u, time, alpha) {
    if (!shots[c.shot]) return;
    const f = frameOf(c, u, time), z = reduce ? 1 : lerp(1.07, 1, eout(u));
    drawShot(c.shot, f, alpha, z, c.left);
    const s = shots[c.shot];
    if (c.i === 0 && !reduce && f > s.n - 12) drawShot(c.shot, f - (s.n - 12), alpha * seg(f, s.n - 12, s.n - 6), z, c.left);
  }

  /* ---------------------------------------------------------------- the cheddar flood (from their reel: the sauce takes over the screen) */
  const flood = $('.flood'), fBody = $('.flood-body'), fShine = $('.flood-shine');
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const DR = Array.from({ length: 22 }, (_, i) => ({ x: (i + .2 + rnd() * .6) / 22, w: .02 + rnd() * .035, L: .08 + rnd() * .3 }));
  // top: the menu's top edge on screen. The cheddar never comes below it: once poured it rests on the menu's edge and
  // goes up with the page (same yellow as the sheet, so the page has turned: no shine), the drips drawing back so they never touch the board.
  function paintFlood(cover, top) {
    const on = cover > 0 && top > 0;
    flood.style.visibility = on ? 'visible' : 'hidden';
    document.documentElement.toggleAttribute('data-flood', on && cover > .5);
    if (!on) return;
    const w = innerWidth, h = innerHeight, dmax = .42 * h, total = h + dmax;
    flood.setAttribute('viewBox', `0 0 ${w} ${total}`);
    flood.style.height = total + 'px';
    const grow = (.45 + .55 * eio(cover)) * clamp(top / h);
    let d = `M0 0H${w}V${h}`, shine = '';
    for (let i = DR.length - 1; i >= 0; i--) { // right to left along the bottom edge, a rounded tongue for each drip
      const { x, w: dw, L } = DR[i], cx = x * w, hw = Math.max(14, dw * w) / 2, len = L * dmax * grow, nx = i ? DR[i - 1].x * w + Math.max(14, DR[i - 1].w * w) / 2 : 0;
      const tip = h + Math.max(0, len - hw); // a drip shorter than it is wide stays a bump below the edge, never a notch above it
      d += `L${cx + hw} ${h}C${cx + hw * .7} ${h + len * .4} ${cx + hw} ${tip} ${cx} ${h + len}C${cx - hw} ${tip} ${cx - hw * .7} ${h + len * .4} ${cx - hw} ${h}`;
      if (nx > 0) d += `Q${(cx - hw + nx) / 2} ${h + 14 * grow} ${nx} ${h}`;
      if (len > hw * 1.5 && top >= h) shine += `M${cx + hw * .35} ${h + len * .25}L${cx + hw * .3} ${h + len - hw * 1.1}`;
    }
    fBody.setAttribute('d', d + `L0 ${h}Z`); fShine.setAttribute('d', shine);
    flood.style.transform = `translate3d(0,${Math.min(lerp(-total, 0, eio(cover)), top - h)}px,0)`;
  }

  /* ---------------------------------------------------------------- one frame */
  function paint(t, time) {
    const i = Math.min(Math.floor(t), chapters.length - 1), u = t - i;
    // copy: each card arrives and leaves with its shot
    for (const c of chapters) {
      if (!c.pin) continue;
      const v = t - c.i, a = reduce ? 1 : eout(seg(v, .02, .3)) * (1 - seg(v, .72, .97));
      c.pin.style.opacity = c.i === 0 ? 1 - seg(v, .72, .97) : a;
      c.pin.style.transform = reduce ? '' : `translate3d(0,${(1 - eout(seg(v, .02, .3))) * 48 - seg(v, .72, .97) * 48}px,0)`;
    }
    const cover = DONE >= 0 ? seg(t - DONE, .52, .76) : 0; // poured over the price card before the menu's top comes up the screen
    const gapTop = GAP >= 0 ? chapters[GAP].el.getBoundingClientRect().top : Infinity;
    paintFlood(cover, gapTop);
    const off = cover >= 1 || (GAP >= 0 && i >= GAP);
    document.documentElement.classList.toggle('film-off', off);
    if (off) return;
    // a shot holds its first and last frames; neighbours dissolve across the band change (t = k ± .18)
    const k = Math.round(t), d = t - k;
    if (k >= 1 && k < chapters.length && Math.abs(d) < .18 && shots[chapters[k].shot]) {
      chapterShot(chapters[k - 1], clamp(t - (k - 1)), time, 1);
      chapterShot(chapters[k], clamp(t - k), time, eio((d + .18) / .36));
    } else chapterShot(chapters[i], u, time, 1);
  }

  let tS = 0, last = performance.now(), forced = null;
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    const tT = forced ?? scrollT();
    tS = reduce || forced !== null || Math.abs(tT - tS) > 1.5 ? tT : lerp(tS, tT, 1 - Math.exp(-dt * 10)); // long jumps cut, short ones glide
    if (Math.abs(tT - tS) < 1e-4) tS = tT;
    paint(tS, now / 1000);
    requestAnimationFrame(frame);
  }

  addEventListener('resize', resize);
  addEventListener('load', measure);
  new ResizeObserver(measure).observe(document.body);
  resize();
  tS = scrollT();
  fetch(ROOT + 'manifest.json').then(r => r.json()).then(m => { M = m; load(); });
  requestAnimationFrame(t => { last = t; frame(t); });

  // for tools/shots.mjs: put the film at any t, every frame of that shot loaded
  window.__film = {
    set: t => { forced = t; },
    release: () => { forced = null; },
    ready: () => Object.keys(shots).length > 0 && Object.values(shots).every(s => s.frames.every(f => f.done)),
    frame: () => paint(forced ?? tS, performance.now() / 1000),
  };
})();
