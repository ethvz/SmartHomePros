"""Test browsers without sound (Ethan 2026-12-29: videos played in the background while he worked). With this folder first in PYTHONPATH every Playwright
page is silent: media plays at volume 0 and Web Audio goes through a closed gain. `muted` is left alone, so checks of the sound buttons see what they always saw."""
JS = r"""(() => { try {
  const M = HTMLMediaElement.prototype, V = Object.getOwnPropertyDescriptor(M, 'volume'), said = new WeakMap(), hush = e => { try { V.set.call(e, 0); } catch (x) {} };
  Object.defineProperty(M, 'volume', { configurable: true, enumerable: true, get() { return said.has(this) ? said.get(this) : 1; }, set(v) { said.set(this, +v); hush(this); } });
  const play = M.play; M.play = function () { hush(this); return play.apply(this, arguments); };
  ['loadstart', 'play', 'playing'].forEach(t => addEventListener(t, e => { if (e.target instanceof HTMLMediaElement) hush(e.target); }, true));
  if (window.AudioNode) { const con = AudioNode.prototype.connect, gate = new WeakMap(); AudioNode.prototype.connect = function (d, ...a) {
    if (!(d instanceof AudioDestinationNode) || d.context instanceof OfflineAudioContext) return con.call(this, d, ...a);
    let g = gate.get(d); if (!g) { g = d.context.createGain(); g.gain.value = 0; con.call(g, d); gate.set(d, g); } con.call(this, g); return d; }; }
} catch (x) {} })()"""
try:
    from playwright.sync_api import Browser, BrowserType

    def quiet(cls, name, page=False):
        f = getattr(cls, name)
        def g(self, *a, **k):
            r = f(self, *a, **k); r.add_init_script(JS); return r
        g.__name__ = name; setattr(cls, name, g)
    quiet(Browser, 'new_context'); quiet(Browser, 'new_page'); quiet(BrowserType, 'launch_persistent_context')
except Exception: pass
