# Download OpenStreetMap ski pistes and aerialways for Jackson Hole Mountain Resort and keep a
# compact copy in tools/map/osm/jh_osm.json (lat/lon), which features.py fits onto the terrain.
#
# Uses the main OSM API in 0.02° tiles (each tile stays under its 50,000-node limit); Overpass
# works too but its public servers were unreachable when this was written.
# Data © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright).
import json, os, sys, time, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'osm', 'jh_osm.json')
WEST, SOUTH, EAST, NORTH, STEP = -110.90, 43.56, -110.80, 43.62, 0.02
API = 'https://api.openstreetmap.org/api/0.6/map.json?bbox={:.3f},{:.3f},{:.3f},{:.3f}'


def get(url, tries=4):
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'powderline-map-tools/1.0'})
            with urllib.request.urlopen(req, timeout=180) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001
            if k == tries - 1: raise
            print('retry', url, e); time.sleep(2 ** k * 3)


nodes, ways = {}, {}
lon = WEST
while lon < EAST - 1e-9:
    lat = SOUTH
    while lat < NORTH - 1e-9:
        for e in get(API.format(lon, lat, lon + STEP, lat + STEP))['elements']:
            if e['type'] == 'node': nodes[e['id']] = e
            elif e['type'] == 'way': ways[e['id']] = e
        print(f'tile {lon:.2f},{lat:.2f}: {len(nodes)} nodes, {len(ways)} ways', file=sys.stderr)
        lat += STEP
    lon += STEP

KEEP_TAGS = ('name', 'piste:type', 'piste:difficulty', 'piste:grooming', 'piste:name', 'aerialway',
             'aerialway:occupancy', 'aerialway:capacity', 'aerialway:duration', 'area')
out_ways, used = [], set()
for w in sorted(ways.values(), key=lambda w: w['id']):
    t = w.get('tags', {})
    if t.get('piste:type') in ('downhill', 'skitour', 'hike') or t.get('aerialway') in (
            'cable_car', 'gondola', 'chair_lift', 'drag_lift', 't-bar', 'rope_tow', 'magic_carpet'):
        out_ways.append({'id': w['id'], 'tags': {k: v for k, v in t.items() if k in KEEP_TAGS}, 'nodes': w['nodes']})
        used.update(w['nodes'])
out_nodes = {str(i): [round(nodes[i]['lat'], 7), round(nodes[i]['lon'], 7)] + ([nodes[i]['tags']['aerialway']] if 'aerialway' in nodes[i].get('tags', {}) else [])
             for i in sorted(used) if i in nodes}
os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump({'source': 'OpenStreetMap', 'license': 'ODbL 1.0, © OpenStreetMap contributors',
           'fetched': time.strftime('%Y-%m-%d'), 'bbox': [SOUTH, WEST, NORTH, EAST],
           'nodes': out_nodes, 'ways': out_ways}, open(OUT, 'w'), separators=(',', ':'))
print(f'{len(out_ways)} ways, {len(out_nodes)} nodes -> {OUT}')
