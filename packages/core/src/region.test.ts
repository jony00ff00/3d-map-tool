import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { boundsOfPolygons, crossesAntimeridian, lonSpan, padBounds, resolveRegion, splitBounds } from './region';
import type { CountryCollection } from './region';

const countries: CountryCollection = JSON.parse(
  readFileSync(new URL('../../../assets/countries/countries-50m.geojson', import.meta.url), 'utf8'),
);

describe('lonSpan', () => {
  it('plain span', () => expect(lonSpan([[5, 10], [-3, 2]])).toEqual([-3, 10]));
  it('crosses 180 when that is shorter', () => expect(lonSpan([[177, 180], [-180, -178]])).toEqual([177, -178]));
});

describe('resolveRegion', () => {
  it('France (main) is metropolitan France incl. Corsica, without overseas parts', () => {
    const b = resolveRegion(countries, ['FR']).bounds;
    expect(b[0]).toBeGreaterThan(-6);
    expect(b[2]).toBeGreaterThan(9.4);
    expect(b[2]).toBeLessThan(10);
    expect(b[1]).toBeGreaterThan(41);
    expect(b[3]).toBeLessThan(51.5);
  });

  it('France (all) includes overseas territories', () => {
    const b = resolveRegion(countries, ['FR'], 'all').bounds;
    expect(b[2] - b[0]).toBeGreaterThan(100);
  });

  it('Fiji crosses the antimeridian with a narrow box', () => {
    const b = resolveRegion(countries, ['FJ']).bounds;
    expect(crossesAntimeridian(b)).toBe(true);
    expect(b[0]).toBeGreaterThan(170);
    expect(b[2]).toBeLessThan(-170);
    expect(splitBounds(b)).toHaveLength(2);
  });

  it('Russia (all) crosses the antimeridian and spans ~190° of longitude', () => {
    const b = resolveRegion(countries, ['RU'], 'all').bounds;
    expect(crossesAntimeridian(b)).toBe(true);
    expect(b[0]).toBeGreaterThan(15);
    expect(b[0]).toBeLessThan(25);
    expect(b[2]).toBeLessThan(-165);
  });

  it('USA (main) is the contiguous states', () => {
    const b = resolveRegion(countries, ['US']).bounds;
    expect(crossesAntimeridian(b)).toBe(false);
    expect(b[0]).toBeGreaterThan(-126);
    expect(b[2]).toBeLessThan(-66);
    expect(b[1]).toBeGreaterThan(24);
  });

  it('USA (all) crosses the antimeridian because of the Aleutians', () => {
    expect(crossesAntimeridian(resolveRegion(countries, ['US'], 'all').bounds)).toBe(true);
  });

  it('multiple countries and ISO3 codes', () => {
    const b = resolveRegion(countries, ['BE', 'NLD', 'lu']).bounds;
    expect(b[0]).toBeGreaterThan(2);
    expect(b[2]).toBeLessThan(7.5);
  });

  it('Australia merges territories sharing AU and keeps only the mainland + Tasmania in main mode', () => {
    const b = resolveRegion(countries, ['AU']).bounds;
    expect(b[0]).toBeGreaterThan(112);
    expect(b[1]).toBeGreaterThan(-44);
    const all = resolveRegion(countries, ['AU'], 'all').bounds;
    expect(all[0]).toBeLessThan(106); // Cocos/Christmas Islands
  });

  it('unknown code fails clearly', () => {
    expect(() => resolveRegion(countries, ['XX'])).toThrow(/unknown country code "XX"/);
  });
});

describe('padBounds', () => {
  it('pads across the antimeridian and wraps', () => {
    const b = padBounds([179.5, -20, -179.5, -15], 100);
    expect(b[0]).toBeLessThan(179.5);
    expect(b[2]).toBeGreaterThan(-179.5);
    expect(crossesAntimeridian(b)).toBe(true);
  });
  it('wraps a box that reaches 180 into a crossing box', () => {
    const b = padBounds([170, 0, 180, 10], 50);
    expect(b[2]).toBeLessThan(-179);
  });
  it('boundsOfPolygons handles one polygon', () => {
    expect(boundsOfPolygons([[[[0, 0], [1, 0], [1, 1], [0, 0]]]])).toEqual([0, 0, 1, 1]);
  });
});
