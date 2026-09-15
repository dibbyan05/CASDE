// Globe View uses CesiumJS. The Three.js scene remains in use for Sky Map View.
const PLANET_INFO = {
  Moon: [
    ['Average distance from Earth', '384,400 km (0.00257 AU)'], ['Diameter', '3,474.8 km'], ['Mass', '7.342 × 10²² kg'],
    ['Orbital period', '27.3 Earth days'], ['Rotation period', '27.3 Earth days (synchronous)'], ['Surface gravity', '1.62 m/s² (about 16.5% of Earth’s)'],
    ['Average surface temperature', '−20 °C (about −173 °C to 127 °C)'],
    ['Atmosphere', 'Extremely thin exosphere: helium, neon, argon, hydrogen, and sodium'],
    ['Notable features', 'Earth’s only natural satellite; tidally locked; heavily cratered; water ice in permanently shadowed polar craters']
  ],
  Mercury: [
    ['Distance from Sun', '57.9 million km (0.39 AU)'], ['Diameter', '4,879 km'], ['Mass', '3.30 × 10²³ kg'],
    ['Orbital period', '88 Earth days'], ['Rotation period', '58.6 Earth days'], ['Moons', '0'],
    ['Average surface temperature', '167 °C (−173 °C to 427 °C)'],
    ['Atmosphere', 'Extremely thin exosphere: oxygen, sodium, hydrogen, helium, potassium'],
    ['Notable features', 'Smallest planet; heavily cratered; large iron core']
  ],
  Venus: [
    ['Distance from Sun', '108.2 million km (0.72 AU)'], ['Diameter', '12,104 km'], ['Mass', '4.87 × 10²⁴ kg'],
    ['Orbital period', '225 Earth days'], ['Rotation period', '243 Earth days (retrograde)'], ['Moons', '0'],
    ['Average surface temperature', '464 °C'], ['Atmosphere', 'CO₂ (96.5%), nitrogen, and sulfuric-acid clouds'],
    ['Notable features', 'Hottest planet; extreme greenhouse effect; rotates backward; Earth-sized']
  ],
  Mars: [
    ['Distance from Sun', '227.9 million km (1.52 AU)'], ['Diameter', '6,779 km'], ['Mass', '6.42 × 10²³ kg'],
    ['Orbital period', '687 Earth days'], ['Rotation period', '24.6 hours'], ['Moons', '2 (Phobos, Deimos)'],
    ['Average surface temperature', '−65 °C'], ['Atmosphere', 'CO₂ (95%), nitrogen, and argon'],
    ['Notable features', 'Red Planet; Olympus Mons; Valles Marineris']
  ],
  Jupiter: [
    ['Distance from Sun', '778.5 million km (5.20 AU)'], ['Diameter', '139,820 km'], ['Mass', '1.90 × 10²⁷ kg'],
    ['Orbital period', '11.86 Earth years'], ['Rotation period', '9.9 hours'], ['Moons', '95 confirmed (including Io, Europa, Ganymede, Callisto)'],
    ['Average cloud-top temperature', '−110 °C'], ['Atmosphere', 'Hydrogen and helium'],
    ['Notable features', 'Largest planet; Great Red Spot; faint ring system']
  ],
  Saturn: [
    ['Distance from Sun', '1.43 billion km (9.58 AU)'], ['Diameter', '116,460 km'], ['Mass', '5.68 × 10²⁶ kg'],
    ['Orbital period', '29.4 Earth years'], ['Rotation period', '10.7 hours'], ['Moons', '146 confirmed (including Titan, Enceladus)'],
    ['Average cloud-top temperature', '−140 °C'], ['Atmosphere', 'Hydrogen and helium'],
    ['Notable features', 'Bright ice-and-rock rings; least dense planet']
  ],
  Uranus: [
    ['Distance from Sun', '2.87 billion km (19.2 AU)'], ['Diameter', '50,724 km'], ['Mass', '8.68 × 10²⁵ kg'],
    ['Orbital period', '84 Earth years'], ['Rotation period', '17.2 hours (retrograde)'], ['Moons', '28 confirmed (including Titania, Oberon)'],
    ['Average temperature', '−195 °C'], ['Atmosphere', 'Hydrogen, helium, and methane'],
    ['Notable features', 'Ice giant; rotates on its side (98° tilt); faint rings']
  ],
  Neptune: [
    ['Distance from Sun', '4.50 billion km (30.05 AU)'], ['Diameter', '49,244 km'], ['Mass', '1.02 × 10²⁶ kg'],
    ['Orbital period', '164.8 Earth years'], ['Rotation period', '16.1 hours'], ['Moons', '16 confirmed (including Triton)'],
    ['Average temperature', '−200 °C'], ['Atmosphere', 'Hydrogen, helium, and methane'],
    ['Notable features', 'Windiest planet (up to 2,100 km/h); ice giant; retrograde Triton']
  ]
};
const MOON_VIEW_DISTANCE = 9000000;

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
    // Cesium's built-in Moon is a true lunar ellipsoid with its bundled surface texture.
    this.viewer.scene.moon = new Cesium.Moon({ ellipsoid: Cesium.Ellipsoid.MOON, onlySunLighting: true });
    this.viewer.camera.setView({ destination: Cesium.Cartesian3.fromDegrees(0, 15, 25000000) });
    this.createMoonViewer();
    const cloudLayer = new Cesium.ImageryLayer(new Cesium.SingleTileImageryProvider({
      url: '/assets/textures/earth_clouds.png', rectangle: Cesium.Rectangle.MAX_VALUE
    }), { alpha: 0.35, show: false });
    this.viewer.imageryLayers.add(cloudLayer);
    this.clouds = { get visible() { return cloudLayer.show; }, set visible(value) { cloudLayer.show = Boolean(value); } };
    this.satEntities = new Map();
    this.satellitesVisible = true;
    this.focusedSatellite = null;
    this.orbitTrail = null;
    this.starPoints = new Cesium.PointPrimitiveCollection();
    this.viewer.scene.primitives.add(this.starPoints);
    this.starCatalog = [];
    this.lastStarUpdate = 0;
    this.solarSystemPoints = new Cesium.PointPrimitiveCollection();
    this.viewer.scene.primitives.add(this.solarSystemPoints);
    this.solarSystemLabels = new Cesium.LabelCollection();
    this.viewer.scene.primitives.add(this.solarSystemLabels);
    this.solarSystemBodies = [
      { name: 'Moon', color: Cesium.Color.LIGHTGRAY, size: 9 },
      { name: 'Mercury', color: Cesium.Color.GRAY, size: 5 },
      { name: 'Venus', color: Cesium.Color.SANDYBROWN, size: 7 },
      { name: 'Mars', color: Cesium.Color.ORANGERED, size: 6 },
      { name: 'Jupiter', color: Cesium.Color.ORANGE, size: 10 },
      { name: 'Saturn', color: Cesium.Color.KHAKI, size: 9 },
      { name: 'Uranus', color: Cesium.Color.LIGHTCYAN, size: 6 },
      { name: 'Neptune', color: Cesium.Color.ROYALBLUE, size: 6 },
      { name: 'Pluto', color: Cesium.Color.LIGHTSLATEGRAY, size: 4 }
    ];
    this.solarSystemBodies.forEach((body) => {
      body.point = this.solarSystemPoints.add({
        position: Cesium.Cartesian3.ZERO,
        pixelSize: body.size,
        color: body.color,
        outlineColor: Cesium.Color.BLACK,
        outlineWidth: 1,
        id: { celestialBody: body }
      });
      body.label = this.solarSystemLabels.add({
        text: body.name,
        position: Cesium.Cartesian3.ZERO,
        font: '13px sans-serif',
        fillColor: body.color,
        outlineColor: Cesium.Color.BLACK,
        outlineWidth: 2,
        style: Cesium.LabelStyle.FILL_AND_OUTLINE,
        pixelOffset: new Cesium.Cartesian2(10, -8),
        horizontalOrigin: Cesium.HorizontalOrigin.LEFT,
        verticalOrigin: Cesium.VerticalOrigin.CENTER
      });
    });
    this.selectedSatellite = null;
    this.lastInfoRefresh = 0;
    this.transitionTimer = null;

    const handler = new Cesium.ScreenSpaceEventHandler(this.viewer.scene.canvas);
    handler.setInputAction((click) => {
      const picked = this.viewer.scene.pick(click.position)?.id;
      const satellite = picked?.satellite;
      if (satellite) this.showSatelliteInfo(satellite);
      if (picked?.star) this.showStarInfo(picked.star);
      if (picked?.celestialBody) this.showCelestialBodyInfo(picked.celestialBody);
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
    document.getElementById('info-card-close').addEventListener('click', () => { this.selectedSatellite = null; });
  }

  update(date) {
    this.viewer.clock.currentTime = window.Cesium.JulianDate.fromDate(date);
    // HYG positions are equatorial coordinates; rotate them by sidereal time.
    if (this.starCatalog.length && Date.now() - this.lastStarUpdate >= 1000) this.updateStarPositions(date);
    if (window.Astronomy) {
      this.updateSolarSystemBodies(date);
    }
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

  updateSolarSystemBodies(date) {
    const Astronomy = window.Astronomy;
    const radius = 250000000;
    const julianDate = date.getTime() / 86400000 + 2440587.5;
    const daysSinceJ2000 = julianDate - 2451545.0;
    const gmstRadians = ((280.46061837 + 360.98564736629 * daysSinceJ2000) % 360 + 360) % 360 * Math.PI / 180;
    this.solarSystemBodies.forEach((body) => {
      const vector = Astronomy.GeoVector(Astronomy.Body[body.name], date, true);
      const distanceAu = Math.hypot(vector.x, vector.y, vector.z);
      const x = vector.x / distanceAu;
      const y = vector.y / distanceAu;
      body.distanceAu = distanceAu;
      body.point.position = new window.Cesium.Cartesian3(
        radius * (x * Math.cos(gmstRadians) + y * Math.sin(gmstRadians)),
        radius * (-x * Math.sin(gmstRadians) + y * Math.cos(gmstRadians)),
        radius * vector.z / distanceAu
      );
      body.label.position = body.point.position;
    });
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
            width: 32,
            height: 32,
            verticalOrigin: Cesium.VerticalOrigin.CENTER
          },
          label: {
            text: satellite.name,
            font: '14px monospace',
            fillColor: Cesium.Color.WHITE,
            outlineColor: Cesium.Color.BLACK,
            outlineWidth: 2,
            style: Cesium.LabelStyle.FILL_AND_OUTLINE,
            showBackground: true,
            backgroundColor: Cesium.Color.fromAlpha(Cesium.Color.BLACK, 0.72),
            pixelOffset: new Cesium.Cartesian2(16, -16),
            scale: 1
          }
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
    this.highlightSatellite(satellite);
    this.renderSatelliteInfo(satellite);
    this.lastInfoRefresh = Date.now();
    document.getElementById('info-card').style.display = 'block';
  }

  focusSatellite(satellite) {
    if (!Number.isFinite(satellite.latitude) || !Number.isFinite(satellite.longitude)) return;
    this.showSatelliteInfo(satellite);
    this.buildOrbitTrail(satellite);
    this.viewer.camera.flyTo({
      destination: window.Cesium.Cartesian3.fromDegrees(
        satellite.longitude,
        satellite.latitude,
        satellite.altitudeKm * 1000 + 3500000
      ),
      duration: 1.2
    });
  }

  highlightSatellite(satellite) {
    if (this.focusedSatellite && this.satEntities.get(this.focusedSatellite)?.billboard) {
      const previousBillboard = this.satEntities.get(this.focusedSatellite).billboard;
      previousBillboard.scale = 1;
      previousBillboard.color = window.Cesium.Color.WHITE;
    }
    this.focusedSatellite = satellite;
    const entity = this.satEntities.get(satellite);
    if (entity?.billboard) {
      entity.billboard.scale = 1.8;
      entity.billboard.color = window.Cesium.Color.CYAN;
    }
  }

  buildOrbitTrail(satellite) {
    const Cesium = window.Cesium;
    if (this.orbitTrail) this.viewer.entities.remove(this.orbitTrail);
    const positions = [];
    const start = new Date();
    for (let minutes = 0; minutes <= 90; minutes += 5) {
      const date = new Date(start.getTime() + minutes * 60000);
      const position = window.satellite.propagate(satellite.satrec, date).position;
      if (!position) continue;
      const geo = window.satellite.eciToGeodetic(position, window.satellite.gstime(date));
      positions.push(Cesium.Cartesian3.fromDegrees(
        window.satellite.degreesLong(geo.longitude),
        window.satellite.degreesLat(geo.latitude),
        geo.height * 1000
      ));
    }
    this.orbitTrail = this.viewer.entities.add({
      polyline: {
        positions,
        width: 2,
        material: new Cesium.PolylineGlowMaterialProperty({
          color: Cesium.Color.CYAN,
          glowPower: 0.2
        })
      }
    });
  }

  clearSatelliteFocus() {
    if (this.orbitTrail) this.viewer.entities.remove(this.orbitTrail);
    this.orbitTrail = null;
    const entity = this.focusedSatellite && this.satEntities.get(this.focusedSatellite);
    if (entity?.billboard) {
      entity.billboard.scale = 1;
      entity.billboard.color = window.Cesium.Color.WHITE;
    }
    this.focusedSatellite = null;
  }

  createMoonViewer() {
    const Cesium = window.Cesium;
    this.moonContainer = document.createElement('div');
    this.moonContainer.id = 'moon-cesium-container';
    document.getElementById('app').appendChild(this.moonContainer);
    const moonGlobe = new Cesium.Globe(Cesium.Ellipsoid.MOON);
    moonGlobe.enableLighting = true;
    moonGlobe.imageryLayers.addImageryProvider(new Cesium.SingleTileImageryProvider({
      url: '/assets/textures/moon.jpg',
      rectangle: Cesium.Rectangle.MAX_VALUE
    }));
    this.moonViewer = new Cesium.Viewer(this.moonContainer, {
      globe: moonGlobe, baseLayer: false, animation: false, baseLayerPicker: false, fullscreenButton: false,
      geocoder: false, homeButton: false, infoBox: false, navigationHelpButton: false,
      sceneModePicker: false, selectionIndicator: false, timeline: false, shouldAnimate: true
    });
    this.moonViewer.scene.screenSpaceCameraController.enableZoom = false;
    this.moonViewer.scene.skyBox.show = true;
    this.moonViewer.scene.moon.show = false;
    this.moonViewer.camera.setView({
      destination: new Cesium.Cartesian3(0, -MOON_VIEW_DISTANCE, 0),
      orientation: { heading: 0, pitch: -Cesium.Math.PI_OVER_TWO, roll: 0 }
    });
    this.earthFromMoon = this.moonViewer.entities.add({
      position: new Cesium.Cartesian3(0, 0, 12000000),
      point: { pixelSize: 10, color: Cesium.Color.DEEPSKYBLUE, outlineColor: Cesium.Color.WHITE, outlineWidth: 1 },
      label: { text: 'Earth', font: '14px sans-serif', fillColor: Cesium.Color.WHITE, showBackground: true, pixelOffset: new Cesium.Cartesian2(10, -8) },
      id: { earthFromMoon: true }
    });
    const moonHandler = new Cesium.ScreenSpaceEventHandler(this.moonViewer.scene.canvas);
    moonHandler.setInputAction((click) => {
      if (this.moonViewer.scene.pick(click.position)?.id?.earthFromMoon) this.showEarthFromMoonInfo();
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
  }

  stopFollowing() {
    this.clearSatelliteFocus();
    this.selectedSatellite = null;
    document.getElementById('info-card').style.display = 'none';
    this.viewer.camera.flyTo({
      destination: window.Cesium.Cartesian3.fromDegrees(0, 15, 25000000),
      duration: 0.8
    });
  }

  showStarInfo(star) {
    this.selectedSatellite = null;
    const visibility = star.mag < 1 ? 'very bright' : star.mag < 4 ? 'visible to the naked eye' : 'faint';
    document.getElementById('info-card-content').innerHTML = `<h3>${star.name || 'Unnamed star'}</h3><p>Type: Star</p><p>Magnitude: ${star.mag.toFixed(2)} (${visibility})</p><p>Right ascension: ${star.ra.toFixed(2)}h</p><p>Declination: ${star.dec.toFixed(2)}°</p>`;
    document.getElementById('info-card').style.display = 'block';
  }

  showCelestialBodyInfo(body) {
    this.selectedSatellite = null;
    const distance = body.distanceAu?.toFixed(4) ?? '—';
    const facts = PLANET_INFO[body.name];
    document.getElementById('info-card-content').innerHTML =
      '<h3>' + body.name + '</h3><p>Type: Solar-system body</p><p>Distance from Earth: ' +
      distance + ' AU</p><p>Position: live ephemeris</p>' +
      (facts ? facts.map(([label, value]) => `<p>${label}: ${value}</p>`).join('') : '') +
      (body.name === 'Moon' ? '<button id="btn-go-moon" class="info-card-action" type="button">Go to Moon</button>' : '');
    document.getElementById('info-card').style.display = 'block';
    document.getElementById('btn-go-moon')?.addEventListener('click', () => this.goToMoon());
  }

  showEarthFromMoonInfo() {
    document.getElementById('info-card-content').innerHTML = '<h3>Earth</h3><p>Type: Planet</p><p>Viewed from the Moon</p><button id="btn-go-earth" class="info-card-action" type="button">Return to Earth</button>';
    document.getElementById('info-card').style.display = 'block';
    document.getElementById('btn-go-earth').addEventListener('click', () => this.returnToEarth());
  }

  showMoonViewInfo() {
    document.getElementById('info-card-content').innerHTML = '<h3>Moon</h3><p>Exploration mode</p><p>Use the globe controls to zoom and inspect the lunar surface.</p><button id="btn-return-earth" class="info-card-action" type="button">Return to Earth</button>';
    document.getElementById('info-card').style.display = 'block';
    document.getElementById('btn-return-earth').addEventListener('click', () => this.returnToEarth());
  }

  goToMoon() {
    const Cesium = window.Cesium;
    const duration = 2.4;
    const easingFunction = Cesium.EasingFunction.QUADRATIC_IN_OUT;
    this.showMoonViewInfo();
    window.clearTimeout(this.transitionTimer);
    this.viewer.camera.cancelFlight();
    this.moonViewer.camera.cancelFlight();
    this.container.classList.add('planet-transition-out');
    this.moonContainer.style.display = 'block';
    this.viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(0, 15, 120000000),
      orientation: { heading: 0, pitch: -Cesium.Math.PI_OVER_TWO, roll: 0 },
      duration,
      easingFunction
    });
    this.moonViewer.camera.setView({
      destination: new Cesium.Cartesian3(0, -28000000, 0),
      orientation: { heading: 0, pitch: -Cesium.Math.PI_OVER_TWO, roll: 0 }
    });
    requestAnimationFrame(() => this.moonContainer.classList.add('is-active'));
    this.moonViewer.camera.flyTo({
      destination: new Cesium.Cartesian3(0, -MOON_VIEW_DISTANCE, 0),
      orientation: { heading: 0, pitch: -Cesium.Math.PI_OVER_TWO, roll: 0 },
      duration,
      easingFunction
    });
    this.transitionTimer = window.setTimeout(() => { this.container.style.display = 'none'; }, duration * 1000);
  }

  returnToEarth() {
    const Cesium = window.Cesium;
    const duration = 2.4;
    const easingFunction = Cesium.EasingFunction.QUADRATIC_IN_OUT;
    document.getElementById('info-card').style.display = 'none';
    document.getElementById('info-card-content').replaceChildren();
    window.clearTimeout(this.transitionTimer);
    this.viewer.camera.cancelFlight();
    this.moonViewer.camera.cancelFlight();
    this.container.style.display = 'block';
    this.container.classList.add('planet-transition-in');
    this.moonContainer.classList.remove('is-active');
    this.moonViewer.camera.flyTo({
      destination: new Cesium.Cartesian3(0, -28000000, 0),
      orientation: { heading: 0, pitch: -Cesium.Math.PI_OVER_TWO, roll: 0 },
      duration,
      easingFunction
    });
    this.viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(0, 15, 25000000),
      orientation: { heading: 0, pitch: -Cesium.Math.PI_OVER_TWO, roll: 0 },
      duration,
      easingFunction
    });
    this.transitionTimer = window.setTimeout(() => {
      this.moonContainer.style.display = 'none';
      this.container.classList.remove('planet-transition-out', 'planet-transition-in');
    }, duration * 1000);
  }

  focusCelestialBody(body) {
    if (!body?.point?.position) return;
    const Cesium = window.Cesium;
    const camera = this.viewer.camera;
    const direction = Cesium.Cartesian3.normalize(
      Cesium.Cartesian3.subtract(body.point.position, camera.positionWC, new Cesium.Cartesian3()),
      new Cesium.Cartesian3()
    );
    const referenceUp = Math.abs(direction.z) > 0.98 ? Cesium.Cartesian3.UNIT_Y : Cesium.Cartesian3.UNIT_Z;
    const right = Cesium.Cartesian3.normalize(
      Cesium.Cartesian3.cross(direction, referenceUp, new Cesium.Cartesian3()),
      new Cesium.Cartesian3()
    );
    const up = Cesium.Cartesian3.normalize(
      Cesium.Cartesian3.cross(right, direction, new Cesium.Cartesian3()),
      new Cesium.Cartesian3()
    );
    this.showCelestialBodyInfo(body);
    // Keep the globe in frame and rotate the viewer toward the body's live ephemeris position.
    camera.flyTo({
      destination: camera.positionWC,
      orientation: { direction, up },
      duration: 0.8
    });
  }

  renderSatelliteInfo(satellite) {
    const image = satellite.imageUrl
      ? `<img class="satellite-card-image" src="${satellite.imageUrl}" alt="${satellite.type || 'Satellite'} satellite" />`
      : '';
    document.getElementById('info-card-content').innerHTML = `${image}<h3>${satellite.name}</h3><p>Type: Satellite</p><p>Altitude: ${satellite.altitudeKm?.toFixed(0) ?? '—'} km</p><p>Latitude: ${satellite.latitude?.toFixed(4) ?? '—'}°</p><p>Longitude: ${satellite.longitude?.toFixed(4) ?? '—'}°</p><p>Updated: ${new Date().toISOString().slice(11, 19)} UTC</p>`;
  }

  setSatelliteVisible(visible) {
    this.satellitesVisible = Boolean(visible);
    this.satEntities.forEach((entity) => { entity.show = this.satellitesVisible; });
  }
  setStarsVisible(visible) {
    const show = Boolean(visible);
    if (this.starPoints) this.starPoints.show = show;
    if (this.solarSystemPoints) this.solarSystemPoints.show = show;
    if (this.solarSystemLabels) this.solarSystemLabels.show = show;
  }
  setVisible(visible) {
    this.container.style.display = visible ? 'block' : 'none';
    if (!visible) this.moonContainer.style.display = 'none';
  }
}
