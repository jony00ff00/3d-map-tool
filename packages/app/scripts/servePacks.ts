import { createReadStream, statSync } from 'node:fs';
import { resolve, normalize, sep } from 'node:path';
import type { Plugin } from 'vite';

/**
 * Development only: serves the repo's packs/ folder at <base>packs/ with HTTP range
 * support, the same way a static host serves PMTiles in production.
 */
export function servePacks(dir: string, base: string): Plugin {
  const root = resolve(dir);
  const prefix = `${base}packs/`;
  const handler = (req: { url?: string; headers: Record<string, string | string[] | undefined> }, res: any, next: () => void) => {
    const url = decodeURIComponent((req.url ?? '').split('?')[0]!);
    if (!url.startsWith(prefix)) return next();
    const file = normalize(resolve(root, url.slice(prefix.length)));
    if (!file.startsWith(root + sep)) return next();
    let size: number;
    try {
      const st = statSync(file);
      if (!st.isFile()) return next();
      size = st.size;
    } catch {
      return next();
    }
    const type = file.endsWith('.json') || file.endsWith('.geojson') ? 'application/json' : 'application/octet-stream';
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', type);
    const range = /bytes=(\d+)-(\d*)/.exec(String(req.headers.range ?? ''));
    if (range) {
      const start = Number(range[1]);
      const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      res.statusCode = 206;
      res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
      res.setHeader('Content-Length', String(end - start + 1));
      createReadStream(file, { start, end }).pipe(res);
    } else {
      res.setHeader('Content-Length', String(size));
      createReadStream(file).pipe(res);
    }
  };
  return {
    name: 'serve-packs',
    configureServer: (s) => void s.middlewares.use(handler),
    configurePreviewServer: (s) => void s.middlewares.use(handler),
  };
}
