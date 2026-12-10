import {
  Credit,
  Event,
  Rectangle,
  WebMercatorTilingScheme,
} from 'cesium';
import type { ImageryProvider, Request } from 'cesium';
import Point from '@mapbox/point-geometry';
import { Labelers, labelRules, paint, paintRules, PmtilesSource, TileCache, View } from 'protomaps-leaflet';
import { namedFlavor } from '@protomaps/basemaps';
import type { Pack } from '../packs/pack';

export interface VectorImageryOptions {
  /** Protomaps flavor: light, dark, white, grayscale, black. */
  flavor?: string;
  lang?: string;
  /** Fill tiles with the flavor's background colour (use for the bottom layer only). */
  background?: boolean;
  /** Highest Cesium level to draw; above it Cesium stretches the last level. */
  maximumLevel?: number;
  /** Device pixels per CSS pixel for crisp text. */
  pixelRatio?: number;
}

export interface TileTiming {
  count: number;
  totalMs: number;
  maxMs: number;
}

/**
 * Cesium imagery drawn in the browser from a pack's vector tiles (Protomaps schema),
 * using protomaps-leaflet's canvas renderer without Leaflet. Nothing is fetched from
 * the network beyond the pack itself; text uses the browser's own fonts.
 */
export class VectorImageryProvider {
  readonly tilingScheme = new WebMercatorTilingScheme();
  readonly tileWidth = 256;
  readonly tileHeight = 256;
  readonly minimumLevel = 0;
  readonly maximumLevel: number;
  readonly rectangle: Rectangle;
  readonly errorEvent = new Event();
  readonly credit: Credit;
  readonly hasAlphaChannel: boolean;
  readonly tileDiscardPolicy = undefined;
  readonly proxy = undefined;
  readonly timing: TileTiming = { count: 0, totalMs: 0, maxMs: 0 };

  private readonly view: View;
  private readonly labelers: Labelers;
  private readonly paintRules;
  private readonly background?: string;
  private readonly ratio: number;

  constructor(readonly pack: Pack, o: VectorImageryOptions = {}) {
    const flavor = namedFlavor(o.flavor ?? 'light');
    this.paintRules = paintRules(flavor);
    const scratch = document.createElement('canvas').getContext('2d')!;
    // Labels are placed per zoom level across tiles, so neighbouring tiles agree.
    this.labelers = new Labelers(scratch, labelRules(flavor, o.lang ?? 'en'), 16, () => {});
    // Built by hand rather than with sourcesToViews(): that helper cancels in-flight requests
    // whenever another zoom level is asked for, which suits Leaflet but not Cesium, which
    // loads several levels at once.
    const levelDiff = 1;
    const source = new PmtilesSource(pack.basemap as never, false);
    this.view = new View(new TileCache(source, 256 << levelDiff), pack.manifest.basemap.maxZoom, levelDiff);
    this.background = o.background ? flavor.background : undefined;
    this.hasAlphaChannel = !o.background;
    this.maximumLevel = o.maximumLevel ?? 18;
    this.ratio = o.pixelRatio ?? Math.min(2, window.devicePixelRatio || 1);
    const [w, s, e, n] = pack.manifest.bounds;
    this.rectangle = Rectangle.fromDegrees(w, Math.max(s, -85.05), e, Math.min(n, 85.05));
    this.credit = new Credit(pack.manifest.attribution.map((a) => a.replace(/ \(https?:[^)]+\)/g, '')).join(' · '));
  }

  getTileCredits(): Credit[] {
    return [];
  }

  requestImage(x: number, y: number, level: number, _request?: Request): Promise<HTMLCanvasElement> {
    return this.draw(level, x, y);
  }

  pickFeatures(): undefined {
    return undefined;
  }

  private async draw(z: number, x: number, y: number): Promise<HTMLCanvasElement> {
    const size = 256 * this.ratio;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    // A tile missing from the archive (outside the pack's outline) comes back empty and is
    // drawn transparent, so the world layer underneath shows through.
    const prepared = await this.view.getDisplayTile({ z, x, y });
    const t0 = performance.now();
    const tiles = new Map([['', [prepared]]]);
    this.labelers.add(z, tiles);
    const pad = 16;
    const bbox = { minX: 256 * x - pad, minY: 256 * y - pad, maxX: 256 * (x + 1) + pad, maxY: 256 * (y + 1) + pad };
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    if (this.background) this.fill(ctx);
    paint(ctx, z, tiles, this.labelers.getIndex(z) ?? null, this.paintRules, bbox, new Point(256 * x, 256 * y), false, '');
    const ms = performance.now() - t0;
    this.timing.count++;
    this.timing.totalMs += ms;
    this.timing.maxMs = Math.max(this.timing.maxMs, ms);
    return canvas;
  }

  private fill(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = this.background!;
    ctx.fillRect(0, 0, 256, 256);
  }
}

export function asImageryProvider(p: VectorImageryProvider): ImageryProvider {
  return p as unknown as ImageryProvider;
}
