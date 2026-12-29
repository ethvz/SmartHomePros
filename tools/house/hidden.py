# Which lightmap texels lie under a board, a cabinet or a frame:  blender -b -P hidden.py -- [atlas ...]   (default: int)
# An ambient-occlusion bake that only looks 4 mm away, on the UVs already in $HOUSE_WORK/ranch_lm.blend (a minute or two; the light is not
# baked again). post.py refills those texels from the lit side, so nothing dark leaks out along the trim. Writes bake/<atlas>_open.exr:
# 1 = open to the room, lower = covered (partly).
import bpy, os, sys, time
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []; KS = A or ['int']
WORK = os.environ['HOUSE_WORK']; bpy.ops.wm.open_mainfile(filepath=os.path.join(WORK, 'ranch_lm.blend')); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = max(1, (os.cpu_count() or 8) // 2)
cy.samples = 48; cy.use_denoising = False
if not sc.world: sc.world = bpy.data.worlds.new('w')
sc.world.light_settings.distance = .004
for k in KS:
  src = bpy.data.images.load(os.path.join(WORK, 'bake', k + '.exr')); W, H = src.size
  im = bpy.data.images.new(k + '_open', W, H, float_buffer=True, alpha=False); tg = []
  for o in sc.objects:
    if o.type == 'MESH' and any(s.material and s.material.name.endswith('@' + k) for s in o.material_slots):
      tg.append(o); o.data.uv_layers.active = o.data.uv_layers['LM']
      for s in o.material_slots:
        s.material.use_nodes = True; nn = s.material.node_tree.nodes; n = nn.new('ShaderNodeTexImage'); n.image = im; nn.active = n
  bpy.ops.object.select_all(action='DESELECT')
  for o in tg: o.select_set(True)
  bpy.context.view_layer.objects.active = tg[0]; t = time.time()
  bpy.ops.object.bake(type='AO', use_clear=True, margin=0)
  im.filepath_raw = os.path.join(WORK, 'bake', k + '_open.exr'); im.file_format = 'OPEN_EXR'; im.save(); print('HIDDEN_OK', k, len(tg), W, round(time.time() - t))
