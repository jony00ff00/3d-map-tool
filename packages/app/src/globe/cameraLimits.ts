import { Cartesian3, Cartographic, Ellipsoid, IntersectionTests, Math as CesiumMath, Ray } from 'cesium';
import type { Viewer } from 'cesium';
import type { Bounds } from '@3dmt/core';

/**
 * Keeps the camera over the region: the ground point it looks at (or, looking above the horizon,
 * the point under it) is held inside the region's bounds grown by `marginFraction` of their size, and zoom-out is capped to a few times the region's
 * size. Returns a function that removes the limits.
 */
export function limitCameraToBounds(viewer: Viewer, b: Bounds, marginFraction = 0.5): () => void {
  const [w0, s0, e0, n0] = b;
  const crosses = w0 > e0;
  const width = crosses ? e0 + 360 - w0 : e0 - w0;
  const height = n0 - s0;
  const w = w0 - width * marginFraction;
  const e = w0 + width * (1 + marginFraction); // continuous (may exceed 180)
  const s = Math.max(-85, s0 - height * marginFraction);
  const n = Math.min(85, n0 + height * marginFraction);
  const ctrl = viewer.scene.screenSpaceCameraController;
  const spanKm = Math.max(width * 111 * Math.cos(((s0 + n0) / 2) * (Math.PI / 180)), height * 111);
  const before = { max: ctrl.maximumZoomDistance, min: ctrl.minimumZoomDistance };
  ctrl.maximumZoomDistance = Math.max(300_000, spanKm * 1000 * 3);
  ctrl.minimumZoomDistance = 30;

  const ray = new Ray();
  const hit = new Cartographic();
  const off = viewer.scene.preUpdate.addEventListener(() => {
    const cam = viewer.camera;
    const c = cam.positionCartographic;
    ray.origin = cam.positionWC;
    ray.direction = cam.directionWC;
    const t = IntersectionTests.rayEllipsoid(ray, Ellipsoid.WGS84);
    const focus = t ? Cartographic.fromCartesian(Ray.getPoint(ray, t.start), Ellipsoid.WGS84, hit) : c;
    let lon = CesiumMath.toDegrees(focus.longitude);
    const lat = CesiumMath.toDegrees(focus.latitude);
    // Express lon relative to the region's centre (−180..180], so a camera west of the region
    // snaps to the west edge, not the east one.
    const mid = (w + e) / 2;
    lon = mid + ((((lon - mid) % 360) + 540) % 360) - 180;
    const dLon = Math.min(Math.max(lon, w), e) - lon;
    const dLat = Math.min(Math.max(lat, s), n) - lat;
    if (Math.abs(dLon) < 1e-9 && Math.abs(dLat) < 1e-9) return;
    // Move the camera by the same amount, keeping its height and orientation.
    const camLat = Math.min(89, Math.max(-89, CesiumMath.toDegrees(c.latitude) + dLat));
    cam.setView({
      destination: Cartesian3.fromDegrees(CesiumMath.toDegrees(c.longitude) + dLon, camLat, c.height),
      orientation: { heading: cam.heading, pitch: cam.pitch, roll: cam.roll },
    });
  });
  return () => {
    off();
    ctrl.maximumZoomDistance = before.max;
    ctrl.minimumZoomDistance = before.min;
  };
}
