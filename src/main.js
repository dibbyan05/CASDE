import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TimeEngine } from './core/TimeEngine.js';
import { EarthRenderer } from './core/EarthRenderer.js';
import { SatelliteEngine } from './core/SatelliteEngine.js';
import { WeatherEngine } from './core/WeatherEngine.js';
import { StarEngine } from './core/StarEngine.js';
import { SkyMapEngine } from './core/SkyMapEngine.js';
import { InteractionEngine } from './core/InteractionEngine.js';

const container = document.getElementById('app');
const status = document.getElementById('status');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 1000);
camera.position.set(0, 0, 15);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
container.appendChild(renderer.domElement);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enablePan = false;

const timeEngine = new TimeEngine();
const earth = new EarthRenderer(scene, timeEngine);
const satEngine = new SatelliteEngine(scene);
const weatherEngine = new WeatherEngine();
const starEngine = new StarEngine(scene);
const skyMap = new SkyMapEngine(scene);
let mode = 'globe';
let lastSatUpdate = 0;
let statusTimer;

function setStatus(message = '') {
  clearTimeout(statusTimer);
  status.textContent = message;
  if (message) statusTimer = setTimeout(() => { status.textContent = ''; }, 5000);
}
function setLocationFromInputs() {
  const lat = Number.parseFloat(document.getElementById('input-lat').value);
  const lon = Number.parseFloat(document.getElementById('input-lon').value);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    setStatus('Enter latitude −90…90 and longitude −180…180.');
    return;
  }
  skyMap.setLocation(lat, lon);
  setStatus('');
}

async function init() {
  if (!window.satellite || !window.Astronomy) setStatus('External library failed to load — check network or an ad blocker.');
  const jobs = [
    starEngine.loadStars().catch((error) => { console.warn(error); setStatus('Star catalog unavailable; continuing without stars.'); }),
    satEngine.loadGroup('stations').catch((error) => { console.warn(error); setStatus('Satellite data unavailable; continuing without markers.'); }),
    skyMap.loadStars().catch((error) => console.warn(error)),
    skyMap.loadConstellations().catch((error) => console.warn(error))
  ];
  await Promise.all(jobs);
  if (starEngine.starsData) earth.setStarCatalog(starEngine.starsData);
  try { setLocationFromInputs(); } catch (error) { console.warn(error); }
  new InteractionEngine(camera, renderer, satEngine, starEngine, skyMap);
}

document.getElementById('btn-globe').onclick = () => setMode('globe');
document.getElementById('btn-sky').onclick = () => setMode('sky');
const controlsPanel = document.getElementById('controls');
const controlsToggle = document.getElementById('controls-toggle');
controlsToggle.onclick = () => {
  const collapsed = controlsPanel.classList.toggle('is-collapsed');
  controlsToggle.setAttribute('aria-expanded', String(!collapsed));
  controlsToggle.setAttribute('aria-label', collapsed ? 'Open controls' : 'Close controls');
  controlsToggle.querySelector('span').textContent = collapsed ? '☰' : '×';
};
function bindDisclosure(toggle) {
  toggle.addEventListener('click', () => {
    const content = document.getElementById(toggle.getAttribute('aria-controls'));
    if (!content) return;
    const willOpen = content.hidden;
    content.hidden = !willOpen;
    toggle.setAttribute('aria-expanded', String(willOpen));
  });
}
document.querySelectorAll('.section-toggle, .subsection-toggle').forEach(bindDisclosure);
document.getElementById('sat-group').onchange = (event) => {
  earth.clearSatelliteFocus();
  satEngine.loadGroup(event.target.value).catch((error) => { console.warn(error); setStatus('Satellite data unavailable.'); });
};
function findSatellite() {
  const query = document.getElementById('sat-search').value.trim().toLowerCase();
  if (!query) return setStatus('Enter a satellite name to search.');
  const match = satEngine.satellites.find((satellite) => satellite.name.toLowerCase().includes(query));
  if (!match) return setStatus(`No loaded satellite matches “${query}”. Choose a group, then try again.`);
  earth.focusSatellite(match);
  setStatus(`Following ${match.name}. Orbit trail shows the next 90 minutes.`);
}
document.getElementById('btn-find-satellite').onclick = findSatellite;
document.getElementById('btn-stop-satellite-follow').onclick = () => {
  earth.stopFollowing();
  setStatus('Stopped following satellite.');
};
document.getElementById('sat-search').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') findSatellite();
});
function findCelestial() {
  const query = document.getElementById('celestial-search').value.trim().toLowerCase();
  if (!query) return setStatus('Enter a star or planet name to search.');
  const body = earth.solarSystemBodies.find((item) => item.name.toLowerCase() === query);
  if (body) {
    earth.focusCelestialBody(body);
    return setStatus(`Following ${body.name}.`);
  }
  const star = starEngine.starsData?.find((item) => item.name?.toLowerCase().includes(query));
  if (star) {
    earth.showStarInfo(star);
    return setStatus(`Showing ${star.name}.`);
  }
  setStatus(`No star or planet named “${query}” was found.`);
}
document.getElementById('btn-find-celestial').onclick = findCelestial;
document.getElementById('btn-stop-celestial-follow').onclick = () => {
  earth.stopFollowing();
  setStatus('Stopped following object.');
};
document.getElementById('celestial-search').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') findCelestial();
});
document.getElementById('chk-satellites').onchange = (event) => {
  satEngine.group.visible = event.target.checked;
  earth.setSatelliteVisible(event.target.checked);
};
document.getElementById('chk-stars').onchange = (event) => {
  if (starEngine.points) starEngine.points.visible = event.target.checked;
  earth.setStarsVisible(event.target.checked);
};
document.getElementById('chk-constellations').onchange = (event) => { skyMap.showConstellations = event.target.checked; skyMap.lastUpdate = 0; };
document.getElementById('chk-weather').onchange = async (event) => {
  earth.clouds.visible = event.target.checked;
  if (!event.target.checked) return;
  try {
    const weather = await weatherEngine.getWeatherAt(Number.parseFloat(document.getElementById('input-lat').value), Number.parseFloat(document.getElementById('input-lon').value));
    setStatus(`Weather: ${weather.temperature_2m}°C, ${weather.cloud_cover}% cloud`);
  } catch (error) { console.warn(error); setStatus('Weather data unavailable.'); }
};
document.getElementById('btn-my-location').onclick = () => navigator.geolocation.getCurrentPosition(
  (position) => {
    document.getElementById('input-lat').value = position.coords.latitude.toFixed(2);
    document.getElementById('input-lon').value = position.coords.longitude.toFixed(2);
    setLocationFromInputs();
  },
  () => { setStatus('Location access denied — enter coordinates manually.'); }
);
['input-lat', 'input-lon'].forEach((id) => document.getElementById(id).addEventListener('change', () => {
  try { setLocationFromInputs(); } catch (error) { console.warn(error); }
}));

function setMode(newMode) {
  mode = newMode;
  const globe = mode === 'globe';
  document.getElementById('globe-controls').style.display = globe ? 'flex' : 'none';
  document.getElementById('sky-controls').style.display = globe ? 'none' : 'flex';
  document.getElementById('btn-globe').classList.toggle('active', globe);
  document.getElementById('btn-sky').classList.toggle('active', !globe);
  earth.setVisible(globe);
  renderer.domElement.style.display = globe ? 'none' : 'block';
  earth.clouds.visible = globe && document.getElementById('chk-weather').checked;
  satEngine.group.visible = globe && document.getElementById('chk-satellites').checked;
  earth.setSatelliteVisible(globe && document.getElementById('chk-satellites').checked);
  if (starEngine.points) starEngine.points.visible = globe && document.getElementById('chk-stars').checked;
  earth.setStarsVisible(document.getElementById('chk-stars').checked);
  skyMap.group.visible = !globe;
  controls.minDistance = globe ? 5.5 : 0.1;
  controls.maxDistance = globe ? 100 : 0.1;
  camera.position.set(0, 0, globe ? 15 : 0.1);
  controls.target.set(0, 0, 0);
  controls.update();
  skyMap.lastUpdate = 0;
}

function animate() {
  requestAnimationFrame(animate);
  const now = timeEngine.getUTC();
  document.getElementById('clock').textContent = `${now.toISOString().slice(11, 19)} UTC`;
  if (mode === 'globe') {
    earth.update(now);
    if (Date.now() - lastSatUpdate >= 1000) { satEngine.update(now); lastSatUpdate = Date.now(); }
    earth.updateSatellites(satEngine.satellites);
  } else skyMap.update(now);
  controls.update();
  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

init().finally(animate);
