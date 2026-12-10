import { Event, WebMercatorTilingScheme } from 'cesium';
import type { Credit, Rectangle } from 'cesium';
import type { ImageryProvider } from 'cesium';
import type { Pack } from '../packs/pack';
import { findDemTile } from './terrariumTerrain';
import type { SubRect } from './terrariumTerrain';

const SIZE = 256;
const EARTH_CIRCUMFERENCE = 40_075_016.686;

/**
 * Shading for one tile: a translucent black/white image where black marks slopes facing away
 * from the light and white slopes facing it. Horn's method on heights bilinearly sampled from
 * the DEM. Light from `azimuth` (degrees clockwise from north) at `altitude` degrees.
 */
export function shadeTile(
  img: { width: number; height: number; data: Uint8ClampedArray },
  rect: SubRect,
  cellMetres: number,
  out: Uint8ClampedArray,
  { azimuth = 315, altitude = 45, strength = 0.75 } = {},
) {
  const { width: W, height: H, data } = img;
  const N = SIZE + 2;
  const h = new Float32Array(N * N);
  const raw = (px: number, py: number) => {
    const i = (py * W + px) * 4;
    return data[i]! * 256 + data[i + 1]! + data[i + 2]! / 256 - 32768;
  };
  for (let r = 0; r < N; r++) {
    const fy = Math.min(H - 1, Math.max(0, (rect.v0 + ((r - 0.5) / SIZE) * rect.span) * H - 0.5));
    const y0 = Math.floor(fy), y1 = Math.min(H - 1, y0 + 1), ty = fy - y0;
    for (let c = 0; c < N; c++) {
      const fx = Math.min(W - 1, Math.max(0, (rect.u0 + ((c - 0.5) / SIZE) * rect.span) * W - 0.5));
      const x0 = Math.floor(fx), x1 = Math.min(W - 1, x0 + 1), tx = fx - x0;
      h[r * N + c] =
        (raw(x0, y0) * (1 - tx) + raw(x1, y0) * tx) * (1 - ty) + (raw(x0, y1) * (1 - tx) + raw(x1, y1) * tx) * ty;
    }
  }
  const zen = ((90 - altitude) * Math.PI) / 180;
  const az = ((360 - azimuth + 90) * Math.PI) / 180;
  const flat = Math.cos(zen);
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const a = (r) * N + c, b = a + 1, cc = a + 2;
      const d = a + N, f = d + 2;
      const g = a + 2 * N, hh = g + 1, i = g + 2;
      const dzdx = ((h[cc]! + 2 * h[f]! + h[i]!) - (h[a]! + 2 * h[d]! + h[g]!)) / (8 * cellMetres);
      const dzdy = ((h[g]! + 2 * h[hh]! + h[i]!) - (h[a]! + 2 * h[b]! + h[cc]!)) / (8 * cellMetres);
      const slope = Math.atan(Math.hypot(dzdx, dzdy));
      const aspect = Math.atan2(dzdy, -dzdx);
      const shade = Math.cos(zen) * Math.cos(slope) + Math.sin(zen) * Math.sin(slope) * Math.cos(az - aspect);
      const o = (r * SIZE + c) * 4;
      const delta = shade - flat;
      const v = delta < 0 ? 0 : 255;
      out[o] = out[o + 1] = out[o + 2] = v;
      out[o + 3] = Math.min(255, Math.abs(delta) * (delta < 0 ? 330 : 160) * strength);
    }
  }
}

/** Translucent hillshade imagery computed in the browser from the packs' DEM tiles. */
export class HillshadeImageryProvider {
  readonly tilingScheme = new WebMercatorTilingScheme();
  readonly tileWidth = SIZE;
  readonly tileHeight = SIZE;
  readonly minimumLevel = 0;
  readonly maximumLevel: number;
  readonly rectangle: Rectangle = this.tilingScheme.rectangle;
  readonly errorEvent = new Event();
  readonly credit = undefined;
  readonly hasAlphaChannel = true;
  readonly tileDiscardPolicy = undefined;
  readonly proxy = undefined;

  constructor(private readonly packs: Pack[], maximumLevel = 16) {
    this.maximumLevel = maximumLevel;
  }

  getTileCredits(): Credit[] {
    return [];
  }

  pickFeatures(): undefined {
    return undefined;
  }

  async requestImage(x: number, y: number, level: number): Promise<HTMLCanvasElement> {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const found = await findDemTile(this.packs, level, x, y);
    if (!found) return canvas;
    const n = 2 ** level;
    const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n)));
    const cell = (EARTH_CIRCUMFERENCE * Math.cos(latRad)) / n / SIZE;
    const ctx = canvas.getContext('2d')!;
    const image = ctx.createImageData(SIZE, SIZE);
    shadeTile(found.img, found.rect, cell, image.data);
    ctx.putImageData(image, 0, 0);
    return canvas;
  }
}

export const asProvider = (p: HillshadeImageryProvider) => p as unknown as ImageryProvider;
