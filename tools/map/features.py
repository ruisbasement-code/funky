# Named terrain features of upper Rendezvous Mountain (Jackson Hole) for the map bake.
# Positions are on the DEM pixel grid (col, row) of h_raw.npy (3.46 m x 3.45 m cells).
#
# Runs, chutes, bowls, glades, traverses and lift lines (stations and towers) come from
# OpenStreetMap (tools/map/osm/jh_osm.json, refreshed with osm_fetch.py; © OpenStreetMap
# contributors, ODbL). Each OSM line is projected onto the DEM grid with the same Web Mercator
# tiling fetch.py uses, then shapes the terrain: couloirs and chutes are carved as slots,
# groomed traverses are benched into the slope, runs get cleared tree corridors and
# off-piste/backcountry lines and glades get thinned trees.
import json, os, re, math
import numpy as np
from scipy.ndimage import gaussian_filter, distance_transform_edt, map_coordinates

PX, PZ = 3.462, 3.453
HERE = os.path.dirname(os.path.abspath(__file__))
OSM_FILE = os.path.join(HERE, 'osm', 'jh_osm.json')

# DEM grid: the zoom-15 Terrarium mosaic cropped to this bbox (must match fetch.py)
Z = 15
S, N, W, E = 43.576, 43.608, -110.892, -110.818


def _tile(lat, lon):
    n = 2 ** Z
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n


_x0, _y0 = _tile(N, W)
_PX0, _PY0 = int((_x0 - int(_x0)) * 256), int((_y0 - int(_y0)) * 256)


def ll2px(lat, lon):
    """lat/lon -> DEM (col, row), fractional"""
    x, y = _tile(lat, lon)
    return (x - int(_x0)) * 256 - _PX0, (y - int(_y0)) * 256 - _PY0


# OSM aerialways modelled by src/lifts (id in src/lifts/data.js -> OSM name)
LIFT_OSM = {
    'tram': 'Aerial Tram', 'bridger': 'Bridger Gondola', 'sublette': 'Sublette Quad Chair',
    'thunder': 'Thunder Quad Chair', 'marmot': 'Marmot Double',
}
# anchor names the lifts read (bottom, top); kept from the first map version
LIFT_ANCHORS = {
    'tram': ('tram_base_dir', 'tram_top'), 'bridger': ('gondola_base_dir', 'gondola_top'),
    'sublette': ('sublette_bottom', 'sublette_top'), 'thunder': ('thunder_bottom', 'thunder_top'),
    'marmot': ('marmot_bottom', 'marmot_top'),
}
LIFT_LINE = {'tram': ('Aerial Tram', 40), 'bridger': ('Bridger Gondola', 30), 'sublette': ('Sublette Quad', 26),
             'thunder': ('Thunder Quad', 26), 'marmot': ('Marmot Double', 20)}

DIFF = {'novice': 'green', 'easy': 'green', 'intermediate': 'blue', 'advanced': 'black',
        'expert': 'double-black', 'freeride': 'double-black', 'extreme': 'expert'}
CAT_RE = re.compile(r"Traverse|Connection|Cutoff|Approach|Way Home|Lupine Way|Solitude Way|^U\.P\.|Easy Does It")


def classify(name, tags):
    if not name: return 'run'
    if CAT_RE.search(name): return 'cat track'
    if 'Couloir' in name: return 'couloir'
    if 'Chute' in name: return 'chute'
    if 'Bowl' in name: return 'bowl'
    if 'Woods' in name or 'Glade' in name: return 'glade'
    return 'run'


def load_osm():
    d = json.load(open(OSM_FILE))
    nodes = {int(k): v for k, v in d['nodes'].items()}
    return nodes, d['ways']


def chains(ways):
    """join ways of the same name (and tags) that share an end node into single lines"""
    groups = {}
    for w in ways:
        t = w['tags']; key = (t.get('name') or t.get('piste:name') or '', t.get('piste:type'), t.get('piste:difficulty'), t.get('piste:grooming'))
        groups.setdefault(key, []).append({'ids': [w['id']], 'nodes': list(w['nodes'])})
    out = []
    for key, parts in groups.items():
        merged = True
        while merged and key[0]:
            merged = False
            for i in range(len(parts)):
                for j in range(len(parts)):
                    if i == j: continue
                    a, b = parts[i]['nodes'], parts[j]['nodes']
                    if a[-1] == b[0]: na = a + b[1:]
                    elif a[-1] == b[-1]: na = a + b[::-1][1:]
                    elif a[0] == b[0]: na = a[::-1] + b[1:]
                    else: continue
                    parts[i] = {'ids': parts[i]['ids'] + parts[j]['ids'], 'nodes': na}
                    parts.pop(j); merged = True; break
                if merged: break
        for p in parts: out.append((key, p))
    return out


def fall_line(Hs, start, length_m):
    x, y = start; pts = [(x, y)]; d = 0
    while d < length_m:
        i, j = int(round(x)), int(round(y))
        gy, gx = np.gradient(Hs[j-2:j+3, i-2:i+3])
        dx, dy = -gx[2, 2], -gy[2, 2]; n = math.hypot(dx, dy)
        if n < 1e-5: break
        x += dx / n; y += dy / n; d += PX; pts.append((x, y))
    return np.array(pts)


def densify(pts, step_px=2.0):
    out = [pts[0]]
    for a, b in zip(pts[:-1], pts[1:]):
        n = max(1, int(math.ceil(math.hypot(b[0] - a[0], b[1] - a[1]) / step_px)))
        for k in range(1, n + 1): out.append(a + (b - a) * k / n)
    return np.array(out)


def poly_mask(shape, pts, width_m):
    """distance-based soft corridor mask (1 inside, 0 outside) around a polyline"""
    m = np.zeros(shape, bool)
    for (x0, y0), (x1, y1) in zip(pts[:-1], pts[1:]):
        n = int(max(abs(x1 - x0), abs(y1 - y0)) * 2) + 1
        for t in np.linspace(0, 1, n):
            x, y = int(round(x0 + (x1 - x0) * t)), int(round(y0 + (y1 - y0) * t))
            if 0 <= y < shape[0] and 0 <= x < shape[1]: m[y, x] = True
    if not m.any(): return np.zeros(shape), np.full(shape, 1e9)
    d = distance_transform_edt(~m, sampling=(PZ, PX))
    hw = width_m / 2
    return np.clip((hw - d) / max(hw * 0.35, 3) + 0.5, 0, 1), d


def build(h):
    """returns (h_carved, masks dict, features list, lifts dict)"""
    H, W_ = h.shape
    gy, gx = np.gradient(gaussian_filter(h, 2), PZ, PX)
    slope = np.degrees(np.arctan(np.hypot(gx, gy)))
    Hs2 = gaussian_filter(h, 2.5)
    groomed = np.zeros_like(h); corridor = np.zeros_like(h); cat = np.zeros_like(h); glade = np.zeros_like(h)
    lift_clear = np.zeros_like(h); walls = np.zeros_like(h)
    hc = h.copy()
    feats = []
    nodes, ways = load_osm()

    def inside(p, m=0): return m <= p[0] < W_ - 1 - m and m <= p[1] < H - 1 - m
    def elev(p): return float(map_coordinates(Hs2, [[p[1]], [p[0]]], order=1, mode='nearest')[0])

    def add(name, kind, diff, pts, label, **kw):
        feats.append(dict(name=name, type=kind, difficulty=diff, conf='high',
                          label=[float(label[0]), float(label[1])], path=[[float(x), float(y)] for x, y in pts], **kw))

    # ---------- pistes ----------
    pistes = [w for w in ways if w['tags'].get('piste:type') in ('downhill', 'skitour', 'hike')]
    lines = []
    for key, ch in chains(pistes):
        name, ptype, pdiff, groom = key
        pts = np.array([ll2px(*nodes[n][:2]) for n in ch['nodes'] if n in nodes], float)
        if len(pts) < 2: continue
        # keep the part on the DEM (a line may run off the section)
        keep = np.array([inside(p, 3) for p in pts])
        if keep.sum() < 2: continue
        first, last = np.argmax(keep), len(keep) - 1 - np.argmax(keep[::-1])
        pts = pts[first:last + 1]
        if not all(inside(p, 3) for p in pts): pts = np.array([p for p in pts if inside(p, 3)])
        if len(pts) < 2: continue
        kind = classify(name, {})
        if kind != 'cat track' and elev(pts[0]) < elev(pts[-1]): pts = pts[::-1]  # runs start at the top
        diff = DIFF.get(pdiff, 'black')
        backcountry = groom == 'backcountry' or ptype in ('skitour', 'hike') or pdiff == 'freeride'
        length = float(np.sum(np.hypot(*(np.diff(pts, axis=0) * [PX, PZ]).T)))
        lines.append(dict(name=name, kind=kind, diff=diff, bc=backcountry, pts=pts, dense=densify(pts), len=length, osm=ch['ids']))

    # couloirs and chutes first (they cut the terrain the others are measured on)
    CARVE = {"Corbet's Couloir": (10, 5.0, 4.0), 'S&S Couloir': (7, 4.0, 2.5)}
    for L in [l for l in lines if l['kind'] in ('couloir', 'chute')]:
        width, depth, drop = CARVE.get(L['name'], (8 if L['kind'] == 'couloir' else 11, 2.0, 0.0))
        pts = L['dense']; m, d = poly_mask(h.shape, pts, width)
        ys, xs = np.where(m > 0)
        if len(xs):
            P = pts[::2]
            k = np.empty(len(xs))
            for s in range(0, len(xs), 20000):
                dd = (xs[s:s+20000, None] - P[None, :, 0]) ** 2 + (ys[s:s+20000, None] - P[None, :, 1]) ** 2
                k[s:s+20000] = dd.argmin(1) / max(len(P) - 1, 1)
            taper = np.sin(np.clip(k, 0, 1) * math.pi) ** 0.6
            ent = drop * np.clip(1 - k * 8, 0, 1)
            cross = np.clip(1 - d[ys, xs] / (width / 2), 0, 1) ** 0.7
            steep = np.clip((slope[ys, xs] - 28) / 10, 0, 1)
            hc[ys, xs] -= (depth * taper * steep + ent) * cross
        corridor[:] = np.maximum(corridor, m)
        wb = 0.75 * np.clip(1 - np.abs(d - (width / 2 + 3)) / 4, 0, 1) * (d < width / 2 + 8) * np.clip((slope - 38) / 8, 0, 1)  # rock walls only on real cliffs
        walls[:] = np.maximum(walls, wb)

    # groomed traverses: benched into the slope
    for L in [l for l in lines if l['kind'] == 'cat track' and not l['bc']]:
        pts = L['dense'][::2]
        z = map_coordinates(hc, [pts[:, 1], pts[:, 0]], order=1)
        zs = np.convolve(np.pad(z, 6, mode='edge'), np.ones(13) / 13, mode='valid')
        m, d = poly_mask(h.shape, pts, 9)
        ys, xs = np.where(d < 14)
        tgt = np.empty(len(xs))
        for s in range(0, len(xs), 20000):
            dd = (xs[s:s+20000, None] - pts[None, :, 0]) ** 2 + (ys[s:s+20000, None] - pts[None, :, 1]) ** 2
            tgt[s:s+20000] = zs[dd.argmin(1)]
        w = np.clip(1 - (d[ys, xs] - 3.5) / 9, 0, 1) ** 1.5
        hc[ys, xs] = hc[ys, xs] * (1 - w) + tgt * w
        cat[:] = np.maximum(cat, m); groomed[:] = np.maximum(groomed, m); corridor[:] = np.maximum(corridor, m)

    # runs, bowls, glades, off-piste lines: tree corridors / thinning
    for L in lines:
        k, pts = L['kind'], L['dense']
        if k in ('couloir', 'chute') or (k == 'cat track' and not L['bc']): continue
        if k == 'bowl':
            m, _ = poly_mask(h.shape, pts, 90); glade[:] = np.maximum(glade, m * 0.8)
        elif k == 'glade':
            m, _ = poly_mask(h.shape, pts, 60); glade[:] = np.maximum(glade, m * 0.6)
        elif L['bc']:
            m, _ = poly_mask(h.shape, pts, 12 if k == 'cat track' else 40)
            glade[:] = np.maximum(glade, m * (1.0 if k == 'cat track' else 0.55))
        else:
            width = {'green': 30, 'blue': 34, 'black': 28}.get(L['diff'], 22)
            m, _ = poly_mask(h.shape, pts, width)
            corridor[:] = np.maximum(corridor, m)
            if L['diff'] in ('green', 'blue'): groomed[:] = np.maximum(groomed, m)

    # one label per name: the longest line; other segments (and unnamed pistes) are drawn but unlabelled
    longest = {}
    for L in lines:
        if L['name'] and L['len'] > longest.get(L['name'], (0,))[0]: longest[L['name']] = (L['len'], id(L))
    order = {'couloir': 0, 'chute': 1, 'bowl': 2, 'run': 3, 'glade': 4, 'cat track': 5}
    for L in sorted(lines, key=lambda l: (order[l['kind']], l['name'])):
        pts = L['pts']
        minor = not L['name'] or longest[L['name']][1] != id(L)
        lab = pts[0] if L['kind'] in ('couloir', 'chute') else L['dense'][len(L['dense']) // 3]
        extra = {'osm': L['osm']}
        if L['bc']: extra['offPiste'] = True
        if minor: extra['minor'] = True
        add(L['name'], L['kind'], L['diff'], pts, lab, **extra)

    # ---------- lifts: stations and towers from OSM ----------
    lifts, anchors = {}, {}
    for lid, oname in LIFT_OSM.items():
        w = next(w for w in ways if w['tags'].get('aerialway') and w['tags'].get('name') == oname)
        pts = [ll2px(*nodes[n][:2]) for n in w['nodes']]
        b, t = np.array(pts[0]), np.array(pts[-1])
        # OSM draws aerialways uphill; trust that where an end is off the DEM, else check
        if inside(b) and inside(t) and elev(b) > elev(t): pts = pts[::-1]; w = {**w, 'nodes': w['nodes'][::-1]}; b, t = t, b
        # pylons, as distances along the straight line (the bottom/top nodes are the stations)
        d = (t - b) / np.linalg.norm(t - b)
        pyl = [pts[i] for i, n in enumerate(w['nodes'][1:-1], 1) if len(nodes[n]) > 2 and nodes[n][2] == 'pylon']
        lifts[lid] = dict(name=oname, osm=w['id'], bottom=[float(b[0]), float(b[1])], top=[float(t[0]), float(t[1])],
                          pylons=[[float(p[0]), float(p[1])] for p in pyl])
        anchors[LIFT_ANCHORS[lid][0]] = tuple(b); anchors[LIFT_ANCHORS[lid][1]] = tuple(t)
        title, wid = LIFT_LINE[lid]
        m, _ = poly_mask(h.shape, np.array([b, t]), wid); lift_clear[:] = np.maximum(lift_clear, m)
        feats.append(dict(name=title, type='lift line', difficulty=None, conf='high', osm=w['id'],
                          label=[float(t[0]), float(t[1])], path=[[float(b[0]), float(b[1])], [float(t[0]), float(t[1])]]))

    # point anchors used by the map preview / camera
    for nm, key in (("Corbet's Couloir", 'corbets'), ('S&S Couloir', 'ss')):
        f = next(f for f in feats if f['name'] == nm and not f.get('minor')); anchors[key] = tuple(f['path'][0])

    # gates (not in OSM): Granite Canyon by the tram top, Rock Springs at the top of its traverse
    rs = next((f for f in feats if f['name'] == 'Rock Springs Upper Traverse'), None)
    rs = max((rs['path'][0], rs['path'][-1]), key=elev) if rs else (505, 478)
    for name, p in (('Granite Canyon Gate', (480, 360)), ('Rock Springs Gate', tuple(rs))):
        feats.append(dict(name=name, type='gate', difficulty=None, conf='medium', label=[float(p[0]), float(p[1])], path=[[float(p[0]), float(p[1])]]))

    return hc, dict(groomed=gaussian_filter(groomed, 0.8), corridor=corridor, cat=cat, glade=np.clip(glade, 0, 1), lift=lift_clear, walls=walls), feats, dict(anchors=anchors, lifts=lifts)
