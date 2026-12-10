import { createRoot } from 'react-dom/client';
import { Globe } from '../ui/Globe';
import '../ui/base.css';
import { registerOffline } from '../pwa';

registerOffline();

// ?pack=<url of a pack folder>, e.g. ?pack=/3d-map-tool/packs/ch/ in development.
const packUrl = new URLSearchParams(location.search).get('pack') ?? undefined;

createRoot(document.getElementById('root')!).render(<Globe packUrl={packUrl} />);
