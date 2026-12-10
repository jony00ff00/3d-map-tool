import { BoundingSphere, HeadingPitchRange, Math as CesiumMath, Matrix4, PerspectiveFrustum, Rectangle } from 'cesium';
import type { Viewer } from 'cesium';
import type { Bounds } from '@3dmt/core';

export function centerOf(b: Bounds): [number, number] {
  const [w, s, e, n] = b;
  const lon = w > e ? (((w + e + 360) / 2 + 180) % 360) - 180 : (w + e) / 2;
  return [lon, (s + n) / 2];
}

/**
 * Oblique view of a region from the south, aimed at its centre: the region's bounding sphere
 * is fitted to the vertical field of view (so it frames well in wide and tall iframes alike).
 */
export function flyToBounds(viewer: Viewer, b: Bounds, duration = 0) {
  const [w, s, e, n] = b;
  const rect = Rectangle.fromDegrees(w, s, e, n); // w > e crosses 180°, which Rectangle supports
  const sphere = BoundingSphere.fromRectangle3D(rect);
  const f = viewer.camera.frustum;
  const fovy = f instanceof PerspectiveFrustum && f.fovy ? f.fovy : CesiumMath.toRadians(60);
  const range = Math.max(40_000, (sphere.radius / Math.sin(fovy / 2)) * 0.85);
  const offset = new HeadingPitchRange(0, CesiumMath.toRadians(-40), range);
  if (duration) {
    viewer.camera.flyToBoundingSphere(new BoundingSphere(sphere.center, 1), { offset, duration });
  } else {
    viewer.camera.lookAt(sphere.center, offset);
    viewer.camera.lookAtTransform(Matrix4.IDENTITY); // release, so the user can move freely
  }
}
