import type { Annotation, GeoPoint, Project, Vehicle } from './project';

const KINDS = ['label', 'symbol', 'line', 'arrow', 'polygon', 'ring'] as const;
const MIN_POINTS: Record<(typeof KINDS)[number], number> = { label: 1, symbol: 1, ring: 1, line: 2, arrow: 2, polygon: 3 };

export class ProjectValidationError extends Error {
  constructor(public problems: string[]) {
    super(`invalid project:\n- ${problems.join('\n- ')}`);
  }
}

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

function checkPoint(p: GeoPoint | undefined, where: string, out: string[]) {
  if (!p) return out.push(`${where}: missing point`);
  if (!isNum(p.lat) || p.lat < -90 || p.lat > 90) out.push(`${where}: lat must be -90..90`);
  if (!isNum(p.lon) || p.lon < -180 || p.lon > 180) out.push(`${where}: lon must be -180..180`);
  if (!isNum(p.alt)) out.push(`${where}: alt must be a number`);
  if (p.altRef !== 'msl' && p.altRef !== 'agl') out.push(`${where}: altRef must be "msl" or "agl"`);
}

function checkVehicle(v: Vehicle, i: number, out: string[]) {
  const w = `vehicles[${i}] (${v.name ?? v.id})`;
  if (!v.id) out.push(`${w}: missing id`);
  if (v.type !== 'air' && v.type !== 'sea') out.push(`${w}: type must be "air" or "sea"`);
  if (v.interpolation !== 'linear' && v.interpolation !== 'greatCircle') out.push(`${w}: bad interpolation`);
  if (!Array.isArray(v.waypoints)) return out.push(`${w}: waypoints must be an array`);
  v.waypoints.forEach((p, j) => {
    checkPoint(p, `${w} waypoint ${j + 1}`, out);
    if (!isNum(p.t)) out.push(`${w} waypoint ${j + 1}: t must be epoch ms`);
    const prev = v.waypoints[j - 1];
    if (prev && isNum(prev.t) && isNum(p.t) && p.t <= prev.t) out.push(`${w} waypoint ${j + 1}: time must be after the previous waypoint`);
  });
}

function checkAnnotation(a: Annotation, i: number, vehicleIds: Set<string>, layerIds: Set<string>, out: string[]) {
  const w = `annotations[${i}] (${a.id})`;
  if (!KINDS.includes(a.kind)) return out.push(`${w}: unknown kind "${String(a.kind)}"`);
  if (!Array.isArray(a.points) || a.points.length < MIN_POINTS[a.kind]) out.push(`${w}: ${a.kind} needs at least ${MIN_POINTS[a.kind]} point(s)`);
  else a.points.forEach((p, j) => checkPoint(p, `${w} point ${j + 1}`, out));
  if (a.anchor?.type === 'vehicle' && !vehicleIds.has(a.anchor.vehicleId)) out.push(`${w}: anchored to unknown vehicle "${a.anchor.vehicleId}"`);
  if (!layerIds.has(a.layerId)) out.push(`${w}: unknown layer "${a.layerId}"`);
  if (isNum(a.visibleFrom) && isNum(a.visibleTo) && a.visibleTo < a.visibleFrom) out.push(`${w}: visibleTo is before visibleFrom`);
}

/** Checks a parsed project file and returns it typed, or throws ProjectValidationError listing every problem. */
export function validateProject(value: unknown): Project {
  const p = value as Project;
  const out: string[] = [];
  if (!p || typeof p !== 'object') throw new ProjectValidationError(['not an object']);
  if (p.schemaVersion !== 1) out.push(`unsupported schemaVersion ${String(p.schemaVersion)}`);
  if (!p.id) out.push('missing id');
  if (!p.region?.packId) out.push('missing region.packId');
  if (!isNum(p.timeRange?.start) || !isNum(p.timeRange?.end) || p.timeRange.end <= p.timeRange.start) out.push('timeRange.end must be after timeRange.start');
  if (!Array.isArray(p.vehicles)) out.push('vehicles must be an array');
  else if (p.vehicles.length > 3) out.push('at most 3 vehicles are supported');
  if (!Array.isArray(p.annotations)) out.push('annotations must be an array');
  if (!Array.isArray(p.layers)) out.push('layers must be an array');
  if (out.length) throw new ProjectValidationError(out);
  p.vehicles.forEach((v, i) => checkVehicle(v, i, out));
  const vehicleIds = new Set(p.vehicles.map((v) => v.id));
  const layerIds = new Set(p.layers.map((l) => l.id));
  p.annotations.forEach((a, i) => checkAnnotation(a, i, vehicleIds, layerIds, out));
  if (out.length) throw new ProjectValidationError(out);
  return p;
}
