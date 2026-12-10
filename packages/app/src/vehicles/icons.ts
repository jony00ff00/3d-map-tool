import type { VehicleType } from '@3dmt/core';

const cache = new Map<string, HTMLCanvasElement>();

/**
 * Top-down vehicle icon pointing up (north), drawn in code so no third-party artwork is used.
 * Billboards align the icon's up direction with the direction of travel.
 */
export function vehicleIcon(type: VehicleType, color: string, size = 48): HTMLCanvasElement {
  const key = `${type}|${color}|${size}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.translate(size / 2, size / 2);
  g.scale(size / 48, size / 48);
  g.lineJoin = 'round';
  g.lineWidth = 2.5;
  g.strokeStyle = 'rgba(0,0,0,0.85)';
  g.fillStyle = color;
  g.beginPath();
  if (type === 'air') {
    // Fuselage, wings, tailplane.
    g.moveTo(0, -21);
    g.lineTo(3, -14); g.lineTo(3, -5); g.lineTo(20, 4); g.lineTo(20, 8); g.lineTo(3, 3);
    g.lineTo(2.5, 13); g.lineTo(8, 18); g.lineTo(8, 21); g.lineTo(0, 18);
    g.lineTo(-8, 21); g.lineTo(-8, 18); g.lineTo(-2.5, 13); g.lineTo(-3, 3);
    g.lineTo(-20, 8); g.lineTo(-20, 4); g.lineTo(-3, -5); g.lineTo(-3, -14);
  } else {
    // Hull with a pointed bow.
    g.moveTo(0, -21);
    g.quadraticCurveTo(9, -10, 8, 4); g.lineTo(7, 19); g.lineTo(-7, 19); g.lineTo(-8, 4);
    g.quadraticCurveTo(-9, -10, 0, -21);
  }
  g.closePath();
  g.fill();
  g.stroke();
  if (type === 'sea') {
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.fillRect(-4, -2, 8, 8);
  }
  cache.set(key, c);
  return c;
}
