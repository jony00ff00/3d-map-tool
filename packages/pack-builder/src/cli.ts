import { parseArgs } from 'node:util';
import { buildPack, buildWorld } from './build.ts';
import type { PartsMode } from '@3dmt/core';

const HELP = `pack-builder — build offline map packs for 3d-map-tool

Usage:
  pack-builder build --countries=CH[,FR,...] [options]
  pack-builder world [--out=packages/app/public/world]

build options:
  --countries=LIST     ISO 3166 alpha-2 or alpha-3 codes, comma separated (required)
  --id=ID              pack id / folder name (default: codes joined, e.g. "fr-be")
  --name=NAME          display name (default: country names)
  --parts=main|all     main: largest landmass and nearby islands (default); all: include overseas territories
  --buffer-km=N        extra margin around the countries (default 20)
  --base-maxzoom=N     base map detail, 10–15 (default 14)
  --dem-maxzoom=N      terrain detail, 8–12 (default 12)
  --out=DIR            output folder (default "packs")
  --dry-run            only print the size estimate
`;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    countries: { type: 'string' },
    id: { type: 'string' },
    name: { type: 'string' },
    parts: { type: 'string', default: 'main' },
    'buffer-km': { type: 'string', default: '20' },
    'base-maxzoom': { type: 'string' },
    'dem-maxzoom': { type: 'string' },
    out: { type: 'string' },
    'dry-run': { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
});

const log = (m: string) => console.log(`[pack-builder] ${m}`);
const cmd = positionals[0];

async function main() {
  if (values.help || !cmd) return console.log(HELP);
  if (cmd === 'world') {
    await buildWorld({
      baseMaxZoom: Number(values['base-maxzoom'] ?? 6),
      demMaxZoom: Number(values['dem-maxzoom'] ?? 4),
      outDir: values.out ?? 'packages/app/public/world',
      log,
    });
    return;
  }
  if (cmd !== 'build') throw new Error(`unknown command "${cmd}"\n\n${HELP}`);
  if (!values.countries) throw new Error('--countries is required');
  if (values.parts !== 'main' && values.parts !== 'all') throw new Error('--parts must be "main" or "all"');
  const r = await buildPack({
    countries: values.countries.split(',').filter(Boolean),
    id: values.id,
    name: values.name,
    parts: values.parts as PartsMode,
    bufferKm: Number(values['buffer-km']),
    baseMaxZoom: Number(values['base-maxzoom'] ?? 14),
    demMaxZoom: Number(values['dem-maxzoom'] ?? 12),
    outDir: values.out ?? 'packs',
    dryRun: values['dry-run'],
    log,
  });
  if (values['dry-run']) console.log(JSON.stringify(r.estimate));
}

main().catch((e: Error) => {
  console.error(`[pack-builder] error: ${e.message}`);
  process.exit(1);
});
