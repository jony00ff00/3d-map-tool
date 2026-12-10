import type { Interpolation } from './project';

export interface TrackSample {
  t: number;
  lat: number;
  lon: number;
  /** Height above mean sea level, metres. */
  alt: number;
}

const R = Math.PI / 180;
const EARTH_KM = 6371.0088;

type Vec = [number, number, number];
const toVec = (lat: number, lon: number): Vec => [Math.cos(lat * R) * Math.cos(lon * R), Math.cos(lat * R) * Math.sin(lon * R), Math.sin(lat * R)];
const fromVec = ([x, y, z]: Vec): [number, number] => [Math.atan2(z, Math.hypot(x, y)) / R, Math.atan2(y, x) / R];

/** Angular distance in radians between two points. */
export function angularDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const a = toVec(lat1, lon1), b = toVec(lat2, lon2);
  const cross: Vec = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  return Math.atan2(Math.hypot(...cross), a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
}

export function distanceKmBetween(lat1: number, lon1: number, lat2: number, lon2: number): number {
  return angularDistance(lat1, lon1, lat2, lon2) * EARTH_KM;
}

/** Point a fraction f along the great circle from 1 to 2. */
export function greatCirclePoint(lat1: number, lon1: number, lat2: number, lon2: number, f: number): [number, number] {
  const d = angularDistance(lat1, lon1, lat2, lon2);
  if (d < 1e-12) return [lat1, lon1];
  const a = toVec(lat1, lon1), b = toVec(lat2, lon2);
  const s1 = Math.sin((1 - f) * d) / Math.sin(d), s2 = Math.sin(f * d) / Math.sin(d);
  return fromVec([a[0] * s1 + b[0] * s2, a[1] * s1 + b[1] * s2, a[2] * s1 + b[2] * s2]);
}

/** Straight line in lat/lon (rhumb-like), taking the short way across 180°. */
export function linearPoint(lat1: number, lon1: number, lat2: number, lon2: number, f: number): [number, number] {
  let dLon = lon2 - lon1;
  if (dLon > 180) dLon -= 360;
  if (dLon < -180) dLon += 360;
  let lon = lon1 + dLon * f;
  if (lon > 180) lon -= 360;
  if (lon < -180) lon += 360;
  return [lat1 + (lat2 - lat1) * f, lon];
}

/**
 * Densifies waypoints (already in MSL metres) into samples no more than `maxStepKm` apart,
 * so straight segments drawn between samples stay close to the curved path. Time and
 * altitude are linear along each leg.
 */
export function sampleTrack(
  waypoints: TrackSample[],
  interpolation: Interpolation,
  maxStepKm = 2,
): TrackSample[] {
  if (waypoints.length < 2) return waypoints.map((w) => ({ ...w }));
  const point = interpolation === 'greatCircle' ? greatCirclePoint : linearPoint;
  const out: TrackSample[] = [{ ...waypoints[0]! }];
  for (let i = 1; i < waypoints.length; i++) {
    const a = waypoints[i - 1]!, b = waypoints[i]!;
    const steps = Math.max(1, Math.ceil(distanceKmBetween(a.lat, a.lon, b.lat, b.lon) / maxStepKm));
    for (let k = 1; k <= steps; k++) {
      const f = k / steps;
      const [lat, lon] = point(a.lat, a.lon, b.lat, b.lon, f);
      out.push({ t: a.t + (b.t - a.t) * f, lat, lon, alt: a.alt + (b.alt - a.alt) * f });
    }
  }
  return out;
}

/** Position along samples at time t (clamped to the track's start and end). */
export function positionAt(samples: TrackSample[], t: number): TrackSample | undefined {
  if (!samples.length) return undefined;
  if (t <= samples[0]!.t) return samples[0];
  const last = samples[samples.length - 1]!;
  if (t >= last.t) return last;
  let lo = 0, hi = samples.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (samples[mid]!.t <= t) lo = mid;
    else hi = mid;
  }
  const a = samples[lo]!, b = samples[hi]!;
  const f = (t - a.t) / (b.t - a.t);
  const [lat, lon] = linearPoint(a.lat, a.lon, b.lat, b.lon, f);
  return { t, lat, lon, alt: a.alt + (b.alt - a.alt) * f };
}
