import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Globe } from '../ui/Globe';
import { PackPicker } from '../ui/PackPicker';
import { openPackFromUrl } from '../packs/pack';
import type { Pack } from '../packs/pack';
import '../ui/base.css';
import { registerOffline } from '../pwa';

registerOffline();

// ?pack=<url of a pack folder> opens a pack served over HTTP, e.g. /3d-map-tool/packs/ch/ in development.
const packUrl = new URLSearchParams(location.search).get('pack');

function Editor() {
  const [region, setRegion] = useState<Pack | null>(null);
  useEffect(() => {
    if (packUrl) void openPackFromUrl(packUrl).then((p) => setRegion((r) => r ?? p));
  }, []);
  return (
    <>
      <Globe region={region} />
      <PackPicker onPack={setRegion} />
    </>
  );
}

createRoot(document.getElementById('root')!).render(<Editor />);
