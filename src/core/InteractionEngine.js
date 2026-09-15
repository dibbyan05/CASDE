import * as THREE from 'three';

export class InteractionEngine {
  constructor(camera, renderer, satEngine, starEngine, skyMap) {
    this.camera = camera; this.renderer = renderer; this.satEngine = satEngine; this.starEngine = starEngine; this.skyMap = skyMap;
    this.raycaster = new THREE.Raycaster();
    this.raycaster.params.Points.threshold = 1.5;
    this.pointer = new THREE.Vector2();
    this.infoCard = document.getElementById('info-card');
    this.content = document.getElementById('info-card-content');
    renderer.domElement.addEventListener('click', (event) => this.onClick(event));
    document.getElementById('info-card-close').addEventListener('click', () => this.hideCard());
  }

  onClick(event) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const satHit = this.raycaster.intersectObjects(this.satEngine.group.children)[0];
    if (satHit) {
      const sat = this.satEngine.satellites.find((item) => item.marker === satHit.object);
      if (sat) return this.showSatelliteInfo(sat);
    }
    if (this.starEngine.points?.visible) {
      const starHit = this.raycaster.intersectObject(this.starEngine.points)[0];
      if (starHit) return this.showStarInfo(this.starEngine.starsData[starHit.index]);
    }
    const skyHit = this.raycaster.intersectObjects(this.skyMap.group.children).find((hit) => this.skyMap.meshToStarId.has(hit.object));
    if (skyHit) return this.showStarInfo(this.skyMap.stars.find((star) => star.id === this.skyMap.meshToStarId.get(skyHit.object)));
    this.hideCard();
  }

  showSatelliteInfo(sat) {
    const image = sat.imageUrl
      ? `<img class="satellite-card-image" src="${sat.imageUrl}" alt="${sat.type || 'Satellite'} satellite" />`
      : '';
    this.content.innerHTML = `${image}<h3>${sat.name}</h3><p>Type: Satellite</p><p>Altitude: ${sat.altitudeKm?.toFixed(0) ?? '—'} km</p><p>Lat/Lon: ${sat.latitude?.toFixed(2) ?? '—'}°, ${sat.longitude?.toFixed(2) ?? '—'}°</p>`;
    this.showCard();
  }

  showStarInfo(star) {
    if (!star) return;
    const visibility = star.mag < 1 ? 'very bright' : star.mag < 4 ? 'visible to naked eye' : 'faint';
    this.content.innerHTML = `<h3>${star.name || 'Unnamed star'}</h3><p>Type: Star</p><p>Magnitude: ${star.mag} (${visibility})</p><p>RA: ${star.ra.toFixed(2)}h · Dec: ${star.dec.toFixed(2)}°</p>`;
    this.showCard();
  }

  showCard() { this.infoCard.style.display = 'block'; }
  hideCard() { this.infoCard.style.display = 'none'; }
}
