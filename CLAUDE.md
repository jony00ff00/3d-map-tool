# 3D Track & Annotation Viewer — Project Brief

## Goal
A browser app that shows 1–3 vehicles (planes and/or ships) moving over a 3D map of a user-chosen region (one to about four countries, anywhere in the world), with user-placed 3D annotations and a time slider to scrub through time. Hosted on **GitHub Pages**, works **offline** once loaded, and the output (a read-only 3D viewer of a project) can be **embedded standalone in any webpage**.

## Hard constraints
- **Static web app only.** Deployed to GitHub Pages; also runs from any static host. No backend, no map server, no desktop shell.
- **Works with no internet** after the first visit: the app is an installable PWA (service worker caches the app and all Cesium assets). Map data comes from region packs opened from the user's disk.
- **No online services** at run time (no Cesium ion, no Bing, no tile APIs). CesiumJS only, the open-source library.
- **Region is chosen by the user, any country.** Map data comes as **region packs**, built once while online.
- **No live feeds.** All coordinates are entered by hand or by clicking in the app.
- **Annotations are created and edited inside the app, in 3D space** (lat/lon/alt), not just on the ground.
- **Drawn street/road base map** (OpenStreetMap data via Protomaps), not satellite.
- Small scale: max 3 vehicles at once, regional extent → no perf heroics.
- Primary browsers: **Chrome / Edge** (File System Access API). Firefox / Safari supported with reduced pack handling.

## Decided stack
- Vite (multi-page: editor + viewer) + TypeScript, React + Zustand
- **CesiumJS** for globe, terrain, camera, time, entities, picking. React talks to Cesium through a thin imperative bridge (not resium).
- Cesium assets bundled locally (`vite-plugin-cesium` or copy step + `CESIUM_BASE_URL`), with Vite `base` set for the Pages sub-path
- **PWA:** `vite-plugin-pwa` (Workbox) precaches the app shell + Cesium assets. Packs are never precached.
- **PMTiles** read through one source abstraction: `FileSource` for packs on the user's disk, `FetchSource` (HTTP range requests) for packs hosted next to an embedded viewer
- **Base map:** vector PMTiles drawn into map images in the browser by a custom Cesium `ImageryProvider`. Fallback: the pack builder pre-renders raster tiles.
- **World overview pack** shipped with the app (small, low zoom) + Natural Earth country outlines for the region picker
- **Terrain:** Terrarium-encoded DEM PMTiles read by `CustomHeightmapTerrainProvider`. Fallback: quantized-mesh tiles.
- **CI:** GitHub Actions: test + build + deploy to Pages; a manual "build region pack" workflow
- Optional: milsymbol (MIL-STD-2525 / APP-6 symbols → billboards)
- Persistence: IndexedDB autosave + JSON project files

## Region packs
```
<pack-id>/
  manifest.json      # { id, name, countries[], bbox, polygon, baseMaxZoom, demMaxZoom, sources, attribution, builtAt }
  basemap.pmtiles    # vector, cut to the country outlines (or to a project's extent when trimmed)
  terrain.pmtiles    # Terrarium DEM
```
- **Built** by the `pack-builder` CLI or the manual GitHub Actions workflow (input: country codes → pack ready to download). Uses `pmtiles extract` from public planet files, cut to the country outlines. Size estimate before download; lower max zoom offered for big countries; countries crossing the 180° meridian handled.
- **Opened in the editor from the user's disk:** "Open pack folder" (`showDirectoryPicker`, handle remembered in IndexedDB on Chrome/Edge) or a multi-file picker (all browsers).
- **Hosted** only for embedded viewers: a trimmed pack next to the viewer, on GitHub Pages (max 100 MB per file, about 1 GB per site) or any static host that allows range requests and cross-site requests (e.g. Cloudflare R2).

## Data model (all times UTC epoch ms)
```ts
Project   { id, name, region: { packId, countries[], bounds }, timeRange,
            vehicles[], annotations[], layers[], view?: { camera, time, speed } }
Vehicle   { id, name, type: 'air'|'sea', model, color,
            interpolation: 'linear'|'greatCircle',
            waypoints: { t, lat, lon, alt, altRef: 'msl'|'agl' }[] }
Annotation{ id, kind: 'label'|'symbol'|'line'|'arrow'|'polygon'|'ring',
            points: { lat, lon, alt, altRef }[],
            anchor: { type: 'fixed' } | { type: 'vehicle', vehicleId, offset },
            style, layerId, visibleFrom?, visibleTo? }
```
Heights: the DEM is MSL-based, so Cesium heights are treated as MSL throughout. `agl` points use `HeightReference.RELATIVE_TO_GROUND`.

## Apps (two Vite entry points, shared code)
- **Editor** (`/`): full app: region picker, packs, editing, timeline, save/load, export.
- **Viewer** (`/viewer/`): read-only: camera, timeline, layer toggles. Loads `?project=<url>&pack=<url>` (embed with an `<iframe>`), or a project + pack opened from disk. Later: `<track-viewer>` web component.

## Modules
1. **Packs** — manifest, pack sources (local folder / files / URL), pack registry, world overview, `pack-builder` CLI + Actions workflow
2. **GlobeCore** — Viewer (ion off, default widgets off), vector imagery provider, terrain provider, camera limits to region, vertical exaggeration, lighting
3. **Clock** — bridge between Zustand and `viewer.clock`: current time, play/pause, speed (1×–1000×), loop
4. **VehicleRenderer** — waypoints → `SampledPositionProperty` (great-circle densified with `EllipsoidGeodesic`), `VelocityOrientationProperty`, glTF model or primitive, `path` trail, `wall` altitude curtain
5. **AnnotationRenderer** — kind → entity (label, billboard, polyline, arrow, polygon, ellipse), `availability` for time windows, `CallbackProperty` for vehicle-anchored follow
6. **Editor** — tool modes (select / place point / draw line / polygon / add waypoint), `scene.pick` / `pickPosition`, altitude drag along the local vertical, snap to ground/sea, undo/redo
7. **UI** — region picker (countries on a world map → matching pack, or size estimate + build instructions), custom React timeline bound to `viewer.clock` with waypoint & annotation-window ticks, layer panel, properties panel, waypoint table, coordinate form (decimal + DMS)
8. **Viewer app** — read-only UI, URL parameters, iframe-friendly layout (no page scroll, responsive, optional autoplay)
9. **IO** — save/load JSON, **standalone viewer export** (zip: viewer build + project.json + trimmed pack + embed snippet), GeoJSON export, KML export, screenshot, video export (MediaRecorder)

## Phases
0. Scaffold (editor + viewer entries, PWA, Pages deploy), pack builder CLI, world overview pack, 2 test packs (one small country, one crossing 180°)
1. **De-risk spike** — vector map drawn into Cesium at run time, packs from local disk and from URL, terrain, heights, one moving vehicle, one of each annotation type, click-to-place in 3D, offline after first load, embedded in a test page
2. Vehicles + clock + slider
3. Annotation rendering from JSON
4. In-app editing (click placement, altitude, forms, undo) + region picker
5. Persistence, viewer app polish, standalone viewer export + pack trimming, Actions pack-builder workflow
6. Polish — camera modes (free / follow via `trackedEntity` / chase), styling, shortcuts

## Known risks
- **Drawing the vector map at run time** inside Cesium: speed and label quality are unproven. Fallback: pre-rendered raster tiles in the pack builder.
- **Pack size:** a dense or large country at max zoom 14 can be several GB. Fine on disk; too big for GitHub Pages, so embedded viewers use trimmed packs.
- **Trimming packs** (cutting a pack down to a project's extent for export) needs a PMTiles writer. Do it in the CLI/Actions first; in-browser later if feasible.
- **Browser differences:** remembered folder access exists only in Chrome/Edge; other browsers re-open packs each session or copy them into browser storage (quota limits).
- **Cesium + PWA:** many asset files and a large precache; set Workbox size limits, test the offline start.
- **GitHub Pages range requests + cross-site requests:** expected to work; verify in Phase 0 with a real PMTiles file.
- **Antimeridian and polar regions:** split bounding boxes across 180°; Web Mercator tiles stop at ±85° latitude.
- Terrain from static files: `CustomHeightmapTerrainProvider` is less battle-tested than quantized-mesh; check seams, sampling and speed
- Height datum: MSL DEM treated as Cesium height → absolute heights off by the geoid offset (tens of metres); relative positions correct. Documented.
- Vertical exaggeration must apply to vehicles/annotations as well as terrain; verify `scene.verticalExaggeration` on entities
- 3D model licensing — use owned models or primitives
- Data licences: OSM (ODbL) attribution in-app, in the viewer, and in exports/screenshots; terrain source attribution

## Definition of done (MVP)
Build a region pack while online. Then, with no internet, in the installed app: open the pack, enter or click 3 vehicle tracks, add a time-windowed label, line and zone in 3D, scrub/play the timeline with everything moving correctly, save and reopen the project. Export a standalone viewer, publish it to a GitHub Pages site, and see it play inside an `<iframe>` on another page.
