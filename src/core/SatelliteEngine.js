import * as THREE from 'three';
import { cachedFetch } from '../utils/api.js';
import { latLonToVector3 } from '../utils/coords.js';

const GROUP_URLS = {
  stations: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=tle',
  starlink: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=starlink&FORMAT=tle',
  gps: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=gps-ops&FORMAT=tle',
  weather: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=weather&FORMAT=tle'
};
const STARLINK_FALLBACK_URL = 'https://tle.ivanstanojevic.me/api/tle/?search=STARLINK&page=1';

const SATELLITE_ICON_URL = '/assets/icons/fa-satellite.svg';
const SATELLITE_CARD_IMAGES = {
  stations: '/assets/satellite/SPACE-STATION_sat.jpeg',
  starlink: '/assets/satellite/STARLINK_sat.jpeg',
  gps: '/assets/satellite/GPS_sat.jpeg',
  weather: '/assets/satellite/WEATHER_sat.jpeg'
};

export class SatelliteEngine {
  constructor(scene) { this.satellites = []; this.group = new THREE.Group(); scene.add(this.group); }

  async loadGroup(groupName = 'stations', limit = 60) {
    if (!window.satellite) throw new Error('satellite.js did not load');
    let raw;
    try {
      raw = await cachedFetch(`tle_${groupName}`, GROUP_URLS[groupName], 'tle', undefined, {
        suppressWarning: groupName === 'starlink'
      });
    } catch (error) {
      if (groupName !== 'starlink') throw error;
      raw = await cachedFetch('tle_starlink_fallback_v2', STARLINK_FALLBACK_URL, 'tle', async (response) => {
        const payload = await response.json();
        const pages = await Promise.all([2, 3].map(async (page) => {
          const pageResponse = await fetch(`https://tle.ivanstanojevic.me/api/tle/?search=STARLINK&page=${page}`);
          if (!pageResponse.ok) throw new Error(`HTTP ${pageResponse.status}`);
          return pageResponse.json();
        }));
        return [payload, ...pages]
          .flatMap((pageData) => pageData.member)
          .map(({ name, line1, line2 }) => `${name}\n${line1}\n${line2}`)
          .join('\n');
      });
    }
    const lines = raw.trim().split(/\r?\n/);
    this.clear();
    const markerGeo = new THREE.SphereGeometry(0.055, 8, 8);
    const markerMat = new THREE.MeshBasicMaterial({ color: 0xffcc00 });
    for (let i = 0; i < lines.length - 2 && this.satellites.length < limit; i += 3) {
      const [name, line1, line2] = [lines[i].trim(), lines[i + 1].trim(), lines[i + 2].trim()];
      if (!line1.startsWith('1 ') || !line2.startsWith('2 ')) continue;
      const marker = new THREE.Mesh(markerGeo, markerMat);
      this.group.add(marker);
      this.satellites.push({
        name,
        satrec: satellite.twoline2satrec(line1, line2),
        marker,
        iconUrl: SATELLITE_ICON_URL,
        imageUrl: SATELLITE_CARD_IMAGES[groupName],
        type: groupName
      });
    }
  }

  clear() { this.group.clear(); this.satellites = []; }

  update(date) {
    if (!window.satellite) return;
    const gmst = satellite.gstime(date);
    this.satellites.forEach((sat) => {
      const pv = satellite.propagate(sat.satrec, date);
      if (!pv.position) return;
      const geo = satellite.eciToGeodetic(pv.position, gmst);
      const lat = satellite.degreesLat(geo.latitude);
      const lon = satellite.degreesLong(geo.longitude);
      const pos = latLonToVector3(lat, lon, 5 + (geo.height / 6371) * 5);
      sat.marker.position.set(pos.x, pos.y, pos.z);
      sat.latitude = lat; sat.longitude = lon; sat.altitudeKm = geo.height;
    });
  }
}
