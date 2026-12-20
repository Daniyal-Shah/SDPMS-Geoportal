import { LAYERS, LAYER_BY_ID, DEPARTMENTS } from "../config/catalog";
import { DISTRICTS, DISTRICT_BY_ID } from "../data/districts";
import { anchorOf } from "./geo";

const BASE = import.meta.env.BASE_URL + "data/";
const getJSON = async (p) => {
  const r = await fetch(BASE + p);
  if (!r.ok) throw new Error(`Failed to load ${p}`);
  return r.json();
};

/** Load all boundaries, departmental layers and aggregates. */
export async function loadAll(onProgress) {
  const total = LAYERS.length + 7;
  let done = 0;
  const tick = (x) => { onProgress?.(++done / total); return x; };
  const [districts, tehsils, sindh, mask, indicators, trend, manifest] = await Promise.all([
    getJSON("boundaries/districts.geojson").then(tick),
    getJSON("boundaries/tehsils.geojson").then(tick),
    getJSON("boundaries/sindh.geojson").then(tick),
    getJSON("boundaries/mask.geojson").then(tick),
    getJSON("aggregates/district-indicators.json").then(tick),
    getJSON("aggregates/adp-trend.json").then(tick),
    getJSON("manifest.json").then(tick).catch(() => ({})),
  ]);
  const layers = {};
  await Promise.all(
    LAYERS.map((l) =>
      getJSON(`layers/${l.id}.json`)
        .then((fc) => { layers[l.id] = fc; tick(); })
        .catch(() => { layers[l.id] = { type: "FeatureCollection", features: [] }; tick(); })
    )
  );
  return buildIndexes({ districts, tehsils, sindh, mask, indicators, trend, manifest, layers });
}

// ---- status semantics --------------------------------------------------------
const GOOD = new Set(["Functional", "Operational", "Online", "Active (Seasonal)", "Completed", "Chartered (Sindh)", "Ongoing", "Stable", "Good"]);
const WARN = new Set(["Partially Functional", "Under Repair", "Needs Rehabilitation", "Under Construction", "Under Development", "Under Setup", "Silted", "Slow Progress", "Merged / Consolidated", "Fair", "New", "Planned", "Degrading", "Under Restoration", "Under Rehabilitation"]);
export function statusTone(s) {
  if (!s) return "none";
  if (GOOD.has(s)) return "good";
  if (WARN.has(s)) return "warning";
  if (/non-functional|non-?\s?operational|closed|offline|dangerous|poor|damaged|delayed|vulnerable/i.test(s)) return "critical";
  return "none";
}
export const TONE_COLOR = { good: "var(--good)", warning: "var(--warning)", critical: "var(--critical)", none: "var(--text-3)" };

// ---- indexes -----------------------------------------------------------------
function buildIndexes(raw) {
  const featureById = new Map();
  const pointIndex = []; // every feature with an anchor coordinate (search + proximity)
  const countsByLayerDistrict = {};
  for (const l of LAYERS) {
    const counts = {};
    for (const f of raw.layers[l.id].features) {
      const p = f.properties;
      featureById.set(p.id, { layerId: l.id, feature: f });
      const [lng, lat] = anchorOf(f.geometry);
      pointIndex.push({ id: p.id, layerId: l.id, dept: l.dept, name: p.name || p.id, lname: (p.name || "").toLowerCase(), district: p.district, lng, lat, geom: f.geometry.type });
      if (p.district) counts[p.district] = (counts[p.district] || 0) + 1;
    }
    countsByLayerDistrict[l.id] = counts;
  }
  const schemes = raw.layers["adp-schemes"].features.map((f) => f.properties);
  const schemesByAsset = new Map();
  for (const s of schemes) {
    if (!s.linkedAsset) continue;
    if (!schemesByAsset.has(s.linkedAsset)) schemesByAsset.set(s.linkedAsset, []);
    schemesByAsset.get(s.linkedAsset).push(s);
  }
  const areaById = Object.fromEntries(raw.districts.features.map((f) => [f.properties.id, f.properties.areaKm2]));
  const data = { ...raw, featureById, pointIndex, countsByLayerDistrict, schemes, schemesByAsset, areaById };
  data.deptStats = Object.fromEntries(DEPARTMENTS.map((d) => [d.id, deptSummary(data, d.id)]));
  data.indicatorList = buildIndicators(data);
  data.totalAssets = LAYERS.filter((l) => l.dept !== "pnd").reduce((s, l) => s + raw.layers[l.id].features.length, 0);
  return data;
}

export function deptSummary(data, deptId) {
  const dept = DEPARTMENTS.find((d) => d.id === deptId);
  const byLayer = dept.layers.map((l) => ({ ...LAYER_BY_ID[l.id], count: data.layers[l.id].features.length }));
  const statusCounts = {};
  const byDistrict = {};
  let total = 0;
  for (const l of dept.layers) {
    for (const f of data.layers[l.id].features) {
      total++;
      const s = f.properties.status || f.properties.condition;
      if (s) statusCounts[s] = (statusCounts[s] || 0) + 1;
      const did = f.properties.district;
      if (did) byDistrict[did] = (byDistrict[did] || 0) + 1;
    }
  }
  const tones = { good: 0, warning: 0, critical: 0, none: 0 };
  for (const [s, n] of Object.entries(statusCounts)) tones[statusTone(s)] += n;
  const rated = tones.good + tones.warning + tones.critical;
  const schemes = data.schemes.filter((s) => s.dept === deptId);
  return {
    total, byLayer, statusCounts, byDistrict, tones,
    goodPct: rated ? (tones.good / rated) * 100 : null,
    schemes: schemes.length,
    allocationM: schemes.reduce((a, s) => a + s.allocationM, 0),
    costM: schemes.reduce((a, s) => a + s.costM, 0),
    linkedSchemes: schemes.filter((s) => s.linkedAsset).length,
  };
}

const sumBy = (arr, k) => arr.reduce((a, x) => a + (x[k] || 0), 0);
function countWhere(data, layerIds, fn) {
  const out = {};
  for (const id of layerIds) for (const f of data.layers[id].features) {
    const p = f.properties;
    if (!p.district || (fn && !fn(p))) continue;
    out[p.district] = (out[p.district] || 0) + 1;
  }
  return out;
}
function sumWhere(data, layerIds, key) {
  const out = {};
  for (const id of layerIds) for (const f of data.layers[id].features) {
    const p = f.properties;
    if (!p.district) continue;
    out[p.district] = (out[p.district] || 0) + (p[key] || 0);
  }
  return out;
}
const perPop = (vals, per) => Object.fromEntries(DISTRICTS.map((d) => [d.id, ((vals[d.id] || 0) / d.population) * per]));
const ratio = (num, den) => Object.fromEntries(DISTRICTS.map((d) => [d.id, den[d.id] ? ((num[d.id] || 0) / den[d.id]) * 100 : null]));

/** District indicators available for choropleth / comparison. */
function buildIndicators(data) {
  const S = data.schemes;
  const alloc = {}, count = {}, delayed = {}, active = {};
  for (const s of S) {
    alloc[s.district] = (alloc[s.district] || 0) + s.allocationM;
    count[s.district] = (count[s.district] || 0) + 1;
    if (s.status === "Delayed") delayed[s.district] = (delayed[s.district] || 0) + 1;
    if (s.status === "Delayed" || s.status === "Ongoing") active[s.district] = (active[s.district] || 0) + 1;
  }
  const health = ["health-tertiary", "health-dhq", "health-thq", "health-rhc", "health-bhu", "health-mch"];
  const schools = ["sch-primary", "sch-elementary", "sch-secondary"];
  const water = ["phe-water", "phe-ro"];
  const list = [
    { key: "adpAllocation", group: "Development (P&D)", label: "ADP 2026-27 allocation", unit: "Rs M", dept: "P&D - SDPMS", values: Object.fromEntries(DISTRICTS.map((d) => [d.id, alloc[d.id] || 0])), fmt: "rsm" },
    { key: "adpPerCapita", group: "Development (P&D)", label: "ADP allocation per capita", unit: "Rs / person", dept: "P&D - SDPMS", values: Object.fromEntries(DISTRICTS.map((d) => [d.id, ((alloc[d.id] || 0) * 1e6) / d.population])), fmt: "int" },
    { key: "schemes", group: "Development (P&D)", label: "Number of ADP schemes", unit: "schemes", dept: "P&D - SDPMS", values: Object.fromEntries(DISTRICTS.map((d) => [d.id, count[d.id] || 0])), fmt: "int" },
    { key: "delayedPct", group: "Development (P&D)", label: "Delayed schemes (share of active)", unit: "%", dept: "P&D - SDPMS", higherIsWorse: true, values: ratio(delayed, active), fmt: "pct" },
    { key: "population", group: "Demography", label: "Population (Census 2023, approx.)", unit: "persons", dept: "Sindh Bureau of Statistics", values: Object.fromEntries(DISTRICTS.map((d) => [d.id, d.population])), fmt: "compact" },
    { key: "density", group: "Demography", label: "Population density", unit: "persons / km²", dept: "Sindh Bureau of Statistics", values: Object.fromEntries(DISTRICTS.map((d) => [d.id, d.population / (data.areaById[d.id] || 1)])), fmt: "int" },
    { key: "healthPer100k", group: "Social services", label: "Health facilities per 100k people", unit: "per 100k", dept: "Health", values: perPop(countWhere(data, health), 1e5), fmt: "1" },
    { key: "bedsPer10k", group: "Social services", label: "Hospital beds per 10k people", unit: "per 10k", dept: "Health", values: perPop(sumWhere(data, health, "beds"), 1e4), fmt: "1" },
    { key: "schoolsPer10k", group: "Social services", label: "Govt schools per 10k people", unit: "per 10k", dept: "School Education", values: perPop(countWhere(data, schools), 1e4), fmt: "1" },
    { key: "closedSchoolsPct", group: "Social services", label: "Closed schools", unit: "%", dept: "School Education", higherIsWorse: true, values: ratio(countWhere(data, schools, (p) => p.status === "Closed"), countWhere(data, schools)), fmt: "pct" },
    { key: "waterFunctionalPct", group: "Infrastructure", label: "Functional water schemes & RO plants", unit: "%", dept: "PHE & RD", values: ratio(countWhere(data, water, (p) => p.status === "Functional"), countWhere(data, water)), fmt: "pct" },
    { key: "tubewellOkPct", group: "Irrigation (real data)", label: "SCARP tubewells operational (of those with a status)", unit: "%", dept: "Irrigation Department (real data)", real: true, values: (() => { const ok = countWhere(data, ["irr-tubewells"], (p) => p.status === "Operational"), rated = countWhere(data, ["irr-tubewells"], (p) => p.status !== "Unknown"); return Object.fromEntries(DISTRICTS.map((d) => [d.id, (rated[d.id] || 0) >= 20 ? ((ok[d.id] || 0) / rated[d.id]) * 100 : null])); })(), fmt: "pct" },
    { key: "canalDensity", group: "Irrigation (real data)", label: "Canal & channel length per 100 km²", unit: "km per 100 km²", dept: "Irrigation Department (real data)", real: true, values: (() => { const km = sumWhere(data, ["irr-canals", "irr-channels"], "lengthKm"); return Object.fromEntries(DISTRICTS.map((d) => [d.id, km[d.id] ? (km[d.id] / (data.areaById[d.id] || 1)) * 100 : null])); })(), fmt: "1" },
    { key: "poorRoadsPct", group: "Infrastructure", label: "Roads in poor condition", unit: "% of segments", dept: "Works & Services", higherIsWorse: true, values: ratio(countWhere(data, ["ws-roads"], (p) => p.condition === "Poor"), countWhere(data, ["ws-roads"])), fmt: "pct" },
    { key: "policePer100k", group: "Public safety", label: "Police stations per 100k people", unit: "per 100k", dept: "Sindh Police", values: perPop(countWhere(data, ["pol-stations"]), 1e5), fmt: "1" },
  ];
  // Non-point departmental aggregates (district-level statistics)
  for (const [key, meta] of Object.entries(data.indicators.meta)) {
    list.push({ key, group: "Departmental statistics (aggregate)", label: meta.label, unit: meta.unit, dept: meta.dept, year: meta.year, higherIsWorse: !!meta.higherIsWorse, aggregate: true, values: Object.fromEntries(DISTRICTS.map((d) => [d.id, data.indicators.values[d.id]?.[key] ?? null])), fmt: meta.unit === "%" ? "pct" : "int" });
  }
  return list;
}

/** Quantile class breaks (5 classes) for a {district: value} map. */
export function classBreaks(values, n = 5) {
  const v = Object.values(values).filter((x) => x != null && !Number.isNaN(x)).sort((a, b) => a - b);
  if (!v.length) return [];
  const br = [];
  for (let i = 1; i < n; i++) br.push(v[Math.floor((i / n) * (v.length - 1))]);
  return [...new Set(br)];
}
export const SEQ_BLUE = ["#cde2fb", "#86b6ef", "#3987e5", "#1c5cab", "#0d366b"];
export const SEQ_ORANGE = ["#fde3d3", "#f6b08a", "#eb6834", "#b84a1f", "#7a2e10"];

export function searchFeatures(data, q, limit = 14) {
  const s = q.trim().toLowerCase();
  if (s.length < 2) return [];
  const out = [];
  for (const d of DISTRICTS) if (d.name.toLowerCase().includes(s)) out.push({ type: "district", id: d.id, name: d.name, sub: "District" });
  for (const it of data.pointIndex) {
    if (out.length >= limit) break;
    if (it.lname.includes(s) || it.id.toLowerCase() === s) out.push({ type: "feature", ...it, sub: `${LAYER_BY_ID[it.layerId].name} · ${DISTRICT_BY_ID[it.district]?.name || ""}` });
  }
  return out;
}

export const totals = (arr, k) => sumBy(arr, k);
