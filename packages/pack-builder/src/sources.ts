/** Public planet archives the packs are cut from. Both are read with HTTP range requests. */

export const DEM_SOURCE = {
  url: 'https://download.mapterhorn.com/planet.pmtiles',
  maxZoom: 12,
  encoding: 'terrarium' as const,
  tileFormat: 'webp' as const,
  attribution: '© Mapterhorn (https://mapterhorn.com/attribution)',
};

export const BASEMAP_ATTRIBUTION = '© OpenStreetMap contributors (https://www.openstreetmap.org/copyright), Protomaps';

const day = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '');

/** Protomaps publishes daily planet builds named YYYYMMDD.pmtiles; find the newest one available. */
export async function latestProtomapsBuild(maxDaysBack = 14): Promise<{ url: string; date: string }> {
  const override = process.env.PROTOMAPS_BUILD_URL;
  if (override) return { url: override, date: override.match(/(\d{8})/)?.[1] ?? 'custom' };
  for (let i = 0; i <= maxDaysBack; i++) {
    const d = new Date(Date.now() - i * 86_400_000);
    const url = `https://build.protomaps.com/${day(d)}.pmtiles`;
    const res = await fetch(url, { method: 'HEAD' });
    if (res.ok) return { url, date: day(d) };
  }
  throw new Error(`no Protomaps build found in the last ${maxDaysBack} days`);
}
