// The film: real footage drawn frame by frame from the native scroll position. One unit of t per [data-film]
// section; each section plays its shot, neighbouring shots dissolve into each other at the band change, and
// the last shot is held under the price before the cheese floods the page into the yellow template.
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
    join: el.hasAttribute('data-join'), pin: $('.pin', el) }));
  const DONE = chapters.findIndex(c => c.hold), GAP = chapters.findIndex(c => c.shot === 'gap');
  let M = {}, set = '', shots = {};

  /* ---------------------------------------------------------------- loading: the shot under the reader, the next three and the last one; the rest when the reader gets there */
  const pickSet = () => innerWidth / innerHeight >= 1 ? 'd' : 'm';
  let queue = [], busy = 0;
  function pump() {
    while (busy < 6 && queue.length) {
      const img = queue.shift();
      busy++;
      img.onload = img.onerror = () => { busy--; img.done = true; img.ok = img.naturalWidth > 0; dirty = true; pump(); };
      img.src = img.dataset.src;
    }
  }
  function load() {
    set = pickSet();
    shots = {};
    for (const [name, s] of Object.entries(M)) {
      const frames = Array.from({ length: s.n }, (_, k) => { const im = new Image(); im.decoding = 'async'; im.dataset.src = `${ROOT}${name}/${set}/${String(k + 1).padStart(3, '0')}.webp`; return im; });
      shots[name] = { ...s, frames };
    }
    queue = []; near = -1; want();
  }
  let near = -1;
  function want(all) { // someone who goes straight to the menu never pays for the film
    const here = Math.floor(scrollT());
    if (here === near && !all) return;
    near = here;
    const order = chapters.filter(c => shots[c.shot] && (all || c.i >= here - 1 && c.i <= here + 3)).sort((a, b) => Math.abs(a.i - here - .1) - Math.abs(b.i - here - .1)).map(c => c.shot);
    queue = [...new Set(order)].flatMap(n => { // first frame, last frame, then every 4th, then the rest
      const f = shots[n].frames, idx = [0, f.length - 1, ...f.keys()].filter((k, j, a) => a.indexOf(k) === j);
      return [...idx.filter(k => k % 4 === 0), ...idx.filter(k => k % 4)].map(k => f[k]);
    }).filter(im => !im.src);
    pump();
  }
  const nearest = (s, k) => { // the closest frame already in memory
    for (let d = 0; d < s.n; d++) { const a = s.frames[k - d], b = s.frames[k + d]; if (a && a.ok) return a; if (b && b.ok) return b; }
    return null;
  };

  /* ---------------------------------------------------------------- scroll → t */
  let tops = [], hs = [], tilt = 0, dirty = true; // dirty: something other than t changed (layout, size, a frame arrived), so the next frame repaints
  function measure() { tops = chapters.map(c => c.el.getBoundingClientRect().top + scrollY); hs = chapters.map(c => c.el.offsetHeight); dirty = true;
    const card = DONE >= 0 && $('.card', chapters[DONE].el); // on phones the price card stands where the burger is: how far the shot tilts up to clear it
    tilt = card && pickSet() === 'm' ? clamp(.68 - card.offsetTop / innerHeight, 0, .34) : 0;
  }
  function scrollT() {
    const c = scrollY + innerHeight / 2;
    for (let i = chapters.length - 1; i >= 0; i--) if (c >= tops[i]) return Math.min(i + (c - tops[i]) / hs[i], chapters.length);
    return 0;
  }

  /* ---------------------------------------------------------------- drawing: every cut is one camera move */
  // A shot plays across its chapter and D into each neighbour, so the outgoing tail and the incoming head are both still
  // moving while they dissolve. The camera never restarts: one slow push-in for the whole film that speeds up through
  // every cut. On wide screens a cut between a full-bleed landscape shot and a portrait square morphs the frame itself.
  const D = reduce ? .12 : .28, PUSH = .035, THROUGH = .04;
  const EXT = .42, PAPER = '#F6F0E6'; // how strongly a portrait shot's plate shows through the paper under the copy
  // data-join: a shot filmed from the same spot as the one before. That cut is a match cut: the outgoing shot has finished, the
  // incoming one has not started, and the camera runs on, so it is the same burger before and after, never two on top of each other.
  const J = .1, FADE = .42; // FADE: the share of a portrait shot that melts into the copy's side
  const joins = k => !!(chapters[k - 1] && chapters[k] && chapters[k].join);
  for (const c of chapters) { // a held chapter carries on the shot before it
    const p = c.i && chapters[c.i - 1].shot === c.shot ? chapters[c.i - 1] : null;
    if (p) { Object.assign(c, { from: p.from, to: p.to, base: p.base }); continue; }
    c.from = joins(c.i) ? c.i + J : c.i ? c.i - D : 0; c.to = c.hold ? c.i + .3 : joins(c.i + 1) ? c.i + 1 - J : joins(c.i) ? c.i + .9 : c.i + 1 + D; // the span its frames play over (after a match cut the new ingredient is down by mid-chapter, while its name is still up)
    c.base = joins(c.i) ? chapters[c.i - 1].base : c.from;                                               // where its push-in starts
  }
  const isCut = k => { const a = chapters[k - 1], b = chapters[k]; return !!(a && b && shots[a.shot] && shots[b.shot] && a.shot !== b.shot); };
  function cam(t) { let L = PUSH * t; for (let k = 1; k < chapters.length; k++) if (isCut(k) && !joins(k)) L += THROUGH * eio(seg(t, k - D, k + D)); return L; }
  const zoom = (c, t) => reduce ? 1 : Math.exp(cam(t) - cam(c.base));
  function frameOf(c, t, time) {
    const s = shots[c.shot];
    if (c.i === 0) return reduce ? 0 : (s.n - 1) * (.5 - .5 * Math.cos(time * .55)); // the hero breathes on its own, there and back: no seam
    return (s.n - 1) * seg(t, c.from, c.to);
  }

  let W = 0, H = 0, tS = 0, rest = 0; // rest: 0 scrolling … 1 the reader has stopped
  const lay = document.createElement('canvas'), lx = lay.getContext('2d'); // one shot, composed in its frame
  const bl = document.createElement('canvas'), bx = bl.getContext('2d');   // and an out-of-focus copy at 1/8 size
  const ext = document.createElement('canvas'), ex = ext.getContext('2d'); // a portrait shot's plate carried on under the copy, 1/10 size:
  const ex0 = document.createElement('canvas'), e0 = ex0.getContext('2d'); // put together sharp here first, then blurred in one pass (no seam)
  function resize() {
    // sized from the canvas's own box (100lvh), not innerHeight: on phones the toolbar coming and going changes innerHeight
    // while scrolling; the footage would be drawn for one height and stretched to the other, and the canvas reallocated each time
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    const w = Math.round((canvas.clientWidth || innerWidth) * dpr), h = Math.round((canvas.clientHeight || innerHeight) * dpr);
    if (w !== W || h !== H) {
      W = canvas.width = lay.width = w; H = canvas.height = lay.height = h;
      bl.width = Math.round(W / 8); bl.height = Math.round(H / 8); bx.filter = 'blur(1.5px)'; bx.imageSmoothingQuality = 'medium';
      ext.width = ex0.width = Math.round(W / 10); ext.height = ex0.height = Math.round(H / 10); ex.filter = 'blur(2px)'; e0.imageSmoothingQuality = 'medium';
    }
    measure();
    if (M && Object.keys(M).length && pickSet() !== set) load();
  }
  // the reel and the crunch are portrait: on wide screens they fill the screen's height on the far side from the copy and
  // run off that edge; the side towards the copy melts into the paper the copy sits on, so shot and copy are one frame, no box
  const port = c => set === 'd' && shots[c.shot].kind === 'port';
  const side = () => -1; // the copy is on the left of every shot: it holds still while the film changes beside it
  function geom(c) {
    if (!port(c)) return { x: 0, y: 0, w: W, h: H };
    const w = Math.round(Math.min(W * .64, H * 1.3));
    return { x: W - w, y: 0, w, h: H };
  }
  const mix = (a, b, e) => ({ x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e), w: lerp(a.w, b.w, e), h: lerp(a.h, b.h, e) });
  const crop = (img, z, R) => { // the source rect that covers R, pushed in by z
    const iw = img.naturalWidth, ih = img.naturalHeight, k = Math.min(iw / R.w, ih / R.h) / z, w = R.w * k, h = R.h * k;
    return [(iw - w) / 2, (ih - h) / 2, w, h, R.x, R.y, R.w, R.h];
  };
  function compose(c, t, time, R, m, sd, next, na) { // next at na: the shot a match cut is dissolving into, laid over before any fading so the two never add up; the shot into lay, cropped to R; m: 0 full-bleed … 1 its edge towards the copy (sd) melted away
    const s = shots[c.shot], z = zoom(c, t), f = frameOf(c, t, time);
    lx.globalCompositeOperation = 'source-over';
    lx.clearRect(0, 0, W, H);
    const put = (f, alpha, s) => { // frame blending makes 8 fps scrub like 60; at rest it settles on one clean frame, no double image
      const k = Math.floor(f), fr = c.i ? lerp(f - k, Math.round(f - k), rest) : f - k, a = nearest(s, k), b = fr > .02 ? nearest(s, Math.min(s.n - 1, k + 1)) : null;
      if (!a) return;
      lx.globalAlpha = alpha; lx.drawImage(a, ...crop(a, z, R));
      if (b && b !== a) { lx.globalAlpha = alpha * fr; lx.drawImage(b, ...crop(b, z, R)); }
    };
    put(f, 1, s);
    if (next) put(frameOf(next, t, time), na, shots[next.shot]);
    lx.globalAlpha = 1;
    if (m > 0) { // the plate under the copy: the shot's own edge strip, mirrored at the seam and stretched to the screen's edge, out of focus
      const k = ext.width / W, S = .2 * R.w, a = sd < 0 ? 0 : R.x + R.w, b = sd < 0 ? R.x : W; // the copy's side of the screen: a…b
      e0.clearRect(0, 0, ex0.width, ex0.height);
      e0.drawImage(lay, R.x, R.y, R.w, R.h, R.x * k, R.y * k, R.w * k, R.h * k);
      if (b - a > 1) {
        e0.save(); e0.translate((sd < 0 ? b : W) * k, 0); e0.scale(-1, 1);
        e0.drawImage(lay, sd < 0 ? R.x : R.x + R.w - S, R.y, S, R.h, 0, R.y * k, (b - a) * k, R.h * k);
        e0.restore();
      }
      ex.clearRect(0, 0, ext.width, ext.height); ex.drawImage(ex0, 0, 0);
      // then the shot itself takes a long, eased fade on the copy's side only: its other three edges are the screen's
      const F = FADE * Math.sqrt(m) * R.w, x0 = sd < 0 ? R.x : R.x + R.w, g = lx.createLinearGradient(x0, 0, x0 - sd * F, 0);
      for (const q of [0, .2, .4, .6, .8, 1]) g.addColorStop(q, `rgba(0,0,0,${q * q * (3 - 2 * q)})`);
      lx.globalCompositeOperation = 'destination-in'; lx.fillStyle = g; lx.fillRect(R.x, R.y, R.w, R.h);
      lx.globalCompositeOperation = 'source-over';
    }
    return lay;
  }
  function show(src, alpha, op = 'source-over') {
    if (alpha <= 0) return;
    ctx.globalAlpha = alpha; ctx.globalCompositeOperation = op; ctx.drawImage(src, 0, 0, W, H);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  const soft = () => { bx.clearRect(0, 0, bl.width, bl.height); bx.drawImage(lay, 0, 0, bl.width, bl.height); return bl; };
  function single(c, t, time, alpha, next, na) { // one shot in its own frame
    const p = port(c), L = compose(c, t, time, geom(c), +p, side(c), next, na), up = Math.round(tilt * H * eio(seg(t, DONE - .1, DONE + D)));
    if (p) show(ext, alpha * EXT);
    if (up) { // the table runs on below the frame, mirrored at the seam, under the card's shade
      ctx.save(); ctx.translate(0, 2 * (H - up)); ctx.scale(1, -1); ctx.drawImage(L, 0, H - up, W, up, 0, H - 2 * up, W, up); ctx.restore();
      ctx.drawImage(L, 0, -up, W, H);
    } else show(L, alpha);
  }
  function cut(A, B, x, t, time) { // x: 0…1 across the dissolve; both shots share one frame that morphs from A's to B's
    const e = eio(x), R = mix(geom(A), geom(B), e), m = lerp(+port(A), +port(B), e), sd = side(port(B) ? B : A), k = eio(seg(x, .12, .95));
    compose(A, t, time, R, m, sd);
    if (m > 0) show(ext, EXT * (1 - e));                  // the copy's side goes back to clean paper between two plates
    show(lay, 1);
    show(soft(), .85 * eio(seg(x, .1, .9)));              // the outgoing shot drifts out of focus,
    compose(B, t, time, R, m, sd);
    if (m > 0) show(ext, EXT * e * k);
    show(soft(), .75 * eout(seg(x, 0, .55)), 'lighten'); // the incoming one's highlights bloom through it first,
    show(lay, k);                                         // then its picture resolves
  }

  /* ---------------------------------------------------------------- the cheese flood (from their reel: the sauce takes over the screen) */
  const flood = $('.flood'), fBody = $('.flood-body'), fShine = $('.flood-shine');
  let seed = 11;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const DR = Array.from({ length: 22 }, (_, i) => ({ x: (i + .2 + rnd() * .6) / 22, w: .02 + rnd() * .035, L: .08 + rnd() * .3 }));
  // Two beats, so the dark film hands over to the yellow pages instead of being wiped: melt, the cheese creeps in over
  // the top of the frame and its drips lengthen down the burger; flow, the sheet comes down the screen. top: the menu's
  // top edge on screen. The cheese never comes below it: once poured it rests on the menu's edge and goes up with the
  // page (same yellow as the sheet, so the page has turned: no shine, no shading), the drips drawing back so they never touch the board.
  const sio = t => (1 - Math.cos(Math.PI * t)) / 2;
  const fStop = $('.flood stop:last-child'), fGrad = $('#flood-g');
  function paintFlood(melt, flow, top) {
    const on = melt > 0 && top > 0;
    flood.style.visibility = on ? 'visible' : 'hidden';
    const w = innerWidth, h = innerHeight, dmax = .42 * h, total = h + dmax, k = clamp(top / h);
    const edge = Math.min(.12 * h * eout(melt) + .88 * h * sio(flow), top); // where the sheet's lower edge sits on screen
    document.documentElement.toggleAttribute('data-flood', on && edge > 70); // the bar goes to ink once the cheese is behind it
    if (!on) return;
    flood.setAttribute('viewBox', `0 0 ${w} ${total}`);
    flood.style.height = total + 'px';
    fGrad.setAttribute('y1', h - .1 * h); fGrad.setAttribute('y2', total); // thinner, paler raclette towards the drips' tips
    fStop.setAttribute('stop-color', `rgb(${Math.round(lerp(255, 255, k))},${Math.round(lerp(180, 223, k))},${Math.round(lerp(0, 126, k))})`); // flat as the sheet once it rests on the menu
    const grow = (.2 + .8 * eio(melt)) * k;
    let d = `M0 0H${w}V${h}`, shine = '';
    for (let i = DR.length - 1; i >= 0; i--) { // right to left along the bottom edge, a rounded tongue for each drip
      const { x, w: dw, L } = DR[i], cx = x * w, hw = Math.max(14, dw * w) / 2, len = L * dmax * grow, nx = i ? DR[i - 1].x * w + Math.max(14, DR[i - 1].w * w) / 2 : 0;
      const tip = h + Math.max(0, len - hw); // a drip shorter than it is wide stays a bump below the edge, never a notch above it
      d += `L${cx + hw} ${h}C${cx + hw * .7} ${h + len * .4} ${cx + hw} ${tip} ${cx} ${h + len}C${cx - hw} ${tip} ${cx - hw * .7} ${h + len * .4} ${cx - hw} ${h}`;
      if (nx > 0) d += `Q${(cx - hw + nx) / 2} ${h + 14 * grow} ${nx} ${h}`;
      if (len > hw * 1.5 && top >= h) shine += `M${cx + hw * .35} ${h + len * .25}L${cx + hw * .3} ${h + len - hw * 1.1}`;
    }
    fBody.setAttribute('d', d + `L0 ${h}Z`); fShine.setAttribute('d', shine);
    flood.style.transform = `translate3d(0,${edge - h}px,0)`;
  }

  /* ---------------------------------------------------------------- one frame */
  function paint(t, time) {
    const i = Math.min(Math.floor(t), chapters.length - 1);
    // copy: each card arrives and leaves with its shot
    for (const c of chapters) {
      if (!c.pin) continue;
      const v = t - c.i, din = eout(c.hold ? seg(v, .16, .3) : seg(v, .02, D)), dout = c.hold ? seg(v, .5, .66) : seg(v, 1 - D, .98); // in and out with the dissolves, rising through the cut; the price steps back as the cheese melts in
      const op = c.i === 0 ? 1 - dout : din * (1 - dout); // the pins are fixed (.pins-fixed): only this moves a card, never the scroll
      c.pin.style.opacity = op;
      c.pin.style.visibility = op > .002 ? '' : 'hidden';
      c.pin.style.transform = reduce ? '' : `translate3d(0,${(1 - din) * 48 - dout * dout * dout * 48}px,0)`;
    }
    // poured over the price card before the menu's top comes up the screen (#secret is tall to give both beats room)
    const melt = DONE >= 0 ? seg(t - DONE, .42, .64) : 0, flow = DONE >= 0 ? seg(t - DONE, .6, .86) : 0;
    const gapTop = GAP >= 0 ? chapters[GAP].el.getBoundingClientRect().top : Infinity;
    paintFlood(melt, flow, gapTop);
    const off = flow >= 1 || (GAP >= 0 && i >= GAP);
    document.documentElement.classList.toggle('film-off', off);
    if (off) return;
    want();
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
    const k = Math.round(t), d = joins(k) ? J : D, x = (t - k + d) / (2 * d);
    if (x > 0 && x < 1 && isCut(k)) {
      if (joins(k)) single(chapters[k - 1], t, time, 1, chapters[k], lerp(eio(x), Math.round(x), rest));
      else if (reduce) { single(chapters[k - 1], t, time, 1); single(chapters[k], t, time, eio(x)); } // a plain short dissolve
      else cut(chapters[k - 1], chapters[k], x, t, time);
    } else if (shots[chapters[i].shot]) single(chapters[i], t, time, 1);
    if (melt > 0) { // the footage takes the cheese's warm light before the cheese takes the screen
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, `rgba(255,190,40,${.6 * melt})`); g.addColorStop(.55, `rgba(255,200,70,${.2 * melt + .3 * flow})`); g.addColorStop(1, `rgba(255,200,70,${.35 * flow})`);
      ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over';
    }
  }

  let last = performance.now(), forced = null, painted = NaN, tWas = NaN, movedAt = 0;
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    const tT = forced ?? scrollT();
    tS = reduce || forced !== null || Math.abs(tT - tS) > 1.5 ? tT : lerp(tS, tT, 1 - Math.exp(-dt * 10)); // long jumps cut, short ones glide
    if (Math.abs(tT - tS) < 1e-4) tS = tT;
    if (tT !== tWas) { tWas = tT; movedAt = now; } // even the slowest scroll is moving: settle only once the position has stopped changing
    const r = clamp(rest + (now - movedAt > 150 ? dt / .25 : -dt / .12)); if (r !== rest) { rest = r; dirty = true; }
    // a still reader sees a still frame: repaint only when t moved or something else did, except while the hero loops on its own
    if (dirty || tS !== painted || (!reduce && tS < 1 + D)) { dirty = false; painted = tS; paint(tS, now / 1000); }
    requestAnimationFrame(frame);
  }

  document.documentElement.classList.add('film-on'); // shows the canvas and grain (styles.css): without this script the page reads on its own
  addEventListener('resize', resize);
  addEventListener('load', measure);
  new ResizeObserver(measure).observe(document.body);
  resize();
  tS = scrollT();
  document.documentElement.classList.add('pins-fixed'); // the cards hold still through every cut instead of riding the scroll out
  paint(tS, 0);
  fetch(ROOT + 'manifest.json').then(r => r.json()).then(m => { M = m; load(); });
  requestAnimationFrame(t => { last = t; frame(t); });

  // for tools/shots.mjs: put the film at any t, every frame of that shot loaded
  window.__film = {
    set: t => { forced = t; rest = 0; }, // as if scrolling; the running page settles it 400 ms later
    release: () => { forced = null; },
    all: () => want(true),
    ready: () => Object.keys(shots).length > 0 && Object.values(shots).every(s => s.frames.every(f => f.done)),
    frame: () => paint(forced ?? tS, performance.now() / 1000),
  };
})();
