# The house shell, modelled as solid pieces (three.js coords: x right, y up, z toward the street).
# Run: blender -b -P shell.py   (HOUSE_WORK = output folder, default ./work)
# Layout follows the owner's reference video: narrow, deep house seen from the street; tall single garage with a shed roof
# on the left, a two-storey entry block under a lean-to porch roof, a double-height great room whose FRONT wall is cut away
# (vaulted front-to-back cross gable), a dark board-clad tower at the right front corner. Truncated hip roof, no solar.
import bpy, bmesh, math, os
from mathutils import Vector
W = os.environ.get('HOUSE_WORK', os.path.join(os.getcwd(), 'work')); os.makedirs(W, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
C = bpy.context; SC = C.scene
FL, EH = .15, 6.3
TOP = EH + FL            # 6.45 wall plate
YS = TOP + .05           # 6.5 boxed soffit / underside of the roof mass
FA = .25                 # fascia depth
OV = .55                 # eave overhang
K = 1.4 / 3.3            # main roof pitch (23 deg: 1.4 m rise over a 3.3 m run)
# plan
BX0, BX1, BZ0, BZ1 = -6.9, 5.5, -7.0, 4.0      # house body (entry block + great room + core)
EX1 = -2.3                                     # entry block x -6.9..-2.3 (two storeys, closed; its right face is the great room's left wall)
GX0, GX1 = -2.5, 2.6                           # cross gable (outer wall lines); vault inside x -2.3..2.4
GC = (GX0 + GX1) / 2; GH = (GX1 - GX0) / 2 + OV   # gable centre, half span incl. overhang
RISE = K * 3.3                                 # 1.4 m: run 3.3 m (half the 6.6 m front hip incl. overhang)
DECK = YS + FA + RISE                          # 8.15: hip deck and gable ridge
KG = RISE / GH                                 # gable pitch so its ridge meets the deck
IX0, IX1, IZ0 = -2.3, 5.3, -6.8                # great room inside
CORE = (2.9, 5.5, -7.0, -1.0)                  # solid core; its street-facing white wall holds the oak shelf niches
def U(x): return YS + KG * (GH - abs(x - GC))  # gable underside height at x

def B(x, y, z): return Vector((x, -z, y))      # three -> blender
MATS = {}
def mat(name, col):
    m = MATS.get(name)
    if not m:
        m = bpy.data.materials.new(name); m.diffuse_color = (*col, 1); m.use_nodes = True
        m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*col, 1)
        m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .9
        MATS[name] = m
    return m
COL = {'stucco':(.76,.78,.8), 'paint':(.82,.79,.75), 'cut':(.9,.89,.87), 'roof':(.07,.075,.08), 'soffit':(.8,.8,.78),
       'fascia':(.03,.033,.035), 'trim':(.02,.022,.024), 'conc':(.78,.78,.76), 'grass':(.13,.2,.07), 'mulch':(.04,.03,.025),
       'gravel':(.45,.44,.41), 'batten':(.035,.037,.04), 'fence':(.035,.037,.04), 'ceil':(.85,.84,.82), 'garage':(.07,.075,.08),
       'glassLit':(.02,.02,.02), 'glassDark':(.01,.01,.01), 'plinth':(.25,.25,.25)}
for k, v in COL.items(): mat(k, v)
def new_obj(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); SC.collection.objects.link(o); return o
def box_bm(bm, x0,x1,y0,y1,z0,z1):
    vs = [bm.verts.new(B(x,y,z)) for x in (x0,x1) for y in (y0,y1) for z in (z0,z1)]
    for f in [(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]: bm.faces.new([vs[i] for i in f])
def box(name, x0,x1,y0,y1,z0,z1, m):
    bm = bmesh.new(); box_bm(bm, min(x0,x1),max(x0,x1),min(y0,y1),max(y0,y1),min(z0,z1),max(z0,z1)); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = new_obj(name, bm); o.data.materials.append(MATS[m]); return o
def prism(name, pts, axis, a0, a1, m):
    """pts: 2D polygon across `axis`, extruded a0..a1 along it ('x' -> pts are (z,y); 'z' -> pts are (x,y))"""
    bm = bmesh.new()
    def P(u, v, a): return B(a, v, u) if axis == 'x' else B(u, v, a)
    f0 = [bm.verts.new(P(u, v, a0)) for u, v in pts]; f1 = [bm.verts.new(P(u, v, a1)) for u, v in pts]
    bm.faces.new(f0); bm.faces.new(list(reversed(f1)))
    n = len(pts)
    for i in range(n): j = (i+1) % n; bm.faces.new([f0[i], f0[j], f1[j], f1[i]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = new_obj(name, bm); o.data.materials.append(MATS[m]); return o
def hull(name, pts, m):
    bm = bmesh.new(); vs = [bm.verts.new(B(*p)) for p in pts]
    r = bmesh.ops.convex_hull(bm, input=vs)
    bmesh.ops.delete(bm, geom=[g for g in r['geom_interior'] + r['geom_unused'] if isinstance(g, bmesh.types.BMVert)], context='VERTS')
    bmesh.ops.dissolve_limit(bm, angle_limit=.001, verts=bm.verts, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = new_obj(name, bm); o.data.materials.append(MATS[m]); return o
def boolean(o, cutters, op='DIFFERENCE'):
    for c in cutters:
        md = o.modifiers.new('b', 'BOOLEAN'); md.operation = op; md.object = c; md.solver = 'EXACT'
        C.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier=md.name)
        bpy.data.objects.remove(c)
    return o
def cutter(x0,x1,y0,y1,z0,z1): return box('cut', x0,x1,y0,y1,z0,z1, 'trim')

# ---------------- ground: concrete pad (a model on a table), driveway with a side apron for the car, walk, stoop, beds, lawns
PZ1 = 7.0
YZ0 = -17.6                                   # back of the pad (fenced back garden)
box('pad', -15.3,9.4, -.35,.03, YZ0,PZ1, 'conc')
box('drive', -14.9,-6.5, .03,.045, 4.0,8.7, 'conc')
box('stoop', -4.65,-3.1, .03,.13, 4.0,5.1, 'conc'); box('step', -4.65,-3.1, .03,.08, 5.1,5.45, 'conc')
box('walk', -4.5,-3.25, .03,.05, 5.45,PZ1, 'conc')
box('bed', -6.5,-4.65, .03,.06, 4.0,5.15, 'mulch')
box('lawnL', -6.5,-4.5, .03,.06, 5.15,PZ1, 'grass'); box('lawnF', -3.25,9.4, .03,.06, 4.12,PZ1, 'grass')
box('lawnS', 6.5,9.4, .03,.06, BZ0-.05,4.12, 'grass')
box('lawnB', -14.9,9.4, .03,.06, YZ0+.4,BZ0-.05, 'grass')                 # back garden
PAT = (-2.7, 5.7, -10.4)                                                    # covered back patio (x0, x1, z out)
box('patio', PAT[0],PAT[1], .03,FL-.03, PAT[2],BZ0, 'conc')
box('patio_step', 0.6,3.1, .03,.07, PAT[2]-.35,PAT[2], 'conc')               # a low step down onto the lawn
box('bedB', -12.3,8.8, .03,.07, YZ0+.75,YZ0+1.6, 'mulch')                    # planting bed along the back fence
box('lawnW', -14.9,-10.1, .03,.06, BZ0-.05,4.0, 'grass')                # side garden by the garage
box('lawnG', -10.1,BX0, .03,.06, BZ0-.05,-2.6, 'grass')
box('plinth', BX0-.05,BX1+.05, .03,FL-.025, BZ0-.05,BZ1+.02, 'plinth')
box('gslab', -9.9,BX0, .03,.06, -2.6,4.0, 'plinth')

# ---------------- garage: tall single garage, shed roof falling to the driveway side (hollow: the door fades open in the app)
GXL, GXR, GZ0 = -9.9, BX0, -2.6
GA = math.atan((4.9 - 3.7) / (GXR - GXL))
def gy(x): return 3.7 + (x - GXL) * math.tan(GA)     # roof underside at x
gar = prism('garage', [(GXL,.04),(GXR,.04),(GXR,gy(GXR)),(GXL,gy(GXL))], 'z', GZ0, BZ1, 'stucco')
GDOOR = (-9.6, -7.2, 2.75)
GSD = (-2.3, -1.45)                                # garage side (service) door, z range, on the left wall
boolean(gar, [prism('cut', [(GXL+.2,.06),(GXR-.02,.06),(GXR-.02,gy(GXR)-.22),(GXL+.2,gy(GXL+.2)-.22)], 'z', GZ0+.2, BZ1-.2, 'trim'),
              cutter(GDOOR[0],GDOOR[1],.0,GDOOR[2],3.7,4.1), cutter(GXL-.1,GXL+.3,1.2,2.2,-.9,.5),
              cutter(GXL-.1,GXL+.3,.05,2.1,GSD[0],GSD[1])])
t = .22; xa, xb = GXL-.42, GXR
tn = t / math.cos(GA)
prism('garage_roof', [(xa, gy(xa)), (xb, gy(xb)), (xb, gy(xb)+tn), (xa, gy(xa)+tn)], 'z', GZ0-.4, BZ1+.42, 'roof')
box('garage_fascia', xa-.03, xa, gy(xa)-.06, gy(xa)+tn+.02, GZ0-.4, BZ1+.42, 'fascia')

# ---------------- entry block: two storeys, solid (its rooms are never seen); windows are recessed glass
entry = box('entry', BX0, EX1, .03, YS, BZ0, BZ1, 'stucco')
DOOR = (-4.35, -3.4)
WF = [(-6.35,-5.1, 4.7,5.95), (-4.7,-3.45, 4.7,5.95)]            # upstairs front
WG = (-6.3,-5.05, FL+1.1, FL+2.3)                                 # ground floor front (mullioned; Door & Window Sensor)
WB = [(-6.3,-5.05, 4.7,5.95), (-4.4,-3.15, 4.7,5.95), (-6.1,-4.6, FL+1.1,FL+2.3)]   # back
WS = [(-5.6,-4.3, 4.7,5.95), (-5.6,-4.3, FL+1.1,FL+2.3)]         # left side (z ranges), behind the garage
HALL = (-4.5, -3.25, 1.5, BZ1-.2, FL+2.7)                         # entry hall behind the front door (x0,x1,z0,z1,ceiling)
cuts = [cutter(a,b,lo,hi,BZ1-.3,BZ1+.1) for a,b,lo,hi in WF + [WG]] + [cutter(DOOR[0],DOOR[1],FL-.01,FL+2.35,BZ1-.3,BZ1+.1)]
cuts += [cutter(HALL[0],HALL[1],FL-.01,HALL[4],HALL[2],HALL[3]+.01)]
cuts += [cutter(a,b,lo,hi,BZ0-.1,BZ0+.3) for a,b,lo,hi in WB] + [cutter(BX0-.1,BX0+.3,lo,hi,a,b) for a,b,lo,hi in WS]
boolean(entry, cuts)

# ---------------- great room: back wall with the gable triangle (clerestories), right wall, solid core with shelf niches
CL = [(GC-.9+i*.6) for i in range(4)]                                 # four portrait clerestories on the back gable wall
CLY = (5.5, 6.18)
KWIN = (-1.0, .2, FL+1.12, FL+2.25)                                  # window over the sink
SLD = (.95, 2.75, FL, FL+2.4)                                        # back sliding door onto the covered patio
back = prism('gr_back', [(GX0,.03),(CORE[0]+.01,.03),(CORE[0]+.01,YS),(GX1,YS),(GX1,U(GX1)),(GC,U(GC)),(GX0,U(GX0))], 'z', BZ0, IZ0, 'stucco')
boolean(back, [cutter(KWIN[0],KWIN[1],KWIN[2],KWIN[3],BZ0-.1,IZ0+.1), cutter(SLD[0],SLD[1],SLD[2]-.01,SLD[3],BZ0-.1,IZ0+.1)] + [cutter(c-.2,c+.2,CLY[0],CLY[1],BZ0-.1,IZ0+.1) for c in CL])
right = box('gr_right', IX1, BX1, .03, YS, CORE[3], BZ1, 'stucco')
core = box('core', CORE[0], CORE[1], .03, YS, CORE[2], CORE[3], 'stucco')
NICHE = [(3.35, 5.15, FL+.75+.45*i, FL+1.05+.45*i) for i in range(4)]   # four wide oak-lined niches
WC = [(3.6,4.85, 4.7,5.95), (3.6,4.85, FL+1.1,FL+2.3)]
WCS = [(-5.6,-4.3, 4.7,5.95), (-5.6,-4.3, FL+1.1,FL+2.3)]       # core's right side
boolean(core, [cutter(a,b,lo,hi,CORE[3]-.32,CORE[3]+.1) for a,b,lo,hi in NICHE] + [cutter(a,b,lo,hi,BZ0-.1,BZ0+.3) for a,b,lo,hi in WC]
              + [cutter(BX1-.3,BX1+.1,lo,hi,a,b) for a,b,lo,hi in WCS])

# ---------------- roof: truncated hip over the whole body + a front-to-back cross gable over the great room, ridge at deck height
X0, X1, Z0, Z1 = BX0-OV, BX1+OV, BZ0-OV, BZ1+OV; R = 3.3
hip = hull('roof_hip', [(x,YS,z) for x in (X0,X1) for z in (Z0,Z1)] + [(x,YS+FA,z) for x in (X0,X1) for z in (Z0,Z1)] +
           [(x,DECK,z) for x in (X0+R,X1-R) for z in (Z0+R,Z1-R)], 'roof')
gx0, gx1 = GC-GH, GC+GH
gab = hull('roof_gable', [(x,YS,z) for x in (gx0,gx1) for z in (Z0,Z1)] + [(x,YS+FA,z) for x in (gx0,gx1) for z in (Z0,Z1)] +
           [(GC,DECK,z) for z in (Z0,Z1)], 'roof')
boolean(hip, [gab], 'UNION')
roof = hip; roof.name = 'roof'
vault = prism('cut', [(IX0,YS-.3),(GX1-.2,YS-.3),(GX1-.2,U(GX1-.2)),(GC,U(GC)),(IX0,U(IX0))], 'z', IZ0, Z1+.5, 'trim')
backcut = prism('cut', [(GX0,YS-.3),(GX1,YS-.3),(GX1,U(GX1)),(GC,U(GC)),(GX0,U(GX0))], 'z', Z0-.2, IZ0+.01, 'trim')   # the back wall supplies the gable triangle
boolean(roof, [vault, backcut])
# porch: dark lean-to roof across the entry block, on two slim brackets
PZ0, PZE, PY0 = BZ1, BZ1+1.5, 4.3
PX0 = BX0-.8                                   # the porch roof runs on past the entry block toward the garage
pk = .32; py1 = PY0 - (PZE-PZ0)*pk; pt = .16
prism('porch_roof', [(PZ0, PY0), (PZE, py1), (PZE, py1+pt), (PZ0, PY0+pt*1.1)], 'x', PX0, EX1+.2, 'roof')
box('porch_fascia', PX0, EX1+.2, py1-.04, py1+pt+.01, PZE, PZE+.03, 'fascia')
box('porch_gutter', PX0, EX1+.2, py1-.06, py1+.08, PZE+.03, PZE+.16, 'fascia')
box('porch_pipe', PX0+.06, PX0+.14, .05, py1, PZE+.04, PZE+.12, 'fascia')
for bx in (BX0+.3, EX1-.1):
    prism('brk', [(PZ0, PY0-.9), (PZ0, PY0-.05), (PZE-.25, py1+.08), (PZE-.35, py1-.02)], 'x', bx-.035, bx+.035, 'fascia')
# back patio cover: a dark lean-to off the back wall (below the clerestories), on a beam and four slim posts
BPY0, BPY1, bpt = 3.3, 2.95, .16
prism('patio_roof', [(BZ0, BPY0), (PAT[2], BPY1), (PAT[2], BPY1+bpt), (BZ0, BPY0+bpt*1.1)], 'x', PAT[0], PAT[1], 'roof')
box('patio_fascia', PAT[0], PAT[1], BPY1-.04, BPY1+bpt+.01, PAT[2]-.03, PAT[2], 'fascia')
box('patio_beam', PAT[0]+.05, PAT[1]-.05, BPY1-.26, BPY1, PAT[2]+.02, PAT[2]+.2, 'fascia')
for px in (PAT[0]+.12, -.1, 3.6, PAT[1]-.12):        # the slider's path (x .95..2.75) stays clear
    box('patio_post', px-.07, px+.07, FL-.03, BPY1-.26, PAT[2]+.04, PAT[2]+.18, 'fascia')
bm = bmesh.new()
def posts(a0, a1, f):                           # posts every ~2.4 m along a run, f(u) -> box
    n = max(1, round((a1 - a0) / 2.4))
    for i in range(n + 1): f(a0 + (a1 - a0) * i / n)
def fence_x(x0, x1, z):                         # solid privacy panel along x at depth z (few faces: keeps the lightmap atlas sharp)
    box_bm(bm, x0, x1, .1, 1.8, z-.02, z+.02); box_bm(bm, x0-.02, x1+.02, 1.8, 1.86, z-.05, z+.05)
    posts(x0, x1, lambda u: box_bm(bm, u-.05, u+.05, .03, 1.9, z-.05, z+.05))
def fence_z(z0, z1, x):                         # the same along z at x
    box_bm(bm, x-.02, x+.02, .1, 1.8, z0, z1); box_bm(bm, x-.05, x+.05, 1.8, 1.86, z0-.02, z1+.02)
    posts(z0, z1, lambda u: box_bm(bm, x-.05, x+.05, .03, 1.9, u-.05, u+.05))
FB = YZ0 + .5                                  # back fence line
fence_x(-12.6, 9.05, FB); fence_z(FB, -8.0, 9.01); fence_z(FB, -3.2, -12.6)
fence_x(-12.6, -11.4, -3.2); fence_x(-10.35, -9.95, -3.2); fence_z(-3.2, -2.66, -9.95)      # side return with a gate gap (x -11.4..-10.35) to the side yard
o = new_obj('fence_back', bm); o.data.materials.append(MATS['fence'])
# downpipes
for x, y1 in ((BX0+.08, gy(BX0)+.1), (EX1-.1, YS)):
    box('pipe', x-.04, x+.04, .05, y1, BZ1+.02, BZ1+.1, 'fascia')
# ---------------- dark board-clad tower at the right front corner, fence behind it
TW = (BX1, BX1+1.6, .4, 3.0)
box('tower', TW[0], TW[1], .03, YS, TW[2], TW[3], 'batten')
box('tower_cap', TW[0]-.02, TW[1]+.06, YS, YS+.12, TW[2]-.06, TW[3]+.06, 'fascia')
bm = bmesh.new(); x = BX1+.03
while x < 9.0: box_bm(bm, x, x+.13, .03, 1.85, -1.86, -1.8); x += .16
box_bm(bm, BX1, 9.05, 1.85, 1.9, -1.9, -1.76)
z = -8.0
while z < -1.9: box_bm(bm, 8.98, 9.04, .03, 1.85, z, z+.13); z += .16
box_bm(bm, 8.94, 9.08, 1.85, 1.9, -8.05, -1.76)
o = new_obj('fence', bm); o.data.materials.append(MATS['fence'])

# ---------------- windows: frame (+ mullions) + glass (glass is drawn live in the app, not baked)
def window(name, face, c, a, b, lo, hi, lit, mv=(), mh=(), depth=.12):
    """face 'z+'/'z-'/'x+'/'x-': outward normal; c: outer wall plane; a..b along the wall; lo..hi heights"""
    ax, s = face[0], (1 if face[1] == '+' else -1)
    def L(bm, u0, u1, v0, v1, w0, w1):
        wa, wb = c + s*w0, c + s*w1
        if ax == 'z': box_bm(bm, u0, u1, v0, v1, min(wa,wb), max(wa,wb))
        else: box_bm(bm, min(wa,wb), max(wa,wb), v0, v1, u0, u1)
    fw = .06; bm = bmesh.new()
    for u0,u1,v0,v1 in [(a,a+fw,lo,hi),(b-fw,b,lo,hi),(a,b,lo,lo+fw),(a,b,hi-fw,hi)]: L(bm, u0,u1,v0,v1, -depth, .03)
    L(bm, a-.05, b+.05, lo-.05, lo, -.02, .07)                       # sill
    for f in mv: m = a + (b-a)*f; L(bm, m-.022, m+.022, lo+fw, hi-fw, -depth+.01, -.01)
    for f in mh: m = lo + (hi-lo)*f; L(bm, a+fw, b-fw, m-.022, m+.022, -depth+.01, -.01)
    o = new_obj(name+'_frame', bm); o.data.materials.append(MATS['trim'])
    bm = bmesh.new(); L(bm, a+fw, b-fw, lo+fw, hi-fw, -depth+.005, -depth+.025)
    o = new_obj(name+'_glass', bm); o.data.materials.append(MATS['glassLit' if lit else 'glassDark'])
for i,(a,b,lo,hi) in enumerate(WF): window('wf%d'%i, 'z+', BZ1, a,b,lo,hi, False, mv=(.5,))
window('wg', 'z+', BZ1, *WG, False, mv=(.5,), mh=(.3,))
for i,(a,b,lo,hi) in enumerate(WB): window('wb%d'%i, 'z-', BZ0, a,b,lo,hi, i < 2, mv=(.5,))
for i,(a,b,lo,hi) in enumerate(WS): window('ws%d'%i, 'x-', BX0, a,b,lo,hi, False, mv=(.5,))
for i,(a,b,lo,hi) in enumerate(WC): window('wc%d'%i, 'z-', BZ0, a,b,lo,hi, True, mv=(.5,))
for i,(a,b,lo,hi) in enumerate(WCS): window('wcs%d'%i, 'x+', BX1, a,b,lo,hi, i == 1, mv=(.5,))
window('wk', 'z-', BZ0, *KWIN, True, mv=(.5,), depth=.2)
for i,c in enumerate(CL): window('cl%d'%i, 'z-', BZ0, c-.2, c+.2, CLY[0], CLY[1], False, depth=.2)
window('gw', 'x-', GXL, -.9, .5, 1.2, 2.2, False, mv=(.5,), depth=.2)
# back slider: black outer frame, a fixed panel (outer track, right) and the sliding panel (inner track, left), each its own frame
def slider(a, b, lo, hi):
    bm = bmesh.new(); fw = .05; zo = BZ0                                    # outer face of the back wall
    for u0,u1,v0,v1 in [(a,a+fw,lo,hi),(b-fw,b,lo,hi),(a,b,hi-fw,hi)]: box_bm(bm, u0,u1, v0,v1, zo-.03, IZ0)
    box_bm(bm, a, b, lo-.02, lo+.025, zo-.06, IZ0+.01)                      # sill / track
    m = (a+b)/2; pf = .055
    for (p0,p1,z0,z1) in [(m-.03, b-fw, zo+.05, zo+.09), (a+fw, m+.03, zo+.11, zo+.15)]:   # fixed (outer), sliding (inner)
        for u0,u1,v0,v1 in [(p0,p0+pf,lo+.025,hi-fw),(p1-pf,p1,lo+.025,hi-fw),(p0,p1,lo+.025,lo+.025+pf+.03),(p0,p1,hi-fw-pf,hi-fw)]: box_bm(bm, u0,u1,v0,v1, z0,z1)
    o = new_obj('slider_frame', bm); o.data.materials.append(MATS['trim'])
    bm = bmesh.new()
    box_bm(bm, m-.03+pf, b-fw-pf, lo+.025+pf+.03, hi-fw-pf, zo+.065, zo+.075)
    box_bm(bm, a+fw+pf, m+.03-pf, lo+.025+pf+.03, hi-fw-pf, zo+.125, zo+.135)
    o = new_obj('slider_glass', bm); o.data.materials.append(MATS['glassLit'])
slider(*SLD)
# garage side door: slab door (dark) in a trim frame
bm = bmesh.new(); a, b = GSD
for u0,u1,v0,v1 in [(a,a+.06,.05,2.1),(b-.06,b,.05,2.1),(a,b,2.04,2.1)]: box_bm(bm, GXL-.03, GXL+.06, v0, v1, u0, u1)
o = new_obj('gsd_frame', bm); o.data.materials.append(MATS['trim'])
box('gsd_door', GXL+.02, GXL+.07, .05, 2.04, a+.06, b-.06, 'garage')
box('gsd_step', GXL-.75, GXL, .03, .09, a-.15, b+.15, 'conc')

# tidy: every face gets the right material (great room inside painted, cut faces white, roof underside / edges)
P, S, CUT, ROOF, SOF, FAS, CEIL = [MATS[k] for k in ('paint','stucco','cut','roof','soffit','fascia','ceil')]
def slot(o, m):
    i = o.data.materials.find(m.name)
    if i < 0: o.data.materials.append(m); i = len(o.data.materials)-1
    return i
def in_hall(X, Y, Z, e=.06): return HALL[0]-e < X < HALL[1]+e and HALL[2]-e < Z < BZ1-.1 and Y < HALL[4]+e
def in_room(X, Y, Z, e=.06): return in_hall(X, Y, Z) or IX0-e < X < IX1+e and IZ0-e < Z < BZ1+e and Y > FL-.06 and not (X > CORE[0]-e and Z < CORE[3]+e)
for o in SC.objects:
    if o.type != 'MESH': continue
    me = o.data
    for f in me.polygons:
        c = o.matrix_world @ f.center; n = (o.matrix_world.to_3x3() @ f.normal).normalized()
        X, Y, Z = c.x, c.z, -c.y; nx, ny, nz = n.x, n.z, -n.y     # back to three coords
        base = me.materials[f.material_index].name
        if base == 'trim' and o.name.startswith('entry') and in_hall(X + nx*.05, Y, Z + nz*.05): f.material_index = slot(o, P)   # the hall's cut faces
        if base == 'stucco':
            if o.name.startswith(('gr_','core','entry')):
                if nz > .9 and abs(Z - BZ1) < .02 and X > EX1 - .01: f.material_index = slot(o, CUT)        # wall ends on the cut
                elif in_room(X + nx*.05, Y, Z + nz*.05): f.material_index = slot(o, P)
            if o.name.startswith('garage') and GXL+.1 < X < GXR+.05 and GZ0+.1 < Z < BZ1-.1: f.material_index = slot(o, P)
        if base == 'roof' and o.name == 'roof':
            inside = in_room(X + nx*.05, Y, Z + nz*.05) and Z < BZ1 + .01 and Y < DECK - .3
            if ny < -.3: f.material_index = slot(o, CEIL if inside else SOF)
            elif abs(ny) <= .3: f.material_index = slot(o, P if inside else FAS)
        elif base == 'roof':
            if ny < -.3: f.material_index = slot(o, SOF)
            elif abs(ny) <= .3: f.material_index = slot(o, FAS)
# UV0: planar world metres (like the app's worldUV) for tiling textures
for o in SC.objects:
    if o.type != 'MESH': continue
    me = o.data; uv = me.uv_layers.new(name='UVMap')
    for f in me.polygons:
        n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
        for li in f.loop_indices:
            v = o.matrix_world @ me.vertices[me.loops[li].vertex_index].co; X, Y, Z = v.x, v.z, -v.y
            if ax == 2: uv.data[li].uv = (X, -Z)
            elif ax == 0: uv.data[li].uv = (-Z if n[0] > 0 else Z, Y)
            else: uv.data[li].uv = (X if -n[1] > 0 else -X, Y)
# bevel the building's corners a touch so edges catch light like built walls
for name in ('garage','entry','gr_back','gr_right','core','roof','garage_roof','porch_roof','patio_roof','tower','tower_cap','pad','patio'):
    o = SC.objects[name]; md = o.modifiers.new('bv','BEVEL'); md.width = .012; md.segments = 2; md.limit_method = 'ANGLE'; md.angle_limit = math.radians(40)
    md.harden_normals = False; C.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier=md.name)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(W, 'shell.blend'))
print('objects', len([o for o in SC.objects if o.type=='MESH']), 'tris', sum(len(o.data.polygons) for o in SC.objects if o.type=='MESH'))
