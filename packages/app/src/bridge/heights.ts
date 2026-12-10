import type { GeoPoint } from '@3dmt/core';
import type { Pack } from '../packs/pack';
import { terrainHeight } from '../globe/terrariumTerrain';

/**
 * Height above mean sea level for a point: MSL points as given; AGL points add the terrain
 * height read from the packs (0 over sea or outside every pack).
 */
export async function toMsl(p: GeoPoint, packs: Pack[]): Promise<number> {
  if (p.altRef === 'msl') return p.alt;
  const ground = (await terrainHeight(packs, p.lon, p.lat)) ?? 0;
  return Math.max(0, ground) + p.alt;
}

/**
 * A point's MSL height and whether it is on or below the surface (AGL zero, or an MSL height at
 * or under the terrain, sea level counting as 0 m), from one terrain read. On-ground points are
 * drawn clamped: a line at 0 m MSL over the sea would otherwise sit exactly on the surface and be
 * hidden by the depth test against terrain.
 */
export async function resolvePoint(p: GeoPoint, packs: Pack[], toleranceM = 1): Promise<{ msl: number; onGround: boolean }> {
  if (p.altRef === 'msl' && p.alt > 9000) return { msl: p.alt, onGround: false }; // above any terrain
  const ground = Math.max(0, (await terrainHeight(packs, p.lon, p.lat)) ?? 0);
  if (p.altRef === 'agl') return { msl: ground + p.alt, onGround: p.alt <= 0 };
  return { msl: p.alt, onGround: p.alt <= ground + toleranceM };
}
