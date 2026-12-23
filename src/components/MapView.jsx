import { createElement, useEffect, useRef, useState } from "react";
import { hiddenIds, isHidden } from "../lib/facets";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { renderToStaticMarkup } from "react-dom/server";
import * as Icons from "lucide-react";
import { LAYER_BY_ID, SCHEME_STATUS_COLOR, ROAD_CONDITION_COLOR, CANAL_CLASS_COLOR } from "../config/catalog";
import { DISTRICTS, SINDH_BOUNDS, DISTRICT_BY_ID } from "../data/districts";
import { circlePolygon, bboxOf, anchorOf } from "../lib/geo";

// ---------------------------------------------------------------- basemaps --
// Key-free raster basemaps. For production, use a Survey of Pakistan-approved
// basemap or the department's own tile server (keep boundaries consistent).
const esri = (svc) => [`https://server.arcgisonline.com/ArcGIS/rest/services/${svc}/MapServer/tile/{z}/{y}/{x}`];
export const BASEMAPS = [
  { id: "light", name: "Light", tiles: esri("Canvas/World_Light_Gray_Base"), ref: esri("Canvas/World_Light_Gray_Reference"), maxzoom: 16, attribution: "Basemap © Esri, HERE, Garmin, © OpenStreetMap contributors" },
  { id: "dark", name: "Dark", tiles: esri("Canvas/World_Dark_Gray_Base"), ref: esri("Canvas/World_Dark_Gray_Reference"), maxzoom: 16, attribution: "Basemap © Esri, HERE, Garmin, © OpenStreetMap contributors" },
  { id: "streets", name: "Streets", tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], maxzoom: 19, attribution: "© OpenStreetMap contributors" },
  { id: "satellite", name: "Satellite", tiles: esri("World_Imagery"), ref: esri("Reference/World_Boundaries_and_Places"), maxzoom: 19, attribution: "Imagery © Esri, Maxar, Earthstar Geographics" },
  { id: "topo", name: "Terrain", tiles: esri("World_Topo_Map"), maxzoom: 19, attribution: "© Esri, HERE, Garmin, USGS" },
];

const THEME = {
  light: { text: "#1d2b24", halo: "rgba(255,255,255,0.92)", dline: "#2f4a3d", tline: "#7d8f86", mask: "#eef2f0", maskOp: 0.62 },
  dark: { text: "#e8efeb", halo: "rgba(10,14,12,0.92)", dline: "#b7c9c0", tline: "#5f6f67", mask: "#070a09", maskOp: 0.6 },
};

const LINE_W = {
  "ws-highways": [5, 1.6, 10, 4.2, 14, 9], "ws-roads": [5, 0.6, 10, 2, 14, 5], "irr-canals": [5, 1.4, 10, 3.2, 14, 6], "irr-channels": [5, 0.9, 10, 2.4, 14, 4.5], "irr-drains": [5, 0.7, 10, 2, 14, 4],
  "irr-bunds": [5, 0.8, 10, 2.2, 14, 4], "wl-dolphin": [5, 4, 10, 11, 14, 18], "tr-bus-routes": [7, 1.2, 12, 4, 15, 7], "smta-corridors": [7, 1.8, 12, 5, 15, 9],
};
const EMPTY = { type: "FeatureCollection", features: [] };
const IS_DASHED = ["any", ["==", ["get", "condition"], "Under Construction"], ["in", ["coalesce", ["get", "status"], ""], ["literal", ["Planned", "Under Construction"]]]];

// ------------------------------------------------------------- icon images --
async function makeIcon(color, iconName) {
  const S = 64;
  const C = Icons[iconName] || Icons.MapPin;
  const svg = renderToStaticMarkup(createElement(C, { size: 34, color: "#ffffff", strokeWidth: 2.3 }));
  const img = new Image(34, 34);
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  await img.decode();
  const cv = document.createElement("canvas");
  cv.width = cv.height = S;
  const ctx = cv.getContext("2d");
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, 27, 0, Math.PI * 2);
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 5;
  ctx.shadowOffsetY = 1.5;
  ctx.fillStyle = color;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#ffffff";
  ctx.stroke();
  ctx.drawImage(img, S / 2 - 17, S / 2 - 17, 34, 34);
  return ctx.getImageData(0, 0, S, S);
}

/** Style-layer ids generated for a data layer. */
export function styleIdsFor(layer) {
  if (layer.geom === "point") return [`${layer.id}__c`, `${layer.id}__i`];
  if (layer.geom === "line") return [`${layer.id}__l`, `${layer.id}__d`];
  return [`${layer.id}__f`, `${layer.id}__o`];
}

export default function MapView({ data, active, filters, basemap, theme, focusDistrict, selection, nearbyKm, choropleth, extrude, heatmap, flyTo, onSelect }) {
  const el = useRef(null);
  const mapRef = useRef(null);
  const added = useRef(new Map()); // layerId -> Promise
  const onSelectRef = useRef(onSelect);
  const hoverPopup = useRef(null);
  const [ready, setReady] = useState(false);
  const [layersVersion, setLayersVersion] = useState(0);
  onSelectRef.current = onSelect;

  // ------------------------------------------------------------- init ----
  useEffect(() => {
    added.current = new Map();
    setReady(false);
    const sources = {};
    const layers = [];
    for (const b of BASEMAPS) {
      sources[`bm-${b.id}`] = { type: "raster", tiles: b.tiles, tileSize: 256, attribution: b.attribution, maxzoom: b.maxzoom };
      layers.push({ id: `bm-${b.id}`, type: "raster", source: `bm-${b.id}`, layout: { visibility: b.id === basemap ? "visible" : "none" } });
      if (b.ref) {
        sources[`bm-${b.id}-ref`] = { type: "raster", tiles: b.ref, tileSize: 256, maxzoom: b.maxzoom };
        layers.push({ id: `bm-${b.id}-ref`, type: "raster", source: `bm-${b.id}-ref`, layout: { visibility: b.id === basemap ? "visible" : "none" }, paint: { "raster-opacity": 0.9 } });
      }
    }
    const map = new maplibregl.Map({
      container: el.current,
      style: { version: 8, glyphs: "https://fonts.openmaptiles.org/{fontstack}/{range}.pbf", sources, layers },
      bounds: SINDH_BOUNDS,
      fitBoundsOptions: { padding: { top: 70, bottom: 30, left: 30, right: 30 } },
      maxBounds: [[60.5, 21.0], [77.5, 31.5]],
      minZoom: 4.8,
      maxZoom: 17.5,
      attributionControl: { compact: true },
      dragRotate: true,
      pitchWithRotate: true,
    });
    mapRef.current = map;
    if (import.meta.env.DEV) window.__sdpmsMap = map;
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");
    map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-right");

    map.on("load", () => {
      const T = THEME[theme] || THEME.light;
      const dlabels = { type: "FeatureCollection", features: DISTRICTS.map((d) => ({ type: "Feature", properties: { name: d.name, id: d.id }, geometry: { type: "Point", coordinates: d.hq } })) };
      map.addSource("mask", { type: "geojson", data: data.mask });
      map.addSource("districts", { type: "geojson", data: data.districts, promoteId: "id" });
      map.addSource("tehsils", { type: "geojson", data: data.tehsils });
      map.addSource("sindh", { type: "geojson", data: data.sindh });
      map.addSource("dlabels", { type: "geojson", data: dlabels });
      map.addSource("selection", { type: "geojson", data: EMPTY });
      map.addSource("buffer", { type: "geojson", data: EMPTY });
      map.addSource("heat", { type: "geojson", data: EMPTY });
      map.addSource("empty", { type: "geojson", data: EMPTY });

      map.addLayer({ id: "mask", type: "fill", source: "mask", paint: { "fill-color": T.mask, "fill-opacity": T.maskOp } });
      map.addLayer({ id: "choro-fill", type: "fill", source: "districts", layout: { visibility: "none" }, paint: { "fill-color": "#ccc", "fill-opacity": 0.78 } });
      map.addLayer({ id: "choro-3d", type: "fill-extrusion", source: "districts", layout: { visibility: "none" }, paint: { "fill-extrusion-color": "#ccc", "fill-extrusion-height": 0, "fill-extrusion-opacity": 0.88 } });
      map.addLayer({ id: "focus-dim", type: "fill", source: "districts", layout: { visibility: "none" }, paint: { "fill-color": T.mask, "fill-opacity": 0.55 } });
      map.addLayer({ id: "district-hit", type: "fill", source: "districts", paint: { "fill-color": "#000", "fill-opacity": 0 } });
      map.addLayer({ id: "district-hover", type: "line", source: "districts", paint: { "line-color": "#c9a227", "line-width": ["case", ["boolean", ["feature-state", "hover"], false], 2.2, 0] } });
      map.addLayer({ id: "tehsil-line", type: "line", source: "tehsils", minzoom: 7.6, paint: { "line-color": T.tline, "line-width": 0.7, "line-dasharray": [3, 2], "line-opacity": 0.7 } });
      map.addLayer({ id: "district-line", type: "line", source: "districts", paint: { "line-color": T.dline, "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.6, 9, 1.4], "line-opacity": 0.65 } });
      map.addLayer({ id: "sindh-line", type: "line", source: "sindh", paint: { "line-color": "#0b5d3b", "line-width": ["interpolate", ["linear"], ["zoom"], 5, 1.8, 10, 3.5], "line-opacity": 0.9 } });
      map.addLayer({ id: "focus-line", type: "line", source: "districts", layout: { visibility: "none" }, paint: { "line-color": "#c9a227", "line-width": 3.2 } });
      for (const z of ["z-poly", "z-line", "z-heat", "z-point"]) map.addLayer({ id: z, type: "circle", source: "empty" });
      map.addLayer({ id: "heat", type: "heatmap", source: "heat", maxzoom: 12, layout: { visibility: "none" }, paint: {
        "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 5, 9, 9, 22, 12, 34],
        "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 5, 0.7, 11, 1.8],
        "heatmap-opacity": ["interpolate", ["linear"], ["zoom"], 10, 0.85, 12, 0],
        "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(0,0,0,0)", 0.15, "#cde2fb", 0.35, "#6da7ec", 0.55, "#2a78d6", 0.75, "#eda100", 1, "#d03b3b"],
      } }, "z-point");
      map.addLayer({ id: "buffer-fill", type: "fill", source: "buffer", paint: { "fill-color": "#c9a227", "fill-opacity": 0.1 } });
      map.addLayer({ id: "buffer-line", type: "line", source: "buffer", paint: { "line-color": "#c9a227", "line-width": 2, "line-dasharray": [2, 1.5] } });
      map.addLayer({ id: "sel-line", type: "line", source: "selection", filter: ["!=", ["geometry-type"], "Point"], paint: { "line-color": "#c9a227", "line-width": 7, "line-opacity": 0.55 } });
      map.addLayer({ id: "sel-point", type: "circle", source: "selection", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 17, "circle-color": "rgba(201,162,39,0.25)", "circle-stroke-color": "#c9a227", "circle-stroke-width": 3 } });
      map.addLayer({ id: "dlabels", type: "symbol", source: "dlabels", minzoom: 5.6, layout: { "text-field": ["get", "name"], "text-font": ["Open Sans Semibold"], "text-size": ["interpolate", ["linear"], ["zoom"], 5.6, 10, 9, 14], "text-letter-spacing": 0.02, "text-allow-overlap": false, "text-padding": 4 }, paint: { "text-color": T.text, "text-halo-color": T.halo, "text-halo-width": 1.6 } });

      // ---- interaction
      let hoveredDistrict = null;
      hoverPopup.current = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 12, maxWidth: "320px" });
      const interactive = () => [...added.current.keys()].flatMap((id) => styleIdsFor(LAYER_BY_ID[id])).filter((sid) => map.getLayer(sid) && map.getLayoutProperty(sid, "visibility") === "visible");
      const pick = (pt) => {
        const box = [[pt.x - 5, pt.y - 5], [pt.x + 5, pt.y + 5]];
        const feats = map.queryRenderedFeatures(box, { layers: interactive() });
        const rank = { Point: 0, LineString: 1, MultiLineString: 1, Polygon: 2, MultiPolygon: 2 };
        feats.sort((a, b) => rank[a.geometry.type] - rank[b.geometry.type]);
        return feats[0];
      };
      map.on("mousemove", (e) => {
        const f = pick(e.point);
        const d = map.queryRenderedFeatures(e.point, { layers: ["district-hit"] })[0];
        const did = d?.properties.id ?? null;
        if (did !== hoveredDistrict) {
          if (hoveredDistrict) map.setFeatureState({ source: "districts", id: hoveredDistrict }, { hover: false });
          if (did) map.setFeatureState({ source: "districts", id: did }, { hover: true });
          hoveredDistrict = did;
        }
        map.getCanvas().style.cursor = f || did ? "pointer" : "";
        if (f) {
          const lid = f.layer.id.split("__")[0];
          hoverPopup.current.setLngLat(e.lngLat).setHTML(`<div class="hover-tip"><b>${escapeHTML(f.properties.name || "")}</b><span>${escapeHTML(LAYER_BY_ID[lid]?.name || "")}</span></div>`).addTo(map);
        } else hoverPopup.current.remove();
      });
      map.on("mouseout", () => hoverPopup.current?.remove());
      map.on("click", (e) => {
        const f = pick(e.point);
        if (f) return onSelectRef.current?.({ featureId: f.properties.id });
        const d = map.queryRenderedFeatures(e.point, { layers: ["district-hit"] })[0];
        onSelectRef.current?.(d ? { district: d.properties.id } : null);
      });
      setReady(true);
    });

    const ro = new ResizeObserver(() => map.resize());
    ro.observe(el.current);
    return () => { ro.disconnect(); setReady(false); map.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------------------------------------------------- lazy data layers ----
  function ensureLayer(id) {
    const map = mapRef.current;
    if (added.current.has(id)) return added.current.get(id);
    const L = LAYER_BY_ID[id];
    const p = (async () => {
      if (!map.getStyle()) return;
      map.addSource(`src-${id}`, { type: "geojson", data: data.layers[id] });
      const T = THEME[theme] || THEME.light;
      if (L.geom === "point") {
        const statusColors = L.statusColors || SCHEME_STATUS_COLOR;
        if (L.styleBy === "status") {
          for (const [s, c] of Object.entries(statusColors)) map.addImage(`ic-${id}-${s}`, await makeIcon(c, L.icon), { pixelRatio: 2 });
        } else map.addImage(`ic-${id}`, await makeIcon(L.color, L.icon), { pixelRatio: 2 });
        const color = L.styleBy === "status" ? ["match", ["get", "status"], ...Object.entries(statusColors).flat(), L.color] : ["coalesce", ["get", "lineColor"], L.color];
        map.addLayer({ id: `${id}__c`, type: "circle", source: `src-${id}`, maxzoom: 8.6, layout: { visibility: "none" }, paint: {
          "circle-color": color, "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 2.3, 7, 3.4, 8.6, 4.6], "circle-stroke-color": "#ffffff", "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 5, 0.5, 8, 1],
        } }, "z-point");
        map.addLayer({ id: `${id}__i`, type: "symbol", source: `src-${id}`, minzoom: 8.6, layout: {
          visibility: "none",
          "icon-image": L.styleBy === "status" ? ["concat", `ic-${id}-`, ["get", "status"]] : `ic-${id}`,
          "icon-size": ["interpolate", ["linear"], ["zoom"], 8.6, 0.42, 12, 0.6, 16, 0.8],
          "icon-allow-overlap": true, "icon-ignore-placement": false,
          "text-field": ["step", ["zoom"], "", 12.5, ["get", "name"]], "text-font": ["Open Sans Semibold"], "text-size": 11, "text-offset": [0, 1.35], "text-anchor": "top", "text-optional": true, "text-max-width": 12,
        }, paint: { "text-color": T.text, "text-halo-color": T.halo, "text-halo-width": 1.4 } }, "z-point");
      } else if (L.geom === "line") {
        const w = LINE_W[id] || [5, 1, 10, 2.5, 14, 5];
        // Canals: width scales with the channel class (main canal widest, wah narrowest).
        const cls = (v) => ["match", ["get", "canalClass"], "Main Canal", v * 1.6, "Branch Canal", v * 1.15, "Distributary", v * 0.8, "Minor", v * 0.6, "Wah", v * 0.65, v * 0.55];
        const width = ["interpolate", ["linear"], ["zoom"], ...w.flatMap((v, i) => (i % 2 === 0 ? [v] : [L.styleBy === "canalClass" ? cls(v) : v]))];
        let color = L.color;
        if (L.styleBy === "condition") color = ["match", ["get", "condition"], ...Object.entries(ROAD_CONDITION_COLOR).flat(), L.color];
        if (L.styleBy === "lineColor") color = ["coalesce", ["get", "lineColor"], L.color];
        if (L.styleBy === "canalClass") color = ["match", ["get", "canalClass"], ...Object.entries(CANAL_CLASS_COLOR).flat(), L.color];
        const op = id === "wl-dolphin" ? 0.45 : 0.92;
        map.addLayer({ id: `${id}__l`, type: "line", source: `src-${id}`, filter: ["!", IS_DASHED], layout: { visibility: "none", "line-cap": "round", "line-join": "round" }, paint: { "line-color": color, "line-width": width, "line-opacity": op } }, "z-line");
        map.addLayer({ id: `${id}__d`, type: "line", source: `src-${id}`, filter: IS_DASHED, layout: { visibility: "none", "line-join": "round" }, paint: { "line-color": color, "line-width": width, "line-opacity": op, "line-dasharray": [2, 1.4] } }, "z-line");
      } else {
        map.addLayer({ id: `${id}__f`, type: "fill", source: `src-${id}`, layout: { visibility: "none" }, paint: { "fill-color": L.color, "fill-opacity": id === "wl-protected" ? 0.2 : id === "irr-command" ? 0.22 : id === "irr-lakes" ? 0.5 : 0.34 } }, "z-poly");
        map.addLayer({ id: `${id}__o`, type: "line", source: `src-${id}`, layout: { visibility: "none" }, paint: { "line-color": L.color, "line-width": 1.3, "line-opacity": 0.95 } }, "z-poly");
      }
    })().catch((err) => {
      // The map can be torn down while icons are still being drawn (page change); ignore.
      if (mapRef.current === map) console.warn(`Layer ${id} could not be added`, err);
    });
    added.current.set(id, p);
    return p;
  }

  // visibility + district filter
  useEffect(() => {
    if (!ready) return;
    const map = mapRef.current;
    let cancelled = false;
    Promise.all([...active].map(ensureLayer)).then(() => {
      if (cancelled) return;
      for (const [id] of added.current) {
        const L = LAYER_BY_ID[id];
        const vis = active.has(id) ? "visible" : "none";
        let df = null;
        if (focusDistrict) df = L.geom === "line" ? ["in", focusDistrict, ["coalesce", ["get", "districts"], ""]] : ["==", ["get", "district"], focusDistrict];
        // sub-layer filters (e.g. only Kotri barrage canals)
        const hid = hiddenIds(data.layers[id].features, L, filters?.[id]);
        if (hid.length) {
          const ff = ["match", ["get", "id"], hid, false, true];
          df = df ? ["all", df, ff] : ff;
        }
        for (const sid of styleIdsFor(L)) {
          if (!map.getLayer(sid)) continue;
          map.setLayoutProperty(sid, "visibility", vis);
          if (L.geom === "line") map.setFilter(sid, df ? ["all", sid.endsWith("__d") ? IS_DASHED : ["!", IS_DASHED], df] : sid.endsWith("__d") ? IS_DASHED : ["!", IS_DASHED]);
          else map.setFilter(sid, df);
        }
      }
      setLayersVersion((v) => v + 1);
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, active, focusDistrict, filters]);

  // focus district: dim others + outline + fit
  useEffect(() => {
    if (!ready) return;
    const map = mapRef.current;
    map.setLayoutProperty("focus-dim", "visibility", focusDistrict ? "visible" : "none");
    map.setLayoutProperty("focus-line", "visibility", focusDistrict ? "visible" : "none");
    if (focusDistrict) {
      map.setFilter("focus-dim", ["!=", ["get", "id"], focusDistrict]);
      map.setFilter("focus-line", ["==", ["get", "id"], focusDistrict]);
      const f = data.districts.features.find((x) => x.properties.id === focusDistrict);
      if (f) { const b = bboxOf(f.geometry); map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: { top: 80, bottom: 40, left: 40, right: 40 }, duration: 900, maxZoom: 11 }); }
    }
  }, [ready, focusDistrict, data]);

  // basemap + theme
  useEffect(() => {
    if (!ready) return;
    const map = mapRef.current;
    for (const b of BASEMAPS) {
      map.setLayoutProperty(`bm-${b.id}`, "visibility", b.id === basemap ? "visible" : "none");
      if (b.ref) map.setLayoutProperty(`bm-${b.id}-ref`, "visibility", b.id === basemap ? "visible" : "none");
    }
    const T = THEME[theme] || THEME.light;
    const sat = basemap === "satellite";
    map.setPaintProperty("mask", "fill-color", sat ? "#000" : T.mask);
    map.setPaintProperty("mask", "fill-opacity", sat ? 0.45 : T.maskOp);
    map.setPaintProperty("focus-dim", "fill-color", sat ? "#000" : T.mask);
    map.setPaintProperty("district-line", "line-color", sat ? "#ffffff" : T.dline);
    map.setPaintProperty("tehsil-line", "line-color", sat ? "#dddddd" : T.tline);
    map.setPaintProperty("sindh-line", "line-color", sat ? "#f5d76e" : "#0b5d3b");
    const txt = sat ? "#ffffff" : T.text, halo = sat ? "rgba(0,0,0,0.85)" : T.halo;
    for (const sid of ["dlabels", ...[...added.current.keys()].map((id) => `${id}__i`)]) {
      if (!map.getLayer(sid)) continue;
      map.setPaintProperty(sid, "text-color", txt);
      map.setPaintProperty(sid, "text-halo-color", halo);
    }
  }, [ready, basemap, theme, layersVersion]);

  // selection + proximity buffer
  useEffect(() => {
    if (!ready) return;
    const map = mapRef.current;
    const f = selection?.feature;
    map.getSource("selection").setData(f ? { type: "FeatureCollection", features: [f] } : EMPTY);
    map.getSource("buffer").setData(f && nearbyKm ? circlePolygon(anchorOf(f.geometry), nearbyKm) : EMPTY);
  }, [ready, selection, nearbyKm]);

  // choropleth / 3D
  useEffect(() => {
    if (!ready) return;
    const map = mapRef.current;
    if (!choropleth) {
      map.setLayoutProperty("choro-fill", "visibility", "none");
      map.setLayoutProperty("choro-3d", "visibility", "none");
      map.getSource("districts").setData(data.districts);
      if (map.getPitch() > 0) map.easeTo({ pitch: 0, bearing: 0, duration: 700 });
      return;
    }
    const { values, breaks, colors } = choropleth;
    const fc = { ...data.districts, features: data.districts.features.map((f) => ({ ...f, properties: { ...f.properties, v: values[f.properties.id] ?? -1 } })) };
    map.getSource("districts").setData(fc);
    const step = ["step", ["get", "v"], colors[0], ...breaks.flatMap((b, i) => [b, colors[i + 1]])];
    const color = ["case", ["<", ["get", "v"], 0], "#bfc7c3", step];
    const max = Math.max(...Object.values(values).filter((x) => x != null)) || 1;
    map.setPaintProperty("choro-fill", "fill-color", color);
    map.setPaintProperty("choro-3d", "fill-extrusion-color", color);
    map.setPaintProperty("choro-3d", "fill-extrusion-height", ["*", ["/", ["max", ["get", "v"], 0], max], 90000]);
    map.setLayoutProperty("choro-fill", "visibility", extrude ? "none" : "visible");
    map.setLayoutProperty("choro-3d", "visibility", extrude ? "visible" : "none");
    if (extrude && map.getPitch() < 30) {
      map.easeTo({ pitch: 52, bearing: -12, duration: 900 });
      map.once("idle", () => { if (map.getPitch() < 30) map.jumpTo({ pitch: 52, bearing: -12 }); });
    }
    if (!extrude && map.getPitch() > 0) map.easeTo({ pitch: 0, bearing: 0, duration: 700 });
  }, [ready, choropleth, extrude, data]);

  // heatmap of all visible point layers
  useEffect(() => {
    if (!ready) return;
    const map = mapRef.current;
    map.setLayoutProperty("heat", "visibility", heatmap ? "visible" : "none");
    if (!heatmap) {
      map.getSource("heat").setData(EMPTY);
      return;
    }
    const feats = [];
    for (const id of active) {
      if (LAYER_BY_ID[id].geom !== "point") continue;
      const L = LAYER_BY_ID[id];
      for (const f of data.layers[id].features) if ((!focusDistrict || f.properties.district === focusDistrict) && !isHidden(f.properties, L, filters?.[id])) feats.push(f);
    }
    map.getSource("heat").setData({ type: "FeatureCollection", features: feats });
  }, [ready, heatmap, active, focusDistrict, data, filters]);

  // camera requests
  useEffect(() => {
    if (!ready || !flyTo) return;
    const map = mapRef.current;
    if (flyTo.bbox) map.fitBounds([[flyTo.bbox[0], flyTo.bbox[1]], [flyTo.bbox[2], flyTo.bbox[3]]], { padding: 80, duration: 900, maxZoom: flyTo.maxZoom || 14 });
    else if (flyTo.center) map.flyTo({ center: flyTo.center, zoom: flyTo.zoom || 13, duration: 1100, essential: true });
    else if (flyTo.home) map.fitBounds(SINDH_BOUNDS, { padding: { top: 70, bottom: 30, left: 30, right: 30 }, duration: 900, pitch: 0, bearing: 0 });
  }, [ready, flyTo]);

  return <div ref={el} className="map-canvas" aria-label="Sindh integrated GIS map" />;
}

function escapeHTML(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export { DISTRICT_BY_ID };
