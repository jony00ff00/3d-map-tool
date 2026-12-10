import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PACK_FORMAT_VERSION, resolveRegion } from '@3dmt/core';
import type { Bounds, CountryCollection, PackManifest, PartsMode } from '@3dmt/core';
import { packOutline } from './outline.ts';
import { extract } from './pmtiles.ts';
import { BASEMAP_ATTRIBUTION, DEM_SOURCE, latestProtomapsBuild } from './sources.ts';

const COUNTRIES = resolve(import.meta.dirname, '../../../assets/countries/countries-50m.geojson');

export interface BuildOptions {
  countries: string[];
  id?: string;
  name?: string;
  parts: PartsMode;
  bufferKm: number;
  baseMaxZoom: number;
  demMaxZoom: number;
  outDir: string;
  dryRun: boolean;
  log: (msg: string) => void;
}

export interface BuildReport {
  manifest: PackManifest;
  dir: string;
  estimate: { basemapBytes: number; terrainBytes: number };
}

const mb = (b: number) => `${(b / 1e6).toFixed(0)} MB`;

export async function buildPack(o: BuildOptions): Promise<BuildReport> {
  const all: CountryCollection = JSON.parse(readFileSync(COUNTRIES, 'utf8'));
  const region = resolveRegion(all, o.countries, o.parts);
  const id = o.id ?? o.countries.map((c) => c.toLowerCase()).join('-');
  const name = o.name ?? region.countries.map((c) => c.properties.name).join(', ');
  const dir = resolve(o.outDir, id);
  const tmp = `${dir}.partial`;
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });

  const { outline, bounds } = packOutline(region, o.bufferKm);
  const outlineFile = join(tmp, 'outline.geojson');
  writeFileSync(outlineFile, JSON.stringify(outline));
  o.log(`region: ${name}; bounds ${bounds.map((x) => x.toFixed(2)).join(', ')}${bounds[0] > bounds[2] ? ' (crosses 180°)' : ''}`);

  const base = await latestProtomapsBuild();
  const demMaxZoom = Math.min(o.demMaxZoom, DEM_SOURCE.maxZoom);
  const baseArgs = { input: base.url, output: join(tmp, 'basemap.pmtiles'), maxZoom: o.baseMaxZoom, region: outlineFile };
  const demArgs = { input: DEM_SOURCE.url, output: join(tmp, 'terrain.pmtiles'), maxZoom: demMaxZoom, region: outlineFile };

  o.log(`estimating (base map z0–${o.baseMaxZoom} from Protomaps ${base.date}, terrain z0–${demMaxZoom}) …`);
  const [eb, ed] = await Promise.all([extract({ ...baseArgs, dryRun: true }), extract({ ...demArgs, dryRun: true })]);
  o.log(`estimate: base map ${mb(eb.archiveBytes)} (${eb.tiles} tiles), terrain ${mb(ed.archiveBytes)} (${ed.tiles} tiles), total ${mb(eb.archiveBytes + ed.archiveBytes)}`);

  const manifest: PackManifest = {
    format: PACK_FORMAT_VERSION,
    id,
    name,
    countries: region.countries.map((c) => c.properties.iso2),
    bounds: bounds.map((x) => Math.round(x * 1e4) / 1e4) as Bounds,
    outline: 'outline.geojson',
    basemap: { file: 'basemap.pmtiles', maxZoom: o.baseMaxZoom, source: base.url, sourceDate: base.date },
    terrain: { file: 'terrain.pmtiles', maxZoom: demMaxZoom, encoding: DEM_SOURCE.encoding, tileFormat: DEM_SOURCE.tileFormat, source: DEM_SOURCE.url },
    attribution: [BASEMAP_ATTRIBUTION, DEM_SOURCE.attribution],
    sizeBytes: eb.archiveBytes + ed.archiveBytes,
    builtAt: new Date().toISOString(),
  };
  const estimate = { basemapBytes: eb.archiveBytes, terrainBytes: ed.archiveBytes };
  if (o.dryRun) {
    rmSync(tmp, { recursive: true, force: true });
    return { manifest, dir, estimate };
  }

  let last = 0;
  const progress = (label: string) => (line: string) => {
    if (Date.now() - last > 5000 || /Completed/.test(line)) {
      last = Date.now();
      o.log(`${label}: ${line.replace(/^\S+ \S+ \S+ /, '')}`);
    }
  };
  await extract(baseArgs, progress('base map'));
  await extract(demArgs, progress('terrain'));

  manifest.sizeBytes = statSync(baseArgs.output).size + statSync(demArgs.output).size;
  writeFileSync(join(tmp, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  renameSync(tmp, dir);
  o.log(`done: ${dir} (${mb(manifest.sizeBytes)})`);
  return { manifest, dir, estimate };
}

export interface WorldOptions {
  baseMaxZoom: number;
  demMaxZoom: number;
  outDir: string;
  log: (msg: string) => void;
}

/** Low-zoom whole-world pack shipped with the app. */
export async function buildWorld(o: WorldOptions): Promise<PackManifest> {
  const base = await latestProtomapsBuild();
  const dir = resolve(o.outDir);
  mkdirSync(dir, { recursive: true });
  const bounds: Bounds = [-180, -85.0511, 180, 85.0511];
  const b = await extract({ input: base.url, output: join(dir, 'basemap.pmtiles'), maxZoom: o.baseMaxZoom });
  const d = await extract({ input: DEM_SOURCE.url, output: join(dir, 'terrain.pmtiles'), maxZoom: o.demMaxZoom });
  o.log(`world: base map ${mb(b.archiveBytes)}, terrain ${mb(d.archiveBytes)}`);
  const manifest: PackManifest = {
    format: PACK_FORMAT_VERSION,
    id: 'world',
    name: 'World overview',
    countries: [],
    bounds,
    basemap: { file: 'basemap.pmtiles', maxZoom: o.baseMaxZoom, source: base.url, sourceDate: base.date },
    terrain: { file: 'terrain.pmtiles', maxZoom: o.demMaxZoom, encoding: DEM_SOURCE.encoding, tileFormat: DEM_SOURCE.tileFormat, source: DEM_SOURCE.url },
    attribution: [BASEMAP_ATTRIBUTION, DEM_SOURCE.attribution],
    sizeBytes: statSync(join(dir, 'basemap.pmtiles')).size + statSync(join(dir, 'terrain.pmtiles')).size,
    builtAt: new Date().toISOString(),
  };
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  return manifest;
}
