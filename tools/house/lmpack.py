# Lightmap packing for ranch_bake.py: one texel density for every surface, two texels round each island.
# Blender's own packer gave each of the ~20,000 little islands (slats, stool legs, tiles' edges) the same wide gap, so the walls and floors
# were left with about 30 texels a metre and every shadow was mush. Here the slivers shrink to a few texels and the big surfaces get the rest.
import numpy as np
PAD = 2
def islands(o, layer):
  """per loop: island number, uv; per island: 3D area, uv area"""
  me = o.data; nl = len(me.loops); uv = np.empty(nl * 2, np.float32); me.uv_layers[layer].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
  lv = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', lv); le = np.empty(nl, np.int32); me.loops.foreach_get('edge_index', le)
  nf = len(me.polygons); ls = np.empty(nf, np.int32); me.polygons.foreach_get('loop_start', ls); lt = np.empty(nf, np.int32); me.polygons.foreach_get('loop_total', lt); area = np.empty(nf, np.float32); me.polygons.foreach_get('area', area)
  lf = np.repeat(np.arange(nf), lt); nxt = np.arange(nl) + 1; nxt[ls + lt - 1] = ls
  root = list(range(nf))
  def find(a):
    while root[a] != a: root[a] = root[root[a]]; a = root[a]
    return a
  order = np.argsort(le, kind='stable'); e = le[order]
  for i in range(nl - 1):
    if e[i] != e[i + 1]: continue
    a, b = order[i], order[i + 1]; a2, b2 = nxt[a], nxt[b]
    p, q = (b, b2) if lv[a] == lv[b] else (b2, b)
    if abs(uv[a] - uv[p]).max() < 1e-5 and abs(uv[a2] - uv[q]).max() < 1e-5:
      x, y = find(lf[a]), find(lf[b])
      if x != y: root[x] = y
  fr = np.array([find(f) for f in range(nf)]); _, fi = np.unique(fr, return_inverse=True); n = fi.max() + 1
  cr = uv[:, 0] * uv[nxt, 1] - uv[nxt, 0] * uv[:, 1]; ua = np.abs(np.add.reduceat(cr, ls)) / 2
  wt = np.ones(nf, np.float32)
  if 'lmw' in me.attributes: me.attributes['lmw'].data.foreach_get('value', wt)
  a3 = np.bincount(fi, area, n); return uv, fi[lf], a3, np.bincount(fi, ua, n), np.bincount(fi, area * wt, n) / np.maximum(a3, 1e-12)
def pack(objs, layer, size, idmap=None):
  data = []; W = []; H = []
  for o in objs:
    uv, li, a3, a2, wt = islands(o, layer); n = len(a3); k = wt * np.sqrt(a3 / np.maximum(a2, 1e-12))      # uv unit -> metres, island by island
    lo = np.full((n, 2), 1e9); hi = -lo; np.minimum.at(lo, li, uv); np.maximum.at(hi, li, uv); wh = (hi - lo) * k[:, None]
    data.append((o, uv, li, lo, k, len(W))); W += list(wh[:, 0]); H += list(wh[:, 1])
  W, H = np.array(W), np.array(H); rot = H > W; w = np.where(rot, H, W); h = np.where(rot, W, H)       # lay every island on its long side
  def place(d):
    pw = np.maximum(1, np.ceil(w * d)).astype(int) + 2 * PAD; ph = np.maximum(1, np.ceil(h * d)).astype(int) + 2 * PAD
    if pw.max() > size: return None
    X = np.zeros(len(w), int); Y = np.zeros(len(w), int); sky = np.zeros(size, int)     # shelves: tallest first; each shelf filled left to right, short ones stacked
    order = np.lexsort((-pw, -ph)); y = 0; shelves = []                                  # shelf: [y, height, x used]
    for i in order:
      for s in shelves:
        if s[1] >= ph[i] and s[2] + pw[i] <= size and s[1] <= ph[i] * 1.35 + 2: X[i], Y[i] = s[2], s[0]; s[2] += pw[i]; break
      else:
        for s in shelves:
          if s[1] >= ph[i] and s[2] + pw[i] <= size: X[i], Y[i] = s[2], s[0]; s[2] += pw[i]; break
        else:
          if y + ph[i] > size: return None
          shelves.append([y, ph[i], pw[i]]); X[i], Y[i] = 0, y; y += ph[i]
      if len(shelves) > 60: shelves = [s for s in shelves if s[2] < size - PAD * 2 - 1]
    return X, Y, pw, ph
  a, b, best = 4., 900., None
  while b - a > .4:
    d = (a + b) / 2; r = place(d)
    if r: a, best = d, (d, r)
    else: b = d
  d, (X, Y, pw, ph) = best
  for o, uv, li, lo, k, base in data:
    i = li + base; q = (uv - lo[li]) * k[li][:, None] * d; R = rot[i]
    q = np.where(R[:, None], q[:, ::-1], q); out = (np.stack([X[i], Y[i]], 1) + PAD + q + .0) / size      # (a swap of x and y mirrors the island: harmless for light)
    o.data.uv_layers[layer].data.foreach_set('uv', out.astype(np.float32).ravel())
  if idmap:      # which island each texel belongs to, for the denoiser: light must not smear from one surface to its neighbour on the sheet
    M = np.zeros((size, size), np.int32)
    for i in range(len(w)): M[Y[i]:Y[i] + ph[i], X[i]:X[i] + pw[i]] = i + 1
    np.save(idmap, M)
  print('LMPACK size', size, 'islands', len(w), 'texels per metre %.1f' % d, 'used %.0f%%' % (100 * float((np.maximum(w * d, 1) * np.maximum(h * d, 1)).sum()) / size**2))
