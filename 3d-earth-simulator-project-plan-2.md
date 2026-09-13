# 3D Earth Simulator — Complete Build Spec

**Stack:** HTML + CSS + Vanilla JS (Three.js for rendering)
**Cost:** $0 — all APIs and libraries below are free
**Purpose of this doc:** Hand this file to an AI coding agent (or use it yourself) as a complete, unambiguous spec to build the project end-to-end.

---

## 1. Project Overview

A browser-based 3D globe that renders in real time:
- Earth's actual rotation (synced to UTC / sidereal time)
- Live satellite positions (ISS, Starlink, etc.)
- Live weather overlays (clouds, temperature)
- Real star positions in the night sky (RA/Dec mapped to 3D)
- A first-person **sky map** mode: pick any point on Earth and see exactly what's overhead right now (stars, constellations, horizon)

No backend required. Everything runs client-side except optional CORS proxying.

---

## 2. Tech Stack & Free Resources

| Layer | Tool | Cost | Notes |
|---|---|---|---|
| 3D rendering | **Three.js** (r160+, via CDN) | Free (MIT) | Core WebGL engine |
| Camera controls | **OrbitControls** (Three.js addon) | Free | Included with Three.js |
| Earth textures | **NASA Visible Earth / Blue Marble** | Free, public domain | Day/night/cloud/normal/specular maps |
| Satellite orbital data | **CelesTrak** (`celestrak.org`) | Free, no key | TLE data feeds |
| Orbit propagation | **satellite.js** | Free (MIT) | Converts TLE → lat/lon/alt |
| Weather data | **Open-Meteo** (`open-meteo.com`) | Free, no key | Global weather, no rate limit |
| Weather (alt) | **OpenWeatherMap** | Free tier, API key | Cloud tile overlays |
| Astronomy/star math | **astronomy-engine** | Free (MIT) | Sun/Moon/star/Alt-Az positioning |
| Star catalog | **HYG Database** (GitHub, `astronexus/HYG-Database`) | Free, public domain | ~120k stars: RA, Dec, magnitude, name |
| Constellation lines | **d3-celestial** constellation data (GitHub) | Free, public domain | Line-segment pairs by star ID |
| Geolocation | **Browser Geolocation API** | Free, built-in | For "my location" sky map |
| Time sync | `Date.now()` / `new Date()` | Free | UTC baseline, no API needed |

All CDN links needed:
```
https://unpkg.com/three@0.160.0/build/three.module.js
https://unpkg.com/three@0.160.0/examples/jsm/controls/OrbitControls.js
https://unpkg.com/satellite.js@5.0.0/dist/satellite.min.js
https://unpkg.com/astronomy-engine@2.1.19/astronomy.js
```

### Exact texture download URLs (verified, direct-download, free & attribution-only license)

Source: **Solar System Scope textures** (`solarsystemscope.com/textures`) — built from NASA imagery data, distributed under **CC Attribution 4.0**, free for commercial and non-commercial use with credit. These are the same textures used in most public Three.js Earth tutorials, so they're a safe, stable choice for an agent to fetch directly.

| File needed | Direct URL (2k, good balance of quality/size) |
|---|---|
| `earth_day.jpg` | `https://www.solarsystemscope.com/textures/download/2k_earth_daymap.jpg` |
| `earth_night.jpg` | `https://www.solarsystemscope.com/textures/download/2k_earth_nightmap.jpg` |
| `earth_clouds.png` | `https://www.solarsystemscope.com/textures/download/2k_earth_clouds.jpg` |
| `earth_normal.jpg` | `https://www.solarsystemscope.com/textures/download/2k_earth_normal_map.tif` |
| `earth_specular.jpg` | `https://www.solarsystemscope.com/textures/download/2k_earth_specular_map.tif` |

For higher resolution (8k versions, larger file size), swap `2k_` for `8k_` in each URL (`8k_earth_daymap.jpg`, etc.) — same file names otherwise.

**Note:** the normal/specular maps are `.tif` — convert to `.jpg`/`.png` on download (e.g. `sips -s format jpeg in.tif --out out.jpg` on macOS, or any image tool/ImageMagick `convert`) since browsers don't reliably render TIFF as a WebGL texture. A simple fetch + convert script:
```bash
curl -L -o earth_day.jpg      https://www.solarsystemscope.com/textures/download/2k_earth_daymap.jpg
curl -L -o earth_night.jpg    https://www.solarsystemscope.com/textures/download/2k_earth_nightmap.jpg
curl -L -o earth_clouds.jpg   https://www.solarsystemscope.com/textures/download/2k_earth_clouds.jpg
curl -L -o earth_normal.tif   https://www.solarsystemscope.com/textures/download/2k_earth_normal_map.tif
curl -L -o earth_specular.tif https://www.solarsystemscope.com/textures/download/2k_earth_specular_map.tif
# requires imagemagick: apt install imagemagick / brew install imagemagick
convert earth_normal.tif earth_normal.jpg
convert earth_specular.tif earth_specular.jpg
```
Attribution required somewhere in the project (e.g. a footer or README credit): "Earth textures by Solar System Scope (solarsystemscope.com/textures), CC BY 4.0, based on NASA imagery."

---

## 3. File Structure

```
earth-simulator/
├── index.html
├── style.css
├── /src
│   ├── main.js                # App bootstrap, mode switching, render loop
│   ├── core/
│   │   ├── TimeEngine.js       # UTC clock, sidereal time calc
│   │   ├── EarthRenderer.js    # Globe mesh, textures, rotation, day/night shader
│   │   ├── SatelliteEngine.js  # TLE fetch + propagation + markers
│   │   ├── WeatherEngine.js    # Weather fetch + overlay
│   │   ├── StarEngine.js       # Star catalog + background starfield (global view)
│   │   └── SkyMapEngine.js     # First-person horizon view from a chosen location
│   ├── data/
│   │   ├── hygdata.json        # Cached/trimmed star catalog (mag < 6, ~9000 stars)
│   │   └── constellations.json # Line-segment pairs for constellation art
│   └── utils/
│       ├── coords.js           # lat/lon <-> Vector3, RA/Dec <-> Alt/Az helpers
│       ├── api.js              # Fetch wrappers, localStorage caching, retry logic
│       └── ui.js                # DOM control bindings
└── /assets
    └── textures/
        ├── earth_day.jpg
        ├── earth_night.jpg
        ├── earth_clouds.png
        ├── earth_normal.jpg
        └── earth_specular.jpg
```

---

## 4. UI / UX Spec

**Layout:**
- Fullscreen canvas (Three.js scene), fixed control panel overlay (top-left, semi-transparent dark background, `position: fixed`).
- Bottom-right: live UTC clock + FPS counter (small, unobtrusive).

**Controls panel contains:**
1. **Mode toggle**: `Globe View` | `Sky Map View` (radio buttons or two buttons, one active state)
2. **Globe View controls** (visible only in Globe mode):
   - Checkbox: Show Satellites
   - Checkbox: Show Weather Layer
   - Checkbox: Show Stars (background)
   - Dropdown: Satellite group (Space Stations / Starlink / GPS / Weather Sats) — maps to different CelesTrak `GROUP=` query params
3. **Sky Map View controls** (visible only in Sky Map mode):
   - Button: "Use My Location" (calls Geolocation API)
   - Two number inputs: Latitude, Longitude (manual entry, updates on blur/enter)
   - Checkbox: Show Constellation Lines
   - Time slider: scrub ±24h from now (for "what will the sky look like at 9pm" style exploration) — optional Phase 5 feature
4. **Click interaction**: clicking a satellite marker or star opens a small info tooltip (name, altitude/magnitude, next pass time for satellites — optional).

**Visual style**: dark background (`#000010`), UI panel `rgba(20,20,30,0.75)` with white/light-gray text, minimal borders, monospace font for data readouts (clock, coordinates) to feel "technical."

---

## 5. Core JS Logic Engine — Complete Module Code

### 5.1 `utils/coords.js`
```js
export function latLonToVector3(lat, lon, radius) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  return {
    x: -radius * Math.sin(phi) * Math.cos(theta),
    y: radius * Math.cos(phi),
    z: radius * Math.sin(phi) * Math.sin(theta)
  };
}

// Alt/Az (degrees) -> a point on a unit dome, for sky map first-person view
export function altAzToDome(altDeg, azDeg, radius = 100) {
  const alt = altDeg * Math.PI / 180;
  const az = azDeg * Math.PI / 180;
  return {
    x: radius * Math.cos(alt) * Math.sin(az),
    y: radius * Math.sin(alt),
    z: -radius * Math.cos(alt) * Math.cos(az)
  };
}
```

### 5.2 `utils/api.js`
```js
const CACHE_TTL = { tle: 2 * 60 * 60 * 1000, weather: 10 * 60 * 1000, stars: 30 * 24 * 60 * 60 * 1000 };

export async function cachedFetch(key, url, ttlKey, parser = (r) => r.text()) {
  const cached = localStorage.getItem(key);
  if (cached) {
    const { timestamp, data } = JSON.parse(cached);
    if (Date.now() - timestamp < CACHE_TTL[ttlKey]) return data;
  }
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await parser(res);
    localStorage.setItem(key, JSON.stringify({ timestamp: Date.now(), data }));
    return data;
  } catch (err) {
    console.warn(`Fetch failed for ${key}, falling back to cache if present:`, err);
    if (cached) return JSON.parse(cached).data;
    throw err; // no cache and no network — caller must handle
  }
}
```

### 5.3 `core/TimeEngine.js`
```js
export class TimeEngine {
  getUTC() { return new Date(); }

  getGMST(date = new Date()) {
    const jd = date.getTime() / 86400000 + 2440587.5;
    const T = (jd - 2451545.0) / 36525;
    let gmst = 280.46061837 + 360.98564736629 * (jd - 2451545.0)
             + 0.000387933 * T * T - (T * T * T) / 38710000;
    return ((gmst % 360) + 360) % 360;
  }
}
```

### 5.4 `core/EarthRenderer.js`
```js
import * as THREE from 'three';

export class EarthRenderer {
  constructor(scene, timeEngine) {
    this.scene = scene;
    this.timeEngine = timeEngine;
    const loader = new THREE.TextureLoader();
    const geometry = new THREE.SphereGeometry(5, 64, 64);
    const material = new THREE.MeshPhongMaterial({
      map: loader.load('/assets/textures/earth_day.jpg'),
      specularMap: loader.load('/assets/textures/earth_specular.jpg'),
      normalMap: loader.load('/assets/textures/earth_normal.jpg'),
      shininess: 10
    });
    this.mesh = new THREE.Mesh(geometry, material);
    this.scene.add(this.mesh);

    // Cloud layer, slightly larger radius, semi-transparent
    const cloudGeo = new THREE.SphereGeometry(5.05, 64, 64);
    const cloudMat = new THREE.MeshPhongMaterial({
      map: loader.load('/assets/textures/earth_clouds.png'),
      transparent: true,
      opacity: 0.4
    });
    this.clouds = new THREE.Mesh(cloudGeo, cloudMat);
    this.scene.add(this.clouds);

    // Sun light (directional), positioned each frame based on real sun direction
    this.sunLight = new THREE.DirectionalLight(0xffffff, 1.2);
    this.scene.add(this.sunLight);
    this.scene.add(new THREE.AmbientLight(0x222233));
  }

  update(date) {
    const gmst = this.timeEngine.getGMST(date);
    this.mesh.rotation.y = THREE.MathUtils.degToRad(gmst);
    this.clouds.rotation.y = THREE.MathUtils.degToRad(gmst * 1.02); // slight drift for cloud motion
    // Sun direction: simplified — Astronomy.SunPosition(date) gives ecliptic coords;
    // for a fast approximation, use subsolar point formula:
    const sub = this.getSubsolarPoint(date);
    const sunVec = this.latLonToVec(sub.lat, sub.lon, 50);
    this.sunLight.position.set(sunVec.x, sunVec.y, sunVec.z);
  }

  getSubsolarPoint(date) {
    const dayMs = 86400000;
    const dayOfYear = Math.floor((date - new Date(date.getFullYear(), 0, 0)) / dayMs);
    const declination = -23.44 * Math.cos((360 / 365) * (dayOfYear + 10) * Math.PI / 180);
    const utcHours = date.getUTCHours() + date.getUTCMinutes() / 60;
    const lon = (12 - utcHours) * 15;
    return { lat: declination, lon };
  }

  latLonToVec(lat, lon, radius) {
    const phi = (90 - lat) * Math.PI / 180;
    const theta = (lon + 180) * Math.PI / 180;
    return {
      x: -radius * Math.sin(phi) * Math.cos(theta),
      y: radius * Math.cos(phi),
      z: radius * Math.sin(phi) * Math.sin(theta)
    };
  }
}
```

### 5.5 `core/SatelliteEngine.js`
```js
import { cachedFetch } from '../utils/api.js';
import { latLonToVector3 } from '../utils/coords.js';
import * as THREE from 'three';

const GROUP_URLS = {
  stations: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=stations&FORMAT=tle',
  starlink: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=starlink&FORMAT=tle',
  gps: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=gps-ops&FORMAT=tle',
  weather: 'https://celestrak.org/NORAD/elements/gp.php?GROUP=weather&FORMAT=tle'
};

export class SatelliteEngine {
  constructor(scene) {
    this.scene = scene;
    this.satellites = []; // { name, satrec, marker }
    this.group = new THREE.Group();
    this.scene.add(this.group);
  }

  async loadGroup(groupName = 'stations', limit = 60) {
    this.clear();
    const raw = await cachedFetch(`tle_${groupName}`, GROUP_URLS[groupName], 'tle');
    const lines = raw.trim().split('\n');
    const markerGeo = new THREE.SphereGeometry(0.04, 8, 8);
    const markerMat = new THREE.MeshBasicMaterial({ color: 0xffcc00 });

    for (let i = 0; i < lines.length - 2 && this.satellites.length < limit; i += 3) {
      const name = lines[i].trim();
      const l1 = lines[i + 1];
      const l2 = lines[i + 2];
      const satrec = satellite.twoline2satrec(l1, l2);
      const marker = new THREE.Mesh(markerGeo, markerMat);
      this.group.add(marker);
      this.satellites.push({ name, satrec, marker });
    }
  }

  clear() {
    this.satellites.forEach(s => this.group.remove(s.marker));
    this.satellites = [];
  }

  update(date) {
    const gmst = satellite.gstime(date);
    this.satellites.forEach(sat => {
      const pv = satellite.propagate(sat.satrec, date);
      if (!pv.position) return;
      const geo = satellite.eciToGeodetic(pv.position, gmst);
      const lat = satellite.degreesLat(geo.latitude);
      const lon = satellite.degreesLong(geo.longitude);
      const altKm = geo.height;
      const radius = 5 + (altKm / 6371) * 5; // scale relative to Earth radius (5 units = 6371km)
      const pos = latLonToVector3(lat, lon, radius);
      sat.marker.position.set(pos.x, pos.y, pos.z);
    });
  }
}
```

### 5.6 `core/WeatherEngine.js`
```js
import { cachedFetch } from '../utils/api.js';

export class WeatherEngine {
  async getWeatherAt(lat, lon) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,cloud_cover,wind_speed_10m`;
    const key = `weather_${lat.toFixed(1)}_${lon.toFixed(1)}`;
    const data = await cachedFetch(key, url, 'weather', r => r.json());
    return data.current; // { temperature_2m, cloud_cover, wind_speed_10m }
  }
  // For a full cloud-cover texture overlay instead of point samples,
  // use OpenWeatherMap tile layers (requires free API key):
  // https://tile.openweathermap.org/map/clouds_new/{z}/{x}/{y}.png?appid=YOUR_KEY
}
```

### 5.7 `core/StarEngine.js` (background starfield, global view)
```js
import * as THREE from 'three';

export class StarEngine {
  constructor(scene) {
    this.scene = scene;
  }

  async loadStars() {
    const res = await fetch('/src/data/hygdata.json');
    const stars = await res.json(); // [{ ra, dec, mag, name }]
    const geometry = new THREE.BufferGeometry();
    const positions = [];
    const sizes = [];
    const radius = 400; // large background sphere

    stars.forEach(s => {
      const raRad = (s.ra / 24) * 2 * Math.PI; // RA in hours -> radians
      const decRad = (s.dec * Math.PI) / 180;
      const x = radius * Math.cos(decRad) * Math.cos(raRad);
      const y = radius * Math.sin(decRad);
      const z = radius * Math.cos(decRad) * Math.sin(raRad);
      positions.push(x, y, z);
      sizes.push(Math.max(0.5, 3 - s.mag)); // brighter (lower mag) = bigger point
    });

    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('size', new THREE.Float32BufferAttribute(sizes, 1));
    const material = new THREE.PointsMaterial({ color: 0xffffff, size: 1.2, sizeAttenuation: true });
    this.points = new THREE.Points(geometry, material);
    this.scene.add(this.points);
  }
}
```

## 5.8 `core/SkyMapEngine.js` (first-person "what's overhead" view)

**API verified against the official `astronomy-engine` reference** (github.com/cosinekitty/astronomy): `Astronomy.Observer(latitude, longitude, height)` constructs an observer, and `Astronomy.Horizon(date, observer, ra, dec, refraction)` returns `{ azimuth, altitude, ra, dec }` for given equatorial coordinates. `ra` is in sidereal hours, `dec` in degrees — matching the HYG catalog's native units directly, so no extra conversion is needed before calling it. `refraction` should be the string `'normal'` (atmospheric correction) or `null` (none).

```js
import * as THREE from 'three';
import { altAzToDome } from '../utils/coords.js';

// Requires astronomy-engine loaded globally as `Astronomy`
export class SkyMapEngine {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.observer = null; // Astronomy.Observer instance
    this.meshToStarId = new Map(); // for InteractionEngine lookups (Section 5.9)
  }

  setLocation(lat, lon) {
    this.observer = new Astronomy.Observer(lat, lon, 0);
  }

  async loadStars() {
    const res = await fetch('/src/data/hygdata.json');
    this.stars = await res.json(); // [{ id, ra, dec, mag, name }]
  }

  async loadConstellations() {
    const res = await fetch('/src/data/constellations.json');
    this.constellationData = await res.json(); // [{ starIdPairs: [[id1,id2], ...] }]
  }

  clear() {
    this.group.clear();
    this.meshToStarId.clear();
  }

  // Converts each star's RA/Dec to Alt/Az for this observer + time, places on dome
  update(date) {
    if (!this.observer || !this.stars) return;
    this.clear();

    const geo = new THREE.SphereGeometry(0.3, 6, 6);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.visiblePositions = {}; // starId -> {x,y,z}, for constellation line lookup

    this.stars.forEach(s => {
      const hor = Astronomy.Horizon(date, this.observer, s.ra, s.dec, 'normal');
      if (hor.altitude < 0) return; // below horizon — skip

      const pos = altAzToDome(hor.altitude, hor.azimuth, 100);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(pos.x, pos.y, pos.z);
      this.group.add(mesh);
      this.visiblePositions[s.id] = pos;
      this.meshToStarId.set(mesh, s.id);
    });

    if (this.constellationData) this.drawConstellations();
  }

  drawConstellations() {
    const lineMat = new THREE.LineBasicMaterial({ color: 0x4488ff, opacity: 0.5, transparent: true });
    this.constellationData.forEach(c => {
      c.starIdPairs.forEach(([id1, id2]) => {
        const p1 = this.visiblePositions[id1];
        const p2 = this.visiblePositions[id2];
        if (!p1 || !p2) return; // one star below horizon — skip segment
        const geometry = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(p1.x, p1.y, p1.z),
          new THREE.Vector3(p2.x, p2.y, p2.z)
        ]);
        this.group.add(new THREE.Line(geometry, lineMat));
      });
    });
  }
}
```

**Sky Map camera setup**: place the camera at the dome's center `(0,0,0)`, use `OrbitControls` with `enablePan = false`, `minDistance = maxDistance = 0.1` (so the user only rotates/looks around, doesn't zoom out of the dome) — this creates the "standing on the ground looking up" effect.

---

## 5.9 `core/InteractionEngine.js` (NEW — tap-to-info on satellites & stars)

Handles raycasting on tap/click, shows an info card for whatever was tapped (satellite marker or star point), works in both Globe and Sky Map modes.

```js
import * as THREE from 'three';

export class InteractionEngine {
  constructor(camera, renderer, satEngine, starEngine, skyMap) {
    this.camera = camera;
    this.renderer = renderer;
    this.satEngine = satEngine;
    this.starEngine = starEngine;
    this.skyMap = skyMap;
    this.raycaster = new THREE.Raycaster();
    this.raycaster.params.Points.threshold = 1.5; // easier to hit small star points
    this.pointer = new THREE.Vector2();
    this.infoCard = document.getElementById('info-card');

    renderer.domElement.addEventListener('click', (e) => this.onClick(e));
    document.getElementById('info-card-close').onclick = () => this.hideCard();
  }

  onClick(event) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    // Check satellite markers first (small spheres, easy exact hits)
    const satHits = this.raycaster.intersectObjects(this.satEngine.group.children);
    if (satHits.length > 0) {
      const marker = satHits[0].object;
      const sat = this.satEngine.satellites.find(s => s.marker === marker);
      if (sat) return this.showSatelliteInfo(sat);
    }

    // Check background starfield (Globe mode) or sky-map star meshes (Sky mode)
    if (this.starEngine.points) {
      const starHits = this.raycaster.intersectObject(this.starEngine.points);
      if (starHits.length > 0) {
        const index = starHits[0].index;
        return this.showStarInfo(this.starEngine.starsData[index]);
      }
    }
    if (this.skyMap.group.children.length > 0) {
      const skyHits = this.raycaster.intersectObjects(this.skyMap.group.children);
      if (skyHits.length > 0) {
        const starId = this.skyMap.meshToStarId.get(skyHits[0].object);
        const star = this.skyMap.stars.find(s => s.id === starId);
        if (star) return this.showStarInfo(star);
      }
    }

    this.hideCard(); // tapped empty space
  }

  showSatelliteInfo(sat) {
    const pos = sat.marker.position;
    // Re-derive lat/lon/alt for display (cheap, already computed each frame — cache on sat object if needed)
    this.infoCard.innerHTML = `
      <h3>${sat.name}</h3>
      <p>Type: Satellite</p>
      <p>NORAD updates every propagation tick</p>
      <p>Position (3D): ${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}, ${pos.z.toFixed(2)}</p>
    `;
    this.showCard();
  }

  showStarInfo(star) {
    if (!star) return;
    this.infoCard.innerHTML = `
      <h3>${star.name || 'Unnamed star'}</h3>
      <p>Type: Star</p>
      <p>Magnitude: ${star.mag} ${star.mag < 1 ? '(very bright)' : star.mag < 4 ? '(visible to naked eye)' : '(faint)'}</p>
      <p>RA: ${star.ra.toFixed(2)}h · Dec: ${star.dec.toFixed(2)}°</p>
      ${star.dist ? `<p>Distance: ${star.dist} light-years</p>` : ''}
    `;
    this.showCard();
  }

  showCard() { this.infoCard.style.display = 'block'; }
  hideCard() { this.infoCard.style.display = 'none'; }
}
```

**Required additions elsewhere:**

- `StarEngine.js` — keep the raw `starsData` array (not just the `BufferGeometry`) on `this.starsData` so the info card can look up name/mag/RA/Dec by point index.
- `SkyMapEngine.js` — build a `meshToStarId` `Map()` when creating each star mesh in `update()`, so a tapped mesh can be traced back to its catalog entry.
- `index.html` — add the info card markup:
```html
<div id="info-card" style="display:none;">
  <button id="info-card-close">×</button>
  <div id="info-card-content"></div>
</div>
```
- `style.css` — add:
```css
#info-card {
  position: fixed; top: 16px; right: 16px; max-width: 220px;
  background: rgba(20,20,30,0.9); color: #eee; padding: 12px 16px;
  border-radius: 8px; font-size: 13px; z-index: 20; border: 1px solid #445;
}
#info-card h3 { margin-bottom: 6px; color: #4488ff; }
#info-card-close { position: absolute; top: 4px; right: 8px; background: none; border: none; color: #eee; cursor: pointer; font-size: 16px; }
```
- `main.js` — instantiate after the other engines are ready:
```js
import { InteractionEngine } from './core/InteractionEngine.js';
// ...inside init(), after satEngine/starEngine/skyMap are loaded:
new InteractionEngine(camera, renderer, satEngine, starEngine, skyMap);
```

**Mobile note:** `click` fires correctly on tap for touch devices in modern browsers, so no separate touch handler is needed — but add `touch-action: none;` to the canvas in CSS to prevent scroll/zoom gestures from interfering with `OrbitControls`.

---

## 6. `index.html` Boilerplate
```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>3D Earth & Sky Simulator</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <div id="app"></div>

  <div id="controls">
    <div id="mode-toggle">
      <button id="btn-globe" class="active">Globe View</button>
      <button id="btn-sky">Sky Map View</button>
    </div>

    <div id="globe-controls">
      <label><input type="checkbox" id="chk-satellites" checked /> Show Satellites</label>
      <label><input type="checkbox" id="chk-weather" /> Show Weather</label>
      <label><input type="checkbox" id="chk-stars" checked /> Show Stars</label>
      <select id="sat-group">
        <option value="stations">Space Stations</option>
        <option value="starlink">Starlink</option>
        <option value="gps">GPS</option>
        <option value="weather">Weather Sats</option>
      </select>
    </div>

    <div id="sky-controls" style="display:none;">
      <button id="btn-my-location">Use My Location</button>
      <label>Lat <input type="number" id="input-lat" value="0" step="0.1" /></label>
      <label>Lon <input type="number" id="input-lon" value="0" step="0.1" /></label>
      <label><input type="checkbox" id="chk-constellations" checked /> Constellation Lines</label>
    </div>
  </div>

  <div id="readout">
    <span id="clock">--:--:-- UTC</span>
  </div>

  <div id="info-card" style="display:none;">
    <button id="info-card-close">×</button>
    <div id="info-card-content"></div>
  </div>

  <script type="importmap">
  {
    "imports": {
      "three": "https://unpkg.com/three@0.160.0/build/three.module.js",
      "three/addons/": "https://unpkg.com/three@0.160.0/examples/jsm/"
    }
  }
  </script>
  <script src="https://unpkg.com/satellite.js@5.0.0/dist/satellite.min.js"></script>
  <script src="https://unpkg.com/astronomy-engine@2.1.19/astronomy.js"></script>
  <script type="module" src="src/main.js"></script>
</body>
</html>
```

## 7. `style.css` Boilerplate
```css
* { margin: 0; padding: 0; box-sizing: border-box; }
body { background: #000010; overflow: hidden; font-family: 'Courier New', monospace; }
#app { width: 100vw; height: 100vh; }
#app canvas { display: block; }

#controls {
  position: fixed; top: 16px; left: 16px;
  background: rgba(20,20,30,0.75); color: #eee;
  padding: 12px 16px; border-radius: 8px; font-size: 13px;
  display: flex; flex-direction: column; gap: 8px; z-index: 10;
}
#controls label { display: flex; align-items: center; gap: 6px; cursor: pointer; }
#controls button {
  background: #223; color: #eee; border: 1px solid #445;
  padding: 6px 10px; border-radius: 4px; cursor: pointer;
}
#controls button.active { background: #4488ff; border-color: #4488ff; }
#controls input[type="number"] { width: 60px; background: #111; color: #eee; border: 1px solid #445; }

#readout {
  position: fixed; bottom: 16px; right: 16px;
  color: #aab; font-size: 13px; z-index: 10;
}
```

## 8. `main.js` Bootstrap Logic
```js
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TimeEngine } from './core/TimeEngine.js';
import { EarthRenderer } from './core/EarthRenderer.js';
import { SatelliteEngine } from './core/SatelliteEngine.js';
import { WeatherEngine } from './core/WeatherEngine.js';
import { StarEngine } from './core/StarEngine.js';
import { SkyMapEngine } from './core/SkyMapEngine.js';

const container = document.getElementById('app');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 1000);
camera.position.set(0, 0, 15);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);

const timeEngine = new TimeEngine();
const earth = new EarthRenderer(scene, timeEngine);
const satEngine = new SatelliteEngine(scene);
const weatherEngine = new WeatherEngine();
const starEngine = new StarEngine(scene);
const skyMap = new SkyMapEngine(scene);

let mode = 'globe';
let lastSatUpdate = 0;

async function init() {
  await starEngine.loadStars();
  await satEngine.loadGroup('stations');
  await skyMap.loadStars();
  await skyMap.loadConstellations();
}

// --- UI bindings ---
document.getElementById('btn-globe').onclick = () => setMode('globe');
document.getElementById('btn-sky').onclick = () => setMode('sky');
document.getElementById('sat-group').onchange = (e) => satEngine.loadGroup(e.target.value);
document.getElementById('btn-my-location').onclick = () => {
  navigator.geolocation.getCurrentPosition(
    pos => {
      document.getElementById('input-lat').value = pos.coords.latitude.toFixed(2);
      document.getElementById('input-lon').value = pos.coords.longitude.toFixed(2);
      skyMap.setLocation(pos.coords.latitude, pos.coords.longitude);
    },
    err => alert('Location access denied — enter coordinates manually.')
  );
};
['input-lat', 'input-lon'].forEach(id => {
  document.getElementById(id).addEventListener('change', () => {
    const lat = parseFloat(document.getElementById('input-lat').value);
    const lon = parseFloat(document.getElementById('input-lon').value);
    skyMap.setLocation(lat, lon);
  });
});

function setMode(newMode) {
  mode = newMode;
  document.getElementById('globe-controls').style.display = mode === 'globe' ? 'flex' : 'none';
  document.getElementById('sky-controls').style.display = mode === 'sky' ? 'flex' : 'none';
  document.getElementById('btn-globe').classList.toggle('active', mode === 'globe');
  document.getElementById('btn-sky').classList.toggle('active', mode === 'sky');
  camera.position.set(0, 0, mode === 'globe' ? 15 : 0.01);
}

function animate() {
  requestAnimationFrame(animate);
  const now = timeEngine.getUTC();
  document.getElementById('clock').textContent = now.toISOString().slice(11, 19) + ' UTC';

  if (mode === 'globe') {
    earth.update(now);
    if (Date.now() - lastSatUpdate > 2000) {
      satEngine.update(now);
      lastSatUpdate = Date.now();
    }
  } else {
    skyMap.update(now);
  }

  controls.update();
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

init().then(animate);
```

---

## 9. Error Handling & Fallback Plan

| Failure case | Handling |
|---|---|
| CelesTrak fetch fails / CORS blocked | Fall back to last `localStorage` cache; if none, show "Satellite data unavailable" message, hide satellite layer |
| Open-Meteo fetch fails | Skip weather overlay silently, log warning — non-critical feature |
| Geolocation denied | Alert shown, user falls back to manual lat/lon inputs (already wired) |
| Texture images fail to load (404/network) | Use flat colored `MeshPhongMaterial` (no map) as fallback so globe still renders |
| astronomy-engine or satellite.js CDN fails | Show a top-banner error: "External library failed to load — check network/ad-blocker," since these are hard requirements |
| Star/constellation JSON missing | Skip that layer, log to console, rest of app continues functioning |

**General pattern**: every external fetch goes through `cachedFetch()` (Section 5.2), which never throws unless there's no cache *and* no network — always degrade a feature rather than crash the whole app.

---

## 10. Data Prep — Automated Script

Rather than manual conversion, use this Node.js script to fetch, filter, and convert the HYG star catalog into the exact JSON shape the app expects. Run once during setup; output is static and doesn't need to be regenerated.

**`scripts/prepare-stars.js`** (run with `node scripts/prepare-stars.js`):
```js
// Fetches the HYG database CSV, filters to naked-eye-visible stars (mag < 6),
// and writes /src/data/hygdata.json in the { id, ra, dec, mag, name } shape
// that StarEngine.js and SkyMapEngine.js expect.

import fs from 'fs';
import https from 'https';

const HYG_CSV_URL = 'https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv';
const OUTPUT_PATH = './src/data/hygdata.json';
const MAG_LIMIT = 6.0; // naked-eye visibility cutoff

function fetchText(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return fetchText(res.headers.location).then(resolve, reject); // follow redirect
      }
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

function parseCSVLine(line) {
  // Simple CSV split (HYG fields don't contain embedded commas in quotes for the columns we need)
  return line.split(',');
}

async function main() {
  console.log('Fetching HYG database...');
  const csv = await fetchText(HYG_CSV_URL);
  const lines = csv.trim().split('\n');
  const header = parseCSVLine(lines[0]);

  const idIdx = header.indexOf('id');
  const raIdx = header.indexOf('ra');     // hours
  const decIdx = header.indexOf('dec');   // degrees
  const magIdx = header.indexOf('mag');
  const properIdx = header.indexOf('proper'); // common name, often empty

  const stars = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = parseCSVLine(lines[i]);
    const mag = parseFloat(cols[magIdx]);
    if (isNaN(mag) || mag > MAG_LIMIT) continue; // skip faint stars

    stars.push({
      id: parseInt(cols[idIdx], 10),
      ra: parseFloat(cols[raIdx]),
      dec: parseFloat(cols[decIdx]),
      mag: mag,
      name: cols[properIdx] && cols[properIdx].trim() ? cols[properIdx].trim() : null
    });
  }

  fs.mkdirSync('./src/data', { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(stars));
  console.log(`Wrote ${stars.length} stars (mag < ${MAG_LIMIT}) to ${OUTPUT_PATH}`);
}

main().catch(err => {
  console.error('Failed to prepare star data:', err);
  process.exit(1);
});
```

**`scripts/prepare-constellations.js`** (run after `prepare-stars.js`, since it needs the filtered star ID list to drop lines pointing to filtered-out stars):
```js
// Fetches d3-celestial's constellation line data (HYG-ID based) and remaps it
// to only include segments where both endpoint stars survived the mag filter.

import fs from 'fs';
import https from 'https';

const LINES_URL = 'https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/constellations.lines.json';
const STARS_PATH = './src/data/hygdata.json';
const OUTPUT_PATH = './src/data/constellations.json';

function fetchText(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return fetchText(res.headers.location).then(resolve, reject);
      }
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

async function main() {
  const stars = JSON.parse(fs.readFileSync(STARS_PATH, 'utf8'));
  const validIds = new Set(stars.map(s => s.id));

  console.log('Fetching constellation line data...');
  const raw = await fetchText(LINES_URL);
  const geojson = JSON.parse(raw);

  // d3-celestial format: features[].geometry.coordinates is a list of RA/Dec point chains,
  // but the HYG-ID edge list ships separately in some forks; this script assumes a
  // { constellation: name, starIdPairs: [[id1,id2],...] } structure is available upstream.
  // If the fetched format differs, adapt the parsing below to match — the important
  // invariant is the OUTPUT shape consumed by SkyMapEngine.js:
  //   [{ name: "Orion", starIdPairs: [[24436, 25336], ...] }, ...]

  const output = geojson.features
    .map(f => ({
      name: f.id || f.properties?.name || 'unknown',
      starIdPairs: (f.properties?.starIdPairs || []).filter(
        ([a, b]) => validIds.has(a) && validIds.has(b)
      )
    }))
    .filter(c => c.starIdPairs.length > 0);

  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(output));
  console.log(`Wrote ${output.length} constellations to ${OUTPUT_PATH}`);
}

main().catch(err => {
  console.error('Failed to prepare constellation data:', err);
  console.error('NOTE: if the d3-celestial JSON structure has changed, an agent should ' +
    'inspect the fetched file and adjust the mapping above — the target output shape ' +
    '(name + starIdPairs referencing HYG star IDs) is fixed and documented above.');
  process.exit(1);
});
```

Run both scripts once during project setup:
```bash
node scripts/prepare-stars.js
node scripts/prepare-constellations.js
```

**Note for the agent:** `d3-celestial`'s exact JSON schema has shifted between versions historically, so `prepare-constellations.js` includes a comment flagging exactly what to check and fix if the fetched shape doesn't match — this keeps the failure mode "clear instruction to adapt one small script" rather than "silent wrong data" or "agent has to invent an ID-remapping process from scratch."

---

## 11. Step-by-Step Build Checklist (for an AI coding agent)

1. Scaffold file structure exactly as in Section 3.
2. Paste in `index.html` and `style.css` boilerplate (Sections 6–7) as-is.
3. Run `scripts/prepare-stars.js` then `scripts/prepare-constellations.js` (Section 10) to generate `hygdata.json` and `constellations.json` in `/src/data/`.
4. Download Earth texture images using the exact URLs and conversion commands in Section 2 into `/assets/textures/`.
5. Implement `utils/coords.js` and `utils/api.js` exactly as given (Section 5.1–5.2).
6. Implement `core/TimeEngine.js` (5.3) — test independently by logging GMST to console.
7. Implement `core/EarthRenderer.js` (5.4) — verify globe renders, rotates, and terminator line looks correct at a known UTC time.
8. Implement `core/SatelliteEngine.js` (5.5) — verify ISS marker position roughly matches a live ISS tracker site.
9. Implement `core/WeatherEngine.js` (5.6) — test fetch in isolation, confirm JSON shape.
10. Implement `core/StarEngine.js` (5.7) — verify background starfield renders without freezing the frame rate.
11. Implement `core/SkyMapEngine.js` (5.8) — verify switching to Sky Map mode with a known lat/lon shows plausible visible stars for the current time.
12. Wire up `main.js` (Section 8) — mode switching, UI bindings, render loop.
13. Implement `core/InteractionEngine.js` (Section 5.9) — tap-to-info for satellites and stars; wire up the info card markup/CSS and instantiate it after all engines finish loading.
14. Add error handling per Section 9 to every fetch call.
15. Test on a throttled/offline network to confirm graceful degradation (cached data, missing-layer messages, no crashes).
16. Polish: satellite next-pass predictions, constellation name labels, animated info card transitions (optional Phase 6+ additions).

---

## 12. Roadmap / Phases (for scoping work sessions)

1. **Phase 1 — Static Globe:** rotating, textured, sun-lit Earth.
2. **Phase 2 — Satellites:** live TLE fetch + propagation + markers.
3. **Phase 3 — Global Starfield:** background stars in Globe view.
4. **Phase 4 — Weather Overlay:** point-sampled or tile-based cloud/temp layer.
5. **Phase 5 — Sky Map Mode:** location picker, horizon dome, live Alt/Az star placement, constellation lines.
6. **Phase 6 — Interaction & Polish:** tap-to-info on satellites/stars (Section 5.9), time-scrub slider, satellite search, constellation labels, mobile touch controls.
