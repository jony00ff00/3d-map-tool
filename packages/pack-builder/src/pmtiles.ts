import { spawn } from 'node:child_process';

const BIN = process.env.PMTILES_BIN ?? 'pmtiles';

export interface ExtractArgs {
  input: string;
  output: string;
  maxZoom: number;
  minZoom?: number;
  region?: string;
  bbox?: [number, number, number, number];
  dryRun?: boolean;
}

export interface ExtractResult {
  /** Bytes of the resulting archive, as reported by pmtiles. */
  archiveBytes: number;
  tiles: number;
}

function run(args: string[], onLine?: (line: string) => void): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(BIN, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    const take = (buf: Buffer) => {
      const text = buf.toString();
      out += text;
      for (const line of text.split('\n')) if (line.trim()) onLine?.(line.trim());
    };
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('error', (e) =>
      reject(new Error(`could not run "${BIN}": ${e.message}. Install go-pmtiles or set PMTILES_BIN.`)),
    );
    child.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(`pmtiles ${args[0]} failed (${code}):\n${out}`))));
  });
}

const UNITS: Record<string, number> = { B: 1, kB: 1e3, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12 };

export function parseExtractLog(log: string): ExtractResult {
  const size = log.match(/archive size of ([\d.]+) (\w+)/);
  const tiles = log.match(/result tile entries (\d+)/);
  if (!size) throw new Error(`could not read archive size from pmtiles output:\n${log}`);
  return { archiveBytes: Math.round(Number(size[1]) * (UNITS[size[2]!] ?? 1)), tiles: Number(tiles?.[1] ?? 0) };
}

export async function extract(a: ExtractArgs, onLine?: (line: string) => void): Promise<ExtractResult> {
  const args = ['extract', a.input, a.output, `--maxzoom=${a.maxZoom}`, '--download-threads=8'];
  if (a.minZoom !== undefined) args.push(`--minzoom=${a.minZoom}`);
  if (a.region) args.push(`--region=${a.region}`);
  if (a.bbox) args.push(`--bbox=${a.bbox.join(',')}`);
  if (a.dryRun) args.push('--dry-run');
  return parseExtractLog(await run(args, onLine));
}

export async function show(file: string): Promise<string> {
  return run(['show', file]);
}
