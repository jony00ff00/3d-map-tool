import { useEffect, useRef } from 'react';
import type { Viewer } from 'cesium';
import { createViewer } from '../globe/createViewer';

export function Globe({ onReady }: { onReady?: (viewer: Viewer) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const viewer = createViewer(ref.current);
    onReady?.(viewer);
    return () => viewer.destroy();
  }, [onReady]);
  return <div ref={ref} className="globe" />;
}
