import { createRoot } from 'react-dom/client';
import { Globe } from '../ui/Globe';
import '../ui/base.css';

createRoot(document.getElementById('root')!).render(
  <>
    <Globe />
    <div className="overlay">Editor</div>
  </>,
);
