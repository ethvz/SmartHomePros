# EXR lightmap -> sRGB webp + {k} scale: blender -b -P post.py -- --in X.exr --out X.webp [--sigma 1.4]
# Runs in Blender (numpy; no scipy needed), writes a PNG, then the system python3 (Pillow) converts it to webp.
import bpy, numpy as np, sys, json, os, subprocess
src = sys.argv[sys.argv.index('--in')+1]; out = sys.argv[sys.argv.index('--out')+1]
im = bpy.data.images.load(src); W,H = im.size
a = np.array(im.pixels[:], dtype=np.float32).reshape(H,W,4)[:,:,:3]          # bottom row first (Blender order)
cov = a.max(axis=2) > 1e-6; cov0 = cov.copy()      # cov0: the texels the bake lit itself (brightness is judged on these only)
SIG = float(sys.argv[sys.argv.index('--sigma')+1]) if '--sigma' in sys.argv else 1.2
def gblur(x, s):
    r = max(1, int(3*s)); k = np.exp(-.5*(np.arange(-r, r+1)/s)**2); k /= k.sum()
    for ax in (0, 1):
        p = np.pad(x, [(r, r) if i == ax else (0, 0) for i in range(x.ndim)], mode='edge'); acc = np.zeros_like(x)
        for i, w in enumerate(k): acc += w * np.take(p, range(i, i + x.shape[ax]), axis=ax)
        x = acc
    return x
def denoise(x):   # Intel Open Image Denoise through the compositor; the gaps between islands are filled first so seams stay clean
    m = cov.astype(np.float32); f = x.copy()
    for s in (2, 6, 18):
        den = gblur(m, s); fill = np.stack([gblur(x[:,:,c]*m, s) for c in range(3)], 2)/(den[:,:,None] + 1e-6)
        f = np.where((m > 0)[:,:,None] | (den[:,:,None] < 1e-3), f, np.where((f.max(axis=2) > 1e-6)[:,:,None], f, fill))
    tmp = bpy.data.images.new('dn_in', W, H, alpha=False, float_buffer=True); tmp.pixels[:] = np.concatenate([f, np.ones((H,W,1),np.float32)],2).ravel()
    sc = bpy.context.scene; sc.render.resolution_x = W; sc.render.resolution_y = H; sc.render.resolution_percentage = 100; sc.render.engine = 'BLENDER_WORKBENCH'
    ng = bpy.data.node_groups.new('dn', 'CompositorNodeTree'); sc.compositing_node_group = ng
    i = ng.nodes.new('CompositorNodeImage'); i.image = tmp; d = ng.nodes.new('CompositorNodeDenoise'); ng.links.new(i.outputs[0], d.inputs[0])
    ids = src[:-4] + '_id.npy'
    if os.path.exists(ids):   # tell the denoiser where each surface ends (every island gets its own flat colour and direction)
        M = np.load(ids); rs = np.random.RandomState(3); n = M.max() + 1; al = rs.uniform(.15, .95, (n, 3)).astype(np.float32); al[0] = 0; nr = rs.normal(size=(n, 3)); nr = (nr/np.linalg.norm(nr, axis=1)[:, None]).astype(np.float32); nr[0] = 0
        for nm, t in (('Albedo', al), ('Normal', nr)):
            g = bpy.data.images.new('g' + nm, W, H, alpha=False, float_buffer=True, is_data=True); g.pixels[:] = np.concatenate([t[M], np.ones((H,W,1),np.float32)],2).ravel(); q = ng.nodes.new('CompositorNodeImage'); q.image = g; ng.links.new(q.outputs[0], d.inputs[nm])
        print('GUIDED', n)
    o = ng.nodes.new('NodeGroupOutput'); ng.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor'); ng.links.new(d.outputs[0], o.inputs[0])
    sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '32'
    tp = out[:-5] + '.dn.exr'; sc.render.filepath = tp; bpy.ops.render.render(write_still=True)
    r = bpy.data.images.load(tp); y = np.array(r.pixels[:], dtype=np.float32).reshape(H,W,4)[:,:,:3]; os.remove(tp)
    return np.where(cov[:,:,None], np.maximum(y, 0), x)
def unhide(x):   # texels covered by a board or a cabinet lying on the surface are pitch black and leaked a dirty line along its edge: refill them, and the texel beside them, from the lit side
    l = x.max(axis=2); m = cov.astype(np.float32); hid = cov & (l < .025*gblur(l*m, 5)/(gblur(m, 5) + 1e-6))
    g = hid.copy()
    for ax in (0, 1):
        for d in (-1, 1): g |= np.roll(hid, d, ax)
    op, ids = src[:-4] + '_open.exr', src[:-4] + '_id.npy'
    if os.path.exists(op) and os.path.exists(ids):   # hidden.py says exactly which texels a board covers (even partly): refill those, each only from its own surface
        im2 = bpy.data.images.load(op); q = np.array(im2.pixels[:], dtype=np.float32).reshape(H,W,4)[:,:,0]; M = np.load(ids); g = (M > 0) & (g | (q < .9) | ~cov); n0 = int(g.sum())      # fully covered texels are pure black, so they are not in cov; the packer's free border is filled the same way
        f = x.copy(); good = cov & ~g; todo = np.flatnonzero(g); F = f.reshape(-1, 3); ok = good.ravel().copy(); m = M.ravel(); N = m.size
        for it in range(160):      # grow inward one texel at a time from the lit side
            if not len(todo): break
            acc = np.zeros((len(todo), 3), np.float32); w = np.zeros(len(todo), np.float32)
            for d, wt in ((1, 1), (-1, 1), (W, 1), (-W, 1), (W+1, .7), (W-1, .7), (-W+1, .7), (-W-1, .7)):
                j = np.clip(todo + d, 0, N - 1); u = (ok[j] & (m[j] == m[todo])).astype(np.float32)*wt; acc += F[j]*u[:, None]; w += u
            t = w > 0
            if not t.any(): break
            F[todo[t]] = acc[t]/w[t][:, None]; ok[todo[t]] = True; cov.ravel()[todo[t]] = True; todo = todo[~t]
        print('COVERED', n0, 'left dark (whole surface hidden)', len(todo)); return f
    ok = (cov & ~g).astype(np.float32); f = x.copy(); todo = g & cov
    for s in (1, 2.5, 6):
        w = gblur(ok, s); fill = np.stack([gblur(x[:,:,c]*ok, s) for c in range(3)], 2)/(w[:,:,None] + 1e-9); t = todo & (w > .02); f[t] = fill[t]; todo &= ~t
    print('UNHID', int(hid.sum())); return f
a = unhide(a)
if '--nodn' not in sys.argv: a = denoise(a)
def strips(x):   # narrow boards (trim, casings, slats, legs) are only a few texels wide, too few for the denoiser: smooth each along its own length
    ids = src[:-4] + '_id.npy'
    if not os.path.exists(ids): return x
    M = np.load(ids); n = M.max() + 1; yy, xx = np.nonzero(M); v = M[yy, xx]; y0 = np.full(n, 10**6); x0 = y0.copy(); y1 = np.full(n, -1); x1 = y1.copy()
    np.minimum.at(y0, v, yy); np.maximum.at(y1, v, yy); np.minimum.at(x0, v, xx); np.maximum.at(x1, v, xx); c = 0; K = {}
    for i in range(1, n):
        h, w = y1[i] - y0[i] + 1 - 4, x1[i] - x0[i] + 1 - 4          # the packer keeps 2 texels free all round
        if h < 1 or h > 14 or w < 6 or w < 2*h: continue
        ys, xs = slice(y0[i] + 2, y1[i] - 1), slice(x0[i] + 2, x1[i] - 1); q = x[ys, xs]; l = q.max(axis=2); ok = (l > .12*np.median(l)).astype(np.float32); s = min(9., w/5)
        r = int(2.5*s) + 1; key = (w, round(s, 1))
        if key not in K: d = np.arange(w)[:, None] - np.arange(w)[None]; K[key] = np.exp(-.5*(d/s)**2).astype(np.float32)
        G = K[key]; d = np.arange(h)[:, None] - np.arange(h)[None]; V = np.exp(-.5*(d/.9)**2).astype(np.float32); wt = V @ ok @ G + 1e-9
        x[ys, xs] = np.stack([V @ (q[:,:,k]*ok) @ G / wt for k in range(3)], 2); c += 1
        for t in (1, 2):      # and carry the clean edge out over the gap, so no dark rim is picked up when the texture is filtered
            x[y0[i] + 2 - t, xs] = x[y0[i] + 2, xs]; x[y1[i] - 2 + t, xs] = x[y1[i] - 2, xs]
        x[y0[i]:y1[i] + 1, x0[i]:x0[i] + 2] = x[y0[i]:y1[i] + 1, x0[i] + 2:x0[i] + 3]; x[y0[i]:y1[i] + 1, x1[i] - 1:x1[i] + 1] = x[y0[i]:y1[i] + 1, x1[i] - 2:x1[i] - 1]
        cov[y0[i]:y1[i] + 1, x0[i]:x1[i] + 1] = True
    print('STRIPS', c); return x
if SIG > 0:   # light denoise: blur inside covered texels only (normalised), so islands don't pick up the black gaps
    m = cov.astype(np.float32); den = gblur(m, SIG) + 1e-6
    b = np.stack([gblur(a[:,:,c]*m, SIG)/den for c in range(3)], 2)
    a = np.where(cov[:,:,None], b, a)
def calm(x):   # walls, doors, floors, ceilings: the denoiser leaves faint smoky mottling on them. Average each texel with the ones around it that are nearly as bright (real shadows
    # differ by far more, so their edges stay), and let the light's colour change only slowly. Each surface by itself.
    ids = src[:-4] + '_id.npy'
    if not os.path.exists(ids): return x
    M = np.load(ids); n = M.max() + 1; yy, xx = np.nonzero(M); v = M[yy, xx]; y0 = np.full(n, 10**6); x0 = y0.copy(); y1 = np.full(n, -1); x1 = y1.copy(); c = 0
    np.minimum.at(y0, v, yy); np.maximum.at(y1, v, yy); np.minimum.at(x0, v, xx); np.maximum.at(x1, v, xx)
    for i in range(1, n):
        h, w = y1[i] - y0[i] - 3, x1[i] - x0[i] - 3          # (2 texels free all round)
        if min(h, w) < 18 or h*w < 900: continue
        sl = (slice(y0[i] + 2, y1[i] - 1), slice(x0[i] + 2, x1[i] - 1)); q = x[sl].copy(); lum = q @ np.array([.3, .59, .11], np.float32)
        if np.median(lum) < 1e-5: continue
        floor = .02*np.percentile(lum, 90) + 1e-6; R = min(11, min(h, w)//3); S2 = 2*(R/2.2)**2
        for sg in (.075, .05):
            L = np.log(lum + floor); num = np.zeros_like(lum); den = np.zeros_like(lum); P = np.pad(L, R, mode='reflect'); Q = np.pad(lum, R, mode='reflect')
            for dy in range(-R, R + 1):
                for dx in range(-R, R + 1):
                    if dy*dy + dx*dx > R*R: continue
                    wn = (slice(R + dy, R + dy + h), slice(R + dx, R + dx + w)); g = np.exp(-(P[wn] - L)**2/(2*sg*sg))*np.exp(-(dy*dy + dx*dx)/S2); num += g*Q[wn]; den += g
            lum = num/den
        s = min(8., min(h, w)/6); l0 = gblur(q @ np.array([.3, .59, .11], np.float32), s) + 1e-9; ch = np.stack([gblur(q[:, :, k], s)/l0 for k in range(3)], 2); x[sl] = (ch*lum[:, :, None]).astype(np.float32); c += 1
        for t in (1, 2):      # the clean edge goes out over the gap
            x[y0[i] + 2 - t, sl[1]] = x[y0[i] + 2, sl[1]]; x[y1[i] - 2 + t, sl[1]] = x[y1[i] - 2, sl[1]]
        x[y0[i]:y1[i] + 1, x0[i]:x0[i] + 2] = x[y0[i]:y1[i] + 1, x0[i] + 2:x0[i] + 3]; x[y0[i]:y1[i] + 1, x1[i] - 1:x1[i] + 1] = x[y0[i]:y1[i] + 1, x1[i] - 2:x1[i] - 1]
    print('CALM', c); return x
if '--calm' in sys.argv: a = calm(a)
if '--wb' in sys.argv:   # the eye adapts to lamp light: take part of the orange cast out, evenly over the whole atlas (0 = none, 1 = neutral)
    wb = float(sys.argv[sys.argv.index('--wb')+1]); lit = cov0 & (a.max(axis=2) > np.median(a.max(axis=2)[cov0])); c = a[lit].mean(axis=0); a = a*((c.mean()/c)**wb).astype(np.float32); print('WB', c, (c.mean()/c)**wb)
a = strips(a)
PCT = float(sys.argv[sys.argv.index('--pct')+1]) if '--pct' in sys.argv else 99.7   # lower = brighter (the brightest texels clip)
k = float(np.percentile(a.max(axis=2)[cov0], PCT)) if cov0.any() else 1
print('coverage', cov.mean(), 'k', k, 'median', float(np.median(a[cov])))
v = np.clip(a/k, 0, 1)
srgb = np.where(v <= .0031308, v*12.92, 1.055*np.power(v, 1/2.4) - .055)
o = bpy.data.images.new('o', W, H, alpha=False); o.colorspace_settings.name = 'Non-Color'
o.pixels[:] = np.concatenate([srgb, np.ones((H,W,1), np.float32)], 2).ravel()
png = out[:-5] + '.png'; o.filepath_raw = png; o.file_format = 'PNG'; o.save()
subprocess.run(['python3', '-c', 'import sys;from PIL import Image;Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2],quality=92,method=6)', png, out], check=True)
json.dump({'k':k}, open(out[:-5] + '.json','w'))
