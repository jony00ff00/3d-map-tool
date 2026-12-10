import { describe, expect, it } from 'vitest';
import { distanceKmBetween, greatCirclePoint, linearPoint, positionAt, sampleTrack } from './track';

describe('track maths', () => {
  it('distance Bern → Zurich ≈ 95 km', () => {
    expect(distanceKmBetween(46.948, 7.447, 47.377, 8.540)).toBeCloseTo(95, -1);
  });

  it('great-circle midpoint London → New York goes north of both', () => {
    const [lat] = greatCirclePoint(51.5, -0.13, 40.7, -74.0, 0.5);
    expect(lat).toBeGreaterThan(52);
  });

  it('linear crosses 180° the short way', () => {
    const [, lon] = linearPoint(-17, 179, -17, -179, 0.5);
    expect(Math.abs(lon)).toBeCloseTo(180, 5);
  });

  it('great circle crosses 180° the short way', () => {
    const [, lon] = greatCirclePoint(-17, 179, -17, -179, 0.25);
    expect(lon).toBeCloseTo(179.5, 1);
  });

  it('sampleTrack keeps waypoints, steps ≤ maxStep, time and altitude linear', () => {
    const w = [
      { t: 0, lat: 46.0, lon: 7.0, alt: 1000 },
      { t: 600_000, lat: 46.5, lon: 8.0, alt: 3000 },
    ];
    const s = sampleTrack(w, 'greatCircle', 2);
    expect(s[0]).toEqual(w[0]);
    expect(s[s.length - 1]!.lat).toBeCloseTo(46.5, 9);
    expect(s[s.length - 1]!.t).toBe(600_000);
    for (let i = 1; i < s.length; i++) expect(distanceKmBetween(s[i - 1]!.lat, s[i - 1]!.lon, s[i]!.lat, s[i]!.lon)).toBeLessThanOrEqual(2.0001);
    const mid = s[Math.floor(s.length / 2)]!;
    expect(mid.alt).toBeCloseTo(1000 + 2000 * (mid.t / 600_000), 6);
  });

  it('positionAt interpolates and clamps', () => {
    const s = sampleTrack([{ t: 0, lat: 0, lon: 0, alt: 0 }, { t: 100, lat: 0, lon: 1, alt: 100 }], 'linear', 50);
    expect(positionAt(s, 50)!.lon).toBeCloseTo(0.5, 6);
    expect(positionAt(s, 50)!.alt).toBeCloseTo(50, 6);
    expect(positionAt(s, -5)!.lon).toBe(0);
    expect(positionAt(s, 500)!.lon).toBe(1);
  });
});
