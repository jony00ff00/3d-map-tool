import { useEffect, useRef, useState } from 'react';
import { Cartesian3, Math as CesiumMath } from 'cesium';
import type { Viewer } from 'cesium';
import { createViewer } from '../globe/createViewer';
import { createTerrariumTerrain, terrainHeight } from '../globe/terrariumTerrain';
import { showAttribution } from '../globe/attribution';
import { openPackFromUrl } from '../packs/pack';
import type { Pack } from '../packs/pack';

const WORLD_URL = `${import.meta.env.BASE_URL}world/`;

export function Globe({ packUrl, onReady }: { packUrl?: string; onReady?: (viewer: Viewer, packs: Pack[]) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState('loading…');
  useEffect(() => {
    if (!ref.current) return;
    const viewer = createViewer(ref.current);
    let cancelled = false;
    (async () => {
      const packs: Pack[] = [];
      try {
        if (packUrl) packs.push(await openPackFromUrl(packUrl));
      } catch (e) {
        setStatus(`region pack: ${(e as Error).message}`);
      }
      try {
        packs.push(await openPackFromUrl(WORLD_URL));
      } catch (e) {
        setStatus(`world pack: ${(e as Error).message}`);
      }
      if (cancelled) return;
      if (packs.length) {
        viewer.terrainProvider = createTerrariumTerrain(packs);
        showAttribution(viewer, packs);
      }
      const region = packs.find((p) => p.manifest.id !== 'world');
      if (region) {
        const [w, s, e, n] = region.manifest.bounds;
        const lon = w > e ? ((w + e + 360) / 2 + 180) % 360 - 180 : (w + e) / 2;
        viewer.camera.setView({
          destination: Cartesian3.fromDegrees(lon, s - (n - s) * 0.6, Math.max(60_000, (n - s) * 111_000 * 0.9)),
          orientation: { heading: 0, pitch: CesiumMath.toRadians(-35), roll: 0 },
        });
      }
      setStatus(packs.map((p) => p.manifest.name).join(' + ') || 'no packs');
      if (new URLSearchParams(location.search).has('debug')) {
        const w = window as unknown as { __viewer: Viewer; __cesium: unknown; __height: unknown };
        w.__height = (lon: number, lat: number) => terrainHeight(packs, lon, lat);
        w.__cesium = await import('cesium');
        w.__viewer = viewer;
      }
      onReady?.(viewer, packs);
    })();
    return () => {
      cancelled = true;
      viewer.destroy();
    };
  }, [packUrl, onReady]);
  return (
    <>
      <div ref={ref} className="globe" />
      <div className="overlay" data-testid="status">{status}</div>
    </>
  );
}
