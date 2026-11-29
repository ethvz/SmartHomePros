# EXR lightmap -> sRGB webp + {k} scale: blender -b -P post.py -- --in X.exr --out X.webp [--sigma 1.4]
# Runs in Blender (numpy; no scipy needed), writes a PNG, then the system python3 (Pillow) converts it to webp.
import bpy, numpy as np, sys, json, os, subprocess
src = sys.argv[sys.argv.index('--in')+1]; out = sys.argv[sys.argv.index('--out')+1]
im = bpy.data.images.load(src); W,H = im.size
a = np.array(im.pixels[:], dtype=np.float32).reshape(H,W,4)[:,:,:3]          # bottom row first (Blender order)
cov = a.max(axis=2) > 1e-6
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
    o = ng.nodes.new('NodeGroupOutput'); ng.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor'); ng.links.new(d.outputs[0], o.inputs[0])
    sc.render.image_settings.file_format = 'OPEN_EXR'; sc.render.image_settings.color_depth = '32'
    tp = out[:-5] + '.dn.exr'; sc.render.filepath = tp; bpy.ops.render.render(write_still=True)
    r = bpy.data.images.load(tp); y = np.array(r.pixels[:], dtype=np.float32).reshape(H,W,4)[:,:,:3]; os.remove(tp)
    return np.where(cov[:,:,None], np.maximum(y, 0), x)
if '--nodn' not in sys.argv: a = denoise(a)
if SIG > 0:   # light denoise: blur inside covered texels only (normalised), so islands don't pick up the black gaps
    m = cov.astype(np.float32); den = gblur(m, SIG) + 1e-6
    b = np.stack([gblur(a[:,:,c]*m, SIG)/den for c in range(3)], 2)
    a = np.where(cov[:,:,None], b, a)
PCT = float(sys.argv[sys.argv.index('--pct')+1]) if '--pct' in sys.argv else 99.7   # lower = brighter (the brightest texels clip)
k = float(np.percentile(a.max(axis=2)[cov], PCT)) if cov.any() else 1
print('coverage', cov.mean(), 'k', k, 'median', float(np.median(a[cov])))
v = np.clip(a/k, 0, 1)
srgb = np.where(v <= .0031308, v*12.92, 1.055*np.power(v, 1/2.4) - .055)
o = bpy.data.images.new('o', W, H, alpha=False); o.colorspace_settings.name = 'Non-Color'
o.pixels[:] = np.concatenate([srgb, np.ones((H,W,1), np.float32)], 2).ravel()
png = out[:-5] + '.png'; o.filepath_raw = png; o.file_format = 'PNG'; o.save()
subprocess.run(['python3', '-c', 'import sys;from PIL import Image;Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2],quality=92,method=6)', png, out], check=True)
json.dump({'k':k}, open(out[:-5] + '.json','w'))
