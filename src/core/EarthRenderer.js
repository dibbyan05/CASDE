// Globe View uses CesiumJS. The Three.js scene remains in use for Sky Map View.
export class EarthRenderer {
  constructor(scene, timeEngine) {
    this.timeEngine = timeEngine;
    if (!window.Cesium) throw new Error('CesiumJS did not load');
    const Cesium = window.Cesium;
    this.container = document.createElement('div');
    this.container.id = 'cesium-container';
    document.getElementById('app').appendChild(this.container);

    const imagery = new Cesium.SingleTileImageryProvider({
      url: '/assets/textures/earth_day.jpg', rectangle: Cesium.Rectangle.MAX_VALUE
    });
    this.viewer = new Cesium.Viewer(this.container, {
      baseLayer: new Cesium.ImageryLayer(imagery), animation: false, baseLayerPicker: false,
      fullscreenButton: false, geocoder: false, homeButton: false, infoBox: false,
      navigationHelpButton: false, sceneModePicker: false, selectionIndicator: false,
      timeline: false, shouldAnimate: true, terrainProvider: new Cesium.EllipsoidTerrainProvider()
    });
    this.viewer.scene.globe.enableLighting = true;
    this.viewer.scene.globe.dynamicAtmosphereLighting = true;
    this.viewer.camera.setView({ destination: Cesium.Cartesian3.fromDegrees(0, 15, 25000000) });

    const cloudLayer = new Cesium.ImageryLayer(new Cesium.SingleTileImageryProvider({
      url: '/assets/textures/earth_clouds.png', rectangle: Cesium.Rectangle.MAX_VALUE
    }), { alpha: 0.35, show: false });
    this.viewer.imageryLayers.add(cloudLayer);
    this.clouds = { get visible() { return cloudLayer.show; }, set visible(value) { cloudLayer.show = Boolean(value); } };
    this.satEntities = new Map();
    const handler = new Cesium.ScreenSpaceEventHandler(this.viewer.scene.canvas);
    handler.setInputAction((click) => {
      const satellite = this.viewer.scene.pick(click.position)?.id?.satellite;
      if (satellite) this.showSatelliteInfo(satellite);
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
  }

  update(date) { this.viewer.clock.currentTime = window.Cesium.JulianDate.fromDate(date); }

  updateSatellites(satellites) {
    const Cesium = window.Cesium;
    const active = new Set();
    satellites.forEach((satellite) => {
      if (!Number.isFinite(satellite.latitude) || !Number.isFinite(satellite.longitude)) return;
      active.add(satellite);
      let entity = this.satEntities.get(satellite);
      if (!entity) {
        entity = this.viewer.entities.add({
          point: { pixelSize: 8, color: Cesium.Color.GOLD, outlineColor: Cesium.Color.BLACK, outlineWidth: 1 },
          label: { text: satellite.name, font: '12px monospace', fillColor: Cesium.Color.WHITE, showBackground: true, pixelOffset: new Cesium.Cartesian2(10, -10), scale: 0.7 }
        });
        entity.satellite = satellite;
        this.satEntities.set(satellite, entity);
      }
      entity.position = Cesium.Cartesian3.fromDegrees(satellite.longitude, satellite.latitude, satellite.altitudeKm * 1000);
      entity.show = true;
    });
    this.satEntities.forEach((entity, satellite) => {
      if (!active.has(satellite)) { this.viewer.entities.remove(entity); this.satEntities.delete(satellite); }
    });
  }

  showSatelliteInfo(satellite) {
    document.getElementById('info-card-content').innerHTML = `<h3>${satellite.name}</h3><p>Type: Satellite</p><p>Altitude: ${satellite.altitudeKm?.toFixed(0) ?? '—'} km</p><p>Lat/Lon: ${satellite.latitude?.toFixed(2) ?? '—'}°, ${satellite.longitude?.toFixed(2) ?? '—'}°</p>`;
    document.getElementById('info-card').style.display = 'block';
  }

  setSatelliteVisible(visible) { this.satEntities.forEach((entity) => { entity.show = visible; }); }
  setStarsVisible(visible) { this.viewer.scene.skyBox.show = visible; }
  setVisible(visible) { this.container.style.display = visible ? 'block' : 'none'; }
}
