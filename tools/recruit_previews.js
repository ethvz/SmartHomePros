// Makes Fast Recruit's preview strips recruit/pv_<page>.webp: one small picture (560x315) of every section of a page, top to bottom,
// in the page's section order (proto.json). The menus' screen previews and the side menu's hover peek show one frame of a strip.
// Run after adding, removing or redesigning a Fast Recruit section:   node tools/recruit_previews.js   (from the repo root; needs
// python3 -m http.server running here on port 8766 or PORT=..., Playwright's Chromium, and Pillow for the webp).
// A strip must have exactly one frame per section, or every preview after the gap shows the wrong section (Dec 16 2026: Opportunity
// had 15 frames for 16 sections).
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.resolve(__dirname, '..'), PORT = process.env.PORT || 8766, PAGES = ['Why-Vivint', 'Experience', 'Opportunity'];
const P = JSON.parse(fs.readFileSync(path.join(ROOT, 'recruit/proto.json'), 'utf8'));
(async () => {
  const tmp = fs.mkdtempSync('/tmp/frpv-');
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 1440, height: 810 } });
  await pg.addInitScript(() => { try { localStorage.setItem('shp_gate', JSON.stringify({ u: 'preview', role: 'admin' })); localStorage.setItem('shpc_rail', 'off'); localStorage.setItem('fr_a2hs', 'never'); } catch (e) {} });
  await pg.route(/\.mp4(\?|$)/, r => r.abort());   // (stills only: the page's videos show their posters)
  for (const name of PAGES) {
    const fn = name + '.dc.html', secs = P.boards[fn].sections, files = [];
    await pg.goto(`http://localhost:${PORT}/recruit/index.html#${name.toLowerCase()}`); await pg.waitForTimeout(5000);
    await pg.addStyleTag({ content: '.shpn-rail,.shpn-rmn,.shpn-rsw,.shpe,[class^="shpe-"],#shpePill,.spk,.ly-dock,#dock{display:none!important}' });
    for (let i = 0; i < secs.length; i++) {
      if (i === 0) await pg.evaluate(() => { const L = [...document.querySelectorAll('.layer')].pop(), sc = L && L._inst && L._inst.scroller; if (sc) sc.scrollTo({ top: 0 }); });
      else await pg.evaluate(sid => { const L = [...document.querySelectorAll('.layer')].pop(), a = L && L.querySelector('.board nav a[href="#sec-' + sid + '"]'); if (a) a.click(); }, secs[i].sid);
      await pg.waitForTimeout(2600);
      await pg.mouse.move(1439, 809);
      const f = path.join(tmp, `${name}_${String(i).padStart(2, '0')}.png`); await pg.screenshot({ path: f }); files.push(f);
      console.log(name, i, secs[i].sid);
    }
    execFileSync('python3', ['-c', `
import sys
from PIL import Image
fs = sys.argv[2:]; W, H = 560, 315
out = Image.new('RGB', (W, H * len(fs)))
for i, f in enumerate(fs): out.paste(Image.open(f).convert('RGB').resize((W, H), Image.LANCZOS), (0, i * H))
out.save(sys.argv[1], 'WEBP', quality=72, method=6)
`, path.join(ROOT, 'recruit', `pv_${name}.webp`), ...files]);
  }
  await b.close();
})();
