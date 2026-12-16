const R = 6371;
const rad = (d) => (d * Math.PI) / 180;

export function haversineKm(a, b) {
  const dLat = rad(b[1] - a[1]);
  const dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function circlePolygon(center, km, steps = 64) {
  const ring = [];
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const dx = (km / (111.32 * Math.cos(rad(center[1])))) * Math.cos(a);
    const dy = (km / 110.574) * Math.sin(a);
    ring.push([center[0] + dx, center[1] + dy]);
  }
  return { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring] } };
}

export function bboxOf(geometry) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const walk = (c) => {
    if (typeof c[0] === "number") {
      if (c[0] < minX) minX = c[0];
      if (c[0] > maxX) maxX = c[0];
      if (c[1] < minY) minY = c[1];
      if (c[1] > maxY) maxY = c[1];
    } else c.forEach(walk);
  };
  walk(geometry.coordinates);
  return [minX, minY, maxX, maxY];
}

/** Representative coordinate for any geometry (point, line midpoint vertex, polygon bbox centre). */
export function anchorOf(geometry) {
  if (geometry.type === "Point") return geometry.coordinates;
  if (geometry.type === "LineString") return geometry.coordinates[Math.floor(geometry.coordinates.length / 2)];
  if (geometry.type === "MultiLineString") return geometry.coordinates[0][Math.floor(geometry.coordinates[0].length / 2)];
  const b = bboxOf(geometry);
  return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
}

/** Find indexed items within radius (km) of a point. Index items: {lng, lat, ...}. */
export function within(index, center, km) {
  const dLat = km / 110.574;
  const dLng = km / (111.32 * Math.cos(rad(center[1])));
  const out = [];
  for (const it of index) {
    if (Math.abs(it.lat - center[1]) > dLat || Math.abs(it.lng - center[0]) > dLng) continue;
    const d = haversineKm(center, [it.lng, it.lat]);
    if (d <= km) out.push({ ...it, distKm: d });
  }
  return out.sort((a, b) => a.distKm - b.distKm);
}
