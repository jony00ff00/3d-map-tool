import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Viewer } from 'cesium';
import type { Project } from '@3dmt/core';
import { Globe } from '../ui/Globe';
import { PackPicker } from '../ui/PackPicker';
import { ProjectView } from '../ui/ProjectView';
import { PlacePanel } from '../ui/PlacePanel';
import { openPackFromUrl } from '../packs/pack';
import type { Pack } from '../packs/pack';
import { loadProject } from '../io/loadProject';
import '../ui/base.css';
import { registerOffline } from '../pwa';

registerOffline();

const params = new URLSearchParams(location.search);
// ?pack=<url of a pack folder> opens a pack served over HTTP, e.g. /3d-map-tool/packs/ch/ in development.
const packUrl = params.get('pack');
// ?project=<url of a project JSON>, or ?project=sample for the bundled Swiss sample.
const projectParam = params.get('project');

function Editor() {
  const [region, setRegion] = useState<Pack | null>(null);
  const [viewer, setViewer] = useState<Viewer | null>(null);
  const [packs, setPacks] = useState<Pack[]>([]);
  const [project, setProject] = useState<Project | null>(null);
  const [exaggeration, setExaggeration] = useState(1);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (packUrl) void openPackFromUrl(packUrl).then((p) => setRegion((r) => r ?? p), (e: Error) => setError(e.message));
    if (projectParam) void loadProject(projectParam).then(setProject, (e: Error) => setError(e.message));
  }, []);

  return (
    <>
      <Globe region={region} onViewer={setViewer} onPacks={setPacks} />
      <PackPicker onPack={setRegion} />
      <div className="panel lower">
        <button onClick={() => void loadProject('sample').then(setProject)}>Load sample project</button>
        <label>
          Terrain ×{' '}
          <select value={exaggeration} onChange={(e) => setExaggeration(Number(e.target.value))} data-testid="exaggeration">
            {[1, 1.5, 2, 3].map((x) => (
              <option key={x} value={x}>{x}</option>
            ))}
          </select>
        </label>
        {error && <div className="error">{error}</div>}
      </div>
      {viewer && <PlacePanel viewer={viewer} packs={packs} />}
      {viewer && project && packs.length > 0 && (
        <ProjectView viewer={viewer} packs={packs} project={project} exaggeration={exaggeration} />
      )}
    </>
  );
}

createRoot(document.getElementById('root')!).render(<Editor />);
