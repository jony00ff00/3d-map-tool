import { useEffect, useState } from 'react';
import type { Viewer } from 'cesium';
import type { Project } from '@3dmt/core';
import type { Pack } from '../packs/pack';
import { renderProject } from '../bridge/renderProject';
import type { RenderedProject } from '../bridge/renderProject';
import { bindClock } from '../clock/bindClock';
import { Timeline } from './Timeline';

/** Shows a project on the globe (entities + clock) with its timeline. Re-renders when inputs change. */
export function ProjectView({
  viewer,
  packs,
  project,
  exaggeration,
  autoplay = false,
}: {
  viewer: Viewer;
  packs: Pack[];
  project: Project;
  exaggeration: number;
  autoplay?: boolean;
}) {
  const [rendered, setRendered] = useState<RenderedProject | null>(null);

  useEffect(() => {
    bindClock(viewer, project, autoplay);
  }, [viewer, project, autoplay]);

  useEffect(() => {
    let cancelled = false;
    let current: RenderedProject | null = null;
    viewer.scene.verticalExaggeration = exaggeration;
    viewer.scene.globe.depthTestAgainstTerrain = true;
    void renderProject(viewer, project, packs, { exaggeration }).then((r) => {
      if (cancelled) {
        viewer.dataSources.remove(r.dataSource, true);
        return;
      }
      current = r;
      setRendered(r);
      Object.assign(window as object, { __rendered: r });
    });
    return () => {
      cancelled = true;
      if (current) viewer.dataSources.remove(current.dataSource, true);
    };
  }, [viewer, project, packs, exaggeration]);

  return rendered ? <Timeline viewer={viewer} project={project} /> : null;
}
