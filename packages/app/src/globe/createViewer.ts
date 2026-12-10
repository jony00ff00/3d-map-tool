import { Viewer, Ion, ImageryLayer, TileMapServiceImageryProvider, buildModuleUrl, Color } from 'cesium';
import 'cesium/Build/Cesium/Widgets/widgets.css';

// Cesium reads this global to find its workers and assets.
(window as unknown as { CESIUM_BASE_URL: string }).CESIUM_BASE_URL = CESIUM_BASE_URL;

/**
 * Creates a Cesium viewer with every online service switched off:
 * no Cesium ion, no Bing imagery, no geocoder, no default widgets.
 * The base layer is Natural Earth II, which ships inside Cesium's own assets.
 */
export function createViewer(container: HTMLElement): Viewer {
  Ion.defaultAccessToken = '';
  const viewer = new Viewer(container, {
    baseLayer: ImageryLayer.fromProviderAsync(
      TileMapServiceImageryProvider.fromUrl(buildModuleUrl('Assets/Textures/NaturalEarthII')),
      {},
    ),
    baseLayerPicker: false,
    geocoder: false,
    homeButton: false,
    sceneModePicker: false,
    navigationHelpButton: false,
    animation: false,
    timeline: false,
    fullscreenButton: false,
    infoBox: false,
    selectionIndicator: false,
  });
  viewer.scene.globe.baseColor = Color.fromCssColorString('#1d3557');
  viewer.scene.globe.enableLighting = false;
  return viewer;
}
