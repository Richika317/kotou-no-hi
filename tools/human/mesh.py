"""MakeHuman の人体（CC0）から、ゲームの人と獣と手を作る。
使い方: python3 tools/human/mesh.py <makehuman のフォルダ> <mpfb2 のフォルダ>
出力:   tools/human/out/*.npz（bake.py と anim.py が読む）"""
import sys, json, os, numpy as np
MH, MP = sys.argv[1], sys.argv[2]; D = MH + '/makehuman/data/'; OUT = os.path.join(os.path.dirname(__file__), 'out'); os.makedirs(OUT, exist_ok=True)
V, VT, F, g = [], [], {}, None
for l in open(D + '3dobjs/base.obj'):
    p = l.split()
    if not p: continue
    if p[0] == 'v': V.append([float(x) for x in p[1:4]])
    elif p[0] == 'vt': VT.append([float(x) for x in p[1:3]])
    elif p[0] == 'g': g = p[1]; F.setdefault(g, [])
    elif p[0] == 'f': F[g].append([tuple(int(i) - 1 for i in q.split('/')[:2]) for q in p[1:]])
V, VT = np.array(V), np.array(VT)
def target(n):
    o = np.zeros_like(V)
    for l in open(D + 'targets/' + n + '.target'):
        if l[0] != '#' and l.strip(): q = l.split(); o[int(q[0])] = [float(x) for x in q[1:4]]
    return o
U = 'macrodetails/universal-'
WHO = {
    'm': [(U + 'male-young-averagemuscle-averageweight', .55), (U + 'male-young-maxmuscle-averageweight', .45), ('macrodetails/caucasian-male-young', .45), ('macrodetails/asian-male-young', .55)],
    'f': [(U + 'female-young-averagemuscle-averageweight', .7), (U + 'female-young-maxmuscle-averageweight', .3), ('macrodetails/caucasian-female-young', .45), ('macrodetails/asian-female-young', .55)],
    'e': [(U + 'male-old-averagemuscle-averageweight', .6), (U + 'male-old-averagemuscle-minweight', .4), ('macrodetails/caucasian-male-old', .6), ('macrodetails/asian-male-old', .4)],
    'b': [(U + 'male-old-averagemuscle-minweight', .75), (U + 'male-young-maxmuscle-minweight', .5), ('macrodetails/african-male-old', .3)],
}
BODY = {k: V + sum(target(n) * w for n, w in t) for k, t in WHO.items()}
rig = json.load(open(MP + '/src/mpfb/data/rigs/standard/rig.game_engine.json')); rig = rig.get('bones', rig)
names, par = ['Root'], [-1]
def walk(n):
    for k, b in rig.items():
        if b['parent'] == n and k not in names: names.append(k); par.append(names.index(n)); walk(k)
walk('Root')
W0 = json.load(open(MP + '/src/mpfb/data/rigs/standard/weights.game_engine.json'))['weights']
W = np.zeros((len(V), len(names)))
for k, l in W0.items():
    if k in names:
        for i, x in l: W[i, names.index(k)] += x
W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
cube = {k: np.unique([q[0] for f in x for q in f]) for k, x in F.items() if k.startswith('joint')}
def skel(P):
    h, t = [], []
    for n in names:
        for o, e in ((h, 'head'), (t, 'tail')):
            b = rig[n][e]; o.append(P[cube[b['cube_name']]].mean(0) if b['strategy'] == 'CUBE' else P[b['vertex_indices']].mean(0))
    return np.array(h), np.array(t)
def normals(P, T):
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); o = np.zeros_like(P)
    for k in range(3): np.add.at(o, T[:, k], n)
    return o / np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-9)
def smooth(P, T, it, k=.5, pin=None):
    E = np.unique(np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), axis=1), axis=0); c = np.bincount(E.ravel(), minlength=len(P))[:, None]
    for _ in range(it):
        s = np.zeros_like(P); np.add.at(s, E[:, 0], P[E[:, 1]]); np.add.at(s, E[:, 1], P[E[:, 0]]); q = P + (s / np.maximum(c, 1) - P) * k
        P = q if pin is None else np.where(pin[:, None], P, q)
    return P
def tri(fs): return [(f[0], f[i], f[i + 1]) for f in fs for i in range(1, len(f) - 1)]
class Part:
    """場所（人ごと）、uv、重み、面。v は同じ場所の点をまとめる番号"""
    def __init__(s, name, pos, uv, w, T, v): s.name, s.pos, s.uv, s.w, s.T, s.v = name, pos, uv, w, T, v
def part(name, fs, P=None, w=None, uv=None):
    t = tri(fs); key = {}; T = [[key.setdefault(c, len(key)) for c in f] for f in t]; ks = list(key); vi = np.array([k[0] for k in ks]); P = P or BODY
    return Part(name, {k: p[vi].copy() for k, p in P.items()}, (VT if uv is None else uv)[[k[1] for k in ks]], (W if w is None else w)[vi], np.array(T), vi)
def edit(pt, fn):
    """同じ場所の点をまとめた網で形を直す。fn(名前, 場所, 面) → 場所"""
    u, inv = np.unique(pt.v, return_inverse=True); first = np.array([np.argmax(inv == i) for i in range(len(u))]); T = inv[pt.T]; T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]
    for k in pt.pos: pt.pos[k] = fn(k, pt.pos[k][first], T, u)[inv]
    return pt
def uvscale(pt, k='m'):
    p, u, T = pt.pos[k], pt.uv, pt.T; a = np.linalg.norm(np.cross(p[T[:, 1]] - p[T[:, 0]], p[T[:, 2]] - p[T[:, 0]]), axis=1).sum(); d1, d2 = u[T[:, 1]] - u[T[:, 0]], u[T[:, 2]] - u[T[:, 0]]; b = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum(); pt.uv = u * np.sqrt(a / b) / 10; return pt
idx = {n: i for i, n in enumerate(names)}; grp = lambda *ks: W[:, [i for i, n in enumerate(names) if any(n.startswith(k) for k in ks)]].sum(1)
fm = lambda fs, f: [q for q in fs if f([c[0] for c in q])]
REF = BODY['m']; J = {k: skel(p) for k, p in BODY.items()}; Y = REF[:, 1]
def hd(n, k='m'): return J[k][0][idx[n]]
finger = grp('index', 'middle', 'ring', 'pinky', 'thumb'); hand = finger + grp('hand'); head = grp('head'); arm = grp('lowerarm')
parts = []
# ---- 肌：頭、首、手首から先
el, wr = hd('lowerarm_l'), hd('hand_l')
along = lambda i: max(np.dot(REF[j] * [np.sign(REF[j][0]), 1, 1] - el, wr - el) / np.dot(wr - el, wr - el) for j in i)
isneck = grp('neck')
parts.append(part('head', fm(F['body'], lambda i: np.mean(head[i] + isneck[i]) > .42 and Y[i].mean() > 5.3)))
parts.append(part('hand', fm(F['body'], lambda i: np.mean(hand[i]) > .02 and along(i) > .80 or np.mean(arm[i]) > .5 and along(i) > .80)))
# ---- 服
TF = F['helper-tights']; low = grp('calf', 'foot', 'ball'); leg = grp('thigh') + low; foot = grp('foot', 'ball'); kn, an = hd('calf_l'), hd('foot_l'); boottop = an[1] + (kn[1] - an[1]) * .52
def rim(T):
    e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), axis=1); q, c = np.unique(e, axis=0, return_counts=True); return np.unique(q[c == 1])
def snapy(P, T, y, tol):  # 端を水平な面にそろえる
    r = rim(T); r = r[np.abs(P[r, 1] - y) < tol]; P[r, 1] = y; return P
def cuff(k, P, T, u):
    P = snapy(P, T, J[k][0][idx['spine_01']][1] - .55, 1.1)
    for s_, n in ((1, 'l'), (-1, 'r')):
        a, b = J[k][0][idx['lowerarm_' + n]], J[k][0][idx['hand_' + n]]; d = (b - a) / np.linalg.norm(b - a); L = np.linalg.norm(b - a); r = rim(T); r = r[(P[r, 0] * s_ > 2.4)]; t = (P[r] - a) @ d; P[r] += (L * .95 - t)[:, None] * d; ax = a + ((P[r] - a) @ d)[:, None] * d; q = P[r] - ax; l = np.linalg.norm(q, axis=1, keepdims=True); P[r] = ax + q / l * np.clip(l * .86, .40, .54)
    return P
def puff(d, it, extra=None):
    def f(k, P, T, u):
        N = normals(P, T); q = smooth(P, T, it, .5); q = q + N * (d(u, P, k) if callable(d) else d); return extra(k, q, T, u) if extra else q
    return f
waist = hd('spine_01')[1]
coat = part('coat', fm(TF, lambda i: np.mean(leg[i]) < .5 and Y[i].mean() > waist - .75 and np.mean(hand[i]) < .55))
edit(coat, puff(lambda u, P, k: (.16 + .10 * np.clip(grp('upperarm', 'lowerarm')[u], 0, 1) + .05 * np.clip(grp('spine')[u], 0, 1) + .10 * np.clip((arm[u] - .5) * 2, 0, 1))[:, None] * (1.0 if k != 'e' else 1.15), 5, cuff))
parts.append(uvscale(coat))
bt0 = {k: J[k][0][idx['foot_l']][1] + (J[k][0][idx['calf_l']][1] - J[k][0][idx['foot_l']][1]) * .50 for k in BODY}
pants = part('pants', fm(TF, lambda i: np.mean(leg[i] + grp('pelvis')[i]) > .5 and Y[i].mean() > boottop - 1.5))
edit(pants, puff(lambda u, P, k: (.12 + .14 * np.clip(low[u], 0, 1) * np.clip((P[:, 1] - bt0[k] - .1) / .7, -.6, 1))[:, None], 4)); parts.append(uvscale(pants))
def sole(k, P, T, u):
    fl = P[:, 1].min(); s = np.clip((fl + .55 - P[:, 1]) / .5, 0, 1); P = P.copy(); P[:, 1] -= s ** 2 * .16; a = J[k][0][idx['foot_l']]; m = foot[u] > .3; P[m, 2] += np.clip(P[m, 2] - a[2], 0, 9) * .04; return P
boots = part('boots', fm(TF, lambda i: np.mean(low[i]) > .5 and Y[i].mean() < boottop))
bt = {k: J[k][0][idx['foot_l']][1] + (J[k][0][idx['calf_l']][1] - J[k][0][idx['foot_l']][1]) * .50 for k in BODY}
edit(boots, puff(lambda u, P, k: (.17 + .10 * np.clip((P[:, 1] - an[1] - 1.1) / 1.2, 0, 1) * (foot[u] < .4))[:, None], 3, lambda k, P, T, u: sole(k, snapy(P, T, bt[k], 1.2), T, u))); parts.append(uvscale(boots))
hem = hd('thigh_l')[1] - 1.75; SK = fm(F['helper-skirt'], lambda i: Y[i].mean() > hem)
ws = W.copy(); sk = np.unique([c[0] for f in SK for c in f]); p = idx['pelvis']; s1 = idx['spine_01']
for v in sk:  # 裾は腰と両ももの間。歩くと前後に割れて見える
    x, y = REF[v][0], REF[v][1]; t = np.clip((hd('thigh_l')[1] + .5 - y) / 2.4, 0, 1); r = np.clip(x / 1.2 * .5 + .5, 0, 1); ws[v] = 0; ws[v, p] = 1 - t * .8; ws[v, idx['thigh_l']] = t * .8 * r; ws[v, idx['thigh_r']] = t * .8 * (1 - r)
skirt = part('skirt', SK, w=ws)
def flare(k, P, T, u):
    c = J[k][0][idx['pelvis']]; t = np.clip((c[1] + 1.2 - P[:, 1]) / 3.2, 0, 1); a = np.arctan2(P[:, 2] - c[2], P[:, 0]); P = P.copy(); m = 1 + .06 * t + .035 * t * np.sin(a * 7 + 1) + .02 * t * np.sin(a * 13); P[:, 0] *= m; P[:, 2] = c[2] + (P[:, 2] - c[2]) * m; return P
edit(skirt, puff(.24, 6, flare)); parts.append(uvscale(skirt))
def ring(prof, c, seg=40, ry=1., tilt=0.):
    """輪を積んだ筒。prof: (高さ, 半径)"""
    P, UV, T = [], [], []; n = seg + 1; L = 0
    for j, (y, r) in enumerate(prof):
        if j: L += np.hypot(y - prof[j - 1][0], r - prof[j - 1][1])
        for i in range(n): a = i / seg * 2 * np.pi; P.append([c[0] + np.cos(a) * r, c[1] + y + np.sin(a) * r * tilt, c[2] + np.sin(a) * r * ry]); UV.append([i / seg * 2 * np.pi * r, L])
    for j in range(len(prof) - 1):
        for i in range(seg): a = j * n + i; T += [[a, a + n, a + 1], [a + 1, a + n, a + n + 1]]
    return np.array(P), np.array(UV) / 10, np.array(T), np.array([j * n + i % seg for j in range(len(prof)) for i in range(n)])
def near(P0, k, src, pts):  # 近い点から重みをもらう
    from scipy.spatial import cKDTree
    d, i = cKDTree(BODY[k][src]).query(P0, pts); w = 1 / np.maximum(d, .05) ** 2; return (W[src][i] * (w / w.sum(1, keepdims=True))[..., None]).sum(1)
src = np.unique([c[0] for f in F['body'] for c in f]); tsrc = np.unique([c[0] for f in TF for c in f])
def prim(name, f, wf=None):
    r = {k: f(k) for k in BODY}; P, UV, T, v = r['m']; w = near(P, 'm', src, 6) if wf is None else np.tile(np.eye(len(names))[idx[wf]], (len(P), 1)); parts.append(Part(name, {k: x[0] for k, x in r.items()}, UV, w, T, v)); return parts[-1]
def girth(k, y, grow):  # その高さの胴まわり
    P = BODY[k][tsrc]; m = (np.abs(P[:, 1] - y) < .35) & (np.abs(P[:, 0]) < 2.4) & (grp('upperarm', 'lowerarm', 'hand')[tsrc] < .2); q = P[m]; return (np.abs(q[:, 0]).max() + grow, (q[:, 2].max() - q[:, 2].min()) / 2 + grow, (q[:, 2].max() + q[:, 2].min()) / 2)
def belt(k):
    y = J[k][0][idx['spine_01']][1] - .1; a, b, z = girth(k, y, .36); return ring([(-.22, a - .05), (-.2, a), (.2, a), (.22, a - .05)], [0, y, z], 44, b / a)
prim('belt', belt)
def scarf(k):
    c = (J[k][0][idx['neck_01']] + J[k][0][idx['head']]) / 2; P, UV, T, v = [], [], [], []; R = {'m': .86, 'f': .74, 'e': .84, 'b': .8}[k]; o = 0
    for q, (yy, rr, tb, ti) in enumerate([(-.42, R + .16, .30, .16), (-.05, R + .04, .28, -.20), (.25, R - .1, .22, .10)]):  # 三重に巻く
        A, B = 48, 12
        for i in range(A + 1):
            a = i / A * 2 * np.pi; n = 1 + .10 * np.sin(a * 3 + q * 2) + .06 * np.sin(a * 7 + q)
            for j in range(B + 1):
                b = j / B * 2 * np.pi; fold = 1 + .16 * np.sin(b * 3 + a * 2 + q); r = rr + np.cos(b) * tb * .62 * n * fold; P.append([np.cos(a) * r, c[1] + yy + np.sin(b) * tb * n * fold + np.sin(a) * ti * rr, c[2] + .08 + np.sin(a) * r * 1.02]); UV.append([i / A * 5.4 * rr, j / B * 1.6]); v.append(o + (i % A) * B + j % B)
        n = B + 1; b0 = len(P) - (A + 1) * n
        for i in range(A):
            for j in range(B): a = b0 + i * n + j; T += [[a, a + 1, a + n], [a + 1, a + n + 1, a + n]]
        o += A * B
    b0 = len(P); n = 9; H = 12  # 垂れた端
    a1, b1, z1 = girth(k, c[1] - 1.8, .42)
    for i in range(H + 1):
        t = i / H; y = c[1] - .45 - t * 2.5; z = c[2] + (R + .42) * (1 - t) ** 1.5 * .9 + (z1 + b1 - c[2]) * min(1, t * 2.2) ** .7 * (1 - (1 - t) ** 1.5 * .9)
        for j in range(n): s = j / (n - 1) - .5; P.append([.42 + s * (.72 + .16 * t) + .06 * np.sin(t * 5), y, z + .05 * np.sin(s * 14 + t * 2) - abs(s) * .12]); UV.append([s * .8, t * 2.6]); v.append(o + i * n + j)
    for i in range(H):
        for j in range(n - 1): a = b0 + i * n + j; T += [[a, a + n, a + 1], [a + 1, a + n, a + n + 1]]
    return np.array(P), np.array(UV) / 10, np.array(T), np.array(v)
prim('scarf', scarf)
# ---- 帽子：頭皮から浮かせる
eye = {k: p[np.unique([c[0] for f in F['helper-l-eye'] for c in f])] for k, p in BODY.items()}; ec = {k: p.mean(0) for k, p in eye.items()}
cut = lambda P, k, up: P[:, 1] - (ec[k][1] + up) + np.clip(ec[k][2] - P[:, 2], 0, 9) * .30  # 前は眉の上、後ろは低く
def capfn(k):
    from scipy.spatial import cKDTree
    i = src[head[src] > .9]; H = BODY[k][i]; H = H[(H[:, 1] > ec[k][1] - .6) & ~((np.abs(H[:, 0]) > .70) & (H[:, 1] < ec[k][1] + .25))]; c = np.array([0, ec[k][1] + .25, (H[:, 2].max() + H[:, 2].min()) / 2 - .05]); d = H - c; L = np.linalg.norm(d, axis=1); tr = cKDTree(d / L[:, None])
    A, B = 56, 15; P, UV, T, v = [], [], [], []; rr = {}
    def R(th, a):
        q = np.array([np.sin(th) * np.sin(a), np.cos(th), np.sin(th) * np.cos(a)]); w, j = tr.query(q, 14); w = np.exp(-(w / .13) ** 2) + 1e-6; return q, (L[j] * w).sum() / w.sum()
    def edge(a): return 1.36 - .17 * np.cos(a) + .10 * np.sin(a) ** 2  # 前は浅く、後ろは深く
    prof = [(j / B * .74, .17 + .05 * np.cos(j / B * 1.5)) for j in range(B + 1)] + [(.745, .25), (.76, .31), (.86, .335), (.96, .325), (1.0, .27), (1.0, .10)]
    for j, (t, off) in enumerate(prof):
        for i in range(A + 1):
            a = i / A * 2 * np.pi; th = t * edge(a); q, r = R(th, a); off2 = off + .012 * np.sin(a * 3 + t * 4) * (t > .2); x = c + q * (r + off2); s3 = max(0, 1 - (t / .6) ** 2); x[1] += .13 * s3; x[2] -= .10 * s3; P.append(x); UV.append([i / A * 6.4, sum(abs(prof[m][0] - prof[m - 1][0]) * 1.3 + abs(prof[m][1] - prof[m - 1][1]) for m in range(1, j + 1))]); v.append(j * A + i % A if j else 0)
    n = A + 1
    for j in range(len(prof) - 1):
        for i in range(A): p = j * n + i; T += [[p, p + n, p + 1], [p + 1, p + n, p + n + 1]]
    return np.array(P), np.array(UV) / 10, np.array(T), np.array(v)
prim('cap', capfn, 'head')
# ---- 前合わせ、えり、背負い袋
def surf(k):
    from scipy.spatial import cKDTree
    c = [q for q in parts if q.name == 'coat'][0].pos[k]; return c
def placket(k):
    c = surf(k); P, UV, T, v = [], [], [], []; y0 = J[k][0][idx['spine_01']][1]; y1 = J[k][0][idx['neck_01']][1] - .1; H = 22; W_ = [-.36, -.34, -.1, .12, .16]
    for i in range(H + 1):
        y = y0 + (y1 - y0) * i / H
        for j, x in enumerate(W_):
            x2 = x + .12 * (i / H) ** 2; m = (np.abs(c[:, 1] - y) < .7) & (c[:, 2] > 0) & (np.abs(c[:, 0]) < 1.3); d = np.exp(-((c[m][:, 1] - y) / .28) ** 2 - ((c[m][:, 0] - x2) / .35) ** 2) + 1e-9; z = (c[m][:, 2] * d).sum() / d.sum(); P.append([x2, y, z + (.10 if 0 < j < 4 else -.02)]); UV.append([x, y]); v.append(i * 5 + j)
    for i in range(H):
        for j in range(4): a = i * 5 + j; T += [[a, a + 1, a + 5], [a + 1, a + 6, a + 5]]
    return np.array(P), np.array(UV) / 10, np.array(T), np.array(v)
prim('placket', placket)
def sq(a, e): c, s_ = np.cos(a), np.sin(a); return np.sign(c) * abs(c) ** e, np.sign(s_) * abs(s_) ** e
def pack(k):
    c = surf(k); P, UV, T, v = [], [], [], []; sh = J[k][0][idx['neck_01']][1] - .35; m = (np.abs(c[:, 0]) < 1) & (np.abs(c[:, 1] - sh + 1.5) < 1.5); zb = c[m][:, 2].min() - .05; A = 32; o = 0
    R = [(-3.4, .2, .2), (-3.38, 1.0, .5), (-3.1, 1.28, .78), (-2.2, 1.36, .90), (-1.2, 1.30, .86), (-.35, 1.18, .74), (-.05, 1.05, .62), (.12, .75, .45), (.16, .2, .2)]
    for j, (y, a, b) in enumerate(R):
        for i in range(A + 1): t = i / A * 2 * np.pi; x, z = sq(t, .55); w = 1 + .025 * np.sin(t * 5 + y * 2); P.append([x * a * w, sh + y, zb - .62 + z * b * w * (1 if z < 0 else .75)]); UV.append([t * 1.1, y]); v.append(j * A + i % A)
    n = A + 1
    for j in range(len(R) - 1):
        for i in range(A): p = j * n + i; T += [[p, p + n, p + 1], [p + 1, p + n, p + n + 1]]
    return np.array(P), np.array(UV) / 10, np.array(T), np.array(v)
prim('pack', pack, 'spine_03')
def roll(k):
    c = surf(k); sh = J[k][0][idx['neck_01']][1] - .35; m = (np.abs(c[:, 0]) < 1) & (np.abs(c[:, 1] - sh + 1.5) < 1.5); zb = c[m][:, 2].min() - .05; P, UV, T, v = [], [], [], []; A = 24; R = [(-1.75, .05), (-1.76, .30), (-1.70, .44), (-1.0, .47), (-.82, .42), (-.6, .47), (.6, .47), (.82, .42), (1.0, .47), (1.70, .44), (1.76, .30), (1.75, .05)]
    for j, (x, r) in enumerate(R):
        for i in range(A + 1): t = i / A * 2 * np.pi; q = r * (1 + .03 * np.sin(t * 3 + x)); P.append([x, sh + .50 + np.sin(t) * q, zb - .55 + np.cos(t) * q]); UV.append([t * .47, x]); v.append(j * A + i % A)
    n = A + 1
    for j in range(len(R) - 1):
        for i in range(A): p = j * n + i; T += [[p, p + 1, p + n], [p + 1, p + n + 1, p + n]]
    return np.array(P), np.array(UV) / 10, np.array(T), np.array(v)
prim('roll', roll, 'spine_03')
def strap(k):
    from scipy.spatial import cKDTree
    c = surf(k); c = c[np.abs(c[:, 0]) < 2.2]; P, UV, T, v = [], [], [], []; sh = J[k][0][idx['neck_01']][1]; o = 0; sx = J[k][0][idx['upperarm_l']][0] * .52
    for s_ in (1, -1):
        for i in range(25):
            t = i / 24 * 4.45 - .85; mid = np.array([0, sh - 1.45, (c[:, 2].max() + c[:, 2].min()) / 2]); dirv = np.array([0, np.sin(t), np.cos(t)])
            for j, w in enumerate((-.17, -.15, .15, .17)):
                x = s_ * (sx + .18 * np.cos(t)) + w; q = c[np.abs(c[:, 0] - x) < .5] - mid; q = q[:, 1:]; pr = q @ dirv[1:]; la = np.abs(q @ np.array([-dirv[2], dirv[1]]) * 1.0); ww = np.exp(-(np.abs(q[:, 0] * dirv[2] - q[:, 1] * dirv[1]) / .30) ** 2) * (pr > 0) + 1e-9; r = (pr * ww).sum() / ww.sum(); r += .09 if 0 < j < 3 else .0; P.append([x, mid[1] + dirv[1] * r, mid[2] + dirv[2] * r]); UV.append([w, i * .25]); v.append(o + i * 4 + j)
        b0 = len(P) - 100
        for i in range(24):
            for j in range(3): a = b0 + i * 4 + j; T += [[a, a + 1, a + 4], [a + 1, a + 5, a + 4]]
        o += 100
    return np.array(P), np.array(UV) / 10, np.array(T), np.array(v)
prim('strap', strap)
# ---- 髪とひげの殻の元（殻は実行時に重ねる）
hairf = fm(F['body'], lambda i: np.mean(head[i]) > .55 and cut(REF[i], 'm', .35).mean() > 0 and not (REF[i][:, 2].mean() > ec['m'][2] - .75 and abs(REF[i][:, 0]).mean() < .62) and not (REF[i][:, 2].mean() > ec['m'][2] - .55 and REF[i][:, 1].mean() < ec['m'][1] + .55) and not (abs(REF[i][:, 0]).mean() > .80 and REF[i][:, 1].mean() < ec['m'][1] + .25 and REF[i][:, 2].mean() > -.1))
parts.append(part('hair', hairf))
lip = REF[[i for i in src if head[i] > .5 and abs(REF[i][0]) < .25 and REF[i][1] < ec['m'][1] - .5 and REF[i][1] > ec['m'][1] - .95]]; mouth = np.array([0, ec['m'][1] - .78, lip[:, 2].max()])
def beardsel(i):
    p = REF[i].mean(0); dy = p[1] - mouth[1]; front = p[2] > .15
    return np.mean(head[i]) > .4 and front and -1.0 < dy < .62 - abs(p[0]) * .0 and not (abs(p[0]) < .34 and -.13 < dy < .14) and not (dy > .22 and abs(p[0]) < .72) and not (dy > -.05 and abs(p[0]) > .42 and abs(p[0]) < .66) and p[2] < mouth[2] + .12
parts.append(part('beard', fm(F['body'], beardsel)))
# ---- 目
def ball(k):
    e = eye[k]; c = ec[k]; r = np.linalg.norm(e - c, axis=1).max(); P, UV, T, v = [], [], [], []; o = 0
    for s in (1, -1):
        A, B = 18, 12; b0 = len(P)
        for j in range(B + 1):
            for i in range(A + 1): th = j / B * 2.0; a = i / A * 2 * np.pi; P.append([s * c[0] + np.sin(th) * np.cos(a) * r, c[1] + np.sin(th) * np.sin(a) * r, c[2] + np.cos(th) * r]); q = th / 2.0 * .5; UV.append([.5 + np.cos(a) * q, .5 + np.sin(a) * q]); v.append(o + (j * A + i % A if j else 0))
        for j in range(B):
            for i in range(A): a = b0 + j * (A + 1) + i; T += [[a, a + A + 1, a + 1], [a + 1, a + A + 1, a + A + 2]]
        o += (B + 1) * A
    return np.array(P), np.array(UV), np.array(T), np.array(v)
prim('eye', ball, 'head')
# ---- 獣に使う全身
parts.append(part('whole', fm(F['body'], lambda i: True)))
for q in parts: print(q.name, len(q.uv), 'verts', len(q.T), 'tris')
import pickle; pickle.dump({'names': names, 'par': par, 'J': J, 'parts': [q.__dict__ for q in parts], 'ec': ec, 'mouth': mouth, 'VT': VT, 'body': BODY}, open(OUT + '/mesh.pkl', 'wb'))
