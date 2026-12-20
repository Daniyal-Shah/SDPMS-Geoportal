import { useMemo } from "react";
import { X, Camera, MapPin, ExternalLink, Crosshair, Link2, Radar, Layers } from "lucide-react";
import { LAYER_BY_ID, DEPT_BY_ID, DEPARTMENTS, SCHEME_STATUS_COLOR } from "../config/catalog";
import { DISTRICT_BY_ID, DIVISION_BY_ID } from "../data/districts";
import { HIDDEN, fieldLabel, fieldValue } from "../config/fields";
import { fmtInt, fmtRsM, fmtCompact } from "../lib/format";
import { anchorOf, within, bboxOf } from "../lib/geo";
import { statusTone, TONE_COLOR } from "../lib/data";
import Icon from "./Icon";

export function StatusBadge({ value }) {
  if (!value) return null;
  const c = SCHEME_STATUS_COLOR[value] || TONE_COLOR[statusTone(value)];
  return <span className="status"><span className="dot" style={{ background: c }} />{value}</span>;
}

function Progress({ label, value, color }) {
  return (
    <div className="progress">
      <div className="pl"><span>{label}</span><span>{value}%</span></div>
      <div className="pb"><i style={{ width: `${Math.min(100, value)}%`, background: color }} /></div>
    </div>
  );
}

function Photos({ color, count, label }) {
  const n = Math.max(0, Math.min(3, count ?? 3));
  return (
    <div className="photos">
      {[0, 1, 2].map((i) => (
        <div key={i} className="photo" style={{ background: i < n ? `linear-gradient(135deg, ${color}, ${color}99 60%, #00000055)` : "var(--surface-3)", color: i < n ? "#fff" : "var(--text-3)" }}>
          <Camera size={20} />
          <span>{i < n ? `${label} ${i + 1}` : "No photo"}</span>
        </div>
      ))}
    </div>
  );
}

export default function FeatureDrawer({ data, selection, nearbyKm, setNearbyKm, onClose, onSelectFeature, onShowLayers, onZoom }) {
  const { layerId, feature } = selection;
  const L = LAYER_BY_ID[layerId];
  const D = DEPT_BY_ID[L.dept];
  const p = feature.properties;
  const isScheme = layerId === "adp-schemes";
  const center = anchorOf(feature.geometry);

  const nearby = useMemo(() => (nearbyKm ? within(data.pointIndex, center, nearbyKm).filter((x) => x.id !== p.id) : []), [data, center[0], center[1], nearbyKm, p.id]);
  const nearbyByDept = useMemo(() => {
    const m = {};
    for (const it of nearby) m[it.dept] = (m[it.dept] || 0) + 1;
    return DEPARTMENTS.filter((d) => m[d.id]).map((d) => ({ d, n: m[d.id] })).sort((a, b) => b.n - a.n);
  }, [nearby]);
  const nearbyLayers = [...new Set(nearby.map((x) => x.layerId))];
  const linkedSchemes = data.schemesByAsset.get(p.id) || [];
  const linkedAsset = isScheme && p.linkedAsset ? data.featureById.get(p.linkedAsset) : null;
  const attrs = Object.entries(p).filter(([k]) => !HIDDEN.has(k) && !(isScheme && ["status", "physicalPct", "financialPct", "costM", "allocationM", "releasedM", "expenditureM", "cumExpenditureM", "linkedAssetName"].includes(k)));
  const statusColor = isScheme ? SCHEME_STATUS_COLOR[p.status] : D.color;

  return (
    <aside className="drawer" aria-label="Feature details">
      <div className="drawer-h">
        <div className="band" style={{ background: statusColor }} />
        <button className="btn sm ghost close" onClick={onClose} aria-label="Close details"><X size={16} /></button>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
          <span className="chip"><span className="dot" style={{ background: D.color }} />{D.short}</span>
          <span className="chip"><Icon name={L.icon} size={12} /> {L.name}</span>
          {L.real && <span className="chip chip-real" title={D.source}><Icon name="BadgeCheck" size={12} /> Real data</span>}
        </div>
        <h2>{p.name}</h2>
        <div className="muted small" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <span><MapPin size={12} style={{ verticalAlign: -1 }} /> {p.tehsil ? `${p.tehsil}, ` : ""}{DISTRICT_BY_ID[p.district]?.name || "Multiple districts"}</span>
          {(p.status || p.condition) && <StatusBadge value={p.status || p.condition} />}
        </div>
      </div>
      <div className="drawer-b">
        {isScheme && (
          <>
            <Progress label="Physical progress" value={p.physicalPct} color={SCHEME_STATUS_COLOR[p.status]} />
            <Progress label="Financial progress (cumulative)" value={p.financialPct} color="var(--series-1)" />
            <div className="near-grid" style={{ marginTop: 10 }}>
              <div className="near-cell"><div><div className="muted">PC-I cost</div><b>{fmtRsM(p.costM)}</b></div></div>
              <div className="near-cell"><div><div className="muted">Allocation 2026-27</div><b>{fmtRsM(p.allocationM)}</b></div></div>
              <div className="near-cell"><div><div className="muted">Released (to date)</div><b>{fmtRsM(p.releasedM)}</b></div></div>
              <div className="near-cell"><div><div className="muted">Utilised 2026-27</div><b>{fmtRsM(p.expenditureM)}</b></div></div>
            </div>
            {linkedAsset && (
              <div className="drawer-sec">
                <h4><span><Link2 size={12} style={{ verticalAlign: -1 }} /> Linked departmental asset</span></h4>
                <div className="list-row" style={{ border: "1px solid var(--border)" }} onClick={() => onSelectFeature(p.linkedAsset)}>
                  <span className="lg-swatch" style={{ background: LAYER_BY_ID[linkedAsset.layerId].color }}><Icon name={LAYER_BY_ID[linkedAsset.layerId].icon} size={10} /></span>
                  <div className="lr-main"><div className="lr-name">{linkedAsset.feature.properties.name}</div><div className="lr-sub">{LAYER_BY_ID[linkedAsset.layerId].name} · {DEPT_BY_ID[LAYER_BY_ID[linkedAsset.layerId].dept].short}</div></div>
                  <StatusBadge value={linkedAsset.feature.properties.status || linkedAsset.feature.properties.condition} />
                </div>
              </div>
            )}
          </>
        )}
        <Photos color={statusColor} count={isScheme ? p.photos : L.real ? 0 : 3} label={isScheme ? "Site photo" : "Geo-tagged photo"} />
        <div className="kv">
          {attrs.map(([k, v]) => [<div key={k + "k"} className="k">{fieldLabel(k)}</div>, <div key={k + "v"} className="v">{fieldValue(k, v)}</div>])}
        </div>

        {!isScheme && (
          <div className="drawer-sec">
            <h4><span><Link2 size={12} style={{ verticalAlign: -1 }} /> ADP schemes on this asset</span><span>{linkedSchemes.length}</span></h4>
            {linkedSchemes.length === 0 && <div className="muted small">No ADP scheme is linked to this asset in SDPMS.</div>}
            {linkedSchemes.map((s) => (
              <div key={s.id} className="list-row" onClick={() => onSelectFeature(s.id)}>
                <span className="status"><span className="dot" style={{ background: SCHEME_STATUS_COLOR[s.status] }} /></span>
                <div className="lr-main"><div className="lr-name">{s.name}</div><div className="lr-sub">{s.id} · {fmtRsM(s.costM)} · {s.physicalPct}% physical · {s.status}</div></div>
              </div>
            ))}
          </div>
        )}

        <div className="drawer-sec">
          <h4>
            <span><Radar size={12} style={{ verticalAlign: -1 }} /> What else is nearby?</span>
            <span className="seg">
              {[0, 2, 5, 10].map((km) => <button key={km} className={nearbyKm === km ? "on" : ""} onClick={() => setNearbyKm(km)}>{km ? `${km} km` : "Off"}</button>)}
            </span>
          </h4>
          {nearbyKm > 0 && (
            <>
              <div className="muted small" style={{ marginBottom: 8 }}>
                {fmtInt(nearby.length)} records from {nearbyByDept.length} departments within {nearbyKm} km. Use this to check for duplicate schemes and gaps in services before approving a scheme.
              </div>
              <div className="near-grid">
                {nearbyByDept.slice(0, 10).map(({ d, n }) => (
                  <div key={d.id} className="near-cell"><span className="lg-swatch" style={{ background: d.color }}><Icon name={d.icon} size={10} /></span><div style={{ minWidth: 0 }}><b>{n}</b> <span className="muted">{d.short}</span></div></div>
                ))}
              </div>
              {nearby.length > 0 && <button className="btn sm" style={{ marginTop: 8 }} onClick={() => onShowLayers(nearbyLayers)}><Layers size={13} /> Show these layers on the map</button>}
              <div style={{ marginTop: 8 }}>
                {nearby.slice(0, 8).map((it) => (
                  <div key={it.id} className="list-row" onClick={() => onSelectFeature(it.id)}>
                    <span className="lg-swatch" style={{ background: LAYER_BY_ID[it.layerId].color }}><Icon name={LAYER_BY_ID[it.layerId].icon} size={10} /></span>
                    <div className="lr-main"><div className="lr-name">{it.name}</div><div className="lr-sub">{LAYER_BY_ID[it.layerId].name}</div></div>
                    <span className="muted small">{it.distKm.toFixed(1)} km</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div className="drawer-sec">
          <h4>Location</h4>
          <div className="mono muted">{center[1].toFixed(5)}° N, {center[0].toFixed(5)}° E (WGS84)</div>
          <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
            <button className="btn sm" onClick={() => onZoom(feature.geometry.type === "Point" ? { center, zoom: 14 } : { bbox: bboxOf(feature.geometry) })}><Crosshair size={13} /> Zoom to</button>
            <a className="btn sm" href={`https://www.google.com/maps?q=${center[1]},${center[0]}`} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Open in Google Maps</a>
          </div>
        </div>
      </div>
    </aside>
  );
}

export function DistrictDrawer({ data, districtId, onClose, onFocus, onOpenProfile }) {
  const d = DISTRICT_BY_ID[districtId];
  const area = data.areaById[districtId];
  const sch = data.schemes.filter((s) => s.district === districtId);
  const byDept = DEPARTMENTS.filter((x) => x.id !== "pnd").map((x) => ({ x, n: x.layers.reduce((a, l) => a + (data.countsByLayerDistrict[l.id][districtId] || 0), 0) })).sort((a, b) => b.n - a.n);
  const max = byDept[0]?.n || 1;
  const ind = data.indicators.values[districtId];
  return (
    <aside className="drawer" aria-label="District profile">
      <div className="drawer-h">
        <div className="band" style={{ background: "var(--gold)" }} />
        <button className="btn sm ghost close" onClick={onClose} aria-label="Close"><X size={16} /></button>
        <span className="chip" style={{ marginTop: 4 }}>{DIVISION_BY_ID[d.division].name} Division</span>
        <h2>{d.name} District</h2>
        <div className="muted small">Population {fmtCompact(d.population)} · {fmtInt(area)} km² · {fmtInt(d.population / area)} persons/km²</div>
      </div>
      <div className="drawer-b">
        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          <button className="btn sm primary" onClick={onFocus}><Crosshair size={13} /> Focus map on district</button>
          <button className="btn sm" onClick={onOpenProfile}>Full district profile</button>
        </div>
        <div className="near-grid">
          <div className="near-cell"><div><div className="muted">ADP schemes</div><b>{fmtInt(sch.length)}</b></div></div>
          <div className="near-cell"><div><div className="muted">Allocation 2026-27</div><b>{fmtRsM(sch.reduce((a, s) => a + s.allocationM, 0))}</b></div></div>
          <div className="near-cell"><div><div className="muted">Delayed schemes</div><b style={{ color: "var(--critical)" }}>{sch.filter((s) => s.status === "Delayed").length}</b></div></div>
          <div className="near-cell"><div><div className="muted">Literacy rate</div><b>{ind?.literacyPct}%</b></div></div>
        </div>
        <div className="drawer-sec">
          <h4>Mapped assets by department</h4>
          {byDept.slice(0, 14).map(({ x, n }) => (
            <div key={x.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "3px 0", fontSize: 12.5 }}>
              <span className="lg-swatch" style={{ background: x.color, width: 16, height: 16 }}><Icon name={x.icon} size={9} /></span>
              <span style={{ width: 130, flex: "none", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.short}</span>
              <div className="bar-mini" style={{ flex: 1 }}><i style={{ width: `${(n / max) * 100}%`, background: x.color }} /></div>
              <b style={{ width: 40, textAlign: "right" }}>{fmtInt(n)}</b>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
