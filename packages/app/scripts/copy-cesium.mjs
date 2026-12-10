// Copies CesiumJS's static runtime files (workers, assets, widgets CSS, third-party)
// into public/cesium so they are served from the app's own origin and work offline.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const cesiumPkg = require.resolve('cesium/package.json');
const src = join(dirname(cesiumPkg), 'Build', 'Cesium');
const dest = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'cesium');
const version = JSON.parse(readFileSync(cesiumPkg, 'utf8')).version;
const stamp = join(dest, '.version');

if (existsSync(stamp) && readFileSync(stamp, 'utf8') === version) {
  console.log(`cesium ${version} assets already in place`);
} else {
  mkdirSync(dest, { recursive: true });
  for (const dir of ['Workers', 'Assets', 'Widgets', 'ThirdParty']) {
    cpSync(join(src, dir), join(dest, dir), { recursive: true });
  }
  writeFileSync(stamp, version);
  console.log(`copied cesium ${version} assets to ${dest}`);
}
