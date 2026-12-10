import { useEffect, useState } from 'react';
import type { Viewer } from 'cesium';
import type { Project } from '@3dmt/core';
import { fromMs, toMs } from '../clock/bindClock';

const SPEEDS = [1, 10, 60, 300, 1000];

const fmt = (ms: number) => new Date(ms).toISOString().replace('T', ' ').slice(0, 19) + 'Z';

/** Time slider, play/pause and speed, bound to Cesium's clock. Ticks mark waypoints and annotation windows. */
export function Timeline({ viewer, project }: { viewer: Viewer; project: Project }) {
  const { start, end } = project.timeRange;
  const [now, setNow] = useState(start);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(viewer.clock.multiplier);

  useEffect(() => {
    let last = 0;
    const off = viewer.clock.onTick.addEventListener((clock) => {
      const t = performance.now();
      if (t - last < 100) return; // ~10 updates a second is plenty for the UI
      last = t;
      setNow(toMs(clock.currentTime));
      setPlaying(clock.shouldAnimate);
    });
    return off;
  }, [viewer]);

  const ticks = [
    ...project.vehicles.flatMap((v) => v.waypoints.map((w) => ({ t: w.t, kind: 'wp', color: v.color }))),
    ...project.annotations.flatMap((a) =>
      [a.visibleFrom, a.visibleTo].filter((t): t is number => t !== undefined).map((t) => ({ t, kind: 'win', color: '#ffd23f' })),
    ),
  ].filter((k) => k.t >= start && k.t <= end);

  const seek = (ms: number) => {
    viewer.clock.currentTime = fromMs(ms);
    setNow(ms);
    viewer.scene.requestRender();
  };

  return (
    <div className="timeline" data-testid="timeline">
      <button
        aria-label={playing ? 'Pause' : 'Play'}
        onClick={() => {
          if (!playing && now >= end) seek(start);
          viewer.clock.shouldAnimate = !playing;
          setPlaying(!playing);
        }}
      >
        {playing ? '❚❚' : '▶'}
      </button>
      <div className="track">
        <div className="ticks">
          {ticks.map((k, i) => (
            <span
              key={i}
              className={`tick ${k.kind}`}
              style={{ left: `${((k.t - start) / (end - start)) * 100}%`, background: k.color }}
            />
          ))}
        </div>
        <input
          type="range"
          min={start}
          max={end}
          step={1000}
          value={now}
          data-testid="time-slider"
          onChange={(e) => seek(Number(e.target.value))}
        />
      </div>
      <span className="time" data-testid="time">{fmt(now)}</span>
      <select
        value={speed}
        aria-label="Speed"
        onChange={(e) => {
          const s = Number(e.target.value);
          viewer.clock.multiplier = s;
          setSpeed(s);
        }}
      >
        {SPEEDS.map((s) => (
          <option key={s} value={s}>
            {s}×
          </option>
        ))}
      </select>
    </div>
  );
}
