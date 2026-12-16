#!/usr/bin/env python3
"""Cut the shots of the scroll film into graded WebP frame sequences.

  python3 tools/film.py <folder with the source clips>

Writes docs/assets/film/<shot>/{d,m}/NNN.webp and docs/assets/film/manifest.json.
d = desktop: landscape clips at 1280x720, portrait clips as a 720x720 square around the subject
    (the page draws it beside the copy over a blurred, darkened copy of itself, bg.webp).
m = phone: everything at 720x1280; landscape clips are cropped around their subject.
Sources: Pexels (free licence) and the client's own Instagram reel; see README.
"""
import json, subprocess, sys, tempfile
from pathlib import Path
from PIL import Image

SRC = Path(sys.argv[1])
OUT = Path(__file__).resolve().parent.parent / 'docs/assets/film'

# one grade for the whole film: warm, a little contrast, a soft vignette, so stock and reel read as one shoot
WARM = 'colorbalance=rs=.12:gs=.02:bs=-.11:rm=.09:gm=.01:bm=-.09:rh=.05:bh=-.07,eq=contrast=1.1:saturation=1.1:gamma=1.04'
BACON = 'colorbalance=rs=.06:gs=.05:bs=-.10:rm=.04:gm=.04:bm=-.08:rh=-.03:gh=.03:bh=-.08,eq=contrast=1.1:saturation=.95:gamma=1.04'
BASE = 'colorbalance=rs=.05:bs=-.05:rm=.04:bm=-.04:rh=.02:bh=-.04,eq=contrast=1.07:saturation=1.04'
REEL = 'eq=contrast=1.04:saturation=1.03'
VIG = 'vignette=angle=PI/4.6'

# shot: source, start s, length s, fps, grade, kind (land|port), subject x (phone crop of landscape) or y (square crop of portrait)
SHOTS = {
    'crunch': ('9829921.mp4', 0.0, 5.7, 8, BASE, 'port', .36),
    'bun':    ('12282853.mp4', 0.5, 8.0, 8, WARM, 'land', .55),
    'fry':    ('3192360.mp4', 1.0, 7.5, 8, BASE, 'land', .55),
    'sauce':  ('7008581.mp4', 1.0, 9.0, 8, BASE, 'land', .46),
    'bacon':  ('12282853.mp4', 53.0, 8.0, 8, BACON, 'land', .55),
    'land':   ('reel.mp4', 0.0, 3.0, 10, REEL, 'port', .6),
    'pour':   ('reel.mp4', 6.5, 11.5, 10, REEL, 'port', .6),
    'bits':   ('reel.mp4', 21.0, 7.0, 10, REEL, 'port', .6),
}


def ff(args):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *args], check=True)


def frames(src, ss, t, fps, vf, out, q):  # this ffmpeg has no WebP encoder: PNG out, Pillow in
    out.mkdir(parents=True, exist_ok=True)
    for f in out.glob('*.webp'):
        f.unlink()
    with tempfile.TemporaryDirectory() as tmp:
        ff(['-ss', str(ss), '-t', str(t), '-i', str(src), '-vf', f'fps={fps},{vf}', str(Path(tmp) / '%03d.png')])
        for png in sorted(Path(tmp).glob('*.png')):
            Image.open(png).convert('RGB').save(out / (png.stem + '.webp'), quality=q, method=6)
    return len(list(out.glob('*.webp')))


manifest = {}
for name, (src, ss, t, fps, grade, kind, focus) in SHOTS.items():
    src = SRC / src
    w, h = map(int, subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries',
                                              'stream=width,height', '-of', 'csv=p=0', str(src)]).decode().split(','))
    if kind == 'land':
        d = f'{grade},{VIG},scale=1280:720:flags=lanczos'
        cw = round(h * 9 / 16)  # 9:16 window around the subject
        x = min(max(0, round(focus * w - cw / 2)), w - cw)
        m = f'crop={cw}:{h}:{x}:0,{grade},{VIG},scale=720:1280:flags=lanczos'
    else:
        y = min(max(0, round(focus * h - w / 2)), h - w)
        d = f'crop={w}:{w}:0:{y},{grade},scale=720:720:flags=lanczos'
        m = f'{grade},{VIG},scale=720:1280:flags=lanczos'
        # the soft backdrop the square sits on: one frame from the middle, blurred and darkened
        (OUT / name).mkdir(parents=True, exist_ok=True)
        bg = OUT / name / 'bg.png'
        ff(['-ss', str(ss + t / 2), '-i', str(src), '-frames:v', '1', '-vf',
            f'{grade},scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,gblur=sigma=38,eq=brightness=-.18:saturation=.8', str(bg)])
        Image.open(bg).convert('RGB').save(bg.with_suffix('.webp'), quality=55, method=6); bg.unlink()
    nd = frames(src, ss, t, fps, d, OUT / name / 'd', 60)
    nm = frames(src, ss, t, fps, m, OUT / name / 'm', 58)
    manifest[name] = {'n': min(nd, nm), 'fps': fps, 'kind': kind}
    print(f'{name}: {nd} desktop, {nm} phone frames')

(OUT / 'manifest.json').write_text(json.dumps(manifest, indent=1))
