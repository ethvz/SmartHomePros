#!/usr/bin/env python3
"""Contact sheets of the final screens per size: design/pilot/img/all-<WxH>.jpg from tools/sweep/last/look/final/."""
from pathlib import Path
from PIL import Image
R = Path(__file__).resolve().parents[2]; SRC = R / 'tools/sweep/last/look/final'; OUT = R / 'design/pilot/img'
SCREENS = ['dash-top', 'dash-menu', 'pitch-home', 'pitch-menu', 'pitch-doorbell', 'pitch-packages', 'recruit-home', 'recruit-menu', 'recruit-why', 'recruit-calc']
for d in sorted(SRC.iterdir()):
    w, h = map(int, d.name.split('x')); cols = 5 if w < 600 else 2 if w > h else 3
    tw = {5: 300, 3: 410, 2: 590}[cols] if min(w, h) >= 600 else (300 if w < h else 560); cols = cols if min(w, h) >= 600 else (5 if w < h else 2)
    th = round(tw * h / w); g = 12; ims = [Image.open(d / f'{s}.png').convert('RGB').resize((tw, th), Image.LANCZOS) for s in SCREENS if (d / f'{s}.png').exists()]
    rows = -(-len(ims) // cols); sh = Image.new('RGB', (g + cols * (tw + g), g + rows * (th + g)), (0, 0, 0))
    for i, im in enumerate(ims): sh.paste(im, (g + (i % cols) * (tw + g), g + (i // cols) * (th + g)))
    sh.save(OUT / f'all-{d.name}.jpg', quality=82); print(d.name, sh.size)
