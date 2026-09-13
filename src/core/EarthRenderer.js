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
    // Occlude satellite billboards when they are on the far side of the globe.
    this.viewer.scene.globe.depthTestAgainstTerrain = true;
    this.viewer.camera.setView({ destination: Cesium.Cartesian3.fromDegrees(0, 15, 25000000) });

    const cloudLayer = new Cesium.ImageryLayer(new Cesium.SingleTileImageryProvider({
      url: '/assets/textures/earth_clouds.png', rectangle: Cesium.Rectangle.MAX_VALUE
    }), { alpha: 0.35, show: false });
    this.viewer.imageryLayers.add(cloudLayer);
    this.clouds = { get visible() { return cloudLayer.show; }, set visible(value) { cloudLayer.show = Boolean(value); } };
    this.satEntities = new Map();
    this.satellitesVisible = true;
    this.starPoints = new Cesium.PointPrimitiveCollection();
    this.viewer.scene.primitives.add(this.starPoints);
    this.starCatalog = [];
    this.lastStarUpdate = 0;
    this.selectedSatellite = null;
    this.lastInfoRefresh = 0;

    const handler = new Cesium.ScreenSpaceEventHandler(this.viewer.scene.canvas);
    handler.setInputAction((click) => {
      const picked = this.viewer.scene.pick(click.position)?.id;
      const satellite = picked?.satellite;
      if (satellite) this.showSatelliteInfo(satellite);
      if (picked?.star) this.showStarInfo(picked.star);
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
    document.getElementById('info-card-close').addEventListener('click', () => { this.selectedSatellite = null; });
  }

  update(date) {
    this.viewer.clock.currentTime = window.Cesium.JulianDate.fromDate(date);
    // HYG positions are equatorial coordinates; rotate them by sidereal time.
    if (this.starCatalog.length && Date.now() - this.lastStarUpdate >= 1000) this.updateStarPositions(date);
  }

  // Places the catalog on a distant celestial sphere so stars surround the globe.
  setStarCatalog(stars) {
    const Cesium = window.Cesium;
    const radius = 250000000;
    this.starPoints.removeAll();
    this.starCatalog = [];
    stars.forEach((star) => {
      if (!Number.isFinite(star.ra) || !Number.isFinite(star.dec) || !Number.isFinite(star.mag)) return;
      const brightness = Math.max(0.35, Math.min(1, 1 - (star.mag - 1) * 0.12));
      const point = this.starPoints.add({
        position: Cesium.Cartesian3.ZERO,
        pixelSize: Math.max(1, 4 - star.mag * 0.45),
        color: new Cesium.Color(1, 1, 1, brightness),
        id: { star }
      });
      this.starCatalog.push({ point, ra: star.ra, dec: star.dec, radius });
    });
    this.starPoints.show = true;
    this.viewer.scene.skyBox.show = false;
    this.updateStarPositions(new Date());
  }

  updateStarPositions(date) {
    const julianDate = date.getTime() / 86400000 + 2440587.5;
    const daysSinceJ2000 = julianDate - 2451545.0;
    const gmstRadians = ((280.46061837 + 360.98564736629 * daysSinceJ2000) % 360 + 360) % 360 * Math.PI / 180;
    this.starCatalog.forEach((star) => {
      const hourAngle = star.ra / 24 * Math.PI * 2 - gmstRadians;
      const declination = star.dec * Math.PI / 180;
      star.point.position = new window.Cesium.Cartesian3(
        star.radius * Math.cos(declination) * Math.cos(hourAngle),
        star.radius * Math.cos(declination) * Math.sin(hourAngle),
        star.radius * Math.sin(declination)
      );
    });
    this.lastStarUpdate = Date.now();
  }

  updateSatellites(satellites) {
    const Cesium = window.Cesium;
    const active = new Set();
    satellites.forEach((satellite) => {
      if (!Number.isFinite(satellite.latitude) || !Number.isFinite(satellite.longitude)) return;
      active.add(satellite);
      let entity = this.satEntities.get(satellite);
      if (!entity) {
        entity = this.viewer.entities.add({
          billboard: {
            image: satellite.iconUrl,
            color: Cesium.Color.WHITE,
            width: 24,
            height: 24,
            verticalOrigin: Cesium.VerticalOrigin.CENTER
          },
          label: { text: satellite.name, font: '12px monospace', fillColor: Cesium.Color.WHITE, showBackground: true, pixelOffset: new Cesium.Cartesian2(10, -10), scale: 0.7 }
        });
        entity.satellite = satellite;
        this.satEntities.set(satellite, entity);
      }
      entity.position = Cesium.Cartesian3.fromDegrees(satellite.longitude, satellite.latitude, satellite.altitudeKm * 1000);
      entity.show = this.satellitesVisible;
    });
    this.satEntities.forEach((entity, satellite) => {
      if (!active.has(satellite)) { this.viewer.entities.remove(entity); this.satEntities.delete(satellite); }
    });

    // SatelliteEngine refreshes coordinates once a second; keep the open card in sync.
    if (this.selectedSatellite && document.getElementById('info-card').style.display !== 'none' && Date.now() - this.lastInfoRefresh >= 1000) {
      this.renderSatelliteInfo(this.selectedSatellite);
      this.lastInfoRefresh = Date.now();
    }
  }

  showSatelliteInfo(satellite) {
    this.selectedSatellite = satellite;
    this.renderSatelliteInfo(satellite);
    this.lastInfoRefresh = Date.now();
    document.getElementById('info-card').style.display = 'block';
  }

  showStarInfo(star) {
    this.selectedSatellite = null;
    const visibility = star.mag < 1 ? 'very bright' : star.mag < 4 ? 'visible to the naked eye' : 'faint';
    document.getElementById('info-card-content').innerHTML = `<h3>${star.name || 'Unnamed star'}</h3><p>Type: Star</p><p>Magnitude: ${star.mag.toFixed(2)} (${visibility})</p><p>Right ascension: ${star.ra.toFixed(2)}h</p><p>Declination: ${star.dec.toFixed(2)}°</p>`;
    document.getElementById('info-card').style.display = 'block';
  }

  renderSatelliteInfo(satellite) {
    document.getElementById('info-card-content').innerHTML = `<h3>${satellite.name}</h3><p>Type: Satellite</p><p>Altitude: ${satellite.altitudeKm?.toFixed(0) ?? '—'} km</p><p>Latitude: ${satellite.latitude?.toFixed(4) ?? '—'}°</p><p>Longitude: ${satellite.longitude?.toFixed(4) ?? '—'}°</p><p>Updated: ${new Date().toISOString().slice(11, 19)} UTC</p>`;
  }

  setSatelliteVisible(visible) {
    this.satellitesVisible = Boolean(visible);
    this.satEntities.forEach((entity) => { entity.show = this.satellitesVisible; });
  }
  setStarsVisible(visible) { if (this.starPoints) this.starPoints.show = Boolean(visible); }
  setVisible(visible) { this.container.style.display = visible ? 'block' : 'none'; }
}
