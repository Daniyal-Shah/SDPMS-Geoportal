# SDPMS GeoPortal: Integrated Provincial GIS & Departmental Dashboard

**Planning & Development Department, Government of Sindh**

This is a demonstration prototype. It brings the ADP schemes from SDPMS (Sindh Development Portfolio Management System) together with infrastructure and service data from line departments, shown on one map and in executive dashboards.

> ⚠️ **All data is synthetic (dummy) and is for demonstration only.** Facility names, locations and figures are generated. Well-known landmarks such as barrages, universities, heritage sites and BRT lines use approximate real locations, but their attribute values are also dummy.

---

## Run it

```bash
npm install
npm run dev          # opens on http://localhost:5173
```

Production build (static files you can host on any web server or IIS):

```bash
npm run build        # output in dist/
npm run preview      # serve the build locally
```

An internet connection is needed for the basemap tiles (Esri / OpenStreetMap) and map label fonts. Everything else is served locally.

## What's inside

| Screen | What it shows |
|---|---|
| **Executive Overview** | KPIs, ADP trend (allocation, releases, expenditure), portfolio status, district choropleth, allocation by department, auto-generated key messages, service coverage by division |
| **GIS Atlas** | 25 departments and 76 data layers, each switchable on or off. Thematic presets, search, district focus, choropleths for 26 indicators (with 3D columns), heatmap, 5 basemaps, legend. Click any feature to see details, linked ADP schemes, and what else is within 2, 5 or 10 km (useful for checking duplicate schemes or service gaps) |
| **Departments** | One dashboard per department: records, functional status, headline metrics, records by district and layer, a searchable table with CSV export |
| **Districts** | District profile: population, ADP portfolio, assets by department, comparison against the Sindh average with rank |
| **Development Portfolio** | ADP 2026-27 scheme register with filters, a physical vs financial progress scatter (M&E red flags), and allocation by district |
| **Data Integration** | Readiness matrix for all 87 departments and bodies (data type, phase), target architecture, and the minimum data standard |

Departments with map layers: P&D (ADP schemes), Health, School Education, College Education, Universities & Boards, STEVTA, Population Welfare, Sports, Works & Services, Transport, SMTA (BRT), Local Government, Science & IT, Irrigation, PHE&RD, Energy, Agriculture, Livestock & Fisheries, Food, Forest, Wildlife, Culture & Tourism, Police, Home, Rehabilitation/PDMA.

## Plugging in real department data

Each map layer is one GeoJSON file, so replacing dummy data with real data needs no code change:

1. Get the department's data as a **GeoJSON FeatureCollection in WGS84** (lat/long), following the minimum data standard on the *Data Integration* screen. Each feature should have an `id`, `name`, `district` (the ids in `src/data/districts.js`) and `status`.
2. Replace `public/data/layers/<layer-id>.json`. Layer ids are listed in `src/config/catalog.js`.
3. To add a new department or layer, add an entry to `DEPARTMENTS` in `src/config/catalog.js` and drop in its file.
4. District-level statistics that can't be mapped as points (literacy, crop area, flood damage and so on) go in `public/data/aggregates/district-indicators.json` and appear automatically as choropleth options.
5. To link an ADP scheme to a departmental asset, set `linkedAsset` (the asset's `id`) on the scheme record.

In production these files would come from the SDPMS data hub (PostGIS) through an API instead of static files.

To regenerate the demo data: `npm run generate:data` (seeded, so the output is always the same).

## Project layout

```
public/data/boundaries/   Sindh, 30 districts, 126 talukas (GeoJSON)
public/data/layers/       one GeoJSON per departmental layer (demo data)
public/data/aggregates/   district indicators, ADP trend
scripts/                  demo-data generator
src/config/catalog.js     departments, layers, presets  <- main configuration
src/config/allDepartments.js  readiness matrix (87 departments)
src/components/MapView.jsx    MapLibre GL map engine
src/pages/                the six screens
```

## Notes before official use

- **Boundaries:** built from geoBoundaries (public domain) 2017 tehsil boundaries, merged into the current 30 districts. Karachi's seven districts are approximated from the old town boundaries. Before any official release, replace them with **Survey of Pakistan / Sindh Bureau of Statistics** boundaries. The international border and Sir Creek alignment must follow the official map of Pakistan.
- **Basemaps:** Esri canvas, imagery and topo tiles and OpenStreetMap tiles are used for the demo. For production, use a licensed or self-hosted tile service.
- **Logo:** `public/emblem.svg` is a placeholder. Replace it with the official Government of Sindh emblem.
- **Population:** rounded approximations of Census 2023, used only for per-capita indicators.
