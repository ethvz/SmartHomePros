"""Which 3D Home model each Specs copy was made from (tools/spec3d/made.json, written by bake.py and turn.py), and which copies are behind."""
import hashlib, json, pathlib
REPO = pathlib.Path(__file__).resolve().parents[2]; F = REPO / 'tools/spec3d/made.json'
def sha(p): return hashlib.sha256(pathlib.Path(p).read_bytes()).hexdigest()[:16]
def model(k, root=REPO):
    """the model's own file (the camera's too for the Outdoor Camera with the Spotlight: one product built on the other)"""
    P = pathlib.Path(root) / 'pitch/assets/tour/prod'; return '+'.join(sha(P / f'{n}.js') for n in (['ocp', 'ocspot'] if k in ('ocp', 'ocspot') else [k]))
def behind(root=REPO):
    root = pathlib.Path(root); m = json.loads((root / 'tools/spec3d/made.json').read_text()); S = root / 'pitch/assets/spec3d'; out = []
    for k in sorted(p.stem for p in (root / 'pitch/assets/tour/prod').glob('*.js') if (S / f'{p.stem}.l.jpg').exists() or p.stem in m):
        f = 'ocspot' if k == 'ocp' else k; e = m.get(k) or {}
        if e.get('model') != model(k, root): out.append(f'{k}: the 3D Home model changed, its Specs copy did not')
        elif e.get('copy') != sha(S / f'{f}.l.jpg'): out.append(f'{k}: the Specs copy is not the one bake.py made')
        elif e.get('turn') != e['copy']: out.append(f'{k}: the first picture and the iPhone turn show an older copy')
    return out
