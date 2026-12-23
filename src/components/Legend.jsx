import { hasActiveFilter, visibleFeatureCount } from "../lib/facets";
import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { LAYER_BY_ID, DEPT_BY_ID, SCHEME_STATUS_COLOR, ROAD_CONDITION_COLOR, CANAL_CLASS_COLOR } from "../config/catalog";
import { fmtInt } from "../lib/format";
import Icon from "./Icon";

export function fmtIndicator(ind, v) {
  if (v == null || Number.isNaN(v)) return "n/a";
  if (ind.fmt === "pct") return `${v.toFixed(0)}%`;
  if (ind.fmt === "rsm") return v >= 1000 ? `Rs ${(v / 1000).toFixed(1)} bn` : `Rs ${Math.round(v)} M`;
  if (ind.fmt === "1") return v.toFixed(1);
  if (ind.fmt === "compact") return v >= 1e6 ? `${(v / 1e6).toFixed(2)} M` : fmtInt(v);
  return fmtInt(v);
}

export default function Legend({ data, active, choropleth, filters = {} }) {
  const [min, setMin] = useState(false);
  const ids = [...active];
  if (!ids.length && !choropleth) return null;
  return (
    <div className="legend">
      <h4>
        Legend
        <button className="btn sm ghost" style={{ padding: 2 }} onClick={() => setMin(!min)} aria-label="Toggle legend">{min ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</button>
      </h4>
      {!min && (
        <>
          {choropleth && (
            <div style={{ marginBottom: 10 }}>
              <div style={{ fontWeight: 700 }}>{choropleth.ind.label}</div>
              <div className="muted" style={{ fontSize: 11 }}>{choropleth.ind.unit} · Source: {choropleth.ind.dept}{choropleth.ind.aggregate ? " (district statistics)" : ""}</div>
              <div className="choro-scale">
                {choropleth.colors.slice(0, choropleth.breaks.length + 1).map((c, i) => (
                  <div key={i}>
                    <i style={{ background: c }} />
                    <span>{i === 0 ? `< ${fmtIndicator(choropleth.ind, choropleth.breaks[0])}` : `≥ ${fmtIndicator(choropleth.ind, choropleth.breaks[i - 1])}`}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {ids.map((id) => {
            const L = LAYER_BY_ID[id];
            const D = DEPT_BY_ID[L.dept];
            return (
              <div key={id}>
                <div className="lg-row">
                  {L.geom === "point" && <span className="lg-swatch" style={{ background: L.styleBy === "status" ? Object.values(L.statusColors || SCHEME_STATUS_COLOR)[0] : L.color }}><Icon name={L.icon} size={10} strokeWidth={2.6} /></span>}
                  {L.geom === "line" && <span className="lg-line" style={{ background: L.styleBy === "condition" ? "linear-gradient(90deg,#0ca30c,#eda100,#d03b3b)" : L.styleBy === "canalClass" ? "linear-gradient(90deg,#0b4a85,#63a6ee)" : L.color }} />}
                  {L.geom === "polygon" && <span className="lg-poly" style={{ background: L.color + "55", borderColor: L.color }} />}
                  <span className="nm" title={`${D.short}: ${L.name}`}>{L.name}</span>
                  <span className="muted">{hasActiveFilter(filters[id]) ? `${fmtInt(visibleFeatureCount(data.layers[id].features, LAYER_BY_ID[id], filters[id]))} of ${fmtInt(data.layers[id].features.length)}` : fmtInt(data.layers[id].features.length)}</span>
                </div>
                {L.styleBy === "status" && (
                  <div className="lg-sub">{Object.entries(L.statusColors || SCHEME_STATUS_COLOR).map(([s, c]) => <span key={s} className="status"><span className="dot" style={{ background: c }} />{s}</span>)}</div>
                )}
                {L.styleBy === "canalClass" && (
                  <div className="lg-sub">{Object.entries(CANAL_CLASS_COLOR).filter(([k]) => data.layers[id].features.some((f) => f.properties.canalClass === k)).map(([s, c]) => <span key={s} className="status"><span className="dot" style={{ background: c }} />{s}</span>)}</div>
                )}
                {L.styleBy === "condition" && (
                  <div className="lg-sub">{Object.entries(ROAD_CONDITION_COLOR).map(([s, c]) => <span key={s} className="status"><span className="dot" style={{ background: c }} />{s === "Under Construction" ? "Under constr. (dashed)" : s}</span>)}</div>
                )}
                {L.styleBy === "lineColor" && (
                  <div className="lg-sub">{data.layers[id].features.map((f) => <span key={f.properties.id} className="status"><span className="dot" style={{ background: f.properties.lineColor }} />{f.properties.name.replace(" BRT", "").replace("Karachi Circular Railway", "KCR")}</span>)}</div>
                )}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
