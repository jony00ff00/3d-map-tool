import { buffer, bboxClip, simplify, featureCollection, multiPolygon, union, polygon } from '@turf/turf';
import type { Feature, MultiPolygon, Polygon, Position } from 'geojson';
import { boundsOfPolygons, crossesAntimeridian, padBounds } from '@3dmt/core';
import type { Bounds, Region } from '@3dmt/core';

type PolyCoords = Position[][];

const mapCoords = (p: PolyCoords, f: (lon: number) => number): PolyCoords =>
  p.map((ring) => ring.map(([x, y]) => [f(x!), y!]));

function polysOf(f: Feature<Polygon | MultiPolygon>): PolyCoords[] {
  return f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
}

function clipTo(p: PolyCoords, box: [number, number, number, number]): PolyCoords[] {
  const g = bboxClip(polygon(p), box).geometry as Polygon | MultiPolygon;
  const out: PolyCoords[] = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  return out.filter((c) => c.length > 0 && c[0]!.length >= 4);
}

/**
 * Builds the area a pack is cut to: the region's polygons grown by `bufferKm` (so coasts,
 * border areas and nearby sea stay on the map), simplified, and kept within Web Mercator.
 *
 * A region crossing 180° is first moved into one continuous longitude range (e.g. 177°…182°),
 * because buffering polygons that touch ±180° otherwise wraps them round the whole globe.
 * The result is split back at 180°.
 */
export function packOutline(region: Region, bufferKm: number): { outline: Feature<MultiPolygon>; bounds: Bounds } {
  const rawBounds = boundsOfPolygons(region.polygons as never);
  const shifted = crossesAntimeridian(rawBounds);
  // In the shifted frame, longitudes run from bounds.west to bounds.east + 360.
  const toFrame = (x: number) => (shifted && x < rawBounds[0] - 1 ? x + 360 : x);

  const grown: Feature<Polygon | MultiPolygon>[] = [];
  for (const coords of region.polygons) {
    const b = buffer(polygon(mapCoords(coords, toFrame)), bufferKm, { units: 'kilometers', steps: 4 });
    if (!b) continue;
    // buffer() returns longitudes wrapped to ±180°; move them back into the continuous frame.
    const g = b as Feature<Polygon | MultiPolygon>;
    for (const q of polysOf(g)) grown.push(polygon(mapCoords(q, toFrame)));
  }
  let merged: Feature<Polygon | MultiPolygon> | null =
    grown.length > 1 ? union(featureCollection(grown)) : (grown[0] ?? null);
  if (!merged) throw new Error('region has no area');
  merged = simplify(merged, { tolerance: 0.01, highQuality: false });

  const parts: PolyCoords[] = [];
  for (const p of polysOf(merged)) {
    parts.push(...clipTo(p, [-180, -85.05, 180, 85.05]));
    if (shifted) {
      for (const q of clipTo(p, [180, -85.05, 540, 85.05])) parts.push(mapCoords(q, (x) => x - 360));
    }
  }
  return { outline: multiPolygon(parts), bounds: padBounds(rawBounds, bufferKm) };
}
