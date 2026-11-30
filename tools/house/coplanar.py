"""Remove z-fighting from the baked house: wherever two faces lie in the same plane and face the same way, the renderer
cannot tell which is in front and the two flicker through each other as the camera moves. This pass finds every such pair in
the exported glb, picks the face that should show (the lit one, else exterior over interior, trim over wall, small over
large) and sets the other back a few millimetres. Geometry only: lightmap UVs are untouched, so no rebake is needed.

  Blender -b -P coplanar.py -- in.glb out.glb bakedir      (bakedir holds int.png / ext.png / gnd.png)
"""
import sys, json, struct, collections, os
import numpy as np
TOL = .0008     # faces closer than this are treated as coplanar
STEP = .0018    # how far a losing face is set back, per level

def read_glb(p):
    b = open(p, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
    return json.loads(b[20:20+n]), bytearray(b[20+n+8:])
def write_glb(p, j, bin_):
    h = json.dumps(j, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); bin_ = bytes(bin_) + b'\0' * (-len(bin_) % 4)
    open(p, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(h) + len(bin_)) + struct.pack('<I4s', len(h), b'JSON') + h + struct.pack('<I4s', len(bin_), b'BIN\0') + bin_)
CT = {5126: ('f', 4), 5123: ('H', 2), 5125: ('I', 4), 5121: ('B', 1)}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
def acc(j, bin_, i):
    a = j['accessors'][i]; bv = j['bufferViews'][a['bufferView']]; c, sz = CT[a['componentType']]; nc = NC[a['type']]
    assert not bv.get('byteStride') or bv['byteStride'] == sz*nc
    return np.frombuffer(bin_, np.dtype('<'+c), a['count']*nc, bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], nc)
def node_mat(n):
    if 'matrix' in n: return np.array(n['matrix'], float).reshape(4, 4).T
    M = np.eye(4)
    if 'scale' in n: M = np.diag(list(n['scale']) + [1]) @ M
    if 'rotation' in n:
        x, y, z, w = n['rotation']; R = np.eye(4)
        R[:3, :3] = [[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)], [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)], [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]]
        M = R @ M
    if 'translation' in n: T = np.eye(4); T[:3, 3] = n['translation']; M = T @ M
    return M
def prims(j, bin_):
    out = []
    def walk(i, M):
        n = j['nodes'][i]; W = M @ node_mat(n)
        if 'mesh' in n:
            for pr in j['meshes'][n['mesh']]['primitives']:
                if pr.get('mode', 4) != 4 or 'indices' not in pr: continue
                L = acc(j, bin_, pr['attributes']['POSITION']); P = (W[:3, :3] @ L.astype(float).T).T + W[:3, 3]
                out.append(dict(node=n.get('name', '?'), mat=j['materials'][pr['material']]['name'] if 'material' in pr else '?', P=P, L=L, W=W,
                                I=acc(j, bin_, pr['indices']).reshape(-1, 3).astype(np.int64), uv=acc(j, bin_, pr['attributes']['TEXCOORD_1']) if 'TEXCOORD_1' in pr['attributes'] else None, pa=pr['attributes']['POSITION']))
        for c in n.get('children', []): walk(c, W)
    for r in j['scenes'][j.get('scene', 0)]['nodes']: walk(r, np.eye(4))
    return out
def clip(sub, c):
    out = sub
    for i in range(3):
        a = c[i]; e = c[(i+1) % 3] - a; inp = out; out = []
        if not inp: break
        s = [e[0]*(p[1]-a[1]) - e[1]*(p[0]-a[0]) for p in inp]
        for k in range(len(inp)):
            p, q, sp, sq = inp[k], inp[(k+1) % len(inp)], s[k], s[(k+1) % len(inp)]
            if sp >= 0: out.append(p)
            if (sp >= 0) != (sq >= 0): out.append(p + sp/(sp-sq)*(q-p))
    return out
def area(poly):
    if len(poly) < 3: return 0
    P = np.array(poly); return abs(np.dot(P[:, 0], np.roll(P[:, 1], -1)) - np.dot(P[:, 1], np.roll(P[:, 0], -1)))/2
def bary(t, p):
    a, b, c = t; v0, v1, v2 = b-a, c-a, p-a; d = v0[0]*v1[1] - v1[0]*v0[1]
    v = (v2[0]*v1[1] - v1[0]*v2[1])/d; w = (v0[0]*v2[1] - v2[0]*v0[1])/d; return np.array([1-v-w, v, w])

def scan(PR, lum):
    """-> faces [(prim, [tri...], normal)], conflicts {(fa, fb): [area, lumA*area, lumB*area, point]}"""
    bins = collections.defaultdict(list); face_of = {}; faces = []
    for pi, q in enumerate(PR):
        P, I = q['P'], q['I']; a, b, c = P[I[:, 0]], P[I[:, 1]], P[I[:, 2]]; N = np.cross(b-a, c-a); ln = np.linalg.norm(N, axis=1); N = N/np.maximum(ln, 1e-12)[:, None]
        par = {}
        def find(x):
            while par.setdefault(x, x) != x: par[x] = par[par[x]]; x = par[x]
            return x
        keyv = {}
        for ti in np.nonzero(ln > 2e-6)[0]:
            n = N[ti]; nk = tuple(np.round(n, 2) + 0.); d = float(n @ a[ti]); k = (nk, int(np.floor(d/TOL)))
            ax = int(np.argmax(np.abs(n))); u = np.cross(n, np.eye(3)[(ax+1) % 3]); u /= np.linalg.norm(u); v = np.cross(n, u)
            pts = np.array([[p @ u, p @ v] for p in (a[ti], b[ti], c[ti])])
            if (pts[1, 0]-pts[0, 0])*(pts[2, 1]-pts[0, 1]) - (pts[1, 1]-pts[0, 1])*(pts[2, 0]-pts[0, 0]) < 0: order = [0, 2, 1]
            else: order = [0, 1, 2]
            bins[k].append((d, pts[order], pts.min(0), pts.max(0), pi, int(ti), order, n))
            for vi in I[ti]:           # triangles of one primitive that share a vertex in the same plane are one face
                kk = (nk, round(d/TOL/4), int(vi)); o = keyv.get(kk)
                if o is None: keyv[kk] = int(ti)
                else: par[find(int(ti))] = find(o)
            find(int(ti))
        grp = collections.defaultdict(list)
        for ti in par: grp[find(ti)].append(ti)
        for g in grp.values():
            for ti in g: face_of[(pi, ti)] = len(faces)
            faces.append((pi, g, N[g[0]]))
    conf = {}
    for (nk, k), L in bins.items():
        M = L + bins.get((nk, k+1), [])
        for i, A in enumerate(L):
            for B in M[i+1:]:
                if abs(A[0]-B[0]) > TOL: continue
                w = np.minimum(A[3], B[3]) - np.maximum(A[2], B[2])
                if w[0] < .002 or w[1] < .002: continue
                fa, fb = face_of[(A[4], A[5])], face_of[(B[4], B[5])]
                if fa == fb: continue
                poly = clip(list(A[1]), B[1]); ar = area(poly)
                if ar < 1e-4: continue
                c = np.mean(poly, axis=0); la = lum(PR[A[4]], A, c); lb = lum(PR[B[4]], B, c)
                if fa > fb: fa, fb, la, lb = fb, fa, lb, la
                e = conf.setdefault((fa, fb), [0, 0, 0, None]); e[0] += ar; e[1] += la*ar; e[2] += lb*ar
                if e[3] is None:
                    q = PR[A[4]]; tri = q['P'][q['I'][A[5]]][A[6]]; e[3] = bary(A[1], c) @ tri
    return faces, conf

def rank(q):   # which surface should show when the light is the same on both
    m = q['mat']; base, _, atlas = m.partition('@'); s = 0
    if atlas == 'ext': s += 4
    if q['node'].startswith('ceil'): s -= 8
    if base == 'trim': s += 1
    return s

def run(src, dst, bake):
    j, bin_ = read_glb(src); LM = {}
    try:
        import bpy
        for k in ('int', 'ext', 'gnd'):
            f = os.path.join(bake, k + '.png')
            if os.path.exists(f):
                im = bpy.data.images.load(f); w, h = im.size; px = np.empty(w*h*4, np.float32); im.pixels.foreach_get(px); LM[k] = px.reshape(h, w, 4)[:, :, :3].mean(2)
    except ImportError: pass
    def lum(q, A, c):
        m = LM.get(q['mat'].partition('@')[2])
        if m is None or q['uv'] is None: return -1.
        uv = bary(A[1], c) @ q['uv'][q['I'][A[5]]][A[6]].astype(float); h, w = m.shape
        return float(m[int(np.clip((1-uv[1])*h, 0, h-1)), int(np.clip(uv[0]*w, 0, w-1))])
    for it in range(12):
        PR = prims(j, bin_); faces, conf = scan(PR, lum)
        tot = sum(e[0] for e in conf.values()); print('COPLANAR pass %d: %d pairs, %.2f m2' % (it, len(conf), tot))
        if not conf: break
        beats = []
        for (fa, fb), (ar, la, lb, pt) in conf.items():
            la /= ar; lb /= ar; qa, qb = PR[faces[fa][0]], PR[faces[fb][0]]
            if la >= 0 and lb >= 0 and max(la, lb) > 1.6*min(la, lb) + .004: win = la > lb
            elif rank(qa) != rank(qb): win = rank(qa) > rank(qb)
            elif la != lb: win = la > lb
            else: win = len(faces[fa][1]) <= len(faces[fb][1])
            beats.append((fa, fb) if win else (fb, fa))
            if (it == 0 and ar > .15) or it > 5: print('  %-18s %-18s %.2f m2 at %s  light %.3f / %.3f -> %s' % (qa['mat'], qb['mat'], ar, np.round(pt, 2), la, lb, (qa if win else qb)['mat']))
        depth = collections.defaultdict(int)
        for _ in range(6):
            ch = False
            for w_, l_ in beats:
                if depth[l_] < depth[w_] + 1 and depth[w_] < 5: depth[l_] = depth[w_] + 1; ch = True
            if not ch: break
        moved = collections.defaultdict(dict)
        for f, d in depth.items():
            if not d: continue
            pi, g, n = faces[f]; q = PR[pi]; dl = np.linalg.inv(q['W'][:3, :3]) @ (-n*STEP*d)
            for vi in set(q['I'][g].ravel().tolist()):
                o = moved[pi].get(vi)
                if o is None or np.dot(dl, dl) > np.dot(o, o): moved[pi][vi] = dl
        for pi, mv in moved.items():
            q = PR[pi]; a = j['accessors'][q['pa']]; bv = j['bufferViews'][a['bufferView']]; off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
            L = np.frombuffer(bin_, '<f4', a['count']*3, off).reshape(-1, 3).copy()
            for vi, dl in mv.items(): L[vi] += dl
            bin_[off:off+L.nbytes] = L.astype('<f4').tobytes(); a['min'] = [float(x) for x in L.min(0)]; a['max'] = [float(x) for x in L.max(0)]
    write_glb(dst, j, bin_); print('COPLANAR_OK', dst)

if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else sys.argv[1:]
    run(a[0], a[1], a[2] if len(a) > 2 else '')
