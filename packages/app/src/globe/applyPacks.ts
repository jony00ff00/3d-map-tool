import { ImageryLayer } from 'cesium';
import type { Viewer } from 'cesium';
import type { Pack } from '../packs/pack';
import { createTerrariumTerrain } from './terrariumTerrain';
import { VectorImageryProvider, asImageryProvider } from './vectorImagery';
import { showAttribution } from './attribution';
import { HillshadeImageryProvider, asProvider } from './hillshade';

/**
 * Points the globe at a set of packs (region first, world last): terrain from all of them,
 * and one map layer each, world at the bottom.
 */
export function applyPacks(viewer: Viewer, packs: Pack[]): VectorImageryProvider[] {
  const mesh = Number(new URLSearchParams(location.search).get('mesh')) || undefined; // debug: 65 or 129
  viewer.terrainProvider = createTerrariumTerrain(packs, mesh);
  showAttribution(viewer, packs);
  const layers = viewer.imageryLayers;
  layers.removeAll();
  const providers: VectorImageryProvider[] = [];
  for (const pack of [...packs].reverse()) {
    const isWorld = pack.manifest.id === 'world';
    const p = new VectorImageryProvider(pack, { background: isWorld, maximumLevel: isWorld ? 8 : 18 });
    providers.push(p);
    layers.add(new ImageryLayer(asImageryProvider(p)));
  }
  // Slope shading on top: Cesium cannot light heightmap terrain without vertex normals.
  layers.add(new ImageryLayer(asProvider(new HillshadeImageryProvider(packs))));
  return providers;
}
