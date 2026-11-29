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
COL = dict(paint=(.86, .85, .82), ceil=(.9, .9, .89), siding=(.74, .74, .72), batten=(.12, .13, .14), trim=(.9, .9, .88), black=(.03, .03, .035),
  wood=(.45, .32, .21), tile=(.72, .71, .69), tilew=(.85, .85, .84), conc=(.55, .54, .52), drive=(.6, .59, .57), asphalt=(.12, .12, .13),
  grass=(.16, .26, .08), mulch=(.12, .08, .06), roof=(.12, .12, .13), soffit=(.85, .85, .83), cab=(.86, .85, .8), cab2=(.2, .27, .25),
  quartz=(.88, .87, .85), steel=(.55, .55, .55), oak=(.5, .36, .22), linen=(.88, .87, .84), fabric=(.42, .41, .4), rug=(.6, .57, .52),
  porcelain=(.92, .92, .91), door=(.9, .9, .88), extdoor=(.03, .03, .035), stone=(.42, .4, .37), glass=(.1, .12, .13), mirror=(.8, .8, .8),
  emit=(1, .9, .75), tv=(.01, .01, .012), garage=(.25, .26, .27), plant=(.1, .2, .06), shade=(.92, .9, .85), copper=(.6, .4, .25), pvc=(.9, .9, .88))
MATS = {}
def mat(n):
  if n in MATS: return MATS[n]
  m = bpy.data.materials.new(n); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
  b.inputs['Base Color'].default_value = (*COL.get(n, (.7, .7, .7)), 1); b.inputs['Roughness'].default_value = .6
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

def tube(g, p0, p1, r, m, seg=16):
  """cylinder between two three-space points"""
  a, b = T(*p0), T(*p1); d = b - a; L = d.length
  q = Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4()
  gg = GR[g]; r_ = bmesh.ops.create_cone(gg.bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r, depth=L, matrix=Matrix.Translation((a + b) / 2) @ q)
  for f in {f for v in r_['verts'] for f in v.link_faces}: f.material_index = gg.mi(m); f.smooth = len(f.verts) == 4

def quad(g, pts, m):
  g = GR[g]; bm = g.bm; vs = [bm.verts.new(T(*p)) for p in pts]
  f = bm.faces.new(vs); f.material_index = g.mi(m); return f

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
  def face(n3):
    k = n3[2] if axis == 'x' else n3[0]
    if k < 0: return inner
    if k > 0: return outer
    return None
  rev = lambda n3: face(n3) or ('trim' if ext else inner)     # reveals in outside walls are trimmed, inside walls are painted
  def B_(s0, s1, h0, h1, mm=None):
    if axis == 'x': box('house', s0, s1, h0, h1, c0, c1, mm or inner, side=None if mm else rev)
    else: box('house', c0, c1, h0, h1, s0, s1, mm or inner, side=None if mm else rev)
  ops = sorted(ops, key=lambda o: o['a']); s = A
  for o in ops:
    oa, ob = conv(o['a']), conv(o['b'])
    B_(s, oa, y0, y1); s = ob
    lo, hi = FL + o['lo'], FL + o['hi']
    if hi < y1: B_(oa, ob, hi, y1)                      # header
    if o['lo'] > 0: B_(oa, ob, y0, lo)                  # sill wall
    opening(axis, c0, c1, oa, ob, lo, hi, o, inner, outer, ext)
  B_(s, B, y0, y1)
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

def opening(axis, c0, c1, oa, ob, lo, hi, o, inner, outer, ext):
  k = o['kind']; mid = (c0 + c1) / 2
  def bx(s0, s1, h0, h1, d0, d1, m, **kw):
    if axis == 'x': box('house', s0, s1, h0, h1, d0, d1, m, **kw)
    else: box('house', d0, d1, h0, h1, s0, s1, m, **kw)
  def gl(s0, s1, h0, h1, d):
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
    w = .11
    bx(oa - w, oa, lo if k == 'window' else FL - .02, hi + w, d0, d1, 'trim')
    bx(ob, ob + w, lo if k == 'window' else FL - .02, hi + w, d0, d1, 'trim')
    bx(oa - w - .02, ob + w + .02, hi + w, hi + w + .035, d0 - (.01 if side < 0 else 0), d1 + (.01 if side > 0 else 0), 'trim')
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
  if k in ('door', 'open', 'front', 'ext', 'slider'): bx(oa, ob, FL - .005, FL + .006, c0, c1, 'oak' if k in ('door', 'open') else 'stone')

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
  at = X(at) if axis == 'z' else at
  wall(axis, at - TI / 2, at + TI / 2, a, b, ops, 'paint', 'paint')
# the house's left wall above the garage ceiling stays siding-free (inside the garage it is painted): handled by 'gpaint' = same look
COL['gpaint'] = (.82, .82, .8)

# ---------------------------------------------------------------- floors, ceilings
for k, r in ROOMS.items():
  x0, x1 = X(r['x'][0]), X(r['x'][1]); z0, z1 = r['z']
  if r.get('garage'):
    box('house', x0, x1, -.2, .05, z0, z1, 'conc'); box('ceil', x0, x1, EAVE - .05, EAVE, z0, z1, 'gpaint')
    continue
  box('house', x0, x1, FL - .12, FL, z0, z1, r['floor']); box('ceil', x0, x1, FL + CH, FL + CH + .06, z0, z1, 'ceil')
box('house', X(0), X(20.8), -.25, FL - .12, -5, 5, 'conc')          # foundation (shows as a grey band above the grade)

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
  # thickness: a fascia band all round, the soffit underneath
  box('roof', x0, x1, y - th, y, z1 - .03, z1, 'trim'); box('roof', x0, x1, y - th, y, z0, z0 + .03, 'trim')
  box('roof', x0, x0 + .03, y - th, y, z0, z1, 'trim'); box('roof', x1 - .03, x1, y - th, y, z0, z1, 'trim')
  quad('roof', [(x0, y - th, z0), (x1, y - th, z0), (x1, y - th, z1), (x0, y - th, z1)], 'soffit')
  return h
hx0, hx1 = X(0) - OH, X(20.8) + OH
hip(hx0, hx1, -5 - OH, 5 + OH, EAVE + .02)
hip(X(-6.6) - OH, X(0) + .1, -1.4 - OH, 5.6 + OH, EAVE + .02, along='z')
# porch: gable facing the street, board-and-batten in the gable
px0, px1 = X(4.6) - .25, X(8.4) + .25; pz0, pz1 = 5.0, 6.9 + .35; py = EAVE - .05; ph = (px1 - px0) / 2 * (9 / 12); pxc = (px0 + px1) / 2
g = GR['roof']; bm = g.bm
def tri_roof(a, b, c, d, m='roof'):
  f = bm.faces.new([bm.verts.new(T(*p)) for p in (a, b, c, d)]); f.material_index = g.mi(m)
tri_roof((px0, py, pz1), (pxc, py + ph, pz1), (pxc, py + ph, pz0 - 1.2), (px0, py, pz0 - 1.2))
tri_roof((pxc, py + ph, pz1), (px1, py, pz1), (px1, py, pz0 - 1.2), (pxc, py + ph, pz0 - 1.2))
f = bm.faces.new([bm.verts.new(T(*p)) for p in ((px0 + .12, py - .02, pz1 - .12), (px1 - .12, py - .02, pz1 - .12), (pxc, py + ph - .08, pz1 - .12))]); f.material_index = g.mi('batten')
f = bm.faces.new([bm.verts.new(T(*p)) for p in ((px1 - .12, py - .02, pz1 - .12), (px0 + .12, py - .02, pz1 - .12), (pxc, py + ph - .08, pz1 - .12))]); f.material_index = g.mi('batten')
for x_ in (px0, px1):   # rake boards
  pass
box('roof', px0 + .1, px1 - .1, py - .3, py - .02, pz1 - .2, pz1 - .1, 'trim')           # beam
quad('roof', [(px0, py - .02, 5.0), (px1, py - .02, 5.0), (px1, py - .02, pz1), (px0, py - .02, pz1)], 'oak')   # tongue and groove ceiling
for x_ in (X(4.6) + .05, X(8.4) - .05):
  box('house', x_ - .11, x_ + .11, FL, py - .3, 6.68, 6.9, 'trim', bevel=.01, seg=1)
  box('house', x_ - .15, x_ + .15, FL, FL + .55, 6.64, 6.94, 'stone', bevel=.01, seg=1)
box('house', X(4.6), X(8.4), 0, FL, 5.0, 6.9, 'conc')                          # porch slab
box('house', X(5.6), X(6.6), 0, FL - .075, 6.9, 7.2, 'conc')                     # step
# back patio: flat-roofed cover on two posts
qx0, qx1 = X(PATIO['x'][0]), X(PATIO['x'][1]); qz0 = PATIO['z'][0]
box('house', qx0, qx1, -.02, .1, qz0, -5, 'conc')
box('roof', qx0 - .2, qx1 + .2, EAVE - .1, EAVE + .1, qz0 - .25, -5, 'roof')
box('roof', qx0 - .2, qx1 + .2, EAVE - .25, EAVE - .1, qz0 - .25, qz0 - .1, 'trim')
quad('roof', [(qx0 - .2, EAVE - .101, qz0 - .25), (qx1 + .2, EAVE - .101, qz0 - .25), (qx1 + .2, EAVE - .101, -5), (qx0 - .2, EAVE - .101, -5)], 'oak')
for x_ in (qx0 + .1, qx1 - .1): box('house', x_ - .1, x_ + .1, .1, EAVE - .25, qz0 + .02, qz0 + .22, 'trim', bevel=.01, seg=1)

# ---------------------------------------------------------------- ground: lawn, drive, walk, sidewalk, street, beds
sx0, sx1 = X(SITE['x'][0]), X(SITE['x'][1]); sz0, sz1 = SITE['z']; st0, st1 = SITE['street']
box('ground', sx0, sx1, -.1, 0, sz0, st0 - 1.8, 'grass')
box('ground', sx0, sx1, -.1, .02, st0 - 1.8, st0 - .3, 'drive')          # sidewalk
box('ground', sx0, sx1, -.12, -.06, st0, st1, 'asphalt')                  # street
box('ground', sx0, sx1, -.12, .02, st0 - .3, st0, 'conc')                 # curb
box('ground', X(-6.6), X(0), 0, .045, 5.6, st0 - 1.8, 'drive')            # driveway
box('ground', X(5.6), X(6.6), 0, .03, 7.2, 9.0, 'drive')                  # walk to the drive
box('ground', X(.0), X(6.6), 0, .03, 8.0, 9.0, 'drive')
for x0_, x1_ in ((0, 4.5), (8.5, 20.8)):                                  # beds along the front
  box('ground', X(x0_), X(x1_), 0, .055, 5.0, 6.1, 'mulch')

# ---------------------------------------------------------------- kitchen (back wall run, range on the left wall, tall fridge, island)
FLY = FL
KB = -5 + TE                      # back wall inner face
KL = X(0) + TE                    # left wall inner face
def cabs(x0, x1, z0, z1, y0=FL, y1=FL + .87, m='cab', face='+z', n=None, drawers=False, top='quartz', toe=True):
  """a run of base cabinets x0..x1 / z0..z1 with fronts on 'face', and a counter"""
  box('house', x0, x1, y0 + (.1 if toe else 0), y1, z0, z1, m)
  if toe:   # recessed toe kick
    if face == '+z': box('house', x0, x1, y0, y0 + .1, z0, z1 - .07, 'black')
    elif face == '-z': box('house', x0, x1, y0, y0 + .1, z0 + .07, z1, 'black')
    elif face == '+x': box('house', x0, x1 - .07, y0, y0 + .1, z0, z1, 'black')
  L = (x1 - x0) if face in ('+z', '-z') else (z1 - z0); n = n or max(1, round(L / .6))
  for i in range(n):
    a = (x0 if face in ('+z', '-z') else z0) + L * i / n + .003; b = a + L / n - .006
    rows = [(y0 + .1 + .003, y1 - .2), (y1 - .19, y1 - .005)] if not drawers else [(y0 + .1 + .003, y0 + .35), (y0 + .36, y0 + .6), (y0 + .61, y1 - .005)]
    for (h0, h1) in rows:
      if face == '+z': box('house', a, b, h0, h1, z1, z1 + .02, m, bevel=.004, seg=1); box('house', (a+b)/2 - .07, (a+b)/2 + .07, h1 - .05, h1 - .04, z1 + .02, z1 + .045, 'steel')
      elif face == '-z': box('house', a, b, h0, h1, z0 - .02, z0, m, bevel=.004, seg=1)
      elif face == '+x': box('house', x1, x1 + .02, h0, h1, a, b, m, bevel=.004, seg=1); box('house', x1 + .02, x1 + .045, h1 - .05, h1 - .04, (a+b)/2 - .07, (a+b)/2 + .07, 'steel')
  if top:
    ox = .03
    if face == '+z': box('house', x0, x1, y1, y1 + .03, z0, z1 + .02 + ox, top, bevel=.004, seg=1)
    elif face == '+x': box('house', x0, x1 + .02 + ox, y1, y1 + .03, z0, z1, top, bevel=.004, seg=1)
CT = FL + .87 + .03                # counter top
SX0, SX1 = X(1.85), X(2.75)        # sink base (open doors: the Water Sensor sits inside)
cabs(KL, SX0, KB, KB + .6, face='+z')
cabs(SX1, X(3.95), KB, KB + .6, face='+z', drawers=True, n=2)
# sink base: hollow, doors open 90 degrees
box('house', SX0, SX1, FL, FL + .1, KB, KB + .53, 'black'); box('house', SX0, SX1, FL + .1, FL + .118, KB, KB + .58, 'cab')
box('house', SX0, SX1, FL + .118, CT - .03, KB, KB + .015, 'cab')                         # back panel
box('house', SX0, SX1, CT - .2, CT - .03, KB + .56, KB + .6, 'cab')                         # top rail
box('house', SX0 - .003, SX0 + .018, FL + .1, CT - .03, KB, KB + .6, 'cab'); box('house', SX1 - .018, SX1 + .003, FL + .1, CT - .03, KB, KB + .6, 'cab')
box('house', SX0 - .02, SX0, FL + .12, CT - .21, KB + .6, KB + .6 + .44, 'cab', bevel=.004, seg=1)
box('house', SX1, SX1 + .02, FL + .12, CT - .21, KB + .6, KB + .6 + .44, 'cab', bevel=.004, seg=1)
# counter with the sink hole, steel bowl, faucet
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
# plumbing under the sink: tailpiece, trap, drain to the wall, angle stops and braided lines
cyl('house', fx, CT - .45, CT - .25, KB + .3, .02, 'pvc')
tube('house', (fx, CT - .47, KB + .1), (fx, CT - .47, KB + .31), .02, 'pvc')
cyl('house', fx, CT - .55, CT - .45, KB + .1, .022, 'pvc')
for dx in (-.16, .16):
  tube('house', (fx + dx, FL + .45, KB), (fx + dx, FL + .45, KB + .06), .009, 'copper'); cyl('house', fx + dx, FL + .44, FL + .47, KB + .07, .018, 'steel')
  cyl('house', fx + dx, FL + .47, CT - .26, KB + .08, .006, 'steel')
# range on the left wall, hood, cabinets either side
RZ0, RZ1 = -3.4, -2.64
cabs(KL, KL + .6, KB + .6, RZ0, face='+x')
cabs(KL, KL + .6, RZ1, -1.45, face='+x', drawers=True)
box('house', KL, KL + .64, FL, CT - .08, RZ0, RZ1, 'steel', bevel=.005, seg=1)
box('house', KL + .62, KL + .645, FL + .2, FL + .72, RZ0 + .05, RZ1 - .05, 'black', bevel=.004, seg=1)     # oven glass
box('house', KL + .64, KL + .67, FL + .76, FL + .78, RZ0 + .1, RZ1 - .1, 'steel')
box('house', KL, KL + .64, CT - .08, CT - .06, RZ0, RZ1, 'black')
for zz in (RZ0 + .2, RZ1 - .2):
  for xx in (KL + .18, KL + .45): cyl('house', xx, CT - .06, CT - .055, zz, .09, 'black', seg=20)
box('house', KL, KL + .5, FL + 1.75, FL + 1.95, RZ0 - .05, RZ1 + .05, 'steel', bevel=.01, seg=1)            # hood
box('house', KL, KL + .3, FL + 1.95, FL + CH, (RZ0 + RZ1) / 2 - .16, (RZ0 + RZ1) / 2 + .16, 'steel')
# uppers on the back wall (either side of the window) and the left wall (either side of the hood)
def uppers(x0, x1, z0, z1, face):
  box('house', x0, x1, FL + 1.45, FL + 2.35, z0, z1, 'cab')
  L = (x1 - x0) if face == '+z' else (z1 - z0); n = max(1, round(L / .45))
  for i in range(n):
    a = (x0 if face == '+z' else z0) + L * i / n + .003; b = a + L / n - .006
    if face == '+z': box('house', a, b, FL + 1.453, FL + 2.347, z1, z1 + .02, 'cab', bevel=.004, seg=1)
    else: box('house', x1, x1 + .02, FL + 1.453, FL + 2.347, a, b, 'cab', bevel=.004, seg=1)
  if face == '+z': box('house', x0, x1, FL + 2.35, FL + CH, z0, z1 + .04, 'cab')
  else: box('house', x0, x1 + .04, FL + 2.35, FL + CH, z0, z1, 'cab')
uppers(KL, X(1.4), KB, KB + .35, '+z'); uppers(X(3.2), X(3.95), KB, KB + .35, '+z')
uppers(KL, KL + .35, KB + .35, RZ0 - .15, '+x'); uppers(KL, KL + .35, RZ1 + .15, -1.45, '+x')
# subway backsplash between counter and uppers
box('house', KL, X(3.95), CT, FL + 1.45, KB, KB + .008, 'tilew'); box('house', KL, KL + .008, CT, FL + 1.45, KB, -1.45, 'tilew')
# fridge (tall, stainless, french doors) and a pantry tower beside it
FX0, FX1 = X(3.95), X(4.88)
box('house', FX0, FX1, FL, FL + 1.8, KB, KB + .72, 'steel', bevel=.008, seg=2)
box('house', FX0 + .005, (FX0 + FX1) / 2 - .003, FL + .75, FL + 1.78, KB + .72, KB + .745, 'steel', bevel=.006, seg=1)
box('house', (FX0 + FX1) / 2 + .003, FX1 - .005, FL + .75, FL + 1.78, KB + .72, KB + .745, 'steel', bevel=.006, seg=1)
box('house', FX0 + .005, FX1 - .005, FL + .05, FL + .72, KB + .72, KB + .745, 'steel', bevel=.006, seg=1)
for xx in ((FX0 + FX1) / 2 - .04, (FX0 + FX1) / 2 + .04): cyl('house', xx, FL + 1.0, FL + 1.55, KB + .77, .011, 'steel')
box('house', FX0, FX1, FL + 1.8, FL + CH, KB, KB + .62, 'cab'); box('house', FX0 - .02, FX0, FL, FL + CH, KB, KB + .72, 'cab'); box('house', FX1, FX1 + .02, FL, FL + CH, KB, KB + .72, 'cab')
# island (sage green base, quartz waterfall top), seating on the dining side
IX0, IX1, IZ0, IZ1 = X(1.2), X(3.6), -2.25, -1.25
box('house', IX0 + .03, IX1 - .03, FL + .1, CT - .03, IZ0, IZ1 - .3, 'cab2')
box('house', IX0 + .03, IX1 - .03, FL, FL + .1, IZ0 + .07, IZ1 - .3, 'black')
n = 4
for i in range(n):
  a = IX0 + .03 + (IX1 - IX0 - .06) * i / n + .003; b = a + (IX1 - IX0 - .06) / n - .006
  box('house', a, b, FL + .103, CT - .035, IZ0 - .02, IZ0, 'cab2', bevel=.004, seg=1)
  box('house', (a + b) / 2 - .07, (a + b) / 2 + .07, CT - .09, CT - .08, IZ0 - .045, IZ0 - .02, 'steel')
box('house', IX0, IX1, CT - .03, CT, IZ0 - .03, IZ1, 'quartz', bevel=.004, seg=1)
box('house', IX0, IX0 + .03, FL, CT - .03, IZ0 - .03, IZ1, 'quartz'); box('house', IX1 - .03, IX1, FL, CT - .03, IZ0 - .03, IZ1, 'quartz')
for xx in (X(1.75), X(2.4), X(3.05)):   # counter stools
  cyl('house', xx, FL + .62, FL + .66, IZ1 + .05, .19, 'oak', seg=28)
  for dx, dz in ((-.13, -.1), (.13, -.1), (-.13, .2), (.13, .2)): cyl('house', xx + dx, FL, FL + .62, IZ1 + .05 + dz * .8, .012, 'black', seg=10)
  box('house', xx - .14, xx + .14, FL + .25, FL + .265, IZ1 - .05, IZ1 + .22, 'black')
# pendants over the island
for xx in (X(1.8), X(3.0)):
  cyl('house', xx, FL + 1.75, FL + CH, IZ0 + .5, .004, 'black', seg=8)
  cyl('house', xx, FL + 1.55, FL + 1.75, IZ0 + .5, .17, 'black', r2=.04, seg=32)
  cyl('emit', xx, FL + 1.545, FL + 1.555, IZ0 + .5, .15, 'emit', seg=24)

# ---------------------------------------------------------------- laundry, office
LX = X(0) + TE
for i, (z0, z1) in enumerate(((1.6, 2.3), (3.5, 4.2))):
  pass
for z0, z1, dr in ((3.45, 4.12, 'w'), (4.12, 4.79, 'd')):    # washer + dryer against the left wall (front loaders facing +x)
  box('house', LX, LX + .68, FL, FL + .9, z0 + .01, z1 - .01, 'porcelain', bevel=.015, seg=2)
  tube('house', (LX + .68, FL + .48, (z0 + z1) / 2), (LX + .705, FL + .48, (z0 + z1) / 2), .22, 'black' if dr == 'w' else 'steel', seg=32)   # door ring (axis x: x param is height)
  box('house', LX + .66, LX + .69, FL + .78, FL + .87, z0 + .05, z1 - .05, 'black')
box('house', LX, LX + .35, FL + 1.55, FL + 1.58, 3.45, 4.79, 'oak')    # shelf
box('house', LX, LX + .6, FL, FL + .87, 1.0, 2.2, 'cab'); box('house', LX, LX + .63, FL + .87, FL + .9, 1.0, 2.2, 'quartz')
OX0 = X(2.4) + TI / 2
box('house', OX0, OX0 + .6, FL + .72, FL + .76, 3.0, 4.6, 'oak', bevel=.006, seg=1)   # desk
for zz in (3.05, 4.55): box('house', OX0 + .02, OX0 + .58, FL, FL + .72, zz - .02, zz + .02, 'black')
box('house', OX0 + .08, OX0 + .1, FL + .9, FL + 1.25, 3.55, 4.1, 'tv')                  # monitor
box('house', OX0 + .1, OX0 + .2, FL + .76, FL + .78, 3.75, 3.9, 'black')
cyl('house', OX0 + 1.05, FL + .45, FL + .52, 3.8, .26, 'black', seg=24); box('house', OX0 + 1.25, OX0 + 1.3, FL + .5, FL + 1.05, 3.6, 4.0, 'black', bevel=.02, seg=2)
cyl('house', OX0 + 1.05, FL + .05, FL + .45, 3.8, .025, 'steel', seg=12)

# ---------------------------------------------------------------- living: rug, TV above the console, a reading corner
box('house', X(9.6), X(11.9), FL, FL + .012, -3.7, -.9, 'rug')
box('house', X(12.4) - TI / 2 - .05, X(12.4) - TI / 2, FL + 1.25, FL + 1.95, -2.95, -1.65, 'tv', bevel=.006, seg=1)
box('house', X(9.8), X(11.4), FL, FL + .012, 2.2, 4.2, 'rug')

# ---------------------------------------------------------------- bedrooms
def bed(x0, x1, z0, z1, head):   # head: '-x' / '+x' / '-z' (headboard side)
  if head == '-x': hb = lambda: box('house', x0, x0 + .08, FL, FL + 1.25, z0 - .05, z1 + .05, 'fabric', bevel=.03, seg=3, smooth=True)
  elif head == '-z': hb = lambda: box('house', x0 - .05, x1 + .05, FL, FL + 1.25, z0, z0 + .08, 'fabric', bevel=.03, seg=3, smooth=True)
  hb()
  i0 = .08
  box('house', x0, x1, FL + .08, FL + .32, z0, z1, 'fabric', bevel=.02, seg=2, smooth=True)                        # frame
  box('house', x0 + .02, x1 - .02, FL + .32, FL + .55, z0 + .02, z1 - .02, 'linen', bevel=.06, seg=3, smooth=True)   # mattress + duvet
  if head == '-x':
    box('house', x0 + .55, x1 + .02, FL + .4, FL + .58, z0 - .01, z1 + .01, 'linen', bevel=.07, seg=3, smooth=True)  # duvet fold
    box('house', x0 + .95, x0 + 1.35, FL + .55, FL + .6, z0 - .015, z1 + .015, 'fabric', bevel=.02, seg=2, smooth=True)   # throw
    for zz in ((z0 + .12, (z0 + z1) / 2 - .03), ((z0 + z1) / 2 + .03, z1 - .12)):
      box('house', x0 + .12, x0 + .48, FL + .55, FL + .7, zz[0], zz[1], 'linen', bevel=.06, seg=3, smooth=True)
  else:
    box('house', x0 - .01, x1 + .01, FL + .4, FL + .58, z0 + .55, z1 + .02, 'linen', bevel=.07, seg=3, smooth=True)
    for xx in ((x0 + .12, (x0 + x1) / 2 - .03), ((x0 + x1) / 2 + .03, x1 - .12)):
      box('house', xx[0], xx[1], FL + .55, FL + .7, z0 + .12, z0 + .48, 'linen', bevel=.06, seg=3, smooth=True)
def nstand(x0, x1, z0, z1, lamp=True):
  box('house', x0, x1, FL + .1, FL + .58, z0, z1, 'oak', bevel=.008, seg=1)
  for xx in (x0 + .03, x1 - .05):
    for zz in (z0 + .03, z1 - .05): box('house', xx, xx + .02, FL, FL + .1, zz, zz + .02, 'black')
  if lamp:
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    cyl('house', cx, FL + .58, FL + .62, cz, .07, 'black', seg=20); cyl('house', cx, FL + .62, FL + .9, cz, .012, 'black', seg=8)
    cyl('emit', cx, FL + .86, FL + 1.06, cz, .15, 'shade', r2=.12, seg=28)
WX = X(12.4) + TI / 2
bed(WX, WX + 2.15, -3.85, -2.05, '-x'); nstand(WX, WX + .45, -4.45, -3.95); nstand(WX, WX + .45, -1.95, -1.45, lamp=False)
box('house', WX + 1.7, WX + 3.2, FL, FL + .012, -4.4, -1.5, 'rug')
box('house', X(16.6) - TI / 2 - .5, X(16.6) - TI / 2, FL, FL + .85, -3.6, -2.4, 'oak', bevel=.008, seg=1)       # dresser
for i in range(3): box('house', X(16.6) - TI / 2 - .52, X(16.6) - TI / 2 - .5, FL + .1 + i * .25, FL + .32 + i * .25, -3.57, -2.43, 'oak', bevel=.004, seg=1)
# bedroom 2 (bed against the hall bath wall, head at -x... the left wall is the living/hall wall x=12.4): head against x=12.4
bed(WX, WX + 2.05, 1.7, 3.15, '-x'); nstand(WX, WX + .45, 1.15, 1.6); nstand(WX, WX + .45, 3.25, 3.7, lamp=False)
box('house', X(15.8) - TI / 2 - .5, X(15.8) - TI / 2, FL, FL + .8, 3.6, 4.6, 'oak', bevel=.008, seg=1)
# bedroom 3: head against the right outside wall? keep it against the linen wall (x = 17.8)
B3 = X(17.8) + TI / 2
bed(B3, B3 + 1.95, 1.0, 2.0, '-x'); nstand(B3, B3 + .42, .45, .9)
box('house', B3 + 1.8, B3 + 2.8, FL, FL + .012, 1.0, 3.0, 'rug')
# walk-in closet: hanging rods + shelves on the back (hall-side) wall
for zz in (-1.0 - TI / 2 - .3,):
  box('house', X(16.6) + .2, X(20.8) - TE, FL + 1.75, FL + 1.78, zz - .3, zz + .3, 'oak')
  tube('house', (X(16.6) + .2, FL + 1.68, zz), (X(20.8) - TE, FL + 1.68, zz), .013, 'steel')   # this uses axis x: (height, from, to, z)

# ---------------------------------------------------------------- bathrooms
def vanity(x0, x1, z0, z1, face, sinks=1):
  cabs(x0, x1, z0, z1, face=face, n=2 * sinks, top='quartz')
  for i in range(sinks):
    if face == '+z':
      c = x0 + (x1 - x0) * (i + .5) / sinks
      box('house', c - .22, c + .22, CT - .005, CT + .005, z0 + .12, z0 + .5, 'porcelain')
      cyl('house', c, CT, CT + .22, z0 + .06, .014, 'steel'); tube('house', (c, CT + .2, z0 + .06), (c, CT + .2, z0 + .2), .01, 'steel')
      box('mirror', c - .38, c + .38, FL + 1.25, FL + 2.05, z0, z0 + .012, 'mirror')
      box('house', c - .4, c + .4, FL + 1.23, FL + 2.07, z0 - .003, z0 + .009, 'black')
      cyl('house', c, FL + 2.12, FL + 2.18, z0 + .08, .03, 'black')
    elif face == '-x':
      pass
def toilet(x, z, facing):   # facing: unit (dx, dz)
  dx, dz = facing
  bx0, bz0 = x - .2 * abs(dz) - .19 * abs(dx), z
  # tank against the wall, bowl toward the room
  tx, tz = x - dx * .32, z - dz * .32
  if abs(dz) > 0:
    box('house', x - .22, x + .22, FL + .4, FL + .8, tz - .09, tz + .09, 'porcelain', bevel=.03, seg=3, smooth=True)
    box('house', x - .19, x + .19, FL, FL + .42, z - .3 * dz - .08 * dz, z + .1 * dz, 'porcelain', bevel=.08, seg=3, smooth=True)
  else:
    box('house', tx - .09, tx + .09, FL + .4, FL + .8, z - .22, z + .22, 'porcelain', bevel=.03, seg=3, smooth=True)
    box('house', min(x - .38 * dx, x + .1 * dx), max(x - .38 * dx, x + .1 * dx), FL, FL + .42, z - .19, z + .19, 'porcelain', bevel=.08, seg=3, smooth=True)
def tub(x0, x1, z0, z1):
  box('house', x0, x1, FL, FL + .55, z0, z1, 'porcelain', bevel=.01, seg=1)
  box('house', x0 + .07, x1 - .07, FL + .5, FL + .552, z0 + .07, z1 - .07, 'tilew')    # water-less inner floor read (flat)
# primary bath: double vanity on the closet wall (z = -2.6) facing -z ... keep fronts facing into the room
PB = dict(x0=X(16.6) + TI / 2, x1=X(20.8) - TE, z0=-5 + TE, z1=-2.6 - TI / 2)
vz1 = PB['z1']
box('house', PB['x0'] + .6, PB['x0'] + 2.2, FL + .1, FL + .87, vz1 - .55, vz1, 'cab2')
for i in range(4): a = PB['x0'] + .6 + i * .4 + .003; box('house', a, a + .394, FL + .103, FL + .867, vz1 - .57, vz1 - .55, 'cab2', bevel=.004, seg=1)
box('house', PB['x0'] + .58, PB['x0'] + 2.22, CT - .03, CT, vz1 - .58, vz1, 'quartz')
for c in (PB['x0'] + 1.0, PB['x0'] + 1.8):
  box('house', c - .2, c + .2, CT - .004, CT + .006, vz1 - .45, vz1 - .12, 'porcelain')
  cyl('house', c, CT, CT + .22, vz1 - .06, .014, 'steel'); tube('house', (c, CT + .2, vz1 - .2), (c, CT + .2, vz1 - .06), .01, 'steel')
  box('mirror', c - .33, c + .33, FL + 1.2, FL + 2.0, vz1 - .012, vz1, 'mirror'); box('house', c - .35, c + .35, FL + 1.18, FL + 2.02, vz1 - .009, vz1 + .003, 'black')
# shower in the back-right corner: tile walls, glass panel, rain head
SH = (PB['x1'] - 1.2, PB['x1'], PB['z0'], PB['z0'] + 1.0)
box('house', SH[0], SH[1], FL, FL + .02, SH[2], SH[3], 'tile')
box('house', SH[0], SH[1], FL + .02, FL + 2.3, SH[2], SH[2] + .01, 'tilew'); box('house', SH[1] - .01, SH[1], FL + .02, FL + 2.3, SH[2], SH[3], 'tilew')
box('glass', SH[0], SH[0] + .01, FL + .02, FL + 2.0, SH[2] + .2, SH[3], 'glass'); box('glass', SH[0], SH[1] - .5, FL + .02, FL + 2.0, SH[3] - .01, SH[3], 'glass')
box('house', SH[0], SH[0] + .015, FL + 2.0, FL + 2.02, SH[2], SH[3], 'black')
cyl('house', (SH[0] + SH[1]) / 2, FL + 2.08, FL + 2.1, SH[2] + .35, .11, 'steel', seg=24); tube('house', ((SH[0] + SH[1]) / 2, FL + 2.12, SH[2]), ((SH[0] + SH[1]) / 2, FL + 2.12, SH[2] + .35), .01, 'steel')
# freestanding-look tub under the window, toilet by the bedroom wall
tub(X(18.4), X(19.95), PB['z0'] + .02, PB['z0'] + .8)
toilet(PB['x0'] + .35, -4.55 + .1, (1, 0))
# hall bath: tub across the back (linen wall z=2.8), vanity on the bed-2 wall, toilet on the bed-3 wall
HB = dict(x0=X(15.8) + TI / 2, x1=X(17.8) - TI / 2, z0=.1 + TI / 2, z1=2.8 - TI / 2)
tub(HB['x0'], HB['x1'], HB['z1'] - .78, HB['z1'])
box('house', HB['x0'], HB['x1'], FL + .55, FL + 2.2, HB['z1'] - .01, HB['z1'], 'tilew')
box('house', HB['x0'], HB['x0'] + .01, FL + .55, FL + 2.2, HB['z1'] - .78, HB['z1'], 'tilew'); box('house', HB['x1'] - .01, HB['x1'], FL + .55, FL + 2.2, HB['z1'] - .78, HB['z1'], 'tilew')
tube('house', (HB['x0'], FL + 2.0, HB['z1'] - .8), (HB['x1'], FL + 2.0, HB['z1'] - .8), .012, 'steel')       # curtain rod
box('house', HB['x0'] + .3, HB['x0'] + .32, FL + .6, FL + 1.98, HB['z1'] - .82, HB['z1'] - .5, 'linen')   # curtain pulled back
box('house', HB['x0'], HB['x0'] + .55, FL + .1, FL + .87, HB['z0'] + .25, HB['z0'] + 1.15, 'cab2')
for a, b in ((HB['z0'] + .253, HB['z0'] + .697), (HB['z0'] + .703, HB['z0'] + 1.147)): box('house', HB['x0'] + .55, HB['x0'] + .57, FL + .103, FL + .867, a, b, 'cab2', bevel=.004, seg=1)
box('house', HB['x0'], HB['x0'] + .58, CT - .03, CT, HB['z0'] + .23, HB['z0'] + 1.17, 'quartz')
box('house', HB['x0'] + .12, HB['x0'] + .45, CT - .004, CT + .006, HB['z0'] + .5, HB['z0'] + .9, 'porcelain')
box('mirror', HB['x0'], HB['x0'] + .012, FL + 1.2, FL + 2.0, HB['z0'] + .35, HB['z0'] + 1.05, 'mirror')
toilet(HB['x1'] - .35, HB['z0'] + 1.0, (-1, 0))

# ---------------------------------------------------------------- recessed cans + their light (emit discs in the ceilings)
CANS = []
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
  uv = bm.loops.layers.uv.new('UVMap')
  for f in bm.faces:
    f.normal_update(); n = f.normal; ax, ay, az = abs(n.x), abs(n.y), abs(n.z)   # blender axes: z up
    for l in f.loops:
      p = l.vert.co; x, y, z = p.x, p.z, -p.y          # three coords
      if az >= ax and az >= ay: l[uv].uv = (x, -z)
      elif ax >= ay: l[uv].uv = ((-z if n.x > 0 else z), y)
      else: l[uv].uv = ((x if -n.y > 0 else -x), y)
  me = bpy.data.meshes.new(g.name); bm.to_mesh(me); bm.free()
  for n in g.ml: me.materials.append(mat(n))
  o = bpy.data.objects.new(g.name, me); bpy.context.scene.collection.objects.link(o); return o
OBJS = {k: finish(g) for k, g in GR.items()}
import json
json.dump(dict(cans=CANS), open(os.path.join(WORK, 'ranch_cans.json'), 'w'))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, 'ranch.blend'))
print('RANCH_OK', {k: (len(o.data.polygons) if o else 0) for k, o in OBJS.items()})
