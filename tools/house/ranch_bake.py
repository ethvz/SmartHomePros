# Lightmap UVs, export and Cycles bake for the ranch:  blender -b -P ranch_bake.py -- [--samples N] [--scale 1] [--nobake] [--sets night,day]
# Needs $HOUSE_WORK/ranch.blend (ranch.py) and the stock furniture glbs in $HOUSE_WORK/mdl (extracted from the pack).
# Writes $HOUSE_WORK/ranch.glb and {bake,bake_day}/{int,ext,gnd}.exr: the same house and the same finishes, lit twice. By day the sun is the one light
# outside (with the sky it lights); by night the moon, the sky and the house's own lamps. Every lamp in the bake has a fixture you can see. Three atlases, each normalised on its own by post.py:
#   int - every surface inside the house and garage (walls, floors, cabinets, ceilings)
#   ext - outside walls, trim, porch, patio and the roofs
#   gnd - lawn, drive, walks, street
import bpy, bmesh, os, sys, json, math, time
from mathutils import Vector, Matrix
HERE = os.path.dirname(os.path.abspath(sys.argv[sys.argv.index('-P') + 1])); sys.path.insert(0, HERE)
from ranch_layout import *
import lmpack, numpy as np
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
arg = lambda k, d: type(d)(A[A.index(k) + 1]) if k in A else d
ROOM = arg('--room', '')
SAMPLES, SCALE, NOBAKE = arg('--samples', 96), arg('--scale', 1.0), '--nobake' in A
WORK = os.environ.get('HOUSE_WORK', os.path.join(HERE, 'work')); os.makedirs(os.path.join(WORK, 'bake'), exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=os.path.join(WORK, 'ranch.blend'))
sc = bpy.context.scene; C = bpy.context
def T(x, y, z): return Vector((x, -z, y))
OB = {o.name: o for o in sc.objects if o.type == 'MESH'}

# ---------------------------------------------------------------- split the house into inside / outside faces; drop faces nobody sees
hx0, hx1 = X(HOUSE['x'][0]) + .001, X(HOUSE['x'][1]) - .001
gx0, gx1 = X(ROOMS['garage']['x'][0]) + .001, X(ROOMS['garage']['x'][1]) - .001
def inside(c):     # c: three-space centroid
  x, y, z = c
  if y > EAVE + .01: return False
  return (hx0 < x < hx1 and ZB + .001 < z < ZF - .001) or (gx0 < x < gx1 and ROOMS['garage']['z'][0] + .001 < z < ROOMS['garage']['z'][1] - .001)
def tri(o): pass
house = OB['house']; bm = bmesh.new(); bm.from_mesh(house.data)
kill = []; tag = bm.faces.layers.int.new('ext')   # a tag on the face itself: face numbers shift when faces are deleted (that once filed the great room's floor as outdoors)
for f in bm.faces:
  c = f.calc_center_median(); c3 = (c.x, c.z, -c.y); n = f.normal
  mname = house.data.materials[f.material_index].name
  if n.z < -.9 and c3[1] < FL - .05: kill.append(f); continue          # undersides of slabs / floors
  if n.z > .9 and mname == 'conc' and inside(c3) and f.calc_area() > 100: kill.append(f); continue      # the foundation slab under the finished floors
  f[tag] = int(mname == 'siding' or not inside(c3))
bmesh.ops.delete(bm, geom=kill, context='FACES')
bm.faces.ensure_lookup_table()
for f in bm.faces: f.select = bool(f[tag])
bm.to_mesh(house.data); bm.free()
C.view_layer.objects.active = house; bpy.ops.object.select_all(action='DESELECT'); house.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT')
ext = [o for o in sc.objects if o.name.startswith('house.')][0]; ext.name = 'house_ext'; house.name = 'house_int'
for nm in ('ceil', 'ground'):   # tops of ceilings (attic) and the ground's sides/bottom are never seen
  o = OB[nm]; bm = bmesh.new(); bm.from_mesh(o.data)
  bmesh.ops.delete(bm, geom=[f for f in bm.faces if (f.normal.z > .9 or (abs(f.normal.z) < .1 and o.data.materials[f.material_index].name in ('ceil', 'gceil')) if nm == 'ceil' else f.normal.z < .5)], context='FACES'); bm.to_mesh(o.data); bm.free()
ATL = {'int': [house, OB['ceil']], 'ext': [ext, OB['roof']], 'gnd': [OB['ground']]}
SIZE = {'int': int(4096 * SCALE), 'ext': int(2048 * SCALE), 'gnd': int(1024 * SCALE)}

# ---------------------------------------------------------------- how much of the lightmap each face deserves ('lmw')
# a face pressed against another one (cabinet backs, a rug's underside) is never seen: hardly any. Ceilings, soffits, roofs and the garage
# carry only soft light: less. Walls and floors of the rooms people walk get the most.
from mathutils.bvhtree import BVHTree
SOFT = {'ceil': .7, 'gceil': .4, 'epoxy': .6, 'soffit': .45, 'roof': .3, 'batten': .3, 'oak': .5, 'stone': .7, 'siding': .8}
DIRS = [Vector((math.cos(a) * r, math.sin(a) * r, h)) for h, r in ((.3, .954), (.75, .661)) for a in (i * math.pi / 4 + h for i in range(8))] + [Vector((0, 0, 1))]
def weigh():
  objs = [o for v in ATL.values() for o in v]; V, F = [], []
  for o in objs:
    b = len(V); V += [o.matrix_world @ v.co for v in o.data.vertices]; F += [[i + b for i in f.vertices] for f in o.data.polygons]
  bvh = BVHTree.FromPolygons(V, F); hid = 0
  for o in objs:
    W = []
    for f in o.data.polygons:
      w = SOFT.get(o.data.materials[f.material_index].name.split('@')[0], 1.); n = (o.matrix_world.to_3x3() @ f.normal).normalized(); q = n.to_track_quat('Z', 'Y'); c = o.matrix_world @ f.center; seen = False
      pts = [c] + [c.lerp(o.matrix_world @ o.data.vertices[i].co, .8) for i in f.vertices[:4]]
      for p in pts:
        if any(bvh.ray_cast(p + n * .002, q @ d, .12)[0] is None for d in DIRS): seen = True; break
      if not seen: w *= .12; hid += 1
      W.append(w)
    at = o.data.attributes.get('lmw') or o.data.attributes.new('lmw', 'FLOAT', 'FACE'); at.data.foreach_set('value', W)
  print('LMW hidden faces', hid, 'of', len(F))

# ---------------------------------------------------------------- lightmap UVs ('LM' = TEXCOORD_1), one atlas per set
weigh()
for o in sc.objects:
  if o.type == 'MESH' and 'LM' not in o.data.uv_layers: o.data.uv_layers.new(name='LM')
for k, objs in ATL.items():
  bpy.ops.object.select_all(action='DESELECT')
  for o in objs: o.select_set(True); o.data.uv_layers.active = o.data.uv_layers['LM']
  C.view_layer.objects.active = objs[0]
  bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
  bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
  bpy.ops.object.mode_set(mode='OBJECT')
  for o in objs:      # cloth and leaves bring their own one-piece layout (ranch.py, sheet())
    if 'SH' not in o.data.uv_layers: continue
    n = len(o.data.loops) * 2; q = np.empty(n, np.float32); u = np.empty(n, np.float32); o.data.uv_layers['SH'].data.foreach_get('uv', q); o.data.uv_layers['LM'].data.foreach_get('uv', u)
    q = q.reshape(-1, 2); u = u.reshape(-1, 2); own = q[:, 0] > 4; u[own] = q[own]; o.data.uv_layers['LM'].data.foreach_set('uv', u.ravel()); print('SHEETS', o.name, int(own.sum()))
    o.data.uv_layers.remove(o.data.uv_layers['SH'])
  idf = os.path.join(WORK, 'bake', k + '_id.npy'); was = np.load(idf) if ROOM else None
  lmpack.pack(objs, 'LM', SIZE[k], idf)
  if ROOM and not np.array_equal(was, np.load(idf)): sys.exit('--room: the model or the scale is not the one that was baked, bake everything')
  for o in objs: o.data.uv_layers.active = o.data.uv_layers['UVMap']
# per-atlas material copies so one material can live in two atlases
for k, objs in ATL.items():
  for o in objs:
    for s in o.material_slots:
      if s.material and not s.material.name.endswith('@' + k):
        n = s.material.name.split('@')[0] + '@' + k
        s.material = bpy.data.materials.get(n) or s.material.copy(); s.material.name = n
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, 'ranch_lm.blend'))
for o in sc.objects:
  if o.type == 'MESH':
    for a in ('lmw', 'ext'):
      if a in o.data.attributes: o.data.attributes.remove(o.data.attributes[a])
# export the house (UVMap = TEXCOORD_0, LM = TEXCOORD_1); material names carry '@atlas'
bpy.ops.object.select_all(action='DESELECT')
for o in sc.objects:
  if o.type == 'MESH': o.select_set(True)
bpy.ops.export_scene.gltf(filepath=os.path.join(WORK, 'ranch.glb'), export_format='GLB', use_selection=True, export_materials='EXPORT', export_cameras=False,
  export_lights=False, export_image_format='NONE', export_texcoords=True, export_normals=True, export_apply=True)
print('EXPORT_OK')
if NOBAKE: sys.exit(0)

# ---------------------------------------------------------------- bake-only extras: closed front + garage doors, stock furniture as shadow casters
cm = bpy.data.materials.new('caster'); cm.use_nodes = True; cm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.3, .3, .3, 1)
def caster_box(x0, x1, y0, y1, z0, z1, col=(.3, .3, .3)):
  me = bpy.data.meshes.new('c'); bm = bmesh.new()
  bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation(T((x0+x1)/2, (y0+y1)/2, (z0+z1)/2)) @ Matrix.Diagonal((abs(x1-x0), abs(z1-z0), abs(y1-y0), 1)))
  bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('caster', me); sc.collection.objects.link(o); m = cm.copy(); m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*col, 1); me.materials.append(m)
caster_box(X(FRONT[0]), X(FRONT[1]), FL, FL + 2.15, ZF - .15, ZF - .09, (.03, .03, .035))                 # front door (closed)
gd = GARAGE_WALLS[0][5][0]; caster_box(X(gd['a']), X(gd['b']), .05, 2.25, GZ - .15, GZ - .1, (.25, .26, .27))   # garage door
MD = os.path.join(WORK, 'mdl')
for F in FURN:
  p = os.path.join(MD, F['m'] + '.glb')
  if not os.path.exists(p): print('missing', p); continue
  before = set(sc.objects); bpy.ops.import_scene.gltf(filepath=p); new = [o for o in sc.objects if o not in before]
  root = bpy.data.objects.new('furn_' + F['m'], None); sc.collection.objects.link(root)
  for o in new:
    if o.parent is None: o.parent = root
  C.view_layer.update()
  pts = [o.matrix_world @ Vector(c) for o in new if o.type == 'MESH' for c in o.bound_box]
  if not pts: continue
  mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts))); mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
  sz = mx - mn; k = 1
  if 'w' in F: k = F['w'] / max(sz.x, sz.y)
  elif 'h' in F: k = F['h'] / sz.z
  c = (mn + mx) / 2
  # match the page: scale, centre on x/z, bottom on y; then rotate about y and place
  y0 = F.get('y', FL if not F.get('car') else .045)
  if F.get('hang'): y0 = F['hang'] - sz.z * k
  M = Matrix.Translation(T(F['x'], y0, F['z'])) @ Matrix.Rotation(F.get('ry', 0), 4, 'Z') @ Matrix.Diagonal((k, k, k, 1)) @ Matrix.Translation(Vector((-c.x, -c.y, -mn.z)))
  root.matrix_world = M
  for o in new:
    if o.type == 'MESH':
      for s in o.material_slots:
        if s.material and s.material.use_nodes:
          b = s.material.node_tree.nodes.get('Principled BSDF')
          if b and b.inputs['Alpha'].is_linked: s.material.node_tree.links.remove(b.inputs['Alpha'].links[0])
for o in sc.objects:
  if o.type == 'LIGHT' or o.type == 'CAMERA': bpy.data.objects.remove(o)

CJ = json.load(open(os.path.join(WORK, 'ranch_cans.json')))
def light(kind, name, loc, e, col, **kw):
  L = bpy.data.lights.new(name, kind); L.energy = e; L.color = col
  for k, v in kw.items(): setattr(L, k, v)
  o = bpy.data.objects.new(name, L); sc.collection.objects.link(o); o.location = T(*loc); return o
def sky(lo, hi, k):
  w = bpy.data.worlds.new('sky'); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']
  co = nt.nodes.new('ShaderNodeTexCoord'); sp = nt.nodes.new('ShaderNodeSeparateXYZ'); rp = nt.nodes.new('ShaderNodeValToRGB'); nt.links.new(co.outputs['Generated'], sp.inputs[0]); nt.links.new(sp.outputs[2], rp.inputs[0]); nt.links.new(rp.outputs[0], bg.inputs[0])
  e = rp.color_ramp.elements; e[0].position = 0; e[0].color = (*lo, 1); e[1].position = .8; e[1].color = (*hi, 1); bg.inputs[1].default_value = k
def sun(name, to, e, deg, col):
  o = light('SUN', name, (0, 0, 0), e, col, angle=math.radians(deg)); o.rotation_euler = (-T(*Vector(to).normalized())).to_track_quat('-Z', 'Y').to_euler()
def house_lights(cans, spread, lamps, leds, outside):
  """the house's own fixtures, each at its place: k = how bright that kind is just now (0 = off)"""
  for room, cx, cz in CJ['cans']:
    light('AREA', 'can', (cx, FL + CH - .01, cz), cans.get(room, cans['']), WARM, shape='DISK', size=.1, spread=math.radians(spread))   # a real downlight throws a cone: pools on the floor, scallops on the walls
  if lamps:
    for (x, y, z, e) in CJ['lamps']:
      if z < ZF + 2 or outside: light('POINT', 'lamp', (x, y, z), e * lamps, (1, .77, .54), shadow_soft_size=.08)
  if outside:
    for (x, y, z, e) in CJ['fx']: light('POINT', 'fx', (x, y, z), e * outside, (1, .76, .52), shadow_soft_size=.12)
    for (x, y, z, e) in CJ.get('spots', []): light('SPOT', 'soffit', (x, y, z), e * outside, (1, .78, .55), spot_size=math.radians(95), spot_blend=.6, shadow_soft_size=.04)      # points down
  if leds:
    for (c, ax, n, Ln, Wd, e) in CJ.get('areas', []):
      o = light('AREA', 'led', c, e * (1 if c[2] > ZF and leds < 1 else leds), (1, .78, .54) if c[2] < ZF else (1, .93, .85), shape='RECTANGLE', size=Ln, size_y=Wd)
      Z = -Vector(T(*n)).normalized(); Xa = Vector(T(*ax)).normalized(); Ya = Z.cross(Xa)
      o.matrix_world = Matrix.Translation(T(*c)) @ Matrix((Xa, Ya, Z)).transposed().to_4x4()
WARM = (1, .85, .69)   # recessed cans as the eye sees them once it has adapted (3000 K): warm white, not orange
def night():   # a deep blue sky and a low moon at the back left, every light in the house on
  sky((.010, .016, .036), (.010, .016, .036), 1.); sun('moon', (-.45, .62, -.64), .32, 1.5, (.62, .72, 1))
  house_lights({'': 26, 'laundry': 38}, 105, 1.3, 1, 1.)
def day():     # late morning: the sun at the front right, 46 degrees up, a clear sky about a quarter as strong; indoors the recessed lights stay on
  sky((.72, .82, .95), (.22, .42, .82), 1.); sun('sun', (.52, .72, .46), 5.2, .8, (1, .94, .84))
  house_lights({'': 9, 'laundry': 26, 'hall': 24, 'closet': 26}, 125, 0, .5, 0)      # turned down: by day the windows light the rooms
  o = light('AREA', 'garage door', ((X(gd['a']) + X(gd['b'])) / 2, 1.2, GZ - .22), 35, (.86, .93, 1), shape='RECTANGLE', size=X(gd['b']) - X(gd['a']) - .2, size_y=1.9)      # daylight through the garage door's frosted glass
  o.rotation_euler = (-T(0, 0, 1)).to_track_quat('-Z', 'Y').to_euler()
DAY_IN = arg('--dayin', 4.5)
if ROOM:      # light one room again: only its faces are baked, then laid over the light that is already there
  R_ = ROOMS[ROOM]; MASK = {}
  for k in ('int', 'ext'):      # (a few of the garage's faces, its floor and the board over it, sit in the outside picture)
    e = .02 if k == 'int' else -.02; ins = lambda c: X(R_['x'][0]) - e < c.x < X(R_['x'][1]) + e and R_['z'][0] - e < -c.y < R_['z'][1] + e and c.z < EAVE
    new_ = []; M_ = np.load(os.path.join(WORK, 'bake', k + '_id.npy')); H_, W_ = M_.shape; hit, keep = set(), set()
    for o in ATL[k]:
      uv = o.data.uv_layers['LM'].data; fl = [ins(o.matrix_world @ f.center) for f in o.data.polygons]
      for f, i in zip(o.data.polygons, fl):
        u = np.mean([uv[j].uv[:] for j in f.loop_indices], axis=0); (hit if i else keep).add(int(M_[min(H_ - 1, int(u[1] * H_)), min(W_ - 1, int(u[0] * W_))]))
      if not any(fl): continue
      q = o.copy(); q.data = o.data.copy(); sc.collection.objects.link(q)
      for ob, drop in ((o, True), (q, False)):
        bm = bmesh.new(); bm.from_mesh(ob.data); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.faces[i] for i, v in enumerate(fl) if v == drop], context='FACES'); bm.to_mesh(ob.data); bm.free()
      new_.append(q)
    ATL[k] = new_; MASK[k] = np.isin(M_, np.array(sorted(hit - keep - {0}))); print('ROOM', ROOM, k, 'surfaces', len(hit - keep), 'shared', len(hit & keep), 'texels', int(MASK[k].sum()))
  ATL['gnd'] = []
SETS = [k for k in arg('--sets', 'night,day').split(',') if k]

sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'
try:
  pr = C.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
  for d in pr.devices: d.use = True
  if any(d.type == 'METAL' for d in pr.devices): cy.device = 'GPU'
except Exception as e: print('gpu', e)
print('device', cy.device, 'samples', SAMPLES, SIZE)
sc.render.threads_mode = 'FIXED'; sc.render.threads = max(1, (os.cpu_count() or 8) // 2)      # leave half the computer to whoever is using it
cy.samples = SAMPLES; cy.use_denoising = False; cy.max_bounces = 6; cy.diffuse_bounces = 4; cy.glossy_bounces = 1; cy.transmission_bounces = 4
cy.sample_clamp_indirect = 1.5; cy.sample_clamp_direct = 0      # a lamp seen by one stray bounce must not leave a bright blot
cy.caustics_reflective = cy.caustics_refractive = False
sc.render.bake.margin = 3; sc.render.bake.use_clear = True
IMG = {k: bpy.data.images.new(k, SIZE[k], SIZE[k], float_buffer=True, alpha=False) for k in ATL}
for k, objs in ATL.items():
  for o in objs:
    o.data.uv_layers.active = o.data.uv_layers['LM']
    for s in o.material_slots:
      m = s.material; nn = m.node_tree.nodes; n = nn.get('bakeimg') or nn.new('ShaderNodeTexImage'); n.name = 'bakeimg'; n.image = IMG[k]; nn.active = n
# window glass: let light through for the bake (the glass object is clear)
for o in sc.objects:
  if o.type == 'MESH' and o.name in ('glass', 'mirror', 'emit'):
    for s in o.material_slots:
      b = s.material.node_tree.nodes.get('Principled BSDF')
      if o.name == 'glass': o.visible_shadow = False; o.visible_diffuse = False
bpy.ops.object.select_all(action='DESELECT')
tg = [o for objs in ATL.values() for o in objs]
for o in tg: o.select_set(True)
C.view_layer.objects.active = tg[0]
for name in SETS:
  for o in list(sc.objects):
    if o.type == 'LIGHT': bpy.data.objects.remove(o)
  {'night': night, 'day': day}[name](); t0 = time.time(); out = os.path.join(WORK, 'bake' if name == 'night' else 'bake_day'); os.makedirs(out, exist_ok=True)
  for m in bpy.data.materials:      # a lamp that is off by day does not glow either
    b = m.node_tree and m.node_tree.nodes.get('Principled BSDF')
    if b and m.name.split('@')[0] == 'shade': b.inputs['Emission Strength'].default_value = 0
  def bake(objs):
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in objs]; C.view_layer.objects.active = objs[0]
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=False, margin=3)
  for im in IMG.values(): im.pixels.foreach_set([0.] * len(im.pixels))
  if name == 'day':      # by day the eye opens up indoors, like a camera set for the room: the same sun and sky from the same place, just seen brighter in the rooms than outside
    bake([o for k, objs in ATL.items() if k != 'int' for o in objs])
    for o in sc.objects:
      if o.type == 'LIGHT' and o.data.type == 'SUN': o.data.energy *= DAY_IN
    for n in sc.world.node_tree.nodes:
      if n.type == 'BACKGROUND': n.inputs['Strength'].default_value *= DAY_IN
    RM_ = json.load(open(os.path.join(WORK, 'ranch.json')))['rooms'].values(); isin = lambda x, z: any(r['x'][0] <= x <= r['x'][1] and r['z'][0] <= z <= r['z'][1] for r in RM_); np_ = 0
    for (x, y, z, u, v) in CJ.get('panes', []):      # every window is marked as a way in for the sky: far less grain in the rooms, the same light
      ax, w, h = ((0, 0, 1), u, v) if v > 0 else ((1, 0, 0), -v, u); f = [isin(x + s * .4 * ax[0], z + s * .4 * ax[2]) for s in (1, -1)]
      if f[0] == f[1]: continue
      s = 1 if f[0] else -1; o = light('AREA', 'way in', (x, y, z), 1, (1, 1, 1), shape='RECTANGLE', size=w, size_y=h); o.data.cycles.is_portal = True; np_ += 1
      Z = -Vector(T(s * ax[0], 0, s * ax[2])).normalized(); Ya = Vector(T(0, 1, 0)); Xa = Ya.cross(Z); o.matrix_world = Matrix.Translation(T(x, y, z)) @ Matrix((Xa, Ya, Z)).transposed().to_4x4()
    print('WAYS IN', np_)
    c0 = cy.sample_clamp_indirect; cy.sample_clamp_indirect = c0 * DAY_IN; cy.samples = SAMPLES * 4; bake(ATL['int']); cy.samples = SAMPLES; cy.sample_clamp_indirect = c0      # the limit on stray bright bounces goes up with the light, or it would swallow the daylight
  else:      # rooms are lit by small lamps and by daylight bounced in: they need more rays than the outside, or the walls come out smudged
    bake([o for k, objs in ATL.items() if k != 'int' for o in objs]); cy.samples = SAMPLES * 2; bake(ATL['int']); cy.samples = SAMPLES
  print('BAKE_S', name, round(time.time() - t0))
  if ROOM:
    for k, mk in MASK.items():
      p = os.path.join(out, k + '.exr'); old = bpy.data.images.load(p); shp = (*mk.shape, 4); a = np.array(old.pixels[:], np.float32).reshape(shp); b = np.array(IMG[k].pixels[:], np.float32).reshape(shp); a[mk] = b[mk]; bpy.data.images.remove(old)
      IMG[k].pixels.foreach_set(a.ravel()); IMG[k].filepath_raw = p; IMG[k].file_format = 'OPEN_EXR'; IMG[k].save(); print('ROOM_OK', name, k, float(b[mk][:, :3].mean()))
    continue
  for k, im in IMG.items():
    im.filepath_raw = os.path.join(out, k + '.exr'); im.file_format = 'OPEN_EXR'; im.save()
print('BAKE_OK')
