import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Viewer } from 'cesium';
import type { Project } from '@3dmt/core';
import { Globe } from '../ui/Globe';
import { ProjectView } from '../ui/ProjectView';
import { openPackFromUrl } from '../packs/pack';
import type { Pack } from '../packs/pack';
import { loadProject } from '../io/loadProject';
import '../ui/base.css';
import { registerOffline } from '../pwa';

registerOffline();

// Read-only viewer, embeddable in an <iframe>:
//   ?project=<url of project JSON | sample | fiji>&pack=<url of pack folder>[&autoplay][&exaggeration=2]
const params = new URLSearchParams(location.search);
const packUrl = params.get('pack');
const projectRef = params.get('project');
const autoplay = params.has('autoplay');
const exaggeration = Number(params.get('exaggeration')) || 1;

function ViewerApp() {
  const [region, setRegion] = useState<Pack | null>(null);
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [packs, setPacks] = useState<Pack[]>([]);
  const [project, setProject] = useState<Project | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (packUrl) void openPackFromUrl(packUrl).then(setRegion, (e: Error) => setError(e.message));
    if (projectRef) void loadProject(projectRef).then(setProject, (e: Error) => setError(e.message));
  }, []);

  return (
    <>
      <Globe region={region} onViewer={setViewer} onPacks={setPacks} />
      {error && <div className="panel"><div className="error">{error}</div></div>}
      {viewer && project && packs.length > 0 && (
        <ProjectView viewer={viewer} packs={packs} project={project} exaggeration={exaggeration} autoplay={autoplay} />
      )}
    </>
  );
}

createRoot(document.getElementById('root')!).render(<ViewerApp />);
