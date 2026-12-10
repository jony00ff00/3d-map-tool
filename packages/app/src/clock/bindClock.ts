import { ClockRange, ClockStep, JulianDate } from 'cesium';
import type { Viewer } from 'cesium';
import type { Project } from '@3dmt/core';

/** Sets Cesium's clock to the project's time range: paused (or playing, with autoplay) at the start (or saved time), looping. */
export function bindClock(viewer: Viewer, project: Project, autoplay = false) {
  const c = viewer.clock;
  c.startTime = JulianDate.fromDate(new Date(project.timeRange.start));
  c.stopTime = JulianDate.fromDate(new Date(project.timeRange.end));
  c.currentTime = JulianDate.fromDate(new Date(project.view?.time ?? project.timeRange.start));
  c.clockRange = ClockRange.LOOP_STOP;
  c.clockStep = ClockStep.SYSTEM_CLOCK_MULTIPLIER;
  c.multiplier = project.view?.speed ?? 10;
  c.shouldAnimate = autoplay;
}

export const toMs = (t: JulianDate) => JulianDate.toDate(t).getTime();
export const fromMs = (ms: number) => JulianDate.fromDate(new Date(ms));
