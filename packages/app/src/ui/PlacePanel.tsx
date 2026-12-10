import { useEffect, useRef, useState } from 'react';
import type { Viewer } from 'cesium';
import { PlacePointTool } from '../tools/placePoint';
import type { PlacedPoint } from '../tools/placePoint';
import type { Pack } from '../packs/pack';
import { terrainHeight } from '../globe/terrariumTerrain';

const f = (x: number, d = 5) => x.toFixed(d);

/** Spike UI for click-to-place: shows the placed point, lets the height be typed, and shows selection. */
export function PlacePanel({ viewer, packs }: { viewer: Viewer; packs: Pack[] }) {
  const tool = useRef<PlacePointTool | null>(null);
  const [point, setPoint] = useState<PlacedPoint | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    const t = new PlacePointTool(viewer, { onPoint: setPoint, onSelect: setSelected }, (lon, lat) => terrainHeight(packs, lon, lat));
    tool.current = t;
    Object.assign(window as object, { __placeTool: t });
    return () => t.destroy();
  }, [viewer, packs]);

  return (
    <div className="panel left" data-testid="place-panel">
      <strong>Click the map to place a point</strong>
      {point ? (
        <>
          <div data-testid="placed">
            {f(point.lat)}, {f(point.lon)}
            <br />
            ground {point.ground.toFixed(0)} m · height {point.alt.toFixed(0)} m MSL ({(point.alt - point.ground).toFixed(0)} m AGL)
          </div>
          <label>
            Height MSL
            <input
              type="number"
              step={50}
              value={Math.round(point.alt)}
              data-testid="alt-input"
              onChange={(e) => tool.current?.setAltitude(Number(e.target.value))}
            />
          </label>
          <small>Drag the cyan marker up or down to change its height.</small>
        </>
      ) : null}
      {selected && <div data-testid="selected">Selected: {selected}</div>}
    </div>
  );
}
