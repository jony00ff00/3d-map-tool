import { Ellipsoid, Event, HeightmapTerrainData, TerrainProvider, WebMercatorTilingScheme } from 'cesium';
import type { Pack } from '../packs/pack';

/** Heightmap samples per tile edge (Cesium convention: 2^n + 1). */
const SIZE = 129;

/** Sub-rectangle of a source tile, in 0..1 tile units. */
export interface SubRect {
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

export function overlaps(pack: Pack, z: number, x: number, y: number): boolean {
  const [w, s, e, n] = pack.manifest.bounds;
  const [tw, ts, te, tn] = tileBounds(z, x, y);
  if (ts > n || tn < s) return false;
  if (w <= e) return !(tw > e || te < w);
  return te >= w || tw <= e; // pack crosses 180°
}

const demCache = new Map<string, Promise<ImageData | null>>();

function demImage(pack: Pack, z: number, x: number, y: number): Promise<ImageData | null> {
  const key = `${pack.manifest.id}/${z}/${x}/${y}`;
  let hit = demCache.get(key);
  if (!hit) {
    if (demCache.size > 96) demCache.delete(demCache.keys().next().value!);
    hit = pack.terrain
      .getZxy(z, x, y)
      .then((t) => (t ? toImageData(t.data, `image/${pack.manifest.terrain.tileFormat}`) : null));
    demCache.set(key, hit);
  }
  return hit;
}

/**
 * The most detailed DEM tile covering tile z/x/y, from the first pack that has one, with the
 * sub-rectangle of it that z/x/y occupies (the whole tile, or part of an ancestor).
 */
export async function findDemTile(packs: Pack[], z: number, x: number, y: number): Promise<{ img: ImageData; rect: SubRect } | null> {
  for (let d = 0; d <= z; d++) {
    const az = z - d, ax = x >> d, ay = y >> d;
    const span = 1 / 2 ** d;
    for (const pack of packs) {
      if (az > pack.manifest.terrain.maxZoom || !overlaps(pack, az, ax, ay)) continue;
      const img = await demImage(pack, az, ax, ay);
      if (img) return { img, rect: { u0: (x - (ax << d)) * span, v0: (y - (ay << d)) * span, span } };
    }
  }
  return null;
}

/**
 * Cesium terrain from Terrarium-encoded PMTiles. Packs are tried in order (region first,
 * then world). A tile is offered at a level only if some pack covers it at that level,
 * and each tile tells Cesium which children exist, so beyond the packs' detail Cesium
 * refines by upsampling instead of waiting. A tile missing from the archive (e.g. outside
 * the country outline) is filled by resampling the nearest ancestor, so there are no holes.
 *
 * Written as a TerrainProvider rather than with CustomHeightmapTerrainProvider, which cannot
 * report missing tiles: returning `undefined` there means "busy, retry", which stalls
 * loading for good.
 */
export class TerrariumTerrainProvider {
  readonly tilingScheme = new WebMercatorTilingScheme({ ellipsoid: Ellipsoid.WGS84 });
  readonly errorEvent = new Event();
  readonly credit = undefined;
  readonly hasWaterMask = false;
  readonly hasVertexNormals = false;
  readonly availability = undefined;
  private readonly levelZeroError: number;

  constructor(private readonly packs: Pack[], private readonly size = SIZE) {
    this.levelZeroError = TerrainProvider.getEstimatedLevelZeroGeometricErrorForAHeightmap(
      Ellipsoid.WGS84,
      size,
      this.tilingScheme.getNumberOfXTilesAtLevel(0),
    );
  }

  private covered(level: number, x: number, y: number): boolean {
    return this.packs.some((p) => level <= p.manifest.terrain.maxZoom && overlaps(p, level, x, y));
  }

  getTileDataAvailable(x: number, y: number, level: number): boolean {
    return level === 0 || this.covered(level, x, y);
  }

  loadTileDataAvailability(): undefined {
    return undefined;
  }

  getLevelMaximumGeometricError(level: number): number {
    return this.levelZeroError / (1 << level);
  }

  async requestTileGeometry(x: number, y: number, level: number): Promise<HeightmapTerrainData> {
    terrainStats.requested++;
    const start = performance.now();
    try {
      const buffer = await this.read(level, x, y);
      const c = level + 1;
      // Child bits: 1 = SW, 2 = SE, 4 = NW, 8 = NE (tile y grows southwards).
      const childTileMask =
        (this.covered(c, 2 * x, 2 * y + 1) ? 1 : 0) |
        (this.covered(c, 2 * x + 1, 2 * y + 1) ? 2 : 0) |
        (this.covered(c, 2 * x, 2 * y) ? 4 : 0) |
        (this.covered(c, 2 * x + 1, 2 * y) ? 8 : 0);
      return new HeightmapTerrainData({ buffer, width: this.size, height: this.size, childTileMask });
    } finally {
      terrainStats.done++;
      terrainStats.maxMs = Math.max(terrainStats.maxMs, performance.now() - start);
    }
  }

  private async read(z: number, x: number, y: number): Promise<Float32Array> {
    const t0 = performance.now();
    const found = await findDemTile(this.packs, z, x, y);
    terrainStats.fetchMs += performance.now() - t0;
    return found ? decodeTerrarium(found.img, found.rect, this.size) : new Float32Array(this.size * this.size);
  }
}

export const terrainStats = { requested: 0, done: 0, fetchMs: 0, decodeMs: 0, maxMs: 0 };

export function createTerrariumTerrain(packs: Pack[], size = SIZE): TerrainProvider {
  return new TerrariumTerrainProvider(packs, size) as unknown as TerrainProvider;
}

/** Web Mercator lon/lat → fractional tile coordinates at zoom z. */
/**
 * Fractional Web Mercator tile coordinates of a point, always inside the level's tile range:
 * longitudes wrap (180° is the left edge of tile 0), latitudes clamp at ±85.0511°.
 */
export function lonLatToTile(lon: number, lat: number, z: number): [number, number] {
  const n = 2 ** z;
  const wrapped = ((((lon + 180) % 360) + 360) % 360) - 180;
  const r = (Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI) / 180;
  const fx = ((wrapped + 180) / 360) * n;
  const fy = ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n;
  const edge = n - 1e-9;
  return [Math.min(Math.max(fx, 0), edge), Math.min(Math.max(fy, 0), edge)];
}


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
      const img = await demImage(pack, z, x, y);
      if (!img) continue;
      // One-sample "heightmap" at the exact point.
      return decodeTerrarium(img, { u0: fx - x, v0: fy - y, span: 0 }, 2)[0];
    }
  }
  return undefined;
}
