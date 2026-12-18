"""点ごとのかげり。python3 tools/human/ao.py"""
import pickle, ctypes, os, numpy as np
H = os.path.dirname(os.path.abspath(__file__)); C = ctypes.CDLL(H + '/out/c.so'); m = pickle.load(open(H + '/out/mesh.pkl', 'rb')); fp = lambda a: a.ctypes.data_as(ctypes.c_void_p); f = np.float32; out = {}
def nrm(P, T, v):
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); o = np.zeros((v.max() + 1, 3)); [np.add.at(o, v[T[:, k]], n) for k in range(3)]; o = o[v]; return o / np.maximum(np.linalg.norm(o, axis=1, keepdims=True), 1e-9)
BLK = ['head', 'hand', 'coat', 'pants', 'boots', 'skirt', 'belt', 'scarf', 'cap', 'placket', 'pack', 'roll', 'strap']
for k in 'mfe':
    V, T, o = [], [], 0
    for q in m['parts']:
        if q['name'] in BLK and not (k == 'e' and q['name'] in ('pack', 'roll', 'strap')): V.append(q['pos'][k]); T.append(q['T'] + o); o += len(V[-1])
    V = np.concatenate(V).astype(f); T = np.concatenate(T).astype(np.int32)
    for q in m['parts']:
        if q['name'] == 'whole': continue
        u, i, inv = np.unique(q['v'], return_index=True, return_inverse=True); P = q['pos'][k][i].astype(f).copy(); N = nrm(q['pos'][k], q['T'], q['v'])[i].astype(f).copy(); r = np.zeros(len(u), f); C.ao(fp(P), fp(N), len(u), fp(V), fp(T), len(T), 48, ctypes.c_float(2.2), fp(r)); out.setdefault(q['name'], {})[k] = r[inv]
q = [q for q in m['parts'] if q['name'] == 'whole'][0]; u, i, inv = np.unique(q['v'], return_index=True, return_inverse=True); P = q['pos']['b'][i].astype(f).copy(); N = nrm(q['pos']['b'], q['T'], q['v'])[i].astype(f).copy(); r = np.zeros(len(u), f); V = q['pos']['b'].astype(f).copy(); T = q['T'].astype(np.int32).copy(); C.ao(fp(P), fp(N), len(u), fp(V), fp(T), len(T), 32, ctypes.c_float(2.2), fp(r)); out['whole'] = {'b': r[inv]}
pickle.dump(out, open(H + '/out/ao.pkl', 'wb'))
