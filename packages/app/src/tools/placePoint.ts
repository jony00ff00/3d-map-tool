import {
  CallbackProperty,
  Cartesian2,
  Cartesian3,
  Cartographic,
  Color,
  ConstantPositionProperty,
  Math as CesiumMath,
  Plane,
  IntersectionTests,
  ScreenSpaceEventHandler,
  ScreenSpaceEventType,
  Ellipsoid,
  defined,
} from 'cesium';
import type { Entity, Viewer } from 'cesium';
import type { GeoPoint } from '@3dmt/core';

export interface PlacedPoint extends GeoPoint {
  /** Terrain height (MSL) under the point. */
  ground: number;
}

export interface PlaceToolEvents {
  /** A point was placed or its height changed. */
  onPoint: (p: PlacedPoint) => void;
  /** An existing entity was clicked (id such as "vehicle:air-1" or "annotation:zone-1"). */
  onSelect: (id: string | null) => void;
}

/**
 * Click on terrain to drop a point (exact lat/lon/ground height from the depth buffer), then
 * drag the marker up or down to set its height. Heights are stored as MSL; the display is
 * multiplied by the vertical exaggeration like everything else.
 */
export class PlacePointTool {
  private handler: ScreenSpaceEventHandler;
  private marker: Entity | null = null;
  private point: PlacedPoint | null = null;
  private dragging = false;
  enabled = true;

  constructor(
    private viewer: Viewer,
    private events: PlaceToolEvents,
    /** Exact terrain height (MSL) from the packs; the depth buffer is only used for lat/lon. */
    private groundAt?: (lon: number, lat: number) => Promise<number | undefined>,
    private exaggeration = () => viewer.scene.verticalExaggeration,
  ) {
    this.handler = new ScreenSpaceEventHandler(viewer.scene.canvas);
    this.handler.setInputAction((e: { position: Cartesian2 }) => this.click(e.position), ScreenSpaceEventType.LEFT_CLICK);
    this.handler.setInputAction((e: { position: Cartesian2 }) => this.down(e.position), ScreenSpaceEventType.LEFT_DOWN);
    this.handler.setInputAction((e: { endPosition: Cartesian2 }) => this.move(e.endPosition), ScreenSpaceEventType.MOUSE_MOVE);
    this.handler.setInputAction(() => this.up(), ScreenSpaceEventType.LEFT_UP);
  }

  destroy() {
    this.handler.destroy();
    if (this.marker) this.viewer.entities.remove(this.marker);
  }

  get current(): PlacedPoint | null {
    return this.point;
  }

  /** Sets the point's height above MSL (from a typed value). */
  setAltitude(mslMetres: number) {
    if (!this.point) return;
    this.point = { ...this.point, alt: mslMetres, altRef: 'msl' };
    this.events.onPoint(this.point);
    this.viewer.scene.requestRender();
  }

  /** Picks the terrain position under a screen pixel: lon/lat and MSL ground height. */
  pickGround(pos: Cartesian2): { lon: number; lat: number; ground: number } | null {
    const scene = this.viewer.scene;
    let cart: Cartesian3 | undefined;
    if (scene.pickPositionSupported) cart = scene.pickPosition(pos);
    if (!defined(cart)) {
      const ray = this.viewer.camera.getPickRay(pos);
      cart = ray ? scene.globe.pick(ray, scene) : undefined;
    }
    if (!cart) return null;
    const c = Cartographic.fromCartesian(cart);
    return { lon: CesiumMath.toDegrees(c.longitude), lat: CesiumMath.toDegrees(c.latitude), ground: c.height / this.exaggeration() };
  }

  private click(pos: Cartesian2) {
    if (!this.enabled || this.dragging) return;
    // Everything under the cursor; vehicles win over annotations (labels can overlap icons).
    const ids = this.viewer.scene
      .drillPick(pos, 8)
      .map((p) => p?.id as Entity | undefined)
      .filter((e): e is Entity => !!e && typeof e.id === 'string');
    if (ids.some((e) => e === this.marker)) return;
    const hit = ids.find((e) => e.id.startsWith('vehicle:')) ?? ids.find((e) => e.id.startsWith('annotation:'));
    if (hit) {
      this.events.onSelect(hit.id.replace(/:outline$/, '')); // a zone's ground outline selects the zone
      return;
    }
    const g = this.pickGround(pos);
    if (!g) return;
    this.events.onSelect(null);
    void (async () => {
      const exact = (await this.groundAt?.(g.lon, g.lat)) ?? g.ground;
      const ground = Math.max(0, exact);
      this.point = { lat: g.lat, lon: g.lon, alt: ground, altRef: 'msl', ground };
      this.ensureMarker();
      this.events.onPoint(this.point);
      this.viewer.scene.requestRender();
    })();
  }

  private ensureMarker() {
    if (this.marker) return;
    const e = this.exaggeration;
    const pos = () => (this.point ? Cartesian3.fromDegrees(this.point.lon, this.point.lat, this.point.alt * e()) : undefined);
    const groundPos = () => (this.point ? Cartesian3.fromDegrees(this.point.lon, this.point.lat, this.point.ground * e()) : undefined);
    this.marker = this.viewer.entities.add({
      id: 'tool:place-point',
      position: new CallbackProperty(pos, false) as unknown as ConstantPositionProperty,
      point: { pixelSize: 14, color: Color.fromCssColorString('#00e5ff'), outlineColor: Color.BLACK, outlineWidth: 2, disableDepthTestDistance: Number.POSITIVE_INFINITY },
      polyline: {
        positions: new CallbackProperty(() => {
          const a = groundPos(), b = pos();
          return a && b ? [a, b] : [];
        }, false),
        width: 2,
        material: Color.fromCssColorString('#00e5ff'),
      },
    });
  }

  private down(pos: Cartesian2) {
    if (!this.enabled || !this.marker) return;
    const picked = this.viewer.scene.pick(pos);
    if (picked?.id !== this.marker) return;
    this.dragging = true;
    this.viewer.scene.screenSpaceCameraController.enableInputs = false;
  }

  private move(pos: Cartesian2) {
    if (!this.dragging || !this.point) return;
    const e = this.exaggeration();
    const base = Cartesian3.fromDegrees(this.point.lon, this.point.lat, this.point.ground * e);
    const up = Ellipsoid.WGS84.geodeticSurfaceNormal(base, new Cartesian3());
    // Vertical plane through the point, facing the camera as much as possible.
    const dir = this.viewer.camera.direction;
    const n = Cartesian3.subtract(dir, Cartesian3.multiplyByScalar(up, Cartesian3.dot(dir, up), new Cartesian3()), new Cartesian3());
    if (Cartesian3.magnitude(n) < 1e-6) return; // looking straight down: no usable plane
    Cartesian3.normalize(n, n);
    const plane = Plane.fromPointNormal(base, n);
    const ray = this.viewer.camera.getPickRay(pos);
    if (!ray) return;
    const hit = IntersectionTests.rayPlane(ray, plane);
    if (!hit) return;
    const offset = Cartesian3.dot(Cartesian3.subtract(hit, base, new Cartesian3()), up) / e;
    this.point = { ...this.point, alt: Math.max(this.point.ground, this.point.ground + offset), altRef: 'msl' };
    this.events.onPoint(this.point);
  }

  private up() {
    if (!this.dragging) return;
    this.dragging = false;
    this.viewer.scene.screenSpaceCameraController.enableInputs = true;
  }
}
