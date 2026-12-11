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
| `public/map/` | Map assets |

`src/game/world.ts` picks up `src/map/index.ts` automatically through `import.meta.glob`; with no map present it shows a placeholder after the loading screen.

All brands (Northvane, Halcyon Supply, Kestrel Works, Glacio, Driftline, Talus & Co.) are fictional.

Map data comes from public elevation data and OpenStreetMap (© OpenStreetMap contributors, ODbL). Scripts that rebuild the map assets live in `tools/map/`.
