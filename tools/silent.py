"""Test browsers make no sound (Ethan 2026-12-30: videos from the checks played in the background while he worked on the same Mac).

`import silent` in any tool that opens a browser with Playwright: every page it opens from then on plays its media at volume 0 and sends Web Audio through a
closed gain. Only the sound changes: pages still read the volume they set, `muted` is left alone, and nothing is added to the page that a check could see.
It never touches the Mac's own volume. sweep.py imports it, so every tool that imports sweep has it. Not covered: page.set_content() (it clears a page's listeners).

    python3 tools/silent.py     proves it: every tool that opens a browser has it, and the real volume is 0 in WebKit and Chromium (plays digital silence)
"""
import functools

JS = r"""(() => { try {
  const M = HTMLMediaElement.prototype, V = Object.getOwnPropertyDescriptor(M, 'volume'), said = new WeakMap();
  const hush = m => { try { if (V.get.call(m) !== 0) V.set.call(m, 0); } catch (e) {} };
  Object.defineProperty(M, 'volume', { configurable: true, enumerable: true, get() { return said.has(this) ? said.get(this) : 1; }, set(v) { said.set(this, +v); hush(this); } });
  const play = M.play; M.play = function () { hush(this); return play.apply(this, arguments); };
  for (const t of ['loadstart', 'play', 'playing']) addEventListener(t, e => { if (e.target instanceof HTMLMediaElement) hush(e.target); }, true);
  if (window.AudioNode) { const con = AudioNode.prototype.connect, gate = new WeakMap(); AudioNode.prototype.connect = function (d, ...a) {
    if (!(d instanceof AudioDestinationNode) || d.context instanceof OfflineAudioContext) return con.call(this, d, ...a);
    let g = gate.get(d); if (!g) { g = d.context.createGain(); g.gain.value = 0; con.call(g, d); gate.set(d, g); } con.call(this, g, a[0] || 0); return d; }; }
} catch (e) {} })()"""


def _sync(f):
    @functools.wraps(f)
    def g(*a, **k): r = f(*a, **k); r.add_init_script(JS); return r
    return g


def _async(f):
    @functools.wraps(f)
    async def g(*a, **k): r = await f(*a, **k); await r.add_init_script(JS); return r
    return g


def _install():
    from playwright import async_api, sync_api
    for api, wrap in ((sync_api, _sync), (async_api, _async)):
        for cls, name in ((api.Browser, 'new_context'), (api.Browser, 'new_page'), (api.BrowserType, 'launch_persistent_context')):
            setattr(cls, name, wrap(getattr(cls, name)))


try: _install()
except ImportError: pass   # (no Playwright here: the tool says so itself)


def _check():
    import base64, io, re, wave
    from pathlib import Path
    from playwright.sync_api import Browser, sync_playwright
    here = Path(__file__).resolve().parent; bad = []
    for f in sorted(here.rglob('*.py')):
        s = f.read_text(encoding='utf-8')
        if f.name != 'silent.py' and re.search(r'^\s*from playwright', s, re.M) and not re.search(r'^\s*(import (silent|sweep)\b|.*; import (silent|sweep)\b)', s, re.M): bad.append(f'{f.relative_to(here)} opens a browser without `import silent`')
    b = io.BytesIO(); w = wave.open(b, 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(8000); w.writeframes(b'\0\0' * 16000); w.close()
    src = 'data:audio/wav;base64,' + base64.b64encode(b.getvalue()).decode(); tag = f'<audio id=a autoplay loop src="{src}"></audio>'
    body = tag + "<iframe srcdoc='" + tag + "'></iframe>"
    # the real volume, read by a getter saved before silent's script runs
    real = "(() => { const g = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume').get; window.__real = m => g.call(m); })()"
    ask = """async () => { const a = document.getElementById('a'), d = document.createElement('audio'); d.src = a.src; d.volume = .8; await d.play().catch(() => {});
      const w = document.querySelector('iframe').contentWindow, x = new AudioContext(), o = x.createOscillator(), n = x.createAnalyser();
      const f = w.document.getElementById('a'); o.connect(n); const back = n.connect(x.destination) === x.destination; x.close();
      return { real: [__real(a), __real(d), w.__real(f)], reads: [a.volume, d.volume, f.volume], muted: a.muted, back }; }"""
    raw = Browser.new_context.__wrapped__
    with sync_playwright() as pw:
        for eng in ('webkit', 'chromium'):
            br = getattr(pw, eng).launch()
            for quiet in (False, True):
                c = raw(br); c.add_init_script(real)
                if quiet: c.add_init_script(JS)
                c.route('http://silent.test/**', lambda r: r.fulfill(body=body, content_type='text/html')); p = c.new_page(); p.goto('http://silent.test/'); p.wait_for_timeout(1200)
                got = p.evaluate(ask); want = {'real': [0, 0, 0] if quiet else [1, 0.8, 1], 'reads': [1, 0.8, 1], 'muted': False, 'back': True}
                near = lambda x: [round(v, 3) for v in x]
                got['real'] = near(got['real']); got['reads'] = near(got['reads'])
                if got != want: bad.append(f'{eng} {"silent" if quiet else "plain"}: {got}, should be {want}')
            br.close()
    print('\n'.join(bad) if bad else 'silent: every tool that opens a browser has it; real volume 0 in WebKit and Chromium'); return 1 if bad else 0


if __name__ == '__main__': raise SystemExit(_check())
