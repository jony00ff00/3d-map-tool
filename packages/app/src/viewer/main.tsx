import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Globe } from '../ui/Globe';
import { openPackFromUrl } from '../packs/pack';
import type { Pack } from '../packs/pack';
import '../ui/base.css';
import { registerOffline } from '../pwa';

registerOffline();

// ?pack=<url of a pack folder>; later also ?project=<url>.
const packUrl = new URLSearchParams(location.search).get('pack');

function ViewerApp() {
  const [region, setRegion] = useState<Pack | null>(null);
  useEffect(() => {
    if (packUrl) void openPackFromUrl(packUrl).then(setRegion);
  }, []);
  return <Globe region={region} />;
}

createRoot(document.getElementById('root')!).render(<ViewerApp />);
