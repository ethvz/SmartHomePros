#!/usr/bin/env python3
"""Proof that the screenshot check (tools/shotcheck.py) sees a one-word change and nothing else.

  ~/.shp-sweep/bin/python tools/tests/shotcheck_proof.py              plant, check on iPad landscape, iPad portrait, iPhone
  ... --keep                                                           leave the planted copy (prints where) to look at it

Makes a clean copy of this commit, plants one word on three screens (Fast Recruit's Competitions and History, Fast Pitch's map),
runs that copy's shotcheck against this commit and passes only when exactly those three screens are flagged on every size:
a screen missing is a miss, any other screen is a false alarm. Uses this copy's tools/shotcheck.py, committed or not.
Exits 1 on a miss or a false alarm. The live pictures are cached, so a second run is quicker.
"""
import argparse, json, shutil, subprocess, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WORD = 'Proof'
PLANT = [  # file, exact text, replacement; each text must appear exactly once
    ('recruit/boards_Experience.json', '>Competitions</div>', f'>Competitions {WORD}</div>'),
    ('recruit/boards_Why-Vivint.json', '>History</div>', f'>History {WORD}</div>'),
    ('pitch/index.html', '<span>Families</span>', f'<span>Families {WORD}</span>'),
]
SCREENS = ['recruit-competitions', 'recruit-history', 'pitch-map']
SIZES = ['ipad', 'ipad-portrait', 'iphone']


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--keep', action='store_true'); ap.add_argument('--jobs', default='4')
    a = ap.parse_args()
    head = subprocess.run(['git', '-C', str(ROOT), 'rev-parse', 'HEAD'], capture_output=True, text=True, check=True).stdout.strip()
    wt = Path(tempfile.mkdtemp(prefix='shotproof-')) / 'copy'
    subprocess.run(['git', '-C', str(ROOT), 'worktree', 'add', '-q', '--detach', str(wt), head], check=True)
    try:
        shutil.copy(ROOT / 'tools' / 'shotcheck.py', wt / 'tools' / 'shotcheck.py')
        for f, old, new in PLANT:
            p = wt / f; s = p.read_text()
            if s.count(old) != 1: sys.exit(f'proof: "{old}" is in {f} {s.count(old)} times, expected once (update PLANT)')
            p.write_text(s.replace(old, new))
        r = subprocess.run([sys.executable, str(wt / 'tools' / 'shotcheck.py'), '--base', head, '--apps', 'dash,pitch,recruit',
                            '--sizes', ','.join(SIZES), '--jobs', a.jobs])
        rep = ROOT / 'tools' / 'sweep' / 'last' / 'shotproof'; shutil.rmtree(rep, ignore_errors=True)
        shutil.copytree(wt / 'tools' / 'sweep' / 'last' / 'shotcheck', rep)   # keep the report (before | after | difference)
        res = json.loads((rep / 'result.json').read_text())
        want = {f'{s}/{x}' for s in SIZES for x in SCREENS}; got = set(res['changed'])
        miss, extra = sorted(want - got), sorted(got - want)
        print('\nproof: planted screens, changed pixels:')
        for k in sorted(want): print(f'  {k}: {res["pixels"].get(k)}')
        rest = sorted(((v, k) for k, v in res['pixels'].items() if k not in want), reverse=True)[:5]
        print('proof: most changed pixels on the screens that should look the same:', ', '.join(f'{k} {v}' for v, k in rest))
        if r.returncode != 1: print('proof: shotcheck should have exited 1 (planted screens were not expected)')
        for k in miss: print(f'  MISSED  {k}')
        for k in extra: print(f'  FALSE ALARM  {k} ({res["pixels"].get(k)} px)')
        ok = not miss and not extra and r.returncode == 1
        print(f'proof: report in {rep / "index.html"}'); print('proof: PASS' if ok else 'proof: FAIL'); sys.exit(0 if ok else 1)
    finally:
        if a.keep: print(f'proof: planted copy kept at {wt}')
        else: subprocess.run(['git', '-C', str(ROOT), 'worktree', 'remove', '--force', str(wt)])


if __name__ == '__main__':
    main()
