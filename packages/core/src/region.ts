import type { Bounds } from './project';

type Ring = [number, number][];
type PolygonCoords = Ring[];

export interface CountryFeature {
  type: 'Feature';
  properties: { name: string; nameLong: string; iso2: string; iso3: string; continent: string };
  geometry: { type: 'Polygon'; coordinates: PolygonCoords } | { type: 'MultiPolygon'; coordinates: PolygonCoords[] };
}

export interface CountryCollection {
  type: 'FeatureCollection';
  features: CountryFeature[];
}

export type PartsMode =
  /** Every island and overseas territory. */
  | 'all'
  /** Only parts close to the country's largest landmass (drops e.g. French Guiana, Réunion, Hawaii, Alaska). */
  | 'main';

/**
 * Finds a country by ISO alpha-2 or alpha-3 code. Natural Earth lists some dependencies
 * (e.g. Australia's Indian Ocean Territories) under their sovereign's alpha-2 code, so all
 * features sharing the code are merged into one MultiPolygon, named after the largest.
 */
export function findCountry(countries: CountryCollection, code: string): CountryFeature {
  const c = code.trim().toUpperCase();
  const matches = countries.features.filter((x) => x.properties.iso2 === c || x.properties.iso3 === c);
  if (matches.length === 0) throw new Error(`unknown country code "${code}"`);
  if (matches.length === 1) return matches[0]!;
  const polys = matches.flatMap(polygonsOf);
  const largest = matches
    .map((m) => ({ m, area: polygonsOf(m).reduce((a, p) => a + ringArea(p[0]!), 0) }))
    .sort((a, b) => b.area - a.area)[0]!.m;
  return { ...largest, geometry: { type: 'MultiPolygon', coordinates: polys } };
}

function polygonsOf(f: CountryFeature): PolygonCoords[] {
  return f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
}

function ringBounds(ring: Ring): Bounds {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const [x, y] of ring) {
    if (x < w) w = x;
    if (x > e) e = x;
    if (y < s) s = y;
    if (y > n) n = y;
  }
  return [w, s, e, n];
}

/** Planar area of a ring in square degrees, scaled by cos(lat). Good enough to rank parts. */
function ringArea(ring: Ring): number {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    a += (ring[j]![0] * ring[i]![1]) - (ring[i]![0] * ring[j]![1]);
  }
  const lat = (ringBounds(ring)[1] + ringBounds(ring)[3]) / 2;
  return Math.abs(a / 2) * Math.cos((lat * Math.PI) / 180);
}

/** Great-circle distance in km. */
export function distanceKm(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const r = Math.PI / 180;
  const dLat = (lat2 - lat1) * r;
  const dLon = (lon2 - lon1) * r;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Shortest distance (km) between the vertices of two outer rings; vertex sampling is fine at 50m scale. */
function ringGapKm(a: Ring, b: Ring): number {
  let best = Infinity;
  const stepA = Math.max(1, Math.floor(a.length / 200));
  const stepB = Math.max(1, Math.floor(b.length / 200));
  for (let i = 0; i < a.length; i += stepA) {
    for (let j = 0; j < b.length; j += stepB) {
      const d = distanceKm(a[i]![0], a[i]![1], b[j]![0], b[j]![1]);
      if (d < best) best = d;
    }
  }
  return best;
}

/**
 * Polygon parts of a country. In 'main' mode, keeps the largest landmass plus every part
 * within `maxGapKm` of it (chained, so island groups stay together).
 */
export function countryParts(f: CountryFeature, mode: PartsMode = 'main', maxGapKm = 400): PolygonCoords[] {
  const polys = polygonsOf(f);
  if (mode === 'all' || polys.length === 1) return polys;
  const areas = polys.map((p) => ringArea(p[0]!));
  const mainIdx = areas.indexOf(Math.max(...areas));
  const kept = new Set([mainIdx]);
  let grew = true;
  while (grew) {
    grew = false;
    polys.forEach((p, i) => {
      if (kept.has(i)) return;
      for (const k of kept) {
        if (ringGapKm(p[0]!, polys[k]![0]!) <= maxGapKm) {
          kept.add(i);
          grew = true;
          return;
        }
      }
    });
  }
  return polys.filter((_, i) => kept.has(i));
}

/**
 * Smallest longitude span covering all intervals on the circle, found by removing the largest gap.
 * Returns [west, east]; west > east when the span crosses 180°.
 */
export function lonSpan(intervals: [number, number][]): [number, number] {
  if (intervals.length === 0) throw new Error('no intervals');
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  // Merge overlapping intervals.
  const merged: [number, number][] = [];
  for (const iv of sorted) {
    const last = merged[merged.length - 1];
    if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]);
    else merged.push([iv[0], iv[1]]);
  }
  // Gaps between consecutive merged intervals, plus the wrap-around gap.
  let bestGap = merged[0]![0] + 360 - merged[merged.length - 1]![1];
  let west = merged[0]![0];
  let east = merged[merged.length - 1]![1];
  for (let i = 1; i < merged.length; i++) {
    const gap = merged[i]![0] - merged[i - 1]![1];
    if (gap > bestGap) {
      bestGap = gap;
      west = merged[i]![0];
      east = merged[i - 1]![1];
    }
  }
  return [west, east];
}

export function crossesAntimeridian(b: Bounds): boolean {
  return b[0] > b[2];
}

export function boundsOfPolygons(polys: PolygonCoords[]): Bounds {
  let s = Infinity, n = -Infinity;
  const lons: [number, number][] = [];
  for (const p of polys) {
    const [w, ps, e, pn] = ringBounds(p[0]!);
    lons.push([w, e]);
    if (ps < s) s = ps;
    if (pn > n) n = pn;
  }
  const [w, e] = lonSpan(lons);
  return [w, s, e, n];
}

/** Grow bounds by a distance in km, keeping longitudes in [-180, 180] and latitudes within Web Mercator. */
export function padBounds(b: Bounds, km: number): Bounds {
  const dLat = km / 111.32;
  const s = Math.max(-85.05, b[1] - dLat);
  const n = Math.min(85.05, b[3] + dLat);
  const maxAbsLat = Math.min(85, Math.max(Math.abs(b[1]), Math.abs(b[3])));
  const dLon = km / (111.32 * Math.cos((maxAbsLat * Math.PI) / 180));
  const width = crossesAntimeridian(b) ? b[2] + 360 - b[0] : b[2] - b[0];
  if (width + 2 * dLon >= 360) return [-180, s, 180, n];
  const wrap = (x: number) => (x > 180 ? x - 360 : x < -180 ? x + 360 : x);
  return [wrap(b[0] - dLon), s, wrap(b[2] + dLon), n];
}

/** Split a bounds that crosses 180° into two plain boxes. */
export function splitBounds(b: Bounds): Bounds[] {
  return crossesAntimeridian(b) ? [[b[0], b[1], 180, b[3]], [-180, b[1], b[2], b[3]]] : [b];
}

export interface Region {
  countries: CountryFeature[];
  polygons: PolygonCoords[];
  bounds: Bounds;
}

export function resolveRegion(
  all: CountryCollection,
  codes: string[],
  mode: PartsMode = 'main',
): Region {
  const countries = codes.map((c) => findCountry(all, c));
  const polygons = countries.flatMap((c) => countryParts(c, mode));
  return { countries, polygons, bounds: boundsOfPolygons(polygons) };
}
