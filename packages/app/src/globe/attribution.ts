import { Credit } from 'cesium';
import type { Viewer } from 'cesium';
import type { Pack } from '../packs/pack';

/** Shows each pack's data attribution permanently on screen (required by OSM's licence). */
const shown = new WeakMap<Viewer, Set<string>>();

export function showAttribution(viewer: Viewer, packs: Pack[]) {
  const seen = shown.get(viewer) ?? new Set<string>();
  shown.set(viewer, seen);
  for (const p of packs) {
    for (const a of p.manifest.attribution) {
      if (seen.has(a)) continue;
      seen.add(a);
      viewer.creditDisplay.addStaticCredit(new Credit(a.replace(/ \(https?:[^)]+\)/g, ''), true));
    }
  }
}
