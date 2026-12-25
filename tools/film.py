#!/usr/bin/env python3
"""Cut the client's two Raclette reels into the WebP frame sequences the page scrubs.

  python3 tools/film.py            all shots
  python3 tools/film.py slide fry  only these (the manifest keeps the others)
  python3 tools/film.py --look     one graded frame per shot, into $TMPDIR/film-look.jpg, nothing written to docs

Reads source/reels/{a,b}.mp4 (not in git: instagram.com/p/DgalpJVKQrl = a, /p/DhBGacVKMwu = b, 720x1280, 30 fps).
Writes docs/assets/film/<shot>/{d,m}/NNN.webp and manifest.json.
Everything happens in memory: decoded frames as PNG are 1.5 MB each and fill a small disk.

For each shot: 1. the reel's burned-in caption comes off: under each letter the real pixels are taken from neighbouring
frames (optical flow), what no frame shows is inpainted; 2. shots of a few frames get in-betweens (optical flow), so half a
second scrubs smoothly over a whole chapter; 3. one grade: the counter lands on the page's paper colour in both reels.
Next month's Secret: put the new reel in source/reels, edit SHOTS, run this, then edit the film sections in index.html.
"""
import json, os, sys, tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

cv2.setNumThreads(1)  # one process per frame already fills the machine

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'docs/assets/film'
# shot: reel, first frame, last frame (1-based), frames wanted, kind (port: runs off the screen's edge beside the copy | land: full screen), centre y of the desktop crop
SHOTS = {
    'hero':       ('a', 234, 264, 30, 'port', .56),
    'toast':      ('a', 35, 40, 16, 'port', .56),
    'sauce':      ('a', 41, 48, 22, 'port', .50),
    'roquette':   ('a', 56, 64, 22, 'port', .46),
    'cornichons': ('a', 65, 74, 20, 'port', .56),
    'oignons':    ('a', 75, 95, 26, 'port', .56),
    'bacon':      ('b', 80, 139, 30, 'port', .56),
    'fry':        ('a', 26, 34, 22, 'port', .62),
    'fillet':     ('b', 163, 232, 34, 'port', .52),
    'pan':        ('b', 140, 162, 16, 'port', .50),
    'slide':      ('b', 1, 79, 44, 'land', .40),
    'crown':      ('b', 307, 368, 38, 'port', .54),
}
ROI = (480, 800, 80, 640)  # y0 y1 x0 x1: the caption and the room around it
REACH = 10                 # how many frames each way to look for the pixels under a letter


def read(name):
    cap, out = cv2.VideoCapture(str(ROOT / f'source/reels/{name}.mp4')), []
    while True:
        ok, f = cap.read()
        if not ok:
            return out
        out.append(f)


def letters(fr):  # the caption is what stays bright through every shot
    st = np.stack([f[560:720, 160:560] for f in fr[::3]]).astype(np.float32)
    m = np.zeros(fr[0].shape[:2], np.uint8)
    m[560:720, 160:560] = np.percentile(st.min(-1), 4, axis=0) > 118
    return cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))


def flow(a, b):
    g = lambda i: cv2.cvtColor(i, cv2.COLOR_BGR2GRAY)
    return cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM).calc(g(a), g(b), None)


def warp(im, f, k=1.0, mode=cv2.INTER_LINEAR, **kw):
    gy, gx = np.mgrid[0:f.shape[0], 0:f.shape[1]].astype(np.float32)
    return cv2.remap(im, gx + k * f[..., 0], gy + k * f[..., 1], mode, **kw)


def clean(shot, m, t):
    y0, y1, x0, x1 = ROI
    mr, need = m[y0:y1, x0:x1], m[y0:y1, x0:x1] > 0
    roi = {s: shot[s][y0:y1, x0:x1] for s in range(max(0, t - REACH), min(len(shot), t + REACH + 1))}
    seed = {s: cv2.inpaint(r, mr, 3, cv2.INPAINT_TELEA) for s, r in roi.items()}
    acc, w = np.zeros((*mr.shape, 3), np.float32), np.zeros(mr.shape, np.float32)
    for s in sorted(roi, key=lambda s: abs(s - t))[1:]:
        f, b = flow(seed[t], seed[s]), flow(seed[s], seed[t])
        err = np.linalg.norm(f + warp(b, f, borderValue=(99, 99)), axis=2)          # there and back again: trust only flow that agrees
        ok = need & (warp((mr == 0).astype(np.float32), f) > .98) & (err < 1.2)
        ww = ok / abs(s - t) ** 1.5
        acc += warp(roi[s], f, mode=cv2.INTER_CUBIC).astype(np.float32) * ww[..., None]
        w += ww
    fill, have = seed[t].astype(np.float32), w > 0
    fill[have] = acc[have] / w[have][:, None]
    fill = np.where(need[..., None], fill, roi[t]).clip(0, 255).astype(np.uint8)
    if (need & ~have).any():
        fill = cv2.inpaint(fill, (need & ~have).astype(np.uint8), 3, cv2.INPAINT_TELEA)
    fill = np.where(need[..., None], cv2.medianBlur(fill, 5), fill)                  # no speckle left where letters were
    a = cv2.GaussianBlur(cv2.dilate(mr, np.ones((3, 3), np.uint8)).astype(np.float32), (5, 5), 0)[..., None]
    im = shot[t].copy()
    im[y0:y1, x0:x1] = fill * a + roi[t] * (1 - a)
    return im


def between(a, b, k):  # the picture k of the way from a to b
    if k < .02:
        return a
    h = lambda i: cv2.resize(i, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA)
    up = lambda f: cv2.resize(f, (a.shape[1], a.shape[0])) * 2
    fab, fba = up(flow(h(a), h(b))), up(flow(h(b), h(a)))
    # backward warps with each flow scaled to the in-between moment; close frames, so the flow at the target is taken as the flow at the source
    x, y = warp(a, fab, -k).astype(np.float32), warp(b, fba, -(1 - k)).astype(np.float32)
    return (x * (1 - k) + y * k).astype(np.uint8)


def grade(im, white):  # counter → paper, a little contrast and warmth; highlights roll off instead of clipping
    x = im[..., ::-1].astype(np.float32) / np.array(white, np.float32) * np.array([.935, .912, .87], np.float32)
    x = np.where(x > .86, .86 + .14 * np.tanh((x - .86) / .14), x)
    x = x + .10 * (x - .5) * (1 - (2 * x - 1) ** 2).clip(0)
    g = x @ np.array([.3, .59, .11], np.float32)
    return ((g[..., None] + (x - g[..., None]) * 1.12).clip(0, 1) * 255).astype(np.uint8)


WHITE = {'a': (205, 203, 203), 'b': (214, 204, 199)}  # the counter in each reel


def crops(im, kind, cy):
    h, w = im.shape[:2]
    ch = w if kind == 'port' else round(w * 10 / 16)
    y = min(max(0, round(cy * h - ch / 2)), h - ch)
    d = Image.fromarray(im[y:y + ch])
    if kind == 'land':  # full screen on a wide one: enlarge here with a better filter than the canvas has
        d = d.resize((1200, 750), Image.LANCZOS)
        d = Image.fromarray(cv2.addWeighted(np.asarray(d), 1.35, cv2.GaussianBlur(np.asarray(d), (0, 0), 1.6), -.35, 0))
    return {'d': d, 'm': Image.fromarray(im).resize((630, 1120), Image.LANCZOS)}


def one(job):
    name, reel, shot, m, i, pos, kind, cy = job
    k = int(pos)
    im = clean(shot, m, k)
    if pos - k > .02:
        im = between(im, clean(shot, m, k + 1), pos - k)
    im = grade(im, WHITE[reel])
    out = crops(im, kind, cy)
    if i is None:
        return name, out
    for s, q in (('d', 62), ('m', 56)):
        out[s].save(OUT / name / s / f'{i + 1:03d}.webp', quality=q, method=5)
    return name, None


if __name__ == '__main__':
    look = '--look' in sys.argv
    names = [a for a in sys.argv[1:] if a in SHOTS] or list(SHOTS)
    reels = {r: read(r) for r in {SHOTS[n][0] for n in names}}
    masks = {r: letters(f) for r, f in reels.items()}
    jobs = []
    for n in names:
        r, a, b, want, kind, cy = SHOTS[n]
        shot = reels[r][a - 1:b]
        if look:
            jobs.append((n, r, shot, masks[r], None, len(shot) * .6 // 1, kind, cy))
            continue
        for s in 'dm':
            (OUT / n / s).mkdir(parents=True, exist_ok=True)
            for f in (OUT / n / s).glob('*.webp'):
                f.unlink()
        for i in range(want):
            pos = i * (len(shot) - 1) / (want - 1)
            lo, hi = max(0, int(pos) - REACH), min(len(shot), int(pos) + REACH + 2)
            jobs.append((n, r, shot[lo:hi], masks[r], i, pos - lo, kind, cy))
    with ProcessPoolExecutor(min(6, os.cpu_count())) as ex:
        res = list(ex.map(one, jobs))
    if look:
        W = Image.new('RGB', (6 * 420, 2 * 420 + 2 * 420))
        for i, (n, o) in enumerate(res):
            W.paste(o['d'].resize((416, 416 if o['d'].width == o['d'].height else 260)), (i % 6 * 420, i // 6 * 840))
            W.paste(o['m'].resize((236, 420)), (i % 6 * 420, i // 6 * 840 + 420))
        W.save(Path(tempfile.gettempdir()) / 'film-look.jpg', quality=88)
        sys.exit()
    f = OUT / 'manifest.json'
    man = {k: v for k, v in (json.loads(f.read_text()) if f.exists() else {}).items() if k in SHOTS}
    man.update({n: {'n': SHOTS[n][3], 'kind': SHOTS[n][4]} for n in names})
    f.write_text(json.dumps(man, indent=1))
    for n in names:
        print(n, *(f'{s}: {sum(p.stat().st_size for p in (OUT / n / s).glob("*.webp")) // 1024} KB' for s in 'dm'))
