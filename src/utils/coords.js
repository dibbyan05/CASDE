export function latLonToVector3(lat, lon, radius) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  return { x: -radius * Math.sin(phi) * Math.cos(theta), y: radius * Math.cos(phi), z: radius * Math.sin(phi) * Math.sin(theta) };
}

export function altAzToDome(altDeg, azDeg, radius = 100) {
  const alt = altDeg * Math.PI / 180;
  const az = azDeg * Math.PI / 180;
  return { x: radius * Math.cos(alt) * Math.sin(az), y: radius * Math.sin(alt), z: -radius * Math.cos(alt) * Math.cos(az) };
}
