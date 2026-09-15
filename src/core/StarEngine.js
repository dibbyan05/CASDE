import * as THREE from 'three';

export class StarEngine {
  constructor(scene) { this.scene = scene; }

  async loadStars() {
    const response = await fetch('/src/data/hygdata.json');
    if (!response.ok) throw new Error(`Star catalog unavailable (HTTP ${response.status})`);
    // The catalog includes the Sun as “Sol”; it is not a background star in this view.
    this.starsData = (await response.json()).filter((star) => star.name !== 'Sol');
    const positions = [];
    const radius = 400;
    this.starsData.forEach((star) => {
      const ra = star.ra / 24 * 2 * Math.PI;
      const dec = star.dec * Math.PI / 180;
      positions.push(radius * Math.cos(dec) * Math.cos(ra), radius * Math.sin(dec), radius * Math.cos(dec) * Math.sin(ra));
    });
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    this.points = new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0xffffff, size: 1.2, sizeAttenuation: true }));
    this.scene.add(this.points);
  }
}
