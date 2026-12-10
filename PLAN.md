# Plan — Phases 0–1 (CesiumJS, GitHub Pages, offline PWA, any-country region packs)

Status: Phase 0 and Phase 1 done. Decisions are in "Phase 1 decision memo" below. Next: Phase 2 (vehicles, clock, slider) and Phase 3 (annotations from JSON) can start straight away: most of their rendering exists from the spike.

## Phase 0 findings that change Phase 1
- **Terrain shading:** Cesium can't shade slopes on custom heightmap terrain (no vertex normals), so mountains look flat. Fix: a hillshade imagery layer computed from the same DEM tiles. Added as task 1.4b.
- **Peak flattening:** the mesh uses 65×65 samples per 512×512 DEM tile, so sharp peaks read ~100 m low on screen (Matterhorn 4360 m on the mesh vs 4449 m in the pack). Try 129×129 in 1.4.
- **Ground heights:** `sampleTerrainMostDetailed` needs tile availability, which custom terrain doesn't provide. Use `terrainHeight(packs, lon, lat)`, which reads the pack directly (Matterhorn 4449 m; mesh within 7 m on average elsewhere).
- **Fonts/sprites:** Protomaps glyphs and sprites are only published at protomaps.github.io (not on npm). The canvas renderer (option a) uses browser fonts and doesn't need them.
- **GitHub Pages (0.3):** verified on https://jony00ff00.github.io/3d-map-tool/. PMTiles range requests return 206 with `access-control-allow-origin: *`, so packs hosted on Pages can be read from any site. The live viewer embedded in an iframe on another origin loads the world pack (12 range requests, no errors, no other hosts contacted). Pages files are cached for 10 minutes (`max-age=600`).
- **Poles:** Web Mercator data stops at ±85°, leaving a small white cap at each pole. Cosmetic; tint it with `globe.baseColor` later.
- **Offline:** verified. After one visit, the editor and viewer reload with the network off; the world pack is served from the service worker cache with range support.


## Phase 1 decision memo

**Map renderer: (a) canvas renderer, chosen.** `VectorImageryProvider` draws Protomaps vector tiles with protomaps-leaflet's painter (`light` flavour from `@protomaps/basemaps`) into 256 px tiles at 2× pixel ratio. Paint time 3–7 ms per tile on average, ~28 ms at worst (the target was < 50 ms), so the hidden-MapLibre option (b) and pre-rendered raster tiles are not needed. Browser fonts, so no glyphs or sprites to host. Known issues, for Phase 6:
- Place names are painted into the map tiles, so they lie flat on the ground: they read upside down when looking south and are skewed at low angles.
- Label sizes jump where tiles of different zoom levels meet.
- Fix later: draw main place names as Cesium labels instead, from the same tiles.

**Terrain: custom `TerrariumTerrainProvider`**, not `CustomHeightmapTerrainProvider`:
- The stock provider has no tile availability, and returning `undefined` from it means "retry", so loading stalled for ever.
- Ours reports availability per pack and sets `childTileMask`, so Cesium stops refining at the pack's max zoom. Ancestor tiles are resampled outside the pack.
- 129×129 samples per tile: Matterhorn 4417 m on the mesh vs 4471 m in the pack (65×65 gave 4360 m).
- Slopes are shaded by a hillshade imagery layer (Horn's method) computed from the same DEM tiles.
- Quantized-mesh is not needed.

**Heights:**
- All heights are MSL (the DEM is MSL-based). AGL points become MSL using `terrainHeight(packs, lon, lat)`, which reads the pack tile directly. (`sampleTerrainMostDetailed` can't be used: it hangs outside the pack.)
- Every displayed height = MSL × exaggeration. This matches `scene.verticalExaggeration`, which scales the globe exactly. Checked at ×2: Matterhorn ground 8837 m, heli at 4900 m MSL drawn at 9800 m.
- A point on or below the surface (AGL 0, or MSL at or under the terrain, with sea level counting as 0 m) is drawn clamped to the ground. A line at 0 m MSL over the sea would otherwise be hidden by the depth test.
- Clamped zones get their outline as a clamped line, because Cesium can't draw outlines on clamped shapes.
- Absolute heights are off by the geoid offset (tens of metres); relative positions are right.

**Occlusion:** `depthTestAgainstTerrain` on, so lines, zones and trails hide behind mountains. Labels and vehicle icons ignore depth (`disableDepthTestDistance: Infinity`) and stay readable.

**Antimeridian (Fiji):**
- Tracks are densified every 2 km on the short side of 180° (both great-circle and linear). The heli crosses twice, the ferry once; no step is longer than 2 km.
- A line lying exactly on 180° is moved 1e-6° inward, because Cesium breaks clamped lines there.
- `terrainHeight` wraps longitudes (180° used to request an out-of-range tile and threw).
- Camera limits measure longitude from the region's centre, so they work across 180°.

**Camera:** opens on an oblique view aimed at the region's centre, sized to the vertical field of view, so wide and tall iframes both frame well. The point the camera looks at is kept within the region's bounds plus 50% (the camera is moved with it), and zoom-out is capped at 3× the region size. Small regions with far-flung islands (Fiji) open quite wide; projects will store their own start view (Phase 5).

**Offline:**
- Verified end to end. After one online visit, the network was cut, the app reloaded, the Swiss pack opened from local files, and the sample project loaded and played. No HTTP requests for pack data, no failures, no errors.
- The service worker ignores query strings when matching precached pages (`?project=…&pack=…`). Before this fix those URLs failed offline.

**Embed:**
- The viewer runs in an iframe on another origin with `?project=<URL>&pack=<URL>&autoplay&exaggeration=`. The project JSON was fetched cross-origin (CORS) and played. No errors.
- `examples/embed.html` points at the live site. CI now also builds the Fiji demo pack into `dist/packs/fj/` (47 MB; not precached).

**Performance and sizes:**
- 3 vehicles + 104 annotations (134 entities) render in 2.4 s with software GL, mostly DEM reads for AGL points, which are now resolved in parallel. A real-GPU fps check is still to do: software GL in CI/containers runs at ~1.5 s/frame, so 60 fps can't be measured here.
- JS: the main shared chunk is 4.6 MB (1.24 MB gzipped, mostly protomaps + pmtiles + React); Cesium's own entry chunk is 0.8 MB.
- Cesium static assets: 7.7 MB in 343 files.
- PWA precache: 359 entries, 79.7 MB, of which the world pack is 66 MB.

**Default zooms (packs):** country packs at base z14 / terrain z12 (Switzerland 707 MB, Fiji 47 MB). World pack at z6 / z4. Big countries need lower zooms (USA 22.7 GB at z14). The region picker (Phase 4) will offer them from the dry-run estimate.

**Browser support:**
- Chrome/Edge: folder picker, and the folder is remembered between sessions.
- Firefox/Safari: multi-file picker each session (tested in Chromium via the file input).
- All: URL packs, PWA offline (Safari has its own cache limits; not yet tested).
- WebGL 2 required.

**Open items carried forward:**
- The flat-label issue above.
- Tile-seam jogs in clamped lines (seen only with software GL so far).
- A real-GPU fps check.
- Tinting the pole caps.


## Measurements (Phase 0)
Sources: Protomaps daily build 2026-12-09 (vector, z0–15), Mapterhorn planet DEM (Terrarium-encoded WebP, 512 px tiles, z0–12).

| Pack | Settings | Size | Build time |
|---|---|---|---|
| World overview | base z0–6, terrain z0–4 | 45 MB + 24 MB | 8 s |
| Switzerland (CH) | base z14, terrain z12, 20 km buffer | 440 MB + 267 MB | 46 s |
| Fiji (FJ, crosses 180°) | base z14, terrain z12 | 12 MB + 35 MB | 19 s |

Estimates only (dry run): France+Benelux 5.2 GB, New Zealand 1.2 GB, USA (contiguous) 22.7 GB, Russia 67 GB. Large countries need lower zooms.
Terrain check: Matterhorn reads 4471 m (true 4478 m); Lake Geneva 375 m (true ~372 m).


---

## 1. Repo structure

```
3d-map-tool/
├─ CLAUDE.md  PLAN.md  README.md
├─ package.json                   # npm workspaces
├─ .github/workflows/
│  ├─ deploy.yml                  # test → build → deploy to GitHub Pages
│  └─ build-pack.yml              # manual: countries input → pack as a downloadable artifact
├─ packages/
│  ├─ app/                        # Vite multi-page web app
│  │  ├─ index.html               # editor entry
│  │  ├─ viewer/index.html        # read-only viewer entry (iframe-embeddable)
│  │  ├─ vite.config.ts           # base: '/3d-map-tool/', cesium plugin, PWA plugin
│  │  ├─ public/world/            # world overview pack (small, committed or fetched in CI)
│  │  └─ src/
│  │     ├─ editor/main.tsx  viewer/main.tsx   # entry points
│  │     ├─ model/                # types.ts, schema validation, defaults
│  │     ├─ store/                # Zustand: project, clock, editor, ui, packs
│  │     ├─ packs/                # manifest, PackSource (local dir / files / URL → pmtiles Source), registry
│  │     ├─ globe/                # viewer setup, VectorImageryProvider, terrain provider, camera limits
│  │     ├─ bridge/               # store ↔ Cesium sync
│  │     ├─ clock/  vehicles/  annotations/  tools/   # tools = editing tools, picking, undo
│  │     ├─ ui/                   # shared + editor-only + viewer-only components
│  │     ├─ io/                   # JSON, IndexedDB, export, GeoJSON/KML, screenshot/video
│  │     └─ spike/                # Phase 1 test page (dev only, not deployed)
│  └─ pack-builder/               # Node CLI: countries → region pack; also used by build-pack.yml
├─ assets/
│  ├─ countries/                  # Natural Earth admin-0 outlines (public domain) + ISO codes
│  └─ style/                      # Protomaps style, fonts, sprites (all local)
├─ examples/embed.html            # test page embedding the viewer in an iframe
├─ packs/                         # GENERATED, git-ignored: locally built region packs
└─ tests/
```

Rules:
- The project JSON in the store is the source of truth; Cesium entities are derived from it.
- Cesium objects only live in `globe/`, `bridge/`, `vehicles/`, `annotations/`, `tools/`.
- Editor and viewer share everything except the UI shell. The viewer bundle must not include editing code.
- All asset URLs go through Vite's `base`, so the same build works at `/3d-map-tool/` on Pages and at `/` locally.
- Large pack files never go in git.

---

## 2. Region data (packs)

### World overview pack (ships with the app)
- Vector base map z0–5 + terrain z0–4 for the whole planet. **Each file must stay under 100 MB** (GitHub limit). I'll measure; if needed, keep only main roads, borders, places and water at low zoom.
- Natural Earth admin-0 outlines (simplified) for the region picker and pack cutting.

### Pack builder (CLI + GitHub Actions)
```
pack-builder build --countries=FR,BE,LU --name="Benelux+FR" [--base-maxzoom=14] [--dem-maxzoom=12]
pack-builder trim  --pack=packs/benelux --bbox=W,S,E,N [--base-maxzoom=12] --out=packs/benelux-mission   # Phase 5
```
1. ISO codes → country outlines → union polygon + ~20 km buffer; split at 180° when needed.
2. Size estimate from the source archive's directory (no tile downloads); warning and lower-zoom suggestion for big countries.
3. `pmtiles extract <protomaps planet build> basemap.pmtiles --region=polygon.geojson --maxzoom=N`
4. `pmtiles extract <terrarium DEM planet> terrain.pmtiles --region=... --maxzoom=M` (source URL and encoding checked when building)
5. `manifest.json`, then verify with `pmtiles show`.

`build-pack.yml` runs the same CLI from the GitHub Actions tab (input: country codes, zooms) and uploads the pack as a downloadable artifact.

### Drawing the map at run time
Packs hold vector tiles. A custom Cesium `ImageryProvider` draws each tile into a canvas in the browser with the local style. Phase 1 compares (a) a 2D-canvas renderer (Protomaps' painter) and (b) a hidden MapLibre GL JS map used as a tile renderer. Fallback: raster tiles pre-rendered by the pack builder.

### How the app gets pack data
| Where | How | Used by |
|---|---|---|
| User's disk, Chrome/Edge | `showDirectoryPicker` → handle saved in IndexedDB → `FileSource` | Editor, offline viewer |
| User's disk, other browsers | `<input type=file multiple>` → `FileSource` (re-select each session) | Editor, offline viewer |
| URL | `FetchSource` with range requests | Embedded viewer |

### Offline
- `vite-plugin-pwa` precaches the HTML/JS/CSS and all Cesium Workers/Assets/Widgets, plus the world overview pack.
- After one online visit the app installs ("Install app" in Chrome/Edge) and starts with no network.
- Region packs are read from disk, so nothing else needs caching.

### Embedding
```html
<iframe src="https://<user>.github.io/3d-map-tool/viewer/?project=https://…/project.json&pack=https://…/pack/"
        width="960" height="540" allow="fullscreen"></iframe>
```
- Project and pack URLs must allow cross-site requests if they're on a different domain. On the same GitHub Pages site, that isn't needed.
- Standalone export (Phase 5) = a zip with the viewer build, `project.json`, a trimmed pack and the snippet above, ready to push to any Pages repo.

---

## 3. Task breakdown

### Phase 0 — Scaffold, deploy, packs
| # | Task | Done when |
|---|------|-----------|
| 0.1 | Workspaces: `app` (Vite multi-page + React + TS + Zustand + Vitest + Cesium) and `pack-builder` (Node + TS) | `npm run dev` serves `/` and `/viewer/`, both showing a globe; `npm test` passes |
| 0.2 | `deploy.yml`: test → build → GitHub Pages; Vite `base` | Both pages load from `https://jony00ff00.github.io/3d-map-tool/` (Pages enabled in repo settings: source = GitHub Actions) |
| 0.3 | **Range-request check:** upload a test PMTiles file to Pages; read tiles from it with `FetchSource`, on the same site and from another domain | Partial (206) responses confirmed; cross-site behaviour noted |
| 0.4 | `model/types.ts` + `packs/manifest.ts` + sample project | Types compile; sample validates |
| 0.5 | Country outlines + ISO lookup; country set → polygon/bbox incl. 180° split; tests (FR, RU, FJ, US) | Tests pass |
| 0.6 | Pack builder: estimate, extract base map + DEM, manifest, verify | `build --countries=CH` works end to end |
| 0.7 | World overview pack under 100 MB per file; 2 test packs: **Switzerland** and **Fiji** (crosses 180°); record sizes and times | Packs built; numbers in this file |
| 0.8 | Local style assets (style JSON, fonts, sprites) | No URL in the style points outside the app |
| 0.9 | GlobeCore baseline: ion token unset, `baseLayer: false`, Cesium widgets off, Natural Earth II + world pack | DevTools shows no requests leaving the app's own origin |
| 0.10 | PWA: precache app + Cesium assets + world pack; install prompt | Installed app starts and shows the globe with the network off |

### Phase 1 — De-risk spike
| # | Task | Done when |
|---|------|-----------|
| 1.1 | `PackSource`: open the Switzerland pack from a local folder (Chrome), from files (Firefox), and from a URL | All three show the same map and terrain |
| 1.2 | **VectorImageryProvider**: compare (a) canvas renderer and (b) hidden MapLibre renderer | Pick one: < ~50 ms per tile, readable labels, no seams, smooth pan/zoom |
| 1.3 | World pack outside + region pack inside its polygon | Clean hand-off at the region edge |
| 1.4 | Terrain: `CustomHeightmapTerrainProvider` decoding Terrarium (region + world) — **done in Phase 0** | Matterhorn within a few metres of 4478 m; no cracks |
| 1.4b | Hillshade imagery layer from the DEM tiles (slope shading Cesium can't do on heightmap terrain); compare mesh at 65 vs 129 samples | Alps read as mountains at a low camera angle; fps unchanged |
| 1.5 | Heights: MSL / AGL / clamp; `scene.verticalExaggeration` 1 → 3 | AGL 0 sits on terrain at all exaggerations; MSL behaviour documented |
| 1.6 | Occlusion: `depthTestAgainstTerrain`; labels with `disableDepthTestDistance` | Geometry hides behind mountains; labels readable |
| 1.7 | **Moving vehicle**: 3 typed waypoints → `SampledPositionProperty`, orientation, `path`, `wall`; basic slider + play bound to `viewer.clock` | Smooth scrub/play; heading follows path |
| 1.8 | **Annotations**: line at altitude, arrow, extruded zone, ring, label, one time window, one vehicle-anchored label | All render in 3D; window and anchoring work |
| 1.9 | **Click to place in 3D**: `pickPosition` → lat/lon/elev; vertical drag + typed altitude; `scene.pick` selects | Placed point holds position while the camera moves |
| 1.10 | **Antimeridian**: Fiji pack, track crossing 180° | No gaps, no long-way-round track |
| 1.11 | **Offline end to end**: installed PWA, network off, open the local pack, run the spike scene | Everything works with no requests leaving the machine |
| 1.12 | **Embed**: spike scene in the viewer entry, loaded by `examples/embed.html` in an iframe on another origin, with project + pack from URLs on Pages | Plays inside the iframe; no console errors |
| 1.13 | Perf + size: 3 vehicles + ~100 annotations; bundle size; PWA precache size | 60 fps on a mid laptop; sizes recorded |
| 1.14 | Decision memo: map renderer, terrain provider, default zooms, height datum, browser support notes | Written |

**Fallbacks, not blockers:**
- Map drawing too slow → pre-rendered raster tiles.
- Custom terrain poor → quantized-mesh.
- Cross-site pack loading blocked → embedded viewers use packs on the same Pages site.

---

## 4. Later phases touched by these decisions
- **Phase 4:** region picker. Selecting countries shows the matching opened pack, or the size estimate plus how to build it (CLI command, or a link to the Actions workflow).
- **Phase 5:** viewer polish (autoplay, start view, layer toggles, responsive iframe); `pack-builder trim`; standalone viewer export (zip); `build-pack.yml`; later a `<track-viewer>` web component.
- **Out of scope for the MVP:** military symbols, KML export, video export, chase camera.
