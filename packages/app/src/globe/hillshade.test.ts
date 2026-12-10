import { describe, expect, it } from 'vitest';
import { shadeTile } from './hillshade';

function dem(heightAt: (x: number, y: number) => number, n = 64) {
  const data = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const v = heightAt(x, y) + 32768, i = (y * n + x) * 4;
      data[i] = Math.floor(v / 256); data[i + 1] = Math.floor(v % 256); data[i + 2] = 0; data[i + 3] = 255;
    }
  return { width: n, height: n, data };
}
const alphaAt = (out: Uint8ClampedArray) => ({ v: out[(128 * 256 + 128) * 4]!, a: out[(128 * 256 + 128) * 4 + 3]! });

describe('shadeTile', () => {
  const rect = { u0: 0, v0: 0, span: 1 };
  it('flat ground is transparent', () => {
    const out = new Uint8ClampedArray(256 * 256 * 4);
    shadeTile(dem(() => 500), rect, 10, out);
    expect(alphaAt(out).a).toBe(0);
  });
  it('a slope facing north-west (towards the light) is lit, facing south-east is shaded', () => {
    const lit = new Uint8ClampedArray(256 * 256 * 4);
    shadeTile(dem((x, y) => (x + y) * 20), rect, 10, lit); // rises to the SE → faces NW
    expect(alphaAt(lit)).toMatchObject({ v: 255 });
    expect(alphaAt(lit).a).toBeGreaterThan(20);
    const dark = new Uint8ClampedArray(256 * 256 * 4);
    shadeTile(dem((x, y) => -(x + y) * 20), rect, 10, dark);
    expect(alphaAt(dark)).toMatchObject({ v: 0 });
    expect(alphaAt(dark).a).toBeGreaterThan(20);
  });
});
