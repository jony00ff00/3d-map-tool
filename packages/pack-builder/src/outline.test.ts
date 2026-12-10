import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolveRegion } from '@3dmt/core';
import { packOutline } from './outline';

const all = JSON.parse(readFileSync(new URL('../../../assets/countries/countries-50m.geojson', import.meta.url), 'utf8'));
const spans = (code: string) =>
  packOutline(resolveRegion(all, [code]), 20).outline.geometry.coordinates.map((p) => {
    const xs = p[0]!.map((c) => c[0]!);
    return Math.max(...xs) - Math.min(...xs);
  });

describe('packOutline', () => {
  it('Fiji: no part wraps round the globe', () => {
    const s = spans('FJ');
    expect(s.length).toBeGreaterThan(1);
    for (const w of s) expect(w).toBeLessThan(5);
  });
  it('Switzerland: one compact part', () => {
    const s = spans('CH');
    expect(s).toHaveLength(1);
    expect(s[0]).toBeLessThan(6);
  });
  it('Russia: parts on both sides of 180°, none spanning the globe', () => {
    const o = packOutline(resolveRegion(all, ['RU'], 'all'), 20).outline.geometry.coordinates;
    const lons = o.flatMap((p) => p[0]!.map((c) => c[0]!));
    expect(Math.min(...lons)).toBeLessThan(-168);
    expect(Math.max(...lons)).toBeGreaterThan(179);
    for (const w of spans('RU')) expect(w).toBeLessThan(170);
  });
});
