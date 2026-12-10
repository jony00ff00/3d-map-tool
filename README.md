# 3D Map Tool

Plot planes and ships moving over a 3D map, add annotations in 3D, scrub through time. Runs in the browser from GitHub Pages and works offline once loaded. See [CLAUDE.md](CLAUDE.md) for the brief and [PLAN.md](PLAN.md) for the plan.

## Development

Needs Node 22+ and the [`pmtiles`](https://github.com/protomaps/go-pmtiles) CLI (`go install github.com/protomaps/go-pmtiles@latest`, installed as `go-pmtiles`; link or rename it to `pmtiles`, or set `PMTILES_BIN`).

```bash
npm install
npm run pack -- world                  # world overview pack → packages/app/public/world (once)
npm run pack -- build --countries=CH   # region pack → packs/ch
npm run dev                            # http://localhost:5173/3d-map-tool/?pack=/3d-map-tool/packs/ch/
npm test
```

Behind an HTTPS proxy, run the pack builder with `NODE_USE_ENV_PROXY=1`.

### Pack builder

```bash
npm run pack -- build --countries=FR,BE,LU --dry-run     # size estimate only
npm run pack -- build --countries=US --base-maxzoom=12 --dem-maxzoom=10
npm run pack -- --help
```

A pack is a folder with `manifest.json`, `basemap.pmtiles` (vector map), `terrain.pmtiles` (elevation) and `outline.geojson`.

## Viewer and embedding

The read-only viewer is at `/3d-map-tool/viewer/` and takes URL parameters:

| Parameter | Meaning |
|---|---|
| `project=` | URL of a project JSON (served with `Access-Control-Allow-Origin` if on another site), or a bundled sample: `sample`, `fiji` |
| `pack=` | URL of a region pack folder (the host must allow range requests; GitHub Pages does) |
| `autoplay` | start playing |
| `exaggeration=` | vertical exaggeration, e.g. `2` |

Embed it with an `<iframe>`; see [examples/embed.html](examples/embed.html). The live demo uses the Fiji pack that CI publishes at `https://jony00ff00.github.io/3d-map-tool/packs/fj/`.

The editor (`/3d-map-tool/`) takes `?pack=` and `?project=` the same way; add `?debug` to expose Cesium objects on `window` for testing.

## Data

- Base map © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, via [Protomaps](https://protomaps.com) daily builds
- Terrain © [Mapterhorn](https://mapterhorn.com/attribution)
- Country outlines: [Natural Earth](https://www.naturalearthdata.com) (public domain)
