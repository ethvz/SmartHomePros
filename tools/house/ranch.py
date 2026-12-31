# Builds the 3 bed / 2 bath ranch in Blender from ranch_layout.py:  blender -b -P ranch.py   (HOUSE_WORK = scratch folder)
# Writes $HOUSE_WORK/ranch.blend. Everything static is modelled here (shell, rooms, trim, kitchen, baths, beds, roof, yard);
# the page adds the live parts (front door, garage door, products) and the stock furniture.
# Coordinates: helpers take three.js world metres (x right, y up, z to the street) and convert to Blender (x, -z, y).
import bpy, bmesh, math, os, sys
from mathutils import Matrix, Vector
HERE = os.path.dirname(os.path.abspath(sys.argv[sys.argv.index('-P') + 1]))
sys.path.insert(0, HERE)
from ranch_layout import *
WORK = os.environ.get('HOUSE_WORK', os.path.join(HERE, 'work')); os.makedirs(WORK, exist_ok=True)

for o in list(bpy.data.objects): bpy.data.objects.remove(o)
for m in list(bpy.data.meshes): bpy.data.meshes.remove(m)

# ---------------------------------------------------------------- materials (bake albedo; the page swaps in its own textured ones by name)
COL = dict(fascia=(.0123, .0137, .0152), timber=(.42, .245, .115), walnut=(.16, .09, .05), felt=(.03, .03, .03), leaf=(.05, .16, .05), stem=(.12, .24, .08), pot=(.85, .84, .8), led=(1, .9, .75), paint=(.86, .85, .82), ceil=(.9, .9, .89), siding=(.74, .74, .72), batten=(.12, .13, .14), trim=(.9, .9, .88), black=(.03, .03, .035),
  wood=(.45, .32, .21), tile=(.72, .71, .69), tilew=(.85, .85, .84), conc=(.55, .54, .52), drive=(.6, .59, .57), asphalt=(.12, .12, .13),
  grass=(.13, .16, .085), mulch=(.12, .08, .06), roof=(.12, .12, .13), soffit=(.85, .85, .83), cab=(.86, .85, .8), cab2=(.2, .27, .25),
  quartz=(.88, .87, .85), steel=(.55, .55, .55), oak=(.5, .36, .22), linen=(.88, .87, .84), fabric=(.42, .41, .4), rug=(.6, .57, .52),
  porcelain=(.92, .92, .91), door=(.9, .9, .88), extdoor=(.03, .03, .035), stone=(.42, .4, .37), glass=(.1, .12, .13), mirror=(.8, .8, .8),
  emit=(1, .9, .75), tv=(.01, .01, .012), garage=(.25, .26, .27), plant=(.1, .2, .06), shade=(.92, .9, .85), copper=(.6, .4, .25), pvc=(.9, .9, .88))
MATS = {}
def mat(n):
  if n in MATS: return MATS[n]
  m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
  b.inputs['Base Color'].default_value = (*COL.get(n, (.7, .7, .7)), 1); b.inputs['Roughness'].default_value = .6
  if n == 'led': b.inputs['Emission Color'].default_value = (1, .78, .5, 1); b.inputs['Emission Strength'].default_value = 4
  if n == 'emit': b.inputs['Emission Color'].default_value = (1, .85, .65, 1); b.inputs['Emission Strength'].default_value = 6
  if n == 'glass': b.inputs['Transmission Weight'].default_value = 1; b.inputs['Roughness'].default_value = 0
  MATS[n] = m; return m

# ---------------------------------------------------------------- geometry groups (one Blender object each)
class Grp:
  def __init__(s, name): s.name = name; s.bm = bmesh.new(); s.ml = []
  def mi(s, n):
    if n not in s.ml: s.ml.append(n)
    return s.ml.index(n)
GR = {k: Grp(k) for k in ('house', 'ceil', 'roof', 'glass', 'ground', 'emit', 'mirror')}
def T(x, y, z): return Vector((x, -z, y))           # three -> Blender

def box(g, x0, x1, y0, y1, z0, z1, m, side=None, bevel=0, seg=2, smooth=False):
  """axis-aligned box in three coords. side(n3) -> material name per face (n3 = three-space normal tuple) or None"""
  if x1 < x0: x0, x1 = x1, x0
  if y1 < y0: y0, y1 = y1, y0
  if z1 < z0: z0, z1 = z1, z0
  if min(x1 - x0, y1 - y0, z1 - z0) < 1e-5: return
  g = GR[g]; bm = g.bm
  M = Matrix.Translation(T((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)) @ Matrix.Diagonal((x1 - x0, z1 - z0, y1 - y0, 1))
  r = bmesh.ops.create_cube(bm, size=1, matrix=M); vs = r['verts']
  fs = {f for v in vs for f in v.link_faces}
  for f in fs:
    f.normal_update(); n = f.normal; n3 = (round(n.x), round(n.z), round(-n.y))
    f.material_index = g.mi((side and side(n3)) or m)
  if bevel:
    es = list({e for v in vs for e in v.link_edges})
    res = bmesh.ops.bevel(bm, geom=es + vs, offset=min(bevel, (x1-x0)/2.01, (y1-y0)/2.01, (z1-z0)/2.01), segments=seg, profile=.5, affect='EDGES', clamp_overlap=True, material=g.mi(m))
    if smooth:
      for f in res['faces']: f.smooth = True

def cyl(g, x, y0, y1, z, r, m, seg=24, r2=None, axis='y', smooth=True):
  """cylinder (or cone with r2) from y0 to y1 at (x, z); axis 'x' / 'z' lays it along that axis from y0 to y1 meaning the
  coordinate along the axis, centred at the other two (x/z given as the cross position)"""
  g = GR[g]; bm = g.bm; L = y1 - y0
  if axis == 'y': c = T(x, (y0 + y1) / 2, z); R = Matrix.Identity(4)
  elif axis == 'x': c = T((y0 + y1) / 2, x, z); R = Matrix.Rotation(math.pi / 2, 4, 'Y')       # x here is the height (y)
  else: c = T(x, z, (y0 + y1) / 2); R = Matrix.Rotation(math.pi / 2, 4, 'X')
  M = Matrix.Translation(c) @ R
  r_ = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=abs(L), matrix=M)
  for f in {f for v in r_['verts'] for f in v.link_faces}:
    f.material_index = g.mi(m); f.smooth = smooth and len(f.verts) == 4

def orb(g, x, y, z, r, m):
  g = GR[g]; r_ = bmesh.ops.create_uvsphere(g.bm, u_segments=16, v_segments=10, radius=r, matrix=Matrix.Translation(T(x, y, z)))
  for f in {f for v in r_['verts'] for f in v.link_faces}: f.material_index = g.mi(m); f.smooth = True

def tube(g, p0, p1, r, m, seg=16):
  """cylinder between two three-space points"""
  a, b = T(*p0), T(*p1); d = b - a; L = d.length
  q = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
  gg = GR[g]; r_ = bmesh.ops.create_cone(gg.bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r, depth=L, matrix=Matrix.Translation((a + b) / 2) @ q)
  for f in {f for v in r_['verts'] for f in v.link_faces}: f.material_index = gg.mi(m); f.smooth = len(f.verts) == 4

def face_(g, pts, m, n3, uv=None, smooth=False):
  """one flat face through three-space points, turned so it looks toward n3; uv: its own picture position (metres), else worked out in finish()"""
  gg = GR[g]; bm = gg.bm; q = [T(*p) for p in pts]; nr = Vector((0, 0, 0))
  for a, b in zip(q, q[1:] + q[:1]): nr += Vector(((a.y - b.y) * (a.z + b.z), (a.z - b.z) * (a.x + b.x), (a.x - b.x) * (a.y + b.y)))
  if nr.dot(T(*n3)) < 0: pts = pts[::-1]; q = q[::-1]; uv = uv and uv[::-1]
  f = bm.faces.new([bm.verts.new(p) for p in q]); f.material_index = gg.mi(m); f.smooth = smooth
  if uv:
    ly = bm.loops.layers.uv.get('OWN') or bm.loops.layers.uv.new('OWN')
    for l, t in zip(f.loops, uv): l[ly].uv = (t[0] + 100, t[1])      # + 100 marks a face that brings its own
  return f

def quad(g, pts, m):
  g = GR[g]; bm = g.bm; vs = [bm.verts.new(T(*p)) for p in pts]
  f = bm.faces.new(vs); f.material_index = g.mi(m); return f

def sheet(g, rows, m):
  """a smooth surface over a grid of three-space points (rows of equal length); wind it so its normal faces the room. Its lightmap piece is
  the grid itself, kept whole (layer 'SH', used by ranch_bake.py): cut up by angle, a pillow showed a jagged seam where the pieces met"""
  g = GR[g]; bm = g.bm; sh = bm.loops.layers.uv.get('SH') or bm.loops.layers.uv.new('SH'); g.ns = getattr(g, 'ns', 0) + 1; ox = 8. * (1 + g.ns % 60)
  run = lambda L: [sum(math.dist(q[k], q[k + 1]) for k in range(n)) for q in [L] for n in range(len(L))]
  mean = lambda Q: [sum(c) / len(c) for c in zip(*[run(q) for q in Q])]
  U, W = mean([list(c) for c in zip(*rows)]), mean([list(q) for q in rows]); V = [[bm.verts.new(T(*p)) for p in row] for row in rows]; i = g.mi(m)
  for n_, (a, b) in enumerate(zip(V, V[1:])):
    for j in range(len(a) - 1):
      f = bm.faces.new((a[j], a[j + 1], b[j + 1], b[j])); f.material_index = i; f.smooth = True
      for l, (r_, c_) in zip(f.loops, ((n_, j), (n_, j + 1), (n_ + 1, j + 1), (n_ + 1, j))): l[sh].uv = (ox + U[r_], 1 + W[c_])

def crease(x, z, k):
  """soft cloth wrinkles, about -1..1: a few long ridges running different ways, bent by each other"""
  a = x * 7.1 + 1.7 * math.sin(z * 3.3 + k) + k * 1.9; b = z * 8.3 + 1.4 * math.sin(x * 4.1 + k * 2.3); c = (x + z) * 12.7 + 1.1 * math.sin(z * 6.1 - k)
  return .5 * (1 - 2 * abs(math.sin(a * .5)) ** .7) * math.sin(z * 2.3 + k * 1.3) + .35 * math.sin(b) * math.sin(x * 2.9 + k) + .15 * math.sin(c)

def cloth(x0, x1, z0, z1, y, drop, m, k=1., amp=.009, step=.05, r=.045, wave=.014, out=0):
  """bedding laid over a box top at height y: wrinkled on top, rolling over the edges and hanging in soft folds. drop = how far it hangs at (x0, x1, z0, z1);
  a second layer takes the same k (so the same folds) and sits `out` further off"""
  def ax(a, b, da, db):
    n = max(2, round((b - a) / step)); A = [a + (b - a) * i / n for i in range(n + 1)]
    def hang_(d): c = max(2, math.ceil(d / step)); return [d * (i + 1) / c for i in range(c)]
    return [(a, -d) for d in reversed(hang_(da))] + [(v, 0) for v in A] + [(b, d) for d in hang_(db)]
  XS, ZS = ax(x0, x1, drop[0], drop[1]), ax(z0, z1, drop[2], drop[3]); rows = []
  for (x, dx) in XS:
    row = []
    for (z, dz) in ZS:
      l = max(abs(dx), abs(dz)); h = math.hypot(dx, dz)
      edge = min(1, min(x - x0 + .02, x1 - x + .02, z - z0 + .02, z1 - z + .02) / .12)
      if l < 1e-6: row.append((x, y + amp * crease(x, z, k) * (.35 + .65 * edge), z)); continue
      ux, uz = dx / h, dz / h; q = min(l / r, math.pi / 2); o = r * math.sin(q) * .55; dn = r * (1 - math.cos(q)) + max(0, l - r * math.pi / 2)
      s_ = (z if abs(dx) > abs(dz) else x) * 1.0 + (math.atan2(uz, ux) * .12 if dx and dz else 0)
      f = min(1, dn / .22); o += wave * f * (1 + math.sin(s_ * 21 + 1.6 * math.sin(s_ * 5.3 + k) + k * 2)) + .006 * f + out * min(1, l / .06)
      row.append((x + ux * o, y + amp * crease(x, z, k) * .35 * (1 - f) - dn + .006 * f * math.sin(s_ * 9 + k), z + uz * o))
    rows.append(row)
  sheet('house', rows, m)

def pillow(cx, y, cz, w, d, h, m='linen', tilt=.0, k=1.):
  """a stuffed pillow, w along z, d along x, lying at height y; tilt lifts its -x (headboard) edge"""
  n1, n2 = 12, 16
  for up in (1, -1):
    rows = []
    for i in range(n1 + 1):
      u = -math.cos(math.pi * i / n1); row = []
      for j in range(n2 + 1):
        v = -math.cos(math.pi * j / n2); px = d / 2 * u * (1 - .10 * (1 - v * v) * abs(u) ** 3); pz = w / 2 * v * (1 - .055 * (1 - u * u) * abs(v) ** 3)
        t = max(0, (1 - abs(u) ** 2.6) * (1 - abs(v) ** 3.2)) ** .55; e = max(abs(u), abs(v))
        py = up * h / 2 * t * (1 if up > 0 else .8) + (.006 * crease(px * 1.7, pz * 1.7, k) + .005 * math.sin(math.atan2(v, u) * 14 + k) * e ** 3) * t * up
        c, s_ = math.cos(tilt), math.sin(tilt); row.append((cx + px * c + py * s_, y + h * .4 + (d / 2) * s_ - px * s_ + py * c, cz + pz))
      rows.append(row)
    sheet('house', rows if up > 0 else [list(reversed(q)) for q in rows], m)

def leaf(p, d, L, w, m='leaf', bend=.35, fold=.18):
  """one plain leaf: from p along d, pointed oval, folded along its middle and bending down toward the tip"""
  d = Vector(d).normalized(); sd = d.cross(Vector((0, 1, 0))); sd = sd.normalized() if sd.length > 1e-3 else Vector((1, 0, 0)); up = sd.cross(d); rows = []
  for t, k in ((0, .12), (.22, .8), (.5, 1), (.78, .62), (1, .04)):
    c = Vector(p) + d * (L * t) - Vector((0, 1, 0)) * (bend * L * t * t); rows.append([tuple(c + sd * (w / 2 * k * v) + up * (fold * w * k * abs(v))) for v in (1, 0, -1)])
  sheet('house', rows, m)

def prism(g, pts, y0, y1, m):
  """vertical prism over a polygon (three x,z points, counter-clockwise seen from above)"""
  g = GR[g]; bm = g.bm
  bot = [bm.verts.new(T(x, y0, z)) for x, z in pts]; top = [bm.verts.new(T(x, y1, z)) for x, z in pts]
  i = g.mi(m); fs = [bm.faces.new(top), bm.faces.new(list(reversed(bot)))]
  n = len(pts)
  for k in range(n): fs.append(bm.faces.new([bot[k], bot[(k + 1) % n], top[(k + 1) % n], top[k]]))
  for f in fs: f.material_index = i
  bmesh.ops.recalc_face_normals(bm, faces=fs)

# ---------------------------------------------------------------- walls
TRIM_W, TRIM_T = .075, .016        # door/window casing
def wall(axis, c0, c1, a, b, ops, inner, outer, y0=FL, y1=FL + CH, ext=False, base=True):
  """a wall slab between c0..c1 across (world), a..b along (plan for x walls -> X(), z as is); inner/outer: material for the -/+ face
  across the wall (for exterior walls one of them is the siding). ops: openings (plan along units)."""
  conv = (lambda v: X(v)) if axis == 'x' else (lambda v: v)
  A, B = conv(a), conv(b)
  ops = sorted(ops, key=lambda o: o['a'])
  # the wall is one unbroken sheet per side, cut into a grid that shares its corners, plus the reveals round each opening. (It used to be boxes
  # standing side by side: a hairline showed down the wall wherever two of them met.)
  hole = [(conv(o['a']), conv(o['b']), y0 if o['lo'] == 0 else FL + o['lo'], min(FL + o['hi'], y1), o) for o in ops]
  ss = sorted({A, B, *(v for h in hole for v in h[:2])}); yy = sorted({y0, y1, *(v for h in hole for v in h[2:4])})
  void = lambda s, y: next((h for h in hole if h[0] < s < h[1] and h[2] < y < h[3]), None)
  P = (lambda s, y, c: (s, y, c)) if axis == 'x' else (lambda s, y, c: (c, y, s))
  N = (lambda s, y, c: (s, y, c)) if axis == 'x' else (lambda s, y, c: (c, y, s))
  rv = lambda h: 'fascia' if h and h[4]['kind'] == 'garage' and ext else 'trim' if ext else inner
  for i in range(len(ss) - 1):
    for j in range(len(yy) - 1):
      s0, s1, h0, h1 = ss[i], ss[i + 1], yy[j], yy[j + 1]; sm, ym = (s0 + s1) / 2, (h0 + h1) / 2
      if void(sm, ym): continue
      face_('house', [P(s0, h0, c0), P(s1, h0, c0), P(s1, h1, c0), P(s0, h1, c0)], inner, N(0, 0, -1))
      face_('house', [P(s0, h0, c1), P(s1, h0, c1), P(s1, h1, c1), P(s0, h1, c1)], outer, N(0, 0, 1))
      for s, d, out in ((s0, -1, i == 0), (s1, 1, i == len(ss) - 2)):
        h = None if out else void(s + d * .001, ym)
        if h or (out and not ext and not (axis == 'z' and (abs(s - ZF) < .3 or abs(s - ZB) < .3) or axis == 'x' and (abs(s - X(0)) < .3 or abs(s - X(W_)) < .3))): face_('house', [P(s, h0, c0), P(s, h0, c1), P(s, h1, c1), P(s, h1, c0)], rv(h), N(d, 0, 0))
      for y, d in ((h0, -1), (h1, 1)):
        h = y0 < y < y1 and void(sm, y + d * .001)
        if h: face_('house', [P(s0, y, c0), P(s1, y, c0), P(s1, y, c1), P(s0, y, c1)], rv(h), (0, d, 0))
  for o in ops: opening(axis, c0, c1, conv(o['a']), conv(o['b']), FL + o['lo'], FL + o['hi'], o, inner, outer, ext)
  # baseboards on painted faces along the solid spans
  if base:
    spans, s = [], A
    for o in ops:
      if o['lo'] == 0: spans.append((s, conv(o['a']) - (TRIM_W if o['kind'] in ('door', 'open', 'front', 'ext', 'slider') else 0))); s = conv(o['b']) + (TRIM_W if o['kind'] in ('door', 'open', 'front', 'ext', 'slider') else 0)
    spans.append((s, B))
    for s0, s1 in spans:
      if s1 - s0 < .03: continue
      for side, mm, cc in ((-1, inner, c0), (1, outer, c1)):
        if mm != 'paint': continue
        d0, d1 = (cc - .014, cc) if side < 0 else (cc, cc + .014)
        if axis == 'x': box('house', s0, s1, FL, FL + .1, d0, d1, 'trim', bevel=.004, seg=1)
        else: box('house', d0, d1, FL, FL + .1, s0, s1, 'trim', bevel=.004, seg=1)

PANES = []
def opening(axis, c0, c1, oa, ob, lo, hi, o, inner, outer, ext):
  k = o['kind']; mid = (c0 + c1) / 2
  def bx(s0, s1, h0, h1, d0, d1, m, **kw):
    if axis == 'x': box('house', s0, s1, h0, h1, d0, d1, m, **kw)
    else: box('house', d0, d1, h0, h1, s0, s1, m, **kw)
  def gl(s0, s1, h0, h1, d):
    PANES.append(((s0 + s1) / 2, (h0 + h1) / 2, d, s1 - s0, h1 - h0) if axis == 'x' else (d, (h0 + h1) / 2, (s0 + s1) / 2, h1 - h0, -(s1 - s0)))      # where daylight comes in: the light bake aims at it
    if axis == 'x': box('glass', s0, s1, h0, h1, d - .003, d + .003, 'glass')
    else: box('glass', d - .003, d + .003, h0, h1, s0, s1, 'glass')
  # casing trim on painted faces
  for side, mm, cc in ((-1, inner, c0), (1, outer, c1)):
    if mm != 'paint' or k in ('garage', 'none'): continue
    d0, d1 = (cc - TRIM_T, cc) if side < 0 else (cc, cc + TRIM_T)
    bx(oa - TRIM_W, oa, FL if lo <= FL + .01 else lo - (.03 if k == 'window' else 0), hi + TRIM_W, d0, d1, 'trim', bevel=.005, seg=1)
    bx(ob, ob + TRIM_W, FL if lo <= FL + .01 else lo - (.03 if k == 'window' else 0), hi + TRIM_W, d0, d1, 'trim', bevel=.005, seg=1)
    bx(oa - TRIM_W, ob + TRIM_W, hi, hi + TRIM_W, d0, d1, 'trim', bevel=.005, seg=1)
    if k == 'window':   # stool + apron
      e = .035 if side < 0 else -.035
      bx(oa - TRIM_W - .02, ob + TRIM_W + .02, lo - .025, lo, min(cc, cc - e * 1.0 if side < 0 else cc), cc + (-.035 if side < 0 else .035), 'trim', bevel=.004, seg=1)
      bx(oa - TRIM_W, ob + TRIM_W, lo - .11, lo - .025, d0, d1, 'trim', bevel=.004, seg=1)
  # outside trim on siding faces
  for side, mm, cc in ((-1, inner, c0), (1, outer, c1)):
    if mm != 'siding' or k in ('none',): continue
    d0, d1 = (cc - .025, cc) if side < 0 else (cc, cc + .025)
    w = .11; tm = 'fascia' if k == 'garage' else 'trim'; kw = dict(bevel=.004, seg=1)
    bx(oa - w, oa, lo if k == 'window' else FL - .02, hi, d0, d1, tm, **kw)
    bx(ob, ob + w, lo if k == 'window' else FL - .02, hi, d0, d1, tm, **kw)
    bx(oa - w, ob + w, hi, hi + w, d0, d1, tm, **kw)                                   # head board, from side board to side board
    bx(oa - w - .02, ob + w + .02, hi + w, hi + w + .035, d0 - (.01 if side < 0 else 0), d1 + (.01 if side > 0 else 0), tm, **kw)
    if k == 'window': bx(oa - w - .02, ob + w + .02, lo - .05, lo, d0 - (.03 if side < 0 else 0), d1 + (.03 if side > 0 else 0), 'trim')
  if k == 'window':   # black frame, a mullion on wide windows, glass
    fw, fd = .055, .07; d0, d1 = mid - fd / 2, mid + fd / 2
    bx(oa, oa + fw, lo, hi, d0, d1, 'black'); bx(ob - fw, ob, lo, hi, d0, d1, 'black')
    bx(oa, ob, lo, lo + fw, d0, d1, 'black'); bx(oa, ob, hi - fw, hi, d0, d1, 'black')
    n = 2 if ob - oa > 1.25 else 1
    if ob - oa > 2.4: n = 3
    for i in range(1, n): c = oa + (ob - oa) * i / n; bx(c - .03, c + .03, lo, hi, d0, d1, 'black')
    if hi - lo > 1.1: c = lo + (hi - lo) * .62; bx(oa, ob, c - .025, c + .025, d0 - .005, d1 + .005, 'black')   # meeting rail
    gl(oa + fw, ob - fw, lo + fw, hi - fw, mid)
  elif k == 'slider':
    fw, fd = .06, .1; d0, d1 = mid - fd / 2, mid + fd / 2
    bx(oa, oa + fw, lo, hi, d0, d1, 'black'); bx(ob - fw, ob, lo, hi, d0, d1, 'black')
    bx(oa, ob, lo, lo + fw * .6, d0, d1, 'black'); bx(oa, ob, hi - fw, hi, d0, d1, 'black')
    c = (oa + ob) / 2; bx(c - .045, c + .045, lo, hi, d0, d1, 'black')
    bx(c - .02, c - .005, lo + .9, lo + 1.15, d0 - .03, d0, 'steel')   # pull
    gl(oa + fw, ob - fw, lo + fw, hi - fw, mid)
  elif k == 'door':   # interior door: leaf open 90 degrees into the room on the swing side, hinge at a or b
    w = ob - oa; hx = oa if o.get('hinge', 'a') == 'a' else ob; sw = o.get('swing', 1)
    cc = c1 if sw > 0 else c0; t = .04
    s0, s1 = (hx, hx + t) if hx == oa else (hx - t, hx)
    e0, e1 = (cc, cc + sw * (w - .02))
    bx(s0, s1, FL + .01, FL + 2.08, e0, e1, 'door', bevel=.006, seg=1)
    # five-panel shaker look: shallow raised rails both faces
    for hh in (FL + .12, FL + 1.0, FL + 1.95):
      for dd in (s0 - .004, s1):
        bx(dd, dd + .004, hh, hh + .09, min(e0, e1) + .08, max(e0, e1) - .08, 'door')
    # lever
    lx = (s0 - .05, s0) if True else 0
    bx(s0 - .06, s1 + .06, FL + .98, FL + 1.0, e1 - sw * .09 - .06, e1 - sw * .09 + .06, 'steel')
  elif k == 'ext':    # side door (closed), black
    bx(oa, ob, FL, hi, mid - .022, mid + .022, 'extdoor', bevel=.005, seg=1)
    bx(ob - .12, ob - .08, FL + .98, FL + 1.0, mid - .07, mid + .07, 'steel')
  # threshold
  if k == 'front': bx(oa - .02, ob + .02, FL, FL + .02, c0 + .02, c1 + .05, 'black', bevel=.006, seg=1)
  elif k in ('ext', 'slider'): bx(oa, ob, FL - .005, FL + .006, c0, c1, 'stone')   # inside, the oak floor runs through every doorway with no strip

# exterior walls (thickness inward)
for axis, at, a, b, sgn, ops, *ov in EXT:
  at = X(at) if axis == 'z' else at
  c0, c1 = (at - TE, at) if sgn > 0 else (at, at + TE)
  inner, outer = ('paint', ov[0] if ov else 'siding') if sgn > 0 else (ov[0] if ov else 'siding', 'paint')
  wall(axis, c0, c1, a, b, ops, inner, outer, y1=EAVE, ext=True)
for axis, at, a, b, sgn, ops in GARAGE_WALLS:
  at = X(at) if axis == 'z' else at
  c0, c1 = (at - TE, at) if sgn > 0 else (at, at + TE)
  inner, outer = ('gpaint', 'siding') if sgn > 0 else ('siding', 'gpaint')
  wall(axis, c0, c1, a, b, ops, inner, outer, y0=.05, y1=EAVE, ext=True, base=False)
for axis, at, a, b, ops in INT:
  lo_, hi_ = (0, W_) if axis == 'x' else (ZB, ZF); a, b = max(a, lo_ + TE / 2), min(b, hi_ - TE / 2)      # stops inside the outside wall (run to its face, the edge showed through the siding as a dashed line)
  at = X(at) if axis == 'z' else at
  wall(axis, at - TI / 2, at + TI / 2, a, b, ops, 'paint', 'paint')
# the house's left wall above the garage ceiling stays siding-free (inside the garage it is painted): handled by 'gpaint' = same look
COL['gpaint'] = (.82, .82, .8)
# mid-century palette: olive kitchen, walnut island + vanities, warm oak floor, warm off-white walls, ledgestone outside
COL.update(checker=(.74, .66, .54), cab=(.3, .34, .17), cab2=(.3, .18, .1), bsplash=(.32, .37, .19), paint=(.88, .86, .81), wood=(.56, .41, .26), stone=(.45, .42, .38))
for i in range(len(ART)): COL['art%d' % i] = (.72, .6, .42)

# ---------------------------------------------------------------- fieldstone: a skin with real thickness round the house and garage, full height
# at the entry. It is one sheet that goes round the building: the picture runs on along the wall, so a stone that reaches a corner carries on
# round it, and where the stone stops against siding it stops at the edge of a stone (stone_cells.npy: which stone each spot of the page's
# picture belongs to, 256 x 256 over 1.5 m; made from TXC.stone in the page, so make it again if that picture changes).
import numpy as np
ST, SH_, SR, SW = .045, FL + .8, .035, 1.5
SOFF = EAVE + .02 - .14                                       # underside of the eaves
CELL = np.load(os.path.join(HERE, 'stone_cells.npy')); CN = CELL.shape[0]
def _centres():
  ang = 2 * np.pi * (np.arange(CN) + .5) / CN; out = {}
  for i in np.unique(CELL):
    c = np.nonzero(CELL == i)[1]; out[int(i)] = (np.angle(np.exp(1j * ang[c]).sum()) / (2 * np.pi)) % 1 * CN
  return out
CC = _centres()
def tooth(u, y0, y1):
  """the edge of a run of stone at picture position u, from y0 up to y1: follows the joints round whole stones -> [(offset, y)]"""
  c0 = u / SW * CN; pts = []; n = max(2, round((y1 - y0) / SW * CN)); ofs = []
  for k in range(n + 1):
    y = y0 + (y1 - y0) * k / n; r = int(((1 - y) / SW * CN) % CN); c = int(math.floor(c0)); i = int(CELL[r, c % CN])
    ctr = CC[i] + CN * round((c0 - CC[i]) / CN)
    st = 1 if ctr < c0 else -1
    while int(CELL[r, c % CN]) == i: c += st
    ofs.append(((c if st > 0 else c + 1) - c0) * SW / CN); pts.append(y)
  o = np.array(ofs); o = np.median(np.pad(o, 6, mode='edge')[np.arange(len(o))[:, None] + np.arange(13)], axis=1) * .8; o = np.convolve(np.pad(o, 2, mode='edge'), [.1, .2, .4, .2, .1], 'valid')
  def rdp(a, b):
    if b - a < 2: return []
    d = np.abs(o[a+1:b] - (o[a] + (o[b] - o[a]) * (np.arange(a + 1, b) - a) / (b - a))); k = int(d.argmax())
    return rdp(a, a + 1 + k) + [a + 1 + k] + rdp(a + 1 + k, b) if d[k] > .004 else []
  return [(float(o[k]), pts[k]) for k in [0] + rdp(0, n) + [n]]

LOOP = [(X(6.5), ZF), (X(W_), ZF), (X(W_), ZB), (X(0), ZB), (X(0), GZ), (X(6.5), GZ)]      # round the outside, starting at the inside corner by the entry
SEG = []; _u = 0.
for k, p in enumerate(LOOP):
  q = LOOP[(k + 1) % len(LOOP)]; L = math.dist(p, q); d = ((q[0] - p[0]) / L, (q[1] - p[1]) / L); SEG.append(dict(p=p, d=d, n=(-d[1], d[0]), L=L, u=_u, ops=[])); _u += L + 2 * (ST - SR) + math.pi * SR / 2
def onw(sg, t, y, o): return (sg['p'][0] + sg['d'][0] * t + sg['n'][0] * o, y, sg['p'][1] + sg['d'][1] * t + sg['n'][1] * o)
for axis, w, a, b, sgn, ops, *ov in EXT + GARAGE_WALLS:
  if ov: continue
  for o in ops:
    P0, P1 = [(X(v), w) if axis == 'x' else (X(w), v) for v in (o['a'], o['b'])]
    for sg in SEG:
      t0, t1 = [(P[0] - sg['p'][0]) * sg['d'][0] + (P[1] - sg['p'][1]) * sg['d'][1] for P in (P0, P1)]; off = abs((P0[0] - sg['p'][0]) * sg['n'][0] + (P0[1] - sg['p'][1]) * sg['n'][1])
      if off < 1e-3 and -1e-3 < min(t0, t1) and max(t0, t1) < sg['L'] + 1e-3: sg['ops'].append((min(t0, t1), max(t0, t1), o)); break
    else: raise SystemExit('opening not on the outline')
def sface(sg, pts, n, m='stone', smooth=False):
  """pts: (t, y, offset from the wall)"""
  n3 = (sg['d'][0] * n[0] + sg['n'][0] * n[2], n[1], sg['d'][1] * n[0] + sg['n'][1] * n[2])
  face_('house', [onw(sg, *p) for p in pts], m, n3, uv=[(sg['u'] + p[0] + (ST - p[2]) * (1 if n[0] >= 0 else -1) * abs(n[0]), p[1] - (ST - p[2]) * n[1]) for p in pts], smooth=smooth)
def arc(sg, sg2, y0, y1, c, m='stone', N=5):
  """the rounded corner between two walls: c = centre of the round (x, z)"""
  for i in range(N):
    P = []
    for a in (i, i + 1):
      w = a / N * math.pi / 2; nx, nz = [sg['n'][j] * math.cos(w) + sg2['n'][j] * math.sin(w) for j in (0, 1)]; P.append((c[0] + nx * SR, c[1] + nz * SR, sg['ue'] + SR * w))
    mid = ((P[0][0] + P[1][0]) / 2 - c[0], 0, (P[0][1] + P[1][1]) / 2 - c[1])
    face_('house', [(P[0][0], y0, P[0][1]), (P[1][0], y0, P[1][1]), (P[1][0], y1, P[1][1]), (P[0][0], y1, P[0][1])], m, mid, uv=[(P[0][2], y0), (P[1][2], y0), (P[1][2], y1), (P[0][2], y1)], smooth=True)
def ledge(sg, t0, t1, c0, c1, y=SH_):
  """the cut stone ledge on top of the band, sloped to shed water; c0 / c1: that end turns a corner"""
  pr = [(0, y - .006), (ST + .02, y - .006), (ST + .028, y + .002), (ST + .028, y + .026), (ST + .02, y + .035), (0, y + .044)]
  E0 = lambda o: t0 - (o if c0 else 0); E1 = lambda o: t1 + (o if c1 else 0)
  for (a, ya), (b, yb) in zip(pr, pr[1:]):
    n = (0, a - b, yb - ya)      # the way this strip looks: (along, up, out)
    face_('house', [onw(sg, E0(a), ya, a), onw(sg, E1(a), ya, a), onw(sg, E1(b), yb, b), onw(sg, E0(b), yb, b)], 'conc', (sg['n'][0] * n[2], n[1], sg['n'][1] * n[2]))
  for t, c, s in ((t0, c0, -1), (t1, c1, 1)):
    if not c: face_('house', [onw(sg, t, yy, o) for o, yy in pr], 'conc', (sg['d'][0] * s, 0, sg['d'][1] * s))
TB = 2.53                                                     # the entry bay ends here (metres from the inside corner), short of the great room window
for k, sg in enumerate(SEG):
  outer1, outer0 = k < len(SEG) - 1, k > 0                    # every corner turns outward except the one by the entry
  a = -(ST - SR) if outer0 else 0; b = sg['L'] + (ST - SR if outer1 else 0); sg['ue'] = sg['u'] + b; lo = -.02
  cols, cap, t = [], [], a                                    # cols: (t0, t1, y1); cap: (t0, t1)
  for oa, ob, o in sorted(sg['ops'], key=lambda q: q[0]):
    if o['lo'] + FL - .05 >= SH_: continue                    # a window that starts above the band
    cols.append((t, oa - .11, SH_)); cols.append((oa - .11, ob + .11, FL + o['lo'] - .05 if o['lo'] else None)); t = ob + .11
  cols.append((t, b, SH_))
  if k == 0:      # the entry: up to the eaves from the corner to TB, over the door too
    top, door = 3.08, cols[1]; hd = FL + 2.15 + .145; e = tooth(sg['u'] + TB, SH_, top); tb0 = TB + e[0][0]
    cols = [(cols[0][0], cols[0][1], 'bay'), (door[0], door[1], 'head'), (tb0, cols[2][1], SH_)] + cols[3:]
    for t0, t1, w in cols[:2]:
      for y0, y1 in ((lo, hd), (hd, top)):
        if w == 'head' and y0 == lo: continue
        sface(sg, [(t0, y0, ST), (t1, y0, ST), (t1, y1, ST), (t0, y1, ST)], (0, 0, 1))
    sface(sg, [(door[0], lo, ST), (door[0], hd, ST), (door[0], hd, 0), (door[0], lo, 0)], (1, 0, 0)); sface(sg, [(door[1], lo, ST), (door[1], hd, ST), (door[1], hd, 0), (door[1], lo, 0)], (-1, 0, 0))
    sface(sg, [(door[0], hd, ST), (door[1], hd, ST), (door[1], hd, 0), (door[0], hd, 0)], (0, -1, 0))
    E = [(TB + o, y) for o, y in e]; t0 = door[1]
    sface(sg, [(t0, lo, ST), (tb0, lo, ST)] + [(t - (.016 if i else 0), y, ST) for i, (t, y) in enumerate(E)] + [(t0, top, ST), (t0, hd, ST)], (0, 0, 1))
    for i in range(len(E) - 1):      # the stones' rounded shoulder, then their side back to the siding
      (ta, ya), (tb, yb) = E[i], E[i + 1]; ia, ib = (.016 if i else 0), .016; nn = (yb - ya, ta - tb, 0)
      for (oa, da), (ob, db) in (((1, ST), (.3, ST - .005)), ((.3, ST - .005), (0, ST - .017)), ((0, ST - .017), (0, 0))):
        face_('house', [onw(sg, ta - ia * oa, ya, da), onw(sg, tb - ib * oa, yb, da), onw(sg, tb - ib * ob, yb, db), onw(sg, ta - ia * ob, ya, db)], 'stone', (sg['d'][0] * nn[0] + sg['n'][0] * .004, nn[1], sg['d'][1] * nn[0] + sg['n'][1] * .004),
              uv=[(sg['u'] + ta - ia * oa + ST - da, ya), (sg['u'] + tb - ib * oa + ST - da, yb), (sg['u'] + tb - ib * ob + ST - db, yb), (sg['u'] + ta - ia * ob + ST - db, ya)])
    rest = cols[2:]
  else: rest = cols
  for i, (t0, t1, y1) in enumerate(rest):
    if y1 is None or t1 - t0 < .01: continue
    sface(sg, [(t0, lo, ST), (t1, lo, ST), (t1, y1, ST), (t0, y1, ST)], (0, 0, 1))
    if y1 < SH_: sface(sg, [(t0, y1, ST), (t1, y1, ST), (t1, y1, 0), (t0, y1, 0)], (0, 1, 0)); continue
    first, last = i == 0, i == len(rest) - 1
    if not first: h = rest[i-1][2] or lo; sface(sg, [(t0, h, ST), (t0, y1, ST), (t0, y1, 0), (t0, h, 0)], (-1, 0, 0))
    if not last: h = rest[i+1][2] or lo; sface(sg, [(t1, h, ST), (t1, y1, ST), (t1, y1, 0), (t1, h, 0)], (1, 0, 0))
    ledge(sg, 0 if first and outer0 else t0 - (.03 if first and k == 0 else 0), sg['L'] if last and outer1 else t1, first and outer0, last and outer1)
  if outer1:
    n2 = SEG[k + 1]; c = [sg['p'][j] + sg['d'][j] * sg['L'] + (sg['n'][j] + n2['n'][j]) * (ST - SR) for j in (0, 1)]; arc(sg, n2, lo, SH_, c)
def stone_foot(cx, cz, h, y0, y1):
  """a stone foot for a porch post, stones carried round all four corners, with a cut stone cap"""
  D = [((1, 0), (0, 1)), ((0, -1), (1, 0)), ((-1, 0), (0, -1)), ((0, 1), (-1, 0))]; f = h - SR; u = .21 * (cx > 0) + .4
  sgs = [dict(p=(cx, cz), d=d, n=n, u=0, ue=0) for d, n in D]
  for i, sg in enumerate(sgs):
    q = lambda t, y: onw(sg, t, y, h)
    face_('house', [q(-f, y0), q(f, y0), q(f, y1), q(-f, y1)], 'stone', (sg['n'][0], 0, sg['n'][1]), uv=[(u, y0), (u + 2 * f, y0), (u + 2 * f, y1), (u, y1)]); u += 2 * f; sg['ue'] = u
    n2 = sgs[(i + 1) % 4]; arc(sg, n2, y0, y1, [(cx, cz)[j] + (sg['n'][j] + n2['n'][j]) * f for j in (0, 1)]); u += math.pi * SR / 2
  box('house', cx - h - .025, cx + h + .025, y1 - .004, y1 + .04, cz - h - .025, cz + h + .025, 'conc', bevel=.008, seg=2)

# ---------------------------------------------------------------- where the boards end: corner boards, a frieze under the eaves, edging on the walnut
CB, CT_ = .09, .022
def board(sg, t0, t1, y0, y1, o, m):
  p, q = onw(sg, t0, y0, 0), onw(sg, t1, y1, o); box('house', p[0], q[0], y0, y1, p[2], q[2], m, bevel=.004, seg=1)
for k in range(len(SEG) - 1):
  sg, n2 = SEG[k], SEG[k + 1]; m = 'fascia' if k in (3, 4) else 'trim'      # the garage's two front corners go with its black trim
  board(sg, sg['L'] - CB, sg['L'] + CT_, SH_ + .03, SOFF, CT_, m); board(n2, 0, CB, SH_ + .03, SOFF, CT_, m)
for k, sg in enumerate(SEG):
  if k == 4: continue                                          # the garage front is walnut to the top
  t0, t1 = (2.95 + 2.5 + .03 if k == 0 else CB), (sg['L'] - CB if k < 5 else sg['L'] - 1.9)
  board(sg, t0, t1, SOFF - .09, SOFF, .018, 'trim')
for t in (1.68 + 2.5, 2.95 + 2.5): board(SEG[0], t - .018, t + .018, SH_ + .03, SOFF, .03, 'fascia')      # black edging each side of the walnut bay

# ---------------------------------------------------------------- wall art
for i, a in enumerate(ART):
  w, h, c, y, at = a['w'], a['h'], a['c'], a['y'], a['at']; m = 'art%d' % i; s = 1 if a['wall'][1] == '+' else -1
  fm = a.get('f', 'walnut')
  for (ww, hh, d0, d1, mm) in ((w + .07, h + .07, 0, .022, fm), (w, h, .022, .026, m)):
    lo, hi = (at + d0 * s, at + d1 * s) if s > 0 else (at + d1 * s, at + d0 * s)
    if a['wall'][0] == 'x': box('house', X(lo), X(hi), y - hh / 2, y + hh / 2, c - ww / 2, c + ww / 2, mm, bevel=.004 if mm == fm else 0, seg=1)
    else: box('house', X(c - ww / 2), X(c + ww / 2), y - hh / 2, y + hh / 2, lo, hi, mm, bevel=.004 if mm == fm else 0, seg=1)

# ---------------------------------------------------------------- floors, ceilings
for k, r in ROOMS.items():
  x0, x1 = X(r['x'][0]), X(r['x'][1]); z0, z1 = r['z']
  if r.get('garage'):
    box('house', x0, x1, -.2, .05, z0, z1, 'epoxy'); box('ceil', x0, x1, EAVE - .05, EAVE, z0, z1, 'gceil')
    continue
  box('house', x0, x1, FL - .12, FL, z0, z1, r['floor']); box('ceil', x0, x1, FL + CH, FL + CH + .06, z0, z1, 'ceil')
box('house', X(0), X(W_), -.25, FL - .12, ZB, ZF, 'conc')          # foundation (shows as a grey band above the grade)

# ---------------------------------------------------------------- roof: hip over the house, hip over the garage, gable over the porch
PITCH = 5 / 12; OH = .45
def hip(x0, x1, z0, z1, y, along='x', m='roof', th=.14):
  """hip roof over a rectangle (already including the overhang), ridge along the long side, eave at y"""
  w, d = x1 - x0, z1 - z0
  if along == 'x':
    h = d / 2 * PITCH; r0, r1 = x0 + d / 2, x1 - d / 2; zc = (z0 + z1) / 2
    top = [(x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0)]; R = [(r0, y + h, zc), (r1, y + h, zc)]
    faces = [[top[0], top[1], R[1], R[0]], [top[2], top[3], R[0], R[1]], [top[1], top[2], R[1]], [top[3], top[0], R[0]]]
  else:
    h = w / 2 * PITCH; r0, r1 = z0 + w / 2, z1 - w / 2; xc = (x0 + x1) / 2
    top = [(x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0)]; R = [(xc, y + h, r1), (xc, y + h, r0)]
    faces = [[top[1], top[2], R[1], R[0]], [top[3], top[0], R[0], R[1]], [top[0], top[1], R[0]], [top[2], top[3], R[1]]]
  g = GR['roof']; bm = g.bm; i = g.mi(m)
  vmap = {}
  def v(p):
    if p not in vmap: vmap[p] = bm.verts.new(T(*p))
    return vmap[p]
  for f in faces:
    ff = bm.faces.new([v(p) for p in f]); ff.material_index = i
  box('roof', x0, x1, y - th, y, z1 - .03, z1, 'fascia'); box('roof', x0, x1, y - th, y, z0, z0 + .03, 'fascia')
  box('roof', x0, x0 + .03, y - th, y, z0, z1, 'fascia'); box('roof', x1 - .03, x1, y - th, y, z0, z1, 'fascia')
  quad('roof', [(x0, y - th, z0), (x1, y - th, z0), (x1, y - th, z1), (x0, y - th, z1)], 'soffit')
  return h
hip(X(0) - OH, X(W_) + OH, ZB - OH, ZF + OH, EAVE + .02)
hip(X(0) - OH, X(6.5) + OH, ZF, GZ + OH, EAVE + .02)                  # garage: its back edge tucks under the house eave
# porch: gable facing the street against the garage side, board-and-batten in the gable
px0, px1 = X(PORCH['x'][0]) + .01, X(PORCH['x'][1]) + .25; pz0, pz1 = ZF, PORCH['z'][1] + .35; py = EAVE - .05; ph = (px1 - px0) / 2 * (9 / 12); pxc = (px0 + px1) / 2
g = GR['roof']; bm = g.bm
def tri_roof(a, b, c, d, m='roof'):
  f = bm.faces.new([bm.verts.new(T(*p)) for p in (a, b, c, d)]); f.material_index = g.mi(m)
tri_roof((px0, py, pz1), (pxc, py + ph, pz1), (pxc, py + ph, pz0 - 1.2), (px0, py, pz0 - 1.2))
tri_roof((pxc, py + ph, pz1), (px1, py, pz1), (px1, py, pz0 - 1.2), (pxc, py + ph, pz0 - 1.2))
f = bm.faces.new([bm.verts.new(T(*p)) for p in ((px0 + .12, py - .02, pz1 - .12), (px1 - .12, py - .02, pz1 - .12), (pxc, py + ph - .08, pz1 - .12))]); f.material_index = g.mi('batten')
f = bm.faces.new([bm.verts.new(T(*p)) for p in ((px1 - .12, py - .02, pz1 - .12), (px0 + .12, py - .02, pz1 - .12), (pxc, py + ph - .08, pz1 - .12))]); f.material_index = g.mi('batten')
box('roof', px0 + .1, px1 - .1, py - .3, py - .02, pz1 - .2, pz1 - .1, 'fascia', bevel=.004, seg=1)           # beam
for _x, _s in ((px0, 1), (px1, -1)):      # rake boards up both slopes of the gable
  for _z0, _z1, _n in ((pz1 - .03, pz1, 1),):
    _a, _b = (_x, py), (pxc, py + ph); _q = [(_a[0], _a[1] - .13), _a, _b, (_b[0], _b[1] - .16)]
    face_('roof', [(p[0], p[1] - .002, _z1) for p in _q], 'fascia', (0, 0, 1)); face_('roof', [(p[0], p[1] - .002, _z0) for p in _q], 'fascia', (0, 0, -1))
    face_('roof', [(_q[0][0], _q[0][1], _z0), (_q[3][0], _q[3][1], _z0), (_q[3][0], _q[3][1], _z1), (_q[0][0], _q[0][1], _z1)], 'fascia', (0, -1, 0))
quad('roof', [(px0, py - .02, ZF), (px1, py - .02, ZF), (px1, py - .02, pz1), (px0, py - .02, pz1)], 'oak')   # tongue and groove ceiling
PZ1 = PORCH['z'][1]
for x_ in (X(PORCH['x'][0]) + .25, X(PORCH['x'][1]) - .05):
  box('house', x_ - .11, x_ + .11, FL + .55, py - .3, PZ1 - .22, PZ1, 'timber', bevel=.012, seg=2)      # raw timber on a stone foot
  stone_foot(x_, PZ1 - .11, .15, FL, FL + .55)
box('house', X(PORCH['x'][0]), X(PORCH['x'][1]), 0, FL, ZF, PZ1, 'conc')                         # porch slab
box('house', X(FRONT[0]), X(FRONT[1]), 0, FL - .075, PZ1, PZ1 + .3, 'conc')                       # step
# the porch light: a flat drum on the porch ceiling; the bake's light sits just under it
PLX, PLZ = (px0 + px1) / 2, (ZF + PZ1) / 2
cyl('roof', PLX, py - .075, py - .02, PLZ, .16, 'fascia', seg=36); cyl('roof', PLX, py - .085, py - .0751, PLZ, .145, 'led', seg=36)
# back patio: flat-roofed cover on two posts
qx0, qx1 = X(PATIO['x'][0]), X(PATIO['x'][1]); qz0 = PATIO['z'][0]
box('house', qx0, qx1, -.02, .1, qz0, ZB, 'conc')
box('roof', qx0 - .2, qx1 + .2, EAVE - .1, EAVE + .1, qz0 - .25, ZB, 'roof')
box('roof', qx0 - .2, qx1 + .2, EAVE - .25, EAVE - .1, qz0 - .25, qz0 - .1, 'fascia')
quad('roof', [(qx0 - .2, EAVE - .101, qz0 - .25), (qx1 + .2, EAVE - .101, qz0 - .25), (qx1 + .2, EAVE - .101, ZB), (qx0 - .2, EAVE - .101, ZB)], 'oak')
for x_ in (qx0 + .1, qx1 - .1): box('house', x_ - .1, x_ + .1, .1, EAVE - .25, qz0 + .02, qz0 + .22, 'trim', bevel=.01, seg=1)

# ---------------------------------------------------------------- ground: lawn, drive, walk, sidewalk, street, beds
sx0, sx1 = X(SITE['x'][0]), X(SITE['x'][1]); sz0, sz1 = SITE['z']; st0, st1 = SITE['street']
box('ground', sx0, sx1, -.1, 0, sz0, st0 - 1.8, 'grass')
# (the pavement, kerb and street are the cul-de-sac's: the page draws them)
box('ground', X(DRIVE['x'][0]), X(DRIVE['x'][1]), 0, .026, GZ, st0 - 1.8, 'drive')     # driveway
box('ground', X(WALK['x'][0]), X(WALK['x'][1]), 0, .024, PZ1 + .3, st0 - 1.8, 'drive')  # front walk
box('ground', X(PORCH['x'][1]), X(W_), 0, .055, ZF, ZF + 1.1, 'mulch')                 # bed along the bedroom front
box('ground', X(6.5), X(WALK['x'][0]) - .05, 0, .055, PZ1 + .3, GZ - .3, 'mulch')       # bed beside the garage

# ---------------------------------------------------------------- kitchen (back wall run: sink, range, fridge, pantry; left wall run; island)
KB = ZB + TE                      # back wall inner face
KL = X(0) + TE                    # left wall inner face
KR = X(6.5) - TI / 2              # wall to the great room
LAMPS = []                        # point lights for the bake: (x, y, z, watts)
def cabs(x0, x1, z0, z1, y0=FL, y1=FL + .87, m='cab', face='+z', n=None, drawers=False, top='quartz', toe=True):
  """a run of base cabinets x0..x1 / z0..z1 with fronts on 'face', and a counter"""
  box('house', x0, x1, y0 + (.1 if toe else 0), y1, z0, z1, m)
  if toe:
    if face == '+z': box('house', x0, x1, y0, y0 + .1, z0, z1 - .07, 'black')
    elif face == '-z': box('house', x0, x1, y0, y0 + .1, z0 + .07, z1, 'black')
    elif face == '+x': box('house', x0, x1 - .07, y0, y0 + .1, z0, z1, 'black')
    elif face == '-x': box('house', x0 + .07, x1, y0, y0 + .1, z0, z1, 'black')
  L = (x1 - x0) if face in ('+z', '-z') else (z1 - z0); n = n or max(1, round(L / .6))
  for i in range(n):
    a = (x0 if face in ('+z', '-z') else z0) + L * i / n + .003; b = a + L / n - .006
    rows = [(y0 + .1 + .003, y1 - .2), (y1 - .19, y1 - .005)] if not drawers else [(y0 + .1 + .003, y0 + .35), (y0 + .36, y0 + .6), (y0 + .61, y1 - .005)]
    for (h0, h1) in rows:
      if face == '+z': box('house', a, b, h0, h1, z1, z1 + .02, m, bevel=.004, seg=1); box('house', (a+b)/2 - .07, (a+b)/2 + .07, h1 - .05, h1 - .04, z1 + .02, z1 + .045, 'steel')
      elif face == '-z': box('house', a, b, h0, h1, z0 - .02, z0, m, bevel=.004, seg=1); box('house', (a+b)/2 - .07, (a+b)/2 + .07, h1 - .05, h1 - .04, z0 - .045, z0 - .02, 'steel')
      elif face == '+x': box('house', x1, x1 + .02, h0, h1, a, b, m, bevel=.004, seg=1); box('house', x1 + .02, x1 + .045, h1 - .05, h1 - .04, (a+b)/2 - .07, (a+b)/2 + .07, 'steel')
      elif face == '-x': box('house', x0 - .02, x0, h0, h1, a, b, m, bevel=.004, seg=1); box('house', x0 - .045, x0 - .02, h1 - .05, h1 - .04, (a+b)/2 - .07, (a+b)/2 + .07, 'steel')
  if top:
    ox = .03
    if face == '+z': box('house', x0, x1, y1, y1 + .03, z0, z1 + .02 + ox, top, bevel=.004, seg=1)
    elif face == '-z': box('house', x0, x1, y1, y1 + .03, z0 - .02 - ox, z1, top, bevel=.004, seg=1)
    elif face == '+x': box('house', x0, x1 + .02 + ox, y1, y1 + .03, z0, z1, top, bevel=.004, seg=1)
    elif face == '-x': box('house', x0 - .02 - ox, x1, y1, y1 + .03, z0, z1, top, bevel=.004, seg=1)
CT = FL + .87 + .03                # counter top
SX0, SX1 = X(.6), X(1.5)           # sink base under the back window (open doors: the Water Sensor sits inside)
RX0, RX1 = X(2.6), X(3.36)         # range
FX0, FX1 = X(4.5), X(5.43)         # fridge
cabs(KL, SX0, KB, KB + .6, face='+z')
cabs(SX1, RX0, KB, KB + .6, face='+z', drawers=True, n=2)
cabs(RX1, FX0, KB, KB + .6, face='+z', n=2)
# sink base: hollow, doors open 90 degrees
box('house', SX0, SX1, FL, FL + .1, KB, KB + .53, 'black'); box('house', SX0, SX1, FL + .1, FL + .118, KB, KB + .58, 'cab')
box('house', SX0, SX1, FL + .118, CT - .03, KB, KB + .015, 'cab')
box('house', SX0, SX1, CT - .2, CT - .03, KB + .56, KB + .6, 'cab')
box('house', SX0 - .003, SX0 + .018, FL + .1, CT - .03, KB, KB + .6, 'cab'); box('house', SX1 - .018, SX1 + .003, FL + .1, CT - .03, KB, KB + .6, 'cab')
box('house', SX0 - .02, SX0, FL + .12, CT - .21, KB + .6, KB + .6 + .44, 'cab', bevel=.004, seg=1)
box('house', SX1, SX1 + .02, FL + .12, CT - .21, KB + .6, KB + .6 + .44, 'cab', bevel=.004, seg=1)
box('house', SX0, SX1, CT - .03, CT, KB, KB + .08, 'quartz'); box('house', SX0, SX1, CT - .03, CT, KB + .55, KB + .65, 'quartz')
box('house', SX0, SX0 + .07, CT - .03, CT, KB + .08, KB + .55, 'quartz'); box('house', SX1 - .07, SX1, CT - .03, CT, KB + .08, KB + .55, 'quartz')
bx0, bx1, bz0, bz1 = SX0 + .07, SX1 - .07, KB + .08, KB + .55
box('house', bx0, bx1, CT - .25, CT - .24, bz0, bz1, 'steel')
for a in ((bx0, bx0 + .01, bz0, bz1), (bx1 - .01, bx1, bz0, bz1)): box('house', a[0], a[1], CT - .25, CT - .03, a[2], a[3], 'steel')
for a in ((bz0, bz0 + .01), (bz1 - .01, bz1)): box('house', bx0, bx1, CT - .25, CT - .03, a[0], a[1], 'steel')
fx = (SX0 + SX1) / 2
cyl('house', fx, CT, CT + .36, KB + .05, .018, 'steel'); cyl('house', fx, CT + .32, CT + .35, KB + .05, .024, 'steel')
tube('house', (fx, CT + .345, KB + .05), (fx, CT + .345, KB + .27), .013, 'steel')
cyl('house', fx, CT + .22, CT + .345, KB + .27, .016, 'steel')
cyl('house', fx, CT - .45, CT - .25, KB + .3, .02, 'pvc')
tube('house', (fx, CT - .47, KB + .1), (fx, CT - .47, KB + .31), .02, 'pvc')
cyl('house', fx, CT - .55, CT - .45, KB + .1, .022, 'pvc')
for dx in (-.16, .16):
  tube('house', (fx + dx, FL + .45, KB), (fx + dx, FL + .45, KB + .06), .009, 'copper'); cyl('house', fx + dx, FL + .44, FL + .47, KB + .07, .018, 'steel')
  cyl('house', fx + dx, FL + .47, CT - .26, KB + .08, .006, 'steel')
# range on the back wall (front toward +z), hood above
box('house', RX0, RX1, FL, CT - .08, KB, KB + .64, 'steel', bevel=.005, seg=1)
box('house', RX0 + .05, RX1 - .05, FL + .2, FL + .72, KB + .62, KB + .645, 'black', bevel=.004, seg=1)     # oven glass
box('house', RX0 + .1, RX1 - .1, FL + .76, FL + .78, KB + .64, KB + .67, 'steel')
box('house', RX0, RX1, CT - .08, CT - .06, KB, KB + .64, 'black')
for xx in (RX0 + .2, RX1 - .2):
  for zz in (KB + .18, KB + .45): cyl('house', xx, CT - .06, CT - .055, zz, .09, 'black', seg=20)
box('house', RX0 - .05, RX1 + .05, FL + 1.75, FL + 1.95, KB, KB + .5, 'steel', bevel=.01, seg=1)            # hood
box('house', (RX0 + RX1) / 2 - .16, (RX0 + RX1) / 2 + .16, FL + 1.95, FL + CH, KB, KB + .3, 'steel')
def uppers(x0, x1, z0, z1, face):
  box('house', x0, x1, FL + 1.45, FL + 2.35, z0, z1, 'cab')
  L = (x1 - x0) if face == '+z' else (z1 - z0); n = max(1, round(L / .45))
  for i in range(n):
    a = (x0 if face == '+z' else z0) + L * i / n + .003; b = a + L / n - .006
    if face == '+z': box('house', a, b, FL + 1.453, FL + 2.347, z1, z1 + .02, 'cab', bevel=.004, seg=1)
    else: box('house', x1, x1 + .02, FL + 1.453, FL + 2.347, a, b, 'cab', bevel=.004, seg=1)
  if face == '+z': box('house', x0, x1, FL + 2.35, FL + CH, z0, z1 + .04, 'cab')
  else: box('house', x0, x1 + .04, FL + 2.35, FL + CH, z0, z1, 'cab')
uppers(X(1.8), RX0 - .05, KB, KB + .35, '+z'); uppers(RX1 + .05, FX0, KB, KB + .35, '+z')
# left wall run (under the side window)
cabs(KL, KL + .6, KB + .6, -1.2, face='+x')
box('house', KL, X(4.5), CT, FL + 1.45, KB, KB + .008, 'bsplash'); box('house', KL, KL + .008, CT, FL + 1.08, KB, -1.2, 'bsplash')
# fridge (tall, stainless, french doors) and a pantry tower beside it
box('house', FX0, FX1, FL, FL + 1.8, KB, KB + .72, 'steel', bevel=.008, seg=2)
box('house', FX0 + .005, (FX0 + FX1) / 2 - .003, FL + .75, FL + 1.78, KB + .72, KB + .745, 'steel', bevel=.006, seg=1)
box('house', (FX0 + FX1) / 2 + .003, FX1 - .005, FL + .75, FL + 1.78, KB + .72, KB + .745, 'steel', bevel=.006, seg=1)
box('house', FX0 + .005, FX1 - .005, FL + .05, FL + .72, KB + .72, KB + .745, 'steel', bevel=.006, seg=1)
for xx in ((FX0 + FX1) / 2 - .04, (FX0 + FX1) / 2 + .04): cyl('house', xx, FL + 1.0, FL + 1.55, KB + .77, .011, 'steel')
box('house', FX0, FX1, FL + 1.8, FL + CH, KB, KB + .62, 'cab'); box('house', FX0 - .02, FX0, FL, FL + CH, KB, KB + .72, 'cab'); box('house', FX1, FX1 + .02, FL, FL + CH, KB, KB + .72, 'cab')
box('house', FX1 + .02, KR, FL, FL + CH, KB, KB + .62, 'cab')                                       # pantry
for a, b in ((FX1 + .025, (FX1 + KR) / 2 - .003), ((FX1 + KR) / 2 + .003, KR - .005)):
  box('house', a, b, FL + .01, FL + 2.3, KB + .62, KB + .64, 'cab', bevel=.004, seg=1)
  box('house', (b - .04) if a < (FX1 + KR) / 2 else (a + .02), (b - .02) if a < (FX1 + KR) / 2 else (a + .04), FL + .9, FL + 1.3, KB + .64, KB + .66, 'steel')
# island (sage green base, quartz waterfall top), seating toward the dining room
IX0, IX1, IZ0, IZ1 = X(1.9), X(4.5), -2.85, -1.85
box('house', IX0 + .03, IX1 - .03, FL + .1, CT - .03, IZ0, IZ1 - .3, 'cab2')
box('house', IX0 + .03, IX1 - .03, FL, FL + .1, IZ0 + .07, IZ1 - .3, 'black')
n = 4
for i in range(n):
  a = IX0 + .03 + (IX1 - IX0 - .06) * i / n + .003; b = a + (IX1 - IX0 - .06) / n - .006
  box('house', a, b, FL + .103, CT - .035, IZ0 - .02, IZ0, 'cab2', bevel=.004, seg=1)
  box('house', (a + b) / 2 - .07, (a + b) / 2 + .07, CT - .09, CT - .08, IZ0 - .045, IZ0 - .02, 'steel')
box('house', IX0, IX1, CT - .03, CT, IZ0 - .03, IZ1, 'quartz', bevel=.004, seg=1)
box('house', IX0, IX0 + .03, FL, CT - .03, IZ0 - .03, IZ1, 'quartz'); box('house', IX1 - .03, IX1, FL, CT - .03, IZ0 - .03, IZ1, 'quartz')
for xx in (X(2.5), X(3.2), X(3.9)):   # counter stools
  cyl('house', xx, FL + .62, FL + .66, IZ1 + .05, .19, 'oak', seg=28)
  for dx, dz in ((-.13, -.1), (.13, -.1), (-.13, .2), (.13, .2)): cyl('house', xx + dx, FL, FL + .62, IZ1 + .05 + dz * .8, .012, 'black', seg=10)
  box('house', xx - .14, xx + .14, FL + .25, FL + .265, IZ1 - .05, IZ1 + .22, 'black')
for xx in (X(2.6), X(3.8)):   # pendants over the island
  cyl('house', xx, FL + 1.75, FL + CH, IZ0 + .5, .004, 'black', seg=8)
  cyl('house', xx, FL + 1.55, FL + 1.75, IZ0 + .5, .17, 'black', r2=.04, seg=32)
  cyl('emit', xx, FL + 1.545, FL + 1.555, IZ0 + .5, .15, 'emit', seg=24)
  LAMPS.append((xx, FL + 1.5, IZ0 + .5, 18))

# ---------------------------------------------------------------- laundry / mud room
LX = X(0) + TE
for z0, z1, dr in ((2.6, 3.27, 'w'), (3.27, 3.94, 'd')):    # washer + dryer on the left wall (front loaders facing +x)
  box('house', LX, LX + .68, FL, FL + .9, z0 + .01, z1 - .01, 'porcelain', bevel=.015, seg=2)
  tube('house', (LX + .68, FL + .48, (z0 + z1) / 2), (LX + .705, FL + .48, (z0 + z1) / 2), .22, 'black' if dr == 'w' else 'steel', seg=32)
  box('house', LX + .66, LX + .69, FL + .78, FL + .87, z0 + .05, z1 - .05, 'black')
box('house', LX, LX + .35, FL + 1.75, FL + 1.78, 2.6, 3.94, 'oak')     # shelf above the window head
cabs(LX, LX + .6, .1, 1.5, face='+x')                                  # folding counter
for zz in (-.05, .35):                                                 # mud bench + hooks by the kitchen wall
  pass
box('house', X(.3), X(2.5), FL, FL + .45, -.3 + TI / 2, -.3 + TI / 2 + .4, 'oak', bevel=.008, seg=1)

# ---------------------------------------------------------------- great room: rugs, TV above the console
TVX = X(11.9) - TI / 2
box('house', TVX - 3.5, TVX - .6, FL, FL + .012, -3.9, -.9, 'rug')
box('house', X(9.2), X(11.2), FL, FL + .012, 3.1, 4.6, 'rug')
box('house', X(3.4), X(5.9), FL, FL + .012, .9, 3.5, 'rug')           # dining rug

WX = X(11.9) + TI / 2 + .028   # in front of the slat headboard wall (built with the decor below)
# ---------------------------------------------------------------- bedrooms
def bed(x0, x1, z0, z1, head):   # head: '-x' / '-z' (headboard side)
  if head == '-x': box('house', x0, x0 + .08, FL, FL + 1.25, z0 - .05, z1 + .05, 'fabric', bevel=.03, seg=3, smooth=True)
  else: box('house', x0 - .05, x1 + .05, FL, FL + 1.25, z0, z0 + .08, 'fabric', bevel=.03, seg=3, smooth=True)
  box('house', x0, x1, FL + .08, FL + .32, z0, z1, 'fabric', bevel=.02, seg=2, smooth=True)                        # frame
  assert head == '-x'
  box('house', x0 + .08, x1 - .02, FL + .32, FL + .555, z0 + .02, z1 - .02, 'linen', bevel=.05, seg=3, smooth=True)          # mattress in its sheet
  k = x0 * 3 + z0; y = FL + .575
  cloth(x0 + .62, x1 - .01, z0, z1, y, (.03, .3, .3, .3), 'linen', k, amp=.018)                                             # duvet, hanging at the foot and both sides
  cloth(x0 + .6, x0 + .86, z0, z1, y + .02, (.03, .035, .27, .27), 'linen', k, amp=.018, out=.012)           # its top edge turned back
  cloth(x0 + 1.12, x0 + 1.52, z0, z1, y + .012, (.014, .014, .33, .33), 'fabric', k, amp=.018, out=.012)   # throw
  W = z1 - z0; n = 2 if W > 1.2 else 1; pw = min(.72, (W - .12) / n)
  for i in range(n):
    c = (z0 + z1) / 2 + (i - (n - 1) / 2) * (pw + .03)
    pillow(x0 + .27, FL + .57, c, pw, .44, .17, tilt=.62, k=k + i); pillow(x0 + .43, FL + .575, c + .015 * (1 - 2 * i), pw * .95, .42, .15, tilt=.3, k=k + i + 5)
def nstand(x0, x1, z0, z1, lamp=True):
  box('house', x0, x1, FL + .1, FL + .58, z0, z1, 'oak', bevel=.008, seg=1)
  for xx in (x0 + .03, x1 - .05):
    for zz in (z0 + .03, z1 - .05): box('house', xx, xx + .02, FL, FL + .1, zz, zz + .02, 'black')
  if lamp:
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    cyl('house', cx, FL + .58, FL + .62, cz, .07, 'black', seg=20); cyl('house', cx, FL + .62, FL + .9, cz, .012, 'black', seg=8)
    cyl('emit', cx, FL + .86, FL + 1.06, cz, .15, 'shade', r2=.12, seg=28)
    LAMPS.append((cx, FL + 1.0, cz, 14))
def dresser(xw, z0, z1):   # against a wall at x = xw (right-hand wall of the room), fronts toward -x
  box('house', xw - .5, xw, FL, FL + .85, z0, z1, 'oak', bevel=.008, seg=1)
  for i in range(3): box('house', xw - .52, xw - .5, FL + .1 + i * .25, FL + .32 + i * .25, z0 + .03, z1 - .03, 'oak', bevel=.004, seg=1)
bed(WX, WX + 2.15, -3.95, -2.15, '-x'); nstand(WX, WX + .45, -4.55, -4.05, lamp=False); nstand(WX, WX + .45, -2.05, -1.55)
box('house', WX + 1.7, WX + 3.2, FL, FL + .012, -4.5, -1.6, 'rug')
dresser(X(15.8) - TI / 2, -4.4, -3.2)
bed(WX, WX + 2.05, 2.25, 3.7, '-x'); nstand(WX, WX + .45, 1.7, 2.15); nstand(WX, WX + .45, 3.8, 4.25, lamp=False)
dresser(X(15.0) - TI / 2, 4.0, 5.0 - .05)
B3 = X(15.0) + TI / 2
bed(B3, B3 + 1.95, 3.5, 4.5, '-x'); nstand(B3, B3 + .42, 2.95, 3.4)
box('house', B3 + 1.9, B3 + 3.0, FL, FL + .012, 3.1, 4.8, 'rug')
# walk-in closet: hanging rod + shelf on the hall-side wall
zz = -.4 - TI / 2 - .3
box('house', X(15.8) + .2, X(W_) - TE, FL + 1.75, FL + 1.78, zz - .3, zz + .3, 'oak')
tube('house', (X(15.8) + .2, FL + 1.68, zz), (X(W_) - TE, FL + 1.68, zz), .013, 'steel')

# ---------------------------------------------------------------- bathrooms
def toilet(x, z, facing):   # facing: unit (dx, dz); tank against the wall behind
  dx, dz = facing
  tx, tz = x - dx * .32, z - dz * .32
  if abs(dz) > 0:
    box('house', x - .22, x + .22, FL + .4, FL + .8, tz - .09, tz + .09, 'porcelain', bevel=.03, seg=3, smooth=True)
    box('house', x - .19, x + .19, FL, FL + .42, min(z - .38 * dz, z + .1 * dz), max(z - .38 * dz, z + .1 * dz), 'porcelain', bevel=.08, seg=3, smooth=True)
  else:
    box('house', tx - .09, tx + .09, FL + .4, FL + .8, z - .22, z + .22, 'porcelain', bevel=.03, seg=3, smooth=True)
    box('house', min(x - .38 * dx, x + .1 * dx), max(x - .38 * dx, x + .1 * dx), FL, FL + .42, z - .19, z + .19, 'porcelain', bevel=.08, seg=3, smooth=True)
def tub(x0, x1, z0, z1):
  box('house', x0, x1, FL, FL + .55, z0, z1, 'porcelain', bevel=.01, seg=1)
  box('house', x0 + .07, x1 - .07, FL + .5, FL + .552, z0 + .07, z1 - .07, 'tilew')
def sink_x(xw, c, mx):   # a sink + faucet + mirror on a vanity against the wall at x = xw, fronts toward +x (mx = +1)
  box('house', xw + .12, xw + .45, CT - .004, CT + .006, c - .2, c + .2, 'porcelain')
  cyl('house', xw + .06, CT, CT + .22, c, .014, 'steel'); tube('house', (xw + .06, CT + .2, c), (xw + .2, CT + .2, c), .01, 'steel')
  box('mirror', xw, xw + .012, FL + 1.2, FL + 2.0, c - .33, c + .33, 'mirror'); box('house', xw - .003, xw + .009, FL + 1.18, FL + 2.02, c - .35, c + .35, 'black')
# primary bath: double vanity on the bedroom wall, shower in the back-right corner, toilet under the back window
PB = dict(x0=X(15.8) + TI / 2, x1=X(W_) - TE, z0=ZB + TE, z1=-2.2 - TI / 2)
cabs(PB['x0'], PB['x0'] + .55, -3.95, -2.45, m='cab2', face='+x', n=4)
for c in (-3.55, -2.85): sink_x(PB['x0'], c, 1)
SH = (PB['x1'] - 1.1, PB['x1'], PB['z0'], PB['z0'] + 1.0)
box('house', SH[0], SH[1], FL, FL + .02, SH[2], SH[3], 'tile')
box('house', SH[0], SH[1], FL + .02, FL + 2.3, SH[2], SH[2] + .01, 'tilew'); box('house', SH[1] - .01, SH[1], FL + .02, FL + 2.3, SH[2], SH[3], 'tilew')
box('glass', SH[0], SH[0] + .01, FL + .02, FL + 2.0, SH[2] + .2, SH[3], 'glass'); box('glass', SH[0], SH[1] - .5, FL + .02, FL + 2.0, SH[3] - .01, SH[3], 'glass')
box('house', SH[0], SH[0] + .015, FL + 2.0, FL + 2.02, SH[2], SH[3], 'black')
cyl('house', (SH[0] + SH[1]) / 2, FL + 2.08, FL + 2.1, SH[2] + .35, .11, 'steel', seg=24); tube('house', ((SH[0] + SH[1]) / 2, FL + 2.12, SH[2]), ((SH[0] + SH[1]) / 2, FL + 2.12, SH[2] + .35), .01, 'steel')
toilet(X(16.35), PB['z0'] + .35, (0, 1))
tub(PB['x1'] - .8, PB['x1'], -3.65, -2.3)
# hall bath: tub along the bed-2 wall, toilet on the outside wall, vanity on the bed-3 wall
HB = dict(x0=X(15.0) + TI / 2, x1=X(W_) - TE, z0=.7 + TI / 2, z1=2.6 - TI / 2)
tub(HB['x0'], HB['x0'] + .78, HB['z0'] + .02, HB['z1'] - .02)
box('house', HB['x0'], HB['x0'] + .01, FL + .55, FL + 2.2, HB['z0'], HB['z1'], 'tilew')
box('house', HB['x0'], HB['x0'] + .8, FL + .55, FL + 2.2, HB['z0'], HB['z0'] + .01, 'tilew'); box('house', HB['x0'], HB['x0'] + .8, FL + .55, FL + 2.2, HB['z1'] - .01, HB['z1'], 'tilew')
tube('house', (HB['x0'] + .82, FL + 2.0, HB['z0']), (HB['x0'] + .82, FL + 2.0, HB['z1']), .012, 'steel')       # curtain rod
box('house', HB['x0'] + .8, HB['x0'] + .82, FL + .6, FL + 1.98, HB['z1'] - .45, HB['z1'] - .05, 'linen')     # curtain pulled back
toilet(HB['x1'] - .35, 1.15, (-1, 0))
VX0, VX1 = X(17.4), X(18.5)
cabs(VX0, VX1, HB['z1'] - .55, HB['z1'], m='cab2', face='-z', n=2)
box('house', (VX0 + VX1) / 2 - .2, (VX0 + VX1) / 2 + .2, CT - .004, CT + .006, HB['z1'] - .45, HB['z1'] - .12, 'porcelain')
box('mirror', (VX0 + VX1) / 2 - .35, (VX0 + VX1) / 2 + .35, FL + 1.2, FL + 2.0, HB['z1'] - .012, HB['z1'], 'mirror')
cyl('house', (VX0 + VX1) / 2, CT, CT + .22, HB['z1'] - .06, .014, 'steel')


# ---------------------------------------------------------------- design: walnut slat walls, LED accents, monstera plants
AREAS = []   # LED strips for the bake: (centre xyz, length axis xyz, normal xyz, length, width, watts)
def slats(axis, w, a0, a1, face, y0=FL, y1=FL + CH, sw=.034, gap=.016, dep=.022):
  """vertical walnut slats on a dark felt backing against a wall plane; axis 'x' = wall at x = w running along z (a0..a1),
  face = +1 / -1 the side they stand out to"""
  n = int((a1 - a0 + gap) / (sw + gap)); a0 += ((a1 - a0) - (n * (sw + gap) - gap)) / 2
  if axis == 'x': box('house', w, w + face * .006, y0, y1, a0 - .01, a0 + n * (sw + gap) - gap + .01, 'felt')
  else: box('house', a0 - .01, a0 + n * (sw + gap) - gap + .01, y0, y1, w, w + face * .006, 'felt')
  for i in range(n):
    b0 = a0 + i * (sw + gap)
    if axis == 'x': box('house', w + face * .006, w + face * (.006 + dep), y0, y1, b0, b0 + sw, 'walnut')
    else: box('house', b0, b0 + sw, y0, y1, w + face * .006, w + face * (.006 + dep), 'walnut')
  return face * (.006 + dep)
def strip(c, ax, nrm, L, W=.02, watts=10, vis=True):
  """an LED strip: a thin glowing bar (seen) + a rectangular area light (baked)"""
  if vis:
    h = [L / 2 * ax[i] + (.006 if ax[i] == 0 else 0) for i in range(3)]
    box('emit', c[0] - h[0], c[0] + h[0], c[1] - h[1], c[1] + h[1], c[2] - h[2], c[2] + h[2], 'led')
  AREAS.append((c, ax, nrm, L, W, watts))
# great room: slat feature wall behind the TV, washed from a floor strip and lit from behind the TV
d = slats('x', TVX, ZB + TE + .05, -.4 - .05, -1)
box('house', TVX + d - .05, TVX + d, FL + 1.25, FL + 1.95, -3.05, -1.75, 'tv', bevel=.006, seg=1)
strip((TVX + d - .03, FL + .03, (ZB + TE - .45) / 2), (0, 0, 1), (0, 1, 0), 4.2, watts=14)
# the light strip round the back of the TV: a thin even rim along its edges, it washes the slats
for y0_, y1_, z0_, z1_, n_ in ((1.95, 1.954, -3.054, -1.746, (0, 1, 0)), (1.246, 1.25, -3.054, -1.746, (0, -1, 0)), (1.25, 1.95, -1.75, -1.746, (0, 0, 1)), (1.25, 1.95, -3.054, -3.05, (0, 0, -1))):
  box('emit', TVX + d - .02, TVX + d, FL + y0_, FL + y1_, z0_, z1_, 'led'); up = n_[1] != 0
  AREAS.append(((TVX + d - .012, FL + (y0_ + y1_) / 2 + n_[1] * .006, (z0_ + z1_) / 2 + n_[2] * .006), (0, 0, 1) if up else (0, 1, 0), n_, 1.24 if up else .64, .02, 4 if up else 2.5))
# primary bedroom: slat headboard wall with a cove light over it
WX0 = X(11.9) + TI / 2
d2 = slats('x', WX0, -4.75, -1.25, 1)
WX = WX0 + d2
strip((WX + .03, FL + CH - .03, -3.0), (0, 0, 1), (0, -1, 0), 3.4, watts=12)
# kitchen: under-cabinet strips and an island toe-kick glow
for x0, x1 in ((X(1.8), RX0 - .05), (RX1 + .05, FX0)):
  strip(((x0 + x1) / 2, FL + 1.443, KB + .3), (1, 0, 0), (0, -1, 0), x1 - x0 - .06, watts=8)
strip(((IX0 + IX1) / 2, FL + .05, IZ0 + .1), (1, 0, 0), (0, -1, 0), IX1 - IX0 - .1, vis=False, watts=5)
box('emit', IX0 + .06, IX1 - .06, FL + .085, FL + .095, IZ0 + .06, IZ0 + .075, 'led')
# primary bath
for c in (-3.55, -2.85):      # a light bar over each mirror
  box('house', PB['x0'], PB['x0'] + .07, FL + 2.075, FL + 2.105, c - .27, c + .27, 'black', bevel=.004, seg=1)
  strip((PB['x0'] + .045, FL + 2.067, c), (0, 0, 1), (.35, -.94, 0), .5, W=.03, watts=7)

def monstera(px, pz, s=1.0, seed=1, face=0.0):
  """a potted monstera: ribbed ceramic pot, stems, split leaves (lobes separated by the classic cuts)"""
  import random; R = random.Random(seed); x, z = X(px), pz
  cyl('house', x, FL, FL + .42 * s, z, .2 * s, 'pot', r2=.23 * s, seg=32)
  cyl('house', x, FL + .4 * s, FL + .405 * s, z, .215 * s, 'mulch', seg=32)
  top = FL + .4 * s
  for i in range(9):
    a = face + (i / 8 - .5) * 2.6 + R.uniform(-.2, .2); h = top + R.uniform(.35, 1.0) * s; rr = R.uniform(.18, .42) * s
    d = Vector((math.cos(a), 0, math.sin(a))); B = (x + d.x * rr, h, z + d.z * rr)
    base = (x + d.x * .03, top, z + d.z * .03); mid = (x + d.x * rr * .5, (top + h) / 2 + .08 * s, z + d.z * rr * .5)
    tube('house', base, mid, .009 * s, 'stem', seg=6); tube('house', mid, B, .008 * s, 'stem', seg=6)
    L = R.uniform(.36, .5) * s; Wd = L * .9; p = R.uniform(.15, .55); droop = R.uniform(.5, .9) / L
    side = Vector((-d.z, 0, d.x))
    def P(u, v):   # u along the midrib (0..L), v across (-1..1 of the half width)
      cu = u * math.cos(p); up = u * math.sin(p) - droop * u * u + .05 * abs(v) * Wd
      return (B[0] + d.x * cu + side.x * v * Wd / 2, B[1] + up, B[2] + d.z * cu + side.z * v * Wd / 2)
    def hw(t): return max(.06, math.sin(math.pi * min(1, t * .92 + .08)) ** .6)
    # a split leaf: a solid band down the middle, and fingers that sweep toward the tip and round off at their ends
    N = 7; tb = [j / N for j in range(N + 1)]; V_ = [P(t * L, 0) for t in (0, .2, .4, .6, .8, .98)]
    for q, (a_, b_) in enumerate(zip(V_, V_[1:])): tube('house', a_, b_, (.0055 - .0009 * q) * s, 'stem', seg=5)
    for sg in (-1, 1):
      I = lambda t: .34 * hw(t)
      band = [[P(t * L, 0), P((t + .012) * L, sg * I(t) * .5), P((t + .03) * L, sg * I(t))] for t in tb[:-1]]
      sheet('house', band if sg > 0 else [q[::-1] for q in band], 'leaf')
      tip = [[P((tb[-2] + (1.12 - tb[-2]) * a) * L, sg * I(tb[-2]) * e * (1 - a ** 1.5)) for e in (0, .5, 1)] for a in (0, .25, .5, .75, 1)]      # the leaf's own point
      sheet('house', tip if sg > 0 else [q[::-1] for q in tip], 'leaf')
      for j in range(N - 1):
        t0, t1 = tb[j], tb[j + 1]; tm = (t0 + t1) / 2; H = hw(tm); rows = []
        for v, w, sw in ((0, 1, 0), (.3, .92, .03), (.6, .86, .075), (.85, .66, .125), (1, .22, .16)):
          c = tm + .03 + sw * (1.15 - .5 * tm); hwid = (t1 - t0) / 2 * w; o = I(tm) + (H - I(tm)) * v
          rows.append([P(min(1.04, c + e * hwid) * L, sg * (I(t0 if e < 0 else t1) if v == 0 and e else o)) for e in (-1, 0, 1)])
        sheet('house', [q[::-1] for q in rows] if sg > 0 else rows, 'leaf')
monstera(11.1, -4.1, 1.1, 3, 3 * math.pi / 4)    # great room, by the slat wall
monstera(3.5, 4.15, .95, 7, -math.pi / 4)       # dining corner (clear of the wall: no leaves through into the garage)
monstera(18.0, 4.3, .85, 11, -3 * math.pi / 4)       # bedroom 3 corner

# ---------------------------------------------------------------- interior character: room colours, mouldings, lived-in pieces
# A thin painted skin (4 mm) is laid over the walls of a room, cut round its doors and windows, so each room can have its own
# colour without splitting the wall slabs; the mouldings (board and batten, wainscot, picture-frame boxes) sit on top of it.
COL.update(p_plum=(.24, .13, .2), p_olive=(.33, .36, .2), p_taupe=(.62, .55, .47), p_clay=(.6, .38, .27), p_sage=(.56, .62, .5))
def _inner(r):
  x0, x1 = r['x']; z0, z1 = r['z']
  return (x0 + (TE if x0 <= 0 else TI / 2), x1 - (TE if x1 >= W_ else TI / 2), z0 + (TE if z0 <= ZB else TI / 2), z1 - (TE if z1 >= ZF else TI / 2))
def side_walls(rk, side):
  r = ROOMS[rk]; x0, x1 = r['x']; z0, z1 = r['z']; ix0, ix1, iz0, iz1 = _inner(r)
  axis = 'x' if side in 'NS' else 'z'; at = {'N': z0, 'S': z1, 'W': x0, 'E': x1}[side]; d = 1 if side in 'NW' else -1
  ra, rb = (ix0, ix1) if axis == 'x' else (iz0, iz1); out = []
  W = [(w[0], w[1], w[2], w[3], w[5], True) for w in EXT] + [(w[0], w[1], w[2], w[3], w[4], False) for w in INT]
  for ax, wat, a, b, ops, ext in W:
    if ax != axis or abs(wat - at) > .05: continue
    lo, hi = max(a, ra), min(b, rb)
    if hi - lo < .08: continue
    out.append(dict(axis=axis, face=wat + d * (TE if ext else TI / 2), d=d, a=lo, b=hi, ops=ops))
  return out
def spans(rk, side, ylo, yhi):
  res = []
  for pc in side_walls(rk, side):
    segs = [(pc['a'], pc['b'])]
    for o in pc['ops']:
      olo = FL + o['lo'] - (.12 if o['kind'] == 'window' else 0); ohi = FL + o['hi'] + TRIM_W + .004
      if ohi <= ylo + 1e-4 or olo >= yhi - 1e-4: continue
      c0, c1 = o['a'] - TRIM_W - .006, o['b'] + TRIM_W + .006; na = []
      for s0, s1 in segs:
        if c1 <= s0 or c0 >= s1: na.append((s0, s1)); continue
        if c0 > s0: na.append((s0, c0))
        if c1 < s1: na.append((c1, s1))
      segs = na
    res += [(pc, s0, s1) for s0, s1 in segs if s1 - s0 > .03]
  return res
def wbx(pc, s0, s1, ya, yb, t0, t1, m, **kw):
  d = pc['d']
  if pc['axis'] == 'x':
    lo, hi = sorted((pc['face'] + d * t0, pc['face'] + d * t1)); box('house', X(s0), X(s1), ya, yb, lo, hi, m, **kw)
  else:
    lo, hi = sorted((X(pc['face']) + d * t0, X(pc['face']) + d * t1)); box('house', lo, hi, ya, yb, s0, s1, m, **kw)
def skin(rk, sides, m, y0=FL + .1, y1=FL + CH, t=.004):
  for side in sides:
    ys = {y0, y1}
    for pc in side_walls(rk, side):
      for o in pc['ops']:
        for y in (FL + o['lo'] - (.12 if o['kind'] == 'window' else 0), FL + o['hi'] + TRIM_W + .004):
          if y0 + .02 < y < y1 - .02: ys.add(y)
    ys = sorted(ys)
    for ya, yb in zip(ys, ys[1:]):
      for pc, s0, s1 in spans(rk, side, ya, yb): wbx(pc, s0, s1, ya, yb, 0, t, m)
def wframe(pc, a, b, ya, yb, w=.03, t0=.004, t1=.014, m='trim'):
  wbx(pc, a, b, ya, ya + w, t0, t1, m); wbx(pc, a, b, yb - w, yb, t0, t1, m); wbx(pc, a, a + w, ya + w, yb - w, t0, t1, m); wbx(pc, b - w, b, ya + w, yb - w, t0, t1, m)
def board_batten(rk, sides, h, above=None):
  skin(rk, sides, 'trim', FL + .1, FL + h, t=.006)
  for side in sides:
    for pc, s0, s1 in spans(rk, side, FL + .1, FL + h):
      L = s1 - s0
      if L < .2: continue
      n = max(1, round(L / .42))
      for i in range(n + 1):
        c = s0 + .03 + (L - .06) * i / n; wbx(pc, c - .028, c + .028, FL + .1, FL + h - .09, .006, .02, 'trim')
      wbx(pc, s0, s1, FL + h - .09, FL + h, .006, .022, 'trim'); wbx(pc, s0, s1, FL + h, FL + h + .022, 0, .036, 'trim', bevel=.004, seg=1)
  if above: skin(rk, sides, above, FL + h + .022, FL + CH)
def wainscot(rk, sides, h=.95, above=None):
  skin(rk, sides, 'trim', FL + .1, FL + h, t=.006)
  for side in sides:
    for pc, s0, s1 in spans(rk, side, FL + .1, FL + h):
      L = s1 - s0
      if L < .2: continue
      n = max(1, round(L / .62)); pw = L / n
      for i in range(n):
        a, b = s0 + i * pw + .07, s0 + (i + 1) * pw - .07
        if b - a > .12: wframe(pc, a, b, FL + .22, FL + h - .15, w=.026, t0=.006, t1=.015)
      wbx(pc, s0, s1, FL + h - .06, FL + h, .006, .024, 'trim', bevel=.005, seg=1); wbx(pc, s0, s1, FL + h, FL + h + .018, 0, .03, 'trim')
  if above: skin(rk, sides, above, FL + h + .018, FL + CH)
def box_mould(rk, sides):
  for side in sides:
    for pc, s0, s1 in spans(rk, side, FL + .12, FL + CH - .08):
      L = s1 - s0
      if L < .5: continue
      n = max(1, round(L / .85)); pw = L / n
      for i in range(n):
        a, b = s0 + i * pw + .09, s0 + (i + 1) * pw - .09
        wframe(pc, a, b, FL + .24, FL + .92); wframe(pc, a, b, FL + 1.08, FL + CH - .22)
ALL = 'NSWE'
board_batten('dining', ALL, 1.05, above='p_plum')                 # dining: low board and batten, plum above
wainscot('entry', ALL, .95, above='p_olive')                      # entry: panelled wainscot, olive above
skin('hall', ALL, 'p_taupe')                                      # hall: warm mushroom, a quiet backdrop for the photos
skin('primary', 'NES', 'p_plum')                                  # primary bedroom: plum round the walnut slat wall
board_batten('bed2', ALL, 1.5, above='p_olive')                   # bedroom 2: tall board and batten, olive above
skin('bed3', ALL, 'p_clay'); box_mould('bed3', 'W')               # bedroom 3: clay, picture-frame moulding behind the bed
skin('laundry', ALL, 'p_sage')                                    # laundry: soft sage
# lived-in pieces ------------------------------------------------------------------------------------------------------------
# entry: a walnut console under the print, a vase of branches, a copper bowl for keys, a basket below, a rug
ex = X(6.5) + TI / 2 + .012
box('house', ex, ex + .34, FL + .78, FL + .82, 3.25, 4.3, 'walnut', bevel=.006, seg=1)
for zz in (3.3, 4.25):
  for xx in (ex + .03, ex + .31): box('house', xx - .015, xx + .015, FL, FL + .78, zz - .015, zz + .015, 'black')
cyl('house', ex + .17, FL + .82, FL + 1.04, 4.17, .055, 'pot', r2=.035)
for dx, dz, hh in ((.0, .05, .42), (.06, -.04, .5), (-.05, .0, .36), (.03, .08, .3)):
  tube('house', (ex + .17, FL + 1.02, 4.17), (ex + .17 + dx, FL + 1.04 + hh, 4.17 + dz), .004, 'walnut', seg=6)
  box('house', ex + .17 + dx - .03, ex + .17 + dx + .03, FL + 1.0 + hh, FL + 1.06 + hh, 4.17 + dz - .012, 4.17 + dz + .012, 'leaf', bevel=.01, seg=1)
cyl('house', ex + .17, FL + .82, FL + .86, 3.42, .1, 'copper', r2=.13)
box('house', ex + .03, ex + .31, FL + .02, FL + .3, 3.5, 3.95, 'oak', bevel=.02, seg=2)
box('house', X(7.05), X(8.35), FL, FL + .012, 3.15, 4.85, 'rug')
# dining: a walnut sideboard under the print, a lamp and a few books on it
sx0, sx1, sz1 = X(4.25), X(5.95), ZF - TE - .03
box('house', sx0, sx1, FL + .14, FL + .78, sz1 - .42, sz1, 'walnut', bevel=.008, seg=1)
for i in range(4): box('house', sx0 + .02 + i * (sx1 - sx0 - .04) / 4 + .01, sx0 + .02 + (i + 1) * (sx1 - sx0 - .04) / 4 - .01, FL + .18, FL + .74, sz1 - .44, sz1 - .42, 'walnut', bevel=.004, seg=1)
for xx in (sx0 + .08, sx1 - .08):
  for zz in (sz1 - .36, sz1 - .06): box('house', xx - .015, xx + .015, FL, FL + .14, zz - .015, zz + .015, 'black')
lx = X(5.75); cyl('house', lx, FL + .78, FL + 1.06, sz1 - .2, .05, 'pot', r2=.03); cyl('emit', lx, FL + 1.06, FL + 1.3, sz1 - .2, .15, 'shade', r2=.11)
LAMPS.append((lx, FL + 1.16, sz1 - .22, 12))
for i, (m_, w_) in enumerate((('felt', .24), ('copper', .21), ('linen', .19))): box('house', X(4.42), X(4.42) + w_, FL + .78 + i * .035, FL + .812 + i * .035, sz1 - .33, sz1 - .16, m_)
# kitchen island: a bowl of oranges at the far end from the phone and the key fob
bx_, bz_ = X(2.38), -2.36; cyl('house', bx_, CT, CT + .07, bz_, .1, 'pot', r2=.16)
for dx, dz in ((0, 0), (.07, .03), (-.06, .04), (.01, -.07)): orb('house', bx_ + dx, CT + .085, bz_ + dz, .041, 'copper')
# primary bedroom: a bench at the foot of the bed; hall: a runner
bx0 = WX + 2.27
box('house', bx0, bx0 + .42, FL + .36, FL + .45, -3.7, -2.4, 'linen', bevel=.02, seg=2)
for xx in (bx0 + .04, bx0 + .38):
  for zz in (-3.64, -2.46): box('house', xx - .015, xx + .015, FL, FL + .36, zz - .015, zz + .015, 'walnut')
box('house', X(12.3), X(18.3), FL, FL + .01, -.18, .48, 'rug')

# ---------------------------------------------------------------- window treatments, styled shelves, finishing touches
# Living and bed rooms: open floor-length drapes on a black rod hung high and wide (it makes the windows read taller).
# Work and wet rooms (kitchen, laundry, baths, hall end): a linen roman shade folded up at the head. Floating oak shelves are
# styled in odd groups: a plant, a stack or row of books, one ceramic, with some air left between them.
COL.update(drape=(.82, .78, .7))
def wpt(pc, s, t):          # world (x, z) of a point s along a wall piece and t out from its face
  return (X(s), pc['face'] + pc['d'] * t) if pc['axis'] == 'x' else (X(pc['face']) + pc['d'] * t, s)
def wins(rk, side, kind='window'):
  return [(pc, o) for pc in side_walls(rk, side) for o in pc['ops'] if o['kind'] == kind and o['a'] >= pc['a'] - .01 and o['b'] <= pc['b'] + .01]
def drapes(rk, side, pw=.27, m='drape', kind='window'):
  for pc, o in wins(rk, side, kind):
    yr = min(FL + o['hi'] + .2, FL + CH - .12); a, b = o['a'] - pw - .05, o['b'] + pw + .05
    a = max(a, pc['a'] + .03); b = min(b, pc['b'] - .03)
    p0, p1 = wpt(pc, a - .0, .085), wpt(pc, b + .0, .085)
    tube('house', (p0[0], yr, p0[1]), (p1[0], yr, p1[1]), .011, 'black', seg=10)
    for s in (a, b):
      q = wpt(pc, s, .085); cyl('house', q[0], yr - .022, yr + .022, q[1], .022, 'black', seg=12)            # finials
    for s in (a + .06, b - .06):
      wbx(pc, s - .012, s + .012, yr - .012, yr + .012, 0, .085, 'black')                                     # brackets
    n = max(3, round(pw / .05))
    for s0, sg in ((a + .035, 1), (b - .035, -1)):
      for i in range(n):
        q = wpt(pc, s0 + sg * i * (pw - .03) / (n - 1), .085 + (.014 if i % 2 else -.012))
        cyl('house', q[0], FL + .015, yr - .012, q[1], .034, m, seg=10, r2=.03)
def roman(rk, side, m='linen'):
  for pc, o in wins(rk, side):
    a, b, top = o['a'] - .05, o['b'] + .05, FL + o['hi'] + .07
    wbx(pc, a, b, top - .05, top, .0, .05, m)                                                                 # head rail
    for i in range(4): wbx(pc, a + .004, b - .004, top - .1 - i * .055, top - .04 - i * .055, .016, .034 + i * .007, m, bevel=.012, seg=2, smooth=True)
import random
def potted(x, y, z, kind, R, s=1.0, pot='pot', out=(0, 0)):
  """a small plant standing at (x, y, z): 'snake' upright blades, 'bush' a rounded clump, 'trail' vines falling toward out=(dx, dz)"""
  r = .05 * s; h = .09 * s
  cyl('house', x, y, y + h, z, r * .8, pot, r2=r, seg=16); cyl('house', x, y + h - .006, y + h - .002, z, r * .92, 'mulch', seg=12)
  ty = y + h - .004
  if kind == 'snake':
    for i in range(7):
      a = i * 2.4 + R.uniform(-.3, .3); d = R.uniform(.0, .6) * r; L = R.uniform(.16, .3) * s; lean = R.uniform(.02, .07) * s
      bx, bz = x + math.cos(a) * d, z + math.sin(a) * d; tx, tz = bx + math.cos(a) * lean, bz + math.sin(a) * lean
      side = (-math.sin(a) * .016 * s, math.cos(a) * .016 * s)
      for k in (1, -1):
        quad('house', [(bx - side[0], ty, bz - side[1]), (bx + side[0], ty, bz + side[1]), (tx + side[0] * .7, ty + L * .7, tz + side[1] * .7), (tx, ty + L, tz)][::k] if k == 1 else
                      [(tx, ty + L, tz), (tx + side[0] * .7, ty + L * .7, tz + side[1] * .7), (bx + side[0], ty, bz + side[1]), (bx - side[0], ty, bz - side[1])], 'leaf')
        quad('house', [(bx - side[0], ty, bz - side[1]), (tx, ty + L, tz), (tx - side[0] * .7, ty + L * .7, tz - side[1] * .7)][::k], 'leaf')
  elif kind == 'bush':
    for i in range(16):
      a = R.uniform(0, math.tau); el = R.uniform(.25, 1.35); L = R.uniform(.07, .13) * s
      d = (math.cos(a) * math.cos(el), math.sin(el), math.sin(a) * math.cos(el)); e = (x + d[0] * L, ty + d[1] * L, z + d[2] * L)
      tube('house', (x, ty, z), e, .0025, 'leaf', seg=4)
      leaf(e, (d[0], d[1] * .6, d[2]), .06 * s, .042 * s)
  else:
    for i in range(6):
      a = math.atan2(out[1], out[0]) + R.uniform(-1.1, 1.1); L = R.uniform(.2, .48) * s; rr = r + R.uniform(.02, .06)
      p = (x + math.cos(a) * rr, ty + .02, z + math.sin(a) * rr); tube('house', (x, ty, z), p, .003, 'leaf', seg=4)
      n = max(3, int(L / .06)); prev = p
      for j in range(1, n + 1):
        q = (p[0] + math.cos(a) * .012 * j, p[1] - L * j / n, p[2] + math.sin(a) * .012 * j); tube('house', prev, q, .0025, 'leaf', seg=4); prev = q
        b = a + (1.1 if j % 2 else -1.1) + R.uniform(-.4, .4); leaf(q, (math.cos(b), -.35, math.sin(b)), .05 * s, .038 * s, bend=.5)
    for i in range(8):
      a = R.uniform(0, math.tau); e = (x + math.cos(a) * r * .9, ty + R.uniform(.02, .06), z + math.sin(a) * r * .9); leaf(e, (math.cos(a), .35, math.sin(a)), .055 * s, .042 * s)
BOOKS = ('felt', 'copper', 'linen', 'p_olive', 'p_plum', 'p_clay', 'walnut', 'p_sage')
def shelf(rk, side, a, b, y, items, seed=1, m='oak', dep=.2):
  """a floating shelf on the wall of a room from a to b (plan coordinate along the wall) at height y above the floor, dressed
  with items: (position 0..1 along it, kind) with kind in snake / bush / trail / books / stack / vase / bowl / frame"""
  R = random.Random(seed); y += FL
  pc = next(p for p in side_walls(rk, side) if p['a'] - .01 <= a and b <= p['b'] + .01)
  wbx(pc, a, b, y, y + .036, 0, dep, m, bevel=.004, seg=1); top = y + .036
  along = (1, 0) if pc['axis'] == 'x' else (0, 1); outv = (0, pc['d']) if pc['axis'] == 'x' else (pc['d'], 0)
  for u, kind in items:
    s = a + (b - a) * u; cx, cz = wpt(pc, s, dep * .52)
    if kind in ('snake', 'bush', 'trail'):
      if kind == 'trail': cx, cz = wpt(pc, s, dep * .68)
      potted(cx, top, cz, kind, R, s=R.uniform(.95, 1.2), pot=R.choice(('pot', 'pot', 'copper', 'felt')), out=outv)
    elif kind == 'books':
      w0 = s - .09
      for i in range(R.randint(4, 6)):
        t = R.uniform(.022, .036); hh = R.uniform(.17, .23); dd = R.uniform(.12, .15)
        wbx(pc, w0, w0 + t, top, top + hh, .02, .02 + dd, R.choice(BOOKS)); w0 += t + .002
    elif kind == 'stack':
      for i in range(3):
        hh = R.uniform(.024, .036); L = R.uniform(.17, .22) - i * .012
        wbx(pc, s - L / 2 + R.uniform(-.01, .01), s + L / 2, top + i * .034, top + i * .034 + hh, .025 + i * .004, .165 - i * .004, R.choice(BOOKS))
      q = wpt(pc, s, dep * .5); cyl('house', q[0], top + .102, top + .13, q[1], .035, 'copper', r2=.045, seg=14)
    elif kind == 'vase':
      hh = R.uniform(.16, .24); cyl('house', cx, top, top + hh * .6, cz, .035, 'pot', r2=.058, seg=18); cyl('house', cx, top + hh * .6, top + hh, cz, .058, 'pot', r2=.024, seg=18)
    elif kind == 'bowl':
      cyl('house', cx, top, top + .05, cz, .045, 'walnut', r2=.085, seg=20)
    elif kind == 'frame':
      wbx(pc, s - .09, s + .09, top, top + .25, .012, .026, 'black'); wbx(pc, s - .075, s + .075, top + .015, top + .235, .026, .028, 'linen')
# drapes: great room (front window and the patio slider), primary bedroom, bedroom 2, bedroom 3 (both windows)
drapes('great', 'N', pw=.3, kind='slider'); drapes('great2', 'S', pw=.25); drapes('primary', 'N'); drapes('bed2', 'S', pw=.23); drapes('bed3', 'S', pw=.22); drapes('bed3', 'E', pw=.22)
# roman shades: kitchen (sink + side), laundry, hall end, both baths (the primary bath's shower window stays bare tile)
roman('kitchen', 'N'); roman('kitchen', 'W'); roman('laundry', 'W'); roman('hall', 'E'); roman('hbath', 'E'); roman('pbath', 'N')
# floating shelves
shelf('kitchen', 'W', -1.0, -.42, 1.42, [(.25, 'trail'), (.72, 'stack')], 1); shelf('kitchen', 'W', -1.0, -.42, 1.84, [(.3, 'vase'), (.72, 'bush')], 2)
shelf('laundry', 'W', .2, 1.4, 1.5, [(.14, 'bush'), (.5, 'books'), (.85, 'trail')], 3); shelf('laundry', 'W', .2, 1.4, 1.92, [(.2, 'bowl'), (.62, 'snake')], 4)
shelf('dining', 'E', 2.75, 4.35, 1.5, [(.12, 'snake'), (.45, 'stack'), (.82, 'trail')], 5, m='walnut'); shelf('dining', 'E', 2.75, 4.35, 1.95, [(.22, 'frame'), (.55, 'vase'), (.85, 'bush')], 6, m='walnut')
shelf('primary', 'S', 14.25, 15.5, 1.45, [(.15, 'trail'), (.52, 'books'), (.88, 'vase')], 7, m='walnut'); shelf('primary', 'S', 14.25, 15.5, 1.87, [(.25, 'frame'), (.7, 'bush')], 8, m='walnut')
shelf('bed2', 'E', 1.5, 2.9, 1.82, [(.12, 'bush'), (.45, 'books'), (.85, 'snake')], 9)
shelf('hbath', 'N', 17.45, 18.35, 1.5, [(.25, 'trail'), (.72, 'vase')], 10); shelf('hbath', 'N', 17.45, 18.35, 1.9, [(.35, 'snake'), (.75, 'bowl')], 11)
shelf('pbath', 'S', 16.05, 16.75, 1.5, [(.3, 'bush'), (.72, 'vase')], 12); shelf('pbath', 'S', 16.05, 16.75, 1.9, [(.5, 'trail')], 13)
# finishing touches: a rug under bedroom 2's bed, towels on bars in both baths, a board and a crock on the kitchen counter
box('house', WX + 1.2, WX + 2.9, FL, FL + .012, 1.75, 4.2, 'rug')
def towels(rk, side, a, b, y=1.15):
  pc = next(p for p in side_walls(rk, side) if p['a'] - .01 <= a and b <= p['b'] + .01); y += FL
  p0, p1 = wpt(pc, a, .06), wpt(pc, b, .06); tube('house', (p0[0], y, p0[1]), (p1[0], y, p1[1]), .009, 'black', seg=8)
  for s in (a + .02, b - .02): wbx(pc, s - .01, s + .01, y - .01, y + .01, 0, .06, 'black')
  n = 2 if b - a > .55 else 1; w = (b - a - .1) / n
  for i in range(n):
    s0 = a + .05 + i * w + .02; wbx(pc, s0, s0 + w - .04, y - .52, y + .014, .038, .084, ('linen', 'p_sage')[i % 2], bevel=.012, seg=2, smooth=True)
towels('pbath', 'S', 17.8, 18.5); towels('hbath', 'S', 15.95, 16.35, 1.2)
kx = KL + .3
box('house', kx - .12, kx + .12, CT, CT + .02, -1.75, -1.4, 'walnut', bevel=.005, seg=1)
cyl('house', kx + .02, CT, CT + .15, -1.98, .055, 'pot', seg=18)
for dx, dz, hh in ((0, 0, .15), (.02, .02, .12), (-.02, .01, .17), (.01, -.02, .1)): tube('house', (kx + .02, CT + .13, -1.98), (kx + .02 + dx * 2, CT + .16 + hh, -1.98 + dz * 2), .006, 'oak', seg=6)

# ---------------------------------------------------------------- the garage: black walls, flake epoxy floor, steel cabinets, a slat wall of tools, bikes
COL.update(gpaint=(.045, .047, .05), gceil=(.78, .78, .76), epoxy=(.42, .43, .45), gcab=(.1, .105, .11), gslat=(.5, .51, .52), toolred=(.55, .07, .05), rubber=(.025, .025, .028), bikeA=(.75, .32, .08), bikeB=(.12, .35, .42))
GI = ZF + .001                                               # the garage's back wall (the house), inner face
# back wall, right of the Garage Door Controller: base cabinets under a butcher-block top, uppers above, a tall locker at the end
gx0, gx1 = X(4.15), X(6.5) - TE - .02
box('house', gx0, gx1 - .62, .05, .14, GI, GI + .5, 'black')
for i in range(3):
  a = gx0 + i * (gx1 - .62 - gx0) / 3; b = gx0 + (i + 1) * (gx1 - .62 - gx0) / 3
  box('house', a + .004, b - .004, .14, .92, GI, GI + .56, 'gcab', bevel=.006, seg=1)
  box('house', a + .06, b - .06, .8, .815, GI + .56, GI + .585, 'steel')                       # pulls
  box('house', a + .004, b - .004, 1.5, 2.2, GI, GI + .34, 'gcab', bevel=.006, seg=1)
  box('house', a + .06, b - .06, 1.53, 1.545, GI + .34, GI + .365, 'steel')
box('house', gx0 - .02, gx1 - .6, .92, .965, GI, GI + .62, 'oak', bevel=.006, seg=1)             # work top
box('house', gx1 - .6, gx1, .05, 2.2, GI, GI + .58, 'gcab', bevel=.006, seg=1)                   # tall locker
box('house', gx1 - .32, gx1 - .305, 1.0, 1.3, GI + .58, GI + .605, 'steel')
strip(((gx0 + gx1 - .6) / 2, 1.49, GI + .2), (1, 0, 0), (0, -1, 0), gx1 - .6 - gx0 - .1, .02, 9)      # task light under the uppers
# a rolling tool chest left of the controller
tx0, tx1 = X(2.05), X(2.8)
box('house', tx0, tx1, .12, .98, GI + .03, GI + .5, 'toolred', bevel=.008, seg=1)
for yy in (.3, .47, .64, .8): box('house', tx0 + .05, tx1 - .05, yy, yy + .012, GI + .5, GI + .52, 'steel')
for xx in (tx0 + .07, tx1 - .07):
  for zz in (GI + .1, GI + .43): cyl('house', xx, .05, .12, zz, .04, 'rubber', seg=12)
box('house', tx0 - .01, tx1 + .01, .98, 1.0, GI + .02, GI + .51, 'rubber')
# right wall (toward the front walk): slat wall with long tools, a hose and a shelf of bins
RWX = X(6.5) - TE                                            # inner face, facing -x
sz0, sz1 = ZF + .5, 8.95
box('house', RWX - .018, RWX, 1.0, 2.25, sz0, sz1, 'gslat')
for i in range(13): box('house', RWX - .024, RWX - .018, 1.0 + i * .096 + .07, 1.0 + i * .096 + .084, sz0, sz1, 'black')    # the slat grooves
def hang(z, head, hm, L=1.25):
  tube('house', (RWX - .06, 2.12, z), (RWX - .06, 2.12 - L, z), .014, 'oak')
  box('house', RWX - .05, RWX - .02, 2.1, 2.14, z - .03, z + .03, 'steel')
  if head == 'shovel': box('house', RWX - .075, RWX - .05, 2.12 - L - .26, 2.12 - L + .02, z - .1, z + .1, hm, bevel=.02, seg=2)
  elif head == 'rake': box('house', RWX - .08, RWX - .05, 2.12 - L - .06, 2.12 - L, z - .2, z + .2, hm)
  elif head == 'broom': box('house', RWX - .1, RWX - .04, 2.12 - L - .12, 2.12 - L, z - .16, z + .16, hm, bevel=.01, seg=1)
hang(sz0 + .3, 'shovel', 'steel'); hang(sz0 + .65, 'rake', 'toolred'); hang(sz0 + 1.0, 'broom', 'walnut'); hang(sz0 + 1.35, 'shovel', 'black', 1.1)
box('house', RWX - .13, RWX - .02, 1.42, 1.82, sz0 + 1.75, sz0 + 2.15, 'leaf', bevel=.06, seg=3)             # coiled garden hose on its hanger
box('house', RWX - .135, RWX - .125, 1.54, 1.7, sz0 + 1.87, sz0 + 2.03, 'black', bevel=.03, seg=2)
box('house', RWX - .36, RWX, 1.55, 1.58, sz0 + 2.45, sz1 - .05, 'oak')                                       # shelf with storage bins
for i, m_ in enumerate(('gcab', 'toolred', 'gcab')):
  z_ = sz0 + 2.5 + i * .33
  if z_ + .28 < sz1 - .05: box('house', RWX - .33, RWX - .03, 1.58, 1.82, z_, z_ + .28, m_, bevel=.012, seg=1)
# left wall: two bikes parked along it (wheels, frame, bars, saddle from tubes)
def bike(z, x, frame, lean=.06):
  r = .335; zf, zr = z + .52, z - .52; y = .05 + r
  for zz in (zf, zr):
    for k in range(14):
      a0 = k * math.tau / 14; a1 = (k + 1) * math.tau / 14
      tube('house', (x, y + r * math.sin(a0), zz + r * math.cos(a0)), (x, y + r * math.sin(a1), zz + r * math.cos(a1)), .019, 'rubber', seg=8)
    for k in range(6):
      a0 = k * math.pi / 6
      tube('house', (x, y + r * math.sin(a0), zz + r * math.cos(a0)), (x, y - r * math.sin(a0), zz - r * math.cos(a0)), .004, 'steel', seg=4)
  bb = (x, y - .02, z - .05); seat = (x, y + .52, z - .2); head = (x, y + .5, z + .36); L = lean
  for p0, p1, rr in ((bb, seat, .017), (bb, head, .02), (seat, head, .017), (seat, (x, y, zr), .012), (bb, (x, y, zr), .012), (head, (x, y, zf), .015)):
    tube('house', p0, p1, rr, frame, seg=10)
  tube('house', (x - .26, y + .6, z + .37), (x + .26, y + .6, z + .37), .012, 'black', seg=8); tube('house', head, (x, y + .6, z + .37), .014, 'steel', seg=8)
  box('house', x - .06, x + .06, y + .56, y + .6, z - .32, z - .08, 'black', bevel=.015, seg=2); tube('house', seat, (x, y + .57, z - .2), .012, 'steel', seg=8)
  tube('house', bb, (x + .09, y - .2, z - .05), .008, 'steel', seg=6)                                          # crank
LWX = X(0) + TE
bike(ZF + 1.25, LWX + .2, 'bikeA'); bike(ZF + 1.55, LWX + .52, 'bikeB')

# ---------------------------------------------------------------- outside at night: garage lanterns, soffit downlights
SPOTS = []   # (x, y, z, watts) pointing down
for px in (.42, 6.08):
  x = X(px); box('house', x - .08, x + .08, 1.85, 2.25, GZ, GZ + .12, 'black', bevel=.01, seg=1)
  box('emit', x - .055, x + .055, 1.9, 2.18, GZ + .121, GZ + .125, 'led'); FXX = (x, 2.05, GZ + .3, 18)
  LAMPS.append(FXX)
for px in (11.2, 13.8, 16.4) + (1.6, 4.9):
  x = X(px); zz = (ZF + .25) if px > 7 else (GZ + .22); yy = EAVE - .13
  cyl('roof', x, yy - .006, yy - .001, zz, .045, 'led', seg=16); SPOTS.append((x, yy - .02, zz, 22))
for px in (2.4, 5.4, 13.9, 16.9):            # back eave: the yard the Outdoor Camera Pro watches
  x = X(px); zz = ZB - .25; yy = EAVE - .13
  cyl('roof', x, yy - .006, yy - .001, zz, .045, 'led', seg=16); SPOTS.append((x, yy - .02, zz, 20))
for px in (8.3, 10.1):                       # under the patio cover
  x = X(px); zz = PATIO['z'][0] + 1.1; yy = EAVE - .103
  cyl('roof', x, yy - .006, yy - .001, zz, .045, 'led', seg=16); SPOTS.append((x, yy - .02, zz, 16))

# ---------------------------------------------------------------- recessed cans + their light (emit discs in the ceilings)
CANS = []
for _x in (X(2.0), X(4.5)):      # the garage: two shop lights just under its ceiling (the roof's soffit board, 2.98 m up, runs right across it: a lamp above that lights nothing)
  box('ceil', _x - .07, _x + .07, EAVE - .17, EAVE - .12, 7.75, 9.15, 'black', bevel=.006, seg=1); strip((_x, EAVE - .173, 8.45), (0, 0, 1), (0, -1, 0), 1.34, W=.1, watts=34)
for k, r in ROOMS.items():
  if r.get('garage'): continue
  x0, x1 = X(r['x'][0]), X(r['x'][1]); z0, z1 = r['z']
  nx, nz = max(1, round((x1 - x0) / 2.4)), max(1, round((z1 - z0) / 2.4))
  for i in range(nx):
    for j in range(nz):
      cx, cz = x0 + (x1 - x0) * (i + .5) / nx, z0 + (z1 - z0) * (j + .5) / nz
      cyl('ceil', cx, FL + CH - .004, FL + CH, cz, .055, 'emit', seg=20); CANS.append((k, cx, cz))

# ---------------------------------------------------------------- finish: objects, UVs (world-metre planar on UVMap)
def finish(g):
  bm = g.bm
  if not bm.faces: return None
  bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
  uv = bm.loops.layers.uv.new('UVMap'); own = bm.loops.layers.uv.get('OWN')
  for f in bm.faces:
    f.normal_update(); n = f.normal; ax, ay, az = abs(n.x), abs(n.y), abs(n.z)   # blender axes: z up
    for l in f.loops:
      p = l.vert.co; x, y, z = p.x, p.z, -p.y          # three coords
      if own and l[own].uv.x > 50: l[uv].uv = (l[own].uv.x - 100, l[own].uv.y); continue
      if az >= ax and az >= ay: l[uv].uv = (x, -z)
      elif ax >= ay: l[uv].uv = ((-z if n.x > 0 else z), y)
      else: l[uv].uv = ((x if -n.y > 0 else -x), y)
  if own: bm.loops.layers.uv.remove(own)
  me = bpy.data.meshes.new(g.name); bm.to_mesh(me); bm.free()
  for n in g.ml: me.materials.append(mat(n))
  o = bpy.data.objects.new(g.name, me); bpy.context.scene.collection.objects.link(o); return o
OBJS = {k: finish(g) for k, g in GR.items()}
import json
FX = [(PLX, py - .12, PLZ, 30)]      # every light in the bake has a fixture you can see
json.dump(dict(cans=CANS, lamps=LAMPS, fx=FX, areas=AREAS, spots=SPOTS, panes=PANES), open(os.path.join(WORK, 'ranch_cans.json'), 'w'))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, 'ranch.blend'))
print('RANCH_OK', {k: (len(o.data.polygons) if o else 0) for k, o in OBJS.items()})
