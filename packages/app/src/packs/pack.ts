import { FetchSource, PMTiles } from 'pmtiles';
import type { Source } from 'pmtiles';
import { validateManifest } from '@3dmt/core';
import type { PackManifest } from '@3dmt/core';

/** An opened region (or world) pack: its manifest and readers for its two archives. */
export interface Pack {
  manifest: PackManifest;
  basemap: PMTiles;
  terrain: PMTiles;
  /** Where the pack came from, for display. */
  origin: string;
}

/** Opens a pack served over HTTP (same site or a host allowing cross-site range requests). */
export async function openPackFromUrl(baseUrl: string): Promise<Pack> {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  const res = await fetch(`${base}manifest.json`);
  if (!res.ok) throw new Error(`could not load pack manifest at ${base}manifest.json (${res.status})`);
  const manifest = validateManifest(await res.json());
  const src = (file: string): Source => new FetchSource(new URL(file, new URL(base, location.href)).href);
  return {
    manifest,
    basemap: new PMTiles(src(manifest.basemap.file)),
    terrain: new PMTiles(src(manifest.terrain.file)),
    origin: base,
  };
}
