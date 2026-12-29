# Lightmap UVs, export and Cycles bake for the ranch:  blender -b -P ranch_bake.py -- [--samples N] [--scale 1] [--nobake]
# Needs $HOUSE_WORK/ranch.blend (ranch.py) and the stock furniture glbs in $HOUSE_WORK/mdl (extracted from the pack).
# Writes $HOUSE_WORK/ranch.glb and bake/{int,ext,gnd}.exr. Three atlases, each normalised on its own by post.py:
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
  bmesh.ops.delete(bm, geom=[f for f in bm.faces if (f.normal.z > .9 if nm == 'ceil' else f.normal.z < .5)], context='FACES'); bm.to_mesh(o.data); bm.free()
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
  lmpack.pack(objs, 'LM', SIZE[k], os.path.join(WORK, 'bake', k + '_id.npy'))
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

# ---------------------------------------------------------------- night: a deep blue sky and a low moon, every light in the house on
w = bpy.data.worlds.new('sky'); sc.world = w; w.use_nodes = True; nt = w.node_tree
nt.nodes['Background'].inputs[0].default_value = (.010, .016, .036, 1); nt.nodes['Background'].inputs[1].default_value = 1.0
MOON = Vector((-.45, .62, -.64)).normalized()   # three-space direction TO the moon (back left)
moon = bpy.data.lights.new('moon', 'SUN'); moon.energy = .32; moon.angle = math.radians(1.5); moon.color = (.62, .72, 1)
mo = bpy.data.objects.new('moon', moon); sc.collection.objects.link(mo); mo.rotation_euler = (-T(*MOON)).to_track_quat('-Z', 'Y').to_euler()
CJ = json.load(open(os.path.join(WORK, 'ranch_cans.json'))); cans = CJ['cans']
def light(kind, name, loc, e, col, **kw):
  L = bpy.data.lights.new(name, kind); L.energy = e; L.color = col
  for k, v in kw.items(): setattr(L, k, v)
  o = bpy.data.objects.new(name, L); sc.collection.objects.link(o); o.location = T(*loc); return o
WARM = (1, .85, .69)   # recessed cans as the eye sees them once it has adapted (3000 K): warm white, not orange
for room, cx, cz in cans:
  o = light('AREA', 'can', (cx, FL + CH - .01, cz), {'garage':58, 'laundry':38}.get(room, 26), WARM, shape='DISK', size=.1, spread=math.radians(105))   # a real downlight throws a cone: pools on the floor, scallops on the walls
for (x, y, z, e) in CJ['lamps']: light('POINT', 'lamp', (x, y, z), e * 1.3, (1, .77, .54), shadow_soft_size=.08)
for (x, y, z, e) in CJ['fx']: light('POINT', 'fx', (x, y, z), e * (.5 if z > ZF + 2 and z < GZ else 1.2), (1, .76, .52), shadow_soft_size=.12)
for (x, y, z, e) in CJ.get('spots', []):
  o = light('SPOT', 'soffit', (x, y, z), e, (1, .78, .55), spot_size=math.radians(95), spot_blend=.6, shadow_soft_size=.04)
  o.rotation_euler = (0, 0, 0)                     # spot points down -Z (Blender) = down
for (c, ax, n, Ln, Wd, e) in CJ.get('areas', []):
  o = light('AREA', 'led', c, e, (1, .78, .54), shape='RECTANGLE', size=Ln, size_y=Wd)
  Z = -Vector(T(*n)).normalized(); Xa = Vector(T(*ax)).normalized(); Ya = Z.cross(Xa)
  o.matrix_world = Matrix.Translation(T(*c)) @ Matrix((Xa, Ya, Z)).transposed().to_4x4()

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
t0 = time.time()
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=True, margin=3)
print('BAKE_S', round(time.time() - t0))
for k, im in IMG.items():
  im.filepath_raw = os.path.join(WORK, 'bake', k + '.exr'); im.file_format = 'OPEN_EXR'; im.save()
print('BAKE_OK')
