#!/usr/bin/env node
// =============================================================================
// SDPMS GeoPortal - DEMONSTRATION data generator
// -----------------------------------------------------------------------------
// Produces deterministic (seeded) dummy datasets for every layer declared in
// src/config/catalog.js. Facilities are placed inside the correct district
// polygon, clustered around real taluka towns. Well-known landmarks (barrages,
// universities, heritage sites, BRT corridors...) use approximate real
// coordinates; ALL attribute values are synthetic.
//
//   npm run generate:data
//
// Replace any /public/data/layers/<layer>.json with real departmental data
// (GeoJSON FeatureCollection, WGS84) - the app needs no code change.
// =============================================================================
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as turf from "@turf/turf";
import { LAYERS, DEPARTMENTS } from "../src/config/catalog.js";
import { DISTRICTS, DISTRICT_BY_ID } from "../src/data/districts.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = path.join(ROOT, "public/data");
const SEED = 20261215;

// ---------------------------------------------------------------- random ----
let _s = SEED >>> 0;
function rand() {
  _s = (_s + 0x6d2b79f5) | 0;
  let t = Math.imul(_s ^ (_s >>> 15), 1 | _s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (a, b) => a + (b - a) * rand();
const int = (a, b) => Math.floor(between(a, b + 1));
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const chance = (p) => rand() < p;
const gauss = () => Math.sqrt(-2 * Math.log(rand() || 1e-9)) * Math.cos(2 * Math.PI * rand());
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const r5 = (v) => Math.round(v * 1e5) / 1e5;
const r1 = (v) => Math.round(v * 10) / 10;
function wpick(items, weights) {
  const tot = weights.reduce((a, b) => a + b, 0);
  let x = rand() * tot;
  for (let i = 0; i < items.length; i++) { x -= weights[i]; if (x <= 0) return items[i]; }
  return items[items.length - 1];
}
const yn = (p) => (chance(p) ? "Yes" : "No");
function functional(pF = 0.8, pP = 0.12) {
  const x = rand();
  return x < pF ? "Functional" : x < pF + pP ? "Partially Functional" : "Non-Functional";
}
function recentDate() {
  const d = new Date(Date.UTC(2026, 8, 1) + Math.floor(rand() * 105) * 864e5);
  return d.toISOString().slice(0, 10);
}

// -------------------------------------------------------------- geometry ----
const readJSON = (p) => JSON.parse(fs.readFileSync(path.join(DATA, p), "utf8"));
const districtFC = readJSON("boundaries/districts.geojson");
const tehsilFC = readJSON("boundaries/tehsils.geojson");
const sindhFC = readJSON("boundaries/sindh.geojson");
const SINDH = sindhFC.features[0];

function pipRing(pt, ring) {
  const [x, y] = pt; let ins = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}
function inGeom(pt, g) {
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  return polys.some((p) => pipRing(pt, p[0]) && !p.slice(1).some((h) => pipRing(pt, h)));
}
const DGEOM = {}, DBBOX = {};
for (const f of districtFC.features) { DGEOM[f.properties.id] = f.geometry; DBBOX[f.properties.id] = turf.bbox(f); }

function districtOf(pt) {
  for (const id in DGEOM) {
    const b = DBBOX[id];
    if (pt[0] < b[0] || pt[0] > b[2] || pt[1] < b[1] || pt[1] > b[3]) continue;
    if (inGeom(pt, DGEOM[id])) return id;
  }
  return null;
}
function randomIn(did) {
  const b = DBBOX[did];
  for (let i = 0; i < 800; i++) {
    const p = [between(b[0], b[2]), between(b[1], b[3])];
    if (inGeom(p, DGEOM[did])) return p;
  }
  return DISTRICT_BY_ID[did].hq;
}
const kmToDeg = (km, lat) => [km / (111.32 * Math.cos((lat * Math.PI) / 180)), km / 110.574];
function near(center, sigmaKm, did, tries = 40) {
  for (let i = 0; i < tries; i++) {
    const [dx, dy] = kmToDeg(sigmaKm, center[1]);
    const p = [center[0] + gauss() * dx, center[1] + gauss() * dy];
    if (!did || inGeom(p, DGEOM[did])) return p;
  }
  return did ? randomIn(did) : center;
}
function interiorPoint(geom, bbox) {
  const c = turf.centroid({ type: "Feature", geometry: geom, properties: {} }).geometry.coordinates;
  if (inGeom(c, geom)) return c;
  for (let i = 0; i < 400; i++) {
    const p = [between(bbox[0], bbox[2]), between(bbox[1], bbox[3])];
    if (inGeom(p, geom)) return p;
  }
  return c;
}

// Approximate taluka seat coordinates [lng, lat]; used when they fall inside the tehsil.
const SEATS = {
  Hyderabad: [68.368, 25.392], Latifabad: [68.39, 25.37], Qasimabad: [68.33, 25.40], Kotri: [68.31, 25.365], Manjhand: [68.23, 25.92], Sehwan: [67.862, 26.425], "Thana Bula Khan": [67.68, 25.35],
  Hala: [68.42, 25.81], Matiari: [68.446, 25.597], Saeedabad: [68.36, 25.93], "Tando Allahyar": [68.718, 25.462], Chamber: [68.82, 25.30], "Jhando Mari": [68.80, 25.58],
  "Tando Muhammad Khan": [68.538, 25.123], "Bulri Shah Karim": [68.58, 24.98], "Tando Ghulam Hyder": [68.70, 25.20], Thatta: [67.924, 24.747], "Mirpur Sakro": [67.63, 24.55], "Keti Bandar": [67.45, 24.14], Ghorabari: [67.70, 24.32],
  Sujawal: [68.08, 24.606], Jati: [68.27, 24.35], "Mirpur Bathoro": [68.26, 24.73], Badin: [68.837, 24.656], Matli: [68.66, 25.04], Talhar: [68.82, 24.88], "Tando Bago": [68.97, 24.79],
  Dadu: [67.777, 26.731], Mehar: [67.82, 27.18], "Khairpur Nathan Shah": [67.73, 27.09], Johi: [67.61, 26.69], Mirpurkhas: [69.012, 25.527], Digri: [69.11, 25.16], Jhuddo: [69.30, 24.98], Sindhri: [69.14, 25.68],
  Umerkot: [69.742, 25.362], Kunri: [69.57, 25.18], Pithoro: [69.37, 25.51], Samaro: [69.40, 25.28], Mithi: [69.80, 24.74], Diplo: [69.58, 24.47], Nagarparkar: [70.75, 24.36], Chachro: [70.26, 25.12],
  Sukkur: [68.857, 27.705], Rohri: [68.90, 27.69], "Pano Aqil": [69.11, 27.86], "New Sukkur": [68.82, 27.72], Khairpur: [68.76, 27.53], Gambat: [68.52, 27.35], "Kot Diji": [68.71, 27.34], "Sobho Dero": [68.40, 27.30],
  Ghotki: [69.316, 28.007], Daharki: [69.70, 28.04], "Mirpur Mathelo": [69.55, 28.02], Ubauro: [69.73, 28.16], Larkana: [68.212, 27.558], Ratodero: [68.29, 27.80], Dokri: [68.10, 27.37],
  Kambar: [68.0, 27.588], Shahdadkot: [67.91, 27.85], "Miro Khan": [68.09, 27.76], Warah: [67.80, 27.45], Shikarpur: [68.638, 27.957], Lakhi: [68.70, 27.85], "Garhi Yasin": [68.51, 27.91],
  Jacobabad: [68.437, 28.281], Thul: [68.77, 28.24], "Garhi Khairo": [68.18, 28.06], Kandhkot: [69.18, 28.24], Kashmore: [69.58, 28.43], Tangwani: [68.98, 28.27],
  Nawabshah: [68.41, 26.248], Sakrand: [68.27, 26.14], "Qazi Ahmed": [68.10, 26.30], Daur: [68.32, 26.45], "Naushahro Feroze": [68.122, 26.84], Moro: [68.0, 26.66], Kandiaro: [68.21, 27.06], Bhiria: [68.19, 26.91], Mehrabpur: [68.42, 27.10],
  Sanghar: [68.948, 26.046], Shahdadpur: [68.62, 25.93], "Tando Adam": [68.66, 25.76], Sinjhoro: [68.81, 26.03], Khipro: [69.38, 25.83],
};
const cleanTown = (n) => n.replace(/ Town$| Cantonment$/, "");
const TEHSILS = {}; const TOWNS = {};
for (const d of DISTRICTS) { TEHSILS[d.id] = []; TOWNS[d.id] = []; }
for (const f of tehsilFC.features) {
  const did = f.properties.district;
  const bbox = turf.bbox(f);
  const known = SEATS[f.properties.name];
  const seat = known && inGeom(known, f.geometry) ? known : interiorPoint(f.geometry, bbox);
  TEHSILS[did].push({ name: f.properties.name, geom: f.geometry, bbox, seat });
}
for (const d of DISTRICTS) {
  const hq = inGeom(d.hq, DGEOM[d.id]) ? d.hq : interiorPoint(DGEOM[d.id], DBBOX[d.id]);
  d._hq = hq;
  const hqT = TEHSILS[d.id].find((t) => inGeom(hq, t.geom)) || TEHSILS[d.id][0];
  for (const t of TEHSILS[d.id]) {
    const isHQ = t === hqT;
    TOWNS[d.id].push({ name: cleanTown(t.name), coord: isHQ ? hq : t.seat, hq: isHQ, tehsil: t.name, weight: isHQ ? 4 : 1.4 });
  }
}
function tehsilOf(pt, did) {
  const ts = TEHSILS[did];
  for (const t of ts) if (inGeom(pt, t.geom)) return t.name;
  let best = ts[0], bd = Infinity;
  for (const t of ts) { const d = (t.seat[0] - pt[0]) ** 2 + (t.seat[1] - pt[1]) ** 2; if (d < bd) { bd = d; best = t; } }
  return best.name;
}
function nearestTown(did, pt) {
  let best = TOWNS[did][0], bd = Infinity;
  for (const t of TOWNS[did]) { const d = (t.coord[0] - pt[0]) ** 2 + (t.coord[1] - pt[1]) ** 2; if (d < bd) { bd = d; best = t; } }
  return best;
}
const pickTown = (did) => wpick(TOWNS[did], TOWNS[did].map((t) => t.weight));
const isKarachi = (did) => DISTRICT_BY_ID[did].division === "karachi";
const RURAL = { "karachi-central": 0, "karachi-east": 0, "karachi-south": 0, "karachi-west": 0.03, keamari: 0.08, korangi: 0.02, malir: 0.3, hyderabad: 0.18, sukkur: 0.4, larkana: 0.55, "shaheed-benazirabad": 0.68, mirpurkhas: 0.68, jamshoro: 0.62, tharparkar: 0.95 };
const rural = (did) => RURAL[did] ?? 0.78;
function placeTown(did, sigma = 2.5) { const t = pickTown(did); return near(t.coord, isKarachi(did) ? 2 : sigma, did); }
function placeRural(did) { return chance(0.55) ? near(pickTown(did).coord, isKarachi(did) ? 3 : 14, did) : randomIn(did); }
function placeHQ(did, sigma = 1) { return near(DISTRICT_BY_ID[did]._hq, sigma, did); }

// ------------------------------------------------------------------ names ----
const FIRST = ["Allah Bux", "Ali Bux", "Muhammad Hassan", "Ghulam Rasool", "Haji Khan", "Wali Muhammad", "Pir Bux", "Faiz Muhammad", "Sher Muhammad", "Dur Muhammad", "Ali Murad", "Nabi Bux", "Qadir Bux", "Karim Bux", "Mithal", "Jumo", "Gul Hassan", "Rahim Dino", "Khan Muhammad", "Shah Muhammad", "Hussain Bux", "Imam Bux", "Moula Bux", "Mir Hassan", "Lal Bux", "Rasool Bux", "Ahmed Khan", "Juman", "Sobho", "Dodo", "Bhooral", "Umar", "Dhani Bux", "Fateh Muhammad", "Mehar Ali", "Darya Khan", "Tharo", "Kando", "Ghulam Nabi", "Abdul Karim", "Muhammad Siddique", "Haji Ismail"];
const THAR_FIRST = ["Ramji", "Kirshan", "Lakhmi Chand", "Hemraj", "Devraj", "Bhagchand", "Arjun", "Mohan Lal", "Kheto", "Dharmoon", "Achar", "Lalu"];
const CLAN = ["Jamali", "Soomro", "Chandio", "Junejo", "Memon", "Shaikh", "Abro", "Kalhoro", "Lashari", "Magsi", "Jatoi", "Mahar", "Laghari", "Talpur", "Rajar", "Khoso", "Bhatti", "Samo", "Solangi", "Unar", "Panhwar", "Jokhio", "Khaskheli", "Mallah", "Brohi", "Rind", "Burdi", "Dahar", "Shar", "Jamro", "Sial", "Rahimoon", "Nohri", "Halepoto", "Arain", "Channa", "Kumbhar", "Narejo", "Sahito", "Sangi", "Wassan", "Mangrio", "Hingorjo", "Buriro", "Pitafi", "Bijarani", "Sabzoi", "Odho", "Dal", "Leghari"];
const THAR_CLAN = ["Meghwar", "Kolhi", "Bheel", "Rathore", "Sodho", "Samejo", "Nohri", "Junejo", "Rahimoon", "Dars"];
const KARACHI_AREAS = {
  "karachi-central": ["Nazimabad", "North Nazimabad", "Gulberg", "Federal B Area", "New Karachi", "Liaquatabad", "Buffer Zone", "North Karachi", "Ancholi", "Karimabad", "Hyderi", "Sakhi Hassan"],
  "karachi-east": ["Gulshan-e-Iqbal", "Gulistan-e-Jauhar", "Jamshed Quarters", "PECHS", "Mehmoodabad", "Gulzar-e-Hijri", "Bahadurabad", "Tariq Road", "Ferozabad", "Safoora", "Chanesar Goth", "Scheme 33"],
  "karachi-south": ["Saddar", "Lyari", "Kharadar", "Garden", "Clifton", "Civil Lines", "Soldier Bazaar", "Ranchore Line", "Mithadar", "Kalakot", "Chakiwara", "Burns Road"],
  "karachi-west": ["Orangi Town", "Mominabad", "Manghopir", "Qasba Colony", "Ittehad Town", "Frontier Colony", "Banaras", "Pakhtunabad", "Gulshan-e-Bihar"],
  keamari: ["Keamari", "Baldia Town", "Machar Colony", "Mauripur", "SITE Area", "Saeedabad", "Shershah", "Hawksbay", "Gulbai", "Manora"],
  korangi: ["Korangi", "Landhi", "Model Colony", "Shah Faisal Colony", "Zaman Town", "Bilal Colony", "Korangi Industrial Area", "Mehran Town", "Shah Faisal Town", "Natha Khan"],
  malir: ["Malir", "Shah Latif Town", "Bin Qasim", "Ibrahim Hyderi", "Gadap", "Memon Goth", "Quaidabad", "Murad Memon Goth", "Jam Goth", "Gulshan-e-Hadeed", "Steel Town", "Rehri Goth"],
};
const MOHALLA = ["Station Road", "Old City", "Civil Lines", "New Town", "Sabzi Mandi", "Satellite Town", "Market Area", "Housing Society", "Railway Colony", "Bypass", "Ward No. 3", "Ward No. 7"];
function villageName(did) {
  const thar = ["tharparkar", "umerkot"].includes(did) && chance(0.6);
  const f = thar ? pick(THAR_FIRST) : pick(FIRST);
  const c = thar ? pick(THAR_CLAN) : pick(CLAN);
  return chance(0.82) ? `Goth ${f} ${c}` : `Deh ${pick(CLAN)}`;
}
function localName(did, pt, urban) {
  if (isKarachi(did)) return pick(KARACHI_AREAS[did]);
  if (urban) { const t = nearestTown(did, pt).name; return chance(0.5) ? t : `${pick(MOHALLA)}, ${t}`; }
  return villageName(did);
}

// ----------------------------------------------------------- allocation ----
function allocate(total, weightFn) {
  const w = DISTRICTS.map((d) => Math.max(0, weightFn(d)));
  const sum = w.reduce((a, b) => a + b, 0) || 1;
  const raw = w.map((x) => (x / sum) * total);
  const out = raw.map(Math.floor);
  let rem = total - out.reduce((a, b) => a + b, 0);
  const order = raw.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; k < rem; k++) out[order[k % order.length][1]]++;
  return Object.fromEntries(DISTRICTS.map((d, i) => [d.id, out[i]]));
}
const byRuralPop = (d) => d.population * (0.15 + rural(d.id));
const byPop = (d) => d.population;
const byPopSoft = (d) => Math.pow(d.population, 0.65);

// ------------------------------------------------------------- features ----
const STORE = Object.fromEntries(LAYERS.map((l) => [l.id, []]));
const PREFIX = (id) => id.replace(/-/g, "").toUpperCase().slice(0, 8);
function addFeature(layer, geometry, props) {
  const arr = STORE[layer];
  if (!arr) throw new Error("Unknown layer " + layer);
  const id = props.id || `${PREFIX(layer)}-${String(arr.length + 1).padStart(4, "0")}`;
  const f = { type: "Feature", properties: { id, ...props, updated: props.updated || recentDate() }, geometry };
  arr.push(f);
  return f;
}
function addPoint(layer, pt, props) {
  const did = props.district && inGeom(pt, DGEOM[props.district]) ? props.district : districtOf(pt);
  if (!did) return null;
  return addFeature(layer, { type: "Point", coordinates: [r5(pt[0]), r5(pt[1])] }, { ...props, district: did, tehsil: tehsilOf(pt, did) });
}
function densify(points, noiseKm = 0.6, steps = 3) {
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]];
    out.push(a);
    for (let k = 1; k < steps; k++) {
      const t = k / steps;
      const [dx, dy] = kmToDeg(noiseKm, a[1]);
      out.push([a[0] + (b[0] - a[0]) * t + gauss() * dx * 0.5, a[1] + (b[1] - a[1]) * t + gauss() * dy * 0.5]);
    }
  }
  out.push(points[points.length - 1]);
  return out.map(([x, y]) => [r5(x), r5(y)]);
}
const lineKm = (coords) => r1(turf.length(turf.lineString(coords)));
function lineDistricts(coords) {
  const ls = turf.lineString(coords);
  const len = turf.length(ls);
  const set = new Set();
  for (let k = 0; k <= 40; k++) { const p = turf.along(ls, (len * k) / 40).geometry.coordinates; const d = districtOf(p); if (d) set.add(d); }
  return [...set];
}
function addLine(layer, coords, props) {
  const ds = lineDistricts(coords);
  return addFeature(layer, { type: "LineString", coordinates: coords }, { lengthKm: lineKm(coords), ...props, district: props.district || ds[0] || null, districts: ds.join(",") });
}
function blob(center, rKm, { n = 18, irr = 0.28, sx = 1, sy = 1, rot = 0 } = {}) {
  const ring = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = rKm * (1 + (rand() - 0.5) * 2 * irr);
    let x = Math.cos(a) * r * sx, y = Math.sin(a) * r * sy;
    [x, y] = [x * Math.cos(rot) - y * Math.sin(rot), x * Math.sin(rot) + y * Math.cos(rot)];
    const [dx, dy] = kmToDeg(1, center[1]);
    ring.push([center[0] + x * dx, center[1] + y * dy]);
  }
  ring.push(ring[0]);
  return turf.polygon([ring]);
}
function clipToSindh(poly) {
  try { return turf.intersect(turf.featureCollection([poly, SINDH])); } catch { return poly; }
}
function addPolygon(layer, poly, props) {
  const clipped = clipToSindh(poly);
  if (!clipped) return null;
  const g = turf.truncate(clipped, { precision: 5 }).geometry;
  const c = turf.centroid(clipped).geometry.coordinates;
  const did = districtOf(c) || districtOf(interiorPoint(g, turf.bbox(clipped)));
  return addFeature(layer, g, { areaKm2: r1(turf.area(clipped) / 1e6), ...props, district: did });
}

// =============================================================================
// HEALTH
// =============================================================================
const TERTIARY = [
  ["Jinnah Postgraduate Medical Centre", 67.044, 24.851, 1850], ["Civil Hospital Karachi", 67.01, 24.859, 1900], ["National Institute of Cardiovascular Diseases", 67.039, 24.853, 800],
  ["Abbasi Shaheed Hospital", 67.033, 24.919, 950], ["Sindh Govt. Lyari General Hospital", 66.998, 24.872, 600], ["Liaquat University Hospital, Hyderabad", 68.369, 25.387, 1700],
  ["Chandka Medical College Hospital, Larkana", 68.214, 27.562, 1250], ["Ghulam Muhammad Mahar Medical College Hospital, Sukkur", 68.853, 27.702, 900],
  ["Peoples Medical College Hospital, Nawabshah", 68.413, 26.243, 1100], ["Khairpur Medical College Teaching Hospital", 68.758, 27.527, 650], ["Gambat Institute of Medical Sciences", 68.52, 27.352, 550],
  ["Civil Hospital Mirpurkhas (Teaching)", 69.015, 25.529, 700], ["Shaikh Zayed Women Hospital, Larkana", 68.205, 27.555, 400], ["Sindh Institute of Child Health & Neonatology", 67.06, 24.83, 350],
];
for (const [name, x, y, beds] of TERTIARY) {
  addPoint("health-tertiary", [x, y], { name, category: "Tertiary / Teaching Hospital", beds, doctors: Math.round(beds * between(0.35, 0.55)), nurses: Math.round(beds * between(0.5, 0.8)), opdMonthly: Math.round(beds * between(80, 140)), status: "Functional", management: chance(0.3) ? "Autonomous Board" : "Health Department", services: "Emergency, ICU, Surgery, Lab, Radiology, Dialysis", solarised: yn(0.4), ambulances: int(6, 20) });
}
for (const d of DISTRICTS) {
  if (isKarachi(d.id)) {
    for (let k = 0; k < (d.id === "karachi-south" ? 1 : 2); k++) {
      const p = placeTown(d.id, 1.5);
      addPoint("health-dhq", p, { name: `Sindh Government Hospital ${localName(d.id, p, true)}`, category: "Secondary Hospital", beds: int(100, 300), doctors: int(40, 120), nurses: int(60, 180), opdMonthly: int(18000, 45000), status: functional(0.85, 0.15), management: "Health Department", services: "Emergency, Gynae/Obs, Paeds, Lab, X-Ray", solarised: yn(0.35), ambulances: int(2, 6), district: d.id });
    }
    continue;
  }
  const p = placeHQ(d.id, 0.8);
  addPoint("health-dhq", p, { name: `District Headquarters Hospital ${d.name}`, category: "DHQ Hospital", beds: int(150, 450), doctors: int(45, 140), nurses: int(60, 200), opdMonthly: int(20000, 60000), status: functional(0.82, 0.18), management: "Health Department", services: "Emergency, Gynae/Obs, Paeds, Surgery, Lab, X-Ray, Ultrasound", solarised: yn(0.45), ambulances: int(3, 8), district: d.id });
  for (const t of TOWNS[d.id]) {
    if (t.hq) continue;
    addPoint("health-thq", near(t.coord, 1, d.id), { name: `Taluka Headquarters Hospital ${t.name}`, category: "THQ Hospital", beds: int(40, 120), doctors: int(8, 35), nurses: int(10, 45), opdMonthly: int(6000, 22000), status: functional(0.72, 0.2), management: chance(0.2) ? "PPHI Sindh" : "Health Department", services: pick(["Emergency, Gynae/Obs, Lab", "Emergency, Lab, X-Ray", "Emergency, Gynae/Obs, Lab, X-Ray"]), solarised: yn(0.4), ambulances: int(1, 4), district: d.id });
  }
}
const rhcAlloc = allocate(150, byRuralPop), bhuAlloc = allocate(790, byRuralPop), mchAlloc = allocate(380, byPop);
for (const d of DISTRICTS) {
  for (let i = 0; i < rhcAlloc[d.id]; i++) { const p = placeRural(d.id); addPoint("health-rhc", p, { name: `Rural Health Centre ${localName(d.id, p, false).replace(/^Goth /, "")}`, category: "RHC", beds: int(10, 30), doctors: int(2, 8), nurses: int(3, 10), opdMonthly: int(2500, 9000), status: functional(0.7, 0.2), management: chance(0.65) ? "PPHI Sindh" : "Health Department", services: pick(["OPD, Gynae/Obs, Lab", "OPD, Lab, Immunisation", "OPD, Delivery Room, Lab, Immunisation"]), solarised: yn(0.55), ambulances: int(0, 2), district: d.id }); }
  for (let i = 0; i < bhuAlloc[d.id]; i++) { const p = placeRural(d.id); addPoint("health-bhu", p, { name: `Basic Health Unit ${localName(d.id, p, false)}`, category: "BHU", beds: int(0, 2), doctors: int(0, 2), nurses: int(1, 3), opdMonthly: int(600, 3200), status: functional(0.68, 0.2), management: chance(0.86) ? "PPHI Sindh" : "Health Department", services: pick(["OPD, Immunisation", "OPD, Immunisation, Family Planning", "OPD, MNCH"]), solarised: yn(0.62), ambulances: 0, district: d.id }); }
  for (let i = 0; i < mchAlloc[d.id]; i++) { const urban = chance(1 - rural(d.id) * 0.6); const p = urban ? placeTown(d.id, 3) : placeRural(d.id); addPoint("health-mch", p, { name: `${chance(0.55) ? "MCH Centre" : "Government Dispensary"} ${localName(d.id, p, urban)}`, category: "MCH / Dispensary", beds: int(0, 6), doctors: int(0, 2), nurses: int(1, 4), opdMonthly: int(400, 2600), status: functional(0.7, 0.18), management: "Health Department", services: "OPD, MNCH, Immunisation", solarised: yn(0.4), ambulances: 0, district: d.id }); }
}

// =============================================================================
// SCHOOL EDUCATION
// =============================================================================
let semis = 400000000;
function school(layer, level, d, p, urban) {
  const g = wpick(["Boys", "Girls", "Mixed"], [45, 26, 29]);
  const prefix = { Primary: { Boys: "GBPS", Girls: "GGPS", Mixed: "GPS" }, Elementary: { Boys: "GBES", Girls: "GGES", Mixed: "GES" }, Secondary: { Boys: "GBHS", Girls: "GGHS", Mixed: "GHSS" } }[level][g];
  const base = { Primary: [25, 220], Elementary: [90, 420], Secondary: [180, 1100] }[level];
  const enrol = Math.round(between(...base) * (urban ? 1.6 : 1));
  const girlsShare = g === "Girls" ? 1 : g === "Boys" ? 0 : between(0.32, 0.5);
  const closed = chance(level === "Primary" ? 0.1 : 0.04);
  const teachers = closed ? 0 : Math.max(1, Math.round(enrol / between(25, 55)));
  return addPoint(layer, p, {
    name: `${prefix} ${localName(d.id, p, urban)}`, semis: String(++semis), level, gender: g,
    enrolment: closed ? 0 : enrol, girls: closed ? 0 : Math.round(enrol * girlsShare), teachers, classrooms: Math.max(1, Math.round(enrol / between(30, 50))),
    status: closed ? "Closed" : chance(0.03) ? "Merged / Consolidated" : "Functional",
    building: wpick(["Pakka", "Kacha", "Shelterless"], urban ? [95, 4, 1] : [72, 17, 11]),
    electricity: yn(urban ? 0.92 : 0.52), drinkingWater: yn(urban ? 0.9 : 0.58), toilets: yn(urban ? 0.93 : 0.6), boundaryWall: yn(urban ? 0.9 : 0.55), district: d.id,
  });
}
const prim = allocate(2600, (d) => d.population * (0.35 + rural(d.id))), elem = allocate(520, byPop), sec = allocate(680, byPop), nfe = allocate(320, byRuralPop);
for (const d of DISTRICTS) {
  for (let i = 0; i < prim[d.id]; i++) { const urban = chance(1 - rural(d.id) * 0.85); school("sch-primary", "Primary", d, urban ? placeTown(d.id, 4) : placeRural(d.id), urban); }
  for (let i = 0; i < elem[d.id]; i++) { const urban = chance(1 - rural(d.id) * 0.7); school("sch-elementary", "Elementary", d, urban ? placeTown(d.id, 4) : placeRural(d.id), urban); }
  for (let i = 0; i < sec[d.id]; i++) { const urban = chance(1 - rural(d.id) * 0.5); school("sch-secondary", "Secondary", d, urban ? placeTown(d.id, 3) : placeRural(d.id), urban); }
  for (let i = 0; i < nfe[d.id]; i++) { const p = placeRural(d.id); addPoint("sch-literacy", p, { name: `Non-Formal Education Centre ${localName(d.id, p, false)}`, programme: pick(["Accelerated Learning Programme", "Adult Literacy", "Non-Formal Basic Education"]), learners: int(18, 65), femaleLearners: int(8, 40), facilitators: int(1, 3), status: chance(0.88) ? "Functional" : "Closed", district: d.id }); }
}

// =============================================================================
// COLLEGES, UNIVERSITIES, BOARDS, TEVTA
// =============================================================================
const degAlloc = allocate(185, (d) => Math.pow(d.population, 0.85)), hscAlloc = allocate(140, byPopSoft);
for (const d of DISTRICTS) {
  for (let i = 0; i < degAlloc[d.id]; i++) { const p = placeTown(d.id, 2.5); const g = wpick(["Boys", "Girls", "Co-education"], [40, 35, 25]); addPoint("col-degree", p, { name: `Govt. ${g === "Co-education" ? "" : g + " "}Degree College ${localName(d.id, p, true)}`, gender: g, enrolment: int(400, 3800), faculty: int(18, 120), programmes: pick(["Intermediate, BA, BSc", "Intermediate, BS (4-yr)", "Intermediate, BA, BCom, BS"]), status: "Functional", district: d.id }); }
  for (let i = 0; i < hscAlloc[d.id]; i++) { const p = placeTown(d.id, 5); const g = wpick(["Boys", "Girls", "Co-education"], [42, 33, 25]); addPoint("col-hsc", p, { name: `Govt. Higher Secondary College ${localName(d.id, p, true)}`, gender: g, enrolment: int(150, 1400), faculty: int(8, 45), programmes: "Pre-Medical, Pre-Engineering, Humanities, Commerce", status: "Functional", district: d.id }); }
}
for (const [name, x, y] of [["Cadet College Petaro", 68.315, 25.52], ["Cadet College Larkana", 68.24, 27.545], ["Cadet College Sanghar", 68.96, 26.03], ["Cadet College Karampur", 68.72, 28.06], ["Cadet College Ghotki", 69.33, 28.0], ["Cadet College Mirpurkhas", 69.03, 25.55]]) {
  addPoint("col-cadet", [x, y], { name, gender: "Boys", enrolment: int(450, 900), faculty: int(35, 70), programmes: "Class VIII - XII (Boarding)", status: "Functional" });
}
const UNIS = [
  ["University of Karachi", 67.118, 24.941, 1951, "General"], ["NED University of Engineering & Technology", 67.111, 24.933, 1977, "Engineering"], ["Dow University of Health Sciences", 67.01, 24.861, 2003, "Medical"],
  ["Jinnah Sindh Medical University", 67.043, 24.851, 2012, "Medical"], ["Sindh Madressatul Islam University", 67.002, 24.854, 2012, "General"], ["Benazir Bhutto Shaheed University Lyari", 66.995, 24.872, 2010, "General"],
  ["Dawood University of Engineering & Technology", 67.04, 24.882, 2013, "Engineering"], ["University of Sindh, Jamshoro", 68.265, 25.415, 1947, "General"], ["Mehran University of Engineering & Technology", 68.262, 25.405, 1977, "Engineering"],
  ["Liaquat University of Medical & Health Sciences", 68.28, 25.425, 2001, "Medical"], ["Shaheed Allah Bux Soomro University of Art, Design & Heritages", 68.272, 25.41, 2018, "Arts"], ["Sindh Agriculture University, Tando Jam", 68.535, 25.425, 1977, "Agriculture"],
  ["Government College University Hyderabad", 68.37, 25.39, 2018, "General"], ["University of Sufism & Modern Sciences, Bhitshah", 68.49, 25.8, 2018, "General"], ["Shah Abdul Latif University, Khairpur", 68.757, 27.518, 1987, "General"],
  ["Benazir Bhutto Shaheed University of Technology & Skill Development", 68.77, 27.51, 2018, "Engineering"], ["Sukkur IBA University", 68.853, 27.722, 2017, "Business"], ["Begum Nusrat Bhutto Women University, Sukkur", 68.865, 27.69, 2018, "General"],
  ["Shaheed Mohtarma Benazir Bhutto Medical University, Larkana", 68.215, 27.565, 2008, "Medical"], ["Shaikh Ayaz University, Shikarpur", 68.645, 27.955, 2018, "General"], ["Quaid-e-Awam University of Engineering, Science & Technology", 68.39, 26.21, 1996, "Engineering"],
  ["Peoples University of Medical & Health Sciences for Women", 68.41, 26.24, 2010, "Medical"], ["Shaheed Benazir Bhutto University, Shaheed Benazirabad", 68.365, 26.27, 2012, "General"], ["Thar Institute of Engineering, Science & Technology", 69.81, 24.75, 2019, "Engineering"],
];
for (const [name, x, y, est, type] of UNIS) addPoint("uni-public", [x, y], { name, type, established: est, students: int(2500, 42000), faculty: int(120, 1600), programmes: int(18, 140), status: "Chartered (Sindh)" });
const CAMPUS = [["University of Sindh - Larkana Campus", "larkana"], ["University of Sindh - Mirpurkhas Campus", "mirpurkhas"], ["University of Sindh - Dadu Campus", "dadu"], ["University of Sindh - Thatta Campus", "thatta"], ["University of Sindh - Badin Campus", "badin"], ["University of Sindh - Naushahro Feroze Campus", "naushahro-feroze"], ["SALU - Ghotki Campus", "ghotki"], ["SALU - Shahdadkot Campus", "kambar-shahdadkot"], ["MUET - SZAB Campus Khairpur", "khairpur"], ["QUEST - Larkana Campus", "larkana"], ["Sukkur IBA - Kandhkot Campus", "kashmore"], ["Sukkur IBA - Mirpurkhas Campus", "mirpurkhas"], ["Sukkur IBA - Dadu Campus", "dadu"], ["Sukkur IBA - Jacobabad Campus", "jacobabad"], ["SAU - Umerkot Campus", "umerkot"], ["SAU - Khairpur Campus", "khairpur"], ["LUMHS - Thar Campus", "tharparkar"], ["University of Sindh - Mithi Campus", "tharparkar"], ["SMBBMU - Kambar Campus", "kambar-shahdadkot"], ["University of Karachi - Malir Campus", "malir"]];
for (const [name, did] of CAMPUS) addPoint("uni-campus", placeHQ(did, 3), { name, students: int(300, 4500), faculty: int(15, 140), programmes: int(4, 26), status: chance(0.85) ? "Functional" : "Under Development", district: did });
for (const [name, x, y] of [["Board of Intermediate Education Karachi", 67.073, 24.92], ["Board of Secondary Education Karachi", 67.052, 24.93], ["Sindh Board of Technical Education", 67.08, 24.9], ["BISE Hyderabad", 68.36, 25.38], ["BISE Sukkur", 68.86, 27.71], ["BISE Larkana", 68.205, 27.56], ["BISE Mirpurkhas", 69.005, 25.535], ["BISE Shaheed Benazirabad", 68.405, 26.255]])
  addPoint("uni-boards", [x, y], { name, candidatesAnnual: int(60000, 420000), examCentres: int(80, 650), districtsServed: int(3, 7), status: "Functional" });
const tevAlloc = allocate(220, byPopSoft);
for (const d of DISTRICTS) for (let i = 0; i < tevAlloc[d.id]; i++) { const p = placeTown(d.id, 3); const type = wpick(["Government College of Technology", "Government Polytechnic Institute", "Government Vocational Institute", "Government Monotechnic", "Women Vocational Training Centre"], [10, 14, 34, 12, 30]); addPoint("tevta-institutes", p, { name: `${type} ${localName(d.id, p, true)}`, type, trades: int(4, 22), enrolment: int(80, 1400), labsWorkshops: int(2, 18), status: functional(0.82, 0.12), district: d.id }); }

// =============================================================================
// POPULATION WELFARE, SPORTS
// =============================================================================
const pwAlloc = allocate(360, byPop);
for (const d of DISTRICTS) for (let i = 0; i < pwAlloc[d.id]; i++) { const urban = chance(1 - rural(d.id) * 0.7); const p = urban ? placeTown(d.id, 3) : placeRural(d.id); const type = wpick(["Family Welfare Centre", "Reproductive Health Services Centre (A)", "Reproductive Health Services Centre (B)", "Mobile Service Unit Base"], [70, 8, 14, 8]); addPoint("pw-centres", p, { name: `${type} ${localName(d.id, p, urban)}`, type, clientsMonthly: int(80, 1600), staff: int(2, 14), status: functional(0.8, 0.12), district: d.id }); }
for (const [name, x, y, cap] of [["National Stadium Karachi", 67.077, 24.894, 34000], ["KMC Sports Complex Kashmir Road", 67.065, 24.88, 8000], ["Niaz Stadium Hyderabad", 68.36, 25.388, 15000], ["Larkana Sports Complex", 68.22, 27.565, 6000]])
  addPoint("sp-venues", [x, y], { name, type: "Stadium", capacity: cap, disciplines: "Cricket, Hockey, Football, Athletics", status: "Functional" });
const spAlloc = allocate(56, byPopSoft);
for (const d of DISTRICTS) for (let i = 0; i < spAlloc[d.id]; i++) { const p = placeTown(d.id, 2); const type = wpick(["Sports Complex", "Stadium", "Youth Centre", "Gymnasium"], [45, 20, 20, 15]); addPoint("sp-venues", p, { name: `${type} ${localName(d.id, p, true)}`, type, capacity: int(500, 9000), disciplines: pick(["Cricket, Football", "Hockey, Athletics", "Indoor Games, Gym", "Multi-sport"]), status: wpick(["Functional", "Under Construction", "Non-Functional"], [75, 15, 10]), district: d.id }); }

// =============================================================================
// WORKS & SERVICES - roads, bridges, buildings
// =============================================================================
const HIGHWAYS = [
  { name: "N-5 National Highway", owner: "NHA (Federal)", lanes: 4, condition: "Fair", pts: [[67.21, 24.87], [67.58, 24.74], [67.92, 24.75], [68.03, 25.06], [68.3, 25.36], [68.37, 25.4], [68.42, 25.81], [68.27, 26.14], [68.0, 26.66], [68.21, 27.06], [68.5, 27.29], [68.76, 27.53], [68.9, 27.69], [69.11, 27.86], [69.32, 28.01], [69.7, 28.04], [69.73, 28.16], [69.85, 28.27]] },
  { name: "M-9 Karachi-Hyderabad Motorway", owner: "NHA (Federal)", lanes: 6, condition: "Good", pts: [[67.09, 24.95], [67.35, 25.05], [67.8, 25.17], [68.1, 25.3], [68.33, 25.42]] },
  { name: "N-55 Indus Highway", owner: "NHA (Federal)", lanes: 2, condition: "Poor", pts: [[68.3, 25.37], [68.23, 25.92], [67.87, 26.43], [67.78, 26.73], [67.82, 27.18], [68.21, 27.56], [68.29, 27.8], [68.64, 27.96], [69.18, 28.24], [69.58, 28.43], [69.75, 28.55]] },
  { name: "N-65 Sukkur-Jacobabad Highway", owner: "NHA (Federal)", lanes: 2, condition: "Fair", pts: [[68.86, 27.7], [68.64, 27.96], [68.44, 28.28], [68.25, 28.55]] },
  { name: "M-6 Hyderabad-Sukkur Motorway", owner: "NHA (Federal)", lanes: 6, condition: "Under Construction", pts: [[68.4, 25.45], [68.52, 25.7], [68.55, 26.0], [68.45, 26.3], [68.4, 26.7], [68.55, 27.1], [68.8, 27.4], [68.95, 27.62]] },
  { name: "Hyderabad-Mirpurkhas Dual Carriageway", owner: "Provincial (W&S)", lanes: 4, condition: "Good", pts: [[68.4, 25.39], [68.53, 25.43], [68.72, 25.46], [69.01, 25.53]] },
  { name: "Mirpurkhas-Umerkot Road", owner: "Provincial (W&S)", lanes: 2, condition: "Fair", pts: [[69.01, 25.53], [69.37, 25.45], [69.74, 25.36]] },
  { name: "Mirpurkhas-Mithi-Islamkot-Nagarparkar Road", owner: "Provincial (W&S)", lanes: 2, condition: "Good", pts: [[69.01, 25.53], [69.3, 24.98], [69.4, 24.85], [69.8, 24.74], [70.18, 24.7], [70.5, 24.52], [70.75, 24.36]] },
  { name: "Thatta-Sujawal-Badin Road", owner: "Provincial (W&S)", lanes: 2, condition: "Poor", pts: [[67.92, 24.75], [68.08, 24.61], [68.26, 24.73], [68.55, 24.68], [68.84, 24.66]] },
  { name: "Hyderabad-Tando Muhammad Khan-Badin Road", owner: "Provincial (W&S)", lanes: 2, condition: "Fair", pts: [[68.38, 25.37], [68.54, 25.12], [68.66, 25.04], [68.84, 24.66]] },
  { name: "Sukkur-Larkana Road", owner: "Provincial (W&S)", lanes: 2, condition: "Fair", pts: [[68.86, 27.7], [68.6, 27.66], [68.36, 27.67], [68.21, 27.56]] },
  { name: "Larkana-Kambar-Shahdadkot Road", owner: "Provincial (W&S)", lanes: 2, condition: "Poor", pts: [[68.21, 27.56], [68.0, 27.59], [67.91, 27.85]] },
  { name: "Nawabshah-Sanghar Road", owner: "Provincial (W&S)", lanes: 2, condition: "Fair", pts: [[68.41, 26.25], [68.7, 26.15], [68.95, 26.05]] },
  { name: "Sanghar-Mirpurkhas Road", owner: "Provincial (W&S)", lanes: 2, condition: "Under Construction", pts: [[68.95, 26.05], [69.1, 25.8], [69.01, 25.53]] },
  { name: "Moro-Dadu Road & Bridge", owner: "Provincial (W&S)", lanes: 2, condition: "Good", pts: [[68.0, 26.66], [67.9, 26.7], [67.78, 26.73]] },
  { name: "Sehwan-Jamshoro Road (Dualisation)", owner: "Provincial (W&S)", lanes: 4, condition: "Under Construction", pts: [[68.28, 25.43], [68.24, 25.75], [68.1, 26.1], [67.87, 26.42]] },
  { name: "Thar Coal Field Access Road", owner: "Provincial (W&S)", lanes: 2, condition: "Good", pts: [[68.84, 24.66], [69.2, 24.7], [69.8, 24.74], [70.05, 24.85], [70.2, 24.8]] },
];
for (const h of HIGHWAYS) addLine("ws-highways", densify(h.pts, 0.8, 3), { name: h.name, owner: h.owner, roadClass: h.owner.startsWith("NHA") ? "National Highway / Motorway" : "Provincial Highway", lanes: h.lanes, surface: "Asphalt", condition: h.condition, lastRehab: int(2012, 2025), aadt: int(4000, 38000) });
const CONDS = ["Good", "Fair", "Poor", "Under Construction"], CONDW = [34, 34, 24, 8];
for (const d of DISTRICTS) {
  if (isKarachi(d.id)) continue;
  const hq = TOWNS[d.id].find((t) => t.hq);
  for (const t of TOWNS[d.id]) {
    if (t.hq) continue;
    const coords = densify([hq.coord, t.coord], 1.2, 4);
    addLine("ws-roads", coords, { name: `${hq.name}-${t.name} Road`, roadClass: "Provincial Road", lanes: chance(0.25) ? 4 : 2, surface: "Asphalt", condition: wpick(CONDS, CONDW), lastRehab: int(2008, 2025), district: d.id });
  }
  const n = Math.round(3 + rural(d.id) * 6);
  for (let i = 0; i < n; i++) {
    const t = pickTown(d.id); const v = near(t.coord, 12, d.id); const vn = villageName(d.id);
    addLine("ws-roads", densify([t.coord, v], 0.8, 3), { name: `${t.name} to ${vn} Road`, roadClass: "District / Farm-to-Market Road", lanes: 1, surface: chance(0.8) ? "Asphalt" : "Shingle", condition: wpick(CONDS, [26, 34, 32, 8]), lastRehab: int(2005, 2025), district: d.id });
  }
}
const CANAL_NAMES = ["Rohri Canal", "Nara Canal", "Dadu Canal", "Rice Canal", "Khairpur East Canal", "Khairpur West Canal", "Begari Sindh Feeder", "Ghotki Feeder", "Fuleli Canal", "Pinyari Feeder", "Kalri Baghar Feeder", "Akram Wah", "Jamrao Canal", "North Western Canal"];
const brAlloc = allocate(95, byPopSoft);
for (const d of DISTRICTS) for (let i = 0; i < brAlloc[d.id]; i++) { const t = pickTown(d.id); const p = near(t.coord, isKarachi(d.id) ? 2 : 8, d.id); const over = isKarachi(d.id) ? pick(["Lyari River", "Malir River", "Railway Line", "Nullah"]) : pick([...CANAL_NAMES, "Indus River", "Drain", "Railway Line"]); addPoint("ws-bridges", p, { name: `Bridge over ${over} at ${localName(d.id, p, true)}`, type: pick(["RCC Girder", "Pre-stressed Concrete", "Steel Truss", "Box Culvert"]), spanM: int(18, over === "Indus River" ? 1100 : 220), lanes: pick([2, 2, 4]), builtYear: int(1965, 2024), condition: wpick(["Good", "Fair", "Poor"], [40, 40, 20]), district: d.id }); }
const bldAlloc = allocate(210, byPopSoft);
for (const d of DISTRICTS) for (let i = 0; i < bldAlloc[d.id]; i++) { const p = placeTown(d.id, 1.5); const type = wpick(["Circuit House", "Rest House", "Govt Offices Complex", "Judicial Complex", "Officers Residential Colony", "District Secretariat"], [8, 28, 22, 12, 18, 12]); addPoint("ws-buildings", p, { name: `${type} ${localName(d.id, p, true)}`, type, coveredAreaSqft: int(4000, 120000), builtYear: int(1950, 2025), condition: wpick(["Good", "Fair", "Poor", "Dangerous"], [38, 38, 19, 5]), district: d.id }); }

// =============================================================================
// TRANSPORT & SMTA
// =============================================================================
const KHI = { modelColony: [67.195, 24.893], malirHalt: [67.198, 24.896], nursery: [67.065, 24.862], dockyard: [66.985, 24.835], tower: [67.0, 24.851], saddar: [67.028, 24.859], powerHouse: [67.053, 24.983], nagan: [67.068, 24.965], indusHosp: [67.143, 24.836], hadeed: [67.369, 24.866], numaish: [67.034, 24.873], ibrahimHyderi: [67.142, 24.805], hawksbay: [66.88, 24.86], seaView: [67.035, 24.797], cmhMalir: [67.215, 24.93], bahria: [67.3, 25.01], surjani: [67.056, 25.028], orangi: [66.99, 24.955], shireen: [67.025, 24.835], gulshanCh: [67.09, 24.92], landhi: [67.2, 24.85], clifton: [67.03, 24.81], northKarachi: [67.06, 25.0], baldia: [66.96, 24.94], korangi: [67.13, 24.83], sohrab: [67.09, 24.95] };
const BUS = [
  ["R-1", "Model Colony - Dockyard", ["modelColony", "nursery", "saddar", "tower", "dockyard"], "Diesel-Hybrid"], ["R-2", "Power House - Indus Hospital", ["powerHouse", "nagan", "gulshanCh", "indusHosp"], "Diesel-Hybrid"],
  ["R-3", "Power House - Shan Chowrangi", ["powerHouse", "sohrab", "baldia"], "Diesel-Hybrid"], ["R-4", "Power House - Tower", ["powerHouse", "nagan", "numaish", "tower"], "Diesel-Hybrid"],
  ["R-9", "Gulshan-e-Hadeed - Tower", ["hadeed", "landhi", "korangi", "saddar", "tower"], "Diesel-Hybrid"], ["R-10", "Numaish - Ibrahim Hyderi", ["numaish", "nursery", "korangi", "ibrahimHyderi"], "Diesel-Hybrid"],
  ["R-11", "Miran Nakka - Shireen Jinnah Colony", ["orangi", "tower", "shireen"], "Diesel-Hybrid"], ["R-13", "Hawksbay - Tower", ["hawksbay", "dockyard", "tower"], "Diesel-Hybrid"],
  ["EV-1", "CMH Malir - Sea View", ["cmhMalir", "malirHalt", "nursery", "clifton", "seaView"], "Electric (EV)"], ["EV-2", "Bahria Town - Malir Halt", ["bahria", "sohrab", "cmhMalir", "malirHalt"], "Electric (EV)"],
  ["EV-3", "North Karachi - Saddar", ["northKarachi", "nagan", "gulshanCh", "saddar"], "Electric (EV)"], ["P-1", "Pink Bus: Model Colony - Tower", ["modelColony", "nursery", "tower"], "Pink (Women Only)"],
];
for (const [no, name, stops, type] of BUS) addLine("tr-bus-routes", densify(stops.map((s) => KHI[s]), 0.25, 3), { name: `Route ${no}: ${name}`, routeNo: no, city: "Karachi", busType: type, fleet: int(10, 40), dailyRidership: int(8000, 46000), fareRs: pick([50, 80, 120]), status: "Operational" });
for (const [city, pts] of [["Hyderabad", [[68.27, 25.42], [68.33, 25.4], [68.37, 25.39], [68.41, 25.36]]], ["Hyderabad", [[68.37, 25.39], [68.38, 25.45], [68.36, 25.5]]], ["Sukkur", [[68.82, 27.72], [68.86, 27.7], [68.9, 27.69], [69.0, 27.75]]], ["Larkana", [[68.16, 27.53], [68.21, 27.56], [68.26, 27.6]]], ["Mirpurkhas", [[68.98, 25.51], [69.01, 25.53], [69.05, 25.55]]], ["Shaheed Benazirabad", [[68.37, 26.22], [68.41, 26.25], [68.45, 26.27]]]])
  addLine("tr-bus-routes", densify(pts, 0.2, 3), { name: `${city} People's Bus Service Route ${int(1, 5)}`, routeNo: `${city.slice(0, 3).toUpperCase()}-${int(1, 9)}`, city, busType: chance(0.4) ? "Electric (EV)" : "Diesel-Hybrid", fleet: int(6, 20), dailyRidership: int(3000, 16000), fareRs: pick([40, 50, 60]), status: chance(0.8) ? "Operational" : "Planned" });
for (const [name, x, y] of [["Yousuf Goth Inter-city Bus Terminal", 66.985, 24.965], ["Sohrab Goth Bus Terminal", 67.09, 24.95], ["Northern Bypass Truck & Bus Terminal", 67.02, 25.03], ["Malir Bus Depot (EV)", 67.21, 24.9], ["Korangi Bus Depot", 67.15, 24.84], ["Surjani BRT Depot", 67.05, 25.035], ["Hyderabad Inter-city Bus Terminal", 68.37, 25.42], ["Sukkur Bus Terminal", 68.84, 27.71], ["Larkana Bus Terminal", 68.2, 27.57]])
  addPoint("tr-terminals", [x, y], { name, type: name.includes("Depot") ? "Depot" : "Terminal", bays: int(20, 140), dailyDepartures: int(80, 900), status: "Functional" });
const termAlloc = allocate(20, (d) => (isKarachi(d.id) || ["hyderabad", "sukkur", "larkana"].includes(d.id) ? 0 : Math.pow(d.population, 0.5)));
for (const d of DISTRICTS) for (let i = 0; i < termAlloc[d.id]; i++) addPoint("tr-terminals", placeHQ(d.id, 1.5), { name: `${nearestTown(d.id, d._hq).name} Bus Terminal`, type: "Terminal", bays: int(10, 50), dailyDepartures: int(30, 220), status: chance(0.85) ? "Functional" : "Under Construction", district: d.id });
for (const [name, did] of [["VEECS Karachi (Sohrab Goth)", "karachi-east"], ["VEECS Karachi (Korangi)", "korangi"], ["VEECS Hyderabad", "hyderabad"], ["VEECS Sukkur", "sukkur"], ["VEECS Larkana", "larkana"], ["VEECS Shaheed Benazirabad", "shaheed-benazirabad"], ["VEECS Mirpurkhas", "mirpurkhas"], ["VEECS Khairpur", "khairpur"]])
  addPoint("tr-veecs", placeHQ(did, 2), { name, vehiclesInspectedMonthly: int(800, 9000), lanes: int(2, 6), status: chance(0.8) ? "Functional" : "Under Construction", district: did });
const BRT = [
  { name: "Green Line BRT", color: "#16a34a", status: "Operational", pts: [[67.056, 25.028], [67.055, 25.0], [67.053, 24.983], [67.068, 24.965], [67.058, 24.945], [67.045, 24.925], [67.036, 24.905], [67.04, 24.885], [67.034, 24.873], [67.012, 24.858], [67.0, 24.851]] },
  { name: "Orange Line BRT", color: "#f97316", status: "Operational", pts: [[66.983, 24.956], [67.0, 24.948], [67.02, 24.938], [67.044, 24.93]] },
  { name: "Red Line BRT", color: "#dc2626", status: "Under Construction", pts: [[67.198, 24.896], [67.17, 24.91], [67.135, 24.93], [67.11, 24.925], [67.096, 24.918], [67.08, 24.905], [67.06, 24.89], [67.034, 24.873]] },
  { name: "Yellow Line BRT", color: "#eab308", status: "Under Construction", pts: [[67.205, 24.855], [67.17, 24.845], [67.13, 24.84], [67.09, 24.845], [67.065, 24.862], [67.045, 24.868], [67.034, 24.873]] },
  { name: "Blue Line BRT", color: "#2563eb", status: "Planned", pts: [[67.3, 25.01], [67.2, 24.99], [67.09, 24.95], [67.06, 24.92], [67.04, 24.885]] },
  { name: "Karachi Circular Railway (KCR)", color: "#64748b", status: "Planned", pts: [[67.007, 24.849], [66.99, 24.88], [67.005, 24.91], [67.015, 24.94], [67.04, 24.935], [67.07, 24.93], [67.095, 24.925], [67.105, 24.9], [67.12, 24.885], [67.08, 24.865], [67.04, 24.852], [67.007, 24.849]] },
];
for (const b of BRT) {
  const coords = densify(b.pts, 0.08, 3);
  addLine("smta-corridors", coords, { name: b.name, lineColor: b.color, status: b.status, stations: 0, dailyRiders: b.status === "Operational" ? int(45000, 90000) : 0, fleet: b.status === "Operational" ? int(25, 80) : 0, fundedBy: pick(["Federal PSDP", "Provincial ADP", "ADB", "AIIB / Provincial"]) });
  const ls = turf.lineString(coords); const len = turf.length(ls); const n = Math.max(3, Math.round(len / 1.3));
  for (let k = 0; k <= n; k++) { const p = turf.along(ls, (len * k) / n).geometry.coordinates; addPoint("smta-stations", p, { name: `${b.name.replace(" BRT", "")} - Station ${k + 1}`, line: b.name, lineColor: b.color, status: b.status, boardingsDaily: b.status === "Operational" ? int(1200, 9000) : 0 }); }
  STORE["smta-corridors"].at(-1).properties.stations = n + 1;
}

// =============================================================================
// LOCAL GOVERNMENT
// =============================================================================
const KHI_TMC = { "karachi-central": ["Gulberg", "Liaquatabad", "New Karachi", "Nazimabad", "North Nazimabad"], "karachi-east": ["Gulshan-e-Iqbal", "Jinnah", "Chanesar", "Safoora", "Sohrab Goth"], "karachi-south": ["Lyari", "Saddar", "Clifton"], "karachi-west": ["Orangi", "Mominabad", "Manghopir"], keamari: ["Baldia", "Keamari", "Mauripur", "SITE"], korangi: ["Korangi", "Landhi", "Model Colony", "Shah Faisal"], malir: ["Malir", "Ibrahim Hyderi", "Gadap", "Murad Memon", "Airport"] };
addPoint("lg-councils", [67.026, 24.861], { name: "Karachi Metropolitan Corporation", councilType: "Metropolitan Corporation", unionCouncils: 246, populationServed: 20380000, budgetM: int(48000, 60000), ownRevenueM: int(9000, 14000) });
for (const [did, list] of Object.entries(KHI_TMC)) for (const n of list) addPoint("lg-councils", placeTown(did, 1.5), { name: `${n} Town Municipal Corporation`, councilType: "Town Municipal Corporation", unionCouncils: int(7, 14), populationServed: int(500000, 1300000), budgetM: int(900, 3200), ownRevenueM: int(80, 600), district: did });
const MC_CORP = ["hyderabad", "sukkur", "larkana", "mirpurkhas", "shaheed-benazirabad"];
for (const d of DISTRICTS) {
  if (isKarachi(d.id)) continue;
  const corp = MC_CORP.includes(d.id);
  addPoint("lg-councils", placeHQ(d.id, 0.6), { name: `${corp ? "Municipal Corporation" : "Municipal Committee"} ${TOWNS[d.id].find((t) => t.hq).name}`, councilType: corp ? "Municipal Corporation" : "Municipal Committee", unionCouncils: int(8, 40), populationServed: int(150000, 1900000), budgetM: int(400, 4500), ownRevenueM: int(30, 600), district: d.id });
  addPoint("lg-councils", near(d._hq, 2, d.id), { name: `District Council ${d.name}`, councilType: "District Council", unionCouncils: int(30, 70), populationServed: int(500000, 1500000), budgetM: int(800, 3000), ownRevenueM: int(40, 300), district: d.id });
  for (const t of TOWNS[d.id]) {
    if (t.hq) continue;
    const mc = chance(0.35);
    addPoint("lg-councils", near(t.coord, 0.6, d.id), { name: `${mc ? "Municipal Committee" : "Town Committee"} ${t.name}`, councilType: mc ? "Municipal Committee" : "Town Committee", unionCouncils: int(2, 12), populationServed: int(25000, 250000), budgetM: int(40, 500), ownRevenueM: int(3, 60), district: d.id });
  }
  for (let i = 0; i < Math.round(1 + rural(d.id) * 3); i++) { const p = placeRural(d.id); addPoint("lg-councils", p, { name: `Town Committee ${villageName(d.id).replace(/^(Goth|Deh) /, "")}`, councilType: "Town Committee", unionCouncils: int(1, 4), populationServed: int(12000, 60000), budgetM: int(15, 120), ownRevenueM: int(1, 15), district: d.id }); }
}
const fireAlloc = allocate(82, (d) => Math.pow(d.population, isKarachi(d.id) ? 1.05 : 0.8));
for (const d of DISTRICTS) for (let i = 0; i < fireAlloc[d.id]; i++) { const p = i === 0 && !isKarachi(d.id) ? placeHQ(d.id, 1) : placeTown(d.id, 2); addPoint("lg-fire", p, { name: `Fire Station ${localName(d.id, p, true)}`, fireTenders: int(1, 8), snorkels: int(0, 2), bowsers: int(0, 3), staff: int(12, 70), avgResponseMin: int(8, 32), status: functional(0.78, 0.17), district: d.id }); }
for (const [name, x, y, type] of [["Jam Chakro Landfill Site", 67.06, 25.045, "Engineered Landfill"], ["Gondal Pass Landfill Site", 67.36, 24.98, "Engineered Landfill"], ["GTS Sharafi Goth", 67.17, 24.85, "Garbage Transfer Station"], ["GTS Baldia", 66.96, 24.95, "Garbage Transfer Station"], ["GTS Gulbai", 66.98, 24.87, "Garbage Transfer Station"], ["GTS Malir", 67.21, 24.91, "Garbage Transfer Station"], ["GTS Jam Chakro", 67.04, 25.02, "Garbage Transfer Station"]])
  addPoint("lg-swm", [x, y], { name, type, capacityTPD: type.includes("Landfill") ? int(3500, 6000) : int(500, 1500), operator: "Sindh Solid Waste Management Board", status: "Functional" });
const swmAlloc = allocate(40, (d) => (isKarachi(d.id) ? 0 : Math.pow(d.population, 0.6)));
for (const d of DISTRICTS) for (let i = 0; i < swmAlloc[d.id]; i++) { const t = pickTown(d.id); const type = wpick(["Garbage Transfer Station", "Landfill Site", "Composting Plant", "Collection Depot"], [40, 25, 10, 25]); addPoint("lg-swm", near(t.coord, 4, d.id), { name: `${type} ${t.name}`, type, capacityTPD: int(30, 600), operator: pick(["Sindh Solid Waste Management Board", "Municipal Committee"]), status: functional(0.7, 0.2), district: d.id }); }
for (const [name, x, y, acres] of [["Bagh Ibne Qasim", 67.03, 24.81, 130], ["Hill Park", 67.07, 24.87, 62], ["Safari Park", 67.12, 24.93, 148], ["Aziz Bhatti Park", 67.09, 24.91, 60], ["Rani Bagh (Hyderabad)", 68.37, 25.393, 58]])
  addPoint("lg-parks", [x, y], { name, type: "City Park", areaAcres: acres, visitorsMonthly: int(40000, 250000), status: "Functional" });
const parkAlloc = allocate(120, (d) => Math.pow(d.population, 1) * (1.3 - rural(d.id)));
for (const d of DISTRICTS) for (let i = 0; i < parkAlloc[d.id]; i++) { const p = placeTown(d.id, 2); addPoint("lg-parks", p, { name: `${localName(d.id, p, true)} Park`, type: pick(["Neighbourhood Park", "Family Park", "Children's Park", "Playground"]), areaAcres: r1(between(0.5, 22)), visitorsMonthly: int(800, 30000), status: wpick(["Functional", "Needs Rehabilitation", "Under Development"], [65, 25, 10]), district: d.id }); }

// =============================================================================
// SCIENCE & IT
// =============================================================================
for (const [name, x, y, status] of [["Sindh IT Tower (Software Technology Park)", 67.07, 24.86, "Under Construction"], ["Karachi Incubation & Innovation Centre", 67.11, 24.932, "Functional"], ["Hyderabad Incubation Centre (MUET)", 68.262, 25.403, "Functional"], ["Sukkur IT Park (Sukkur IBA)", 68.85, 27.72, "Functional"], ["Larkana Innovation Hub", 68.21, 27.56, "Functional"], ["QUEST Technology Incubator, Nawabshah", 68.39, 26.215, "Functional"], ["Thar Digital Skills Centre, Mithi", 69.8, 24.745, "Functional"], ["Mirpurkhas Freelancers Hub", 69.01, 25.525, "Planned"]])
  addPoint("sit-parks", [x, y], { name, startups: status === "Functional" ? int(8, 95) : 0, seats: int(60, 1200), trainedYouth: status === "Functional" ? int(300, 6000) : 0, status });
for (const d of DISTRICTS) addPoint("sit-centres", placeHQ(d.id, 1), { name: `e-Governance Facilitation Centre ${d.name}`, servicesOffered: int(12, 46), visitorsMonthly: int(900, 14000), status: chance(0.85) ? "Functional" : "Under Setup", district: d.id });
const wifiAlloc = allocate(46, (d) => Math.pow(d.population, 1.1) * (1.2 - rural(d.id)));
for (const d of DISTRICTS) for (let i = 0; i < wifiAlloc[d.id]; i++) { const p = placeTown(d.id, 2); addPoint("sit-wifi", p, { name: `Free Wi-Fi Zone - ${localName(d.id, p, true)}`, site: pick(["Public Library", "Park", "University Gate", "Bus Terminal", "Hospital", "Press Club"]), dailyUsers: int(150, 4200), bandwidthMbps: pick([50, 100, 200, 500]), status: chance(0.88) ? "Online" : "Offline", district: d.id }); }

// =============================================================================
// IRRIGATION
// =============================================================================
const INDUS = [[69.98, 28.52], [69.71, 28.42], [69.5, 28.3], [69.3, 28.17], [69.1, 27.98], [68.95, 27.8], [68.84, 27.67], [68.62, 27.45], [68.35, 27.28], [68.2, 27.15], [68.05, 26.9], [67.93, 26.68], [67.93, 26.45], [68.02, 26.2], [68.2, 25.98], [68.3, 25.75], [68.33, 25.55], [68.32, 25.44], [68.27, 25.25], [68.15, 25.05], [68.05, 24.85], [68.0, 24.65], [67.85, 24.4], [67.7, 24.18], [67.55, 23.98]];
const indusCoords = densify(INDUS, 1.2, 3);
addLine("irr-canals", indusCoords, { name: "River Indus", type: "River", offtake: "-", designDischargeCusecs: 1200000, commandAreaMAcres: null, linedPct: 0, condition: "-" });
const CANALS = [
  ["Begari Sindh Feeder", "Guddu Barrage", [[69.7, 28.41], [69.3, 28.35], [68.9, 28.32], [68.5, 28.3], [68.2, 28.25]], 15000],
  ["Desert Pat Feeder", "Guddu Barrage", [[69.69, 28.43], [69.3, 28.47], [68.9, 28.5], [68.55, 28.52]], 13000],
  ["Ghotki Feeder", "Guddu Barrage", [[69.73, 28.4], [69.6, 28.22], [69.45, 28.05], [69.3, 27.9]], 8500],
  ["Rohri Canal", "Sukkur Barrage", [[68.88, 27.67], [68.75, 27.35], [68.55, 26.95], [68.42, 26.5], [68.45, 26.1], [68.5, 25.75], [68.45, 25.45]], 10800],
  ["Nara Canal", "Sukkur Barrage", [[68.9, 27.66], [69.15, 27.3], [69.3, 26.9], [69.25, 26.4], [69.2, 26.0], [69.15, 25.75]], 13600],
  ["Khairpur East Canal", "Sukkur Barrage", [[68.87, 27.66], [68.75, 27.45], [68.62, 27.25]], 2100],
  ["Dadu Canal", "Sukkur Barrage", [[68.82, 27.66], [68.45, 27.5], [68.2, 27.25], [67.95, 26.95], [67.8, 26.75]], 5800],
  ["Rice Canal", "Sukkur Barrage", [[68.82, 27.67], [68.5, 27.6], [68.2, 27.55], [68.0, 27.4]], 10200],
  ["North Western Canal", "Sukkur Barrage", [[68.82, 27.68], [68.5, 27.8], [68.2, 27.85], [67.95, 27.95]], 5100],
  ["Jamrao Canal", "Nara Canal", [[69.15, 25.95], [69.05, 25.7], [69.0, 25.5], [69.05, 25.25]], 4200],
  ["Kalri Baghar Feeder", "Kotri Barrage", [[68.31, 25.43], [68.15, 25.2], [68.05, 24.98], [68.03, 24.93]], 9000],
  ["Pinyari Feeder", "Kotri Barrage", [[68.34, 25.43], [68.4, 25.1], [68.35, 24.8], [68.3, 24.55]], 14000],
  ["Fuleli Canal", "Kotri Barrage", [[68.36, 25.42], [68.5, 25.2], [68.65, 24.95], [68.8, 24.7]], 14000],
  ["Akram Wah (Lined Channel)", "Kotri Barrage", [[68.35, 25.42], [68.55, 25.3], [68.8, 25.1], [68.98, 24.88]], 4100],
];
for (const [name, offtake, pts, q] of CANALS) addLine("irr-canals", densify(pts, 0.8, 3), { name, type: name.includes("Feeder") ? "Feeder" : "Canal", offtake, designDischargeCusecs: q, commandAreaMAcres: r1(q / 2600), linedPct: int(0, name.includes("Lined") ? 100 : 25), condition: wpick(["Good", "Fair", "Poor"], [30, 45, 25]) });
for (const [name, pts] of [["Left Bank Outfall Drain (LBOD)", [[68.85, 26.1], [68.8, 25.6], [68.85, 25.1], [68.85, 24.6], [68.7, 24.15]]], ["Right Bank Outfall Drain (RBOD)", [[67.9, 27.8], [67.8, 27.2], [67.7, 26.6], [67.75, 26.4], [67.9, 26.0], [68.1, 25.5], [68.05, 25.1]]], ["Main Nara Valley Drain", [[67.95, 27.55], [67.85, 27.0], [67.75, 26.45]]], ["Spinal Drain (Shahdadpur-Sanghar)", [[68.65, 26.1], [68.75, 25.85], [68.8, 25.6]]]])
  addLine("irr-drains", densify(pts, 0.8, 3), { name, dischargeCusecs: int(1500, 14000), outfall: pick(["Arabian Sea", "Manchar Lake", "Tidal Link"]), condition: wpick(["Fair", "Poor", "Under Rehabilitation"], [40, 35, 25]) });
const riverMid = turf.lineSlice(turf.point(INDUS[1]), turf.point(INDUS[17]), turf.lineString(indusCoords));
for (const [side, km] of [["Left Bank", -4.5], ["Right Bank", 4.5]]) addLine("irr-bunds", turf.truncate(turf.lineOffset(riverMid, km), { precision: 5 }).geometry.coordinates, { name: `${side} Flood Protective Bund (Guddu-Kotri)`, heightM: r1(between(5, 9)), condition: wpick(["Good", "Fair", "Vulnerable"], [30, 45, 25]), lastRaised: int(2011, 2024) });
for (const [name, x, y, q, yr] of [["Guddu Barrage", 69.71, 28.42, 1200000, 1962], ["Sukkur Barrage", 68.845, 27.675, 900000, 1932], ["Kotri Barrage", 68.32, 25.44, 875000, 1955]])
  addPoint("irr-barrages", [x, y], { name, type: "Barrage", designDischargeCusecs: q, gates: int(54, 66), commissioned: yr, canalsOfftaking: int(3, 7), condition: "Under Rehabilitation (WB-assisted)" });
for (const f of STORE["irr-canals"].filter((f) => f.properties.type !== "River")) {
  const ls = turf.lineString(f.geometry.coordinates); const len = turf.length(ls);
  for (let k = 1; k <= Math.max(1, Math.floor(len / 45)); k++) { const rd = Math.round((len * k) / (Math.floor(len / 45) + 1)); addPoint("irr-barrages", turf.along(ls, rd).geometry.coordinates, { name: `${f.properties.name} Regulator RD-${rd * 3}`, type: "Regulator", designDischargeCusecs: int(500, 9000), gates: int(3, 14), commissioned: int(1932, 2015), canalsOfftaking: int(1, 4), condition: wpick(["Good", "Fair", "Poor"], [35, 45, 20]) }); }
}
const DAM_TEHSILS = { "Thana Bula Khan": 6, Johi: 5, Kotri: 4, Gadap: 4, "Mirpur Sakro": 2, Nagarparkar: 6, Sehwan: 3, Warah: 2, "Khairpur Nathan Shah": 2 };
for (const [tn, n] of Object.entries(DAM_TEHSILS)) {
  const t = Object.values(TEHSILS).flat().find((x) => cleanTown(x.name) === tn); if (!t) continue;
  for (let i = 0; i < n; i++) { let p = null; for (let k = 0; k < 400 && !p; k++) { const c = [between(t.bbox[0], t.bbox[0] + (t.bbox[2] - t.bbox[0]) * (tn === "Nagarparkar" ? 1 : 0.65)), between(t.bbox[1], t.bbox[3])]; if (inGeom(c, t.geom)) p = c; } if (!p) continue; addPoint("irr-dams", p, { name: `${pick(["Small Dam", "Delay Action Dam", "Check Dam"])} on ${pick(["Baran", "Mol", "Khirthar", "Gaj", "Nali", "Karoonjhar", "Bhatti", "Sukhan"])} Nai`, storageAF: int(300, 18000), heightFt: int(12, 75), commandAcres: int(200, 6000), status: wpick(["Functional", "Silted", "Under Construction", "Damaged (2022 floods)"], [50, 20, 15, 15]) }); }
}

// =============================================================================
// PHE & RD
// =============================================================================
const pheW = allocate(540, byRuralPop), pheD = allocate(270, (d) => d.population * (1.1 - rural(d.id) * 0.6));
const roShare = { tharparkar: 430, umerkot: 55, badin: 40, sujawal: 30, thatta: 35, mirpurkhas: 25, malir: 15, sanghar: 15, keamari: 6, jamshoro: 15, dadu: 10, "tando-muhammad-khan": 8 };
for (const d of DISTRICTS) {
  for (let i = 0; i < pheW[d.id]; i++) { const urban = chance(0.3); const p = urban ? placeTown(d.id, 3) : placeRural(d.id); const src = wpick(["Canal-based (Surface)", "Tube-well", "Solar Tube-well", "Hand-pump Cluster"], [45, 25, 22, 8]); addPoint("phe-water", p, { name: `Water Supply Scheme ${localName(d.id, p, urban)}`, source: src, capacityGPD: int(20, 900) * 1000, beneficiaries: int(800, 65000), energy: src.includes("Solar") ? "Solar" : wpick(["Grid", "Solar", "Diesel"], [60, 25, 15]), status: wpick(["Functional", "Non-Functional", "Under Repair"], [62, 24, 14]), district: d.id }); }
  for (let i = 0; i < pheD[d.id]; i++) { const p = placeTown(d.id, 3); addPoint("phe-drainage", p, { name: `${pick(["Drainage Scheme", "Sewerage Scheme", "Disposal Station"])} ${localName(d.id, p, true)}`, networkKm: r1(between(1.5, 48)), pumpingStations: int(0, 6), beneficiaries: int(2000, 150000), status: wpick(["Functional", "Non-Functional", "Under Repair"], [58, 26, 16]), district: d.id }); }
  for (let i = 0; i < (roShare[d.id] || 2); i++) { const p = placeRural(d.id); const big = chance(0.06); addPoint("phe-ro", p, { name: `${big ? "RO Plant" : chance(0.7) ? "RO Plant" : "Water Filtration Plant"} ${localName(d.id, p, false)}`, capacityGPD: big ? int(200, 2000) * 1000 : int(5, 60) * 1000, beneficiaries: int(400, big ? 80000 : 6000), energy: wpick(["Solar", "Grid", "Hybrid"], [60, 25, 15]), operator: pick(["PHE&RD", "O&M Contractor", "Community"]), status: wpick(["Functional", "Non-Functional", "Under Repair"], [58, 30, 12]), district: d.id }); }
}

// =============================================================================
// ENERGY
// =============================================================================
const PLANTS = [
  ["Jamshoro Thermal Power Station", 68.27, 25.475, 850, "RLNG / Furnace Oil", "GENCO-I", 1990], ["Jamshoro Coal Power Plant (Unit-I)", 68.255, 25.49, 660, "Coal (imported)", "GENCO-I", 2024],
  ["Lakhra Coal Power Station", 68.14, 25.67, 150, "Coal (Lakhra lignite)", "GENCO-IV", 1995], ["Guddu Thermal Power Station", 69.695, 28.43, 2400, "Gas / RLNG", "GENCO-II", 1974],
  ["Port Qasim Coal Power Project", 67.33, 24.775, 1320, "Coal (imported)", "IPP", 2018], ["Bin Qasim Power Station", 67.36, 24.79, 1260, "RLNG / Gas", "K-Electric", 1983],
  ["Korangi Combined Cycle Power Plant", 67.14, 24.8, 220, "Gas", "K-Electric", 2009], ["Sindh Nooriabad Power Company", 67.8, 25.17, 100, "Gas", "Sindh Govt JV", 2017],
  ["Engro Thar Block-II Power Plant", 70.2, 24.78, 660, "Coal (Thar lignite)", "IPP", 2019], ["Thar Energy Ltd", 70.21, 24.795, 330, "Coal (Thar lignite)", "IPP", 2022],
  ["ThalNova Power Thar", 70.22, 24.805, 330, "Coal (Thar lignite)", "IPP", 2022], ["Shanghai Electric Thar Block-I", 70.04, 24.95, 1320, "Coal (Thar lignite)", "IPP", 2023],
  ["Lucky Electric Power", 67.32, 24.8, 660, "Coal (imported)", "IPP", 2022], ["Kotri Gas Turbine Power Station", 68.3, 25.355, 174, "Gas", "GENCO-I", 1979],
  ["Engro Powergen Qadirpur", 69.4, 28.0, 217, "Permeate Gas", "IPP", 2010], ["Foundation Power Daharki", 69.68, 28.03, 185, "Gas", "IPP", 2011], ["Liberty Power Daharki", 69.71, 28.05, 235, "Gas", "IPP", 2001],
];
for (const [name, x, y, mw, fuel, op, cod] of PLANTS) addPoint("en-power", [x, y], { name, capacityMW: mw, fuel, operator: op, codYear: cod, status: cod > 2025 ? "Under Construction" : "Operational", plantFactorPct: int(28, 82) });
for (let i = 0; i < 34; i++) { const gharo = i < 9; const c = gharo ? [between(67.5, 67.75), between(24.68, 24.82)] : [between(67.92, 68.12), between(24.98, 25.16)]; addPoint("en-wind", c, { name: `Wind Farm ${gharo ? "GW" : "JW"}-${String(i + 1).padStart(2, "0")} (${gharo ? "Gharo" : "Jhimpir"} Corridor)`, capacityMW: pick([49.5, 49.7, 50, 50, 100]), turbines: int(16, 33), codYear: int(2013, 2025), status: chance(0.88) ? "Operational" : "Under Construction", operator: "IPP (AEDB / Sindh Energy Dept)" }); }
const solAlloc = allocate(44, byPopSoft);
for (const d of DISTRICTS) for (let i = 0; i < solAlloc[d.id]; i++) { const p = placeTown(d.id, 6); const type = wpick(["Solarised Govt Building", "Solar Mini-Grid", "Utility Solar Park", "Solarised Hospital"], [40, 30, 10, 20]); addPoint("en-solar", p, { name: `${type} ${localName(d.id, p, true)}`, type, capacityMW: type === "Utility Solar Park" ? pick([25, 50, 100]) : r1(between(0.05, 2.5)), programme: pick(["Sindh Solar Energy Project (WB)", "Provincial ADP", "IPP"]), status: chance(0.8) ? "Operational" : "Under Construction", district: d.id }); }
const gridAlloc = allocate(80, byPopSoft);
for (const d of DISTRICTS) for (let i = 0; i < gridAlloc[d.id]; i++) { const p = placeTown(d.id, 5); const kv = wpick(["132 kV", "220 kV", "500 kV"], [78, 18, 4]); const div = DISTRICT_BY_ID[d.id].division; addPoint("en-grid", p, { name: `${kv} Grid Station ${localName(d.id, p, true)}`, voltage: kv, capacityMVA: kv === "500 kV" ? 1500 : kv === "220 kV" ? int(400, 900) : int(40, 160), operator: div === "karachi" ? "K-Electric" : ["sukkur", "larkana"].includes(div) ? "SEPCO" : kv === "132 kV" ? "HESCO" : "NTDC", loadingPct: int(48, 104), district: d.id }); }
for (const [blk, x0, y0, op, st] of [["Block I", 69.98, 24.9, "Sino-Sindh Resources", "Operational (Open-pit)"], ["Block II", 70.15, 24.74, "Sindh Engro Coal Mining Co.", "Operational (Open-pit)"], ["Block III", 70.05, 24.78, "Allocated", "Under Development"], ["Block IV", 70.27, 24.86, "Allocated", "Exploration"], ["Block V", 70.12, 24.6, "UCG Pilot (Govt of Pakistan)", "Pilot / Dormant"], ["Block VI", 70.3, 24.68, "Allocated", "Under Development"]]) {
  const poly = turf.polygon([[[x0, y0], [x0 + 0.095, y0], [x0 + 0.095, y0 + 0.085], [x0, y0 + 0.085], [x0, y0]]]);
  addPolygon("en-coal", poly, { name: `Thar Coal ${blk}`, operator: op, status: st, reservesBT: r1(between(1.2, 3.8)), annualOutputMT: st.startsWith("Operational") ? r1(between(3.8, 12.2)) : 0 });
}

// =============================================================================
// AGRICULTURE, LIVESTOCK, FOOD
// =============================================================================
for (const [name, x, y] of [["Agriculture Research Institute, Tando Jam", 68.53, 25.42], ["Rice Research Institute, Dokri", 68.1, 27.375], ["Wheat Research Institute, Sakrand", 68.27, 26.14], ["Cotton Research Institute, Sakrand", 68.285, 26.13], ["Date Palm Research Institute, Khairpur", 68.75, 27.52], ["Horticulture Research Institute, Mirpurkhas", 69.02, 25.535], ["Arid Zone Research Centre, Umerkot", 69.74, 25.37], ["Oilseeds Research Station, Tando Jam", 68.54, 25.43], ["Sugarcane Research Station, Thatta", 67.93, 24.76], ["Agricultural Engineering Research, Tando Jam", 68.525, 25.415]])
  addPoint("ag-research", [x, y], { name, type: "Research Institute", areaAcres: int(80, 900), scientists: int(6, 60), varietiesReleased: int(0, 28), status: "Functional" });
const seedAlloc = allocate(14, (d) => (isKarachi(d.id) ? 0 : 1));
for (const d of DISTRICTS) for (let i = 0; i < seedAlloc[d.id]; i++) { const p = placeRural(d.id); addPoint("ag-research", p, { name: `Govt Seed Multiplication Farm ${nearestTown(d.id, p).name}`, type: "Seed Farm", areaAcres: int(100, 1200), scientists: int(0, 4), varietiesReleased: 0, status: functional(0.8, 0.15), district: d.id }); }
for (const d of DISTRICTS) for (const t of TOWNS[d.id]) { if (isKarachi(d.id) && !["Malir", "Bin Qasim", "Gadap"].includes(t.name)) continue; addPoint("ag-extension", near(t.coord, 1, d.id), { name: `Agriculture Extension Office ${t.name}`, fieldAssistants: int(4, 26), farmersRegistered: int(1500, 38000), unionCouncilsCovered: int(4, 16), status: "Functional", district: d.id }); }
const mktAlloc = allocate(72, (d) => (isKarachi(d.id) ? (["malir", "karachi-east", "keamari"].includes(d.id) ? 1.2e6 : 0) : d.population));
for (const d of DISTRICTS) for (let i = 0; i < mktAlloc[d.id]; i++) { const p = placeTown(d.id, 2.5); const type = wpick(["Grain Market", "Fruit & Vegetable Market", "Cotton Market", "Livestock Market"], [35, 35, 15, 15]); addPoint("ag-markets", p, { name: `${type} ${localName(d.id, p, true)}`, type, shops: int(40, 900), dailyArrivalsTons: int(20, 2600), status: "Functional", district: d.id }); }
for (const d of DISTRICTS) { if (isKarachi(d.id) && d.id !== "malir") continue; addPoint("ag-labs", placeHQ(d.id, 2), { name: `Soil & Water Testing Laboratory ${d.name}`, samplesMonthly: int(60, 900), staff: int(3, 14), status: functional(0.8, 0.15), district: d.id }); }
const vetAlloc = allocate(330, byRuralPop);
for (const d of DISTRICTS) for (let i = 0; i < vetAlloc[d.id]; i++) { const urban = chance(0.25); const p = urban ? placeTown(d.id, 2) : placeRural(d.id); const type = wpick(["Veterinary Hospital", "Veterinary Dispensary", "Veterinary Centre"], [25, 50, 25]); addPoint("ls-vet", p, { name: `${type} ${localName(d.id, p, urban)}`, type, vets: int(0, 4), animalsTreatedMonthly: int(150, 3200), vaccinationsMonthly: int(300, 9000), status: functional(0.74, 0.16), district: d.id }); }
const farmAlloc = allocate(18, (d) => (isKarachi(d.id) ? 0 : 1));
for (const d of DISTRICTS) for (let i = 0; i < farmAlloc[d.id]; i++) { const p = placeRural(d.id); addPoint("ls-farms", p, { name: `Govt ${pick(["Livestock Experiment Station", "Red Sindhi Cattle Breeding Farm", "Kundhi Buffalo Breeding Farm", "Poultry Farm", "Sheep & Goat Breeding Farm"])} ${nearestTown(d.id, p).name}`, animals: int(150, 2400), areaAcres: int(40, 900), status: functional(0.8, 0.15), district: d.id }); }
for (const [name, x, y, type] of [["Karachi Fish Harbour", 66.985, 24.84, "Fish Harbour"], ["Korangi Fish Harbour", 67.18, 24.79, "Fish Harbour"], ["Ibrahim Hyderi Landing Centre", 67.142, 24.805, "Landing Centre"], ["Rehri Goth Landing Centre", 67.2, 24.8, "Landing Centre"], ["Keti Bandar Jetty", 67.45, 24.145, "Landing Centre"], ["Shah Bandar Landing Point", 67.93, 23.99, "Landing Centre"], ["Kharo Chan Landing Point", 67.62, 24.0, "Landing Centre"], ["Zero Point Badin Landing Point", 68.7, 24.25, "Landing Centre"]])
  addPoint("ls-fish", [x, y], { name, type, boatsRegistered: int(80, 4500), annualCatchTons: int(800, 140000), status: "Functional" });
const hatAlloc = allocate(28, (d) => (isKarachi(d.id) ? 0 : d.population * (["sukkur", "khairpur", "dadu", "thatta", "badin", "sanghar", "jamshoro", "hyderabad", "naushahro-feroze"].includes(d.id) ? 2 : 0.5)));
for (const d of DISTRICTS) for (let i = 0; i < hatAlloc[d.id]; i++) { const p = placeRural(d.id); addPoint("ls-fish", p, { name: `Fish Hatchery ${nearestTown(d.id, p).name}`, type: "Hatchery", boatsRegistered: 0, annualCatchTons: 0, fryProductionM: r1(between(0.5, 14)), status: functional(0.72, 0.18), district: d.id }); }
const prcAlloc = allocate(300, (d) => (isKarachi(d.id) || d.id === "tharparkar" ? 0 : d.population * (1 - rural(d.id) * 0.2)));
for (const d of DISTRICTS) for (let i = 0; i < prcAlloc[d.id]; i++) { const p = placeRural(d.id); addPoint("food-prc", p, { name: `Wheat Procurement Centre ${localName(d.id, p, false).replace(/^Goth /, "")}`, targetTons: int(2000, 22000), procuredTons2026: 0, growersRegistered: int(150, 2600), status: "Active (Seasonal)", district: d.id }); }
for (const f of STORE["food-prc"]) f.properties.procuredTons2026 = Math.round(f.properties.targetTons * between(0.55, 1.08));
const godAlloc = allocate(92, (d) => (d.id === "keamari" ? 3e6 : isKarachi(d.id) ? 0 : d.population));
for (const d of DISTRICTS) for (let i = 0; i < godAlloc[d.id]; i++) { const p = placeTown(d.id, 4); const cap = int(2, 60) * 1000; addPoint("food-godowns", p, { name: `${cap > 40000 ? "Food Silo Complex" : "Food Godown"} ${localName(d.id, p, true)}`, capacityTons: cap, stockTons: Math.round(cap * between(0.15, 0.95)), covered: yn(0.7), status: functional(0.86, 0.1), district: d.id }); }

// =============================================================================
// FORESTS, WILDLIFE
// =============================================================================
const riverLS = turf.lineString(indusCoords); const riverLen = turf.length(riverLS);
const FOREST_NAMES = ["Kacho", "Bachal Shah", "Dalipota", "Miani", "Keti Shah", "Unnar", "Sehwan", "Khanpur", "Mari", "Pai", "Rajib", "Bhindi", "Daulatpur", "Mirpur", "Hothi", "Jhol", "Karampur", "Chak", "Gaha", "Sial", "Ruk", "Jamali", "Bijlani", "Dodo"];
for (let i = 0; i < 46; i++) {
  const dist = between(20, riverLen * 0.86); const base = turf.along(riverLS, dist).geometry.coordinates;
  const c = [base[0] + gauss() * 0.04, base[1] + gauss() * 0.03];
  addPolygon("fr-forests", blob(c, between(1.8, 5.5), { irr: 0.35, sx: between(0.6, 1.4), rot: rand() * 3 }), { name: `${pick(FOREST_NAMES)} Riverine Forest (Cpt. ${int(1, 40)})`, type: "Riverine", dominantSpecies: pick(["Babul (Acacia nilotica)", "Kandi (Prosopis cineraria)", "Bahan (Populus euphratica)", "Lai (Tamarix)"]), canopyPct: int(15, 70), encroachedPct: int(0, 35) });
}
addPolygon("fr-forests", blob([68.23, 26.07], 4.5, { irr: 0.2 }), { name: "Pai Irrigated Plantation", type: "Irrigated Plantation", dominantSpecies: "Shisham, Babul", canopyPct: 55, encroachedPct: 8 });
for (const [x, y, r] of [[67.25, 24.76, 7], [67.38, 24.6, 9], [67.42, 24.38, 10], [67.56, 24.2, 9], [67.72, 24.05, 8], [67.92, 23.9, 8], [68.1, 23.86, 7], [67.3, 24.48, 6]])
  addPolygon("fr-mangroves", blob([x, y], r, { irr: 0.3, sx: 1.3, rot: 0.6 }), { name: `Indus Delta Mangroves - ${pick(["Korangi Creek", "Phitti Creek", "Khobar Creek", "Keti Bandar", "Shah Bandar", "Kharo Chan", "Hajamro", "Chann Waddo"])}`, type: "Mangrove", dominantSpecies: "Avicennia marina", canopyPct: int(30, 80), plantedHa2020_26: int(500, 12000) });
const nurAlloc = allocate(60, (d) => (isKarachi(d.id) && d.id !== "malir" ? 0 : Math.pow(d.population, 0.5)));
for (const d of DISTRICTS) for (let i = 0; i < nurAlloc[d.id]; i++) { const p = placeRural(d.id); addPoint("fr-nurseries", p, { name: `Forest Nursery ${nearestTown(d.id, p).name}`, saplingsStock: int(10, 400) * 1000, areaAcres: r1(between(1, 25)), status: functional(0.85, 0.1), district: d.id }); }
for (const [name, x, y, r, opts, type, est] of [
  ["Kirthar National Park", 67.55, 25.8, 26, { sx: 0.8, sy: 1.3 }, "National Park", 1974], ["Rann of Kutch Wildlife Sanctuary", 69.95, 24.36, 22, { sx: 3.2, sy: 0.7, rot: 0.12 }, "Wildlife Sanctuary", 1980],
  ["Nara Desert Wildlife Sanctuary", 69.35, 26.85, 22, { sx: 0.8, sy: 1.2 }, "Wildlife Sanctuary", 1980], ["Deh Akro-II Wildlife Sanctuary", 68.72, 26.13, 9, {}, "Wildlife Sanctuary / Ramsar", 1988],
  ["Mahal Kohistan Wildlife Sanctuary", 67.62, 25.22, 13, {}, "Wildlife Sanctuary", 1972], ["Hub Dam Wildlife Sanctuary", 67.15, 25.2, 7, {}, "Wildlife Sanctuary", 1974],
  ["Haleji Lake Wildlife Sanctuary", 67.775, 24.8, 3.5, {}, "Wildlife Sanctuary / Ramsar", 1977], ["Keenjhar Lake Wildlife Sanctuary", 68.05, 24.95, 5, { sx: 0.6, sy: 1.5 }, "Wildlife Sanctuary / Ramsar", 1977],
  ["Keti Bandar North Wildlife Sanctuary", 67.5, 24.22, 9, {}, "Wildlife Sanctuary", 1977], ["Pai Game Reserve", 68.25, 26.03, 4, {}, "Game Reserve", 1972],
])
  addPolygon("wl-protected", blob([x, y], r, { irr: 0.22, ...opts }), { name, type, established: est, keySpecies: pick(["Sindh Ibex, Urial, Chinkara", "Chinkara, Desert Fox, Houbara", "Migratory waterfowl", "Hog deer, Marsh crocodile", "Indian wild ass, Chinkara"]), staff: int(4, 60) });
addLine("wl-dolphin", turf.truncate(turf.lineSlice(turf.point(INDUS[1]), turf.point(INDUS[6]), riverLS), { precision: 5 }).geometry.coordinates, { name: "Indus Dolphin Reserve (Guddu-Sukkur)", type: "Protected River Reach", established: 1974, dolphinsCounted2026: int(1400, 1900), patrolBoats: int(6, 14) });
for (const [name, x, y, type] of [["Manchar Lake", 67.67, 26.42, "Freshwater Lake"], ["Keenjhar Lake", 68.04, 24.93, "Ramsar Site"], ["Haleji Lake", 67.77, 24.8, "Ramsar Site"], ["Drigh Lake", 68.03, 27.53, "Ramsar Site"], ["Jubho Lagoon", 68.47, 24.32, "Ramsar Site"], ["Nurri Lagoon", 68.55, 24.36, "Ramsar Site"], ["Deh Akro-II Wetland Complex", 68.72, 26.13, "Ramsar Site"], ["Indus Delta", 67.62, 24.06, "Ramsar Site"], ["Hamal Lake", 67.78, 27.4, "Freshwater Lake"], ["Chotiari Reservoir", 69.14, 26.08, "Reservoir"], ["Langh Lake", 67.86, 26.02, "Freshwater Lake"], ["Runn of Kutch Wetlands", 70.4, 24.28, "Ramsar Site"]])
  addPoint("wl-wetlands", [x, y], { name, type, areaHa: int(500, 60000), waterbirdsCensus2026: int(2000, 120000), status: pick(["Stable", "Degrading", "Under Restoration"]) });
const wlpAlloc = allocate(32, (d) => (isKarachi(d.id) && d.id !== "malir" ? 0 : Math.pow(DBBOX[d.id][2] - DBBOX[d.id][0], 1)));
for (const d of DISTRICTS) for (let i = 0; i < wlpAlloc[d.id]; i++) { const p = i === 0 ? placeHQ(d.id, 2) : placeRural(d.id); addPoint("wl-posts", p, { name: i === 0 ? `Wildlife Office ${d.name}` : `Wildlife Check Post ${localName(d.id, p, false).replace(/^Goth /, "")}`, staff: int(2, 18), vehicles: int(0, 4), casesRegistered2026: int(0, 45), district: d.id }); }

// =============================================================================
// CULTURE & TOURISM
// =============================================================================
const HERITAGE = [
  ["Mohenjo-daro Archaeological Ruins", 68.138, 27.329, "Indus Civilisation (c. 2500 BCE)", "UNESCO World Heritage"], ["Makli Necropolis", 67.9, 24.765, "14th-18th c.", "UNESCO World Heritage"],
  ["Shah Jahan Mosque, Thatta", 67.925, 24.745, "Mughal (1647)", "Protected (Sindh)"], ["Ranikot Fort", 67.91, 25.9, "17th-19th c.", "UNESCO Tentative List"], ["Kot Diji Fort", 68.71, 27.34, "Talpur (1785)", "Protected (Sindh)"],
  ["Chaukhandi Tombs", 67.27, 24.86, "15th-18th c.", "UNESCO Tentative List"], ["Banbhore Archaeological Site", 67.52, 24.75, "1st c. BCE - 13th c.", "UNESCO Tentative List"],
  ["Shrine of Shah Abdul Latif Bhittai", 68.49, 25.8, "18th c.", "Protected (Auqaf)"], ["Shrine of Lal Shahbaz Qalandar", 67.862, 26.422, "14th c.", "Protected (Auqaf)"], ["Shrine of Sachal Sarmast, Daraza", 68.48, 27.3, "19th c.", "Protected (Auqaf)"],
  ["Faiz Mahal, Khairpur", 68.763, 27.531, "Talpur (1798)", "Protected (Sindh)"], ["Umerkot Fort", 69.742, 25.362, "16th c.", "Protected (Sindh)"], ["Nagarparkar Jain Temples", 70.73, 24.37, "12th-15th c.", "UNESCO Tentative List"],
  ["Sadhu Bela Temple", 68.88, 27.69, "19th c.", "Protected (Sindh)"], ["Lansdowne Bridge, Sukkur", 68.893, 27.692, "British (1889)", "Protected (Sindh)"], ["Masoom Shah Minaret", 68.86, 27.702, "Mughal (1607)", "Protected (Sindh)"],
  ["Pacco Qillo, Hyderabad", 68.372, 25.393, "Kalhora (1768)", "Protected (Sindh)"], ["Tombs of Talpur Mirs, Hyderabad", 68.36, 25.41, "19th c.", "Protected (Sindh)"], ["Amri Archaeological Site", 68.04, 26.17, "Pre-Harappan (c. 3600 BCE)", "Protected (Federal/Sindh)"],
  ["Thul Mir Rukan Stupa", 68.13, 26.42, "Buddhist (6th c.)", "Protected (Sindh)"], ["Kahu-jo-Daro Stupa, Mirpurkhas", 69.0, 25.54, "Buddhist (4th c.)", "Protected (Sindh)"],
  ["Mazar-e-Quaid", 67.041, 24.875, "1970", "Protected (Federal)"], ["Mohatta Palace", 67.034, 24.814, "1927", "Protected (Sindh)"], ["Frere Hall", 67.032, 24.848, "British (1865)", "Protected (Sindh)"], ["Empress Market", 67.031, 24.861, "British (1889)", "Protected (Sindh)"],
  ["Karoonjhar Mountains", 70.76, 24.33, "Natural / Cultural Landscape", "Proposed Protected"], ["Jamia Masjid Khudabad", 67.84, 26.79, "Kalhora (1710)", "Protected (Sindh)"],
];
for (const [name, x, y, era, prot] of HERITAGE) addPoint("cu-heritage", [x, y], { name, era, protection: prot, annualVisitors: int(8000, 900000), conservation: wpick(["Good", "Fair", "Needs Urgent Conservation"], [30, 45, 25]) });
for (const [name, x, y] of [["Sindh Museum, Hyderabad", 68.357, 25.384], ["Mohenjo-daro Site Museum", 68.135, 27.325], ["Umerkot Fort Museum", 69.743, 25.36], ["Institute of Sindhology Museum, Jamshoro", 68.267, 25.413], ["Bhit Shah Cultural Centre", 68.488, 25.802], ["Banbhore Site Museum", 67.522, 24.752], ["Mohatta Palace Museum", 67.035, 24.813], ["Shah Abdul Latif Bhitai Auditorium", 68.36, 25.39], ["Sukkur Cultural Complex", 68.86, 27.705], ["Larkana Cultural Centre", 68.21, 27.56], ["Thar Cultural Centre, Mithi", 69.8, 24.742], ["Sindh Arts Council, Karachi", 67.03, 24.85]])
  addPoint("cu-museums", [x, y], { name, galleries: int(2, 14), annualVisitors: int(5000, 220000), status: functional(0.85, 0.15) });
for (const [name, x, y] of [["Keenjhar Lake Resort (STDC)", 68.04, 24.94], ["Gorakh Hill Station", 67.15, 26.85], ["Sehwan Tourist Motel", 67.865, 26.43], ["Mohenjo-daro Tourist Motel", 68.14, 27.32], ["Haleji Lake Picnic Point", 67.78, 24.81], ["Mithi Tourist Resort", 69.8, 24.73], ["Nagarparkar Rest House", 70.75, 24.355], ["Manchar Lake Tourist Point", 67.68, 26.43], ["Sukkur Riverfront", 68.875, 27.7], ["Ranikot Tourist Facility", 67.92, 25.89], ["Hawksbay Beach Huts", 66.86, 24.855], ["Sandspit Beach Facility", 66.94, 24.83], ["Kot Diji Tourist Facility", 68.705, 27.345], ["Banbhore Tourist Complex", 67.52, 24.755], ["Makli Interpretation Centre", 67.905, 24.765], ["Khairpur Faiz Mahal Visitor Centre", 68.765, 27.533], ["Bhit Shah Tourist Rest House", 68.495, 25.8], ["Chotiari Eco-Tourism Point", 69.14, 26.08]])
  addPoint("cu-tourism", [x, y], { name, rooms: int(0, 48), annualVisitors: int(3000, 260000), operator: pick(["Sindh Tourism Development Corporation", "Culture & Tourism Dept", "PPP Operator"]), status: wpick(["Functional", "Needs Rehabilitation", "Under Development"], [65, 25, 10]) });

// =============================================================================
// POLICE & HOME
// =============================================================================
const psAlloc = allocate(585, (d) => d.population * (isKarachi(d.id) ? 0.9 : 1.05));
for (const d of DISTRICTS) for (let i = 0; i < psAlloc[d.id]; i++) { const urban = chance(isKarachi(d.id) ? 1 : 0.62); const p = urban ? placeTown(d.id, 3) : placeRural(d.id); addPoint("pol-stations", p, { name: `Police Station ${localName(d.id, p, urban).replace(/^Goth /, "")}`, sanctionedStrength: int(25, 160), actualStrength: 0, firs2026: int(40, isKarachi(d.id) ? 2600 : 900), vehicles: int(1, 8), building: wpick(["Own (Good)", "Own (Dilapidated)", "Rented"], [55, 30, 15]), womenDesk: yn(0.55), district: d.id }); }
for (const f of STORE["pol-stations"]) f.properties.actualStrength = Math.round(f.properties.sanctionedStrength * between(0.62, 0.98));
addPoint("pol-offices", [67.022, 24.854], { name: "Central Police Office (IGP Sindh)", type: "Provincial HQ", sanctionedStrength: 1200, district: "karachi-south" });
for (const [div, did] of [["Karachi", "karachi-south"], ["Hyderabad", "hyderabad"], ["Mirpurkhas", "mirpurkhas"], ["Sukkur", "sukkur"], ["Larkana", "larkana"], ["Shaheed Benazirabad", "shaheed-benazirabad"]]) addPoint("pol-offices", placeHQ(did, 1.2), { name: `DIG Police Office ${div} Range`, type: "Range HQ", sanctionedStrength: int(120, 400), district: did });
for (const d of DISTRICTS) addPoint("pol-offices", placeHQ(d.id, 0.8), { name: `SSP Office ${d.name}`, type: "District HQ", sanctionedStrength: int(60, 220), district: d.id });
for (const f of STORE["ws-highways"]) { const ls = turf.lineString(f.geometry.coordinates); const len = turf.length(ls); for (let k = 1; k < len / 22; k++) { const p = turf.along(ls, k * 22 + between(-4, 4)).geometry.coordinates; addPoint("pol-posts", [p[0] + gauss() * 0.004, p[1] + gauss() * 0.004], { name: `Highway Police Check Post ${k}, ${f.properties.name.split(" ")[0]}`, type: "Highway Patrol Post", staff: int(4, 18), vehicles: int(1, 3) }); } }
const cpAlloc = allocate(50, (d) => d.population);
for (const d of DISTRICTS) for (let i = 0; i < cpAlloc[d.id]; i++) addPoint("pol-posts", placeTown(d.id, 6), { name: `Police Picket ${localName(d.id, d._hq, true)} ${i + 1}`, type: "City / Kacha Picket", staff: int(3, 12), vehicles: int(0, 2), district: d.id });
for (const [name, x, y, cap] of [["Central Prison Karachi", 67.05, 24.88, 2400], ["District Prison & Correctional Facility Malir", 67.2, 24.89, 1800], ["Special Prison for Women Karachi", 67.052, 24.878, 300], ["Youthful Offenders Industrial School Karachi", 67.055, 24.882, 250], ["Central Prison Hyderabad", 68.37, 25.37, 1600], ["Central Prison Sukkur", 68.85, 27.695, 1500], ["Central Prison Khairpur", 68.76, 27.515, 1000], ["Central Prison Larkana", 68.2, 27.55, 1000]])
  addPoint("home-prisons", [x, y], { name, type: "Central / Special Prison", authorisedCapacity: cap, inmates: Math.round(cap * between(1.1, 2.2)), staff: int(150, 900) });
for (const d of DISTRICTS) { if (isKarachi(d.id) || ["hyderabad", "sukkur", "khairpur", "larkana"].includes(d.id)) continue; const cap = int(150, 600); addPoint("home-prisons", placeHQ(d.id, 2), { name: `District Prison ${d.name}`, type: "District Prison", authorisedCapacity: cap, inmates: Math.round(cap * between(0.8, 2.0)), staff: int(40, 180), district: d.id }); }
for (const f of STORE["home-prisons"]) f.properties.occupancyPct = Math.round((f.properties.inmates / f.properties.authorisedCapacity) * 100);
const resAlloc = allocate(72, (d) => Math.pow(d.population, 0.8));
for (const d of DISTRICTS) for (let i = 0; i < resAlloc[d.id]; i++) { const p = i === 0 ? placeHQ(d.id, 1) : placeTown(d.id, 4); addPoint("home-rescue", p, { name: `Rescue 1122 Station ${localName(d.id, p, true)}`, ambulances: int(2, 9), fireVehicles: int(0, 3), rescuers: int(18, 80), avgResponseMin: int(6, 18), callsMonthly: int(150, 3800), status: chance(0.86) ? "Operational" : "Under Setup", district: d.id }); }
const scAlloc = { "karachi-central": 32, "karachi-east": 36, "karachi-south": 44, "karachi-west": 14, keamari: 18, korangi: 26, malir: 18, hyderabad: 24, sukkur: 14, larkana: 10, "shaheed-benazirabad": 6, mirpurkhas: 6 };
for (const [did, n] of Object.entries(scAlloc)) for (let i = 0; i < n; i++) { const p = placeTown(did, isKarachi(did) ? 2 : 1.5); addPoint("home-safecity", p, { name: `Safe City Site ${localName(did, p, true)} #${i + 1}`, cameras: int(4, 24), type: pick(["PTZ + Fixed", "ANPR", "Face Recognition", "Fixed"]), status: chance(0.86) ? "Online" : "Offline", district: did }); }

// =============================================================================
// REHABILITATION / PDMA
// =============================================================================
const FLOOD = { dadu: 0.95, "kambar-shahdadkot": 0.92, jacobabad: 0.85, khairpur: 0.88, "naushahro-feroze": 0.75, larkana: 0.8, sanghar: 0.72, "shaheed-benazirabad": 0.7, mirpurkhas: 0.62, badin: 0.55, umerkot: 0.5, shikarpur: 0.65, jamshoro: 0.55, matiari: 0.48, "tando-allahyar": 0.45, "tando-muhammad-khan": 0.42, sukkur: 0.5, ghotki: 0.35, kashmore: 0.45, sujawal: 0.35, thatta: 0.3, tharparkar: 0.2, hyderabad: 0.2 };
for (const d of DISTRICTS) { if (isKarachi(d.id) && d.id !== "malir") continue; addPoint("rh-warehouses", placeHQ(d.id, 2), { name: `PDMA District Warehouse ${d.name}`, type: "Relief Warehouse", capacityTons: int(200, 2500), tentsStock: int(200, 6000), foodPacksStock: int(500, 25000), district: d.id }); for (let i = 0; i < Math.round((FLOOD[d.id] || 0) * 3); i++) { const p = placeTown(d.id, 6); addPoint("rh-warehouses", p, { name: `Flood Shelter ${localName(d.id, p, true)}`, type: "Flood Shelter (Multi-purpose)", capacityPersons: int(300, 2500), district: d.id }); } }
const hsAlloc = allocate(140, (d) => (FLOOD[d.id] || 0) ** 2 * d.population);
for (const d of DISTRICTS) for (let i = 0; i < hsAlloc[d.id]; i++) { const p = placeRural(d.id); const tgt = int(120, 3800); const pr = int(15, 100); addPoint("rh-housing", p, { name: `Flood Housing Cluster ${localName(d.id, p, false)}`, housesTarget: tgt, housesCompleted: Math.round((tgt * pr) / 100), progressPct: pr, beneficiaries: Math.round(tgt * between(5.5, 7)), programme: "Post-2022 Flood Housing Reconstruction", status: pr === 100 ? "Completed" : pr < 35 ? "Slow Progress" : "Ongoing", district: d.id }); }

// =============================================================================
// P&D - ADP SCHEMES (linked to departmental assets where possible)
// =============================================================================
const SCHEME_W = { wsd: 20, sela: 10, college: 3, unis: 2, health: 10, phe: 9, lgd: 9, irrigation: 10, energy: 4, agri: 3, transport: 2, smta: 0.6, police: 3, home: 2, culture: 2, forest: 1.5, wildlife: 0.8, sports: 2, sit: 1, livestock: 1.2, pwd: 0.8, food: 1, rehab: 3, stevta: 1.2, pnd: 1.5 };
const LINKABLE = { health: ["health-dhq", "health-thq", "health-rhc", "health-bhu"], sela: ["sch-primary", "sch-elementary", "sch-secondary"], college: ["col-degree", "col-hsc"], phe: ["phe-water", "phe-drainage", "phe-ro"], wsd: ["ws-roads", "ws-bridges", "ws-buildings"], lgd: ["lg-fire", "lg-parks", "lg-swm"], police: ["pol-stations"], home: ["home-prisons", "home-rescue"], culture: ["cu-heritage", "cu-museums"], irrigation: ["irr-dams", "irr-barrages"], livestock: ["ls-vet"], sports: ["sp-venues"], stevta: ["tevta-institutes"], energy: ["en-grid", "en-solar"], rehab: ["rh-housing"] };
const LINK_TPL = {
  health: ["Upgradation of {a}", "Provision of missing facilities at {a}", "Solarisation & rehabilitation of {a}", "Construction of trauma / emergency block at {a}"],
  sela: ["Rehabilitation of flood-damaged {a}", "Reconstruction of dangerous building of {a}", "Provision of missing facilities at {a}", "Upgradation of {a}"],
  college: ["Construction of additional classrooms at {a}", "Provision of science labs & library at {a}"],
  phe: ["Rehabilitation & solarisation of {a}", "Augmentation of {a}"],
  wsd: ["Rehabilitation of {a}", "Widening & improvement of {a}", "Reconstruction of {a}"],
  lgd: ["Upgradation of {a}", "Provision of equipment & vehicles for {a}"],
  police: ["Construction of building for {a}", "Reconstruction of {a}"],
  home: ["Construction of additional barracks at {a}", "Upgradation of {a}"],
  culture: ["Conservation & restoration of {a}", "Development of visitor facilities at {a}"],
  irrigation: ["Rehabilitation of {a}", "Desilting & strengthening of {a}"],
  livestock: ["Upgradation of {a}"], sports: ["Completion of {a}", "Rehabilitation of {a}"], stevta: ["Upgradation of workshops at {a}"], energy: ["Capacity enhancement of {a}"], rehab: ["Completion of {a}"],
};
const FREE_TPL = {
  wsd: ["Construction of metalled road from {t} to {v} ({k} km)", "Construction of bridge over {c} near {t}", "Construction of Govt offices complex at {t}", "Construction of link roads in Taluka {t}"],
  sela: ["Establishment of new Elementary School at {v}", "Construction of girls' hostel at {t}", "Provision of solar systems in schools of Taluka {t}"],
  college: ["Establishment of Govt Girls Degree College {t}"], unis: ["Construction of academic block, {u}", "Establishment of new campus at {t}"],
  health: ["Establishment of 50-bed hospital at {t}", "Construction of nursing school at {t}", "Procurement of ambulances for district {d}"],
  phe: ["Water supply scheme for {t} and adjoining villages", "Drainage scheme for {t}", "Installation of RO plants in Taluka {t}"],
  lgd: ["Development of roads, drains & streetlights in {t}", "Construction of solid waste transfer station at {t}", "Beautification of {t} city"],
  irrigation: ["Lining of minors and watercourses in Taluka {t}", "Rehabilitation of {c} system", "Strengthening of flood protective bund near {t}", "Construction of small dam at {v}"],
  energy: ["Electrification of villages in Taluka {t}", "Solarisation of Govt buildings in district {d}", "Sindh Solar Energy Project - home systems, {d}"],
  agri: ["Lining of watercourses in Taluka {t}", "Establishment of agri market at {t}", "Construction of cold storage at {t}"],
  transport: ["Procurement of electric buses for {t}", "Construction of bus terminal at {t}"], smta: ["Karachi Red Line BRT - corridor works (package {k})", "Karachi Yellow Line BRT - depot & stations"],
  police: ["Construction of Police Line at {t}", "Establishment of Safe City project, {t}"], home: ["Establishment of Rescue 1122 station at {t}", "Construction of District Prison at {t}"],
  culture: ["Development of tourism facilities at {t}"], forest: ["Afforestation of riverine forest in Taluka {t}", "Mangrove plantation in coastal belt, {d}"], wildlife: ["Development of {w} wildlife sanctuary"],
  sports: ["Construction of sports complex at {t}"], sit: ["Establishment of IT incubation centre at {t}", "Free Wi-Fi zones in {t}"],
  livestock: ["Establishment of veterinary hospital at {t}"], pwd: ["Construction of Family Welfare Centres in district {d}"], food: ["Construction of wheat godowns at {t}"],
  rehab: ["Reconstruction of flood-damaged infrastructure, Taluka {t}", "Construction of flood shelters in district {d}"], stevta: ["Establishment of vocational institute at {t}"],
  pnd: ["Sindh Spatial Data Infrastructure & GeoPortal (SDPMS)", "Feasibility studies & PC-II for {d} district", "District Development Programme (SDGs), {d}", "Monitoring & evaluation of ADP schemes, {d}"],
};
const MEGA = [
  ["smta", "Karachi Red Line Bus Rapid Transit", "karachi-east", 78000, "Foreign Project Assistance (ADB/AIIB)"], ["rehab", "Sindh Flood Emergency Rehabilitation Project", "dadu", 110000, "Foreign Project Assistance (World Bank)"],
  ["energy", "Sindh Solar Energy Project", "hyderabad", 32000, "Foreign Project Assistance (World Bank)"], ["lgd", "Competitive & Livable City of Karachi (CLICK)", "karachi-south", 34000, "Foreign Project Assistance (World Bank)"],
  ["lgd", "Karachi Water & Sewerage Services Improvement Project", "karachi-central", 46000, "Foreign Project Assistance (World Bank/AIIB)"], ["irrigation", "Sindh Coastal Resilience Sector Project", "thatta", 36000, "Foreign Project Assistance (ADB)"],
  ["irrigation", "Sindh Water & Agriculture Transformation Project", "sanghar", 58000, "Foreign Project Assistance (World Bank)"], ["irrigation", "Rehabilitation & Modernisation of Guddu Barrage", "kashmore", 26000, "Foreign Project Assistance (World Bank)"],
  ["wsd", "Dualisation of Sehwan-Jamshoro Road", "jamshoro", 18500, "Provincial ADP"], ["sela", "Sindh Early Learning Enhancement through Classroom Transformation", "khairpur", 21000, "Foreign Project Assistance (World Bank)"],
  ["health", "Sindh Integrated Emergency & Health Services Reform", "larkana", 14000, "Provincial ADP"], ["phe", "Thar Water Supply Scheme from Nabisar to Vajihar", "tharparkar", 16500, "Provincial ADP"],
];
const deptIds = Object.keys(SCHEME_W);
const UNI_NAMES = UNIS.map((u) => u[0]);
const WILD = ["Kirthar", "Nara Desert", "Deh Akro", "Haleji"];
let adpNo = 1000;
function schemeFinance(costM, startY, durY) {
  const T = 2026.96; const e = (T - (startY + 0.5)) / durY;
  let status, phys, fin;
  if (startY >= 2026) { status = "New"; phys = int(0, 6); fin = clamp(phys + int(0, 5), 0, 12); }
  else if (e >= 1 && chance(0.6)) { status = "Completed"; phys = 100; fin = int(92, 100); }
  else {
    const exp = clamp(e * 100, 5, 96); phys = Math.round(clamp(exp * between(0.6, 1.12), 2, 97));
    status = phys < exp - 26 || e > 1.15 ? "Delayed" : "Ongoing";
    fin = Math.round(clamp(phys + gauss() * 8 + 3, 1, 99));
  }
  const cumExpM = Math.round((costM * fin) / 100);
  const rem = Math.max(0, costM - cumExpM);
  const alloc = status === "Completed" ? Math.round(Math.min(rem + costM * 0.02, costM * 0.05)) : status === "New" ? Math.round(costM * between(0.05, 0.2)) : Math.round(Math.min(rem, costM * between(0.12, 0.38)));
  const released = Math.round(alloc * between(0.32, 0.62));
  const spent = Math.round(released * between(0.45, 0.95));
  return { status, physicalPct: phys, financialPct: fin, cumExpenditureM: cumExpM, allocationM: alloc, releasedM: released, expenditureM: spent };
}
function forum(c) { return c <= 100 ? "DDWP" : c <= 10000 ? "PDWP" : "CDWP / ECNEC"; }
function addScheme(dept, name, pt, did, costM, opts = {}) {
  const startY = opts.startY ?? wpick([2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026], [1, 2, 4, 7, 12, 20, 28, 26]);
  const durY = opts.durY ?? (costM > 5000 ? int(3, 6) : costM > 800 ? int(3, 5) : int(2, 4));
  const fin = schemeFinance(costM, startY, durY);
  const fund = opts.funding || (costM > 1500 && chance(0.15) ? "Foreign Project Assistance" : costM < 120 && chance(0.25) ? "District ADP" : chance(0.06) ? "Federal PSDP (Provincial Nature)" : "Provincial ADP");
  return addPoint("adp-schemes", pt, {
    id: `ADP-${++adpNo}`, name, adpNo: adpNo, dept, sector: DEPARTMENTS.find((d) => d.id === dept).short, costM: Math.round(costM), approvalForum: forum(costM), funding: fund,
    startYear: `${startY}-${String((startY + 1) % 100).padStart(2, "0")}`, completionYear: `${startY + durY}-${String((startY + durY + 1) % 100).padStart(2, "0")}`, ...fin,
    lastInspection: recentDate(), photos: int(0, 8), linkedAsset: opts.link?.properties.id || "", linkedLayer: opts.link ? opts.linkLayer : "", linkedAssetName: opts.link?.properties.name || "", district: did,
  });
}
for (const [dept, name, did, cost, fund] of MEGA) addScheme(dept, name, placeHQ(did, 3), did, cost, { funding: fund, startY: int(2020, 2023), durY: int(5, 7) });
const N_SCHEMES = 2150;
const distW = DISTRICTS.map((d) => Math.pow(d.population, 0.62) * (1 + (FLOOD[d.id] || 0) * 0.4));
const villageKm = () => int(3, 28);
for (let i = 0; i < N_SCHEMES; i++) {
  const dept = wpick(deptIds, deptIds.map((k) => SCHEME_W[k]));
  let did = wpick(DISTRICTS, distW).id;
  if (dept === "smta") did = pick(["karachi-east", "karachi-central", "korangi", "malir", "karachi-south"]);
  if (dept === "transport" && chance(0.6)) did = pick(["karachi-east", "karachi-central", "hyderabad", "sukkur", "larkana"]);
  const cost = clamp(Math.exp(Math.log(320) + gauss() * 1.05), 15, 15000);
  const layers = LINKABLE[dept];
  if (layers && chance(0.42)) {
    const layer = pick(layers);
    const cands = STORE[layer].filter((f) => f.properties.district === did);
    const link = cands.length ? pick(cands) : null;
    if (link) {
      const g = link.geometry;
      const pt = g.type === "Point" ? [g.coordinates[0] + gauss() * 0.0015, g.coordinates[1] + gauss() * 0.0015] : turf.along(turf.lineString(g.coordinates), turf.length(turf.lineString(g.coordinates)) / 2).geometry.coordinates;
      addScheme(dept, pick(LINK_TPL[dept]).replace("{a}", link.properties.name), pt, did, layer.startsWith("ws-roads") ? cost * 2.5 : cost, { link, linkLayer: layer });
      continue;
    }
  }
  const p = chance(0.55) ? placeTown(did, 4) : placeRural(did);
  const t = nearestTown(did, p).name;
  const name = pick(FREE_TPL[dept]).replace("{t}", t).replace("{v}", villageName(did)).replace("{k}", villageKm()).replace("{c}", pick(CANAL_NAMES)).replace("{d}", DISTRICT_BY_ID[did].name).replace("{u}", pick(UNI_NAMES)).replace("{w}", pick(WILD));
  addScheme(dept, name, p, did, dept === "pnd" ? cost * 0.4 : cost);
}

// =============================================================================
// DISTRICT-LEVEL (non-point) indicators - examples of aggregate departmental data
// =============================================================================
const CROP = { rice: { larkana: 9, "kambar-shahdadkot": 10, jacobabad: 8, shikarpur: 6, kashmore: 5, dadu: 5, thatta: 6, badin: 7, sujawal: 5 }, cotton: { sanghar: 10, khairpur: 7, "naushahro-feroze": 7, "shaheed-benazirabad": 7, mirpurkhas: 5, ghotki: 5, matiari: 4, umerkot: 4, "tando-allahyar": 3, sukkur: 3, hyderabad: 2 }, sugarcane: { badin: 8, thatta: 5, ghotki: 6, mirpurkhas: 5, "tando-allahyar": 5, hyderabad: 3, matiari: 4, "tando-muhammad-khan": 4, sanghar: 3, "naushahro-feroze": 3 } };
const indicators = {};
for (const d of DISTRICTS) {
  const k = isKarachi(d.id); const r = rural(d.id);
  indicators[d.id] = {
    literacyPct: Math.round(clamp(k ? between(72, 82) : 70 - r * 32 + gauss() * 4, 25, 85)),
    outOfSchoolPct: Math.round(clamp(k ? between(18, 30) : 30 + r * 30 + gauss() * 4, 12, 72)),
    fullImmunisationPct: Math.round(clamp(k ? between(68, 82) : 78 - r * 22 + gauss() * 5, 40, 90)),
    electrificationPct: Math.round(clamp(k ? between(94, 99) : 92 - r * 30 + gauss() * 4, 35, 99)),
    floodAffectedPct2022: Math.round((FLOOD[d.id] || between(0, 0.05)) * between(70, 92)),
    housesDamaged2022: Math.round((FLOOD[d.id] || 0) * d.population * between(0.025, 0.05)),
    wheatAreaKha: k ? 0 : Math.round(clamp((1 - r * 0.1) * between(30, 95) * (d.id === "tharparkar" ? 0.1 : 1), 2, 120)),
    riceAreaKha: Math.round((CROP.rice[d.id] || 0) * between(9, 13)),
    cottonAreaKha: Math.round((CROP.cotton[d.id] || 0) * between(10, 14)),
    sugarcaneAreaKha: Math.round((CROP.sugarcane[d.id] || 0) * between(6, 9)),
    solarHomeSystems: k ? int(0, 800) : Math.round(r * between(9000, 26000)),
    unionCouncils: Math.round(d.population / between(38000, 52000)),
    multidimensionalPovertyPct: Math.round(clamp(k ? between(4, 12) : 20 + r * 55 + gauss() * 6, 3, 88)),
  };
}
const INDICATOR_META = {
  literacyPct: { label: "Literacy rate (10+)", unit: "%", dept: "Sindh Bureau of Statistics", year: "2025" },
  outOfSchoolPct: { label: "Out-of-school children (5-16)", unit: "%", dept: "School Education & Literacy", year: "2025-26", higherIsWorse: true },
  fullImmunisationPct: { label: "Full immunisation coverage", unit: "%", dept: "Health (EPI)", year: "2025" },
  electrificationPct: { label: "Household electrification", unit: "%", dept: "Energy", year: "2025" },
  floodAffectedPct2022: { label: "Population affected - 2022 floods", unit: "%", dept: "Rehabilitation / PDMA", year: "2022", higherIsWorse: true },
  housesDamaged2022: { label: "Houses damaged - 2022 floods", unit: "houses", dept: "Rehabilitation / PDMA", year: "2022", higherIsWorse: true },
  wheatAreaKha: { label: "Wheat area", unit: "'000 ha", dept: "Agriculture", year: "2025-26" },
  riceAreaKha: { label: "Rice area", unit: "'000 ha", dept: "Agriculture", year: "2025" },
  cottonAreaKha: { label: "Cotton area", unit: "'000 ha", dept: "Agriculture", year: "2025" },
  sugarcaneAreaKha: { label: "Sugarcane area", unit: "'000 ha", dept: "Agriculture", year: "2025-26" },
  solarHomeSystems: { label: "Solar home systems distributed", unit: "systems", dept: "Energy (SSEP)", year: "2023-26" },
  unionCouncils: { label: "Union / Ward councils", unit: "councils", dept: "Local Government", year: "2023" },
  multidimensionalPovertyPct: { label: "Multidimensional poverty", unit: "%", dept: "P&D (Poverty Reduction)", year: "2024", higherIsWorse: true },
};

// ADP trend (Rs. billion) - current year derived from the scheme portfolio.
const sch = STORE["adp-schemes"].map((f) => f.properties);
const alloc2627 = sch.reduce((s, p) => s + p.allocationM, 0) / 1000;
const rel2627 = sch.reduce((s, p) => s + p.releasedM, 0) / 1000;
const exp2627 = sch.reduce((s, p) => s + p.expenditureM, 0) / 1000;
const growth = [0.52, 0.58, 0.67, 0.72, 0.84, 0.93];
const util = [0.78, 0.82, 0.69, 0.74, 0.81, 0.85];
const years = ["2020-21", "2021-22", "2022-23", "2023-24", "2024-25", "2025-26"];
const trend = years.map((y, i) => { const a = alloc2627 * growth[i]; return { year: y, allocation: r1(a), releases: r1(a * (util[i] + 0.06)), expenditure: r1(a * util[i]) }; });
trend.push({ year: "2026-27", allocation: r1(alloc2627), releases: r1(rel2627), expenditure: r1(exp2627), partial: true, asOf: "2026-12-15" });

// ------------------------------------------------------------------ write ----
fs.mkdirSync(path.join(DATA, "layers"), { recursive: true });
fs.mkdirSync(path.join(DATA, "aggregates"), { recursive: true });
const manifest = { generatedAt: new Date().toISOString(), seed: SEED, demo: true, layers: {} };
for (const l of LAYERS) {
  if (l.real) {
    // Real departmental data (e.g. Irrigation KMZ) is never overwritten by demo data.
    // Run `npm run import:irrigation` after this script to re-link schemes to real assets.
    const p = path.join(DATA, "layers", `${l.id}.json`);
    manifest.layers[l.id] = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")).features.length : 0;
    continue;
  }
  const fc = { type: "FeatureCollection", name: l.id, features: STORE[l.id] };
  fs.writeFileSync(path.join(DATA, "layers", `${l.id}.json`), JSON.stringify(fc));
  manifest.layers[l.id] = STORE[l.id].length;
}
fs.writeFileSync(path.join(DATA, "aggregates", "district-indicators.json"), JSON.stringify({ meta: INDICATOR_META, values: indicators }, null, 1));
fs.writeFileSync(path.join(DATA, "aggregates", "adp-trend.json"), JSON.stringify(trend, null, 1));
fs.writeFileSync(path.join(DATA, "manifest.json"), JSON.stringify(manifest, null, 1));
const total = Object.values(manifest.layers).reduce((a, b) => a + b, 0);
console.log(Object.entries(manifest.layers).map(([k, v]) => `${k}:${v}`).join("  "));
console.log(`\n${LAYERS.length} layers, ${total} features. ADP 2026-27 allocation Rs ${alloc2627.toFixed(1)} bn across ${sch.length} schemes.`);
const empty = LAYERS.filter((l) => !l.real && !STORE[l.id].length).map((l) => l.id);
if (empty.length) { console.error("EMPTY LAYERS:", empty); process.exit(1); }
