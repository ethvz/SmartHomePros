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
  return (hx0 < x < hx1 and -5 + .001 < z < 5 - .001) or (gx0 < x < gx1 and -1.4 + .001 < z < 5.6 - .001)
def tri(o): pass
house = OB['house']; bm = bmesh.new(); bm.from_mesh(house.data)
ext_ix = set(); kill = []
for f in bm.faces:
  c = f.calc_center_median(); c3 = (c.x, c.z, -c.y); n = f.normal
  mname = house.data.materials[f.material_index].name
  if n.z < -.9 and c3[1] < FL - .05: kill.append(f); continue          # undersides of slabs / floors
  if mname == 'siding' or not inside(c3): ext_ix.add(f.index)
bmesh.ops.delete(bm, geom=kill, context='FACES')
bm.faces.ensure_lookup_table()
for f in bm.faces: f.select = f.index in ext_ix
bm.to_mesh(house.data); bm.free()
C.view_layer.objects.active = house; bpy.ops.object.select_all(action='DESELECT'); house.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT')
ext = [o for o in sc.objects if o.name.startswith('house.')][0]; ext.name = 'house_ext'; house.name = 'house_int'
for nm in ('ceil', 'ground'):   # tops of ceilings (attic) and the ground's sides/bottom are never seen
  o = OB[nm]; bm = bmesh.new(); bm.from_mesh(o.data)
  bmesh.ops.delete(bm, geom=[f for f in bm.faces if (f.normal.z > .9 if nm == 'ceil' else f.normal.z < .5)], context='FACES'); bm.to_mesh(o.data); bm.free()
ATL = {'int': [house, OB['ceil']], 'ext': [ext, OB['roof']], 'gnd': [OB['ground']]}
SIZE = {'int': int(4096 * SCALE), 'ext': int(2048 * SCALE), 'gnd': int(1024 * SCALE)}

# ---------------------------------------------------------------- lightmap UVs ('LM' = TEXCOORD_1), one atlas per set
for o in sc.objects:
  if o.type == 'MESH' and 'LM' not in o.data.uv_layers: o.data.uv_layers.new(name='LM')
for k, objs in ATL.items():
  bpy.ops.object.select_all(action='DESELECT')
  for o in objs: o.select_set(True); o.data.uv_layers.active = o.data.uv_layers['LM']
  C.view_layer.objects.active = objs[0]
  bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
  bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=3.0 / SIZE[k], area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
  try: bpy.ops.uv.pack_islands(margin=3.0 / SIZE[k], rotate=True, shape_method='CONCAVE')
  except Exception as e: print('pack', e)
  bpy.ops.object.mode_set(mode='OBJECT')
  for o in objs: o.data.uv_layers.active = o.data.uv_layers['UVMap']
# per-atlas material copies so one material can live in two atlases
for k, objs in ATL.items():
  for o in objs:
    for s in o.material_slots:
      if s.material and not s.material.name.endswith('@' + k):
        n = s.material.name.split('@')[0] + '@' + k
        s.material = bpy.data.materials.get(n) or s.material.copy(); s.material.name = n
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, 'ranch_lm.blend'))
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
caster_box(X(5.6), X(6.6), FL, FL + 2.15, 4.85, 4.91, (.03, .03, .035))                 # front door (closed)
gd = GARAGE_WALLS[0][5][0]; caster_box(X(gd['a']), X(gd['b']), .05, 2.25, 5.45, 5.5, (.25, .26, .27))   # garage door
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

# ---------------------------------------------------------------- daylight: sky + sun from the front right, warm cans and lamps on
w = bpy.data.worlds.new('sky'); sc.world = w; w.use_nodes = True; nt = w.node_tree
sky = nt.nodes.new('ShaderNodeTexSky')
SUN = Vector((.42, .78, .62)).normalized()      # three-space direction TO the sun
sb = T(*SUN)
try:
  sky.sky_type = 'MULTIPLE_SCATTERING'; sky.sun_disc = False; sky.sun_elevation = math.asin(sb.z); sky.sun_rotation = math.atan2(sb.x, sb.y) if False else math.atan2(-sb.x, sb.y) + math.pi
except Exception as e: print('sky', e)
nt.links.new(sky.outputs[0], nt.nodes['Background'].inputs[0]); nt.nodes['Background'].inputs[1].default_value = .32
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 4.2; sun.angle = math.radians(.8); sun.color = (1, .95, .88)
so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so); so.rotation_euler = (-sb).to_track_quat('-Z', 'Y').to_euler()
cans = json.load(open(os.path.join(WORK, 'ranch_cans.json')))['cans']
for room, cx, cz in cans:
  L = bpy.data.lights.new('can', 'AREA'); L.shape = 'DISK'; L.size = .12; L.energy = 28; L.color = (1, .8, .6)
  o = bpy.data.objects.new('can', L); sc.collection.objects.link(o); o.location = T(cx, FL + CH - .01, cz)
for (x, y, z, e) in [(X(1.8), FL + 1.5, -1.75, 18), (X(3.0), FL + 1.5, -1.75, 18), (X(12.4) + .28, FL + 1.0, -4.2, 14), (X(12.4) + .28, FL + 1.0, 1.38, 14), (X(17.8) + .27, FL + 1.0, .67, 14)]:
  L = bpy.data.lights.new('lamp', 'POINT'); L.energy = e; L.shadow_soft_size = .1; L.color = (1, .78, .55)
  o = bpy.data.objects.new('lamp', L); sc.collection.objects.link(o); o.location = T(x, y, z)
# porch + garage + patio fixtures
for (x, y, z, e) in [(X(6.5), EAVE - .4, 6.1, 30), (X(-3.3), 2.4, 3.0, 60), (X(7.6), EAVE - .3, -6.3, 20)]:
  L = bpy.data.lights.new('fx', 'POINT'); L.energy = e; L.shadow_soft_size = .15; L.color = (1, .85, .7)
  o = bpy.data.objects.new('fx', L); sc.collection.objects.link(o); o.location = T(x, y, z)

# ---------------------------------------------------------------- bake
sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'
try:
  pr = C.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
  for d in pr.devices: d.use = True
  if any(d.type == 'METAL' for d in pr.devices): cy.device = 'GPU'
except Exception as e: print('gpu', e)
print('device', cy.device, 'samples', SAMPLES, SIZE)
cy.samples = SAMPLES; cy.use_denoising = False; cy.max_bounces = 6; cy.diffuse_bounces = 4; cy.glossy_bounces = 1; cy.transmission_bounces = 4
cy.caustics_reflective = cy.caustics_refractive = False
sc.render.bake.margin = 4; sc.render.bake.use_clear = True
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
bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=True, margin=4)
print('BAKE_S', round(time.time() - t0))
for k, im in IMG.items():
  im.filepath_raw = os.path.join(WORK, 'bake', k + '.exr'); im.file_format = 'OPEN_EXR'; im.save()
print('BAKE_OK')
