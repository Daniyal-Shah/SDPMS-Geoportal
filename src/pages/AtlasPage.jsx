import { useEffect, useMemo, useState } from "react";
import { Search, Home, Flame, Box, PanelLeftClose, PanelLeftOpen, MapPinned, X, Layers2, Palette } from "lucide-react";
import MapView, { BASEMAPS } from "../components/MapView";
import LayerPanel from "../components/LayerPanel";
import Legend from "../components/Legend";
import FeatureDrawer, { DistrictDrawer } from "../components/FeatureDrawer";
import Icon from "../components/Icon";
import { LAYER_BY_ID } from "../config/catalog";
import { DISTRICTS, DIVISIONS, DISTRICT_BY_ID } from "../data/districts";
import { classBreaks, SEQ_BLUE, SEQ_ORANGE, searchFeatures } from "../lib/data";
import { anchorOf } from "../lib/geo";
import { fmtInt } from "../lib/format";
import { hasActiveFilter, visibleFeatureCount } from "../lib/facets";

export default function AtlasPage({ data, theme, atlas, setAtlas, openDistrictProfile }) {
  const { active, focusDistrict, selected, flyTo, filters = {} } = atlas;
  const [basemap, setBasemap] = useState(theme === "dark" ? "dark" : "light");
  const [indKey, setIndKey] = useState("");
  const [extrude, setExtrude] = useState(false);
  const [heatmap, setHeatmap] = useState(false);
  const [nearbyKm, setNearbyKm] = useState(5);
  const [panel, setPanel] = useState(true);
  const [q, setQ] = useState("");
  const [hl, setHl] = useState(0);

  useEffect(() => {
    setBasemap((b) => (b === "light" || b === "dark" ? (theme === "dark" ? "dark" : "light") : b));
  }, [theme]);

  const patch = (p) => setAtlas((a) => ({ ...a, ...p }));
  const setActive = (s) => patch({ active: s });
  const selFeature = selected?.featureId ? data.featureById.get(selected.featureId) : null;

  const selectFeature = (id, fly = true) => {
    const hit = data.featureById.get(id);
    if (!hit) return;
    const n = new Set(active);
    n.add(hit.layerId);
    const c = anchorOf(hit.feature.geometry);
    patch({ active: n, selected: { featureId: id }, ...(fly ? { flyTo: { center: c, zoom: hit.feature.geometry.type === "Point" ? 12.5 : 10, n: Date.now() } } : {}) });
  };

  const choropleth = useMemo(() => {
    if (!indKey) return null;
    const ind = data.indicatorList.find((i) => i.key === indKey);
    const breaks = classBreaks(ind.values);
    return { ind, values: ind.values, breaks, colors: ind.higherIsWorse ? SEQ_ORANGE : SEQ_BLUE };
  }, [indKey, data]);

  const results = useMemo(() => searchFeatures(data, q), [data, q]);
  const choose = (r) => {
    setQ("");
    if (r.type === "district") patch({ focusDistrict: r.id, selected: { district: r.id } });
    else selectFeature(r.id);
  };

  const visibleCount = [...active].reduce((a, id) => a + (hasActiveFilter(filters[id])
    ? visibleFeatureCount(data.layers[id].features, LAYER_BY_ID[id], filters[id], focusDistrict)
    : focusDistrict ? data.countsByLayerDistrict[id][focusDistrict] || 0 : data.layers[id].features.length), 0);
  const groups = [...new Set(data.indicatorList.map((i) => i.group))];

  return (
    <div className="atlas">
      <LayerPanel data={data} active={active} setActive={setActive} focusDistrict={focusDistrict} collapsed={!panel} filters={filters} setFilters={(f) => patch({ filters: f })} />
      <div className="map-wrap">
        <MapView
          data={data} active={active} filters={filters} basemap={basemap} theme={theme} focusDistrict={focusDistrict}
          selection={selFeature} nearbyKm={selFeature ? nearbyKm : 0} choropleth={choropleth} extrude={extrude} heatmap={heatmap} flyTo={flyTo}
          onSelect={(s) => patch({ selected: s })}
        />
        <div className="map-toolbar">
          <div className="tb-group">
            <button className="tb-btn" onClick={() => setPanel(!panel)} title={panel ? "Hide layer panel" : "Show layer panel"}>{panel ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}</button>
            <div className="search-box">
              <Search size={15} className="s-icon" />
              <input
                placeholder="Search facility, scheme, district..." value={q} onChange={(e) => { setQ(e.target.value); setHl(0); }}
                onKeyDown={(e) => {
                  if (e.key === "ArrowDown") setHl((h) => Math.min(h + 1, results.length - 1));
                  if (e.key === "ArrowUp") setHl((h) => Math.max(h - 1, 0));
                  if (e.key === "Enter" && results[hl]) choose(results[hl]);
                  if (e.key === "Escape") setQ("");
                }}
              />
              {q.length >= 2 && (
                <div className="search-results">
                  {results.length === 0 && <div className="muted small" style={{ padding: 10 }}>No matches</div>}
                  {results.map((r, i) => (
                    <button key={r.type + r.id} className={i === hl ? "hl" : ""} onMouseEnter={() => setHl(i)} onClick={() => choose(r)}>
                      {r.type === "district" ? <span className="lg-swatch" style={{ background: "var(--gold)" }}><MapPinned size={10} /></span> : <span className="lg-swatch" style={{ background: LAYER_BY_ID[r.layerId].color }}><Icon name={LAYER_BY_ID[r.layerId].icon} size={10} /></span>}
                      <span style={{ minWidth: 0 }}><div className="r-name">{r.name}</div><div className="r-sub">{r.sub}</div></span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="tb-group">
            <MapPinned size={15} className="muted" style={{ marginLeft: 6 }} />
            <select className="select" value={focusDistrict || ""} onChange={(e) => patch({ focusDistrict: e.target.value || null, selected: e.target.value ? { district: e.target.value } : null, ...(e.target.value ? {} : { flyTo: { home: true, n: Date.now() } }) })} aria-label="Focus district">
              <option value="">All Sindh (30 districts)</option>
              {DIVISIONS.map((dv) => (
                <optgroup key={dv.id} label={`${dv.name} Division`}>
                  {DISTRICTS.filter((d) => d.division === dv.id).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </optgroup>
              ))}
            </select>
            {focusDistrict && <button className="tb-btn" onClick={() => patch({ focusDistrict: null, selected: null, flyTo: { home: true, n: Date.now() } })} title="Clear district focus"><X size={14} /></button>}
          </div>
          <div className="tb-group">
            <Palette size={15} className="muted" style={{ marginLeft: 6 }} title="Colour districts by indicator" />
            <select className="select" value={indKey} onChange={(e) => setIndKey(e.target.value)} aria-label="District indicator">
              <option value="">Colour districts by indicator…</option>
              {groups.map((g) => (
                <optgroup key={g} label={g}>
                  {data.indicatorList.filter((i) => i.group === g).map((i) => <option key={i.key} value={i.key}>{i.label}</option>)}
                </optgroup>
              ))}
            </select>
            <button className={`tb-btn ${extrude ? "on" : ""}`} disabled={!indKey} onClick={() => setExtrude(!extrude)} title="Show the indicator as 3D columns" style={{ opacity: indKey ? 1 : 0.5 }}><Box size={14} /> 3D</button>
          </div>
          <div className="tb-group">
            <button className={`tb-btn ${heatmap ? "on" : ""}`} onClick={() => setHeatmap(!heatmap)} title="Density heatmap of visible point layers"><Flame size={14} /> Heatmap</button>
            <button className="tb-btn" onClick={() => patch({ flyTo: { home: true, n: Date.now() } })} title="Zoom to Sindh"><Home size={14} /></button>
          </div>
          <div className="tb-group" style={{ marginLeft: "auto" }}>
            <Layers2 size={15} className="muted" style={{ marginLeft: 6 }} />
            <select className="select" value={basemap} onChange={(e) => setBasemap(e.target.value)} aria-label="Basemap">
              {BASEMAPS.map((b) => <option key={b.id} value={b.id}>{b.name} basemap</option>)}
            </select>
          </div>
        </div>
        <Legend data={data} active={active} choropleth={choropleth} filters={filters} />
        <div className="map-status">
          <span><b>{fmtInt(visibleCount)}</b> features</span>
          <span><b>{active.size}</b> layers</span>
          <span>{focusDistrict ? <>Focus: <b>{DISTRICT_BY_ID[focusDistrict].name}</b></> : <b>Province-wide</b>}</span>
        </div>
      </div>
      {selFeature && (
        <FeatureDrawer
          key={selected.featureId}
          data={data} selection={selFeature} nearbyKm={nearbyKm} setNearbyKm={setNearbyKm}
          onClose={() => patch({ selected: null })}
          onSelectFeature={(id) => selectFeature(id)}
          onShowLayers={(ids) => setActive(new Set([...active, ...ids]))}
          onZoom={(f) => patch({ flyTo: { ...f, n: Date.now() } })}
        />
      )}
      {selected?.district && !selFeature && (
        <DistrictDrawer
          data={data} districtId={selected.district}
          onClose={() => patch({ selected: null })}
          onFocus={() => patch({ focusDistrict: selected.district })}
          onOpenProfile={() => openDistrictProfile(selected.district)}
        />
      )}
    </div>
  );
}
