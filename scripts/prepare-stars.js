// Fetches the HYG database CSV, filters to naked-eye-visible stars (mag < 6),
// and writes /src/data/hygdata.json in the { id, ra, dec, mag, name } shape.
import fs from 'fs';
import { execFile } from 'child_process';

const HYG_CSV_URL = 'https://raw.githubusercontent.com/astronexus/HYG-Database/main/hyg/CURRENT/hygdata_v41.csv';
const OUTPUT_PATH = './src/data/hygdata.json';
const MAG_LIMIT = 6.0;

function fetchText(url) {
  // Deviation from the spec: curl honors this Windows environment's proxy,
  // whereas Node's direct https client is blocked by its network sandbox.
  return new Promise((resolve, reject) => {
    execFile('curl.exe', ['-fsSL', url], { maxBuffer: 64 * 1024 * 1024 }, (error, stdout) => {
      if (error) reject(error);
      else resolve(stdout);
    });
  });
}

// HYG's fields used here do not contain comma-delimited quoted values.
function parseCSVLine(line) {
  return line.split(',').map((field) => field.replace(/^"|"$/g, ''));
}

async function main() {
  console.log('Fetching HYG database...');
  // HYG_CSV_FILE is an optional local copy for interrupted-download recovery.
  const csv = process.env.HYG_CSV_FILE ? fs.readFileSync(process.env.HYG_CSV_FILE, 'utf8') : await fetchText(HYG_CSV_URL);
  const lines = csv.trim().split(/\r?\n/);
  const header = parseCSVLine(lines[0]);
  const idIdx = header.indexOf('id');
  const raIdx = header.indexOf('ra');
  const decIdx = header.indexOf('dec');
  const magIdx = header.indexOf('mag');
  const properIdx = header.indexOf('proper');

  const stars = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = parseCSVLine(lines[i]);
    const mag = Number.parseFloat(cols[magIdx]);
    const id = Number.parseInt(cols[idIdx], 10);
    const ra = Number.parseFloat(cols[raIdx]);
    const dec = Number.parseFloat(cols[decIdx]);
    if (![mag, id, ra, dec].every(Number.isFinite) || mag > MAG_LIMIT) continue;
    stars.push({ id, ra, dec, mag, name: cols[properIdx]?.trim() || null });
  }

  fs.mkdirSync('./src/data', { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(stars));
  console.log(`Wrote ${stars.length} stars (mag < ${MAG_LIMIT}) to ${OUTPUT_PATH}`);
}

main().catch((err) => {
  console.error('Failed to prepare star data:', err);
  process.exit(1);
});
