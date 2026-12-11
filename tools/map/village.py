# Base areas and lodges for the map bake: Teton Village and the on-mountain buildings.
#
# Buildings, roads, footpaths, parking lots and land use come from OpenStreetMap
# (tools/map/osm/jh_osm_village.json; © OpenStreetMap contributors, ODbL). Each building gets a pad
# levelled into the terrain, roads are benched into the slope and plowed, and trees are kept out of
# buildings, roads and lots. The result is written to public/map/village.json for src/map/village.js.
import json, os, math
import numpy as np
from scipy.ndimage import gaussian_filter, distance_transform_edt, map_coordinates
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
OSM_FILE = os.path.join(HERE, 'osm', 'jh_osm_village.json')

# lift terminals are modelled by src/lifts; skip OSM buildings that are those terminals
LIFT_BUILDINGS = {'Jackson Hole Aerial Tram', 'Bridger Gondola', 'Sublette Quad Chair', 'Thunder Quad Chair', 'Gondola Building'}
# real storeys where known from photos / resort info (OSM has almost no building:levels)
LEVELS = {
    'Four Seasons Resort and Residences': 6, 'Hotel Terra': 6, 'Teton Mountain Lodge': 6, 'Snake River Lodge and Spa': 5,
    'Gravity Haus Jackson Hole': 4, 'Alpenhof Lodge': 4, 'Crystal Springs Lodge': 4, 'Teton Club': 5, 'Cody House': 3,
    'The Hostel': 3, 'Bridger Center': 3, 'The Mangy Moose Restaurant and Saloon': 2, 'Walk Festival Hall': 2,
    "Corbet's Cabin": 1, 'Gondola Summit': 2, 'Casper Restaurant': 2, 'Solitude Station (Sweetwater Mid-Station)': 1,
    'Olympic Sports Plaza': 2, 'The Jackson Hole General Store': 2, 'Hoback Club': 4, 'Alpine Barn': 2,
}
ROAD_W = {'secondary': 9, 'tertiary': 8, 'busway': 7, 'residential': 7, 'unclassified': 6.5, 'service': 5,
          'track': 4, 'cycleway': 3, 'footway': 2.5, 'path': 2.2, 'steps': 2.5, 'pedestrian': 6}
PAVED = {'secondary', 'tertiary', 'busway', 'residential', 'unclassified', 'service', 'pedestrian'}


def poly_area(p):
    x, z = p[:, 0], p[:, 1]
    return 0.5 * abs(np.dot(x, np.roll(z, 1)) - np.dot(z, np.roll(x, 1)))


def obb(p):
    """minimum-area oriented box -> (centre, axis_u (long), half_u, half_v)"""
    best = None
    for i in range(len(p) - 1):
        e = p[i + 1] - p[i]; L = np.hypot(*e)
        if L < 1e-6: continue
        u = e / L; v = np.array([-u[1], u[0]])
        a, b = p @ u, p @ v
        area = (a.max() - a.min()) * (b.max() - b.min())
        if best is None or area < best[0]: best = (area, u, v, a, b)
    _, u, v, a, b = best
    c = u * (a.max() + a.min()) / 2 + v * (b.max() + b.min()) / 2
    hu, hv = (a.max() - a.min()) / 2, (b.max() - b.min()) / 2
    if hv > hu: u, v, hu, hv = v, -u, hv, hu
    return c, u, hu, hv


def build(h, ll2px, PX, PZ, cx, cz):
    """h: carved DEM (modified in place copy returned). returns (h, masks dict, village dict)"""
    H, W = h.shape
    d = json.load(open(OSM_FILE))
    nodes = {int(k): v for k, v in d['nodes'].items()}
    hs = gaussian_filter(h, 1.0)

    def to_px(ids):
        return np.array([ll2px(*nodes[n][:2]) for n in ids if n in nodes], float)
    def px2xz(p): return np.stack([p[:, 0] * PX - cx, p[:, 1] * PZ - cz], 1)
    def inside(p, m=4): return (p[:, 0] > m).all() and (p[:, 0] < W - 1 - m).all() and (p[:, 1] > m).all() and (p[:, 1] < H - 1 - m).all()

    hc = h.copy()
    # OSM often maps a complex twice (outline + parts, or overlapping outlines): keep the larger one
    def pip(pt, poly):
        x, y = pt; inside_ = False; n = len(poly)
        for i in range(n):
            x1, y1 = poly[i]; x2, y2 = poly[(i + 1) % n]
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1 + 1e-12) + x1: inside_ = not inside_
        return inside_
    cand = []
    for w in d['ways']:
        t = w['tags']
        if 'building' not in t or 'building:part' in t or t.get('name') in LIFT_BUILDINGS: continue
        p = to_px(w['nodes'])
        if len(p) < 4 or not inside(p): continue
        cand.append((poly_area(px2xz(p)), w, p))
    cand.sort(key=lambda c: -c[0])
    kept = []
    for a, w, p in cand:
        pts = list(map(tuple, p[:-1])); c = p[:-1].mean(0)
        dup = False
        for a2, w2, p2 in kept:
            poly2 = list(map(tuple, p2[:-1]))
            hits = sum(pip(q, poly2) for q in pts + [tuple(c)])
            if hits >= 0.6 * (len(pts) + 1): dup = True; break
        if not dup: kept.append((a, w, p))
    keep_ids = {w['id'] for _, w, _ in kept}
    print('village: dropped', len(cand) - len(kept), 'overlapping building outlines')

    road = Image.new('F', (W, H), 0); rd = ImageDraw.Draw(road)
    path = Image.new('F', (W, H), 0); pd = ImageDraw.Draw(path)
    lot = Image.new('F', (W, H), 0); ld = ImageDraw.Draw(lot)
    bld = Image.new('F', (W, H), 0); bd = ImageDraw.Draw(bld)
    openl = Image.new('F', (W, H), 0); od = ImageDraw.Draw(openl)

    buildings, roads, lamps = [], [], []
    # ---------- buildings: level a pad, then record the footprint ----------
    yy, xx = np.mgrid[0:H, 0:W]
    for w in d['ways']:
        t = w['tags']
        if w['id'] not in keep_ids: continue
        p = to_px(w['nodes'])
        xz = px2xz(p)
        area = poly_area(xz)
        if area < 12: continue
        name = t.get('name')
        # pad elevation: a bit below the footprint's mean so the downhill side shows a stone base
        zs = map_coordinates(hs, [p[:, 1], p[:, 0]], order=1)
        base = float(np.percentile(zs, 35))
        c, u, hu, hv = obb(xz)
        # level the ground within the footprint + 4 m, blend out over 12 m
        x0, x1 = int(p[:, 0].min()) - 6, int(p[:, 0].max()) + 7
        y0, y1 = int(p[:, 1].min()) - 6, int(p[:, 1].max()) + 7
        x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, W), min(y1, H)
        m = Image.new('L', (x1 - x0, y1 - y0), 0)
        ImageDraw.Draw(m).polygon([(a - x0, b - y0) for a, b in p], fill=255)
        mm = np.asarray(m) > 0
        dist = distance_transform_edt(~mm, sampling=(PZ, PX))
        wgt = np.clip(1 - (dist - 4) / 12, 0, 1) ** 1.5
        sub = hc[y0:y1, x0:x1]
        hc[y0:y1, x0:x1] = sub * (1 - wgt) + base * wgt
        bd.polygon([tuple(q) for q in p], fill=1.0)
        lv = t.get('building:levels')
        try: levels = int(float(lv))
        except (TypeError, ValueError):
            levels = LEVELS.get(name) or (1 if area < 60 else 2 if area < 250 else 3 if area < 1500 else 4)
        if t.get('building') in ('garage', 'garages', 'shed', 'roof', 'carport'): levels = 1
        roof = 'gable' if (area / (4 * hu * hv) > 0.78 and hv < 22) else 'hip' if area / (4 * hu * hv) > 0.6 else 'flat'
        kind = 'lodge' if levels >= 4 or area > 1500 else 'cabin' if area < 140 else 'house'
        mountain = (xz[:, 0].mean() < 2350)  # on-mountain lodges get stone + timber look
        buildings.append(dict(name=name, p=[[round(a, 2), round(b, 2)] for a, b in xz[:-1] if True], base=round(base, 2),
                              levels=levels, roof=roof, kind=kind, mountain=bool(mountain),
                              obb=[round(float(c[0]), 2), round(float(c[1]), 2), round(float(u[0]), 4), round(float(u[1]), 4), round(float(hu), 2), round(float(hv), 2)]))

    # ---------- roads and paths: benched + plowed ----------
    for w in d['ways']:
        t = w['tags']; hw = t.get('highway')
        if hw not in ROAD_W: continue
        p = to_px(w['nodes'])
        if len(p) < 2: continue
        keep = (p[:, 0] > 2) & (p[:, 0] < W - 3) & (p[:, 1] > 2) & (p[:, 1] < H - 3)
        if keep.sum() < 2: continue
        p = p[keep]
        width = ROAD_W[hw]
        line = [tuple(q) for q in p]
        (rd if hw in PAVED else pd).line(line, fill=1.0, width=max(1, int(round(width / PX))) + 1, joint='curve')
        xz = px2xz(p)
        roads.append(dict(kind=hw, w=width, p=[[round(a, 1), round(b, 1)] for a, b in xz]))
        # street lamps every ~30 m along village streets and footways
        if hw in ('residential', 'pedestrian', 'footway', 'service', 'tertiary') and xz[:, 0].mean() > 2350:
            seg = np.hypot(*np.diff(xz, axis=0).T); acc = 0.0
            for i, L in enumerate(seg):
                n = int((acc + L) // 32) - int(acc // 32)
                for k in range(n):
                    f = ((int(acc // 32) + k + 1) * 32 - acc) / max(L, 1e-6)
                    q = xz[i] + (xz[i + 1] - xz[i]) * f
                    nrm = np.array([-(xz[i + 1] - xz[i])[1], (xz[i + 1] - xz[i])[0]]) / max(L, 1e-6)
                    s = q + nrm * (width / 2 + 1.2)
                    lamps.append([round(float(s[0]), 1), round(float(s[1]), 1)])
                acc += L

    # parking lots, land use that stays open
    for w in d['ways']:
        t = w['tags']
        p = to_px(w['nodes'])
        if len(p) < 4: continue
        poly = [tuple(q) for q in p]
        if t.get('landuse') == 'winter_sports': continue  # the whole ski area boundary
        if t.get('amenity') == 'parking': ld.polygon(poly, fill=1.0)
        elif t.get('landuse') in ('grass', 'meadow', 'recreation_ground', 'construction', 'farmyard') or \
                t.get('leisure') in ('pitch', 'park', 'golf_course', 'playground', 'horse_riding'):
            od.polygon(poly, fill=1.0)

    road = np.asarray(road); path = np.asarray(path); lot = np.asarray(lot); bld = np.asarray(bld); openl = np.asarray(openl)
    # bench paved roads and lots: pull toward a smoothed surface so they read as level, plowed strips
    flat = gaussian_filter(hc, 4)
    rw = gaussian_filter(np.maximum(road, lot), 1.5)
    hc = hc * (1 - rw * 0.85) + flat * rw * 0.85
    masks = dict(road=np.clip(gaussian_filter(road, 0.7), 0, 1), path=np.clip(gaussian_filter(path, 0.6), 0, 1),
                 lot=np.clip(gaussian_filter(lot, 0.8), 0, 1), building=bld, open=openl,
                 notrees=np.clip(gaussian_filter(np.maximum.reduce([road, lot, bld * 1.0, path * 0.6]), 2.0) * 3, 0, 1))
    village = dict(source='OpenStreetMap (ODbL)', buildings=buildings, roads=roads, lamps=lamps)
    print('village: buildings', len(buildings), 'roads', len(roads), 'lamps', len(lamps))
    return hc, masks, village
