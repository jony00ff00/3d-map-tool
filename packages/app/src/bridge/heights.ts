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

/** A point sitting on the ground: AGL with zero height. Drawn clamped to Cesium's terrain. */
export const isOnGround = (p: GeoPoint) => p.altRef === 'agl' && p.alt === 0;
