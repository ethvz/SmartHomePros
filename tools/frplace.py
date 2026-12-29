#!/usr/bin/env python3
"""Fast Recruit > Products pop-up: where Fast Pitch puts each Highlights picture beside its phone.

Opens Fast Pitch's Highlights (Outdoor, Doorbell and Indoor Camera Pro) on a sideways iPad, taps every feature and writes
tools/frplace.json: per product, per feature, [left, top, width, height] of the visible picture measured from the phone's top left
corner, in phone widths; null = no phone on that feature. tools/frprod.mjs puts them in recruit/frprod.json, so the pop-up keeps Pitch's proportions at
any size (Ethan 2026-12-29). Run after moving a Highlights picture in Pitch:  ~/.shp-sweep/bin/python tools/frplace.py && node tools/frprod.mjs
"""
import json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / 'sweep'))
import sweep

SEL = {'ocp': 'ocm', 'dbcp': 'dbm', 'icp': 'icm'}
READ = """(m) => { const im = document.querySelector('#' + m + 'Card img.on'), ph = document.querySelector('#' + m + 'Phone'), sec = ph.parentElement;
  const card = im && im.parentElement; if (!im || sec.classList.contains('solo') || ph.classList.contains('off') || ph.classList.contains('chm')) return null;
  const p = ph.getBoundingClientRect(), r = im.getBoundingClientRect(), c = getComputedStyle(im), k = r.width / im.offsetWidth, px = v => parseFloat(v) || 0;
  /* the box inside the padding, then the picture inside it (object-fit: contain) */
  const bx = r.left + px(c.paddingLeft) * k, by = r.top + px(c.paddingTop) * k, bw = r.width - (px(c.paddingLeft) + px(c.paddingRight)) * k, bh = r.height - (px(c.paddingTop) + px(c.paddingBottom)) * k;
  let w = bw, h = bh, x = bx, y = by;
  if (c.objectFit === 'contain') { const s = Math.min(bw / im.naturalWidth, bh / im.naturalHeight); w = im.naturalWidth * s; h = im.naturalHeight * s;
    const [ox, oy] = c.objectPosition.split(' ').map(v => /%/.test(v) ? parseFloat(v) / 100 : 0); x += (bw - w) * ox; y += (bh - h) * oy; }
  return [(x - p.left) / p.width, (y - p.top) / p.width, w / p.width, h / p.width].map(v => +v.toFixed(3)); }"""


def main():
    sweep.serve(); out = {}
    with sync_playwright() as pw:
        b = pw.webkit.launch()
        page = b.new_context(viewport={'width': 1180, 'height': 820}, has_touch=True).new_page()
        page.goto(sweep.BASE + 'index.html?pick&art', wait_until='domcontentloaded'); page.wait_for_timeout(800)
        page.evaluate("() => { localStorage.setItem('shp_gate', JSON.stringify({ u: 't', role: 'admin' })); localStorage.setItem('shpc_rail', 'off'); localStorage.setItem('shpc_a2hs', '1'); }")
        for k, m in SEL.items():
            page.goto('about:blank'); page.goto(sweep.BASE + 'pitch/index.html?art#go=' + k, wait_until='domcontentloaded'); page.wait_for_timeout(4000)
            page.evaluate("(m) => { const l = document.querySelector('#' + m + 'List'); l.closest('.otab, .psec').scrollIntoView({ block: 'start' }); for (let e = l; e; e = e.parentElement) if (e.scrollLeft) e.scrollLeft = 0; }", m); page.wait_for_timeout(1000)
            # (scrollIntoView can push the page sideways, which slides it under Pitch's section menu)
            side = page.evaluate("(m) => { let x = 0; for (let e = document.querySelector('#' + m + 'List'); e; e = e.parentElement) x += Math.abs(e.scrollLeft); return x; }", m); assert not side, f'{k}: scrolled {side} px sideways'
            btn = page.locator(f'#{m}List button:not(.hla-t)'); n = btn.count(); assert n, k + ': no Highlights list'   # (not .hla-t: Smart Actions, Pitch's last tile, has no picture)
            page.evaluate("(m) => document.querySelectorAll('#' + m + 'List button:not(.hla-t)')[1].click()", m); page.wait_for_timeout(400)
            page.evaluate("() => dispatchEvent(new Event('resize'))"); page.wait_for_timeout(1500)   # (Pitch lays the phone out again once the page is settled)
            out[k] = []
            for i in range(n):
                page.evaluate("([m, i]) => document.querySelectorAll('#' + m + 'List button:not(.hla-t)')[i].click()", [m, i]); page.wait_for_timeout(900)
                page.evaluate("() => dispatchEvent(new Event('resize'))"); page.wait_for_timeout(1300)
                out[k].append(page.evaluate(READ, m)); print(k, i, btn.nth(i).inner_text().replace('\n', ' '), out[k][-1])
        b.close()
    (HERE / 'frplace.json').write_text('{\n' + ',\n'.join(f'  "{k}": [\n    ' + ',\n    '.join(json.dumps(v) for v in rows) + '\n  ]' for k, rows in out.items()) + '\n}\n')


if __name__ == '__main__':
    main()
