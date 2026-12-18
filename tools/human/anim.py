"""CMU の実写モーション（BVH）を、ゲームの骨へ移す。python3 tools/human/anim.py <cmu-mocap の git>"""
import sys, os, pickle, subprocess, json, numpy as np
from scipy.spatial.transform import Rotation as R
H = os.path.dirname(os.path.abspath(__file__)); m = pickle.load(open(H + '/out/mesh.pkl', 'rb')); names, par = m['names'], m['par']; ix = {n: i for i, n in enumerate(names)}; CMU = sys.argv[1]
def bvh(n):
    t = subprocess.run(['git', '-C', CMU, 'show', f'HEAD:data/{n.split("_")[0].zfill(3)}/{n}.bvh'], capture_output=True, text=True).stdout.split('\n'); J, st, i, end = [], [], 0, False
    while not t[i].startswith('MOTION'):
        p = t[i].split(); i += 1
        if not p: continue
        if p[0] in ('ROOT', 'JOINT'): J.append({'n': p[1], 'p': st[-1] if st else -1}); st.append(len(J) - 1)
        elif p[0] == 'End': st.append(-9)
        elif p[0] == 'OFFSET':
            if st[-1] != -9: J[st[-1]]['o'] = np.array([float(x) for x in p[1:]])
            else: J[st[-2]]['e'] = np.array([float(x) for x in p[1:]])
        elif p[0] == 'CHANNELS': J[st[-1]]['c'] = p[2:]
        elif p[0] == '}': st.pop()
    dt = float(t[i + 2].split()[2]); X = np.array([[float(x) for x in l.split()] for l in t[i + 3:] if l.strip()]); return J, X, dt
def fk(J, X):
    c = 0; G, P = {}, {}
    for k, j in enumerate(J):
        rot = None; pos = None
        for ch in j['c']:
            v = X[:, c]; c += 1
            if 'position' in ch: pos = np.zeros((len(X), 3)) if pos is None else pos; pos[:, 'XYZ'.index(ch[0])] = v
            else: r = R.from_euler(ch[0].lower(), v[:, None], degrees=True); rot = r if rot is None else rot * r
        if j['p'] < 0: G[j['n']] = rot; P[j['n']] = pos
        else: q = J[j['p']]['n']; G[j['n']] = G[q] * rot; P[j['n']] = P[q] + G[q].apply(np.broadcast_to(j['o'], (len(X), 3)))
    return G, P
L = lambda s: 'Left' if s == 'l' else 'Right'
MAP = {'pelvis': ('Hips', None), 'spine_01': ('LowerBack', 'Spine'), 'spine_02': ('Spine', 'Spine1'), 'spine_03': ('Spine1', 'Neck'), 'neck_01': ('Neck1', 'Head'), 'head': ('Head', None)}
for s in 'lr': S = L(s); MAP.update({'clavicle_' + s: (S + 'Shoulder', S + 'Arm'), 'upperarm_' + s: (S + 'Arm', S + 'ForeArm'), 'lowerarm_' + s: (S + 'ForeArm', S + 'Hand'), 'hand_' + s: (S + 'Hand', S + 'HandIndex1'), 'thigh_' + s: (S + 'UpLeg', S + 'Leg'), 'calf_' + s: (S + 'Leg', S + 'Foot'), 'foot_' + s: (S + 'Foot', S + 'ToeBase'), 'ball_' + s: (S + 'ToeBase', None)})
BONES = [n for n in names if n in MAP]
def swing(a, b): a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); c = np.cross(a, b); d = a @ b; return R.from_rotvec(c / max(np.linalg.norm(c), 1e-9) * np.arccos(np.clip(d, -1, 1)))
CH = {'spine_01': 'spine_02', 'spine_02': 'spine_03', 'spine_03': 'neck_01', 'neck_01': 'head'}
for s in 'lr': CH.update({'clavicle_' + s: 'upperarm_' + s, 'upperarm_' + s: 'lowerarm_' + s, 'lowerarm_' + s: 'hand_' + s, 'hand_' + s: 'middle_01_' + s, 'thigh_' + s: 'calf_' + s, 'calf_' + s: 'foot_' + s, 'foot_' + s: 'ball_' + s})
Hd = m['J']['m'][0] / 10
def retarget(n, a, b, fps=30, mirror=False):
    """a〜b 秒を切り出し、(フレーム, 骨, 四元数) と腰の高さ・位置（脚の長さ=1）を返す"""
    J, X, dt = bvh(n); t0 = np.zeros((1, X.shape[1])); G0, P0 = fk(J, t0); ts = np.arange(a, b, 1 / fps); X2 = X[np.clip((ts / dt).astype(int), 1, len(X) - 1)]; G, P = fk(J, X2); out = {}
    for k in BONES:
        src, nx = MAP[k]; A = R.identity()
        if k in CH and nx: A = swing(Hd[ix[CH[k]]] - Hd[ix[k]], P0[nx][0] - P0[src][0]) if not k.startswith(('spine', 'neck', 'clavicle')) else R.identity()
        if k.startswith('ball'): A = R.identity()
        if k.startswith('foot'): d = Hd[ix[CH[k]]] - Hd[ix[k]]; e = P0[nx][0] - P0[src][0]; A = swing(np.array([d[0], 0, d[2]]), np.array([e[0], 0, e[2]]))
        out[k] = G[src] * A
    loc = []
    for k in BONES: q = names[par[ix[k]]]; loc.append((out[q].inv() * out[k] if q in out else out[k]).as_quat())
    leg = np.linalg.norm(P0['LeftUpLeg'][0] - P0['LeftLeg'][0]) + np.linalg.norm(P0['LeftLeg'][0] - P0['LeftFoot'][0]); return np.stack(loc, 1), P['Hips'] / leg, {k: v / leg for k, v in P.items()}
def face(Q, P, yaw=None):  # 進む向き（または腰の向き）を +z にそろえる
    i = BONES.index('pelvis'); d = R.from_quat(Q[:, i]).apply([0, 0, 1]); y = np.arctan2(d[:, 0].mean(), d[:, 2].mean()) if yaw is None else yaw; r = R.from_euler('y', -y); Q = Q.copy(); Q[:, i] = (r * R.from_quat(Q[:, i])).as_quat(); return Q, r.apply(P - P[0] * [1, 0, 1])
def cont(Q):
    Q = Q.copy()
    for f in range(1, len(Q)): s = np.sign((Q[f] * Q[f - 1]).sum(-1)); s[s == 0] = 1; Q[f] *= s[:, None]
    return Q
def loop(n, a, b, lo, hi, trav=True):
    """くり返せる区間を探して、つなぎ目をならす"""
    Q, P, _ = retarget(n, a, b); Q, P = face(Q, P, np.arctan2(*(P[-1] - P[0])[[0, 2]]) if trav else None); Q = cont(Q); N = len(Q); best = (9e9,); lo, hi = int(lo * 30), int(hi * 30)
    for i in range(0, N - lo - 2):
        for L_ in range(lo, min(hi, N - i - 2)):
            d = sum((1 - np.abs((Q[i + o] * Q[i + L_ + o]).sum(-1))).sum() for o in (0, 1)) + abs(P[i, 1] - P[i + L_, 1]) * 2
            if d < best[0]: best = (d, i, L_)
    d, i, L_ = best; q = Q[i:i + L_ + 1].copy(); p = P[i:i + L_ + 1].copy(); v = np.linalg.norm((p[-1] - p[0])[[0, 2]]) / (L_ / 30); e0, e1 = R.from_quat(q[0]), R.from_quat(q[-1])
    for f in range(L_ + 1):
        t = f / L_
        for b_ in range(len(BONES)): D = (R.from_quat(q[0, b_]) * R.from_quat(Q[i + L_, b_]).inv()).as_rotvec() * t; q[f, b_] = (R.from_rotvec(D) * R.from_quat(q[f, b_])).as_quat()
    lin = p[0] + (p[-1] - p[0]) * np.linspace(0, 1, L_ + 1)[:, None]; off = p - lin if trav else p - p.mean(0) * [1, 0, 1]; off[:, 1] = p[:, 1] - (p[-1, 1] - p[0, 1]) * np.linspace(0, 1, L_ + 1)
    if not trav: off -= (off[-1] - off[0]) * np.linspace(0, 1, L_ + 1)[:, None]
    print(n, '長さ', round(L_ / 30, 2), '速さ（脚=1）', round(v, 2), 'ずれ', round(d, 3)); return cont(q[:-1]), off[:-1], v
def shot(n, a, b, yaw=None): Q, P, _ = retarget(n, a, b); Q, P = face(Q, P, yaw); P[:, [0, 2]] -= P[:, [0, 2]].mean(0); return cont(Q), P, 0
def feet(Q):  # 左足がいちばん前に出る所を、くり返しの始まりにする
    i = BONES.index('thigh_l'); f = R.from_quat(Q[:, i]).apply([0, -1, 0])[:, 2]; return int(np.argmax(f))
if __name__ == '__main__':
    C = {}
    def add(k, r, roll=False):
        q, p, v = r
        if roll: s = feet(q); q, p = np.roll(q, -s, 0), np.roll(p, -s, 0); q = cont(q)
        C[k] = {'q': q, 'p': p, 'v': v}
    for k, a in json.load(open(H + '/clips.json')).items(): add(k, (loop if a[0] == 'loop' else shot)(*a[1:]), k in ('walk', 'jog', 'run'))
    pickle.dump({'bones': BONES, 'clips': C}, open(H + '/out/anim.pkl', 'wb'))
