import * as THREE from 'three';
import { altAzToDome } from '../utils/coords.js';

export class SkyMapEngine {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    this.observer = null;
    this.meshToStarId = new Map();
    this.showConstellations = true;
    this.lastUpdate = 0;
    this.starGeometry = new THREE.SphereGeometry(0.3, 6, 6);
    this.starMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  }

  setLocation(lat, lon) {
    if (!window.Astronomy) throw new Error('astronomy-engine did not load');
    this.observer = new Astronomy.Observer(lat, lon, 0);
    this.lastUpdate = 0;
  }

  async loadStars() {
    const response = await fetch('/src/data/hygdata.json');
    if (!response.ok) throw new Error(`Sky-map catalog unavailable (HTTP ${response.status})`);
    // The catalog includes the Sun as “Sol”; it is not rendered as a background star.
    this.stars = (await response.json()).filter((star) => star.name !== 'Sol');
  }

  async loadConstellations() {
    const response = await fetch('/src/data/constellations.json');
    if (!response.ok) throw new Error(`Constellation data unavailable (HTTP ${response.status})`);
    this.constellationData = await response.json();
  }

  clear() { this.group.clear(); this.meshToStarId.clear(); }

  update(date) {
    // Rebuilding the horizon dome every animation frame is needlessly expensive;
    // a once-per-second refresh remains visually real-time for sky exploration.
    if (!this.observer || !this.stars || !window.Astronomy || Date.now() - this.lastUpdate < 1000) return;
    this.lastUpdate = Date.now();
    this.clear();
    this.visiblePositions = {};
    this.stars.forEach((star) => {
      const horizon = Astronomy.Horizon(date, this.observer, star.ra, star.dec, 'normal');
      if (horizon.altitude < 0) return;
      const pos = altAzToDome(horizon.altitude, horizon.azimuth, 100);
      const mesh = new THREE.Mesh(this.starGeometry, this.starMaterial);
      mesh.position.set(pos.x, pos.y, pos.z);
      this.group.add(mesh);
      this.visiblePositions[star.id] = pos;
      this.meshToStarId.set(mesh, star.id);
    });
    if (this.showConstellations && this.constellationData) this.drawConstellations();
  }

  drawConstellations() {
    const material = new THREE.LineBasicMaterial({ color: 0x4488ff, opacity: 0.5, transparent: true });
    this.constellationData.forEach((constellation) => constellation.starIdPairs.forEach(([id1, id2]) => {
      const p1 = this.visiblePositions[id1];
      const p2 = this.visiblePositions[id2];
      if (!p1 || !p2) return;
      const geometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(p1.x, p1.y, p1.z), new THREE.Vector3(p2.x, p2.y, p2.z)]);
      this.group.add(new THREE.Line(geometry, material));
    }));
  }
}
