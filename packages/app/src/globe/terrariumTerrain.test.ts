import { describe, expect, it } from 'vitest';
import { decodeTerrarium } from './terrariumTerrain';

function img(width: number, height: number, heightAt: (x: number, y: number) => number) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const v = heightAt(x, y) + 32768;
      const i = (y * width + x) * 4;
      data[i] = Math.floor(v / 256);
      data[i + 1] = Math.floor(v % 256);
      data[i + 2] = Math.round((v % 1) * 256);
      data[i + 3] = 255;
    }
  return { width, height, data };
}

describe('decodeTerrarium', () => {
  it('decodes a flat tile', () => {
    const out = decodeTerrarium(img(8, 8, () => 4478), { u0: 0, v0: 0, span: 1 }, 5);
    expect([...out].every((h) => Math.abs(h - 4478) < 0.01)).toBe(true);
  });
  it('decodes negative heights (sea floor)', () => {
    const out = decodeTerrarium(img(4, 4, () => -120.5), { u0: 0, v0: 0, span: 1 }, 3);
    expect(out[0]).toBeCloseTo(-120.5, 1);
  });
  it('samples a sub-rectangle of an ancestor tile', () => {
    // Height increases with x; the right half should only contain the larger values.
    const out = decodeTerrarium(img(16, 16, (x) => x * 10), { u0: 0.5, v0: 0, span: 0.5 }, 5);
    expect(Math.min(...out)).toBeGreaterThanOrEqual(75);
    expect(Math.max(...out)).toBeLessThanOrEqual(150);
  });
});
