import { Cartesian3, Math as CesiumMath } from 'cesium';
import type { Viewer } from 'cesium';
import type { Bounds } from '@3dmt/core';

export function centerOf(b: Bounds): [number, number] {
  const [w, s, e, n] = b;
  const lon = w > e ? (((w + e + 360) / 2 + 180) % 360) - 180 : (w + e) / 2;
  return [lon, (s + n) / 2];
}

/** Oblique view of a region from the south. */
export function flyToBounds(viewer: Viewer, b: Bounds, duration = 0) {
  const [lon, lat] = centerOf(b);
  const latSpan = b[3] - b[1];
  const height = Math.max(60_000, latSpan * 111_000 * 0.9);
  const destination = Cartesian3.fromDegrees(lon, lat - latSpan * 0.6, height);
  const orientation = { heading: 0, pitch: CesiumMath.toRadians(-35), roll: 0 };
  if (duration) viewer.camera.flyTo({ destination, orientation, duration });
  else viewer.camera.setView({ destination, orientation });
}
