#!/usr/bin/env python3
"""connect/desk/pages.json: each app's pages for the desktop side bar (connect/desk/desk.js), written by tools/build.py on every build.
Fast Recruit's come from recruit/proto.json, so a section added or renamed there follows by itself; Fast Pitch's are listed here in the
order of its own menu. pv = where each page's small picture is: [sheet, spot, rows] (tools/desk_previews.py makes the sheets)."""
import json, os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'connect/desk/pages.json')
PITCH = [('Products', [('3d', '3D Home'), ('hub', 'Smart Hub Pro'), ('dbcp', 'Doorbell Camera Pro'), ('ocp', 'Outdoor Camera Pro'), ('icp', 'Indoor Camera Pro'), ('therm', 'Thermostat')]),
         ('Pages', [('about', 'About'), ('videos', 'Videos'), ('awards', 'Awards'), ('sign', 'Yard Sign'), ('packages', 'Packages'), ('pricing', 'Pricing Options'), ('protection', 'Protection Plans'),
                    ('playback', 'Video Plans'), ('monitoring', 'Monitoring'), ('comparisons', 'Comparison'), ('history', 'History'), ('birdseye', 'Bird\u2019s-eye view')]),
         ('More', [('install', 'Professional Installation'), ('verify', 'Verify a Rep'), ('nrg', 'NRG'), ('reviews', 'Reviews'), ('compat', 'Compatibility'), ('buyouts', 'Buyouts'), ('military', 'Military'),
                   ('moves', 'Moves'), ('social', 'Social'), ('psa', 'PSA'), ('ai', 'AI Technologies')])]

# not in the bar's list (the products screen has them), but found with Command K, with a picture
MORE = ['app', 'ocspot', 'lock', 'garage', 'plug', 'keypad', 'motion', 'glass', 'window', 'water', 'smokeco', 'fire', 'pendant', 'fob', 'chime', 'gives', 'map', 'patents']


def slug(n): return re.sub(r'^-|-$', '', re.sub(r'[^a-z0-9]+', '-', n.lower().replace('\u2019', '')))


def pages():
    r = []
    for b, v in json.load(open(os.path.join(ROOT, 'recruit/proto.json')))['boards'].items():
        if not v.get('merged'): continue
        for s in v['sections']:
            x = {'s': slug(s['name']), 'n': s['name'], 'id': s.get('sid') or slug(s['name'])}
            if s is v['sections'][0]: x['h'] = 1   # (the page itself, its sections follow)
            if s.get('ph'): x['ph'] = 1
            r.append(x)
    return {'pitch': [{'s': k, 'n': n, 'g': g} for g, l in PITCH for k, n in l], 'recruit': r}


def write(pv=None):
    old = json.load(open(OUT)) if os.path.isfile(OUT) else {}
    d = pages(); d['pv'] = pv if pv is not None else old.get('pv', {})
    if d != old: open(OUT, 'w', encoding='utf-8').write(json.dumps(d, ensure_ascii=False, separators=(',', ':')) + '\n')
    return d


if __name__ == '__main__': d = write(); print(len(d['pitch']), 'Fast Pitch,', len(d['recruit']), 'Fast Recruit,', len(d['pv']), 'pictures')
