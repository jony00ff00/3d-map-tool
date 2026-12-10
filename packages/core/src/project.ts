/** All times are UTC epoch milliseconds. All angles in degrees. Heights in metres. */

export type AltRef = 'msl' | 'agl';

export interface GeoPoint {
  lat: number;
  lon: number;
  alt: number;
  altRef: AltRef;
}

export interface Waypoint extends GeoPoint {
  t: number;
}

export type VehicleType = 'air' | 'sea';
export type Interpolation = 'linear' | 'greatCircle';

export interface Vehicle {
  id: string;
  name: string;
  type: VehicleType;
  /** Built-in primitive name or a URL of an owned glTF model. */
  model: string;
  color: string;
  interpolation: Interpolation;
  waypoints: Waypoint[];
}

export type AnnotationKind = 'label' | 'symbol' | 'line' | 'arrow' | 'polygon' | 'ring';

export type Anchor =
  | { type: 'fixed' }
  | { type: 'vehicle'; vehicleId: string; offset: { east: number; north: number; up: number } };

export interface AnnotationStyle {
  color?: string;
  fillColor?: string;
  width?: number;
  text?: string;
  fontSize?: number;
  /** Ring radius in metres. */
  radius?: number;
  /** Extrude polygons/rings from their points' height up to this height. */
  extrudeTo?: number;
  /** milsymbol SIDC for 'symbol'. */
  sidc?: string;
}

export interface Annotation {
  id: string;
  kind: AnnotationKind;
  points: GeoPoint[];
  anchor: Anchor;
  style: AnnotationStyle;
  layerId: string;
  visibleFrom?: number;
  visibleTo?: number;
}

export interface Layer {
  id: string;
  name: string;
  visible: boolean;
}

/** [west, south, east, north]; west > east means the box crosses the 180° meridian. */
export type Bounds = [number, number, number, number];

export interface ProjectRegion {
  packId: string;
  countries: string[];
  bounds: Bounds;
}

export interface CameraView {
  lon: number;
  lat: number;
  height: number;
  heading: number;
  pitch: number;
}

export interface Project {
  schemaVersion: 1;
  id: string;
  name: string;
  region: ProjectRegion;
  timeRange: { start: number; end: number };
  vehicles: Vehicle[];
  annotations: Annotation[];
  layers: Layer[];
  view?: { camera?: CameraView; time?: number; speed?: number };
}
