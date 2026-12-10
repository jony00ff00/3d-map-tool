import { useEffect, useRef, useState } from 'react';
import type { Viewer } from 'cesium';
import { createViewer } from '../globe/createViewer';
import { terrainHeight, terrainStats } from '../globe/terrariumTerrain';
import { applyPacks } from '../globe/applyPacks';
import { flyToBounds } from '../globe/camera';
import { limitCameraToBounds } from '../globe/cameraLimits';
import { openPackFromUrl } from '../packs/pack';
import type { Pack } from '../packs/pack';

const WORLD_URL = `${import.meta.env.BASE_URL}world/`;
const debug = new URLSearchParams(location.search).has('debug');

interface Props {
  /** The region pack to show, or null for the world only. */
  region: Pack | null;
  onViewer?: (viewer: Viewer | null) => void;
  /** Called with the packs in use (region first, world last) whenever they change. */
  onPacks?: (packs: Pack[]) => void;
}

/** The Cesium globe, showing the world overview pack plus an optional region pack. */
export function Globe({ region, onViewer, onPacks }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [world, setWorld] = useState<Pack | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ref.current) return;
    const v = createViewer(ref.current);
    setViewer(v);
    onViewer?.(v);
    openPackFromUrl(WORLD_URL).then(setWorld, (e: Error) => setError(`world pack: ${e.message}`));
    return () => {
      onViewer?.(null);
      v.destroy();
    };
  }, [onViewer]);

  useEffect(() => {
    if (!viewer) return;
    const packs = [region, world].filter((p): p is Pack => !!p);
    if (!packs.length) return;
    const providers = applyPacks(viewer, packs);
    let unlimit: (() => void) | undefined;
    if (region) {
      flyToBounds(viewer, region.manifest.bounds);
      unlimit = limitCameraToBounds(viewer, region.manifest.bounds);
    }
    onPacks?.(packs);
    if (debug) {
      void import('cesium').then((cesium) => {
        Object.assign(window, {
          __cesium: cesium,
          __viewer: viewer,
          __imagery: providers,
          __packs: packs,
          __terrainStats: terrainStats,
          __height: (lon: number, lat: number) => terrainHeight(packs, lon, lat),
        });
      });
    }
    return () => unlimit?.();
  }, [viewer, region, world, onPacks]);

  const status = error ?? ([region, world].filter(Boolean).map((p) => p!.manifest.name).join(' + ') || 'loading…');
  return (
    <>
      <div ref={ref} className="globe" />
      <div className="status" data-testid="status">{status}</div>
    </>
  );
}
