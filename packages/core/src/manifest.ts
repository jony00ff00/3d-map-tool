import type { Bounds } from './project';

export const PACK_FORMAT_VERSION = 1;

export interface PackManifest {
  format: typeof PACK_FORMAT_VERSION;
  id: string;
  name: string;
  /** ISO 3166-1 alpha-2 codes; empty for the world overview pack. */
  countries: string[];
  bounds: Bounds;
  /** File name of the GeoJSON outline the pack was cut to, if any. */
  outline?: string;
  basemap: { file: string; maxZoom: number; source: string; sourceDate?: string };
  terrain: { file: string; maxZoom: number; encoding: 'terrarium'; tileFormat: 'webp' | 'png'; source: string };
  attribution: string[];
  sizeBytes: number;
  builtAt: string;
}

export function validateManifest(value: unknown): PackManifest {
  const m = value as Partial<PackManifest>;
  const problems: string[] = [];
  if (!m || typeof m !== 'object') throw new Error('manifest is not an object');
  if (m.format !== PACK_FORMAT_VERSION) problems.push(`unsupported format ${String(m.format)}`);
  if (typeof m.id !== 'string' || !m.id) problems.push('missing id');
  if (!Array.isArray(m.bounds) || m.bounds.length !== 4) problems.push('bad bounds');
  if (!m.basemap?.file) problems.push('missing basemap file');
  if (!m.terrain?.file) problems.push('missing terrain file');
  if (problems.length) throw new Error(`invalid pack manifest: ${problems.join(', ')}`);
  return m as PackManifest;
}
