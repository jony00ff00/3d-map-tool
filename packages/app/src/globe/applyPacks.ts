import { ImageryLayer } from 'cesium';
import type { Viewer } from 'cesium';
import type { Pack } from '../packs/pack';
import { createTerrariumTerrain } from './terrariumTerrain';
import { VectorImageryProvider, asImageryProvider } from './vectorImagery';
import { showAttribution } from './attribution';

/**
 * Points the globe at a set of packs (region first, world last): terrain from all of them,
 * and one map layer each, world at the bottom.
 */
export function applyPacks(viewer: Viewer, packs: Pack[]): VectorImageryProvider[] {
  viewer.terrainProvider = createTerrariumTerrain(packs);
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
  return providers;
}
