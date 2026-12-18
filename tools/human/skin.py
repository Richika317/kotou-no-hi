"""肌の絵を作る。展開図を詰め直し、頭と手に多くの画素を使う。python3 tools/human/skin.py <mpfb2 のフォルダ>"""
import sys, os, pickle, ctypes, numpy as np, cv2
H = os.path.dirname(os.path.abspath(__file__)); C = ctypes.CDLL(H + '/out/c.so'); m = pickle.load(open(H + '/out/mesh.pkl', 'rb')); MP = sys.argv[1] + '/src/mpfb/data/textures/'
P = {q['name']: q for q in m['parts']}; AW, AH = 1536, 1024; f32 = np.float32
fp = lambda a: a.ctypes.data_as(ctypes.c_void_p)
# 元（1024 基準の x0,y0,x1,y1）→ 置き場所（x,y,倍率）
RECT = [((650, 182, 1024, 876), (0, 0, 1.44)), ((366, 818, 786, 1018), (546, 4, 2.34)), ((264, 22, 516, 138), (546, 486, 2.0)), ((8, 370, 160, 468), (1062, 486, 2.0)), ((6, 138, 46, 214), (1372, 486, 1.9)), ((734, 138, 774, 214), (1452, 486, 1.9)), ((770, 878, 950, 1016), (546, 730, 1.2))]
def remap(uv, hand=False):
    q = uv * [1024, -1024] + [0, 1024]; o = np.zeros_like(uv); W = -np.ones(len(uv), int)
    for i, (r, d) in enumerate(RECT):
        if (i in (1, 4, 5)) != hand: continue
        s = (q[:, 0] >= r[0]) & (q[:, 0] <= r[2]) & (q[:, 1] >= r[1]) & (q[:, 1] <= r[3]) & (W < 0); W[s] = i; o[s] = (q[s] - r[:2]) * d[2] + d[:2]
    assert (W >= 0).all(), q[W < 0][:5]
    return o * [1 / AW, -1 / AH] + [0, 1]
def tex(name):  # 元の覆い絵を、新しい置き場所へ
    I = cv2.imread(MP + name, 0); o = np.zeros((AH, AW), f32)
    for r, d in RECT:
        k = I.shape[0] / 1024; w, h = int((r[2] - r[0]) * d[2]), int((r[3] - r[1]) * d[2]); p = cv2.resize(I[int(r[1] * k):int(r[3] * k), int(r[0] * k):int(r[2] * k)], (w, h), interpolation=cv2.INTER_AREA); x, y = d[0], d[1]; h2, w2 = min(h, AH - y), min(w, AW - x); o[y:y + h2, x:x + w2] = p[:h2, :w2] / 255
    return o
def noise(p, f, seed):  # 三次元の値ノイズ（継ぎ目が出ない）
    q = p * f + seed * 17.31; i = np.floor(q).astype(np.int64); t = q - i; t = t * t * (3 - 2 * t); r = np.random.RandomState(seed).rand(64, 64, 64).astype(f32); o = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): o = o + r[(i[..., 0] + a) & 63, (i[..., 1] + b) & 63, (i[..., 2] + c) & 63] * (t[..., 0] if a else 1 - t[..., 0]) * (t[..., 1] if b else 1 - t[..., 1]) * (t[..., 2] if c else 1 - t[..., 2])
    return o.astype(f32)
def fbm(p, f, s, n=4): return sum(noise(p, f * 2 ** k, s + k) * .5 ** k for k in range(n)) / sum(.5 ** k for k in range(n))
g = lambda x, s: np.exp(-(x / s) ** 2); ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
if __name__ == '__main__':
    for n in ('head', 'hand', 'hair', 'beard'): P[n]['uv2'] = remap(P[n]['uv'], n == 'hand')
    pickle.dump({n: P[n]['uv2'] for n in ('head', 'hand', 'hair', 'beard')}, open(H + '/out/uv.pkl', 'wb'))
    lips, nails, lids, ears = tex('mpfb_lips.jpg'), tex('mpfb_fingernails.jpg'), tex('mpfb_eyelids.jpg'), tex('mpfb_ears.jpg')
    ao = pickle.load(open(H + '/out/ao.pkl', 'rb'))
    for k, tone, hair in (('m', (.70, .475, .345), (.055, .042, .035)), ('f', (.76, .53, .40), (.07, .045, .032)), ('e', (.60, .41, .305), (.56, .54, .50))):
        S = max(AW, AH); A = np.zeros((AH * AW, 5), f32); M = np.zeros(AH * AW, np.uint8)
        # 正方形用の塗りを使うので、大きい正方形に描いて切り出す
        sq = np.zeros((S * S, 5), f32); sm = np.zeros(S * S, np.uint8)
        for n in ('head', 'hand'):
            q = P[n]; u = (q['uv2'] * [1, -1] + [0, 1]) * [AW / S, AH / S]; u = (u * [1, -1] + [0, 1]).astype(f32).copy(); a = np.concatenate([q['pos'][k], ao[n][k][:, None], np.full((len(u), 1), n == 'hand')], 1).astype(f32).copy(); T = q['T'].astype(np.int32).copy(); C.ras(fp(u), fp(a), 5, fp(T), len(T), S, fp(sq), fp(sm))
        A = sq.reshape(S, S, 5)[:AH]; M = sm.reshape(S, S)[:AH] > 0; p = A[..., :3]; oc = A[..., 3]; hd = A[..., 4] < .5; e = m['ec'][k]; x, y, z = np.abs(p[..., 0]), p[..., 1] - e[1], p[..., 2] - e[2]; lipsY = {'m': 0, 'f': 0, 'e': 0}[k]
        L = np.zeros((AH, AW, 3), f32) + np.array(tone, f32); n1, n2, n3 = fbm(p, 1.6, 3), fbm(p, 7, 11), fbm(p, 34, 23, 3)
        L *= (1 + (n1 - .5) * .34 + (n2 - .5) * .26 + (n3 - .5) * .22)[..., None]
        face = hd & (z > -1.0); cheek = g(x - .46, .22) * g(y + .42, .24) * (z > -.5); nose = g(x, .16) * g(y + .42, .16) * (z > .1); red = .55 * cheek + .75 * nose + .5 * ears + .35 * g(y + .85, .2) * g(x, .3) * (z > 0)
        if k == 'e': red *= 1.25; L *= (1 - .30 * ss(.60, .78, fbm(p, 5.5, 41, 2)) * hd)[..., None]
        knuck = (~hd) * ss(.52, .75, fbm(p, 4, 51, 2)) * .5; red = red + knuck; L *= 1 - red[..., None] * np.array([.02, .24, .22], f32)
        L *= (1 - .30 * g(x - .30, .22) * g(y + .16, .09) * (z > -.3))[..., None] * [1, .97, .98]  # 目の下
        li = cv2.GaussianBlur(lips, (0, 0), 1.6) * hd; L = L * (1 - li[..., None] * .62) + li[..., None] * .62 * np.array((.46, .235, .205) if k != 'f' else (.52, .22, .20), f32) * (1 + (n3 - .5)[..., None] * .5)
        # ひげのそり跡、眉、まつげ、生えぎわ
        jaw = ss(-.50, -.68, y) * ss(-.75, -.1, z) * (1 - ss(1.75, 2.15, -y)) * hd * (1 - li); up = g(y + .62, .10) * g(x, .42) * (z > 0) * (1 - li); st = np.clip(jaw + up * .9, 0, 1) * {'m': .42, 'f': 0, 'e': .25}[k]; sp = np.random.RandomState(5).rand(AH, AW).astype(f32); sp = cv2.GaussianBlur((sp > .80).astype(f32), (0, 0), .7); L *= (1 - st * (.30 + .85 * sp))[..., None] * [1, 1.02, 1.05]
        L *= (1 - .72 * np.clip(cv2.GaussianBlur(lids, (0, 0), 1.2) * g(np.hypot(p[..., 0] - np.sign(p[..., 0]) * e[0], y), .24) * .0 + 0, 0, 1))[..., None]
        d = np.hypot((x - e[0]) / 1.32, y * 1.12); rim = g(d - .150, .030) * (z > -.15) * hd; L *= (1 - .68 * rim * (.65 + .35 * (y > 0)))[..., None]
        bx = (x - .10) / .56; by = y - (.335 + .085 * np.sin(np.clip(bx, 0, 1) * 2.4) - .10 * np.clip(bx, 0, 1) ** 2); th = (.105 if k != 'f' else .07) * (1 - .55 * np.clip(bx, 0, 1)) * ss(-.04, .10, bx) * (1 - ss(.86, 1.06, bx)); br = np.exp(-(by / np.maximum(th, 1e-3)) ** 2) * (th > .004) * (z > -.5) * hd; strand = noise(np.stack([p[..., 0] * 3 + p[..., 1] * 9, p[..., 1] * 5 - p[..., 0] * 2, p[..., 2]], -1) * 3.2, 1.6, 77); br = np.clip(br * (.45 + 1.1 * strand), 0, 1) * (.92 if k != 'e' else .8); L = L * (1 - br[..., None]) + br[..., None] * np.array(hair, f32) * 1.1
        hl = hd * ss(.0, .16, (y - .78) + np.clip(-z - .15, 0, 9) * .86 + .20 * g(x - .9, .25) * (z > -.6) + (n2 - .5) * .10) * (1 - ears); L = L * (1 - hl[..., None] * .86) + hl[..., None] * .86 * np.array(hair, f32) * (.8 + .6 * strand)[..., None]
        nl = cv2.GaussianBlur(nails, (0, 0), .8) * (~hd); L = L * (1 - nl[..., None] * .55) + nl[..., None] * .55 * np.array((.78, .60, .52), f32)
        dirt = ss(.50, .72, fbm(p, 2.6, 91)) * np.where(hd, .22, .34) + ss(.2, .0, nails * 0 + 1) * 0; edge = np.clip(cv2.GaussianBlur(nails, (0, 0), 2.2) - nails, 0, 1) * (~hd) * .9; dirt = np.clip(dirt + edge, 0, .8); L = L * (1 - dirt[..., None] * .55) + dirt[..., None] * .55 * np.array((.23, .17, .12), f32)
        crease = ss(.58, .50, oc); L *= (.50 + .50 * np.clip(oc * 1.18, 0, 1))[..., None] * (1 - .12 * crease)[..., None] * np.array([1, .97, .95], f32)
        # 塗り残しを周りの色で埋める
        u8 = (np.clip(L, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8); mk = (~M).astype(np.uint8); near = cv2.dilate(M.astype(np.uint8), np.ones((9, 9)));
        for _ in range(5): b = cv2.blur(u8.astype(f32) * M[..., None], (5, 5)); w = cv2.blur(M.astype(f32), (5, 5)); f = (~M) & (w > 0); u8[f] = (b[f] / w[f][:, None]).astype(np.uint8); M = M | f
        u8[~M] = (np.array(tone) ** (1 / 2.2) * 255).astype(np.uint8)
        bump = np.clip(.5 + (n3 - .5) * .9 + (noise(p, 60, 7) - .5) * .5 - st * 0 + br * .3 + (strand - .5) * hl, 0, 1)
        cv2.imwrite(H + f'/../../assets/skin_{k}.webp', u8[..., ::-1], [cv2.IMWRITE_WEBP_QUALITY, 88])
        if k == 'm': cv2.imwrite(H + '/../../assets/skin_b.webp', (bump * 255).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 72])
