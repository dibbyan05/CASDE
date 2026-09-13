// Fetches constellation line geometry and maps each endpoint to the nearest
// filtered HYG catalog star. d3-celestial now supplies RA/Dec chains instead of
// HYG-ID edge lists; this preserves the app's required { name, starIdPairs } shape.
import fs from 'fs';
import { execFile } from 'child_process';

const LINES_URL = 'https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/constellations.lines.json';
const STARS_PATH = './src/data/hygdata.json';
const OUTPUT_PATH = './src/data/constellations.json';
const MAX_MATCH_DEGREES = 0.35;

function fetchText(url) {
  // Deviation from the spec: curl honors this Windows environment's proxy,
  // whereas Node's direct https client is blocked by its network sandbox.
  return new Promise((resolve, reject) => {
    execFile('curl.exe', ['-fsSL', url], { maxBuffer: 8 * 1024 * 1024 }, (error, stdout) => {
      if (error) reject(error);
      else resolve(stdout);
    });
  });
}

function angularDistanceDegrees(raHours, decDegrees, star) {
  const ra1 = raHours * 15 * Math.PI / 180;
  const dec1 = decDegrees * Math.PI / 180;
  const ra2 = star.ra * 15 * Math.PI / 180;
  const dec2 = star.dec * Math.PI / 180;
  const cosine = Math.sin(dec1) * Math.sin(dec2) + Math.cos(dec1) * Math.cos(dec2) * Math.cos(ra1 - ra2);
  return Math.acos(Math.min(1, Math.max(-1, cosine))) * 180 / Math.PI;
}

function nearestStarId(point, stars) {
  // d3-celestial coordinates are [RA degrees, Dec degrees].
  const [raDegrees, decDegrees] = point;
  let match = null;
  let best = MAX_MATCH_DEGREES;
  for (const star of stars) {
    const distance = angularDistanceDegrees(raDegrees / 15, decDegrees, star);
    if (distance < best) {
      best = distance;
      match = star.id;
    }
  }
  return match;
}

async function main() {
  const stars = JSON.parse(fs.readFileSync(STARS_PATH, 'utf8'));
  console.log('Fetching constellation line data...');
  const geojson = JSON.parse(await fetchText(LINES_URL));
  const output = geojson.features.map((feature) => {
    const chains = feature.geometry?.coordinates || [];
    const starIdPairs = [];
    for (const chain of chains) {
      for (let i = 0; i < chain.length - 1; i += 1) {
        const first = nearestStarId(chain[i], stars);
        const second = nearestStarId(chain[i + 1], stars);
        if (first && second && first !== second) starIdPairs.push([first, second]);
      }
    }
    return { name: feature.id || feature.properties?.name || 'unknown', starIdPairs };
  }).filter((constellation) => constellation.starIdPairs.length > 0);

  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(output));
  console.log(`Wrote ${output.length} constellations to ${OUTPUT_PATH}`);
}

main().catch((err) => {
  console.error('Failed to prepare constellation data:', err);
  process.exit(1);
});
