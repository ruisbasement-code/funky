# Named terrain features of upper Rendezvous Mountain (Jackson Hole) for the map bake.
# Positions are on the DEM pixel grid (col, row) of h_raw.npy (3.46 m x 3.45 m cells).
# Anchors come from researched coordinates (tram top, Corbet's, S&S) and published lift
# elevations matched to the DEM; everything else is placed from descriptions (see `conf`).
import numpy as np, math
from scipy.ndimage import gaussian_filter, distance_transform_edt, map_coordinates
from skimage.graph import route_through_array

PX, PZ = 3.462, 3.453

ANCHORS = {
    'tram_top': (492, 346), 'corbets': (555, 381), 'ss': (551, 391),
    'sublette_top': (628, 441), 'sublette_bottom': (856, 633),
    'thunder_top': (689, 442), 'thunder_bottom': (1006, 526),
    'tram_base_dir': (1489.2, 659.2),
    'gondola_top': (779.6, 394.4), 'gondola_base_dir': (1480.9, 636.0),  # from the lifts thread (Marmot length/rise fit)  # Teton Village base (outside the section): defines the tram line
}

def fall_line(Hs, start, length_m):
    x, y = start; pts = [(x, y)]; d = 0
    while d < length_m:
        i, j = int(round(x)), int(round(y))
        gy, gx = np.gradient(Hs[j-2:j+3, i-2:i+3])
        dx, dy = -gx[2, 2], -gy[2, 2]; n = math.hypot(dx, dy)
        if n < 1e-5: break
        x += dx / n; y += dy / n; d += PX; pts.append((x, y))
    return np.array(pts)

def route(cost, a, b):
    path, _ = route_through_array(cost, (a[1], a[0]), (b[1], b[0]), fully_connected=True, geometric=True)
    p = np.array([(c, r) for r, c in path], float)
    # smooth the polyline
    for _ in range(6):
        p[1:-1] = (p[:-2] + 2 * p[1:-1] + p[2:]) / 4
    return p[::3] if len(p) > 6 else p

def poly_mask(shape, pts, width_m):
    """distance-based soft corridor mask (1 inside, 0 outside) around a polyline"""
    m = np.zeros(shape, bool)
    for (x0, y0), (x1, y1) in zip(pts[:-1], pts[1:]):
        n = int(max(abs(x1 - x0), abs(y1 - y0)) * 2) + 1
        for t in np.linspace(0, 1, n):
            x, y = int(round(x0 + (x1 - x0) * t)), int(round(y0 + (y1 - y0) * t))
            if 0 <= y < shape[0] and 0 <= x < shape[1]: m[y, x] = True
    d = distance_transform_edt(~m, sampling=(PZ, PX))
    hw = width_m / 2
    return np.clip((hw - d) / max(hw * 0.35, 3) + 0.5, 0, 1), d

def build(h):
    """returns (h_carved, masks dict, features list)"""
    H, W = h.shape
    Hs = gaussian_filter(h, 6)
    gy, gx = np.gradient(gaussian_filter(h, 2), PZ, PX)
    slope = np.degrees(np.arctan(np.hypot(gx, gy)))
    A = ANCHORS
    groomed = np.zeros_like(h); corridor = np.zeros_like(h); cat = np.zeros_like(h); glade = np.zeros_like(h)
    lift_clear = np.zeros_like(h); walls = np.zeros_like(h)
    hc = h.copy()
    feats = []

    def add(name, kind, diff, pts, conf, label=None, **kw):
        lab = label if label is not None else pts[len(pts) // 3]
        feats.append(dict(name=name, type=kind, difficulty=diff, conf=conf,
                          label=[float(lab[0]), float(lab[1])], path=[[float(x), float(y)] for x, y in pts], **kw))

    # ---------- chutes & couloirs: carve narrow slots through the cliff band ----------
    Hs2 = gaussian_filter(h, 2.5)
    def chute(name, start, length, width, depth, diff, conf, drop=0.0):
        nonlocal hc
        # walk uphill from the researched point to the top of the cliff band, so the slot cuts through it
        x, y = start; up = []; flat = 0
        for _ in range(60):
            i, j = int(round(x)), int(round(y))
            if slope[j, i] < 30: flat += 1
            if flat >= 3: break
            gyy, gxx = np.gradient(Hs2[j-2:j+3, i-2:i+3]); dx, dy = gxx[2, 2], gyy[2, 2]; n = math.hypot(dx, dy)
            if n < 1e-5: break
            x += dx / n; y += dy / n; up.append((x, y))
        down = fall_line(Hs2, start, length)
        pts = np.vstack([np.array(up[::-1]).reshape(-1, 2), down]) if up else down
        m, d = poly_mask(h.shape, pts, width)
        # along-path fraction for depth taper + entrance drop
        L = len(pts); prof = np.zeros_like(h)
        idx = np.zeros_like(h)
        ys, xs = np.where(m > 0)
        if len(xs):
            P = np.array(pts)
            dd = (xs[:, None] - P[None, :, 0]) ** 2 + (ys[:, None] - P[None, :, 1]) ** 2
            k = dd.argmin(1) / max(L - 1, 1)
            taper = np.sin(np.clip(k, 0, 1) * math.pi) ** 0.6
            ent = drop * np.clip(1 - k * 8, 0, 1)
            cross = np.clip(1 - d[ys, xs] / (width / 2), 0, 1) ** 0.7
            steep = np.clip((slope[ys, xs] - 28) / 10, 0, 1)
            hc[ys, xs] -= (depth * taper * steep + ent) * cross
        corridor[:] = np.maximum(corridor, m)
        wb = np.clip(1 - np.abs(d - (width / 2 + 3)) / 4, 0, 1) * (d < width / 2 + 8) * np.clip((slope - 32) / 8, 0, 1)
        walls[:] = np.maximum(walls, wb)
        add(name, 'couloir' if 'Couloir' in name else 'chute', diff, pts, conf, label=pts[0])
        return pts

    chute("Corbet's Couloir", A['corbets'], 150, 10, 5.0, 'expert', 'high', drop=4.0)
    chute('S&S Couloir', A['ss'], 120, 7, 4.0, 'expert', 'medium', drop=2.5)
    chute('Tower 3 Chute', (795, 405), 170, 14, 3.0, 'double-black', 'medium')
    for k, off in enumerate((-22, 0, 22)):
        chute('Expert Chutes', (692 + off * 0.6, 360 + off * 0.3), 110, 8, 3.0, 'expert', 'low') if k == 1 else \
            chute('_expert', (692 + off * 0.6, 360 + off * 0.3), 100, 7, 2.5, 'expert', 'medium')
    feats[:] = [f for f in feats if f['name'] != '_expert']

    # ---------- groomed runs and off-piste lines (least-cost along the terrain) ----------
    rock_pen = np.clip((slope - 36) / 6, 0, 1) * 60
    c_groom = 4 + np.clip((slope - 22) / 6, 0, None) ** 2 + rock_pen
    c_cat = 1 + (slope / 18) ** 2 + rock_pen * 2
    def run(name, a, b, width, diff, conf, groom=True, cost=None, via=None):
        pts = route(cost if cost is not None else c_groom, a, b) if via is None else \
            np.vstack([route(c_groom, a, via)[:-1], route(c_groom, via, b)])
        m, _ = poly_mask(h.shape, pts, width)
        corridor[:] = np.maximum(corridor, m)
        if groom: groomed[:] = np.maximum(groomed, m)
        add(name, 'run', diff, pts, conf)
        return pts

    run('Rendezvous Trail', (560, 482), A['sublette_bottom'], 38, 'blue', 'medium')
    run('Grand', A['thunder_top'], A['sublette_bottom'], 45, 'black', 'medium')
    run('Bivouac', (585, 500), (735, 690), 26, 'black', 'low', groom=False)
    hob = fall_line(Hs, (770, 668), 1500)
    m, _ = poly_mask(h.shape, hob, 70); corridor[:] = np.maximum(corridor, m)
    add('Hoback', 'run', 'black', hob, 'low', label=hob[len(hob) // 4])

    # ---------- cat tracks: benched into the slope ----------
    def cattrack(name, a, b, conf, via=None):
        nonlocal hc
        pts = route(c_cat, a, b) if via is None else np.vstack([route(c_cat, a, via)[:-1], route(c_cat, via, b)])
        # smooth elevation profile along the track
        z = map_coordinates(hc, [pts[:, 1], pts[:, 0]], order=1)
        zs = np.convolve(np.pad(z, 6, mode='edge'), np.ones(13) / 13, mode='valid')
        m, d = poly_mask(h.shape, pts, 9)
        ys, xs = np.where(d < 14)
        P = pts
        dd = (xs[:, None] - P[None, :, 0]) ** 2 + (ys[:, None] - P[None, :, 1]) ** 2
        tgt = zs[dd.argmin(1)]
        w = np.clip(1 - (d[ys, xs] - 3.5) / 9, 0, 1) ** 1.5
        hc[ys, xs] = hc[ys, xs] * (1 - w) + tgt * w
        cat[:] = np.maximum(cat, m); groomed[:] = np.maximum(groomed, m); corridor[:] = np.maximum(corridor, m)
        add(name, 'cat track', 'green', pts, conf)
        return pts

    cattrack('South Pass Traverse', A['sublette_bottom'], A['thunder_bottom'], 'medium')
    cattrack('Tensleep Traverse', A['sublette_top'], (612, 392), 'medium')

    # ---------- open bowls and glades (labels + tree thinning) ----------
    yy, xx = np.mgrid[0:H, 0:W]
    def zone(name, kind, diff, c, r_px, thin, conf):
        dd = np.hypot((xx - c[0]) * PX, (yy - c[1]) * PZ) / (r_px * PX)
        z = np.clip(1.4 - dd * 1.4, 0, 1)
        glade[:] = np.maximum(glade, z * thin)
        add(name, kind, diff, [c], conf, label=c)
    zone('Rendezvous Bowl', 'bowl', 'black', (535, 420), 70, 1.0, 'high')
    zone('Tensleep Bowl', 'bowl', 'double-black', (625, 395), 55, 0.9, 'medium')
    zone('Laramie Bowl', 'bowl', 'black', (778, 514), 70, 0.6, 'medium')
    zone('Cheyenne Bowl', 'bowl', 'black', (720, 640), 80, 0.55, 'medium')
    zone('Riverton Bowl', 'bowl', 'black', (900, 470), 55, 0.5, 'medium')
    zone('Cirque', 'bowl', 'black', (770, 330), 55, 0.6, 'low')

    # ---------- lift lines: cleared corridors (structures are built by the lifts module) ----------
    tb = np.array(A['tram_base_dir']); tt = np.array(A['tram_top'], float)
    for name, a, b, wid in (('Aerial Tram', tt, tt + (tb - tt) * 0.75, 40),
                            ('Sublette Quad', A['sublette_bottom'], A['sublette_top'], 26),
                            ('Thunder Quad', A['thunder_bottom'], A['thunder_top'], 26),
                            ('Bridger Gondola', A['gondola_base_dir'], A['gondola_top'], 30),
                            ('Marmot Double', A['thunder_bottom'], A['gondola_top'], 20)):
        pts = np.array([a, b], float)
        m, _ = poly_mask(h.shape, pts, wid); lift_clear[:] = np.maximum(lift_clear, m)
        feats.append(dict(name=name, type='lift line', difficulty=None, conf='high' if name == 'Aerial Tram' else ('low' if name in ('Bridger Gondola', 'Marmot Double') else 'medium'),
                          label=[float(b[0]), float(b[1])], path=[[float(x), float(y)] for x, y in pts]))

    # gates (points)
    for name, p, conf in (('Granite Canyon Gate', (480, 360), 'medium'), ('Rock Springs Gate', (505, 478), 'medium')):
        add(name, 'gate', None, [p], conf, label=p)

    return hc, dict(groomed=gaussian_filter(groomed, 0.8), corridor=corridor, cat=cat, glade=glade, lift=lift_clear, walls=walls), feats
