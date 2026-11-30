# The 3 bed / 2 bath ranch: one description shared by the Blender build (ranch.py) and the 3D Home page (mdl/ranch.json).
# It follows the owner-approved floor plan (ranch_plan.png): front of the house toward the street, the two-car garage
# standing out in front on the left, kitchen across the back left, laundry/mud room and dining between them, a vaulted
# great room in the middle with the entry in its front corner, and the bedroom wing on the right.
# Coordinates are three.js world metres: x to the right as seen from the street, y up, z toward the street (+z = front).
# Plan numbers are written in "plan" x (0 = the left outside wall) and shifted by OX into the world.
# Run: python3 ranch_layout.py <out.json>
import json, sys

OX = -9.0                      # plan x 0 -> world x -9 (the whole lot is roughly centred on x = 0)
FL = 0.15                      # finished floor (the slab sits on a low foundation)
CH = 2.7                       # ceiling height above the floor
EAVE = FL + CH + .25           # top plate / eave line
TE, TI = .2, .12               # exterior / interior wall thickness
X = lambda x: round(x + OX, 4)
W_ = 18.8                      # house width (plan x 0..18.8)
ZB, ZF = -5.0, 5.2             # back and front outside faces of the house
GZ = 11.7                      # front of the garage (it stands out in front of the laundry + dining)

# ---------------------------------------------------------------- rooms (plan x0, x1, z0, z1), floor finish
# the great room is two rectangles round the entry (roomAt() picks the first match, so the entry comes first)
ROOMS = {
  'kitchen':  dict(x=(0, 6.5),     z=(ZB, -.3),  floor='checker', name='Kitchen'),
  'laundry':  dict(x=(0, 2.8),     z=(-.3, ZF),  floor='checker', name='Laundry'),
  'dining':   dict(x=(2.8, 6.5),   z=(-.3, ZF),  floor='wood', name='Dining'),
  'entry':    dict(x=(6.5, 8.8),   z=(2.8, ZF),  floor='wood', name='Entry'),
  'great':    dict(x=(6.5, 11.9),  z=(ZB, 2.8),  floor='wood', name='Great room'),
  'great2':   dict(x=(8.8, 11.9),  z=(2.8, ZF),  floor='wood', name='Great room'),
  'hall':     dict(x=(11.9, W_),   z=(-.4, .7),  floor='wood', name='Hall'),
  'primary':  dict(x=(11.9, 15.8), z=(ZB, -.4),  floor='wood', name='Primary bedroom'),
  'pbath':    dict(x=(15.8, W_),   z=(ZB, -2.2), floor='tile', name='Primary bath'),
  'closet':   dict(x=(15.8, W_),   z=(-2.2, -.4), floor='wood', name='Walk-in closet'),
  'bed2':     dict(x=(11.9, 15.0), z=(.7, ZF),   floor='wood', name='Bedroom 2'),
  'hbath':    dict(x=(15.0, W_),   z=(.7, 2.6),  floor='tile', name='Hall bath'),
  'bed3':     dict(x=(15.0, W_),   z=(2.6, ZF),  floor='wood', name='Bedroom 3'),
  'garage':   dict(x=(0, 6.5),     z=(ZF, GZ),   floor='conc', name='Garage', garage=True),
}
HOUSE = dict(x=(0, W_), z=(ZB, ZF))          # the living space footprint (outside faces of the outside walls)

# ---------------------------------------------------------------- openings
# door kinds: 'door' (interior door, leaf swung open against the wall), 'open' (cased opening, no leaf),
# 'front' (front door, built live by the page), 'ext' (exterior door), 'slider' (patio slider), 'garage' (garage door, live)
# a, b: along the wall (plan x for walls along x, z for walls along z); lo, hi: above the floor
def W(a, b, lo=.9, hi=2.25): return dict(a=a, b=b, lo=lo, hi=hi, kind='window')
def D(a, b, kind='door', hi=2.1, hinge='a', swing=1): return dict(a=a, b=b, lo=0, hi=hi, kind=kind, hinge=hinge, swing=swing)

FRONT = (7.2, 8.2)             # front door (plan x), hinge on the left, latch + Smart Lock on the right
GDOOR = (.8, 5.7)              # two-car garage door (plan x)
SLIDER = (8.0, 10.4)           # great room patio slider (plan x)

# exterior walls: (axis, at, from, to, outward sign, openings[, outer material])   axis 'x' = runs along x at fixed z
EXT = [
  # back: kitchen window over the sink, great room slider, primary bedroom, primary bath
  ('x', ZB, 0, W_, -1, [W(.45, 1.65, 1.08, 2.25), D(*SLIDER, 'slider', 2.2), W(13.0, 14.8), W(16.6, 17.4, 1.4, 2.2)]),
  # front, left part: the wall the garage shares with the laundry + dining (laundry door into the garage)
  ('x', ZF, 0, 6.5, 1, [D(.95, 1.85, 'door', hinge='a', swing=-1)], 'gpaint'),
  # front, right part: front door, great room, bedroom 2, bedroom 3
  ('x', ZF, 6.5, W_, 1, [D(*FRONT, 'front', 2.15), W(9.3, 10.5, .55, 2.3), W(12.7, 14.2), W(16.1, 17.7)]),
  ('z', 0, ZB, ZF, -1, [W(-3.3, -2.1, 1.08, 2.25), W(2.2, 3.2, 1.1, 2.1)]),                  # left: kitchen, laundry
  ('z', W_, ZB, ZF, 1, [W(-4.3, -3.5, 1.4, 2.2), W(-.15, .45, 1.4, 2.2), W(1.3, 2.0, 1.4, 2.2), W(3.3, 4.5)]),
]
GARAGE_WALLS = [   # the garage box (its own walls; the house's front wall is its back wall)
  ('x', GZ, 0, 6.5, 1, [D(*GDOOR, 'garage', 2.2)]),
  ('z', 0, ZF, GZ, -1, [W(8.0, 9.2, 1.2, 2.0)]),
  ('z', 6.5, ZF, GZ, 1, [D(9.2, 10.1, 'ext')]),     # side door toward the front walk
]
# interior walls: (axis, at, from, to, openings)
INT = [
  ('x', -.3, 0, 6.5, [D(3.3, 6.0, 'open', 2.2)]),                                  # kitchen | laundry + dining (open to dining)
  ('z', 2.8, -.3, ZF, [D(.9, 1.8, 'door', hinge='a', swing=-1)]),                  # laundry | dining
  ('z', 6.5, -.3, ZF, [D(.3, 2.3, 'open', 2.2)]),                                  # dining | great room + entry (the kitchen is OPEN to the great room: no wall)
  ('x', 2.8, 6.5, 8.8, [D(6.9, 8.4, 'open', 2.2)]),                                # entry | great room
  ('z', 8.8, 2.8, ZF, []),                                                          # entry | great room (the Smart Hub wall)
  ('z', 11.9, ZB, ZF, [D(-.4, .7, 'open', 2.2)]),                                  # great room | bedroom wing (hall)
  ('x', -.4, 11.9, W_, [D(12.9, 13.8, 'door', hinge='a', swing=-1)]),              # hall | primary + closet
  ('x', .7, 11.9, W_, [D(12.9, 13.8, 'door', hinge='a', swing=1), D(16.4, 17.2, 'door', hinge='b', swing=1)]),   # hall | bed 2 + hall bath
  ('z', 15.8, ZB, -.4, [D(-1.85, -1.0, 'door', hinge='a', swing=1)]),             # primary | bath + closet (into the closet)
  ('x', -2.2, 15.8, W_, [D(16.9, 17.7, 'door', hinge='a', swing=-1)]),            # closet | primary bath
  ('z', 15.0, .7, ZF, []),                                                          # bed 2 | hall bath + bed 3
  ('x', 2.6, 15.0, W_, [D(16.4, 17.2, 'door', hinge='b', swing=1)]),              # hall bath | bed 3
]

# ---------------------------------------------------------------- outside
PORCH = dict(x=(6.5, 10.6), z=(ZF, 7.1))               # covered porch (slab, 2 columns, gable roof) against the garage side
PATIO = dict(x=(7.4, 11.0), z=(-7.6, ZB))              # covered back patio outside the slider
DRIVE = dict(x=(0, 6.5), z=(GZ, 17.7))                 # driveway to the street
WALK = dict(x=(7.2, 8.2), z=(7.1, 17.7))               # porch steps straight to the sidewalk
SITE = dict(x=(-12, 31), z=(-18, 26), street=(19.5, 26))

# ---------------------------------------------------------------- walk graph (plan x, z); the eye is 1.55 m above the floor
NODES = {
  'street': (7.7, 17.0), 'yard': (12.0, 12.5), 'drive': (3.2, 15.0), 'porch': (7.7, 6.4),
  'foyer': (7.7, 4.0), 'eo': (7.65, 2.8), 'great_f': (10.3, 3.6), 'great': (9.3, -1.6),
  'dgo': (6.5, 1.3), 'din': (4.6, 1.6), 'kdo': (4.6, -.3), 'kit': (5.1, -1.2), 'kgo': (6.5, -3.4), 'kE': (5.3, -3.5),
  'kB': (3.2, -3.7), 'sink': (1.3, -3.7),
  'ldoor': (2.8, 1.35), 'laun': (1.5, 1.8), 'gdoor': (1.4, ZF), 'gar': (3.3, 7.4),
  'slider': (9.2, ZB), 'patio': (9.2, -6.4),
  'hall0': (11.9, .15), 'hall1': (13.35, .15), 'hall2': (14.6, .15), 'hall3': (16.8, .15),
  'pdoor': (13.35, -.4), 'prim': (13.8, -2.3), 'cldoor': (15.8, -1.42), 'clos': (17.0, -1.3), 'pbdoor': (17.3, -2.2), 'pbath': (17.1, -3.7),
  'b2door': (13.35, .7), 'bed2': (13.4, 2.8), 'hbdoor': (16.8, .7), 'hbath': (16.8, 1.65), 'b3door': (16.8, 2.6), 'bed3': (16.8, 3.9),
}
EDGES = [('street', 'yard'), ('street', 'porch'), ('yard', 'porch'), ('street', 'drive'), ('drive', 'yard'),
  ('porch', 'foyer'), ('foyer', 'eo'), ('eo', 'great_f'), ('eo', 'great'), ('eo', 'dgo'), ('great_f', 'great'),
  ('great', 'dgo'), ('dgo', 'din'), ('din', 'kdo'), ('kdo', 'kit'), ('great', 'kgo'), ('kgo', 'kE'), ('kE', 'kit'), ('kE', 'kB'), ('kB', 'sink'),
  ('din', 'ldoor'), ('ldoor', 'laun'), ('laun', 'gdoor'), ('gdoor', 'gar'), ('great', 'slider'), ('slider', 'patio'),
  ('great', 'hall0'), ('great_f', 'hall0'), ('hall0', 'hall1'), ('hall1', 'hall2'), ('hall2', 'hall3'), ('hall1', 'pdoor'), ('pdoor', 'prim'),
  ('prim', 'cldoor'), ('cldoor', 'clos'), ('clos', 'pbdoor'), ('pbdoor', 'pbath'), ('hall1', 'b2door'), ('b2door', 'bed2'),
  ('hall3', 'hbdoor'), ('hbdoor', 'hbath'), ('hbath', 'b3door'), ('b3door', 'bed3')]

# ---------------------------------------------------------------- products: pos (plan x, y above ground, z), view (facing), room node
# y values are world (FL included where noted). 'node' is where the walk ends before the close-up. Numbers = the floor plan's.
F = FL; WI = TI / 2           # half an interior wall
PRODUCTS = {
  'ysign':  dict(pos=(10.6, .06, 9.6),        view=(-.2, 0, 1),  node='yard', stand=True, s=1, d=1.5, ay=1.0),          # 1
  'dbcp':   dict(pos=(8.5, F+1.3, ZF+.065),    view=(0, 0, 1),    node='porch', d=.72),                                  # 2
  'lock':   dict(pos=(8.02, F+1.05, ZF-.01),  view=(0, 0, 1),    node='porch', d=.72),                                  # 3
  'keypad': dict(pos=(7.15, F+1.35, ZB+TE+.005), view=(0, 0, 1),  node='great', d=.7),                                   # 4 (by the back slider)
  'ocp':    dict(pos=(12.0, 2.55, ZB-.02),    view=(.3, 0, -1),  node='patio', d=.95),                                  # 5 (backyard)
  'garage': dict(pos=(3.3, F+1.55, ZF+.005),  view=(0, 0, 1),    node='gar', d=.85),                                    # 6
  'hub':    dict(pos=(8.8-WI, F+1.45, 3.75),  view=(-1, 0, 0),   node='foyer', d=1.1),                                  # 7
  'icp':    dict(pos=(11.5, F+.62, -1.85),   view=(-1, 0, .15), node='great', stand=True, s=1.1, d=.6),                # 8
  'motion': dict(pos=(11.77, F+2.45, -4.73),  view=(-.7, -.35, .7), node='great', d=.72),                               # 9
  'glass':  dict(pos=(6.5+WI+.005, F+2.38, 0.0), view=(1, 0, 0), node='great', d=.7),                                  # 10
  'window': dict(pos=(9.2, F+2.1, -4.85),     view=(0, 0, 1),    node='great', s=1.15, d=.5),                           # 11 (on the slider)
  'therm':  dict(pos=(11.9-WI, F+1.45, 1.8),  view=(-1, 0, 0),   node='great_f', d=.66),                                # 12
  'smokeco':dict(pos=(13.8, F+2.45, -.4+WI),  view=(0, 0, 1),    node='hall1', d=.9),                                   # 13
  'fire':   dict(pos=(14.7, F+2.4, -.4+WI),   view=(0, 0, 1),    node='hall2', d=.75),                                  # 14
  'water':  dict(pos=(1.05, F+.12, -4.48),    view=(.2, .42, .88), node='sink', flat=True, d=.62),                     # 15
  'plug':   dict(pos=(10.9, F+.32, ZF-TE),    view=(-.3, 0, -1), node='great_f', d=.65, lamp=(.45, -.4)),               # 17
  'fob':    dict(pos=(3.3, F+.905, -2.25),    view=(.15, .8, .6), node='kit', flat=True, s=1.2, d=.5),                  # 18
  'app':    dict(pos=(4.15, F+.9, -2.35),     view=(.12, .85, .5), node='kit', flat=True, s=1.25, d=.55, ay=.7),        # 19
  'pendant':dict(pos=(11.9+WI+.028, F+1.0, -4.2),  view=(1, 0, 0),    node='prim', s=1.25, d=.82),                           # 20
  'chime':  dict(pos=(15.8-WI, F+.32, -.72),  view=(-1, 0, 0),   node='prim', d=.7),                                    # 21
  'ocspot': dict(pos=(3.25, 2.75, GZ+.02),    view=(0, 0, 1),    node='drive', d=1.1),                                  # 22
}

# ---------------------------------------------------------------- wall art (mid-century prints in thin walnut frames)
# wall: 'x+' = on a wall facing +x (plan x = at), 'x-', 'z+', 'z-'; c = centre along the wall (z for x walls, plan x for z walls); y = centre height
ART = [
  dict(wall='z-', at=ZF - TE, c=4.9,  y=FL + 1.62, w=1.15, h=.8, d='hills'),                 # dining room, over the sideboard
  dict(wall='x+', at=8.8 + TI/2, c=4.05, y=FL + 1.5, w=.85, h=1.1, d='circles'),               # great room, the wall behind the Smart Hub
  dict(wall='z-', at=.7 - TI/2, c=15.1, y=FL + 1.5, w=.7, h=.9, d='burst'),                    # hall
  dict(wall='x-', at=15.8 - TI/2, c=-3.45, y=FL + 1.6, w=1.0, h=.75, d='stones'),              # primary bedroom, over the dresser
  dict(wall='x+', at=6.5 + TI/2, c=3.75, y=FL + 1.55, w=.62, h=.82, d='peak'),                 # entry, over the console
  # framed photographs: a row in the great room, a pair flanking the hall print, one in each bedroom, one in the dining room
  dict(wall='x-', at=11.9 - TI/2, c=3.05, y=FL + 1.55, w=.46, h=.6, d='ph_lake', f='black'),
  dict(wall='x-', at=11.9 - TI/2, c=3.75, y=FL + 1.55, w=.46, h=.6, d='ph_family', f='black'),
  dict(wall='x-', at=11.9 - TI/2, c=4.45, y=FL + 1.55, w=.46, h=.6, d='ph_coast', f='black'),
  dict(wall='z-', at=.7 - TI/2, c=14.25, y=FL + 1.5, w=.4, h=.5, d='ph_couple', f='black'),
  dict(wall='z-', at=.7 - TI/2, c=15.95, y=FL + 1.5, w=.4, h=.5, d='ph_trees', f='black'),
  dict(wall='x+', at=11.9 + TI/2, c=2.97, y=FL + 2.0, w=1.2, h=.5, d='ph_dunes', f='walnut'),    # bedroom 2, over the bed (above the board and batten)
  dict(wall='z+', at=2.6 + TI/2, c=15.72, y=FL + 1.5, w=.55, h=.7, d='ph_city', f='black'),     # bedroom 3
  dict(wall='x+', at=2.8 + TI/2, c=3.45, y=FL + 1.65, w=.6, h=.8, d='leaf', f='walnut'),        # dining room, beside the laundry door
]
def art_uv(a):   # the print's rectangle in the house's world-metre planar UVs (see ranch.py finish())
  w, h, c = a['w'], a['h'], a['c']
  if a['wall'] == 'x+': u0 = -(c + w/2)
  elif a['wall'] == 'x-': u0 = c - w/2
  elif a['wall'] == 'z+': u0 = X(c) - w/2
  else: u0 = -(X(c) + w/2)
  return dict(u0=u0, v0=a['y'] - h/2, w=w, h=h, d=a.get('d', 'hills'))

def world(p): return [X(p[0]), p[1], p[2]]

def out():
  J = dict(OX=OX, FL=FL, CH=CH, EAVE=EAVE,
    rooms={k: dict(x=[X(r['x'][0]), X(r['x'][1])], z=list(r['z']), name=r['name'], floor=r['floor']) for k, r in ROOMS.items()},
    house=dict(x=[X(HOUSE['x'][0]), X(HOUSE['x'][1])], z=list(HOUSE['z'])),
    nodes={k: [X(v[0]), v[1]] for k, v in NODES.items()}, edges=EDGES,
    products={k: dict(v, pos=world(v['pos'])) for k, v in PRODUCTS.items()},
    porch=dict(x=[X(PORCH['x'][0]), X(PORCH['x'][1])], z=list(PORCH['z'])),
    front=dict(x=[X(FRONT[0]), X(FRONT[1])], z=ZF), garageDoor=dict(x=[X(GDOOR[0]), X(GDOOR[1])], z=GZ, h=2.2),
    walls=[], furniture=FURN, art=[art_uv(a) for a in ART])
  # wall boxes (for the page's hotspot occlusion): every solid run, in world coordinates
  for axis, at, a, b, sgn, ops, *_ in EXT + GARAGE_WALLS:
    t = TE
    J['walls'] += wbox(axis, at - t if sgn > 0 else at, at if sgn > 0 else at + t, a, b, ops)
  for axis, at, a, b, ops in INT: J['walls'] += wbox(axis, at - TI/2, at + TI/2, a, b, ops)
  return J

def wbox(axis, c0, c1, a, b, ops):
  # solid spans along the wall, split at full-height openings (doors); windows count as solid
  cuts = sorted([(o['a'], o['b']) for o in ops if o['kind'] != 'window'])
  spans, s = [], a
  for oa, ob in cuts: spans.append((s, oa)); s = ob
  spans.append((s, b))
  out = []
  for s0, s1 in spans:
    if s1 - s0 < .02: continue
    if axis == 'x': out.append([X(s0), FL, c0, X(s1), FL + CH, c1])
    else: out.append([X(c0), FL, s0, X(c1), FL + CH, s1])
  return out

# ---------------------------------------------------------------- furniture the PAGE loads (stock glTF) - also imported into the bake as shadow casters
# name, world x, z, rotY (radians, 0 = model's own front toward +z), fit (longest side metres) or scale
TVW = 11.9 - WI                  # great room TV wall (inner face)
FURN = [
  dict(m='velvetsofa', x=X(TVW - 3.15), z=-2.4, ry=1.5708, w=2.3),
  dict(m='modern_coffee_table_01', x=X(TVW - 1.9), z=-2.4, ry=1.5708, w=1.1),
  dict(m='mid_century_lounge_chair', x=X(TVW - 2.0), z=-4.3, ry=-.5),
  dict(m='modern_wooden_cabinet', x=X(TVW - .25), z=-2.4, ry=-1.5708, w=1.6),
  dict(m='round_wooden_table_01', x=X(4.65), z=2.2, w=1.15),
  dict(m='dining_chair_02', x=X(4.65), z=1.42, ry=0, tint=0xe9e3d8),
  dict(m='dining_chair_02', x=X(5.43), z=2.2, ry=-1.5708, tint=0xe9e3d8),
  dict(m='dining_chair_02', x=X(4.65), z=2.98, ry=3.1416, tint=0xe9e3d8),
  dict(m='dining_chair_02', x=X(3.87), z=2.2, ry=1.5708, tint=0xe9e3d8),
  dict(m='potted_plant_02', x=X(7.0), z=-.9, h=1.3),
  dict(m='potted_plant_01', x=X(8.45), z=4.75, h=1.35),
  dict(m='potted_plant_04', x=X(4.1), z=-4.65, y=FL+.94, h=.42),
  dict(m='modern_ceiling_lamp_01', x=X(4.65), z=2.2, w=.55, hang=FL+CH),
  dict(m='car4', x=X(3.25), z=15.4, ry=0, car=True),
]

if __name__ == '__main__':
  json.dump(out(), open(sys.argv[1] if len(sys.argv) > 1 else 'ranch.json', 'w'), separators=(',', ':'))
  print('ok')
