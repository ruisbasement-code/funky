# Powderline (working title)

Original 3D snow sports game, built in steps: front-end UI → Jackson Hole map → lifts & cabin → gameplay.

Repo: https://github.com/ruisbasement-code/funky

## Run

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # static build in dist/
```

Jump straight to a screen while developing: `?screen=menu|discipline|gear|rider|settings|world` (add `&flow` for the Drop In step flow).

## Layout

| Path | What |
| --- | --- |
| `src/main.ts` | Boot: fonts, boot loading screen, router |
| `src/ui/` | Screens (`screens/`), router, loading screen, painted backdrop, UI kit, synthesized UI sounds |
| `src/art/painter.ts` | Procedural "alpine poster" painter used for every button, card and loading screen (no image files) |
| `src/art/topsheet.ts` | Board / ski graphics per brand and colorway (used in 2D and as the 3D texture) |
| `src/scene/` | Three.js rider model and the shared 3D stage for the configurator |
| `src/data/` | Fictional brands, outfit options |
| `src/state/` | Player profile and settings (saved to localStorage) |
| `src/game/world.ts` | Hand-off to the map: loading screen + 3D view |
| `src/map/` | **Map module (other thread)**: `src/map/index.ts` exports `createJacksonHoleMap({ scene, renderer, onProgress })` |
| `src/map/village.js` | Teton Village and the on-mountain lodges (Corbet's Cabin, Gondola summit, Casper, Solitude) from OpenStreetMap footprints: stone plinths, timber walls, lit windows, snow-loaded roofs, decks, street lamps, chimney smoke |
| `public/map/` | Map assets |
| `src/lifts/` | **Lifts**: `createLifts({ scene, renderer, map })` adds the Aerial Tram, Bridger Gondola, Sublette, Thunder and Marmot (towers, ropes, chairs, cabins, terminals, summit lodge), animated |

`src/game/world.ts` picks up `src/map/index.ts` automatically through `import.meta.glob`; with no map present it shows a placeholder after the loading screen. `src/lifts/index.js` is picked up the same way, right after the map loads.

### Lifts

- Line endpoints come from the map's shared anchors (`map.anchors`, baked in `public/map/features.json`), so tree corridors and lifts line up. Real specs (lengths, capacities, speeds, tower counts) are in `src/lifts/data.js`.
- Stations and towers come from OpenStreetMap (`map.liftLines`, baked into `public/map/features.json`). At load time `src/lifts/layout.js` keeps those tower positions and only solves their heights so the rope clears the snow; OSM pylons that crowd a terminal are dropped and spans too long for a chair get extra towers. Without OSM data it falls back to surveying tower positions from the terrain.
- Chairs and gondola cabins are instanced with a near/far LOD and slow down in detachable terminals. The tram runs its jig-back cycle with pendulum swing. Ropes are a custom shader that stays at least about 1 px wide at any distance.
- Preview: `map.html` has lift viewpoints (press *Next viewpoint*). Add `&ts=10` to speed the lifts up.

All brands (Northvane, Halcyon Supply, Kestrel Works, Glacio, Driftline, Talus & Co.) are fictional.

Map data comes from public elevation data and OpenStreetMap (© OpenStreetMap contributors, ODbL). Scripts that rebuild the map assets live in `tools/map/`: `fetch.py` (elevation), `osm_fetch.py` (pistes and lifts into `tools/map/osm/jh_osm.json`), `bake.py` (fits runs, chutes, bowls, glades, traverses and lift lines onto the terrain through `features.py`, and levels building pads, benches roads and clears lots for Teton Village through `village.py`, from `tools/map/osm/jh_osm_village.json`), then `pack.py public/map/{height,trees,rocks,far}.bin`. Set `JH_WORK` for the scratch folder (default `tools/map/.work/`).

The detailed terrain grid reaches east to Teton Village, so it is not centred on world (0,0): `meta.x0` / `meta.z0` give its north-west corner in world metres. World coordinates are unchanged from the first map version.
