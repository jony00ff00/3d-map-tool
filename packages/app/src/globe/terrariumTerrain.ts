import { CustomHeightmapTerrainProvider, Ellipsoid, WebMercatorTilingScheme } from 'cesium';
import type { Pack } from '../packs/pack';

/** Heightmap samples per tile edge (Cesium convention: 2^n + 1). */
const SIZE = 65;

/** Sub-rectangle of a source tile, in 0..1 tile units. */
interface SubRect {
  u0: number;
  v0: number;
  span: number;
}

/** Bilinear sampling of Terrarium-encoded pixels into a SIZE×SIZE heightmap. */
export function decodeTerrarium(img: { width: number; height: number; data: Uint8ClampedArray }, rect: SubRect, size = SIZE): Float32Array {
  const { width, height, data } = img;
  const out = new Float32Array(size * size);
  const h = (px: number, py: number) => {
    const i = (py * width + px) * 4;
    return data[i]! * 256 + data[i + 1]! + data[i + 2]! / 256 - 32768;
  };
  for (let row = 0; row < size; row++) {
    const fy = Math.min(height - 1, Math.max(0, (rect.v0 + (row / (size - 1)) * rect.span) * height - 0.5));
    const y0 = Math.floor(fy), y1 = Math.min(height - 1, y0 + 1), ty = fy - y0;
    for (let col = 0; col < size; col++) {
      const fx = Math.min(width - 1, Math.max(0, (rect.u0 + (col / (size - 1)) * rect.span) * width - 0.5));
      const x0 = Math.floor(fx), x1 = Math.min(width - 1, x0 + 1), tx = fx - x0;
      const top = h(x0, y0) * (1 - tx) + h(x1, y0) * tx;
      const bottom = h(x0, y1) * (1 - tx) + h(x1, y1) * tx;
      out[row * size + col] = top * (1 - ty) + bottom * ty;
    }
  }
  return out;
}

let canvas: OffscreenCanvas | null = null;
async function toImageData(bytes: ArrayBuffer, mime: string): Promise<ImageData> {
  const bmp = await createImageBitmap(new Blob([bytes], { type: mime }));
  canvas ??= new OffscreenCanvas(bmp.width, bmp.height);
  if (canvas.width !== bmp.width || canvas.height !== bmp.height) {
    canvas.width = bmp.width;
    canvas.height = bmp.height;
  }
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/** Web Mercator tile → lon/lat bounds. */
function tileBounds(z: number, x: number, y: number): [number, number, number, number] {
  const n = 2 ** z;
  const lon = (i: number) => (i / n) * 360 - 180;
  const lat = (j: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * j) / n))) * 180) / Math.PI;
  return [lon(x), lat(y + 1), lon(x + 1), lat(y)];
}

function overlaps(pack: Pack, z: number, x: number, y: number): boolean {
  const [w, s, e, n] = pack.manifest.bounds;
  const [tw, ts, te, tn] = tileBounds(z, x, y);
  if (ts > n || tn < s) return false;
  if (w <= e) return !(tw > e || te < w);
  return te >= w || tw <= e; // pack crosses 180°
}

/**
 * Cesium terrain from Terrarium-encoded PMTiles. Packs are tried in order (region first,
 * then world). A tile is offered at a level only if some pack covers it at that level;
 * a tile missing from the archive (e.g. outside the country outline) is filled by
 * resampling the nearest ancestor tile, so the surface never has holes.
 */
export function createTerrariumTerrain(packs: Pack[]): CustomHeightmapTerrainProvider {
  const read = async (z: number, x: number, y: number): Promise<Float32Array> => {
    for (let d = 0; d <= z; d++) {
      const az = z - d, ax = x >> d, ay = y >> d;
      const span = 1 / 2 ** d;
      for (const pack of packs) {
        if (az > pack.manifest.terrain.maxZoom || !overlaps(pack, az, ax, ay)) continue;
        const tile = await pack.terrain.getZxy(az, ax, ay);
        if (!tile) continue;
        const img = await toImageData(tile.data, `image/${pack.manifest.terrain.tileFormat}`);
        return decodeTerrarium(img, { u0: (x - (ax << d)) * span, v0: (y - (ay << d)) * span, span });
      }
    }
    return new Float32Array(SIZE * SIZE);
  };

  return new CustomHeightmapTerrainProvider({
    width: SIZE,
    height: SIZE,
    tilingScheme: new WebMercatorTilingScheme({ ellipsoid: Ellipsoid.WGS84 }),
    callback: (x, y, level) => {
      const covered = packs.some((p) => level <= p.manifest.terrain.maxZoom && overlaps(p, level, x, y));
      return covered ? read(level, x, y) : undefined;
    },
  });
}

/** Web Mercator lon/lat → fractional tile coordinates at zoom z. */
function lonLatToTile(lon: number, lat: number, z: number): [number, number] {
  const n = 2 ** z;
  const r = (Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI) / 180;
  return [((lon + 180) / 360) * n, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n];
}

const imageCache = new Map<string, Promise<ImageData | null>>();

/**
 * Terrain height in metres (MSL) at a point, read from the most detailed pack tile that
 * covers it, with bilinear interpolation. Independent of what Cesium has loaded on screen.
 */
export async function terrainHeight(packs: Pack[], lon: number, lat: number): Promise<number | undefined> {
  for (const pack of packs) {
    const [w, s, e, n] = pack.manifest.bounds;
    const inLon = w <= e ? lon >= w && lon <= e : lon >= w || lon <= e;
    if (!inLon || lat < s || lat > n) continue;
    for (let z = pack.manifest.terrain.maxZoom; z >= 0; z--) {
      const [fx, fy] = lonLatToTile(lon, lat, z);
      const x = Math.floor(fx), y = Math.floor(fy);
      const key = `${pack.manifest.id}/${z}/${x}/${y}`;
      if (!imageCache.has(key)) {
        if (imageCache.size > 64) imageCache.delete(imageCache.keys().next().value!);
        imageCache.set(
          key,
          pack.terrain.getZxy(z, x, y).then((t) => (t ? toImageData(t.data, `image/${pack.manifest.terrain.tileFormat}`) : null)),
        );
      }
      const img = await imageCache.get(key)!;
      if (!img) continue;
      // One-sample "heightmap" at the exact point.
      return decodeTerrarium(img, { u0: fx - x, v0: fy - y, span: 0 }, 2)[0];
    }
  }
  return undefined;
}
