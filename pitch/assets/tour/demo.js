/* 3D Home live demo: the house behaves like one integrated Vivint system.
   - Smart Hub: the real Smart Hub Pro 2 emulator (../emu, flat mode) sits on the 3D panel's glass; anything done on it
     flies the camera to that device and plays it (lock, garage, thermostat, arm/disarm automations).
   - Smart Lock keypad (4-digit code 1234: keys light green), Keypad (code / Away / Stay), garage door (sectional panels
     on the track), thermostat (set point, blue/orange downcast LED), automations from the Scenes button.
   Loaded by index.html after window.__tour exists. Idle cost: nothing runs per frame unless something is moving. */
const T = window.__tour;
const { THREE, camera, controls, scene, state, renderer, byKey, flyTo, PRODUCTS } = T;
const HOUSE = T.house || {};
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const CODE = '1234';
const GREEN = 0x05e5af, LIME = 0xdfff1a, RED = 0xff3b30, AMBER = 0xff8a1f, BAD = 0xff2020;
const $ = s => document.querySelector(s);
const easeIO = t => t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3)/2;
const easeOut = t => 1 - Math.pow(1 - t, 3);
const easeSine = t => -(Math.cos(Math.PI*t) - 1)/2;

/* ------------------------------------------------------------------ tiny animation engine (rAF only while busy) */
const anims = new Set(), perFrame = new Set(), waits = new Set(); let raf = 0;
const SKIP = { on:false };
/* the demo's own clock: runs at CLK.s times real time (held 2x button during an automation); tweens, waits and flights all read it */
const CLK = { v:0, r:performance.now(), s:1 };
const clk = () => CLK.v + (performance.now() - CLK.r)*CLK.s;
function setSpeed(sp){ if(sp === CLK.s) return; const n = clk(); CLK.v = n; CLK.r = performance.now(); CLK.s = sp;
  for(const w of waits){ clearTimeout(w.t); w.t = setTimeout(w.fire, Math.max(0, (w.end - n)/sp)); } }
function kick(){ if(!raf) raf = requestAnimationFrame(tick); }
function tick(now){ raf = 0; const c = clk();
  for(const a of [...anims]){ let k = Math.min(1, (c - a.t0)/a.d); try { a.fn(a.ease(k), k); } catch(e){ k = 1; console.warn('demo anim', e); } if(k >= 1){ anims.delete(a); a.res(); } }   // a tween that throws ends: its sequence carries on
  for(const f of [...perFrame]){ try { f(now); } catch(e){ perFrame.delete(f); console.warn('demo frame', e); } }
  if(anims.size || perFrame.size) kick(); }
function tween(sec, fn, ease = easeIO){ return new Promise(res => {
  if(SKIP.on || sec <= 0){ fn(1, 1); res(); return; }
  anims.add({ t0:clk(), d:sec*1000*(reduce ? .5 : 1), fn, ease, res }); kick(); }); }
function wait(sec){ return new Promise(res => { if(SKIP.on){ res(); return; } const w = { res, end:clk() + sec*1000 }; w.fire = () => { waits.delete(w); res(); }; w.t = setTimeout(w.fire, sec*1000/CLK.s); waits.add(w); }); }
function flushAll(){ for(const a of [...anims]){ anims.delete(a); try { a.fn(1, 1); } catch(e){} a.res(); } for(const w of [...waits]){ clearTimeout(w.t); waits.delete(w); w.res(); }
  if(state.fly) state.fly.start = -1e9; }
/* cinematic camera move. Outside the house: a cubic Bezier that arcs over the yard. When either end is inside, the
   camera walks the plan's walk graph at eye height (room centres and doorways, so it never cuts through a wall),
   looking where it goes and turning to the shot near the end. It drives the tour's own fly state (index.html stepFly),
   which keeps OrbitControls out of the way while the camera is ours. It always settles: true when it landed, false when
   something else (the tour, another flight) took the camera on the way, so nothing awaiting it can hang. */
const inside = p => HOUSE.inHouse ? HOUSE.inHouse(p.x, p.z, .02) && p.y < (HOUSE.RJ ? HOUSE.RJ.EAVE : 3) : false;
function navNear(p){ const N = HOUSE.NAV, room = HOUSE.roomAt ? HOUSE.roomAt(p.x, p.z) : null, ins = inside(p); let best = null, bd = 1e9;
  for(const [k, n] of Object.entries(N.n)){ const r = HOUSE.roomAt ? HOUSE.roomAt(n.x, n.z) : null;
    if(ins ? r !== room : inside(n)) continue; const d = Math.hypot(n.x - p.x, n.z - p.z); if(d < bd){ bd = d; best = k; } }
  if(best) return best; for(const [k, n] of Object.entries(N.n)){ const d = Math.hypot(n.x - p.x, n.z - p.z); if(d < bd){ bd = d; best = k; } } return best; }
function navPath(p0, p1){ const a = navNear(p0), b = navNear(p1); if(!a || !b) return null;
  let pts = [p0.clone()]; for(const k of HOUSE.route(a, b)){ const n = HOUSE.NAV.n[k]; if(pts[pts.length - 1].distanceTo(n) > .35) pts.push(n.clone()); }
  if(pts[pts.length - 1].distanceTo(p1) > .05) pts.push(p1.clone());
  if(HOUSE.pull) pts = HOUSE.pull(pts);
  const L = pts.reduce((s, q, i) => i ? s + q.distanceTo(pts[i - 1]) : 0, 0);
  if(L > 9 || L > p0.distanceTo(p1)*1.7 + 1.5) return null;                       // too far round: go up and over instead
  if(pts.length === 2) pts.splice(1, 0, pts[0].clone().lerp(pts[1], .5));
  return new THREE.CatmullRomCurve3(pts, false, 'centripetal', .5); }
const sph = new THREE.Spherical();
function setFly(f, pos, tg){ f.t0.copy(tg); f.t1.copy(tg); sph.setFromVector3(tmpF.copy(pos).sub(tg)); f.s0.copy(sph); f.s1.copy(sph); f.r0 = f.r1 = Math.log(sph.radius); f.bump = 0; f.dTheta = 0; }
const tmpF = new THREE.Vector3(), tmpA = new THREE.Vector3(), tmpL = new THREE.Vector3();
/* a straight move that would pass through a visible wall cuts instead (a quick dip to black), never flies through it */
let SHELL = null; const cutRC = new THREE.Raycaster();
const shown = o => { for(; o; o = o.parent) if(!o.visible) return false; return true; };
function blocked(a, b){ if(!SHELL){ SHELL = []; scene.traverse(o => { if(o.isMesh && o.userData.shell) SHELL.push(o); }); }
  const d = b.clone().sub(a), L = d.length(); if(L < .05) return false; cutRC.set(a, d.divideScalar(L)); cutRC.far = L;
  return cutRC.intersectObjects(SHELL, false).some(h => shown(h.object)); }
function fly(pose, dur, opt = {}){ return new Promise(res => {
  if(SKIP.on){ pipLand(); res(true); return; }
  const p0 = camera.position.clone(), t0 = controls.target.clone(), p1 = pose.pos.clone(), t1 = pose.target.clone(), dist = p0.distanceTo(p1);
  const i0 = inside(p0), i1 = inside(p1), orb = opt.orbit || null, walkC = !orb && i0 && i1 && dist > 1.2 && HOUSE.route ? navPath(p0, p1) : null;
  const over = !orb && !walkC && (i0 || i1) && dist > 1.2;   // into, out of, or across the house: up over the roof (it lifts off as we look down)
  if(dur == null) dur = walkC ? THREE.MathUtils.clamp(walkC.getLength()/2.6, 1.2, 3.8) : THREE.MathUtils.clamp(1.15 + dist*.075, 1.3, over ? 2.8 : 2.5);
  let W = null;
  const s0 = orb && new THREE.Spherical().setFromVector3(p0.clone().sub(orb)), s1 = orb && new THREE.Spherical().setFromVector3(p1.clone().sub(orb));
  if(orb){ let d = s1.theta - s0.theta; if(opt.via != null && Math.sign(d) !== Math.sign(opt.via)) d -= Math.sign(d)*Math.PI*2; s1.theta = s0.theta + d; }
  if(!walkC && !orb){ W = p0.clone().lerp(p1, .5); if(over){ W.y = Math.max(W.y, (HOUSE.RJ ? HOUSE.RJ.EAVE : 3) + 4 + dist*.25); } else if(dist >= 1.2){ W.y += dist*.12; W.z = Math.max(W.z, Math.max(p0.z, p1.z) + dist*.08); } }
  const bz = e => { const u = 1 - e; return V(0,0,0).addScaledVector(p0, u*u*u).addScaledVector(W, 3*u*e).addScaledVector(p1, e*e*e); };   // C1 = C2 = W
  state.walk = null; state.hop = false;   // a tour walk or hop still playing would fight this flight
  flyTo(pose, { dur:1e6, done:() => { controls.enabled = !MODE.lockCam; pipLand(); res(true); } });
  const f = state.fly, start = clk(), D = dur*1000*(reduce ? .5 : 1), tg = V(0,0,0), L = walkC ? walkC.getLength() : 0;
  if(!f){ res(false); return; }
  setFly(f, p0, t0);
  if(!orb && !walkC && !SKIP.on && dist > .8 && (over ? !!MODE.run : (blocked(p0, W) || blocked(W, p1)))){   // during a live demo, in/out of the house cuts too (no swoop over the roof)
      // through a wall: dip to black and cut
    cutEl.classList.add('on'); setTimeout(() => { if(state.fly !== f){ cutEl.classList.remove('on'); res(false); return; } setFly(f, p1, t1); f.dur = 1; f.start = -1e9; kick();
      setTimeout(() => cutEl.classList.remove('on'), 60); }, 240); kick(); return; }
  const step = now => { try { move(now); } catch(e){ console.warn('demo fly', e); perFrame.delete(step); if(state.fly === f){ f.dur = 1; f.start = -1e9; } else res(false); } };
  const move = now => { if(state.fly !== f){ perFrame.delete(step); res(false); return; }
    const k = SKIP.on ? 1 : Math.min(1, (clk() - start)/D), e = easeIO(k);
    if(walkC){ const pos = walkC.getPointAt(e); walkC.getPointAt(Math.min(1, e + 1.2/L), tmpA); tmpL.subVectors(tmpA, pos); tmpL.y = 0;
      if(tmpL.lengthSq() < 1e-5) tmpL.subVectors(t1, pos).setY(0); tmpL.normalize();
      tg.copy(pos).addScaledVector(tmpL, 2.2); tg.y = pos.y - .18;
      tg.lerp(t1, THREE.MathUtils.smoothstep(e, .6, 1)); tg.lerp(t0, 1 - THREE.MathUtils.smoothstep(e, 0, .15)); setFly(f, pos, tg);
    }
    else if(orb){ const r = THREE.MathUtils.lerp(s0.radius, s1.radius, e)*(1 - .45*Math.sin(Math.PI*e)), sp = new THREE.Spherical(r, THREE.MathUtils.lerp(s0.phi, s1.phi, e), THREE.MathUtils.lerp(s0.theta, s1.theta, e));
      tg.copy(t0).lerp(t1, e); setFly(f, V(0,0,0).setFromSpherical(sp).add(orb), tg); }
    else { tg.copy(t0).lerp(t1, easeIO(Math.min(1, k*1.06))); setFly(f, bz(e), tg); }
    if(over) state.hop = k < .8;
    if(k >= 1){ setFly(f, p1, t1); f.dur = 1; f.start = -1e9; perFrame.delete(step); } };
  perFrame.add(step); kick(); }); }

/* ------------------------------------------------------------------ styles + HUD */
const css = document.createElement('style'); css.id = 'demoCss'; css.textContent = `
#dmHud{position:fixed;top:calc(env(safe-area-inset-top,0px) + 18px);right:max(18px,env(safe-area-inset-right,0px));z-index:8;display:flex;gap:8px;transition:opacity .4s,transform .4s var(--ease)}
.emb #dmHud{top:max(22px,var(--ft,0px))}   /* (below the host's top corner + Tiles | 3D Home menu on an upright iPhone) */
.dmPill{display:flex;align-items:center;gap:8px;height:48px;padding:0 18px 0 14px;border-radius:24px;font-weight:600;font-size:15px;color:#fff;transition:transform .2s var(--ease),background .25s}
.dmPill:active{transform:scale(.95)}
.dmPill svg{width:22px;height:22px;flex:none}
.dmPill.on{background:rgba(5,229,175,.22);box-shadow:inset 0 0 0 1px rgba(5,229,175,.55)}
#dmArm{display:flex;align-items:center;gap:7px;height:48px;padding:0 14px;border-radius:24px;font-size:13px;font-weight:600;letter-spacing:.04em;color:#cfe;pointer-events:none}
#dmArm i{width:9px;height:9px;border-radius:50%;background:var(--vg);box-shadow:0 0 10px var(--vg);transition:background .4s,box-shadow .4s}
#dmArm.armed i{background:#ff8a1f;box-shadow:0 0 10px #ff8a1f}
#dmArm.alarm i{background:#ff3b30;box-shadow:0 0 12px #ff3b30;animation:dmBlink .8s infinite}
@keyframes dmBlink{50%{opacity:.25}}
#dmScenes{position:fixed;z-index:9;top:calc(env(safe-area-inset-top,0px) + 76px);right:max(18px,env(safe-area-inset-right,0px));width:min(340px,calc(100vw - 32px));padding:14px;border-radius:24px;
  display:grid;grid-template-columns:1fr 1fr;gap:10px;transform-origin:top right;transition:opacity .3s,transform .4s var(--ease)}
.emb #dmScenes{top:calc(max(22px,var(--ft,0px)) + 58px)}
#dmScenes.off{opacity:0;transform:scale(.92) translateY(-8px);pointer-events:none}
#dmScenes h3{grid-column:1/-1;margin:2px 4px 2px;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--mint);font-weight:600}
.dmSc{display:flex;flex-direction:column;align-items:flex-start;gap:10px;padding:14px;border-radius:18px;background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 1px rgba(255,255,255,.1);text-align:left;font-weight:600;font-size:15px;transition:transform .2s var(--ease),background .25s}
.dmSc:active{transform:scale(.96);background:rgba(255,255,255,.14)}
.dmSc i{width:40px;height:40px;border-radius:50%;display:grid;place-items:center;background:var(--c,#05E5AF);color:#04110d}
.dmSc i svg{width:22px;height:22px}
.dmSc small{display:block;font-size:12px;font-weight:500;color:var(--muted);margin-top:2px}
.dmSc.wide{grid-column:1/-1;flex-direction:row;align-items:center;gap:12px}
.dmSc.wide i{color:#fff}
/* Smart Deter controls in the camera bars: the deter toggle glows red while on; the linger time cycles 2 / 5 / 10 / 15 s */
#card #dmAct button.dtr.on{background:rgba(255,59,48,.24);box-shadow:inset 0 0 0 1px rgba(255,92,80,.65)}
#card #dmAct button.dtr.on svg{color:#ff5a4f}
#card #dmAct button.tog.on{background:rgba(5,229,175,.2);box-shadow:inset 0 0 0 1px rgba(5,229,175,.6)}
#card #dmAct button.tog.on svg{color:#05e5af}
#card #dmAct button.lg{padding:0 13px;gap:6px;font-variant-numeric:tabular-nums}
/* hub emulator: one iframe, docked on the 3D glass (homography) or floating as a picture-in-picture card */
#dmHub{position:fixed;left:0;top:0;width:1280px;height:750px;transform-origin:0 0;z-index:4;pointer-events:none;opacity:0;transition:opacity .45s}
#dmHub.vis{opacity:1}
#dmHub.live{pointer-events:auto}
#dmHub iframe{position:absolute;inset:0;width:1280px;height:750px;border:0;background:#000;display:block}
#dmHub.pip{z-index:10}
#dmHub.pip iframe{border-radius:44px;box-shadow:0 0 0 10px #0c0d0d,0 0 0 13px #d9dbd8,0 40px 90px rgba(0,0,0,.6)}
/* Vivint App emulator: one iframe, docked on the 3D phone's glass on the island (homography) or floating as picture-in-picture */
#dmApp{position:fixed;left:0;top:0;width:440px;height:956px;transform-origin:0 0;z-index:4;pointer-events:none;opacity:0;transition:opacity .45s;border-radius:55px;overflow:hidden}
#dmApp.vis{opacity:1}
#dmApp.live{pointer-events:auto}
#dmApp iframe{position:absolute;inset:0;width:440px;height:956px;border:0;background:#f3f3f3;display:block}
#dmApp.pip{z-index:10;overflow:visible}
#dmApp.pip iframe{border-radius:55px;box-shadow:0 0 0 12px #0c0d0d,0 0 0 15px #5d5e60,0 40px 90px rgba(0,0,0,.6)}
#dmTryApp{position:fixed;z-index:5;left:0;top:0;padding:6px 11px 6px 9px;border-radius:16px;font-size:12px;font-weight:600;white-space:nowrap;display:flex;align-items:center;gap:8px;pointer-events:none;opacity:0;transition:opacity .35s}
#dmTryApp.vis{opacity:1}
#dmTryApp b{width:8px;height:8px;border-radius:50%;background:var(--vg);box-shadow:0 0 10px var(--vg);animation:dmBlink 1.6s infinite}
#dmTry{position:fixed;z-index:5;left:0;top:0;padding:6px 11px 6px 9px;border-radius:16px;font-size:12px;font-weight:600;white-space:nowrap;display:flex;align-items:center;gap:8px;pointer-events:none;opacity:0;transition:opacity .35s}
#dmTry.vis{opacity:1}
#dmTry b{width:8px;height:8px;border-radius:50%;background:var(--vg);box-shadow:0 0 10px var(--vg);animation:dmBlink 1.6s infinite}
#dmDone{position:fixed;z-index:11;top:calc(env(safe-area-inset-top,0px) + 18px);left:max(18px,env(safe-area-inset-left,0px));display:flex;align-items:center;gap:8px;height:48px;padding:0 18px 0 12px;border-radius:24px;font-weight:600;font-size:16px;transition:opacity .3s}
.emb #dmDone{top:max(22px,var(--ft,0px))}   /* --ft: set by the host when its nav corner sits at the top (upright iPhone) */
#dmDone svg{width:22px;height:22px}
#dmDone[hidden]{display:none}
/* code dots for the lock / keypad close-up */
#dmPad{position:fixed;z-index:8;left:50%;top:calc(env(safe-area-inset-top,0px) + 18px);transform:translateX(-50%);padding:14px 22px;border-radius:26px;display:flex;align-items:center;gap:18px;transition:opacity .3s,transform .4s var(--ease)}
#dmPad[hidden]{display:none}
#dmPad .dots{display:flex;gap:12px}
#dmPad .dots i{width:14px;height:14px;border-radius:50%;box-shadow:inset 0 0 0 2px rgba(255,255,255,.55);transition:background .15s,box-shadow .15s,transform .2s var(--ease)}
#dmPad .dots i.on{background:var(--vg);box-shadow:0 0 12px var(--vg);transform:scale(1.12)}
#dmPad.bad .dots i{background:#ff3b30;box-shadow:0 0 12px #ff3b30}
#dmPad.bad{animation:dmShake .45s}
#dmPad.ok .dots i{background:var(--vg)}
#dmPad .cd{font-size:13px;color:var(--muted);font-weight:500;line-height:1.3}
#dmPad .cd b{display:block;color:#fff;font-size:15px;letter-spacing:.3em;font-weight:700}
#dmPad .ks{display:flex;gap:8px}
#dmPad .ks button{height:44px;padding:0 16px;border-radius:22px;background:rgba(255,255,255,.1);font-weight:600;font-size:14px}
#dmPad .ks button:active{transform:scale(.95)}
@keyframes dmShake{0%,100%{translate:0}20%{translate:-10px}40%{translate:9px}60%{translate:-6px}80%{translate:4px}}
/* action bar under a focused smart device */
#dmAct{position:fixed;z-index:8;left:50%;bottom:236px;transform:translateX(-50%);display:flex;align-items:center;gap:8px;padding:6px;border-radius:30px;transition:opacity .3s,transform .45s var(--ease)}
#dmAct.off{opacity:0;transform:translateX(-50%) translateY(12px);pointer-events:none}
#dmAct button{display:flex;align-items:center;gap:8px;height:48px;padding:0 18px;border-radius:24px;font-weight:600;font-size:15px;background:rgba(255,255,255,.08);white-space:nowrap;transition:transform .18s var(--ease),background .25s}
#dmAct button:active{transform:scale(.95)}
#dmAct button.pri{background:var(--vg);color:#04110d}
#dmAct button.rnd{width:48px;padding:0;justify-content:center;font-size:26px;font-weight:400}
#dmAct svg{width:20px;height:20px}
#dmAct .tv{min-width:64px;text-align:center;font-size:24px;font-weight:600;font-variant-numeric:tabular-nums}
#dmAct .tv small{display:block;font-size:10px;letter-spacing:.14em;text-transform:uppercase;font-weight:600;color:var(--muted)}
#dmAct .tv small.cool{color:#7aa2ff}#dmAct .tv small.heat{color:#ffb060}
/* docked inside the tour's product bar */
#card #dmAct{position:static;transform:none;left:auto;bottom:auto;padding:0;margin:0 2px;gap:6px;background:none;border:0;box-shadow:none;-webkit-backdrop-filter:none;backdrop-filter:none;border-radius:0;flex:none}
#card #dmAct.off{display:none}
#dmAct .nm{display:none}
#card #dmAct button{height:44px;padding:0 15px;font-size:14px;gap:7px;background:rgba(255,255,255,.1)}
#card #dmAct button.pri{background:var(--vg);color:#04110d}
#card #dmAct button.rnd{width:44px;padding:0}
#card #dmAct .tv{min-width:58px;font-size:20px;line-height:1.05}
#card #dmAct svg{width:19px;height:19px}
@media (max-width:560px){
  #card.dmHas .c-name{display:none!important}
  #card #dmAct{gap:4px;margin:0}
  #card #dmAct .t{display:none}
  #card #dmAct .nm{display:block;font-size:11.5px;letter-spacing:-.01em;font-weight:700;color:#fff;margin:0 4px 0 2px;white-space:nowrap}
  #card #dmAct button{height:40px;padding:0 11px;font-size:13px}
  #card #dmAct button.pri:has(.t),#card #dmAct button[data-a=lock],#card #dmAct button.dtr,#card #dmAct button.tog{width:40px;padding:0;justify-content:center}
  #card #dmAct button.lg{padding:0 9px;gap:4px}
  #card #dmAct button.rnd{width:34px;height:34px}
  #card #dmAct .tv{min-width:40px;font-size:16px}
  #card #dmAct .tv small{font-size:8.5px;letter-spacing:.1em}
}
/* live caption while an automation plays */
#dmCap{position:fixed;z-index:12;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 28px + var(--fb,0px));transform:translateX(-50%);width:max-content;max-width:min(760px,calc(100vw - 24px));padding:12px 12px 12px 18px;border-radius:28px;display:flex;align-items:center;gap:14px;transition:opacity .4s,transform .5s var(--ease)}
#dmTag{position:fixed;z-index:8;transform:translate(-50%,calc(-100% - 70px));display:flex;flex-direction:column;align-items:center;gap:2px;padding:12px 16px;border-radius:16px;background:rgba(9,13,12,.86);color:#fff;font:600 14px/1.2 'Vivint Sans',system-ui,sans-serif;text-align:center;pointer-events:none;transition:opacity .3s ease;box-shadow:0 0 34px rgba(5,229,175,.25)}
#dmTag svg{width:34px;height:34px;color:#05e5af;margin-bottom:4px} #dmTag small{font-weight:400;font-size:12px;opacity:.75} #dmTag.off{opacity:0}
#dmCut{position:fixed;inset:0;z-index:9;background:#000;opacity:0;pointer-events:none;transition:opacity .22s ease}
#dmCut.on{opacity:1}
#dmCap.glass,#dmVoice.glass{background:rgba(9,13,12,.84)!important}   /* near-solid: captions stay readable over cream walls and the alarm tint */
#dmCap.off{opacity:0;transform:translateX(-50%) translateY(20px);pointer-events:none}
#dmCap .tt{display:flex;flex-direction:column;gap:2px;min-width:0}
#dmCap .tt small{font-size:10.5px;letter-spacing:.16em;text-transform:uppercase;color:var(--mint);font-weight:600}
#dmCap .tt b{font-size:19px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#dmCap .tt p{margin:3px 0 0;font-size:14px;line-height:1.38;font-weight:500;color:rgba(255,255,255,.8);max-width:540px;transition:opacity .3s}
#dmCap .tt p:empty{display:none}
#dmCap .tt p.fresh{animation:dmFresh .45s var(--ease)}
@keyframes dmFresh{from{opacity:0;transform:translateY(4px)}}
#dmCap .st{display:flex;gap:6px}
#dmCap .st i{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:rgba(255,255,255,.08);color:rgba(255,255,255,.4);transition:background .35s,color .35s,transform .35s var(--ease)}
#dmCap .st i svg{width:16px;height:16px}
#dmCap .st i.cur{color:#fff;box-shadow:inset 0 0 0 2px var(--vg);transform:scale(1.08)}
#dmCap .st i.done{background:var(--vg);color:#04110d}
#dmCap button.nudge{animation:dmNudge .5s}
#dmCap #dmFast{display:flex;align-items:center;gap:6px;padding:0 14px 0 12px;font-variant-numeric:tabular-nums;touch-action:none;transition:background .2s,color .2s,transform .18s var(--ease)}
#dmCap #dmFast svg{width:16px;height:16px}
#dmCap #dmFast.on{background:var(--vg);color:#04110d;transform:scale(1.06)}
@keyframes dmNudge{30%{transform:scale(1.12);background:rgba(255,255,255,.28)}}
#dmCap button{height:40px;padding:0 16px;border-radius:20px;background:rgba(255,255,255,.1);font-weight:600;font-size:14px;flex:none}
#dmCap.alarm .st i.cur{box-shadow:inset 0 0 0 2px #ff3b30}
#dmShieldRun{position:fixed;inset:0;z-index:9}
/* the corner copy of the Smart Hub screen: the hub's own screen never leaves its glass; this duplicate shows what it shows */
#dmHubM{position:fixed;left:0;top:0;width:1280px;height:750px;transform-origin:0 0;z-index:10;pointer-events:none;opacity:0;transition:opacity .45s}
#dmHubM.vis{opacity:1}
/* the copy's page is laid out at the size it is shown (--ms, about a quarter: MIR.fit zooms the page inside) and the frame is scaled back up to fill
   this 1280 x 750 box: Safari draws every layer of a page at the page's own size, so a full-size page shown small cost full-size memory */
#dmHubM iframe{position:absolute;left:0;top:0;width:calc(1280px*var(--ms,1));height:calc(750px*var(--ms,1));transform:scale(calc(1/var(--ms,1)));transform-origin:0 0;border:0;background:#000;display:block;border-radius:calc(44px*var(--ms,1));
  box-shadow:0 0 0 calc(10px*var(--ms,1)) #0c0d0d,0 0 0 calc(13px*var(--ms,1)) #d9dbd8,0 calc(40px*var(--ms,1)) calc(90px*var(--ms,1)) rgba(0,0,0,.6)}
#dmHubM i{position:absolute;left:50%;top:100%;transform:translate(-50%,46px);font:600 44px/1 "Vivint Sans",-apple-system,sans-serif;font-style:normal;color:rgba(255,255,255,.75);letter-spacing:.06em;white-space:nowrap}
/* Vivint monitoring speaking through the hub (two-way voice) */
#dmVoice{position:fixed;z-index:11;left:50%;top:calc(env(safe-area-inset-top,0px) + 22px);transform:translateX(-50%);display:flex;align-items:center;gap:14px;padding:14px 22px 14px 14px;border-radius:30px;max-width:min(620px,calc(100vw - 24px));transition:opacity .4s,transform .5s var(--ease)}
.emb #dmVoice{top:max(26px,var(--ft,0px))}
#dmVoice.off{opacity:0;transform:translateX(-50%) translateY(-14px);pointer-events:none}
#dmVoice .av{width:52px;height:52px;border-radius:50%;flex:none;display:grid;place-items:center;background:var(--vg);color:#04110d}
#dmVoice .av svg{width:28px;height:28px}
#dmVoice small{display:block;font-size:10.5px;letter-spacing:.16em;text-transform:uppercase;color:var(--mint);font-weight:600}
#dmVoice b{display:block;font-size:17px;font-weight:600;line-height:1.35;margin-top:3px}
#dmVoice .vb{display:flex;align-items:center;gap:3px;height:26px;flex:none}
#dmVoice .vb i{width:4px;border-radius:2px;background:var(--vg);height:6px;animation:dmVb .9s ease-in-out infinite}
#dmVoice .vb i:nth-child(2){animation-delay:-.2s}#dmVoice .vb i:nth-child(3){animation-delay:-.5s}#dmVoice .vb i:nth-child(4){animation-delay:-.7s}#dmVoice .vb i:nth-child(5){animation-delay:-.35s}
@keyframes dmVb{50%{height:24px}}
/* the call to your cell phone (the phone's own incoming-call screen, drawn) */
#dmCall{position:fixed;z-index:11;right:max(28px,env(safe-area-inset-right,0px));top:50%;width:236px;height:486px;border-radius:44px;background:linear-gradient(170deg,#1b2a26,#0b0f0e 55%,#050606);box-shadow:0 0 0 9px #0c0d0d,0 0 0 11px #5d5e60,0 40px 90px rgba(0,0,0,.6);
  transform:translateY(-50%);transition:opacity .45s,transform .6s var(--ease);overflow:hidden;color:#fff;text-align:center}
#dmCall.off{opacity:0;transform:translate(40px,-50%);pointer-events:none}
#dmCall .ph{padding-top:86px}
#dmCall .ph small{display:block;font-size:13px;color:rgba(255,255,255,.65);font-weight:500}
#dmCall .ph b{display:block;font-size:25px;font-weight:600;margin:8px 0 4px;letter-spacing:-.01em}
#dmCall .ph em{font-style:normal;font-size:13px;color:rgba(255,255,255,.65)}
#dmCall .lg{width:74px;height:74px;border-radius:50%;margin:0 auto 16px;display:grid;place-items:center;background:var(--vg);color:#04110d;font:800 30px/1 "Vivint Sans",sans-serif}
#dmCall .bt{position:absolute;left:0;right:0;bottom:54px;display:flex;justify-content:space-around;padding:0 26px}
#dmCall .bt span{width:56px;height:56px;border-radius:50%;display:grid;place-items:center}
#dmCall .bt svg{width:26px;height:26px}
#dmCall .bt .no{background:#ff3b30}#dmCall .bt .ok{background:#30d158;animation:dmRing 1s ease-in-out infinite}
#dmCall.live .bt .ok{animation:none}
#dmCall.live .ph em::after{content:''}
@keyframes dmRing{0%,100%{transform:rotate(0)}20%{transform:rotate(-14deg) scale(1.06)}40%{transform:rotate(12deg) scale(1.06)}60%{transform:rotate(-8deg)}}
@media (max-width:760px), (max-aspect-ratio:1/1){ #dmCall{width:176px;height:362px;border-radius:34px;right:18px} #dmCall .ph{padding-top:58px} #dmCall .lg{width:56px;height:56px;font-size:23px} #dmCall .ph b{font-size:19px} #dmCall .bt{bottom:34px} #dmCall .bt span{width:44px;height:44px}
  #dmVoice b{font-size:14px} #dmVoice .av{width:40px;height:40px} }
@media (max-width:600px){ #dmVoice{width:calc(100vw - 24px);box-sizing:border-box} #dmCall{top:calc(env(safe-area-inset-top,0px) + 16px);transform:none;width:150px;height:300px;right:14px} #dmCall.off{transform:translate(40px,0)} #dmCall .ph{padding-top:44px} #dmCall .bt{bottom:26px} }
#dmAlarmB{position:fixed;z-index:11;top:calc(env(safe-area-inset-top,0px) + 18px);left:calc(max(18px,env(safe-area-inset-left,0px)) + 124px);display:flex;align-items:center;gap:8px;height:48px;padding:0 18px 0 13px;border-radius:24px;font-weight:600;font-size:15px;color:#fff;transition:opacity .3s}
.emb #dmAlarmB{top:max(22px,var(--ft,0px))}
#dmAlarmB svg{width:21px;height:21px;color:#ff5a4f}
#dmAlarmB[hidden]{display:none}
#dmRed{position:fixed;inset:0;z-index:3;pointer-events:none;opacity:0;transition:opacity .6s;box-shadow:inset 0 0 min(160px,18vmin) min(30px,3vmin) rgba(255,36,24,.75)}
#dmRed.on{opacity:1;animation:dmRedP 1.1s ease-in-out infinite}
@keyframes dmRedP{50%{opacity:.35}}
#dmShieldRun[hidden]{display:none}
/* while a close-up or automation plays, the tour's own chrome steps aside */
body.dmMode #rail,body.dmMode #spots,body.dmMode #card,body.dmMode #cFeats,body.dmMode #back,body.dmMode #brand,body.dmMode #hint,body.dmMode #dmAct,body.dmMode #dmTry,body.dmMode #dmTryApp{opacity:0!important;pointer-events:none!important}
body.dmMode #dmHud{opacity:0;pointer-events:none;transform:translateY(-10px)}
#rail,#spots,#brand{transition:opacity .4s}
@media (max-width:760px), (max-aspect-ratio:1/1){
  .dmPill{height:42px;padding:0 13px 0 11px;font-size:14px}
  .dmPill span{display:none} .dmPill{padding:0 10px} .dmPill.lbl span{display:inline} .dmPill.lbl{padding:0 14px 0 11px}
  #dmArm{height:42px;padding:0 10px}
  #dmArm span{display:none}
  #dmScenes{top:calc(env(safe-area-inset-top,0px) + 68px)}
  #dmCap{padding:10px 10px 10px 14px;gap:10px}
  #dmCap .tt b{font-size:16px}
  #dmCap .st i{width:24px;height:24px} #dmCap .st i svg{width:13px;height:13px}
  #dmCap button{height:36px;padding:0 12px}
  #dmPad{gap:12px;padding:12px 16px}
  #dmPad{top:calc(env(safe-area-inset-top,0px) + 76px)}
  .emb #dmPad{top:78px}
}
@media (max-width:560px){ body:not(.focus) #dmHud{top:calc(env(safe-area-inset-top,0px) + 64px)} .emb body:not(.focus) #dmHud{top:max(66px,var(--ft,0px))} body:not(.focus) #dmScenes{top:calc(env(safe-area-inset-top,0px) + 116px)} .emb body:not(.focus) #dmScenes{top:calc(max(66px,var(--ft,0px)) + 52px)} }
@media (max-width:430px){ #dmCap .st{display:none} #dmPad .cd{display:none} #dmCap .tt p{font-size:12.5px} }
`; document.head.appendChild(css);

const IC = {
  ff:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3.5 6.2v11.6c0 .8.9 1.3 1.6.8L13 13a1.1 1.1 0 0 0 0-1.9L5.1 5.4c-.7-.5-1.6 0-1.6.8zM12.5 6.2v11.6c0 .8.9 1.3 1.6.8L22 13a1.1 1.1 0 0 0 0-1.9l-7.9-5.7c-.7-.5-1.6 0-1.6.8z"/></svg>',
  fan:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1.6"/><path d="M12 10.4c-.4-3.2.6-6 3-6.4 2.6-.4 3.2 3.4-1.4 6.6M13.6 12.4c2.6 2 3.6 4.8 2 6.6-1.8 2-4.6-.8-3.2-6M10.5 12.8c-3 1.2-5.9.7-6.5-1.6-.6-2.5 3.2-3.3 6.2.8"/><path d="M3.5 3.5l17 17"/></svg>',
  hub:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="12" rx="2.2"/><path d="M3 13.2h18M8.5 19.5h7"/></svg>',
  phone:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><rect x="6.5" y="2.8" width="11" height="18.4" rx="2.6"/><path d="M10.5 5.6h3" stroke-linecap="round"/></svg>',
  spark:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M18 6l-2.5 2.5M8.5 15.5L6 18"/></svg>',
  shield:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6z"/></svg>',
  home:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3.5 11L12 4l8.5 7"/><path d="M6 9.5V20h12V9.5"/></svg>',
  moon:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/></svg>',
  fire:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 21a6 6 0 0 0 6-6c0-4-3-6-4-10-2 2-3 4-3 6-1-1-1.5-2-1.5-3C7 10 6 12.5 6 15a6 6 0 0 0 6 6z"/></svg>',
  lock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>',
  unlock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 7.7-1.5"/></svg>',
  garage:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 20V9l9-5 9 5v11"/><path d="M6.5 20v-8h11v8M6.5 15h11"/></svg>',
  temp:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z"/></svg>',
  bulb:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/></svg>',
  bell:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg>',
  door:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M5 21V4h10v17M15 6l4 1.5V21M3 21h18"/><circle cx="12" cy="13" r=".9" fill="currentColor"/></svg>',
  keys:'<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="6" cy="7" r="1.8"/><circle cx="12" cy="7" r="1.8"/><circle cx="18" cy="7" r="1.8"/><circle cx="6" cy="13" r="1.8"/><circle cx="12" cy="13" r="1.8"/><circle cx="18" cy="13" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>',
  check:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  back:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  up:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>',
  down:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
  deter:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><path d="M12 12L6.2 17.6M12 12l5.8 5.6" opacity=".55"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/></svg>',
  person:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="6" r="2.6"/><path d="M8.5 21l1.2-6.5L8 11.5c1-1.6 2.4-2.3 4-2.3s3 .7 4 2.3l-1.7 3L15.5 21"/></svg>',
  eye:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  clock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  head:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 14v-2a7.5 7.5 0 0 1 15 0v2"/><rect x="3.5" y="13" width="4" height="6" rx="1.6"/><rect x="16.5" y="13" width="4" height="6" rx="1.6"/><path d="M18.5 19c0 1.5-2 2.5-5 2.5"/></svg>',
  call:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.6 10.8a15.5 15.5 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z"/></svg>',
  wifi:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8.5 15.5a5 5 0 0 1 7 0M5.5 12.5a9.5 9.5 0 0 1 13 0M2.5 9.5a14 14 0 0 1 19 0"/><circle cx="12" cy="18.6" r="1.1" fill="currentColor"/></svg>',
  siren:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 18v-5a5 5 0 0 1 10 0v5"/><path d="M5 18h14v3H5zM12 3v2M4.2 6.2l1.4 1.4M19.8 6.2l-1.4 1.4"/></svg>',
  spk:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9.5a3.5 3.5 0 0 1 0 5M18 7a7 7 0 0 1 0 10"/></svg>',
};
const el = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); for(const k in attrs) e.setAttribute(k, attrs[k]); e.innerHTML = html; document.body.appendChild(e); return e; };
const hud = el('div', { id:'dmHud' }, `<div id="dmArm" class="glass"><i></i><span>Disarmed</span></div>
  <button class="dmPill glass" id="dmHubB" aria-label="Use the Smart Hub">${IC.hub}<span>Smart Hub</span></button>
  <button class="dmPill glass" id="dmAppB" aria-label="Use the Vivint App">${IC.phone}<span>App</span></button>
  <button class="dmPill glass lbl" id="dmScB" aria-label="Scenes">${IC.spark}<span>Scenes</span></button>`);
const SCN = [['stay','Arm Stay','Someone is home', IC.shield, '#ff9a3c'], ['away','Arm Away','Leaving home', IC.shield, '#ff9a3c'],
  ['welcome','Welcome Home','Code at the door', IC.home, '#05E5AF'], ['alarm','Trigger Alarm','Break-in response', IC.siren, '#ff3b30'],
  ['smoke','Smoke Alarm','A pan catches fire on the stove', IC.fire, '#ff5a4a'],
  ['deter','Smart Deter · Driveway','Outdoor Camera Pro + Spotlight Pro light up a prowler', IC.person, '#ff3b30'], ['deterBack','Smart Deter · Backyard','Outdoor Camera Pro warns off a trespasser', IC.person, '#ff3b30']];
const scenesEl = el('div', { id:'dmScenes', class:'glass off' }, '<h3>Automations</h3>' + SCN.map(([k, t, s, i, c]) =>
  `<button class="dmSc${/^deter|smoke/.test(k) ? ' wide' : ''}" data-sc="${k}" style="--c:${c}"><i>${i}</i><span>${t}<small>${s}</small></span></button>`).join(''));
const hubEl = el('div', { id:'dmHub' });
const mirEl = el('div', { id:'dmHubM', 'aria-hidden':'true' }, '<i>Smart Hub</i>');
const voiceEl = el('div', { id:'dmVoice', class:'glass off' }, `<div class="av">${IC.head}</div><div><small>Vivint monitoring · through the Smart Hub</small><b></b></div><div class="vb"><i></i><i></i><i></i><i></i><i></i></div>`);
const callEl = el('div', { id:'dmCall', class:'off', 'aria-hidden':'true' }, `<div class="ph"><div class="lg">V</div><small>Your phone</small><b>Vivint Monitoring</b><em>incoming call…</em></div><div class="bt"><span class="no">${IC.call}</span><span class="ok">${IC.call}</span></div>`);
const alarmB = el('button', { id:'dmAlarmB', class:'glass', hidden:'' }, IC.siren + '<span>Trigger alarm</span>');
const appEl = el('div', { id:'dmApp' });
const tryApp = el('div', { id:'dmTryApp', class:'glass' }, '<b></b>Tap the phone');
const tryEl = el('div', { id:'dmTry', class:'glass' }, '<b></b>Tap the screen');
const doneB = el('button', { id:'dmDone', class:'glass', hidden:'' }, IC.back + '<span>Done</span>');
const padEl = el('div', { id:'dmPad', class:'glass', hidden:'' }, '<div class="dots"><i></i><i></i><i></i><i></i></div><div class="cd">Code<b>1234</b></div><div class="ks"></div>');
const actEl = el('div', { id:'dmAct', class:'glass off' });
const cutEl = el('div', { id:'dmCut', 'aria-hidden':'true' });
const capEl = el('div', { id:'dmCap', class:'glass off' }, '<div class="tt"><small></small><b></b><p></p></div><div class="st"></div><button id="dmFast" aria-label="Hold for double speed">' + IC.ff + '<span>2×</span></button><button id="dmSkip">Skip</button>');
const runShield = el('div', { id:'dmShieldRun', hidden:'' });
const redEl = el('div', { id:'dmRed' });
document.body.appendChild(capEl);   // keep the caption above the run shield

/* ------------------------------------------------------------------ the house's live state */
const M = { arm:'dis', locked:true, garage:0, garageOpen:false, door:0, th:{ mode:'cool', sp:70, cur:72 }, lights:1, alarm:false, lamp:false,
  lampAuto:(() => { try{ return localStorage.getItem('tourLampAuto') !== '0'; }catch(e){ return true; } })() };
const MODE = { kind:null, lockCam:false, run:null, back:null };   // kind: 'panel' | 'lockpad' | 'keypad'
const P = k => byKey[k];
const parts = k => (P(k) && P(k).model && P(k).model.userData.parts) || {};

/* fill light that rides with the camera during demo shots (added now, before the tour compiles its shaders) */
const fill = new THREE.SpotLight(0xffffff, 0, 5, .5, .85, 1.4); fill.castShadow = false;
if(!window.__warm){ scene.add(fill, fill.target); }
let fillOn = 0, fillWant = 0;
function setFill(v, col = 0xffffff){ fillWant = v; fill.color.setHex(col); perFrame.add(fillStep); kick(); }
function fillStep(){ fillOn += (fillWant - fillOn)*.12; fill.intensity = fillOn; fill.position.copy(camera.position).add(V(0, .25, 0)); fill.target.position.copy(controls.target); fill.target.updateMatrixWorld();
  if(Math.abs(fillWant - fillOn) < .01 && !fillWant){ fill.intensity = 0; perFrame.delete(fillStep); } }

/* ------------------------------------------------------------------ camera shots */
const aspect = () => innerWidth/innerHeight;
const hfov = () => 2*Math.atan(Math.tan(camera.fov*Math.PI/360)*aspect());
/* distance at which a w x h (metres) patch fills fw of the width / fh of the height */
const fitDist = (w, h, fw = .8, fh = .7) => Math.max(w/2/Math.tan(hfov()/2)/fw, h/2/Math.tan(camera.fov*Math.PI/360)/fh);
const spread = () => aspect() < .6 ? 1.75 : aspect() < 1 ? 1.35 : 1;   // portrait screens need more distance for the same width
function shot(target, from, dist){ const d = from.clone().normalize().multiplyScalar(dist*spread()); return { pos:target.clone().add(d), target:target.clone() }; }
const SH = {
  door:    () => shot(V(-1.3, 1.3, 5.2), V(.45, .26, 1), 4.2),
  lock:    () => { const p = P('lock'); return shot(p.center.clone().setZ(HOUSE.RJ.front.z - .24).add(V(0, -.08, 0)), V(.3, .1, -1), .95); },   // from INSIDE (entry cutaway): the thumb-turn is what moves
  garage:  () => shot(V(-5.75, 1.3, 11.7), V(.8, .42, 1), 7.6),
  therm:   () => { const p = P('therm'); return shot(p.center.clone().add(V(0, -.08, 0)), V(-1, .05, .25), .85); },
  hub:     () => { const p = P('hub'); return shot(p.center.clone().add(V(0, -.05, 0)), V(-1, .08, -.32), 1.05); },   // from the hall side, so the front door (open in a break-in) never stands between
  keypad:  () => { const p = P('keypad'); return shot(p.center.clone().add(V(.22, 0, .1)), V(-.5, .08, 1), 1.35); },   // in the great room, the back slider beside it
  smoke:   () => { const p = P('smokeco'); return shot(p.center.clone().add(V(0, -.35, 0)), V(-1, -.18, .3), 2.4); },
  great:   () => ({ pos:V(2.5, 1.95, 4.6), target:V(-1, .9, -2.5) }),
  home:    () => { const HV = T.homeView(); return T.poseFor(HV); },
  plug:    () => { const c = P('plug').center; return shot(V(c.x + .2, c.y + .42, c.z - .3), V(-.35, .12, -1), 3.2); },   // the Smart Plug and the floor lamp it powers
  sensor:  k => { const p = P(k), v = p.view || V(0, 0, 1); return shot(p.center.clone(), V(v.x, -.36, v.z), 1.3); },   // a sensor up close, from below (they sit high on the wall)
  stove:   () => ({ pos:V(-4.3, 1.95, -2.6), target:V(-6.0, 1.25, -4.45) }),                                                     // the kitchen range, from by the island
  fireMon: () => { const p = P('fire'); return shot(p.center.clone().add(V(-.45, -.35, 0)), V(-.6, -.18, 1), 2.6); },            // the Smoke & CO Monitor beside the smoke alarm
  yard:    () => aspect() < 1 ? { pos:V(3, 9, -26.5), target:V(3, 1, -8.5) } : { pos:V(3, 6.5, -21), target:V(3, 1, -8.5) },   // the whole back of the house and the lawn
  drive:   () => { const port = aspect() < 1; return { pos:port ? V(-7.2, 7.2, 29.5) : V(3.4, 5.4, 24.2), target:port ? V(-7.6, 1.3, 15.6) : V(-7.2, 1, 16.4) }; },   // the driveway: Spotlight Pro over the garage, the sedan, the street
  back:    () => { const p = P('ocp'), v = p.view, tg = p.center.clone().addScaledVector(v, 2).setY(1.2); return shot(tg, V(v.x - v.z*.4, .5, v.z + v.x*.4), 8.5); },   // the backyard: the Outdoor Camera Pro on the back wall and the lawn it watches
  front:   () => shot(V(-1.2, 0.6, 13.2), V(9.1, 9.6, 10.8), 16.4),   // the front of the house from the street corner, up high: garage + Spotlight Pro, the walk, the porch and doorbell
};

/* ------------------------------------------------------------------ devices */
const tmpV = V(0, 0, 0);
function glowMat(m, hex, k){ if(!m || !m.emissive) return; if(m.userData.e0 == null){ m.userData.e0 = m.emissive.getHex(); m.userData.ei0 = m.emissiveIntensity; }
  if(k <= 0){ m.emissive.setHex(m.userData.e0); m.emissiveIntensity = m.userData.ei0; } else { m.emissive.setHex(hex); m.emissiveIntensity = k; } }
const meshMats = o => { const a = []; o.traverse(m => { if(m.isMesh) (Array.isArray(m.material) ? m.material : [m.material]).forEach(x => a.push(x)); }); return a; };
function pressKey(mesh, hex = GREEN){ if(!mesh) return; const mats = meshMats(mesh);
  if(mesh.userData.z0 == null) mesh.userData.z0 = mesh.position.z;
  const tint = (m, k) => { if(!m.color) return; if(m.userData.kc0 == null) m.userData.kc0 = m.color.getHex(); m.color.setHex(m.userData.kc0).lerp(KEYC.setHex(hex), .85*k); };   // backlit key: the whole cap turns green
  mats.forEach(m => { glowMat(m, hex, 1.1); tint(m, 1); }); mesh.position.z = mesh.userData.z0 - .0004;
  clearTimeout(mesh.userData.kt); mesh.userData.kt = setTimeout(() => { mesh.position.z = mesh.userData.z0;
    tween(.4, k => mats.forEach(m => { glowMat(m, hex, 1.1*(1 - k)); tint(m, 1 - k); }), easeOut); }, 300); }
const KEYC = new THREE.Color();

/* Smart Lock: status LEDs, thumb-turn, keys; it rides on the front door when the door swings */
const LOCK = {
  flash(hex, n = 2){ const leds = (parts('lock').led || []).concat(parts('lock').interiorLed || []);
    return tween(.45*n, (e, k) => { const on = Math.sin(k*n*Math.PI) ** 2; leds.forEach(m => meshMats(m).forEach(x => { const bad = hex === BAD; glowMat(x, bad ? 0xff0000 : hex, (bad ? .42 : 2.4)*on); if(x.color){ if(x.userData.c0 == null) x.userData.c0 = x.color.getHex(); x.color.setHex(on > .05 ? (bad ? 0x500000 : hex) : x.userData.c0); }   /* red stays red under ACES only at low brightness */ })); }, t => t); },
  async set(locked, sec = .55){ const t = parts('lock').turn; M.locked = locked; syncAct();
    const from = t ? t.rotation.z : 0, to = locked ? 0 : -Math.PI/2;
    await Promise.all([ t ? tween(sec, e => { t.rotation.z = from + (to - from)*e; }, easeIO) : Promise.resolve(), this.flash(locked ? 0xff7a1a : GREEN, 2) ]); },
  shake(){ const g = P('lock').model, x0 = g.position.x; return tween(.45, (e, k) => { g.position.x = x0 + Math.sin(k*Math.PI*6)*(1 - k)*.004; }, t => t); },
};
/* Front door on its hinge (house.frontDoor: rotate y; the sign that opens inward is measured once) */
const DOOR = { pivot:HOUSE.frontDoor, sign:0,
  init(){ const d = this.pivot; if(!d) return; const c0 = new THREE.Box3().setFromObject(d).getCenter(V(0,0,0)); d.rotation.y = .3; d.updateMatrixWorld(true);
    const c1 = new THREE.Box3().setFromObject(d).getCenter(V(0,0,0)); d.rotation.y = 0; d.updateMatrixWorld(true); this.sign = c1.z < c0.z ? 1 : -1;
    const lk = P('lock') && P('lock').model; if(lk) d.attach(lk); },
  swing(open, sec = 2.1){ const d = this.pivot; if(!d){ M.door = open ? 1 : 0; return Promise.resolve(); } const a0 = M.door;
    M.door = open ? 1 : 0; return tween(sec, e => { d.rotation.y = this.sign*1.35*(a0 + (M.door - a0)*e); }, open ? easeIO : t => easeSine(t)); },
};
/* Sectional garage door: five rigid panels riding the track (up the opening, round the radius, along the ceiling) */
const GAR = { panels:(HOUSE.garagePanels || []).slice(), tr:HOUSE.garageTrack,
  init(){ if(!this.panels.length || !this.tr) return; const t = this.tr; this.R = t.radius; this.yC = t.yCeil - t.radius; this.Lv = this.yC - t.yBottom; this.arc = Math.PI*t.radius/2;
    this.panels.sort((a, b) => a.position.y - b.position.y); this.travel = this.Lv + this.arc + .06; this.place(0); },
  at(s){ const t = this.tr; if(s <= this.Lv) return [t.yBottom + s, t.z]; if(s <= this.Lv + this.arc){ const f = (s - this.Lv)/this.R; return [this.yC + this.R*Math.sin(f), t.z - this.R*(1 - Math.cos(f))]; }
    return [t.yCeil, t.z - this.R - (s - this.Lv - this.arc)]; },
  place(u){ if(!this.tr) return; const h = this.tr.panelH, off = u*this.travel;
    this.panels.forEach((p, i) => { const a = this.at(i*h + off), b = this.at((i + 1)*h + off); p.position.y = (a[0] + b[0])/2; p.position.z = (a[1] + b[1])/2; p.rotation.x = Math.atan2(b[1] - a[1], b[0] - a[0]); }); },
  leds(on){ const L = parts('garage').leds || []; L.forEach((m, i) => meshMats(m).forEach(x => glowMat(x, LIME, on ? (on === 2 ? 2 : .9) : 0))); },
  async set(open, sec = 5.2){ if(M.garageOpen === open && (M.garage === (open ? 1 : 0))) return; M.garageOpen = open; syncAct(); const u0 = M.garage, u1 = open ? 1 : 0, gl = (HOUSE.lights || {}).garage, gi = gl ? gl.userData.i0 ?? (gl.userData.i0 = gl.intensity) : 0;
    const btn = (parts('garage').buttons || [])[open ? 2 : 0]; pressKey(btn, LIME);
    let blink = 0; const bl = setInterval(() => this.leds((blink++ % 2) ? 1 : 2), 260);
    await tween(sec*Math.abs(u1 - u0 || 1), e => { M.garage = u0 + (u1 - u0)*e; this.place(M.garage); if(gl) gl.intensity = gi*(1 + .6*Math.sin(Math.PI*e)); }, t => easeSine(t));
    clearInterval(bl); this.leds(0); },
};
/* Thermostat: set point, current, mode; the downcast LED glows only while it is actually heating or cooling */
const TH = {
  active(){ const t = M.th; return t.mode === 'cool' && t.cur > t.sp ? 'cool' : t.mode === 'heat' && t.cur < t.sp ? 'heat' : null; },
  paint(){ const p = parts('therm'); if(!p.setState) return; p.setState({ mode:M.th.mode, setpoint:M.th.sp, current:M.th.cur });
    const a = this.active(); if(p.led){ if(a){ p.led.setColor(p.led.colors[a]); p.led.setIntensity(this.glow ?? 1); } else p.led.setIntensity(0); } syncAct(); },
  async to(sp, mode){ const t = M.th, from = t.sp, was = this.active(); if(mode) t.mode = mode; else if(sp !== t.cur) t.mode = sp > t.cur ? 'heat' : 'cool';
    const will = t.mode === 'cool' && t.cur > sp ? 'cool' : t.mode === 'heat' && t.cur < sp ? 'heat' : null, fresh = !!will && will !== was;
    const n = Math.abs(sp - from), dir = Math.sign(sp - from); if(fresh) this.glow = 0;
    for(let i = 1; i <= n; i++){ t.sp = from + dir*i; this.paint(); await wait(n > 4 ? .09 : .16); }
    if(!n) this.paint();
    if(fresh && this.active()) await tween(.9, e => { this.glow = e; const p = parts('therm'); p.led && p.led.setIntensity(e); }, easeOut);
    this.glow = 1; },
};
/* Keypad: status ring + downcast slot follow the arm state */
const KP = {
  flashBad(){ const p = parts('keypad'), g = P('keypad') && P('keypad').model; if(!g) return;
    const mats = [...(p.statusIcons || []).flatMap(meshMats), ...(p.slot ? meshMats(p.slot) : [])], x0 = g.position.clone(), side = V(0, 0, 1).applyQuaternion(g.quaternion).cross(V(0, 1, 0)).normalize();
    tween(.6, (e, k) => { const on = Math.sin(k*3*Math.PI) ** 2; mats.forEach(m => glowMat(m, RED, 2.2*on)); g.position.copy(x0).addScaledVector(side, Math.sin(k*Math.PI*6)*(1 - k)*.004); }, t => t)
      .then(() => { g.position.copy(x0); mats.forEach(m => glowMat(m, RED, 0)); KP.paint(); }); },
  paint(){ const p = parts('keypad'); if(p.slot) meshMats(p.slot).forEach(m => { m.emissive && m.emissive.setHex(M.alarm ? RED : M.arm === 'dis' ? GREEN : AMBER); m.emissiveIntensity = 1.5; });
  (p.statusIcons || []).forEach((r, i) => meshMats(r).forEach(m => glowMat(m, RED, M.alarm && i === 2 ? 2 : 0))); } };
/* Downcast status light bar (Smart Hub and Keypad): a lit bar along the bottom edge and the wash it throws down the wall,
   wide as the bar and fading below it (green disarmed / orange armed / red alarm) */
function barWashTex(s){ const W = 256, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), im = x.createImageData(W, H);
  const st = [[0, .95], [.18, .6], [.45, .22], [.75, .05], [1, 0]], f = d => { if(d >= 1) return 0; for(let i = 1; i < st.length; i++) if(d <= st[i][0]){ const [a0, v0] = st[i-1], [a1, v1] = st[i]; return v0 + (v1 - v0)*(d - a0)/(a1 - a0); } return 0; };
  for(let py = 0; py < H; py++) for(let px = 0; px < W; px++){ const u = Math.abs((px + .5)/(W/2) - 1), v = (py + .5)/H, dx = Math.max(0, u - s)/(1 - s), a = f(Math.hypot(dx, v));
    const i = (py*W + px)*4; im.data[i] = im.data[i+1] = im.data[i+2] = 255; im.data[i+3] = Math.round(255*a); }
  x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function downBar(k, o){ const p = P(k); if(!p) return { set(){} };
  // the device's own little LED bar (o.led finds it) glows in the state colour, and the wash starts at that bar, centred on it
  // (normal blending: the same colour on a light or a dark wall; in front of the contact shadow, which sits 1.7 mm off the wall)
  const led = o.led(p.model); let ledM = null;
  if(led && o.ownMat){ ledM = new THREE.MeshStandardMaterial({ color:0x0c0d0e, roughness:.5, emissive:GREEN, emissiveIntensity:1.5 }); led.material = ledM; }
  const m = new THREE.MeshBasicMaterial({ color:GREEN, map:barWashTex(o.bar/o.ww), transparent:true, depthWrite:false, toneMapped:false, opacity:o.op });
  const w = new THREE.Mesh(new THREE.PlaneGeometry(o.ww, o.wh), m); w.position.set(o.x || 0, o.y - o.wh/2, o.z || .0024); w.renderOrder = 2; p.model.add(w);
  const pr = p.model.userData.parts || (p.model.userData.parts = {}); pr.barWash = w; if(ledM) pr.barStrip = led;
  let pulse = null;
  return { set(hex, alarm){ m.color.setHex(hex); ledM && ledM.emissive.setHex(hex);
    if(alarm && !pulse){ pulse = now => { const a = .6 + .6*Math.abs(Math.sin(now/260)); m.opacity = o.op*a; if(ledM) ledM.emissiveIntensity = 1.5*a; }; perFrame.add(pulse); kick(); }
    if(!alarm && pulse){ perFrame.delete(pulse); pulse = null; m.opacity = o.op; if(ledM) ledM.emissiveIntensity = 1.5; } } }; }
/* the hub's LED bar: the short dark bar on its underside (right of centre); the keypad's: its downcast slot (KP.paint colours it) */
const hubLed = g => { let r = null; g.traverse(x => { if(!r && x.isMesh && x.material && x.material.color && x.material.color.getHex() === 0x060607) r = x; }); return r; };
const HUBBAR = downBar('hub', { led:hubLed, ownMat:true, z:.0045, x:.0356, bar:.115, ww:.2, wh:.13, y:-.0786, op:.62 }),
  KPBAR = downBar('keypad', { led:g => (g.userData.parts || {}).slot, x:0, bar:.04, ww:.08, wh:.07, y:-.0751, op:.55 });
const HUBLED = { set(hex, alarm){ HUBBAR.set(hex, alarm); KPBAR.set(hex, alarm); } };
/* the 3D hub's own glass: an always-on status screen drawn to match the live hub (demo time 6:30 pm, arm state), so the
   panel never shows a stale screenshot next to the live UI */
const DEMO_TIME = { h:18, m:30 };
const HUBSCR = (() => { let mesh = null; const p = P('hub'); if(!p) return { draw(){} };
  p.model.traverse(o => { if(o.isMesh && o.geometry.type === 'PlaneGeometry' && Math.abs((o.geometry.parameters || {}).width - .1513) < 1e-4) mesh = o; });
  if(!mesh || !mesh.material.map) return { draw(){} };
  const c = document.createElement('canvas'); c.width = 1024; c.height = 620; const x = c.getContext('2d');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  /* the real Smart Hub Pro 2 always-on display (Vivint brand photos "Armed stay / Ready - Always On Display"): the arm state in large
     type on a diagonal gradient from the state colour into black (green disarmed, orange armed; red only while an alarm sounds) */
  let blank = false;   // the live hub screen sits on the glass: the glass goes black, so its own picture never peeks out round the edges
  const draw = () => { const W = 1024, Hh = 620, F = '"Vivint Sans",-apple-system,Helvetica,Arial,sans-serif';
    if(blank){ x.fillStyle = '#000'; x.fillRect(0, 0, W, Hh); t.needsUpdate = true; return; }
    const col = M.alarm ? '#ff3b30' : M.arm !== 'dis' ? '#ff8a1f' : '#05E5AF', lab = M.alarm ? 'Alarm in progress' : M.arm === 'away' ? 'Armed away' : M.arm === 'stay' ? 'Armed stay' : 'Disarmed';
    const g = x.createLinearGradient(0, 0, W*.8, Hh); g.addColorStop(0, col); g.addColorStop(.5, M.alarm ? '#3a0905' : M.arm !== 'dis' ? '#3d1a03' : '#033a2b'); g.addColorStop(1, '#000');
    x.fillStyle = g; x.fillRect(0, 0, W, Hh);
    x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'; x.font = (M.alarm ? '500 96px ' : '500 120px ') + F; x.fillText(lab, 70, Hh - 90);
    t.needsUpdate = true; };
  const m = mesh.material; m.map = t; m.emissiveMap = t; draw(); document.fonts && document.fonts.ready.then(draw);
  new MutationObserver(() => { const on = hubEl.classList.contains('vis') && !hubEl.classList.contains('pip'); if(on !== blank){ blank = on; draw(); kick(); } })
    .observe(hubEl, { attributes:true, attributeFilter:['class'] });
  return { draw }; })();
/* the floor lamp on the Smart Plug (dining corner) */
const LAMP = { k:0, apply(k){ this.k = k; const L = HOUSE.plugLamp; if(L) L.set(k); kick(); },
  async set(on, sec = .7){ M.lamp = on; syncAct(); syncApp(); const k0 = this.k, k1 = on ? 1 : 0; if(k0 === k1) return; await tween(sec, e => this.apply(k0 + (k1 - k0)*e), easeOut); } };
/* house lights (interior point lights + exposure) for Goodnight / Welcome / Smoke */
const LIT = { base:null, exp0:renderer.toneMappingExposure,
  list(){ const L = HOUSE.lights || {}; return (L.interior || []).filter(Boolean); },
  to(v, sec = 1.4){ const ls = this.list(); if(!this.base) this.base = ls.map(l => l.intensity); const from = M.lights; M.lights = v;
    return tween(sec, e => { const k = from + (v - from)*e; ls.forEach((l, i) => l.intensity = this.base[i]*(.12 + .88*k)); renderer.toneMappingExposure = this.exp0*(.45 + .55*k); }, easeSine); } };
/* a soft red pulse at the smoke detector */
const SMOKE = (() => { const p = P('smokeco'); if(!p) return { on(){}, off(){} };
  const m = new THREE.SpriteMaterial({ color:RED, transparent:true, opacity:0, depthWrite:false, blending:THREE.AdditiveBlending, toneMapped:false,
    map:(() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })() });
  m.blending = THREE.NormalBlending; const s = new THREE.Sprite(m); s.scale.setScalar(1.1); s.position.copy(p.center).add(V(0, -.05, .08)); s.visible = false; scene.add(s);
  let f = null; return { on(){ s.visible = true; redEl.classList.add('on'); f = now => { m.opacity = .25 + .75*Math.abs(Math.sin(now/300)); fill.color.setHex(RED); }; perFrame.add(f); kick(); },
    off(){ redEl.classList.remove('on'); if(f) perFrame.delete(f); f = null; tween(.5, e => { m.opacity *= 1 - e; }).then(() => { s.visible = false; }); } }; })();

/* ------------------------------------------------------------------ the Smart Hub emulator (same-origin iframe) */
const EMU = { frame:null, w:null, doc:null, UI:null, S:null, ready:null, driving:false, docked:true, mx:'' };
/* the emulators show the demo time (6:30 pm), like the 3D hub glass and the phone's lock screen */
function pinTime(f, re){ const pin = () => { try { const w = f.contentWindow, d = f.contentDocument; if(!w || !d || !re.test(d.URL)){ setTimeout(pin, 4); return; } if(w.__demoTime) return;
    const RD = w.Date, fixed = () => { const n = new RD(); n.setHours(DEMO_TIME.h, DEMO_TIME.m, 0, 0); return n.getTime(); };
    w.Date = class extends RD { constructor(...a){ if(a.length) super(...a); else super(fixed()); } static now(){ return fixed(); } }; w.__demoTime = true; } catch(e){ setTimeout(pin, 8); } };
  pin(); }
function emu(){ if(EMU.ready) return EMU.ready;
  EMU.ready = new Promise(res => { const f = document.createElement('iframe'); f.title = 'Smart Hub Pro 2'; f.setAttribute('allow', 'autoplay');
    f.src = '../emu/index.html?flat&v=' + (T.TOURV || 1); hubEl.insertBefore(f, hubEl.firstChild); EMU.frame = f;
    pinTime(f, /emu/);
    f.addEventListener('load', () => { const poll = () => { try { const d = f.contentDocument, u = f.contentWindow.eval('UI');
        if(!d || !u || !d.getElementById('gB')) return setTimeout(poll, 80);
        EMU.w = f.contentWindow; EMU.doc = d; EMU.UI = u; EMU.S = u.S; hookEmu(); pinchWatch(EMU.w); res(EMU); } catch(e){ setTimeout(poll, 120); } }; poll(); }); });
  return EMU.ready; }
const q = s => EMU.doc && EMU.doc.querySelector(s);
function emuClick(sel){ const b = q(sel); if(!b) return false; EMU.driving = true; try { b.click(); } finally { EMU.driving = false; } return true; }
/* 3D -> hub: press the emulator's own buttons, so its UI animates itself */
const HUBDO = {
  lock(locked){ if(!EMU.S || EMU.S.locks.front === locked || lockBusy()) return; emuClick('[data-act="lock"][data-lk="front"]'); },
  garage(open){ if(!EMU.S) return; const busy = q('#gB') && q('#gB').classList.contains('busy'); if(busy || (EMU.S.garage === 'open') === open) return; emuClick('#gB'); },
  arm(k){ if(!EMU.S || EMU.S.arm === k) return; emuClick(`[data-act="setarm"][data-arm="${k}"]`); },
  therm(){ const S = EMU.S; if(!S) return; const t = M.th;
    for(let i = 0; i < 4 && S.th.mode !== t.mode; i++) emuClick('[data-act="tmode"]');
    S.th.cur = t.cur; let n = 0; while(S.th.sp < t.sp && n++ < 40) emuClick('[data-act="tup"]'); while(S.th.sp > t.sp && n++ < 80) emuClick('[data-act="tdn"]');
    if(!n){ emuClick('[data-act="tup"]'); emuClick('[data-act="tdn"]'); } },
  alarm(msg){ if(!EMU.UI) return; EMU.driving = true; try { if(EMU.UI.alarm){ if(EMU.S.open && EMU.S.open !== 'alm') emuClick('[data-act="close"]'); EMU.UI.alarm(msg); } else { EMU.UI.demo(3); const s = q('#almS'); if(s) s.innerHTML = 'Enter PIN to silence alarm.<br>' + msg; } } finally { EMU.driving = false; } },   // the real alarm screen: "Alarm in progress / Enter PIN to silence alarm" + what set it off
  clearAlarm(){ if(!EMU.S || !EMU.S.alarm) return; if(SKIP.on){ EMU.driving = true; EMU.UI.demo(0); EMU.driving = false; return; }   // instant; a reconcile restores anything demo(0) reset
    if(EMU.S.open !== 'alm') return; for(const d of CODE) emuClick(`[data-pin="${d}"]`); },
  home(){ if(EMU.UI){ emuClick('[data-act="close"]'); } },
};
const lockBusy = () => !!q('[data-act="lock"][data-lk="front"].busy');
/* push the house's state to the hub. Order matters: disarm before unlocking (or the hub raises "front door opened"),
   lock before arming. The hub's lock and garage buttons flip after a delay, so this runs again shortly after. */
function syncEmu(){ if(!EMU.S || MODE.run) return; const S = EMU.S; S.th.cur = M.th.cur; HUBDO.therm();
  if(M.arm === 'dis') HUBDO.arm('dis'); HUBDO.lock(M.locked); HUBDO.garage(M.garageOpen); if(M.arm !== 'dis' && !M.garageOpen) HUBDO.arm(M.arm); }
function reconcile(){ syncApp(); syncEmu(); clearTimeout(reconcile.t); reconcile.t = setTimeout(() => { syncEmu(); reconcile.t = setTimeout(syncEmu, 1900); }, 900); }
/* what the presenter last touched on the hub: only a real tap there may change the house (stale reads never do) */
const USER = { lock:0, arm:0 };
const recent = (t, ms) => performance.now() - t < ms;
/* hub -> 3D: watch what the emulator does */
let pend = null;
function hookEmu(){ const d = EMU.doc;
  EMU.w.addEventListener('hubled', e => { const c = e.detail || {}; HUBLED.set(c.alarm || EMU.S.alarm ? RED : EMU.S.arm !== 'dis' ? AMBER : GREEN, !!EMU.S.alarm); });
  d.addEventListener('click', e => { if(EMU.driving) return; if(e.target.closest && e.target.closest('[data-pin]')) USER.arm = performance.now();
    const a = e.target.closest && e.target.closest('[data-act]'); if(!a) return;
    const act = a.dataset.act;
    if(act === 'lock' || act === 'pdlock' || (act === 'rail' && a.dataset.r === 'lock')) USER.lock = performance.now();
    if(act === 'setarm' || act === 'arm') USER.arm = performance.now();
    if(act === 'garage' && !a.classList.contains('busy')) setTimeout(() => fromHub('garage', !M.garageOpen), 0);
    if(act === 'tup' || act === 'tdn' || act === 'tmode') setTimeout(() => fromHub('therm'), 0); }, true);
  new MutationObserver(() => { if(!pend) pend = Promise.resolve().then(() => { pend = null; diffEmu(); }); })
    .observe(d.getElementById('scr'), { subtree:true, attributes:true, attributeFilter:['class'], childList:true });
  syncEmu(); }
function diffEmu(){ if(EMU.driving || !EMU.S || MODE.run) return; const S = EMU.S;   // during a sequence the 3D side leads; it syncs the hub after
  if(S.arm !== M.arm && !S.alarm){ if(recent(USER.arm, 6000)){ USER.arm = 0; const k = S.arm; M.arm = k; paintArm(); fromHub('arm', k); return; } reconcile(); }
  if(S.locks.front !== M.locked && !lockBusy()){ if(recent(USER.lock, 2500)){ USER.lock = 0; fromHub('lock', S.locks.front); } else reconcile(); }
  if(!S.alarm && M.alarm){ M.alarm = false; paintArm(); } }
function paintArm(){ const a = $('#dmArm'); a.classList.toggle('armed', M.arm !== 'dis'); a.classList.toggle('alarm', M.alarm);
  a.querySelector('span').textContent = M.alarm ? 'Alarm' : M.arm === 'away' ? 'Armed Away' : M.arm === 'stay' ? 'Armed Stay' : 'Disarmed';
  HUBLED.set(M.alarm ? RED : M.arm !== 'dis' ? AMBER : GREEN, M.alarm); KP.paint(); HUBSCR.draw && HUBSCR.draw(); }

/* dock: the iframe drawn onto the 3D hub glass with a CSS homography of the four projected screen corners */
const SCR = { c:V(-.0032, .01555, .0227), w:.1513, h:.1513*750/1280 };
function screenCorners(){ const g = P('hub').model; g.updateMatrixWorld(); const { c, w, h } = SCR;
  return [[-w/2, h/2], [w/2, h/2], [w/2, -h/2], [-w/2, -h/2]].map(([x, y]) => g.localToWorld(V(c.x + x, c.y + y, c.z))); }
function homog(pts, W = 1280, H = 750){ const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = pts;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  let a, b, c, d, e, f, g = 0, h = 0;
  if(Math.abs(dx3) < 1e-9 && Math.abs(dy3) < 1e-9){ a = x1 - x0; b = x2 - x1; c = x0; d = y1 - y0; e = y2 - y1; f = y0; }
  else { const den = dx1*dy2 - dx2*dy1; g = (dx3*dy2 - dx2*dy3)/den; h = (dx1*dy3 - dx3*dy1)/den; a = x1 - x0 + g*x1; b = x3 - x0 + h*x3; c = x0; d = y1 - y0 + g*y1; e = y3 - y0 + h*y3; f = y0; }
  const r = v => +v.toFixed(9);
  return `matrix3d(${r(a/W)},${r(d/W)},0,${r(g/W)},${r(b/H)},${r(e/H)},0,${r(h/H)},0,0,1,0,${r(c)},${r(f)},0,1)`; }
/* the live screens ride on their device inside the tour's own frame (after the camera moved, before the frame is drawn), so they
   never trail the glass; and they hide while anything stands between the camera and the glass, leaving the 3D screen */
const PRE = new Set(); window.__preRender = now => { for(const f of PRE){ try { f(now); } catch(e){ console.error(e); } } };
const occRC = new THREE.Raycaster();
function blocks(o, skip){ if(o.isSprite || o.isLine || o.isPoints) return false; const m = o.material;
  if(m && !Array.isArray(m) && (m.visible === false || (m.transparent && (m.opacity < .6 || m.depthWrite === false)))) return false;   // glows, deter cones, light pools: not walls
  for(let q = o; q; q = q.parent){ if(q === skip || !q.visible) return false; } return true; }
function hidden(pts, skip, st){ if((st.n = (st.n || 0) + 1) % 2 && st.last != null) return st.last;
  const cam = camera.position, c = pts.reduce((a, p) => a.add(p), V(0, 0, 0)).multiplyScalar(1/pts.length); let hit = false;
  for(const p0 of [c, ...pts]){ const p = p0.clone().lerp(c, .08), d = p.clone().sub(cam), L = d.length(); occRC.set(cam, d.divideScalar(L)); occRC.camera = camera; occRC.near = 0; occRC.far = L - .01;
    if(occRC.intersectObjects(scene.children, true).some(h => blocks(h.object, skip))){ hit = true; break; } }
  if(hit){ st.ok = 0; st.last = true; } else { st.ok = (st.ok || 0) + 1; st.last = st.ok < 2; }   // hides at once, shows after two clear tests in a row (no pulsing at a wall's edge)
  return st.last; }
const OCH = {}, OCA = {};
/* in its own close-up, at rest, nothing can be in the way; during a flight or an automation the test always runs */
function occluded(kind, pts, skip, st){ if(MODE.kind === kind && !MODE.run && !state.fly){ st.ok = 2; st.last = false; return false; } return hidden(pts, skip, st); }
/* off the glass at once (no fade): a fading screen must never show through a wall */
function cut(el, vis){ const t = el.style.transition; el.style.transition = 'none'; vis ? vis(false) : el.classList.remove('vis'); void el.offsetWidth; el.style.transition = t; }
function dockMatrix(){ camera.updateMatrixWorld(); const W = innerWidth, H = innerHeight, pts = [];
  const n = V(0, 0, 1).applyQuaternion(P('hub').model.getWorldQuaternion(new THREE.Quaternion()));
  if(tmpV.copy(camera.position).sub(P('hub').center).dot(n) < .02) return null;           // looking at the back of the hub
  for(const p of screenCorners()){ const v = p.project(camera); if(v.z > 1 || v.z < -1) return null; pts.push([(v.x + 1)/2*W, (1 - v.y)/2*H]); }
  return homog(pts); }
function pipScale(){ const W = innerWidth; return Math.min(380, W*(W < 600 ? .62 : .46))/1280; }   /* phones: bigger, so the hub screen stays readable */
function pipMatrix(){ const W = innerWidth, s = pipScale(), top = (document.documentElement.classList.contains('emb') ? Math.max(22, parseFloat(document.documentElement.style.getPropertyValue('--ft')) || 0) : 18) + 14;
  return `matrix3d(${s},0,0,0,0,${s},0,0,0,0,1,0,${W - 1280*s - 22},${top},0,1)`; }
function dockStep(){ if(!EMU.docked) return; const m = dockMatrix(), hub = P('hub').model; if(m && m !== EMU.mx){ EMU.mx = m; hubEl.style.transform = m; }   // the transform first: it rides the glass even while it fades
  const off = !m || !hub.visible || occluded('panel', screenCorners(), hub, OCH);
  if(EMU.fade){ if(off || performance.now() > EMU.fade){ EMU.fade = 0; PRE.delete(dockStep); cut(hubEl); } return; }   // fading out (showDock(false)): stay on the glass until it is gone
  if(off){ if(hubEl.classList.contains('vis')) cut(hubEl); return; }
  if(!hubEl.classList.contains('vis')) hubEl.classList.add('vis');
  if(MODE.kind !== 'panel' && !MODE.run){ const r = hubEl.getBoundingClientRect(), b = P('hub').model.localToWorld(V(0, -.085, .02)).project(camera), by = (1 - b.y)/2*innerHeight; tryEl.style.transform = `translate3d(${(r.left + r.right)/2 - tryEl.offsetWidth/2}px,${by + 10}px,0)`; } }
function showDock(on){ if(on){ emu(); clearTimeout(hubEl._pt); EMU.fade = 0; EMU.docked = true; hubEl.classList.remove('pip'); hubEl.style.transition = ''; OCH.ok = 0; OCH.last = null; PRE.add(dockStep); kick(); }
  else { hubEl.classList.remove('vis', 'live'); tryEl.classList.remove('vis'); if(EMU.docked && PRE.has(dockStep)) EMU.fade = performance.now() + 480; else PRE.delete(dockStep); } }
/* to the corner: the screen never slides off its device. It stays on the glass while the camera leaves, and once the camera lands
   on the device that acts it fades out there and fades back in as the corner picture-in-picture (pipLand, called by fly). */
/* the hub's screen never leaves the hub: it stays on the 3D glass (live) and the corner shows a DUPLICATE of it (MIR), a second frame
   holding a copy of the live screen's DOM, refreshed whenever the live screen changes */
const MIR = { f:null, doc:null, mo:null, want:false, t:0, raf:0,
  build(){ if(this.doc) return true; if(!EMU.doc || !EMU.doc.body) return false;
    const f = document.createElement('iframe'); f.tabIndex = -1; f.title = ''; mirEl.insertBefore(f, mirEl.firstChild); this.f = f;
    const root = EMU.doc.documentElement.cloneNode(true); root.querySelectorAll('script,iframe').forEach(n => n.remove());
    const d = f.contentDocument; d.open(); d.write('<!doctype html>' + root.outerHTML.replace(/<head([^>]*)>/i, `<head$1><base href="${EMU.doc.URL}">`)); d.close(); this.doc = d; return true; },
  /* (Dec 17: "press Scenes, the screen goes white, the app closes", iPhone and iPad) the copy used to throw its whole page away and
     build a new one on every change of the live screen, up to five times a second for a whole automation: Safari kept every dropped
     page's pictures and layers and ran out of memory (about 500 MB in 40 s at iPad size). Now the copy is brought up to date in place:
     only what differs from the live screen is touched, and a part is rebuilt only where its structure really changed. */
  kids(n){ const o = []; for(let c = n.firstChild; c; c = c.nextSibling) if(!(c.nodeType === 1 && (c.nodeName === 'SCRIPT' || c.nodeName === 'IFRAME'))) o.push(c); return o; },
  fresh(n){ const c = this.doc.importNode(n, true); if(c.nodeType === 1) c.querySelectorAll('script,iframe').forEach(x => x.remove()); return c; },
  sync(s, d){ this.n++;
    if(s.nodeType !== 1){ if(d.data !== s.data) d.data = s.data; return; }
    const sa = s.attributes, da = d.attributes;
    for(let i = da.length - 1; i >= 0; i--) if(!s.hasAttribute(da[i].name)) d.removeAttribute(da[i].name);
    for(let i = 0; i < sa.length; i++) if(d.getAttribute(sa[i].name) !== sa[i].value) d.setAttribute(sa[i].name, sa[i].value);
    const sk = this.kids(s), dk = this.kids(d); let same = sk.length === dk.length;
    for(let i = 0; same && i < sk.length; i++) same = sk[i].nodeType === dk[i].nodeType && sk[i].nodeName === dk[i].nodeName;
    if(same){ for(let i = 0; i < sk.length; i++) this.sync(sk[i], dk[i]); return; }
    this.made++; d.replaceChildren(...sk.map(c => this.fresh(c))); },
  n:0, made:0, s:1,
  fit(){ const s = +pipScale().toFixed(4); if(s === this.s) return; this.s = s; mirEl.style.setProperty('--ms', s); if(this.doc && this.doc.documentElement) this.doc.documentElement.style.zoom = s; },
  copy(){ this.raf = 0; const d = this.doc, src = EMU.doc; if(!d || !src || !d.documentElement) return; this.t = performance.now();
    try { const sc = []; src.body.querySelectorAll('[id]').forEach(e => { if(e.scrollLeft || e.scrollTop) sc.push([e.id, e.scrollLeft, e.scrollTop]); });
      d.documentElement.className = src.documentElement.className; const st = (src.documentElement.getAttribute('style') || '') + ';zoom:' + this.s; if(d.documentElement.getAttribute('style') !== st) d.documentElement.setAttribute('style', st);
      if(d.body) this.sync(src.body, d.body); else d.documentElement.appendChild(this.fresh(src.body));
      for(const [id, l, t] of sc){ const e = d.getElementById(id); if(e){ e.scrollLeft = l; e.scrollTop = t; } } } catch(e){ console.warn('hub copy', e); } },
  sched(){ if(this.raf || !this.want) return; const dt = performance.now() - this.t; this.raf = dt > 200 ? requestAnimationFrame(() => this.copy()) : setTimeout(() => { this.raf = 0; this.sched(); }, 200 - dt); },
  show(on){ this.want = !!on;
    if(on){ if(!this.build()) return; this.fit(); this.copy(); mirEl.style.transform = pipMatrix(); mirEl.classList.add('vis');
      if(!this.mo){ this.mo = new MutationObserver(() => this.sched()); this.mo.observe(EMU.doc.documentElement, { subtree:true, childList:true, attributes:true, characterData:true }); } }
    else { mirEl.classList.remove('vis'); if(this.mo){ this.mo.disconnect(); this.mo = null; } } } };
async function toPip(){ hubEl.classList.remove('live'); if(MODE.viaApp) return; MIR.show(true); }
function snapPip(el, mx, vis){ clearTimeout(el._pt); el.style.transition = 'none'; el.style.transform = mx; el.classList.add('pip'); void el.offsetWidth; el.style.transition = ''; vis(true); }
function fadePip(el, mx, stop, vis){ stop(); clearTimeout(el._pt);
  if(SKIP.on){ snapPip(el, mx(), vis); return; }
  const was = el.classList.contains('vis'); vis(false);
  el._pt = setTimeout(() => snapPip(el, mx(), vis), was ? 650 : 250); }   // the device acts first, then its screen appears in the corner
function pipLand(){
  if(APP.pipWant){ APP.pipWant = false; fadePip(appEl, appPip, () => { APP.docked = false; PRE.delete(appDockStep); APP.mx = ''; }, appVis); } }
/* coming back to a device whose screen never left: just keep it there */
function pipCancel(el, S){ clearTimeout(el._pt); if(S.pipWant){ S.pipWant = false; return S.docked; } return false; }
/* end of an automation: pull back to the whole home, unless we are about to return to the hub or a product anyway */
function finale(){ const b = MODE.back; if(b && (b.kind || b.focus)) return wait(.4); MIR.show(false);   // the run is over: the corner copy goes, the hub keeps its own screen
  return fly(SH.home()); }
/* to the hub: the live screen is on its glass, so the corner copy steps aside while we look at the real thing */
async function atHub(pose){ if(EMU.S) showDock(true); const f = fly(pose || SH.hub()); await wait(.5); MIR.show(false); await f; if(!SKIP.on) await wait(.2); }
async function offHub(){ if(MODE.viaApp){ if(!SKIP.on) await wait(.3); return; }   // the app is already the floating screen
  if(EMU.S) MIR.show(true); }
async function toDock(){ MIR.show(false); showDock(true); kick(); }

/* ------------------------------------------------------------------ the Vivint App emulator on the phone (../appemu, same-origin iframe)
   Works like the hub: docked on the phone's glass with a homography, live in a close-up looking down at the island, floating as
   picture-in-picture while the house plays what was tapped. Loaded on first use of the phone. */
const APP = { frame:null, w:null, api:null, ready:null, docked:true, mx:'' };
function app(){ if(APP.ready) return APP.ready;
  APP.ready = new Promise(res => { const f = document.createElement('iframe'); f.title = 'Vivint App'; f.setAttribute('allow', 'autoplay');
    f.src = '../appemu/index.html?v=' + (T.TOURV || 1); appEl.insertBefore(f, appEl.firstChild); APP.frame = f; pinTime(f, /appemu/);
    f.addEventListener('load', () => { const poll = () => { try { const w = f.contentWindow; if(!w || !w.__appReady || !w.AppEmu) return setTimeout(poll, 80);
        APP.w = w; APP.api = w.AppEmu; APP.api.on(fromApp); syncApp(); pinchWatch(w); res(APP); } catch(e){ setTimeout(poll, 120); } }; poll(); }); });
  return APP.ready; }
const appScr = () => P('app').model.userData.screen;
const appQuat = () => appScr().obj.getWorldQuaternion(new THREE.Quaternion());
function appCorners(){ const sc = appScr(); sc.obj.updateMatrixWorld();
  return [[-sc.w/2, sc.h/2], [sc.w/2, sc.h/2], [sc.w/2, -sc.h/2], [-sc.w/2, -sc.h/2]].map(([x, y]) => sc.obj.localToWorld(V(x, y, sc.z))); }
function appMatrix(){ camera.updateMatrixWorld(); const W = innerWidth, H = innerHeight, pts = [];
  if(tmpV.copy(camera.position).sub(P('app').center).dot(V(0, 0, 1).applyQuaternion(appQuat())) < .02) return null;
  for(const p of appCorners()){ const v = p.project(camera); if(v.z > 1 || v.z < -1) return null; pts.push([(v.x + 1)/2*W, (1 - v.y)/2*H]); }
  return homog(pts, 440, 956); }
function appPip(){ const W = innerWidth, H = innerHeight, s = Math.min(300, H*.4, W*.3*956/440)/956, top = (document.documentElement.classList.contains('emb') ? Math.max(22, parseFloat(document.documentElement.style.getPropertyValue('--ft')) || 0) : 18) + 18;
  return `matrix3d(${s},0,0,0,0,${s},0,0,0,0,1,0,${W - 440*s - 30},${top},0,1)`; }
let appHideT = 0;
function appVis(on){ clearTimeout(appHideT); if(on){ appEl.style.visibility = ''; if(!appEl.classList.contains('vis')) appEl.classList.add('vis'); }
  else { appEl.classList.remove('vis'); appHideT = setTimeout(() => { if(!appEl.classList.contains('vis')) appEl.style.visibility = 'hidden'; }, 500); } }   // hidden: the app's own animations stop painting
function appDockStep(){ if(!APP.docked) return; const m = appMatrix(), ph = P('app').model; if(m && m !== APP.mx){ APP.mx = m; appEl.style.transform = m; }
  const off = !m || !ph.visible || occluded('app', appCorners(), ph, OCA);
  if(APP.fade){ if(off || performance.now() > APP.fade){ APP.fade = 0; PRE.delete(appDockStep); cut(appEl, appVis); } return; }
  if(off){ if(appEl.classList.contains('vis')) cut(appEl, appVis); return; }
  if(!appEl.classList.contains('vis')) appVis(true);
  if(MODE.kind !== 'app' && !MODE.run){ const c = appCorners(), a = c[2].clone().project(camera), b = c[3].clone().project(camera), cx = ((a.x + b.x)/2 + 1)/2*innerWidth, by = (1 - Math.min(a.y, b.y))/2*innerHeight;
    tryApp.style.transform = `translate3d(${cx - tryApp.offsetWidth/2}px,${by + 14}px,0)`; } }
function appShowDock(on){ if(on){ app(); clearTimeout(appEl._pt); APP.fade = 0; APP.docked = true; appEl.classList.remove('pip'); appEl.style.transition = ''; OCA.ok = 0; OCA.last = null; PRE.add(appDockStep); kick(); }
  else { if(appEl.classList.contains('vis')) appVis(false); appEl.classList.remove('live'); tryApp.classList.remove('vis'); if(APP.docked && PRE.has(appDockStep)) APP.fade = performance.now() + 480; else PRE.delete(appDockStep); } }
async function appToPip(){ if(SKIP.on){ snapPip(appEl, appPip(), appVis); APP.docked = false; PRE.delete(appDockStep); APP.mx = ''; return; }
  appEl.classList.remove('live'); APP.pipWant = true; }   // stays on the phone until the camera lands (pipLand)
async function appToDock(){ if(pipCancel(appEl, APP)){ kick(); return; } const m = appMatrix(); if(!m){ appShowDock(false); return; }
  appVis(false); await wait(.3); appEl.style.transition = 'none'; appEl.style.transform = m; APP.mx = m; appEl.classList.remove('pip'); void appEl.offsetWidth;
  appEl.style.transition = ''; APP.fade = 0; APP.docked = true; PRE.add(appDockStep); kick(); }
/* the close-up: look down at the phone from just past its bottom edge, so the screen reads upright */
function appPose(){ const sc = appScr(), q = appQuat(), c = sc.obj.localToWorld(V(0, 0, sc.z)), n = V(0, 0, 1).applyQuaternion(q), dn = V(0, -1, 0).applyQuaternion(q);
  const s = P('app').model.scale.x, d = fitDist(sc.w*s, sc.h*s, .8, aspect() < 1 ? .74 : .8), dir = n.clone().addScaledVector(dn, .14).normalize();
  return { pos:c.clone().addScaledVector(dir, d), target:c }; }
async function enterApp(back){ if(MODE.run) return; await app(); if(MODE.run) return; pipCancel(appEl, APP); quietTour(); MODE.kind = 'app'; MODE.lockCam = true; doneB.hidden = false; tryApp.classList.remove('vis'); hudOn();
  const shown = APP.docked && appEl.classList.contains('vis');   // already on the glass: it rides along; otherwise it fades in on arrival (never drawn over a wall mid-flight)
  if(!shown && APP.docked) appShowDock(false);
  const pose = appPose(); if(!(await fly(pose, camera.position.distanceTo(pose.pos) > 2.5 ? null : back ? 1.5 : 1.3)) || MODE.kind !== 'app') return;   // Done (or anything else) took the camera on the way
  controls.enabled = false;
  if(APP.docked && !shown) appShowDock(true);
  if(!APP.docked) await appToDock();
  if(MODE.kind === 'app') appEl.classList.add('live'); }
/* house -> app: the app shows what the house (or the hub) just did, without echoing it back */
function syncApp(){ if(!APP.api || MODE.run) return; const t = M.th;
  APP.api.apply({ sec:M.alarm ? null : M.arm, lock:{ front:M.locked }, gar:{ main:M.garageOpen }, th:{ hall:{ set:t.sp, cur:t.cur, mode:t.mode === 'off' ? 'off' : t.mode === 'heat' ? 'heat' : 'cool' } }, lights:M.lights > .5,
    deter:{ door:+M.deter.dbcp, night:+M.deter.ocp, gen2:+M.deter.ocspot } }); }
/* app -> house: a tap in the app plays the same 3D sequences the hub triggers */
let appTh = null;
function fromApp(type, d){ if(MODE.run) return;
  if(type === 'lock' && d.k === 'front'){ if(M.locked !== d.lock) device('lock', d.lock); }
  if(type === 'gar' && d.k === 'main'){ if(M.garageOpen !== d.open) device('garage', d.open); }
  if(type === 'sec'){ if(d.k !== M.arm) automation(d.k === 'dis' ? 'disarm' : d.k, { from:'app' }); }
  if(type === 'th' && d.k === 'hall'){ clearTimeout(appTh); appTh = setTimeout(() => { appTh = null; if(MODE.run) return;   /* something else started meanwhile: the app is put back in step when it ends */ if(d.mode === 'off'){ if(M.th.mode !== 'off') sequence('dev-therm', async () => { caption('Thermostat', 'Off', ['temp']); await fly(SH.therm()); await TH.to(M.th.sp, 'off'); HUDO_therm(); capDone('Thermostat off'); await wait(.8); }); return; }
      if(d.set !== M.th.sp || d.mode !== M.th.mode){ M.th.mode = d.mode; device('therm', d.set); } }, 900); }
  /* (the app's light switches don't move the house: Vivint's only lighting products are the Smart Plug and the Spotlight Pro) */
  if(type === 'deter'){ const ks = (d.keys || []).map(k => FROMAPP[k]).filter(k => k && M.deter[k] !== !!d.on); if(!ks.length) return;
    sequence('dev-deter', async () => { caption('Smart Deter', d.on ? 'Turning deter on' : 'Turning deter off', ['eye']); await fly(ks.every(k => k === 'ocp') ? SH.back() : SH.front()); setDeter(ks, d.on);
      await wait(d.on ? 2.6 : 1.2); capDone(d.on ? 'Deter on · Scanning' : 'Deter off'); await wait(.8); }, { withHub:false }); }
  if(type === 'sc') automation(d.k === 'leave' ? 'away' : d.k === 'bed' ? 'night' : 'welcome', d.k === 'arrive' ? { typed:true } : {});
}
const HUDO_therm = () => HUBDO.therm();

/* ------------------------------------------------------------------ modes: hub panel, lock keypad, keypad close-ups */
const tour = { card:$('#card'), back:$('#back') };
function quietTour(){ state.focus = null; document.body.classList.remove('focus'); document.body.classList.add('dmMode'); tour.card.classList.add('away'); tour.back.hidden = true;
  PRODUCTS.forEach(q => q.chip && q.chip.setAttribute('aria-current', 'false')); state.idleAt = performance.now() + 1e9; controls.autoRotate = false; scenesEl.classList.add('off'); }
function context(){ if(MODE.kind === 'panel') return { kind:'panel' }; if(MODE.kind === 'app') return { kind:'app' }; if(MODE.kind && PAD.k) return { focus:PAD.k }; if(state.focus) return { focus:state.focus.k }; return {}; }
async function restore(c){ document.body.classList.remove('dmMode'); setFill(0); state.idleAt = performance.now();
  if(c && c.kind === 'panel') return enterPanel(true);
  if(c && c.kind === 'app') return enterApp(true);
  if(c && c.focus){ state.focus = null; T.focus(c.focus); if(state.focus) return; }   // not shown any more (the host switched category meanwhile): the whole home
  T.overview(); }
function panelPose(){ const p = P('hub'), g = p.model, c = g.localToWorld(SCR.c.clone()), n = V(0, 0, 1).applyQuaternion(g.getWorldQuaternion(new THREE.Quaternion()));
  const s = g.scale.x, d = fitDist(SCR.w*s, SCR.h*s, .8, aspect() < 1 ? .56 : .68); return { pos:c.clone().addScaledVector(n, d), target:c }; }
async function enterPanel(back){ if(MODE.run) return; await emu(); if(MODE.run) return; if(EMU.S && (EMU.S.open === 'sv' || EMU.S.open === 'pd')) emuClick('[data-act="close"]');   /* wake from the always-on view */ pipCancel(hubEl, EMU); quietTour(); MODE.kind = 'panel'; MODE.lockCam = true; doneB.hidden = false; tryEl.classList.remove('vis'); hudOn();
  const shown = EMU.docked && hubEl.classList.contains('vis');   // already on the glass: it rides along; otherwise it fades in on arrival (never drawn over a wall mid-flight)
  if(!shown && EMU.docked) showDock(false);
  const pose = panelPose(); if(!(await fly(pose, camera.position.distanceTo(pose.pos) > 2.5 ? null : back ? 1.5 : 1.3)) || MODE.kind !== 'panel') return;   // Done (or anything else) took the camera on the way
  controls.enabled = false;
  if(EMU.docked && !shown) showDock(true);
  if(!EMU.docked) await toDock();
  if(MODE.kind === 'panel') hubEl.classList.add('live'); }
function padPose(k){ const p = P(k), g = p.model, keys = k === 'lock' ? parts('lock').keys : [...parts('keypad').keys, parts('keypad').stay, parts('keypad').away].filter(Boolean);
  const b = new THREE.Box3(); keys.forEach(m => b.expandByObject(m)); if(k === 'lock' && parts('lock').button) b.expandByObject(parts('lock').button);
  const c = b.getCenter(V(0,0,0)), sz = b.getSize(V(0,0,0)), n = V(0, 0, 1).applyQuaternion(g.getWorldQuaternion(new THREE.Quaternion()));
  const w = Math.max(Math.abs(sz.x*n.z) + Math.abs(sz.z*n.x), .01), h = sz.y;   // span across the device face
  const d = fitDist(w, h, aspect() < 1 ? .6 : .34, aspect() < 1 ? .4 : .5);
  return { pos:c.clone().addScaledVector(n, d).add(V(0, d*.06, 0)), target:c }; }
const PAD = { k:null, code:'' }; let padT = 0;   // padT: the one pending keypad action (a short beat after the key press)
const padLater = (ms, fn) => { padT = setTimeout(() => { padT = 0; if(!MODE.run && (MODE.kind === 'lockpad' || MODE.kind === 'keypad')) fn(); }, ms); };
function padDots(){ padEl.querySelectorAll('.dots i').forEach((d, i) => d.classList.toggle('on', i < PAD.code.length)); }
async function enterPad(k){ if(MODE.run) return; emu(); quietTour(); MODE.kind = k === 'lock' ? 'lockpad' : 'keypad'; MODE.lockCam = true; PAD.k = k; PAD.code = ''; padDots();
  padEl.classList.remove('bad', 'ok'); padEl.hidden = false; doneB.hidden = false;
  padEl.querySelector('.ks').innerHTML = k === 'keypad' ? '<button data-k="away">Away</button><button data-k="stay">Stay</button>' : '';
  if(!(await fly(padPose(k))) || MODE.kind !== (k === 'lock' ? 'lockpad' : 'keypad') || MODE.run) return; controls.enabled = false; }
function leaveMode(whole){ const k = MODE.kind, pk = PAD.k; clearTimeout(padT); padT = 0; MODE.kind = null; setTimeout(hudOn, 0); MODE.lockCam = false; padEl.hidden = true; doneB.hidden = true; hubEl.classList.remove('live'); appEl.classList.remove('live');
  controls.enabled = true; document.body.classList.remove('dmMode');
  const fk = whole === true ? null : k === 'panel' ? 'hub' : k === 'app' ? 'app' : pk; if(fk){ state.focus = null; T.focus(fk); } if(!fk || !state.focus) T.overview(); }
doneB.addEventListener('click', () => { if(MODE.run) return; leaveMode(); });
/* pinch in (fingers together) on the Smart Hub or Vivint App screen, or on the 3D around it, leaves for the whole home, like
   pinching out of any product; during an automation it ends the animation (like Skip). Watched in the tour and inside each emulator frame (same origin: each document sees only its own
   touches). The hub emulator keeps its touchmoves to itself, so there it also counts the ratio it posts and the lift. */
const PZ = { d:0, w:null };
const pzOn = () => !!MODE.run || MODE.kind === 'panel' || MODE.kind === 'app';
function pinchOut(){ PZ.d = 0; PZ.w = null; if(MODE.run) skip(); else if(pzOn()) leaveMode(true); }
function pinchWatch(w){ if(!w || w.__dmPinch) return; w.__dmPinch = 1;
  const gap = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1;
  w.addEventListener('touchstart', e => { if(e.touches.length === 2 && pzOn()){ PZ.d = gap(e.touches[0], e.touches[1]); PZ.w = w; } else if(e.touches.length > 2 || PZ.w === w) PZ.d = 0; }, { capture:true, passive:true });
  w.addEventListener('touchmove', e => { if(PZ.w !== w || !PZ.d || e.touches.length !== 2) return; if(gap(e.touches[0], e.touches[1])/PZ.d < .7) pinchOut(); }, { capture:true, passive:true });
  w.addEventListener('touchend', e => { if(PZ.w !== w || !PZ.d) return; const t = [...e.touches, ...e.changedTouches];
    if(t.length === 2 && gap(t[0], t[1])/PZ.d < .72) return pinchOut(); if(!e.touches.length || e.touches.length > 1) PZ.d = 0; }, { capture:true, passive:true });
  w.addEventListener('touchcancel', () => { if(PZ.w === w) PZ.d = 0; }, { capture:true, passive:true }); }
pinchWatch(window);
addEventListener('message', e => { const d = e.data; if(!d || d.fpEmu !== 'pinch' || !EMU.frame || e.source !== EMU.frame.contentWindow) return;
  if(d.ph === 'move' && d.r < .7) pinchOut(); });
padEl.querySelector('.ks').addEventListener('click', e => { const b = e.target.closest('button'); if(!b || padT || MODE.run) return; const kp = parts('keypad'); pressKey(kp[b.dataset.k], GREEN);
  padLater(350, () => automation(b.dataset.k === 'away' ? 'away' : 'stay', { from:'keypad' })); });

/* keys: the nearest key on screen to the tap (keys are small, so a near miss still counts) */
function nearestKey(list, e){ let best = null, bd = 1e9; const W = innerWidth, H = innerHeight;
  for(const m of list){ if(!m) continue; m.geometry.computeBoundingBox && !m.geometry.boundingBox && m.geometry.computeBoundingBox();
    const c = m.localToWorld(m.geometry.boundingBox.getCenter(V(0,0,0))).project(camera); const x = (c.x + 1)/2*W, y = (1 - c.y)/2*H, d = Math.hypot(x - e.clientX, y - e.clientY);
    if(d < bd){ bd = d; best = { m, d, x, y }; } }
  if(!best) return null; const sp = list.length > 1 ? (() => { const a = list[0], b = list[1]; const pa = a.localToWorld(a.geometry.boundingBox.getCenter(V(0,0,0))).project(camera), pb = b.localToWorld(b.geometry.boundingBox.getCenter(V(0,0,0))).project(camera); return Math.hypot((pa.x - pb.x)/2*W, (pa.y - pb.y)/2*H); })() : 60;
  return best.d < Math.max(26, sp*.75) ? best : null; }
const digitOf = m => (m.name || '').replace(/^key/, '');
function padKey(m){ const d = digitOf(m); if(!/^\d$/.test(d) || PAD.code.length >= 4 || padT) return; pressKey(m, GREEN); PAD.code += d; padDots();
  if(PAD.code.length === 4) padLater(260, padCheck); }
async function padCheck(){ const ok = PAD.code === CODE, k = PAD.k;
  if(!ok){ padEl.classList.remove('bad'); void padEl.offsetWidth; padEl.classList.add('bad'); if(k === 'lock'){ LOCK.flash(BAD, 2); LOCK.shake(); } else KP.flashBad();
    await wait(.7); PAD.code = ''; padDots(); padEl.classList.remove('bad'); return; }
  padEl.classList.add('ok');
  if(k === 'lock') automation('welcome', { typed:true });
  else automation('welcome', { from:'keypad' }); }

/* taps on the 3D scene (called by index.html before its own product hit test) */
const hits = (o, ray) => o && ray.intersectObject(o, true).length > 0;
window.__tapHook = (ray, e) => {
  if(MODE.run){ nudgeSkip(); return true; }
  if(MODE.kind === 'lockpad'){ const n = nearestKey(parts('lock').keys || [], e); if(n) padKey(n.m); return true; }
  if(MODE.kind === 'keypad'){ const kp = parts('keypad'); const n = nearestKey([...(kp.keys || []), kp.stay, kp.away, kp.clear].filter(Boolean), e);
    if(n && !padT){ if(n.m === kp.stay || n.m === kp.away){ pressKey(n.m); padLater(300, () => automation(n.m === kp.away ? 'away' : 'stay', { from:'keypad' })); }
      else if(n.m === kp.clear){ pressKey(n.m); PAD.code = ''; padDots(); } else padKey(n.m); } return true; }
  if(MODE.kind === 'panel' || MODE.kind === 'app') return true;
  const f = state.focus && state.focus.k;
  if(f === 'lock' && hits(P('lock').model, ray)){ enterPad('lock'); return true; }
  if(f === 'keypad' && hits(P('keypad').model, ray)){ enterPad('keypad'); return true; }
  if(f === 'hub' && hits(P('hub').model, ray)){ enterPanel(); return true; }
  if(f === 'app' && hits(P('app').model, ray)){ enterApp(); return true; }
  if(f === 'garage' && hits(P('garage').model, ray)){ const b = parts('garage').buttons || []; const n = nearestKey(b, e); if(n){ const i = b.indexOf(n.m); if(i === 1){ pressKey(n.m, LIME); return true; } device('garage', i === 2); return true; } }
  if(f === 'therm' && hits(P('therm').model, ray)){ const c = P('therm').center.clone().project(camera), y = (1 - c.y)/2*innerHeight; device('therm', M.th.sp + (e.clientY < y ? 1 : -1)); return true; }
  return false; };

/* ------------------------------------------------------------------ action bar for the focused smart device */
let actK = null;
/* the per-device control lives inside the tour's slim product bar (#card), before the › button, so nothing sits between
   the product and the bar (the thermostat's downcast glow stays clear) */
function adoptTherm(){ const p = parts('therm'); if(!p.getState) return; const st = p.getState();   // someone else may have set it
  if(st.mode) M.th.mode = st.mode; if(st.setpoint != null) M.th.sp = st.setpoint; if(st.current != null) M.th.cur = st.current; }
const T_ = s => `<span class="t">${s}</span>`;
function syncAct(){ const f = !MODE.kind && !MODE.run && state.focus ? state.focus.k : null;
  const want = ['lock', 'garage', 'therm', 'plug', 'keypad', 'hub', 'app', 'smokeco', 'fire', ...DCAM].includes(f) ? f : null;
  if(!want){ if(actK){ actEl.classList.add('off'); tour.card.classList.remove('dmHas'); actK = null; } showTry(false); showTryApp(false); return; }
  if(want === 'therm') adoptTherm();
  const a = TH.active(), lab = a === 'cool' ? 'Cooling' : a === 'heat' ? 'Heating' : M.th.mode === 'off' ? 'Off' : 'Idle';
  let H = {
    lock:`<button class="pri" data-a="pad" aria-label="Enter code">${IC.keys}${T_('Enter code')}</button><button data-a="lock" aria-label="${M.locked ? 'Unlock' : 'Lock'}">${M.locked ? IC.unlock + T_('Unlock') : IC.lock + T_('Lock')}</button>`,
    garage:`<button class="pri" data-a="gar">${IC.garage}${M.garageOpen ? 'Close' : 'Open'}</button>`,
    therm:`<button class="rnd" data-a="tdn" aria-label="Cooler">${IC.down}</button><div class="tv">${M.th.sp}°<small class="${a || ''}">${lab}</small></div><button class="rnd" data-a="tup" aria-label="Warmer">${IC.up}</button>`,
    keypad:`<button class="pri" data-a="kpad" aria-label="Enter code">${IC.keys}${T_('Enter code')}</button><button data-a="away">Away</button><button data-a="stay">Stay</button>`,
    plug:`<button class="pri" data-a="lamp" aria-pressed="${M.lamp}">${IC.bulb}${T_(M.lamp ? 'Lamp off' : 'Lamp on')}</button><button class="tog${M.lampAuto ? ' on' : ''}" data-a="lampauto" aria-pressed="${M.lampAuto}" aria-label="Person detected turns the lamp on: ${M.lampAuto ? 'on' : 'off'}">${IC.person}${T_('Person → Lamp')}</button>`,
    hub:`<button class="pri" data-a="panel">${IC.hub}${T_('Use the hub')}</button><button data-a="alarm" aria-label="Trigger an alarm">${IC.siren}${T_('Trigger alarm')}</button>`,
    smokeco:`<button class="pri" data-a="smoke" aria-label="Trigger smoke">${IC.fire}${T_('Trigger smoke')}</button>`,
    fire:`<button class="pri" data-a="smoke" aria-label="Trigger smoke">${IC.fire}${T_('Trigger smoke')}</button>`,
    app:`<button class="pri" data-a="app">${IC.phone}${T_('Use the app')}</button>`,
  }[want] ?? deterBar(want);
  H = `<span class="nm">${{ lock:'Lock', garage:'Garage', therm:'Thermostat', plug:'Smart Plug', keypad:'Keypad', hub:'Smart Hub', app:'Vivint App', dbcp:'Doorbell', ocp:'Camera', ocspot:'Spotlight', smokeco:'Smoke & CO', fire:'Smoke Monitor' }[want]}</span>` + H;
  if(want === 'therm' && actEl.dataset.k === 'therm' && actEl.querySelector('.tv')){ const tv = actEl.querySelector('.tv'), t = H.match(/<div class="tv">(.*?)<\/div>/)[1]; if(tv.innerHTML !== t) tv.innerHTML = t; }   // keep the buttons under the finger
  else if(actEl.dataset.h !== H){ actEl.innerHTML = H; actEl.dataset.h = H; }
  actEl.dataset.k = want;
  const nx = tour.card.querySelector('#next'); if(actEl.parentNode !== tour.card || actEl.nextSibling !== nx) tour.card.insertBefore(actEl, nx);
  actK = want; actEl.classList.remove('off'); tour.card.classList.add('dmHas'); tour.card.dataset.dm = want;
  showTry(want === 'hub'); showTryApp(want === 'app'); }
/* a camera's bar: Deter on/off; with deter on, "Visitor" plays the demo (and the Spotlight Pro sets its linger time) */
function deterBar(k){ const on = M.deter[k];
  return (k === 'ocspot' ? `<button class="tog${SPOT.on ? ' on' : ''}" data-a="spot" aria-pressed="${SPOT.on}" aria-label="Spotlight ${SPOT.on ? 'on' : 'off'}">${IC.bulb}${T_(SPOT.on ? 'Light on' : 'Light')}</button>` : '') + `<button class="dtr${on ? ' on' : ''}" data-a="deter" aria-pressed="${on}" aria-label="Deter ${on ? 'on' : 'off'}">${IC.deter}${T_(on ? 'Deter on' : 'Deter off')}</button>`
    + `<button class="pri" data-a="visit" aria-label="Simulate a person">${IC.person}${T_(k === 'dbcp' ? 'Visitor' : 'Person')}</button>`; }
{ const p = parts('therm'); if(p.setState){ const set0 = p.setState; p.setState = o => { const r = set0(o); if(actK === 'therm') queueMicrotask(syncAct); return r; }; } }
function showTryApp(on){ if(on){ appShowDock(true); tryApp.classList.add('vis'); } else { tryApp.classList.remove('vis'); if(!MODE.kind && !MODE.run && APP.docked) appShowDock(false); } }
function showTry(on){ if(on){ showDock(true); tryEl.classList.add('vis'); } else { tryEl.classList.remove('vis'); if(!MODE.kind && !MODE.run && EMU.docked) showDock(false); } }
actEl.addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return; const a = b.dataset.a;
  if(a === 'pad') enterPad('lock'); if(a === 'kpad') enterPad('keypad'); if(a === 'panel') enterPanel(); if(a === 'app') enterApp();
  if(a === 'lock') device('lock', !M.locked); if(a === 'gar') device('garage', !M.garageOpen);
  if(a === 'lamp') device('plug', !M.lamp);
  if(a === 'lampauto'){ M.lampAuto = !M.lampAuto; try{ localStorage.setItem('tourLampAuto', M.lampAuto ? '1' : '0'); }catch(e){} syncAct(); }
  if(a === 'tup') device('therm', Math.min(90, M.th.sp + 1)); if(a === 'tdn') device('therm', Math.max(50, M.th.sp - 1));
  if(a === 'away' || a === 'stay') automation(a, { from:'keypad' });
  if(a === 'deter' && actK && !MODE.run){ WH.prime(); setDeter([actK], !M.deter[actK]); syncApp(); }
  if(a === 'spot') spotShow();
  if(a === 'visit'){ if(actK === 'ocspot') deterCar(); else if(actK === 'ocp') deterBack(); else visitor(); }
  if(a === 'smoke') automation('smoke', { src:actK }); if(a === 'alarm') automation('alarm'); });
/* watch the tour's focus changes cheaply (it has no events): body class + data attribute */
new MutationObserver(() => syncAct()).observe(document.body, { attributes:true, attributeFilter:['class', 'data-fk'] });

/* ------------------------------------------------------------------ the caption + sequencer */
const STEPI = { head:IC.head, call:IC.call, wifi:IC.wifi, siren:IC.siren, eye:IC.eye, person:IC.person, clock:IC.clock, spk:IC.spk, keys:IC.keys, lock:IC.lock, unlock:IC.unlock, garage:IC.garage, temp:IC.temp, shield:IC.shield, bulb:IC.bulb, door:IC.door, bell:IC.bell, fire:IC.fire, home:IC.home, moon:IC.moon };
/* every animation explains itself: what is happening and why (the caption's third line) */
function capDesc(d){ const p = capEl.querySelector('p'); if(d == null || p.textContent === d) return; p.textContent = d; p.classList.remove('fresh'); void p.offsetWidth; p.classList.add('fresh'); }
function caption(kicker, title, steps, alarm, desc){ capEl.querySelector('small').textContent = kicker; capEl.querySelector('b').textContent = title; capDesc(desc || '');
  capEl.querySelector('.st').innerHTML = (steps || []).map(s => `<i>${STEPI[s] || IC.check}</i>`).join(''); capEl.classList.toggle('alarm', !!alarm); capEl.classList.remove('off'); }
function capStep(i, title, desc){ const st = [...capEl.querySelectorAll('.st i')]; st.forEach((s, j) => { s.classList.toggle('done', j < i); s.classList.toggle('cur', j === i); }); if(title) capEl.querySelector('b').textContent = title; capDesc(desc); }
function capDone(title, desc){ capEl.querySelectorAll('.st i').forEach(s => { s.classList.add('done'); s.classList.remove('cur'); }); if(title) capEl.querySelector('b').textContent = title; capDesc(desc); }
function skip(){ if(!MODE.run || SKIP.on) return; if(performance.now() - MODE.runT0 < 800){ nudgeSkip(); return; } SKIP.on = true;
  appEl.style.transition = 'none'; if(appEl.classList.contains('pip')) appEl.style.transform = appPip();   // no half-way hub UI left floating
  try { WH.a && WH.a.pause(); } catch(e){}
  flushAll(); }
function nudgeSkip(){ const b = $('#dmSkip'); b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge'); }
$('#dmSkip').addEventListener('click', e => { e.stopPropagation(); skip(); });
/* hold 2x: the automation plays at double speed while the button is held, normal speed the moment it is let go */
{ const fb = $('#dmFast'), up = () => { fb.classList.remove('on'); setSpeed(1); };
  fb.addEventListener('pointerdown', e => { if(!MODE.run || SKIP.on) return; e.preventDefault(); e.stopPropagation(); try { fb.setPointerCapture(e.pointerId); } catch(_){} fb.classList.add('on'); setSpeed(2); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => fb.addEventListener(t, up));
  fb.addEventListener('click', e => e.stopPropagation()); fb.addEventListener('contextmenu', e => e.preventDefault()); } runShield.addEventListener('click', nudgeSkip); capEl.addEventListener('click', nudgeSkip);
let queue = Promise.resolve();
/* run one sequence at a time; `body(ctx)` does the moves; `withHub` floats the hub UI as picture-in-picture */
function sequence(name, body, { withHub = true } = {}){ queue = queue.then(async () => {
  const back = MODE.run ? null : context(), wasPanel = back && back.kind === 'panel', wasApp = back && back.kind === 'app'; MODE.back = back; MODE.viaApp = wasApp;
  MODE.run = name; MODE.runT0 = performance.now(); MODE.lockCam = true; PAD.k = null; padEl.hidden = true; doneB.hidden = true; quietTour(); actEl.classList.add('off'); runShield.hidden = false; setFill(1.6);
  if(wasApp){ await app(); await appToPip(); }   // started on the phone: the app floats, the hub only shows when the camera is at it
  else { appShowDock(false); if(withHub){ await Promise.race([emu(), wait(3)]);   // a hub that will not load never holds the house up
      if(EMU.S){ hubEl.classList.remove('live'); showDock(true); if(wasPanel || atHubNow()){ const tok = MODE.runT0, t = () => { if(MODE.run !== name || MODE.runT0 !== tok) return; if(atHubNow()) setTimeout(t, 400); else MIR.show(true); }; setTimeout(t, 900); } else MIR.show(true); } } }   // starting at the hub: the corner copy waits until the camera leaves it
  try { await body(); } catch(e){ console.warn('demo', name, e); failed(); }
  const wasSkip = SKIP.on; SKIP.on = false; $('#dmFast').classList.remove('on'); setSpeed(1); flushAll(); settle(); cleanup(); EMU.pipWant = APP.pipWant = false; clearTimeout(hubEl._pt); clearTimeout(appEl._pt);   // never carried into the next flight (or onto a screen that docked again)
  await wait(wasSkip ? .2 : 1.1); capEl.classList.add('off'); runShield.hidden = true; MODE.run = null; MODE.viaApp = false; MODE.lockCam = false; MODE.kind = null; hudOn(); reconcile();
  MIR.show(false);   // the corner copy never outlives its run (a panel start docks the hub, so enterPanel would not hide it)
  if(wasPanel){ await restore({ kind:'panel' }); }
  else { setTimeout(() => { if(MODE.kind !== 'panel' && !MODE.run && !(state.focus && state.focus.k === 'hub')) showDock(false); }, 500); await restore(back); }
  syncAct(); }).catch(e => { console.warn('demo queue', e); bail(); }); return queue; }   // one failure never blocks every later sequence
/* a sequence threw half-way: nothing is left ringing, open or scanning */
function failed(){ if(M.alarm || redEl.classList.contains('on')){ SMOKE.off(); M.alarm = false; M.arm = 'dis'; try { HUBDO.clearAlarm(); } catch(e){} } M.door = 0;
  if(DT.auto){ DT.auto = false; setDeter(DCAM, false); } }
function bail(){ SKIP.on = false; $('#dmFast').classList.remove('on'); setSpeed(1); MODE.run = null; MODE.viaApp = false; MODE.lockCam = false; MODE.kind = null; capEl.classList.add('off'); runShield.hidden = true; padEl.hidden = true; doneB.hidden = true;
  hubEl.classList.remove('live'); appEl.classList.remove('live'); controls.enabled = true; document.body.classList.remove('dmMode'); hudOn(); try { T.overview(); } catch(e){} }
/* make every device match the model in one go (after a skip) */
function settle(){ GAR.place(M.garage = M.garageOpen ? 1 : 0); GAR.leds(0); const t = parts('lock').turn; if(t) t.rotation.z = M.locked ? 0 : -Math.PI/2;
  LAMP.apply(M.lamp ? 1 : 0);
  if(DOOR.pivot) DOOR.pivot.rotation.y = DOOR.sign*1.35*M.door; TH.glow = 1; TH.paint(); paintArm();
  const ls = LIT.list(); if(LIT.base) ls.forEach((l, i) => l.intensity = LIT.base[i]*(.12 + .88*M.lights)); renderer.toneMappingExposure = LIT.exp0*(.45 + .55*M.lights);
  }

/* a single device, driven from the hub, the action bar or a 3D tap */
function device(k, v){
  if(k === 'therm' && !MODE.run && !MODE.kind && state.focus && state.focus.k === 'therm'){ TH.to(v); setTimeout(() => HUBDO.therm(), 0); return; }   // already looking at it
  return sequence('dev-' + k, async () => {
    if(k === 'lock'){ caption('Smart Lock', v ? 'Locking…' : 'Unlocking…', ['lock']); HUBDO.lock(v); const c = P('lock').center, near = !inside(camera.position) && camera.position.distanceTo(c) < 3.5;   // at the door, outside (its product view): round to the inside like Welcome Home, not up over the roof
      await (near ? fly(SH.lock(), 1.9, { orbit:c.clone(), via:-1 }) : fly(SH.lock())); await LOCK.set(v); capDone(v ? 'Front door locked' : 'Front door unlocked'); await wait(.8); }
    if(k === 'garage'){ caption('Garage', v ? 'Opening…' : 'Closing…', ['garage']); HUBDO.garage(v); const f = fly(SH.garage()); await wait(.5); await Promise.all([f, GAR.set(v)]); capDone(v ? 'Garage open' : 'Garage closed'); await wait(.8); }
    if(k === 'plug'){ caption('Smart Plug', v ? 'Lamp on' : 'Lamp off', ['bulb']); await fly(SH.plug()); await LAMP.set(v); capDone(v ? 'Lamp on' : 'Lamp off'); await wait(.8); }
    if(k === 'therm'){ caption('Thermostat', `Set to ${v}°`, ['temp']); await fly(SH.therm()); await TH.to(v); HUBDO.therm(); capDone(`${v}° · ${TH.active() === 'heat' ? 'Heating' : TH.active() === 'cool' ? 'Cooling' : 'Holding'}`); await wait(.8); }
  }); }
/* the hub asked for something */
function fromHub(k, v){ if(MODE.run && k !== 'arm') return;
  if(k === 'lock'){ if(M.locked === v) return; device('lock', v); }
  if(k === 'garage'){ if(M.garageOpen === v) return; device('garage', v); }
  if(k === 'therm'){ const S = EMU.S; if(!S) return; const sp = S.th.sp, mode = S.th.mode === 'auto' ? M.th.mode : S.th.mode;
    if(sp === M.th.sp && mode === M.th.mode) return; M.th.mode = mode;
    if(hubEl.classList.contains('live') && thermTimer){ TH.to(sp, mode); clearTimeout(thermTimer); thermTimer = setTimeout(() => { thermTimer = null; }, 1500); return; }
    thermTimer = setTimeout(() => { thermTimer = null; }, 1500);
    sequence('dev-therm', async () => { caption('Thermostat', `Set to ${sp}°`, ['temp']); await fly(SH.therm()); await TH.to(EMU.S.th.sp, mode); await wait(1.4); while(EMU.S.th.sp !== M.th.sp){ await TH.to(EMU.S.th.sp, mode); await wait(1.2); }
      capDone(`${M.th.sp}° · ${TH.active() === 'heat' ? 'Heating' : TH.active() === 'cool' ? 'Cooling' : 'Holding'}`); await wait(.8); }); }
  if(k === 'arm') automation(v === 'dis' ? 'disarm' : v, { from:'hub' }); }
let thermTimer = null;

/* ------------------------------------------------------------------ automations
   Every run explains itself in the caption: a title (what) and a line under it (why). What the Smart Hub shows is only ever the real
   hub UI (its screen on the 3D glass, duplicated in the corner); monitoring's voice and the call to your phone are drawn beside it,
   never as made-up hub or app screens. Facts: vivint.com (Smart Deter, Spotlight Pro, Smoke & CO, Smart Locks, monitoring pages). */
const ECO = 78, HOMET = 72, STAYT = 70;
const SENS = { stay:['window', 'glass'], away:['window', 'glass', 'motion'] };   // motion sensors only count in Away
const LINES = {
  burglary:'A monitoring specialist speaks through the Smart Hub: they tell you they see an alarm at your home and ask if everyone is okay.',
  fire:'A monitoring specialist speaks through the Smart Hub: they tell you they see a fire alarm at your home and ask if everyone is okay.' };
/* the monitoring center reaches out: first through the Smart Hub (two-way voice), then by calling your cell */
async function monitoring(kind, i){
  capStep(i, 'Vivint, through the Smart Hub', 'Within seconds a Vivint monitoring specialist talks to you through the Smart Hub’s two-way voice to make sure everyone is okay.');
  await atHub(); voiceEl.querySelector('b').textContent = LINES[kind]; voiceEl.classList.remove('off');
  const spk = P('hub').model.localToWorld(V(.0356, -.075, .03));   // the hub's speaker, along its bottom edge
  for(let n = 0; n < 5; n++){ wave(null, 0, { pos:spk, col:GREEN, size:.16, n:2, gap:.3, life:1.1, solid:true }); await wait(.75); }
  voiceEl.classList.add('off');   // (we stay at the hub: no corner copy of the screen we are looking at)
  capStep(i + 1, 'Calling your cell phone', 'Vivint also calls your phone, then your emergency contacts, so someone is reached even when you’re away from home.');
  callEl.classList.remove('off', 'live'); await wait(3.6); callEl.classList.add('off'); await wait(.35); }
/* outdoor cameras as siren extenders: the alarm sounds outside, from every camera */
async function sirenOut(keys, sec){ const n = Math.max(1, Math.round(sec/.5));
  for(let i = 0; i < n; i++){ const now = performance.now(); keys.forEach(k => { if(!P(k)) return; DT.alert[k] = now + 700; wave(k, 0, { size:3.2, n:2, gap:.18, life:1.1, depth:false }); }); await wait(.5); } }
/* a sensor arming: signal rings radiate from it */
const ping = (k, col = AMBER) => { const p = P(k); if(p) wave(null, 0, { pos:p.center.clone().addScaledVector(p.view || V(0, 0, 1), .03), col, size:.55, n:4, gap:.22, life:1.2, depth:false, solid:true }); };   // solid: reads on a light wall
/* the burning pan (fire.js, loaded on first use) and the smoke that reaches the detector */
let FIREMOD = null, FIRE = null;
async function fireFx(){ if(FIRE && FIRE.stopping) dropFire(); if(FIRE) return FIRE;   // a fire still fading from the last run is dropped, never relit (it would never be stopped)
  try { FIREMOD = FIREMOD || await import('./fire.js?v=' + (T.TOURV || 1)); } catch(e){ console.warn('fire.js', e); return null; }
  try { const det = (P('smokeco') || P('fire')).center;
    const fire = FIREMOD.mkStoveFire(THREE, { pan:V(-6.2, .995, -4.35), ceilingY:2.85, drift:V(1, 0, .35).normalize() });
    const haze = FIREMOD.mkHaze(THREE, { pos:V(det.x + .5, 2.55, det.z + .35), radius:1.8, ceilingY:2.8, room:new THREE.Box3(V(2.9, .15, -.4), V(9.8, 2.85, .7)) });
    scene.add(fire.group, haze.group);
    const st = now => { const a = fire.step(now), b = haze.step(now); if(FIRE && FIRE.stopping && !a && !b) dropFire(); };
    FIRE = { fire, haze, st, stopping:false }; perFrame.add(st); kick(); return FIRE; } catch(e){ console.warn('fire fx', e); return null; } }
function stopFire(){ if(!FIRE || FIRE.stopping) return; FIRE.stopping = true; try { FIRE.fire.stop(); FIRE.haze.stop(); } catch(e){ dropFire(); } }
function dropFire(){ const F = FIRE; if(!F) return; FIRE = null; perFrame.delete(F.st); scene.remove(F.fire.group, F.haze.group); try { F.fire.dispose(); F.haze.dispose(); } catch(e){} }
/* after any run: no card, call or alarm glow left on screen */
function cleanup(){ voiceEl.classList.add('off'); callEl.classList.add('off'); if(!M.alarm) redEl.classList.remove('on'); if(FIRE && !FIRE.stopping) stopFire(); }
const atHubNow = () => camera.position.distanceTo(P('hub').center) < 2.2;
/* the house as nobody-home left it: armed Away, lamp off, thermostat on eco (silently, before a Welcome Home) */
function awayState(){ if(M.arm === 'dis'){ M.arm = 'away'; paintArm(); HUBDO.home(); HUBDO.arm('away'); } if(M.lamp) LAMP.set(false, 0); if(M.th.sp !== ECO){ M.th.sp = ECO; M.th.mode = 'cool'; TH.paint(); HUBDO.therm(); } }
/* the house before a scene: what the automation is about to change starts in the other state, so every step visibly does something
   (garage open so it can close, door unlocked so it can lock). Snapped silently, hub screen kept in step. */
function stage(o){
  if('garage' in o && M.garageOpen !== o.garage){ M.garageOpen = o.garage; M.garage = o.garage ? 1 : 0; GAR.place(M.garage); }
  if('locked' in o && M.locked !== o.locked){ const t = parts('lock').turn; M.locked = o.locked; if(t) t.rotation.z = o.locked ? 0 : -Math.PI/2; }
  /* the hub's own state set directly: tapping its lock while armed would (rightly) count as a door opening and sound the alarm */
  if(EMU.w) try { EMU.w.eval(`(()=>{ const g=${M.garageOpen}, l=${M.locked}; if((S.garage==='open')!==g){ S.garage=g?'open':'closed'; const b=document.getElementById('gB'); if(b){ b.classList.remove('busy'); b.classList.toggle('on',g); const ic=b.querySelector('.ico'); if(ic) ic.innerHTML=g?ICX.garageO(44):ICX.garage(44); } const t=document.getElementById('gT'); if(t) t.textContent=g?'Open':'Closed'; }
    if(S.locks.front!==l){ S.locks.front=l; renderLocks(); } renderArm(); })()`); } catch(e){ console.warn('stage hub', e); }
  if('lamp' in o && M.lamp !== o.lamp) LAMP.set(o.lamp, 0);
  syncAct(); kick(); }
/* an illustration pinned beside a device on screen (not a device screen): icon + words, shown for a step */
const tagEl = el('div', { id:'dmTag', class:'off' }); document.body.appendChild(tagEl);
let tagK = null; const tagStep = () => { if(!tagK || !P(tagK)) return; const c = P(tagK).center.clone().project(camera); tagEl.style.left = ((c.x + 1)/2*innerWidth) + 'px'; tagEl.style.top = ((1 - c.y)/2*innerHeight) + 'px'; };
function pinTag(k, html){ if(!k){ tagEl.classList.add('off'); tagK = null; perFrame.delete(tagStep); return; } tagK = k; tagEl.innerHTML = html; tagStep(); perFrame.add(tagStep); tagEl.classList.remove('off'); kick(); }
function automation(name, o = {}){
  if(name === 'deter') return deterCar();
  if(name === 'deterBack') return deterBack();
  if(name === 'night') name = 'stay';
  if(name === 'away' || name === 'stay') return sequence(name, async () => {
    const away = name === 'away', SEN = SENS[name].filter(k => P(k));
    stage({ garage:true, locked:false, lamp:!away });
    caption('Automation', away ? 'Arm Away' : 'Arm Stay', ['shield', 'wifi', 'lock', 'garage', 'temp', 'bulb', 'eye'], false,
      away ? 'Arming Away: everyone has left, so the whole house goes on guard with one tap.' : 'Arming Stay: you’re home, so the doors and windows are guarded while you move freely inside.');
    capStep(0, away ? 'Armed Away' : 'Armed Stay', 'The Smart Hub arms. Its screen, copied in the corner, turns orange to show the system is armed.');
    M.arm = name; paintArm(); HUBDO.home(); HUBDO.arm(name); await wait(1.4);
    capStep(1, 'Sensors armed', away ? 'Away arms every sensor, including motion sensors, because no one should be walking around inside.' : 'Stay arms the door, window and glass-break sensors. Motion sensors stay off so you can move around the house.');
    for(const k of SEN){ await fly(SH.sensor(k), 1.1); ping(k); await wait(.95); }
    capStep(2, 'Front door locked', 'With a custom action, arming locks the doors too, so you never wonder whether you locked up.');
    HUBDO.lock(true); await fly(SH.lock()); await LOCK.set(true); await wait(.3);
    capStep(3, M.garageOpen ? 'Closing the garage' : 'Garage closed', M.garageOpen ? 'An open garage is an easy way in, so it closes itself.' : 'The garage is already shut. Left open, it would close itself now.');
    if(M.garageOpen){ const f = fly(SH.garage()); HUBDO.garage(false); await wait(.4); await Promise.all([f, GAR.set(false)]); } else { await fly(SH.garage()); await wait(.9); }
    const sp = away ? ECO : STAYT;
    capStep(4, away ? `Eco: set to ${sp}°` : `Comfort: set to ${sp}°`, away ? 'A custom action eases the thermostat off to save energy while no one is home.' : 'A custom action settles the thermostat at a comfortable temperature for the night.');
    await fly(SH.therm()); if(M.th.sp !== sp || M.th.mode !== 'cool'){ M.th.cur = Math.max(M.th.cur, 72); await TH.to(sp, 'cool'); HUBDO.therm(); await wait(.4); } else await wait(.9);
    capStep(5, away ? 'Lamp on' : 'Lamp off', away ? 'The Smart Plug turns a lamp on, so the house looks lived-in while you’re out.' : 'The Smart Plug switches the lamp off as the house settles in for the night.');
    await fly(SH.plug()); await LAMP.set(away, 1); await wait(.7);
    capStep(6, 'Smart Deter on', 'Smart Deter switches on with the alarm: every camera now warns off anyone who lingers with light and sound.');
    await fly(SH.home()); setDeter(DCAM, true); syncApp(); DCAM.forEach((k, i) => { DT.alert[k] = performance.now() + 900; wave(k, .15*i, { size:2.4, n:2, gap:.3, life:1.3, depth:false }); }); await wait(2.8);
    capDone(away ? 'Armed Away' : 'Armed Stay', away ? 'Locked, closed, armed and watched: all from one tap.' : 'Locked up and guarded, with you free to move around inside.'); await wait(1.2); await finale(); });
  if(name === 'welcome') return sequence('welcome', async () => {
    caption('Automation', 'Welcome Home', ['keys', 'unlock', 'shield', 'bulb', 'temp'], false, 'Coming home: one code at the door and the whole house gets ready for you.');
    awayState();
    const kp = o.from === 'keypad';
    if(kp){ capStep(0, 'Code at the Keypad', 'Everyone gets their own code, so the system knows exactly who just got home.'); capStep(1, 'Code accepted', 'The Keypad accepts the code and tells the Smart Hub to disarm.'); KP.paint(); await wait(.9); }
    else if(!o.typed){ capStep(0, 'Code at the door', 'Everyone gets their own lock code, so the system knows exactly who just got home.'); await fly(padPose('lock'));
      for(const d of CODE){ await wait(.42); pressKey((parts('lock').keys || []).find(m => digitOf(m) === d)); } await wait(.35); }
    if(!kp){ capStep(1, 'Door unlocked', 'The Smart Lock accepts the code and unlocks.'); await LOCK.set(false, .9); await wait(.4); }
    capStep(2, 'Smart Hub disarms', kp ? 'The Smart Hub switches from armed to disarmed the moment the code is accepted, and Smart Deter turns off with it.' : 'Because a valid code unlocked the door, the Smart Hub disarms itself. No racing to the panel before the alarm goes off.');
    await atHub(panelPose()); await wait(.5); M.arm = 'dis'; paintArm(); HUBDO.home(); HUBDO.arm('dis'); KP.paint(); await wait(.9); if(!kp) HUBDO.lock(false); await wait(1.9);   // disarm first, then the lock (the hub would call an unlocked door while armed an alarm)
    setDeter(DCAM, false); await offHub();
    capStep(3, 'Lamp on', 'The Smart Plug turns on a lamp, so you never walk into a dark house.'); await fly(SH.plug()); await LAMP.set(true, 1); await wait(.7);
    capStep(4, `Comfort ${HOMET}°`, 'The thermostat leaves eco mode and brings the house back to your comfort setting.');
    await fly(SH.therm()); M.th.cur = Math.max(M.th.cur, 75); await TH.to(HOMET, 'cool'); HUBDO.therm(); await wait(.6);
    capDone('Welcome home', kp ? 'Disarmed, lamp on and comfortable: all from one code.' : 'Unlocked, disarmed, lamp on and comfortable: all from one code.'); await wait(1.2); M.th.cur = HOMET; TH.paint(); await finale(); });
  if(name === 'disarm' || name === 'kpok') return sequence('disarm', async () => {
    caption('Security', name === 'kpok' ? 'Code accepted' : 'Disarmed', ['shield'], false, 'The system is disarmed, and Smart Deter turns off with it.');
    M.arm = 'dis'; paintArm(); HUBDO.arm('dis'); setDeter(DCAM, false); if(o.from === 'keypad'){ await wait(.6); } else { await fly(SH.home()); }
    await LOCK.flash(GREEN, 1); capDone('System disarmed'); await wait(.8); });
  if(name === 'smoke') return sequence('smoke', async () => {
    const src = o.src === 'fire' && P('fire') ? 'fire' : P('smokeco') ? 'smokeco' : 'fire';
    caption('Life safety', 'Fire on the stove', ['fire', 'bell', 'siren', 'temp', 'unlock', 'head', 'call'], true, 'A pan left on the stove catches fire. Smoke rises to the ceiling and starts to spread through the house.');
    capStep(0); const F = fireFx(); setFill(1.1, AMBER); await fly(SH.stove()); const fx = await F; if(fx) fx.fire.start(); await wait(4);
    capStep(1, src === 'fire' ? 'Smoke alarm heard' : 'Smoke detected', src === 'fire' ? 'The Smoke & CO Monitor listens for your existing smoke alarm. The moment it sounds, it tells the Smart Hub.' : 'The Smoke & CO Detector senses the smoke and sounds its own 85 dB siren.');
    if(fx) fx.haze.start(); setFill(1.4, RED); await fly(src === 'fire' ? SH.fireMon() : SH.smoke()); SMOKE.on(); if(P(src)) wave(src, 0, { pos:P(src).center.clone(), col:RED, size:.9, n:4, gap:.22, life:1.2 }); await wait(2.2);
    capStep(2, 'Smart Hub alarm', 'The Smart Hub sounds the alarm through the house and sends it to Vivint’s monitoring center right away. Smoke and CO sensors are on 24/7, armed or not.');
    M.alarm = true; HUBDO.alarm('Smoke detector alarm.'); paintArm(); await wait(2.6);
    capStep(3, 'HVAC off', 'The thermostat shuts heating and cooling off, so the system doesn’t blow smoke through the house or feed the fire.');
    M.th.mode = 'cool'; M.th.cur = Math.max(M.th.cur, M.th.sp + 3); TH.glow = 1; TH.paint(); await fly(SH.therm()); await wait(.7); await TH.to(M.th.sp, 'off'); HUBDO.therm();
    pinTag('therm', IC.fan + '<b>Heating &amp; cooling off</b><small>Fan stopped · no air moving smoke</small>'); await wait(2.4); pinTag(null);
    capStep(4, 'Front door unlocked', 'The doors unlock so your family can get out fast and firefighters can get straight in.');
    await fly(SH.lock()); await LOCK.set(false); await wait(.9);
    await monitoring('fire', 5);
    capDone('Help is on the way', 'If you need help or can’t be reached, Vivint sends the fire department to your home.'); await wait(1.6);
    stopFire(); SMOKE.off(); setFill(1.6); M.alarm = false; HUBDO.clearAlarm(); M.arm = 'dis'; paintArm(); await LOCK.set(true, .4); M.th.mode = 'cool'; M.th.cur = M.th.sp; TH.paint(); }, {});
  if(name === 'alarm') return sequence('alarm', async () => {
    caption('Security', 'Break-in', ['door', 'siren', 'spk', 'head', 'call'], true, 'The system is armed when the front door is forced open.');
    if(M.arm === 'dis'){ M.arm = 'away'; paintArm(); HUBDO.home(); HUBDO.arm('away'); }
    capStep(0, 'Front door opened', 'The system is armed Away. The door opens and no code is entered.');
    await fly(SH.door()); await LOCK.set(false, .3); await DOOR.swing(true, 1.5);
    capStep(1, 'Alarm', 'The Smart Hub sounds its siren and sends the alarm to Vivint’s monitoring center at once.');
    M.alarm = true; HUBDO.alarm('The front door was opened.'); paintArm(); redEl.classList.add('on'); await wait(2.2);
    capStep(2, 'Outdoor cameras sound the siren', 'Both Outdoor Camera Pros, including the one over the garage with the Spotlight Pro attached, double as siren extenders, so the alarm is loud outside too: the neighbors hear it and the intruder knows they’ve been caught.');
    await fly(SH.home()); await sirenOut(['ocp', 'ocspot'], 3.6);
    await monitoring('burglary', 3);
    capDone('Help is on the way', 'If you need help or can’t be reached, Vivint dispatches the police to your home.'); await wait(1.6);
    redEl.classList.remove('on'); M.alarm = false; HUBDO.clearAlarm(); M.arm = 'dis'; paintArm(); await DOOR.swing(false, 1.2); await LOCK.set(true, .4); }, {});
}
/* ------------------------------------------------------------------ Smart Deter (Doorbell Camera Pro, Outdoor Camera Pro, Spotlight Pro)
   Deter on: the camera's red light ring goes dark and an illustrative red cone sweeps the yard from it (the Vivint app's deter
   animation). A visitor: the rings blink, the cones lock on, the whistle sounds; the Spotlight Pro's beam follows the person, and
   lingering past the set time (2 / 5 / 10 / 15 s, remembered) makes the Spotlight Pro strobe and whistle again. Cones, beam, person and sound waves exist only while
   deter is on or a visitor plays, and are disposed after. */
const DCAM = ['dbcp', 'ocp', 'ocspot'], APPK = { dbcp:'door', ocp:'night', ocspot:'gen2' }, FROMAPP = { door:'dbcp', night:'ocp', gen2:'ocspot' };
M.deter = { dbcp:false, ocp:false, ocspot:false };
const LINGERS = [2, 5, 10, 15];   // owner: the Spotlight Pro strobes after someone lingers a couple of seconds (default 2 s)
const LINGER = { mem:2,
  get(){ try { const v = +localStorage.getItem('tourDeterLinger'); if(LINGERS.includes(v)) return v; } catch(e){} return this.mem; },
  next(){ const v = LINGERS[(LINGERS.indexOf(this.get()) + 1) % LINGERS.length]; this.mem = v; try { localStorage.setItem('tourDeterLinger', String(v)); } catch(e){} return v; } };
/* the whistle: primed on the tap that starts a visitor (iOS plays audio only after a gesture); silent fallback = the sound waves */
const WH = { a:null, ok:false,
  el(){ if(!this.a){ try { const a = new Audio('../oc/whistle.mp3'); a.preload = 'auto'; a.playsInline = true; this.a = a; } catch(e){ this.a = null; } } return this.a; },
  prime(){ const a = this.el(); if(!a || this.ok) return; try { a.muted = true; const p = a.play(); if(p) p.then(() => { if(!this.live){ a.pause(); a.currentTime = 0; } a.muted = false; this.ok = true; }).catch(() => { a.muted = false; }); } catch(e){} },
  play(){ if(SKIP.on) return; const a = this.el(); if(!a) return; try { this.live = true; a.muted = false; a.currentTime = 0; const p = a.play(); if(p) p.catch(() => {}); } catch(e){} } };
/* the light rings: each camera's own copy of its ring material (the Outdoor Camera Pro and Spotlight Pro share one otherwise) */
const RING = { m:{}, g:{},
  mats(k){ const a = [], g = P(k) && P(k).model; if(!g) return a; if(this.m[k] && this.g[k] === g) return this.m[k]; this.g[k] = g;
    if(g) g.traverse(o => { if(o.isMesh && o.userData.ring && !Array.isArray(o.material)){ const e0 = o.material.userData.ei0 ?? o.material.emissiveIntensity; o.material = o.material.clone(); o.material.userData.ei0 = e0; a.push(o.material); } });
    return (this.m[k] = a); },
  /* f = how lit the red ring is (0 dark .. 1 full). The doorbell's ring is a white light when Deter is off (f = 0): its red-orange map
     comes off and it glows soft white; it goes back to red the moment Deter is on or it blinks on a detection. */
  set(k, f){ for(const x of this.mats(k)){ const u = x.userData;
      if(k === 'dbcp'){ if(u.em0 === undefined){ u.em0 = x.emissive.getHex(); u.map0 = x.emissiveMap || null; }
        const white = f <= 0; if(u.white !== white){ u.white = white; x.emissive.setHex(white ? 0xffffff : u.em0); x.emissiveMap = white ? null : u.map0; x.needsUpdate = true; }
        const v = white ? .9 : u.ei0*f; if(x.emissiveIntensity !== v) x.emissiveIntensity = v; continue; }
      const v = u.ei0*f; if(x.emissiveIntensity !== v) x.emissiveIntensity = v; } } };
/* at rest every ring is dark: set once the models are in (and again if one is rebuilt) */
{ let n = 0; const iv = setInterval(() => { let ok = true; for(const k of DCAM){ if(P(k) && P(k).model){ if(!perFrame.has(dtStep)) RING.set(k, M.deter[k] ? 1 : 0); } else ok = false; } kick(); if(ok && ++n > 6) clearInterval(iv); else if(++n > 120) clearInterval(iv); }, 500); }
const GY = .055;                                                         // the yard's surface
const DCFG = { dbcp:{ reach:2.3, amp:.6, per:7.2, ph:0, yaw:.05 }, ocp:{ reach:4.4, amp:.5, per:8.6, ph:2.1, yaw:-.35 }, ocspot:{ reach:4.1, amp:.5, per:6.4, ph:4.2, yaw:.3 } };
const CONE_VS = `varying float vT; varying float vF; varying float vD;
void main(){ vT = position.z; vec4 mv = modelViewMatrix*vec4(position, 1.); vec3 n = normalize(normalMatrix*normal); vF = abs(dot(n, normalize(-mv.xyz))); vD = -mv.z; gl_Position = projectionMatrix*mv; }`;
const CONE_FS = `uniform vec3 uC; uniform float uO; varying float vT; varying float vF; varying float vD;
void main(){ float a = uO*pow(1. - vT, 1.35)*smoothstep(0., .07, vT)*(.28 + .72*vF*vF)*smoothstep(.35, 2., vD); gl_FragColor = vec4(uC, a); }`;
const DT = { cones:{}, beam:null, waves:[], person:null, alert:{}, track:null, aim:null, spotOn:false, lit:0, last:0, geo:null, pgeo:null, wgeo:null, tex:null, leds:null };
const tmpD = V(0, 0, 0), WARM = new THREE.Color(0xfff2dc);
function glowTex(){ const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function mkCone(col, half, op, gop){
  if(!DT.geo){ DT.geo = new THREE.ConeGeometry(1, 1, 28, 1, true); DT.geo.translate(0, -.5, 0); DT.geo.rotateX(-Math.PI/2);   // apex at the origin, base at z = 1, radius 1
    DT.pgeo = new THREE.PlaneGeometry(1, 1); DT.pgeo.rotateX(-Math.PI/2); DT.tex = glowTex(); }
  const mat = new THREE.ShaderMaterial({ uniforms:{ uC:{ value:new THREE.Color(col) }, uO:{ value:0 } }, vertexShader:CONE_VS, fragmentShader:CONE_FS,
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide });
  const piv = new THREE.Object3D(); piv.rotation.order = 'YXZ'; const m = new THREE.Mesh(DT.geo, mat); m.renderOrder = 3; m.frustumCulled = false; piv.add(m);
  const sm = new THREE.MeshBasicMaterial({ map:DT.tex, color:col, transparent:true, opacity:0, depthWrite:false, blending:THREE.AdditiveBlending, toneMapped:false });
  const spot = new THREE.Mesh(DT.pgeo, sm); spot.renderOrder = 2; spot.frustumCulled = false; piv.visible = spot.visible = false; scene.add(piv, spot);
  return { piv, m, mat, spot, sm, half, op, gop, yaw:0, pitch:.5, vis:0, A:null }; }
function dropCone(c){ scene.remove(c.piv, c.spot); c.mat.dispose(); c.sm.dispose(); }
/* point a cone from A along yaw / pitch (down); it reaches the ground (or maxLen), with a soft pool where its axis lands */
function placeCone(c, maxLen){ const A = c.A, sp = Math.max(Math.sin(c.pitch), .05), cp = Math.cos(c.pitch), drop = A.y - GY, full = drop/sp, L = Math.min(full, maxLen), r = Math.tan(c.half)*L;
  const on = c.vis > .001; if(c.piv.visible !== on){ c.piv.visible = c.spot.visible = on; } if(!on) return;
  c.piv.position.copy(A); c.piv.rotation.set(c.pitch, c.yaw, 0); c.m.scale.set(r, r, L);
  c.spot.position.set(A.x + Math.sin(c.yaw)*cp*L, GY + .02, A.z + Math.cos(c.yaw)*cp*L); c.spot.rotation.y = c.yaw; c.spot.scale.set(2.1*r, 1, Math.min(2.1*r/sp, 6*r));
  c.mat.uniforms.uO.value = c.op*c.vis; c.sm.opacity = (full <= maxLen + .01 ? c.gop : 0)*c.vis; }
function apexOf(k){ const p = P(k), g = p.model; g.updateMatrixWorld(true); const hp = g.userData.headPose;
  if(k === 'dbcp') return p.center.clone().add(V(0, .06, .04));         // lens at the top of the doorbell
  return hp ? g.localToWorld(hp.glass.clone()) : p.center.clone(); }
function ensureCone(k){ if(DT.cones[k] || !P(k)) return; if(k === 'ocspot' && T.SPL) T.SPL.prep(P(k).center);   /* its real light: ready the shaders before it is needed */ const c = mkCone(0xff2a1f, .27, .62, .5), cf = DCFG[k], v = P(k).view;
  c.A = apexOf(k); c.base = Math.atan2(v.x, v.z) + cf.yaw; c.p0 = Math.atan2(c.A.y - GY, cf.reach); c.yaw = c.base; c.pitch = c.p0; DT.cones[k] = c;
  if(renderer.compileAsync) renderer.compileAsync(c.piv, camera, scene).catch(() => {}); }
/* Spotlight Pro: five fixed light zones (left wing, three front columns, right wing; see prod/ocspot.js). Tracking = the lit zone hands off
   to whichever zone faces the person (as in Timeline 1.MOV); lingering = every zone strobes. DT.beam = { zones:[cone...], act } */
function ensureBeam(){ if(DT.beam || !P('ocspot')) return; const g = P('ocspot').model; g.updateMatrixWorld(true); const Z = g.userData.spotZones || [];
  const zones = Z.map(z => { const c = mkCone(0xfff0d2, .3, .55, .2); c.A = g.localToWorld(z.pos.clone()); const d = z.dir.clone().transformDirection(g.matrixWorld);
    c.yaw = c.y0 = Math.atan2(d.x, d.z); c.pitch = c.p0 = .42; c.z = z; c.e0 = z.die.emissive.getHex(); c.i0 = z.die.emissiveIntensity; return c; });
  const refl = [...new Set(Z.map(z => z.refl))].map(m => ({ m, e:m.emissive.getHex(), i:m.emissiveIntensity }));
  DT.beam = { zones, refl, act:-1, C:g.localToWorld(V(0, -.112, .068)), D:V(0, 0, 0) }; if(T.SPL){ T.SPL.prep(P('ocspot').center); T.SPL.n(zones.length); } }
/* sound waves: rings that open out from a whistling camera (also the visual when the audio can't play) */
/* o: col (hex), size (metres across at full spread), n (rings), gap (s between rings), life (s), pos (instead of a device) */
function wave(k, delay = 0, o = {}){ const p = k && P(k); if(!p && !o.pos) return;
  if(!DT.wgeo) DT.wgeo = new THREE.RingGeometry(.86, 1, 40);
  const at = o.pos ? o.pos.clone() : k === 'ocspot' ? (DT.cones.ocspot ? DT.cones.ocspot.A.clone() : p.center.clone()) : apexOf(k);
  for(let i = 0; i < (o.n || 3); i++){ const m = new THREE.Mesh(DT.wgeo, new THREE.MeshBasicMaterial({ color:o.col ?? 0xff3b30, transparent:true, opacity:0, depthWrite:false, depthTest:o.depth !== false, blending:o.solid ? THREE.NormalBlending : THREE.AdditiveBlending, toneMapped:false, side:THREE.DoubleSide }));
    m.renderOrder = 4; m.position.copy(at); m.visible = false; scene.add(m);
    DT.waves.push({ m, t0:performance.now() + delay*1000 + i*(o.gap ?? .26)*1000, size:o.size || 1, life:(o.life || 1.2)*1000 }); } runDeter(); }
/* someone was seen: rings blink, the whistle sounds, the app gets the event */
function detect(keys, msg){ const now = performance.now(); keys.forEach(k => { DT.alert[k] = now + 2800; wave(k); }); WH.play();
}   /* no app toast: the demo never shows app screens Vivint doesn't have */
/* the person the cameras see: a white illustrative silhouette (person.js, realistic proportions and gait), walked along a path.
   Falls back to the simple capsule figure if person.js can't load. */
let FIG = null; import('./person.js?v=' + (T.TOURV || 1)).then(m => { FIG = m.buildFigure; }).catch(e => console.warn('person.js', e));
function capsuleFigure(){ const mk = () => new THREE.MeshStandardMaterial({ color:0xf2f4f6, roughness:.7, emissive:0x8c96a0, emissiveIntensity:.5, transparent:true, opacity:0 });
  const m = mk(), geos = [], root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const mesh = (geo, x, y, z, par) => { geos.push(geo); const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); par.add(o); return o; };
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 3, 10);
  mesh(cap(.155, .34), 0, 1.19, 0, body).scale.set(1, 1, .68); mesh(new THREE.SphereGeometry(.1, 14, 10), 0, 1.6, .012, body);
  const limb = (x, y, r, l) => { const pv = new THREE.Group(); pv.position.set(x, y, 0); body.add(pv); mesh(cap(r, l), 0, -(l/2 + r), 0, pv); return pv; };
  const legs = [limb(-.085, .86, .066, .66), limb(.085, .86, .066, .66)], arms = [limb(-.215, 1.42, .05, .5), limb(.215, 1.42, .05, .5)];
  let rk = 0, fk = 0;
  return { root, chestY:1.05, aimY:.55,
    pose(ph, gait){ const s = gait ? Math.sin(ph)*Math.min(1.3, gait) : 0; legs[0].rotation.x = s*.5; legs[1].rotation.x = -s*.5; arms[0].rotation.x = -s*.42; arms[1].rotation.x = s*.42 - 1.2*rk; body.position.y = gait ? Math.abs(Math.cos(ph))*.028 : 0; body.rotation.x = fk*.15; },
    reach(k){ rk = k; }, flinch(k){ fk = k; },
    setOpacity(o){ m.opacity = o; m.depthWrite = o > .98; }, setLight(v){ m.emissiveIntensity = .5 + .6*v; },
    dispose(){ geos.forEach(g => g.dispose()); m.dispose(); } }; }
const VPATH = [V(.9, 0, 17.2), V(-.6, 0, 16.4), V(-1.3, 0, 15.0), V(-1.3, 0, 9.0), V(-1.3, 0, 5.95)];   // the foot of the front walk (in clear view, above the caption) to the front door
const VPATHS = { dbcp:VPATH,
  ocspot:[V(-13.2, 0, 21.2), V(-11.2, 0, 20.4), V(-9.4, 0, 19.3), V(-8.1, 0, 17.9), V(-7.45, 0, 16.4)],    // along the street, then up to the sedan's driver door
  ocp:[V(-5.5, 0, -10.6), V(-1.5, 0, -9.6), V(2.4, 0, -9.1), V(6.2, 0, -9.5), V(11.5, 0, -11.2)] };     // across the back lawn, through the camera's sweep
function mkPerson(path = VPATH){ let f = null; try { f = FIG ? FIG(THREE) : null; } catch(e){ console.warn('person', e); } if(!f) f = capsuleFigure();
  const g = f.root;
  const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal'), len = curve.getLength(), N = 40, hy = new Float32Array(N + 1);
  { const sh = []; scene.traverse(o => { if(o.isMesh && o.userData.shell) sh.push(o); }); const rc = new THREE.Raycaster(), dn = V(0, -1, 0), q = V(0, 0, 0);
    for(let i = 0; i <= N; i++){ curve.getPointAt(i/N, q); rc.set(q.set(q.x, 2.6, q.z), dn); const h = rc.intersectObjects(sh, false)[0]; hy[i] = h ? Math.min(.4, h.point.y) : GY; } }
  g.visible = false; scene.add(g);
  const pos = V(0, 0, 0), tan = V(0, 0, 0), chest = V(0, 0, 0), aim = V(0, 0, 0); let rotY = null, last = 0, gait = 1, backW = false, ph = 0, lastD = null;
  const groundAt = (u, out) => { curve.getPointAt(Math.min(1, Math.max(0, u)), out); const fi = Math.min(1, Math.max(0, u))*N, i = Math.min(N - 1, Math.floor(fi)); out.y = hy[i] + (hy[i + 1] - hy[i])*(fi - i); return out; };
  const P_ = {
    chest, aim, u:0, len,
    chestAt(u, out){ groundAt(u, out); out.y += f.chestY ?? 1.05; return out; },
    at(u, back, moving = true){ P_.u = u; backW = !!back; groundAt(u, pos); curve.getTangentAt(Math.min(1, Math.max(0, u)), tan); if(back) tan.negate(); g.position.copy(pos);
      const want = Math.atan2(tan.x, tan.z); if(rotY == null) rotY = want; let d = want - rotY; d = Math.atan2(Math.sin(d), Math.cos(d)); rotY += d*(SKIP.on ? 1 : .18); g.rotation.y = rotY;
      const now = clk(), dt = last ? Math.min(.1, (now - last)/1000) : 0; last = now;
      const dd = u*len, sl = (f.stepLength && f.stepLength(gait)) || .74; if(lastD != null) ph += Math.abs(dd - lastD)/sl*Math.PI; lastD = dd;   // phase from distance walked: the planted foot stays put
      f.pose(ph, moving ? gait : 0, dt);
      chest.copy(pos).y += f.chestY ?? 1.05; aim.copy(pos).y += f.aimY ?? .55; },
    walk(u0, u1, back, speed = 1.15){ gait = speed > 2 ? 1.7 : speed < .8 ? .7 : 1; return tween(Math.abs(u1 - u0)*len/speed, e => P_.at(u0 + (u1 - u0)*e, back), t => t).then(() => P_.at(u1, back, false)); },
    hold(sec){ return tween(sec, () => P_.at(P_.u, backW, false), t => t); },
    face(dir, sec = .5){ const r0 = rotY, r1 = Math.atan2(dir.x, dir.z); let d = r1 - r0; d = Math.atan2(Math.sin(d), Math.cos(d)); return tween(sec, e => { rotY = r0 + d*e; g.rotation.y = rotY; f.pose(0, 0, .016); }); },
    reach(k){ f.reach(k); P_.at(P_.u, backW, false); }, flinch(k){ f.flinch(k); P_.at(P_.u, backW, false); },
    fade(o){ g.visible = o > .002; f.setOpacity(o); },
    light(v){ f.setLight(v*.6); },   // lit by the spotlight, but never blown out to a flat white shape
    dispose(){ scene.remove(g); f.dispose(); } };
  P_.at(0); return P_; }
/* first point along a path that a camera's sweep covers */
function firstSeen(per, k, from = 0){ const q = V(0, 0, 0); for(let u = from; u <= 1; u += .01){ if(seesPt(k, per.chestAt(u, q))) return u; } return null; }
/* after an outdoor camera deters someone, the house reacts: a lamp on inside, the garage shut if it was open, the doors locked */
async function afterDeter(i){
  capStep(i, 'Lamp on inside', 'Smart Deter also sets off your automations: the Smart Plug turns on a lamp so the house looks like someone is up and home.');
  await fly(SH.plug()); await LAMP.set(true, 1); await wait(.9);
  capStep(i + 1, M.garageOpen ? 'Garage closing' : 'Garage already closed', M.garageOpen ? 'The garage was left open, so it closes itself: one less way in.' : 'The garage is already shut. Left open, it would close itself now.');
  if(M.garageOpen){ HUBDO.garage(false); const f = fly(SH.garage()); await wait(.5); await Promise.all([f, GAR.set(false)]); } else { await fly(SH.garage()); await wait(.9); }
  capStep(i + 2, 'Doors locked', 'The smart locks lock, so the house is sealed while someone is prowling outside.');
  HUBDO.lock(true); await fly(SH.lock()); await LOCK.set(true); await wait(.6); }
/* Driveway: someone walks up from the street toward the car. The Spotlight Pro's light follows them zone to zone; the moment they
   reach the car it whistles and strobes, and they run. */
function deterCar(){ if(MODE.run) return; spotOff(); WH.prime();
  return sequence('deter', async () => {
    stage({ garage:true, locked:false });
    const auto = DT.auto = !DCAM.some(k => M.deter[k]);
    caption('Smart Deter · Driveway', 'Watching the driveway', ['eye', 'person', 'bulb', 'siren', 'home', 'garage', 'lock'], false, 'Smart Deter is on: the Outdoor Camera Pro over the garage, with its Spotlight Pro light attached, watches the driveway for anyone who doesn’t belong.');
    if(M.lamp) LAMP.set(false, 0);
    const fl = fly(SH.drive()); await wait(.4); setDeter(auto ? DCAM : ['ocspot'], true); await fl; if(!SKIP.on) await wait(1.1);
    const per = DT.person = mkPerson(VPATHS.ocspot); runDeter();
    try {
      const u1 = firstSeen(per, 'ocspot', .08) ?? .25;
      await Promise.all([tween(.7, e => per.fade(e)), per.walk(0, u1)]);
      capStep(1, 'Person detected', 'The camera’s AI picks out a person, not a passing car or an animal, even in the dark.');
      DT.aim = per.aim; DT.track = per.chest; DT.spotOn = true; DT.alert.ocspot = performance.now() + 1400; runDeter();
      await per.walk(u1, Math.max(u1 + .1, .55));
      capStep(2, 'The spotlight follows them', 'The Spotlight Pro tracks the person and keeps its light on them as they move, so there’s nowhere to hide in the dark.');
      await per.walk(per.u, .9); await per.walk(.9, 1, false, .7);
      await tween(.55, e => per.reach(e));
      capStep(3, 'At the car: whistle + strobe', 'They linger at the car, so the Outdoor Camera Pro whistles and the Spotlight Pro strobes. A loud, bright warning, before anything is taken.');
      DT.strobe = performance.now() + 3000; detect(['ocspot'], 'Person detected near the car. Smart Deter whistle and strobe.');
      await tween(.3, e => { per.reach(1 - e); per.flinch(e); }); await wait(.8);
      await tween(.3, e => per.flinch(1 - e));
      await per.walk(1, .35, true, 3.2); await Promise.all([tween(.5, e => per.fade(1 - e)), per.walk(.35, .15, true, 3.2)]);
    } finally { DT.track = null; DT.aim = null; DT.spotOn = false; DT.strobe = 0; per.dispose(); DT.person = null; runDeter(); }
    await afterDeter(4);
    capDone('Prowler deterred', 'Seen, lit up, warned off, and the house locked up behind them.'); await wait(1.1);
    if(auto){ DT.auto = false; setDeter(DCAM, false); }
  }, { withHub:false }); }
/* Backyard: someone crosses the lawn. The Outdoor Camera Pro's red light locks on, it whistles, and they run off. */
function deterBack(){ if(MODE.run) return; spotOff(); WH.prime();
  return sequence('deter', async () => {
    stage({ garage:true, locked:false });
    const auto = DT.auto = !DCAM.some(k => M.deter[k]);
    caption('Smart Deter · Outdoor Camera Pro', 'Watching the backyard', ['eye', 'person', 'siren', 'home', 'garage', 'lock'], false, 'Smart Deter is on: the Outdoor Camera Pro watches the backyard and its red light sweeps the lawn.');
    if(M.lamp) LAMP.set(false, 0);
    const fl = fly(SH.yard()); await wait(.4); setDeter(auto ? DCAM : ['ocp'], true); await fl; if(!SKIP.on) await wait(1.1);
    const per = DT.person = mkPerson(aspect() < 1 ? VPATHS.ocp.slice(1) : VPATHS.ocp); runDeter();   // portrait frames are narrow: start where the lawn comes into view
    try {
      const u1 = firstSeen(per, 'ocp', .1) ?? .3;
      await Promise.all([tween(.7, e => per.fade(e)), per.walk(0, u1)]);
      capStep(1, 'Person detected', 'Its AI picks out a person, not swaying branches or the neighbor’s cat, and the camera locks on.');
      DT.track = per.chest; DT.alert.ocp = performance.now() + 1200; runDeter();
      await per.walk(u1, Math.min(.62, u1 + .2));
      capStep(2, 'Light ring + whistle', 'The light ring flashes and the camera whistles: a clear “you’ve been seen” before anything happens.');
      detect(['ocp'], 'Person detected in the Backyard. Smart Deter whistle sounded.');
      await tween(.3, e => per.flinch(e)); await wait(.7); await tween(.25, e => per.flinch(1 - e));
      const u = per.u; await per.walk(u, .9, false, 3); await Promise.all([tween(.5, e => per.fade(1 - e)), per.walk(.9, 1, false, 3)]);
    } finally { DT.track = null; per.dispose(); DT.person = null; runDeter(); }
    await afterDeter(3);
    capDone('Trespasser deterred', 'Caught on camera, warned off, and the house locked up.'); await wait(1.1);
    if(auto){ DT.auto = false; setDeter(DCAM, false); }
  }, { withHub:false }); }

/* one step for everything above; it removes itself (and frees the GPU objects) once nothing is on */
function dtStep(now){ const dt = Math.min(.05, (now - (DT.last || now))/1000); DT.last = now; const t = now/1000; let busy = false;
  const blink = .5 + .5*Math.sin(now/62);
  for(const k of DCAM){ const c = DT.cones[k], want = M.deter[k] && !(k === 'ocspot' && DT.spotOn) ? 1 : 0;   // the Spotlight Pro's own beam takes over from its red cone
    if(c){ c.vis += (want - c.vis)*Math.min(1, dt*(want ? 3 : 5)); if(Math.abs(want - c.vis) < .004) c.vis = want;
      const cf = DCFG[k]; let y, p, rate;
      let sees = false;   // a camera only locks on when the person is inside its own sweep (else its cone would cut through the house)
      if(DT.track && want){ tmpD.copy(DT.track).sub(c.A); y = Math.atan2(tmpD.x, tmpD.z); let d = y - c.base; d = Math.atan2(Math.sin(d), Math.cos(d));
        sees = Math.abs(d) <= Math.max(cf.amp*1.35, .45); if(sees){ y = c.base + d; p = Math.atan2(-tmpD.y, Math.hypot(tmpD.x, tmpD.z)); rate = 8; } }
      if(sees){}
      else { y = c.base + (reduce ? 0 : cf.amp*Math.sin(t*2*Math.PI/cf.per + cf.ph)); p = c.p0; rate = 2.2; }
      const s = SKIP.on ? 1 : 1 - Math.exp(-dt*rate); c.yaw += (y - c.yaw)*s; c.pitch += (p - c.pitch)*s;
      placeCone(c, sees ? c.A.distanceTo(DT.track) + .45 : k === 'dbcp' ? 6 : 9);   // locked on: the cone ends on the person
      if(c.vis > 0 || want) busy = true; else if(!M.deter[k]){ dropCone(c); delete DT.cones[k]; } }
    const al = DT.alert[k] > now; if(al) busy = true;
    RING.set(k, al ? Math.max(.02, blink) : M.deter[k] ? 1 : 0); }   // the red ring is dark unless Deter is on (it blinks on a detection)
  if(DT.spotOn && !DT.beam) ensureBeam();
  const b = DT.beam; if(b){
    const strobe = DT.strobe > now, sf = strobe ? (Math.floor(now/(reduce ? 250 : 83)) % 2 ? 1 : .04) : 1;   // 6 flashes a second (2 with reduced motion)
    if(DT.spotOn && DT.man > 0) b.act = -1;
    else if(DT.spotOn && DT.aim){ tmpD.copy(DT.aim).sub(b.C); const ya = Math.atan2(tmpD.x, tmpD.z); let best = -1, bd = 9;
      b.zones.forEach((c, i) => { let d = ya - c.y0; d = Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) - (i === b.act ? .12 : 0); if(d < bd){ bd = d; best = i; } });   // a little hysteresis
      b.act = best; } else b.act = -1;
    let any = false, lit = 0; const rk = 1 - Math.exp(-dt*(SKIP.on ? 60 : 9));
    b.zones.forEach((c, i) => { const want = DT.spotOn ? (strobe || DT.all ? 1 : DT.man > 0 ? (i < DT.man ? 1 : 0) : i === b.act ? 1 : 0) : 0; c.vis += (want - c.vis)*rk; if(Math.abs(want - c.vis) < .004) c.vis = want;
      const trk = i === b.act && DT.aim && !strobe; let ty = c.y0, tp = c.p0;   // the zone that has the visitor swings its beam onto them
      if(trk){ tmpD.copy(DT.aim).sub(c.A); ty = Math.atan2(tmpD.x, tmpD.z); tp = Math.atan2(c.A.y - GY, Math.hypot(tmpD.x, tmpD.z)); }
      { let dy = ty - c.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); const s = SKIP.on ? 1 : 1 - Math.exp(-dt*6); c.yaw += dy*s; c.pitch += (tp - c.pitch)*s; }
      placeCone(c, trk ? c.A.distanceTo(DT.aim) + .3 : 7); const v = c.vis*sf; c.mat.uniforms.uO.value = c.op*v; c.sm.opacity *= sf;
      if(i === b.act && DT.aim && !strobe && c.vis > .001){ c.spot.position.set(DT.aim.x, GY + .02, DT.aim.z); c.spot.scale.set(1.9, 1, 1.9); c.sm.opacity = c.gop*c.vis; }   // pool at the visitor's feet
      if(T.SPL){ const D = b.D, cp = Math.cos(c.pitch);   // the real light on the house, the drive and the car (follows the visitor's pool when tracking)
        D.set(Math.sin(c.yaw)*cp, -Math.sin(c.pitch), Math.cos(c.yaw)*cp); T.SPL.set(i, c.A, D, (trk ? 15 : 10)*v); }
      if(c.z.glow) c.z.glow(v); const m = c.z.die; if(v > .002){ m.emissive.copy(WARM); m.emissiveIntensity = 1 + 5*v; } else { m.emissive.setHex(c.e0); m.emissiveIntensity = c.i0; }
      lit = Math.max(lit, v); if(c.vis > 0 || want) any = true; });
    b.refl.forEach(({ m, e, i }) => { if(lit > .002){ m.emissive.copy(WARM); m.emissiveIntensity = .45*lit; } else { m.emissive.setHex(e); m.emissiveIntensity = i; } });
    if(DT.person) DT.person.light(lit);
    if(any) busy = true; else { b.zones.forEach(c => { if(c.z.glow) c.z.glow(0); c.z.die.emissive.setHex(c.e0); c.z.die.emissiveIntensity = c.i0; dropCone(c); }); DT.beam = null; if(T.SPL) T.SPL.off(); } }
  for(let i = DT.waves.length - 1; i >= 0; i--){ const w = DT.waves[i], e = (now - w.t0)/w.life;
    if(e >= 1){ scene.remove(w.m); w.m.material.dispose(); DT.waves.splice(i, 1); continue; } busy = true; if(e < 0) continue;
    w.m.visible = true; w.m.quaternion.copy(camera.quaternion); w.m.scale.setScalar(w.size*(.08 + .85*e)); w.m.material.opacity = .9*Math.pow(1 - e, 1.6); }
  if(DT.person) busy = true;
  if(!busy) stopDeter(); }
/* does this camera's sweep cover a point? (the backyard camera never reports someone at the front door) */
function seesPt(k, pt){ const c = DT.cones[k]; if(!c || !pt) return false; const dx = pt.x - c.A.x, dz = pt.z - c.A.z; let d = Math.atan2(dx, dz) - c.base; d = Math.atan2(Math.sin(d), Math.cos(d));
  return Math.abs(d) <= Math.max(DCFG[k].amp*1.35, .45) && Math.hypot(dx, dz) < 14; }
/* the Spotlight Pro's own button: its light zones come on one at a time, left to right, then all strobe as in Deter (ring blinking
   red, the whistle), then they stay on until the button is tapped again or the product is left */
const SPOT = { on:false, run:0 };
function spotOff(){ SPOT.run++; if(!SPOT.on) return; SPOT.on = false; DT.spotOn = false; DT.all = false; DT.man = 0; DT.strobe = 0; runDeter(); syncAct(); }
async function spotShow(){ if(MODE.run) return; if(SPOT.on) return spotOff();
  const id = ++SPOT.run, live = () => SPOT.run === id && SPOT.on; SPOT.on = true; WH.prime(); syncAct();
  DT.all = false; DT.man = 1; DT.spotOn = true; runDeter();
  const n = ((P('ocspot') && P('ocspot').model.userData.spotZones) || []).length || 5;
  for(let i = 1; i <= n && live(); i++){ DT.man = i; runDeter(); await wait(reduce ? .25 : .5); }
  if(!live()) return; DT.all = true; DT.man = 0; await wait(.6); if(!live()) return;
  DT.strobe = performance.now() + 2600; detect(['ocspot']); await wait(2.6); if(live()) DT.strobe = 0; }
new MutationObserver(() => { if(SPOT.on && !(document.body.classList.contains('focus') && document.body.dataset.fk === 'ocspot')) spotOff(); }).observe(document.body, { attributes:true, attributeFilter:['class', 'data-fk'] });
function runDeter(){ if(!perFrame.has(dtStep)){ DT.last = 0; perFrame.add(dtStep); } kick(); }
function stopDeter(){ perFrame.delete(dtStep); DCAM.forEach(k => RING.set(k, M.deter[k] ? 1 : 0));
  if(!Object.keys(DT.cones).length && !DT.beam && !DT.waves.length){ [DT.geo, DT.pgeo, DT.wgeo, DT.tex].forEach(x => x && x.dispose()); DT.geo = DT.pgeo = DT.wgeo = DT.tex = null; } }
function setDeter(keys, on){ keys.forEach(k => { if(!(k in M.deter)) return; M.deter[k] = !!on; if(on) ensureCone(k); }); runDeter(); syncAct(); }
/* "Simulate visitor": someone walks up to the door at night, gets seen, lit and whistled at, lingers, gets whistled at again, leaves */
function visitor(){ if(MODE.run) return; spotOff(); WH.prime();
  return sequence('deter', async () => {
    const auto = DT.auto = !DCAM.some(k => M.deter[k]), cams = () => DCAM.filter(k => M.deter[k]);
    const lamp = M.lampAuto;
    caption('Smart Deter · Doorbell', 'Watching the front yard', ['eye', 'person', 'bulb', 'clock', 'spk', ...(lamp ? ['home'] : [])], false, 'Smart Deter is on: the cameras out front watch for anyone coming up to the house.'); capStep(0);
    const f = fly(SH.front()); if(auto){ await wait(.5); setDeter(DCAM, true); } await f; if(!SKIP.on) await wait(1.2);
    const per = DT.person = mkPerson(); runDeter();
    try {
      await Promise.all([tween(.7, e => per.fade(e)), per.walk(0, .17)]);
      DT.track = per.chest; capStep(1, 'Person detected · Whistle', 'A person is spotted walking up. The light ring flashes and the camera whistles.'); detect(cams().filter(k => seesPt(k, per.chest)), 'Person detected at the Front Door. Deter whistle sounded.' + (lamp ? ' Floor lamp turned on.' : '')); if(lamp) LAMP.set(true, 1);
      await per.walk(.17, .32); DT.aim = per.aim; DT.spotOn = true; capStep(2, 'Spotlight follows', 'The Spotlight Pro on the garage camera follows them up the walk with its light.');
      await per.walk(.32, 1); per.at(1, false, false);
      const n = LINGER.get(); for(let i = n; i > 0; i--){ capStep(3, `Lingering · ${i}s`, 'They hang around the door instead of leaving. Smart Deter counts how long they linger.'); await wait(1); }
      capStep(4, 'Strobe · Whistle', 'Lingering too long makes the Spotlight Pro strobe and the cameras whistle again: time to go.'); DT.strobe = performance.now() + 2600; detect([...new Set(['ocspot', ...cams().filter(k => seesPt(k, per.chest))])], `Person lingering over ${n}s. Spotlight Pro strobed.`); await wait(2.6); DT.strobe = 0;
      await per.walk(1, .1, true); await Promise.all([tween(.6, e => per.fade(1 - e)), per.walk(.1, 0, true)]);
    } finally { DT.track = null; DT.aim = null; DT.spotOn = false; DT.strobe = 0; per.dispose(); DT.person = null; runDeter(); }
    if(lamp){ capStep(5, 'Automation · Lamp on', 'The Smart Plug turns on a lamp inside, so it looks like someone is home and awake.'); await fly(SH.plug()); if(!M.lamp) await LAMP.set(true, 1); await wait(1.6); }
    capDone('Visitor deterred', 'Seen, lit up and warned off before they ever touched the door.'); await wait(1);
    if(auto){ DT.auto = false; setDeter(DCAM, false); }
  }, { withHub:false }); }
/* scenes menu */
$('#dmScB').addEventListener('click', e => { e.stopPropagation(); if(MODE.run) return; scenesEl.classList.toggle('off'); $('#dmScB').classList.toggle('on', !scenesEl.classList.contains('off')); });
scenesEl.addEventListener('click', e => { const b = e.target.closest('[data-sc]'); if(!b) return; scenesEl.classList.add('off'); $('#dmScB').classList.remove('on');
  if(MODE.kind && MODE.kind !== 'panel') leaveModeQuiet(); automation(b.dataset.sc); });
addEventListener('pointerdown', e => { if(!scenesEl.classList.contains('off') && !e.target.closest('#dmScenes,#dmScB')){ scenesEl.classList.add('off'); $('#dmScB').classList.remove('on'); } }, true);
$('#dmHubB').addEventListener('click', () => { if(MODE.run) return; if(MODE.kind === 'panel') return leaveMode(); if(MODE.kind) leaveModeQuiet(); enterPanel(); });
$('#dmAppB').addEventListener('click', () => { if(MODE.run) return; if(MODE.kind === 'app') return leaveMode(); if(MODE.kind) leaveModeQuiet(); enterApp(); });
function leaveModeQuiet(){ clearTimeout(padT); padT = 0; hubEl.classList.remove('live'); appEl.classList.remove('live'); MODE.kind = null; MODE.lockCam = false; padEl.hidden = true; doneB.hidden = true; hudOn(); }
alarmB.addEventListener('click', () => { if(MODE.run) return; automation('alarm'); });
function hudOn(){ alarmB.hidden = MODE.kind !== 'panel'; $('#dmHubB').classList.toggle('on', MODE.kind === 'panel'); $('#dmAppB').classList.toggle('on', MODE.kind === 'app'); }
addEventListener('keydown', e => { if(e.key === 'Escape'){ if(MODE.run) skip(); else if(MODE.kind) leaveMode(); } });
addEventListener('resize', () => { if((MODE.kind === 'panel' || MODE.kind === 'app') && !MODE.run){ const p = MODE.kind === 'app' ? appPose() : panelPose(); camera.position.copy(p.pos); controls.target.copy(p.target); camera.lookAt(p.target); kick(); }
  if(appEl.classList.contains('pip')) appEl.style.transform = appPip();
  if(mirEl.classList.contains('vis')){ MIR.fit(); mirEl.style.transform = pipMatrix(); } });

/* ------------------------------------------------------------------ boot */
DOOR.init(); GAR.init(); TH.paint(); paintArm(); syncAct();
window.__demo = { MIR, LAMP, DT, setDeter, visitor, LINGER, WH, RING, stats:() => ({ anims:anims.size, perFrame:perFrame.size, raf }), M, MODE, EMU, APP, automation, device, enterPanel, enterApp, appMatrix, appPip, enterPad, leaveMode, skip, GAR, DOOR, TH, LOCK, padKey, PAD, parts, SH, fly, pipMatrix, dockMatrix };
