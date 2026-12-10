import {
  ArcType,
  CallbackPositionProperty,
  Cartesian2,
  Cartesian3,
  Color,
  ColorMaterialProperty,
  CustomDataSource,
  HeightReference,
  JulianDate,
  LabelStyle,
  Matrix4,
  PolygonHierarchy,
  PolylineArrowMaterialProperty,
  PolylineOutlineMaterialProperty,
  SampledPositionProperty,
  TimeInterval,
  TimeIntervalCollection,
  Transforms,
  VelocityOrientationProperty,
  VelocityVectorProperty,
  VerticalOrigin,
  HorizontalOrigin,
  LinearApproximation,
  ExtrapolationType,
  NearFarScalar,
} from 'cesium';
import type { Entity, Viewer } from 'cesium';
import { sampleTrack } from '@3dmt/core';
import type { Annotation, Project, TrackSample, Vehicle } from '@3dmt/core';
import type { Pack } from '../packs/pack';
import { isOnGround, toMsl } from './heights';
import { vehicleIcon } from '../vehicles/icons';

export interface RenderOptions {
  /** Vertical exaggeration: displayed height = MSL height × this (matches scene.verticalExaggeration). */
  exaggeration: number;
}

export interface RenderedProject {
  dataSource: CustomDataSource;
  /** Densified MSL tracks per vehicle id (for picking, export, follow camera). */
  tracks: Map<string, TrackSample[]>;
  vehicleEntities: Map<string, Entity>;
}

const ON_TOP = Number.POSITIVE_INFINITY; // disableDepthTestDistance: never hidden by terrain
const jd = (ms: number) => JulianDate.fromDate(new Date(ms));
const css = (c: string | undefined, fallback: string) => Color.fromCssColorString(c ?? fallback);

function timeWindow(a: Annotation): TimeIntervalCollection | undefined {
  if (a.visibleFrom === undefined && a.visibleTo === undefined) return undefined;
  return new TimeIntervalCollection([
    new TimeInterval({
      start: jd(a.visibleFrom ?? -8.64e15),
      stop: jd(a.visibleTo ?? 8.64e15),
    }),
  ]);
}

async function vehicleTrack(v: Vehicle, packs: Pack[]): Promise<TrackSample[]> {
  const msl = await Promise.all(v.waypoints.map(async (w) => ({ t: w.t, lat: w.lat, lon: w.lon, alt: await toMsl(w, packs) })));
  return sampleTrack(msl, v.interpolation, 2);
}

function addVehicle(ds: CustomDataSource, v: Vehicle, track: TrackSample[], e: number, project: Project): Entity {
  const position = new SampledPositionProperty();
  position.forwardExtrapolationType = ExtrapolationType.HOLD;
  position.backwardExtrapolationType = ExtrapolationType.HOLD;
  position.setInterpolationOptions({ interpolationAlgorithm: LinearApproximation, interpolationDegree: 1 });
  for (const s of track) position.addSample(jd(s.t), Cartesian3.fromDegrees(s.lon, s.lat, s.alt * e));
  const color = css(v.color, '#e5533d');
  const entity = ds.entities.add({
    id: `vehicle:${v.id}`,
    name: v.name,
    position,
    orientation: new VelocityOrientationProperty(position),
    billboard: {
      image: vehicleIcon(v.type, v.color),
      // Icon "up" follows the direction of travel.
      alignedAxis: new VelocityVectorProperty(position, true),
      width: 40,
      height: 40,
      disableDepthTestDistance: ON_TOP,
    },
    label: {
      text: v.name,
      font: '600 13px system-ui, sans-serif',
      fillColor: Color.WHITE,
      outlineColor: Color.BLACK,
      outlineWidth: 3,
      style: LabelStyle.FILL_AND_OUTLINE,
      pixelOffset: new Cartesian2(0, -30),
      disableDepthTestDistance: ON_TOP,
    },
    path: {
      leadTime: 0,
      trailTime: (project.timeRange.end - project.timeRange.start) / 1000,
      resolution: 30,
      width: 3,
      material: new PolylineOutlineMaterialProperty({ color, outlineColor: Color.BLACK.withAlpha(0.6), outlineWidth: 1 }),
    },
  });
  if (v.type === 'air' && track.length > 1) {
    // Altitude curtain: wall from the ground up to the track, whole route.
    ds.entities.add({
      id: `curtain:${v.id}`,
      wall: {
        positions: track.map((s) => Cartesian3.fromDegrees(s.lon, s.lat, s.alt * e)),
        material: color.withAlpha(0.18),
        outline: false,
      },
    });
  }
  return entity;
}

async function addAnnotation(
  ds: CustomDataSource,
  a: Annotation,
  packs: Pack[],
  e: number,
  vehicles: Map<string, Entity>,
) {
  const availability = timeWindow(a);
  const color = css(a.style.color, '#ffd23f');
  const base = { id: `annotation:${a.id}`, availability };
  const heights = await Promise.all(a.points.map((p) => toMsl(p, packs)));
  const positions = a.points.map((p, i) => Cartesian3.fromDegrees(p.lon, p.lat, heights[i]! * e));
  const ground = a.points.every(isOnGround);

  let position: Cartesian3 | CallbackPositionProperty = positions[0]!;
  if (a.anchor.type === 'vehicle') {
    const target = vehicles.get(a.anchor.vehicleId);
    const { east, north, up } = a.anchor.offset;
    const local = new Cartesian3(east, north, up * e);
    const frame = new Matrix4();
    const scratch = new Cartesian3();
    position = new CallbackPositionProperty((time, result) => {
      const p = target?.position?.getValue(time ?? JulianDate.now(), scratch);
      if (!p) return undefined;
      Transforms.eastNorthUpToFixedFrame(p, undefined, frame);
      return Matrix4.multiplyByPoint(frame, local, result ?? new Cartesian3());
    }, false);
  }

  switch (a.kind) {
    case 'label':
    case 'symbol':
      ds.entities.add({
        ...base,
        position,
        point: {
          pixelSize: a.kind === 'symbol' ? 12 : 7,
          color,
          outlineColor: Color.BLACK,
          outlineWidth: 1.5,
          heightReference: ground && a.anchor.type === 'fixed' ? HeightReference.CLAMP_TO_GROUND : HeightReference.NONE,
          disableDepthTestDistance: ON_TOP,
        },
        label: {
          text: a.style.text ?? a.style.sidc ?? '',
          font: `600 ${a.style.fontSize ?? 15}px system-ui, sans-serif`,
          fillColor: color,
          outlineColor: Color.BLACK,
          outlineWidth: 3,
          style: LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: VerticalOrigin.BOTTOM,
          horizontalOrigin: HorizontalOrigin.CENTER,
          pixelOffset: new Cartesian2(0, -10),
          heightReference: ground && a.anchor.type === 'fixed' ? HeightReference.CLAMP_TO_GROUND : HeightReference.NONE,
          disableDepthTestDistance: ON_TOP,
          scaleByDistance: new NearFarScalar(2_000, 1.1, 400_000, 0.6),
        },
      });
      break;
    case 'line':
    case 'arrow':
      ds.entities.add({
        ...base,
        polyline: {
          positions,
          width: a.kind === 'arrow' ? (a.style.width ?? 14) : (a.style.width ?? 3),
          arcType: ArcType.GEODESIC,
          clampToGround: ground,
          material: a.kind === 'arrow' ? new PolylineArrowMaterialProperty(color) : new ColorMaterialProperty(color),
        },
      });
      break;
    case 'polygon': {
      const fill = css(a.style.fillColor, '#ff000055');
      ds.entities.add({
        ...base,
        polygon: {
          hierarchy: new PolygonHierarchy(positions),
          perPositionHeight: !ground,
          heightReference: ground ? HeightReference.CLAMP_TO_GROUND : HeightReference.NONE,
          extrudedHeight: a.style.extrudeTo !== undefined ? a.style.extrudeTo * e : undefined,
          material: fill,
          outline: true,
          outlineColor: fill.withAlpha(1),
          arcType: ArcType.GEODESIC,
        },
      });
      break;
    }
    case 'ring': {
      const fill = css(a.style.fillColor, '#ffd23f33');
      ds.entities.add({
        ...base,
        position: positions[0]!,
        ellipse: {
          semiMajorAxis: a.style.radius ?? 5_000,
          semiMinorAxis: a.style.radius ?? 5_000,
          height: ground ? undefined : heights[0]! * e,
          heightReference: ground ? HeightReference.CLAMP_TO_GROUND : HeightReference.NONE,
          extrudedHeight: a.style.extrudeTo !== undefined ? a.style.extrudeTo * e : undefined,
          material: fill,
          outline: true,
          outlineColor: color,
        },
      });
      break;
    }
  }
}

/**
 * Builds Cesium entities for a project in one data source. AGL heights are resolved against
 * the packs first, then every height is multiplied by the exaggeration so objects line up
 * with the exaggerated terrain.
 */
export async function renderProject(viewer: Viewer, project: Project, packs: Pack[], o: RenderOptions): Promise<RenderedProject> {
  const ds = new CustomDataSource(`project:${project.id}`);
  const tracks = new Map<string, TrackSample[]>();
  const vehicleEntities = new Map<string, Entity>();
  const visibleLayers = new Set(project.layers.filter((l) => l.visible).map((l) => l.id));

  for (const v of project.vehicles) {
    const track = await vehicleTrack(v, packs);
    tracks.set(v.id, track);
    vehicleEntities.set(v.id, addVehicle(ds, v, track, o.exaggeration, project));
  }
  for (const a of project.annotations) {
    if (!visibleLayers.has(a.layerId)) continue;
    await addAnnotation(ds, a, packs, o.exaggeration, vehicleEntities);
  }
  await viewer.dataSources.add(ds);
  return { dataSource: ds, tracks, vehicleEntities };
}
