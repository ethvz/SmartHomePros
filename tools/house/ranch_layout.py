# The 3 bed / 2 bath ranch: one description shared by the Blender build (ranch.py) and the 3D Home page (mdl/ranch.json).
# Coordinates are three.js world metres: x to the right as seen from the street, y up, z toward the street (+z = front).
# Plan numbers are written in "plan" x (0 = the left outside wall of the living space) and shifted by OX into the world.
# Run: python3 ranch_layout.py <out.json>
import json, sys

OX = -7.0                      # plan x 0 -> world x -7
FL = 0.15                      # finished floor (the slab sits on a low foundation)
CH = 2.7                       # ceiling height above the floor
EAVE = FL + CH + .25           # top plate / eave line
TE, TI = .2, .12               # exterior / interior wall thickness
X = lambda x: round(x + OX, 4)

# ---------------------------------------------------------------- rooms (plan x0, x1, z0, z1), floor finish
ROOMS = {
  'kitchen':  dict(x=(0, 4.6),     z=(-5, .4),   floor='wood', name='Kitchen'),
  'laundry':  dict(x=(0, 2.4),     z=(.4, 5),    floor='tile', name='Laundry'),
  'office':   dict(x=(2.4, 4.6),   z=(.4, 5),    floor='wood', name='Office'),
  'dining':   dict(x=(4.6, 8.0),   z=(-5, 1.8),  floor='wood', name='Dining'),
  'entry':    dict(x=(4.6, 8.0),   z=(1.8, 5),   floor='wood', name='Entry'),
  'living':   dict(x=(8.0, 12.4),  z=(-5, 5),    floor='wood', name='Living room'),
  'hall':     dict(x=(12.4, 20.8), z=(-1.0, .1), floor='wood', name='Hall'),
  'primary':  dict(x=(12.4, 16.6), z=(-5, -1.0), floor='wood', name='Primary bedroom'),
  'pbath':    dict(x=(16.6, 20.8), z=(-5, -2.6), floor='tile', name='Primary bath'),
  'closet':   dict(x=(16.6, 20.8), z=(-2.6, -1.0), floor='wood', name='Walk-in closet'),
  'bed2':     dict(x=(12.4, 15.8), z=(.1, 5),    floor='wood', name='Bedroom 2'),
  'hbath':    dict(x=(15.8, 17.8), z=(.1, 2.8),  floor='tile', name='Hall bath'),
  'linen':    dict(x=(15.8, 17.8), z=(2.8, 5),   floor='wood', name='Closet'),
  'bed3':     dict(x=(17.8, 20.8), z=(.1, 5),    floor='wood', name='Bedroom 3'),
  'garage':   dict(x=(-6.6, 0),    z=(-1.4, 5.6), floor='conc', name='Garage', garage=True),
}
HOUSE = dict(x=(0, 20.8), z=(-5, 5))          # the living space footprint (outside faces of the outside walls)

# ---------------------------------------------------------------- openings
# door kinds: 'door' (interior door, leaf swung open against the wall), 'open' (cased opening, no leaf),
# 'front' (front door, built live by the page), 'ext' (exterior door), 'slider' (patio slider), 'garage' (garage door, live)
# a, b: along the wall (plan x for walls along x, z for walls along z); lo, hi: above the floor
def W(a, b, lo=.9, hi=2.25): return dict(a=a, b=b, lo=lo, hi=hi, kind='window')
def D(a, b, kind='door', hi=2.1, hinge='a', swing=1): return dict(a=a, b=b, lo=0, hi=hi, kind=kind, hinge=hinge, swing=swing)

# exterior walls: (axis, at, from, to, outward sign, openings)   axis 'x' = runs along x at fixed z
EXT = [
  # back (z = -5): kitchen window over the sink, dining slider, living picture window, primary, primary bath
  ('x', -5, 0, 20.8, -1, [W(1.5, 3.1, 1.08, 2.25), D(5.4, 7.6, 'slider', 2.2), W(8.7, 11.7, .55, 2.3), W(13.9, 15.7), W(18.6, 19.8, 1.4, 2.2)]),
  # front (z = +5): laundry, office, front door, entry sidelight, living, bedroom 2, linen (none), bedroom 3
  ('x', 5, 0, 20.8, 1, [W(.8, 1.7, 1.1, 2.2), W(3.0, 4.0), D(5.6, 6.6, 'front', 2.15), W(8.7, 10.0, .55, 2.3), W(10.7, 12.0, .55, 2.3),
                        W(13.4, 14.9), W(18.6, 20.0)]),
  ('z', 0, -5, -1.4, -1, []),                                             # left, behind the range (outside)
  ('z', 0, -1.4, 5, -1, [D(2.4, 3.3, 'door', hinge='a', swing=-1)], 'gpaint'),   # left, shared with the garage: laundry door swings into the garage
  ('z', 20.8, -5, 5, 1, [W(-4.3, -3.5, 1.4, 2.2), W(-.75, -.15, 1.4, 2.2), W(2.0, 3.4)]),
]
GARAGE_WALLS = [   # the garage box (its own walls; the house's left wall is its right wall)
  ('x', 5.6, -6.6, 0, 1, [D(-5.85, -.75, 'garage', 2.2)]),
  ('x', -1.4, -6.6, 0, -1, [W(-4.2, -2.8, 1.2, 2.0)]),
  ('z', -6.6, -1.4, 5.6, -1, [D(-.4, .5, 'ext')]),
  ('z', 0, 5.0, 5.6, 1, []),            # the garage's right wall where it stands proud of the house front
]
# interior walls: (axis, at, from, to, openings)
INT = [
  ('x', .4, 0, 4.6, [D(.25, 1.1, 'door', hinge='a', swing=-1)]),          # kitchen | laundry + office
  ('z', 2.4, .4, 5, []),                                                     # laundry | office
  ('z', 4.6, .4, 5, [D(2.3, 3.2, 'door', hinge='b', swing=1)]),            # office | entry
  ('z', 12.4, -5, 5, [D(-.95, .05, 'open', 2.2), D(-4.6, -1.4, 'none')]),   # living | bedroom wing (hall opening); TV wall to z -1.4
  ('x', -1.0, 12.4, 20.8, [D(12.9, 13.8, 'door', hinge='a', swing=-1)]),   # hall | primary + closet
  ('x', .1, 12.4, 20.8, [D(12.9, 13.8, 'door', hinge='a', swing=1), D(16.4, 17.2, 'door', hinge='b', swing=1), D(18.3, 19.2, 'door', hinge='a', swing=1)]),
  ('z', 16.6, -5, -1.0, [D(-4.6, -3.8, 'door', hinge='a', swing=1), D(-2.2, -1.4, 'door', hinge='b', swing=1)]),     # primary | bath + closet
  ('x', -2.6, 16.6, 20.8, [D(18.6, 19.4, 'open', 2.1)]),                    # bath | closet (bath through the closet too)
  ('z', 15.8, .1, 5, []),                                                    # bed 2 | hall bath + linen
  ('x', 2.8, 15.8, 17.8, []),                                                # hall bath | linen
  ('z', 17.8, .1, 5, [D(3.3, 4.2, 'door', hinge='b', swing=1)]),          # linen opens into bedroom 3
]
# the 'none' opening on the TV wall is a placeholder (keeps the wall solid): drop it
INT[3] = ('z', 12.4, -5, 5, [D(-.95, .05, 'open', 2.2)])

# ---------------------------------------------------------------- outside
PORCH = dict(x=(4.6, 8.4), z=(5, 6.9))                 # covered porch (slab + 2 columns + shed roof)
PATIO = dict(x=(4.8, 10.4), z=(-7.6, -5))             # covered back patio
DRIVE = dict(x=(-6.6, 0), z=(5.6, 16))                # driveway to the street
WALK = [(6.1, 6.9), (6.1, 9.0), (1.0, 9.0), (0, 9.0)]  # porch steps to the drive
SITE = dict(x=(-18, 34), z=(-18, 22), street=(16.6, 22))

# ---------------------------------------------------------------- walk graph (plan x, z); the eye is 1.6 m above the floor
NODES = {
  'street': (6.1, 13.0), 'yard': (9.5, 9.5), 'drive': (-3.3, 9.6), 'side': (23.4, 8.2), 'porch': (6.1, 6.4),
  'foyer': (6.1, 3.6), 'liv_f': (10.2, 2.6), 'liv': (10.0, -1.6), 'din': (6.3, -1.2), 'kit': (2.6, -.4), 'sink': (2.3, -3.4),
  'ldoor': (.68, .4), 'laun': (1.2, 2.4), 'gdoor': (0, 2.85), 'gar': (-2.4, 2.85), 'odoor': (4.6, 2.75), 'office': (3.5, 2.8),
  'slider': (6.5, -5.0), 'patio': (6.5, -6.4),
  'hall0': (12.4, -.45), 'hall1': (13.35, -.45), 'hall2': (16.8, -.45), 'hall3': (18.75, -.45),
  'pdoor': (13.35, -1.0), 'prim': (14.4, -2.8), 'pbdoor': (16.6, -4.2), 'pbath': (18.4, -3.8), 'cldoor': (16.6, -1.8), 'clos': (17.6, -1.8),
  'b2door': (13.35, .1), 'bed2': (14.0, 2.6), 'hbdoor': (16.8, .1), 'hbath': (16.8, 1.3), 'b3door': (18.75, .1), 'bed3': (19.2, 2.6),
}
EDGES = [('street', 'yard'), ('street', 'porch'), ('yard', 'porch'), ('street', 'drive'), ('yard', 'side'), ('drive', 'yard'),
  ('porch', 'foyer'), ('foyer', 'liv_f'), ('foyer', 'din'), ('foyer', 'odoor'), ('odoor', 'office'), ('liv_f', 'liv'), ('liv', 'din'), ('din', 'kit'),
  ('kit', 'sink'), ('din', 'sink'), ('kit', 'ldoor'), ('ldoor', 'laun'), ('laun', 'gdoor'), ('gdoor', 'gar'), ('din', 'slider'), ('slider', 'patio'),
  ('liv', 'hall0'), ('liv_f', 'hall0'), ('hall0', 'hall1'), ('hall1', 'hall2'), ('hall2', 'hall3'), ('hall1', 'pdoor'), ('pdoor', 'prim'),
  ('prim', 'pbdoor'), ('pbdoor', 'pbath'), ('prim', 'cldoor'), ('cldoor', 'clos'), ('clos', 'pbath'), ('hall1', 'b2door'), ('b2door', 'bed2'),
  ('hall2', 'hbdoor'), ('hbdoor', 'hbath'), ('hall3', 'b3door'), ('b3door', 'bed3')]

# ---------------------------------------------------------------- products: pos (plan x, y above ground, z), view (facing), room node
# y values are world (FL included where noted). 'node' is where the walk ends before the close-up.
F = FL
PRODUCTS = {
  'ysign':  dict(pos=(8.2, .06, 8.2),       view=(.25, 0, 1),  node='yard', stand=True, s=1, d=1.5, ay=1.0),
  'dbcp':   dict(pos=(6.82, F+1.3, 5.02),   view=(0, 0, 1),    node='porch', d=.72),
  'lock':   dict(pos=(6.38, F+1.05, 4.99), view=(0, 0, 1),    node='porch', d=.72),
  'keypad': dict(pos=(7.0, F+1.35, 4.795),   view=(0, 0, -1),   node='foyer', d=.7),
  'hub':    dict(pos=(4.66, F+1.45, 3.9),   view=(1, 0, 0),    node='foyer', d=1.1),
  'window': dict(pos=(10.2, F+.5775, -4.864), view=(0, 0, 1),    node='liv', s=1.15, d=.5),
  'glass':  dict(pos=(12.34, F+2.38, -3.7), view=(-1, 0, 0),   node='liv', d=.7),
  'motion': dict(pos=(12.27, F+2.45, -4.73),   view=(-.7, -.35, .7), node='liv', d=.72),
  'icp':    dict(pos=(12.05, F+.62, -1.75), view=(-1, 0, .15), node='liv', stand=True, s=1.1, d=.6),
  'therm':  dict(pos=(12.34, F+1.45, 1.1),  view=(-1, 0, 0),   node='liv_f', d=.66),
  'plug':   dict(pos=(12.34, F+.32, 4.0),   view=(-1, 0, -.3), node='liv_f', d=.65),
  'water':  dict(pos=(2.3, F+.12, -4.48),    view=(.2, .42, .88), node='sink', flat=True, d=.62),
  'app':    dict(pos=(2.9, F+.9, -1.75),  view=(.12, .85, .5), node='kit', flat=True, s=1.25, d=.55, ay=.7),
  'fob':    dict(pos=(2.05, F+.905, -1.6),  view=(.15, .8, .6), node='kit', flat=True, s=1.2, d=.5),
  'fire':   dict(pos=(3.6, F+2.4, .34),     view=(0, 0, -1),   node='kit', d=.75),
  'smokeco':dict(pos=(15.2, F+2.45, -.94),  view=(0, 0, 1),    node='hall2', d=.9),
  'chime':  dict(pos=(14.9, F+.32, .04),    view=(0, 0, -1),   node='hall1', d=.7),
  'pendant':dict(pos=(12.46, F+1.0, -1.55), view=(1, 0, 0),    node='prim', s=1.25, d=.82),
  'garage': dict(pos=(-6.39, F+1.55, 4.3),   view=(1, 0, 0),    node='gar', d=.85),
  'ocspot': dict(pos=(-3.3, 2.75, 5.62),    view=(0, 0, 1),    node='drive', d=1.1),
  'ocp':    dict(pos=(20.55, 2.55, 5.02),   view=(.3, 0, 1),   node='side', d=.95),
}

def world(p): return [X(p[0]), p[1], p[2]]

def out():
  J = dict(OX=OX, FL=FL, CH=CH, EAVE=EAVE,
    rooms={k: dict(x=[X(r['x'][0]), X(r['x'][1])], z=list(r['z']), name=r['name'], floor=r['floor']) for k, r in ROOMS.items()},
    house=dict(x=[X(HOUSE['x'][0]), X(HOUSE['x'][1])], z=list(HOUSE['z'])),
    nodes={k: [X(v[0]), v[1]] for k, v in NODES.items()}, edges=EDGES,
    products={k: dict(v, pos=world(v['pos'])) for k, v in PRODUCTS.items()},
    porch=dict(x=[X(PORCH['x'][0]), X(PORCH['x'][1])], z=list(PORCH['z'])),
    front=dict(x=[X(5.6), X(6.6)], z=5.0), garageDoor=dict(x=[X(-5.85), X(-.75)], z=5.6, h=2.2),
    walls=[], furniture=FURN)
  # wall boxes (for the page's hotspot occlusion): every solid run, in world coordinates
  for axis, at, a, b, sgn, ops, *_ in EXT + GARAGE_WALLS:
    t = TE
    J['walls'] += wbox(axis, at - t if sgn > 0 else at, at if sgn > 0 else at + t, a, b, ops)
  for axis, at, a, b, ops in INT: J['walls'] += wbox(axis, at - TI/2, at + TI/2, a, b, ops)
  return J

def wbox(axis, c0, c1, a, b, ops):
  # solid spans along the wall, split at full-height openings (doors); windows count as solid (glass blocks the view of hotspots poorly anyway)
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
# name, plan x, z, rotY (radians, 0 = model's own front toward +z), fit (longest side metres) or scale
FURN = [
  dict(m='velvetsofa', x=X(9.2), z=-2.3, ry=1.5708, w=2.3),
  dict(m='modern_coffee_table_01', x=X(10.45), z=-2.3, ry=1.5708, w=1.1),
  dict(m='mid_century_lounge_chair', x=X(10.3), z=-4.25, ry=-.5),
  dict(m='modern_wooden_cabinet', x=X(12.13), z=-2.3, ry=-1.5708, w=1.6),
  dict(m='round_wooden_table_01', x=X(6.3), z=-2.6, w=1.15),
  dict(m='dining_chair_02', x=X(6.3), z=-3.38, ry=0, tint=0xe9e3d8),
  dict(m='dining_chair_02', x=X(7.08), z=-2.6, ry=-1.5708, tint=0xe9e3d8),
  dict(m='dining_chair_02', x=X(6.3), z=-1.82, ry=3.1416, tint=0xe9e3d8),
  dict(m='dining_chair_02', x=X(5.52), z=-2.6, ry=1.5708, tint=0xe9e3d8),
  dict(m='potted_plant_02', x=X(8.5), z=-4.5, h=1.3),
  dict(m='potted_plant_01', x=X(7.55), z=4.45, h=1.35),
  dict(m='potted_plant_04', x=X(.45), z=-4.65, y=FL+.94, h=.42),
  dict(m='modern_ceiling_lamp_01', x=X(6.3), z=-2.6, w=.55, hang=FL+CH),
  dict(m='car4', x=X(-3.3), z=10.2, ry=0, car=True),
]

if __name__ == '__main__':
  json.dump(out(), open(sys.argv[1] if len(sys.argv) > 1 else 'ranch.json', 'w'), separators=(',', ':'))
  print('ok')
