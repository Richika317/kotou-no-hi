"""形、重み、動きをまとめて src/view/people.ts にする。python3 tools/human/pack.py"""
import os, pickle, json, zlib, base64, subprocess, numpy as np
from scipy.spatial.transform import Rotation as R
H = os.path.dirname(os.path.abspath(__file__)); m = pickle.load(open(H + '/out/mesh.pkl', 'rb')); uv = pickle.load(open(H + '/out/uv.pkl', 'rb')); AO = pickle.load(open(H + '/out/ao.pkl', 'rb')); an = pickle.load(open(H + '/out/anim.pkl', 'rb')); names, par, J = m['names'], m['par'], m['J']; ix = {n: i for i, n in enumerate(names)}; buf = bytearray(); meta = {'names': names, 'par': par, 'parts': {}, 'clips': {}, 'ab': an['bones']}
def put(a, delta=True):
    """番号・位置は差分にしてから、桁ごとに分けて置く（よく縮む）"""
    a = np.ascontiguousarray(a); n = a.dtype.itemsize; u = a.reshape(len(a), -1).astype(np.dtype(f'<u{n}') if a.dtype.kind == 'u' else np.dtype(f'<i{n}')).view(f'<u{n}')
    if delta: u = np.diff(u, axis=0, prepend=np.zeros((1, u.shape[1]), u.dtype)).astype(u.dtype)
    c = u.T.ravel().copy(); b = c.view(np.uint8).reshape(-1, n).T.tobytes(); o = len(buf); buf.extend(b); return [o, len(a), u.shape[1], n, int(delta)]
def q16(x, lo, hi): return np.round((x - lo) / (hi - lo) * 65535).clip(0, 65535).astype(np.uint16)
def top4(w):
    i = np.argsort(-w, 1)[:, :4]; v = np.take_along_axis(w, i, 1); v = np.round(v / v.sum(1, keepdims=True) * 255).astype(int); v[:, 0] += 255 - v.sum(1); return i.astype(np.uint8), v.astype(np.uint8)
def order(T):  # 近い番号が続くように点を並べ替える
    u, f = np.unique(T.ravel(), return_index=True); o = u[np.argsort(f)]; inv = np.zeros(T.max() + 1, int); inv[o] = np.arange(len(o)); return o, inv[T]
def part(name, T, v, U, w, pos, ao, whos):
    o, T = order(T); v = v[o]; _, v = np.unique(v, return_inverse=True); first = {}; v = np.array([first.setdefault(a, len(first)) for a in v]); i, ww = top4(w[o]); e = {'i': put(T.reshape(-1, 1).astype(np.uint16)), 'v': put(v.reshape(-1, 1).astype(np.uint16)), 'si': put(i, False), 'sw': put(ww, False), 'p': {}, 'a': {}}
    if U is not None: lo, hi = float(U.min()), float(U.max()); e['uv'] = put(q16(U[o], lo, hi)); e['ur'] = [round(lo, 5), round(hi, 5)]
    for k in whos: e['p'][k] = put(q16(pos[k][o] / 10, -1.5, 1.5)); e['a'][k] = put((ao[k][o] * 255).clip(0, 255).astype(np.uint8).reshape(-1, 1))
    meta['parts'][name] = e
P = {q['name']: q for q in m['parts']}; ONLY = {'beard': 'e', 'pack': 'mf', 'roll': 'mf', 'strap': 'mf'}
# 手ぶくろ：手の面を少し浮かせ、指の付け根で切る
h = P['hand']; w = h['w']; Jm = J['m']; t = np.zeros(len(w)); fng = np.zeros(len(w))
for s in 'lr':
    for f in ('index', 'middle', 'ring', 'pinky', 'thumb'):
        a, b = Jm[0][ix[f'{f}_01_{s}']], Jm[0][ix[f'{f}_02_{s}']]; ws = sum(w[:, ix[f'{f}_0{i}_{s}']] for i in (1, 2, 3)); tt = (h['pos']['m'] - a) @ (b - a) / ((b - a) @ (b - a)); t = np.where(ws > .3, tt, t); fng = np.maximum(fng, ws)
CUT = np.where(w[:, ix['thumb_01_l']] + w[:, ix['thumb_02_l']] + w[:, ix['thumb_03_l']] + w[:, ix['thumb_01_r']] + w[:, ix['thumb_02_r']] + w[:, ix['thumb_03_r']] > .3, .95, .62); keep = (np.where(fng > .3, t - CUT, -1) < 0)[h['T']].all(1); T = h['T'][keep]
def nrm(p, T, v): n = np.cross(p[T[:, 1]] - p[T[:, 0]], p[T[:, 2]] - p[T[:, 0]]); o = np.zeros((v.max() + 1, 3)); [np.add.at(o, v[T[:, k]], n) for k in range(3)]; o = o[v]; return o / np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-9)
ed = np.sort(np.concatenate([h['v'][T][:, [0, 1]], h['v'][T][:, [1, 2]], h['v'][T][:, [2, 0]]]), axis=1); eu, ec = np.unique(ed, axis=0, return_counts=True); rim = np.isin(h['v'], eu[ec == 1])
gp = {k: h['pos'][k] + nrm(h['pos'][k], h['T'], h['v']) * np.where(rim, .030, .036)[:, None] for k in 'mfe'}
sc = 3.2; part('glove', T, h['v'], h['uv'] * sc * 1.9, w, gp, AO['hand'], 'mfe')
for n, q in P.items():
    if n == 'whole': continue
    part(n, q['T'], q['v'], uv.get(n, q['uv']), q['w'], q['pos'], AO[n], ONLY.get(n, 'mfe'))
# ---- 獣：人の体を引きのばす。腕と首と指が長く、胴はやせ、口が前へ出る
b = P['whole']; u, fi = np.unique(b['v'], return_index=True); vmap = np.zeros(b['v'].max() + 1, int); vmap[u] = np.arange(len(u)); T = vmap[b['v'][b['T']]]; T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]; p0 = b['pos']['b'][fi]; w = b['w'][fi]; hd, tl = J['b']; LEN = {'upperarm': 1.22, 'lowerarm': 1.42, 'hand': 1.25, 'thigh': .96, 'calf': 1.05, 'foot': 1.35, 'neck': 1.55, 'spine': 1.08}; RAD = {'upperarm': .86, 'lowerarm': .78, 'hand': .95, 'thigh': .86, 'calf': .74, 'foot': .85, 'neck': .95, 'spine_01': .80, 'spine_02': .92, 'spine_03': 1.08, 'pelvis': .82}
g = lambda D, n, d: next((v for k, v in D.items() if n.startswith(k)), d); nh = hd.copy(); M = []; fing = ('index', 'middle', 'ring', 'pinky', 'thumb'); CHN = {'spine_01': 'spine_02', 'spine_02': 'spine_03', 'spine_03': 'neck_01', 'neck_01': 'head'}
for i, n in enumerate(names):
    l = 1.55 if n.startswith(fing) else g(LEN, n, 1); r = .80 if n.startswith(fing) else g(RAD, n, 1); d = (hd[ix[CHN[n]]] if n in CHN else tl[i]) - hd[i]; d = d / max(np.linalg.norm(d), 1e-9); A = r * np.eye(3) + (l - r) * np.outer(d, d)
    if n == 'head': A = np.eye(3) * 1.02
    nh[i] = hd[i] if par[i] < 0 else M[par[i]][1] + M[par[i]][0] @ (hd[i] - hd[par[i]]); M.append((A, nh[i]))
p = sum(w[:, i:i + 1] * ((p0 - hd[i]) @ M[i][0].T + M[i][1]) for i in range(len(names))); e = m['ec']['b'] + (nh[ix['head']] - hd[ix['head']]); e = M[ix['head']][0] @ (m['ec']['b'] - hd[ix['head']]) + nh[ix['head']]; hw = w[:, ix['head']]
ss = lambda a, c, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (c - a), 0, 1)); y, z, x = p[:, 1] - e[1], p[:, 2] - e[2], p[:, 0]
sn = ss(-.16, -.50, y) * ss(-1.0, .25, z) * hw; p[:, 2] += sn * .62 * (1 - .30 * (np.abs(x) / .6) ** 2); p[:, 0] *= 1 - .24 * sn; p[:, 1] -= .10 * sn + .20 * ss(-.75, -1.2, y) * ss(-.6, .2, z) * hw  # 口先とあご
p[:, 0] *= 1 + .10 * hw * ss(-.35, 0, y) * (1 - ss(.1, .5, y)); back = np.exp(-(x / .16) ** 2) * (p[:, 2] < nh[ix['spine_02']][2]) * (w[:, [ix['spine_01'], ix['spine_02'], ix['spine_03'], ix['neck_01']]].sum(1)); p[:, 2] -= back * (.17 + .10 * np.abs(np.sin(p[:, 1] * 7.5)))
rib = w[:, [ix['spine_02'], ix['spine_03']]].sum(1) * (np.abs(x) > .25); N = nrm(p, T, np.arange(len(p))); p += N * (np.sin(p[:, 1] * 9.5 + np.abs(x) * 2.2) * .035 * rib)[:, None]
body = p.astype(np.float32); r = subprocess.run(['node', H + '/simplify.mjs'], input=np.array([len(body), T.size, 8200], np.uint32).tobytes() + body.tobytes() + T.astype(np.uint32).tobytes(), capture_output=True); print(r.stderr.decode()); T2 = np.frombuffer(r.stdout, np.uint32).reshape(-1, 3).astype(int)
ao = AO['whole']['b'][fi]; part('beast', T2, np.arange(len(p)), None, w, {'b': p}, {'b': ao}, 'b'); J['b'] = (nh, tl); meta['eyes'] = {k: [round(float(v) / 10, 4) for v in (e if k == 'b' else m['ec'][k])] for k in 'mfeb'}
for k in 'mfeb': meta.setdefault('rest', {})[k] = [[round(float(c) / 10, 4) for c in x] for x in J[k][0]]; meta.setdefault('floor', {})[k] = round(float(min(P['boots']['pos'][k][:, 1].min() if k != 'b' else p[:, 1].min(), 0)) / 10, 4)
def q3(q):  # 四元数は、いちばん大きい成分を除いた3つで
    i = np.abs(q).argmax(-1); s = np.sign(np.take_along_axis(q, i[..., None], -1)); q = q * s; o = np.zeros(q.shape[:-1] + (3,)); k = np.array([[1, 2, 3], [0, 2, 3], [0, 1, 3], [0, 1, 2]]); o = np.take_along_axis(q, k[i], -1); v = np.round(o / .70711 * 8191).astype(int) + 8192; v[..., 0] |= (i & 1) << 14; v[..., 1] |= (i >> 1) << 14; return v.astype(np.uint16)
for k, c in an['clips'].items(): F = len(c['q']); meta['clips'][k] = {'n': F, 'v': round(float(c['v']), 3), 'q': put(q3(c['q']).reshape(F, -1)), 'y': [round(float(x), 4) for x in c['p'][:, 1]], 'x': [round(float(x), 3) for x in c['p'][:, 0]], 'z': [round(float(x), 3) for x in c['p'][:, 2]]}
z = zlib.compressobj(9, zlib.DEFLATED, -15); d = z.compress(bytes(buf)) + z.flush(); open(H + '/../../src/view/people.ts', 'w').write('// tools/human が作る。人と獣の形、重み、動き。手で直さない。\n// 形：MakeHuman（CC0）。動き：CMU Graphics Lab Motion Capture Database（mocap.cs.cmu.edu）、BVH 変換 Bruce Hahne\nexport const META: any = ' + json.dumps(meta, separators=(',', ':'), ensure_ascii=False) + ';\nexport const DATA = \'' + base64.b64encode(d).decode() + '\';\n')
print('元', len(buf), '縮めて', len(d), {k: (v['i'][1] // 3) for k, v in meta['parts'].items()})
