import { useMemo, useRef, useState } from "react";
import { DISTRICT_BY_ID } from "../data/districts";
import { classBreaks, SEQ_BLUE, SEQ_ORANGE } from "../lib/data";
import { fmtIndicator } from "./Legend";
import Icon from "./Icon";

/** Recharts tooltip body in the app's style. */
export function Tip({ active, payload, label, fmt = (v) => v, labelFmt }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tip">
      <div className="t">{labelFmt ? labelFmt(label, payload) : label}</div>
      {payload.map((p) => (
        <div className="r" key={p.dataKey}>
          <span className="sw" style={{ background: p.color || p.fill }} />
          <span>{p.name}</span>
          <b>{fmt(p.value, p)}</b>
        </div>
      ))}
    </div>
  );
}

export function KPI({ icon, label, value, sub, color = "var(--brand-2)", tone }) {
  return (
    <div className="card kpi">
      <div className="k-icon" style={{ background: `color-mix(in srgb, ${color} 14%, transparent)`, color }}>
        <Icon name={icon} size={19} />
      </div>
      <div style={{ minWidth: 0 }}>
        <div className="k-label">{label}</div>
        <div className="k-value" style={tone ? { color: tone } : undefined}>{value}</div>
        {sub && <div className="k-sub">{sub}</div>}
      </div>
    </div>
  );
}

export function Card({ title, sub, right, children, className = "", bodyStyle }) {
  return (
    <section className={`card ${className}`}>
      {(title || right) && (
        <div className="card-h">
          <div>
            <h3>{title}</h3>
            {sub && <div className="sub">{sub}</div>}
          </div>
          {right}
        </div>
      )}
      <div className="card-b" style={bodyStyle}>{children}</div>
    </section>
  );
}

/** Ranked horizontal bars (HTML) with hover tooltip and value labels. */
export function RankBars({ rows, fmt = (v) => v, max, onClick, labelWidth = 150, height = 22 }) {
  const [hover, setHover] = useState(null);
  const m = max ?? Math.max(...rows.map((r) => r.value), 1);
  return (
    <div role="list">
      {rows.map((r, i) => (
        <div
          key={r.key}
          role="listitem"
          onMouseEnter={() => setHover(i)}
          onMouseLeave={() => setHover(null)}
          onClick={onClick ? () => onClick(r) : undefined}
          title={r.tip || `${r.label}: ${fmt(r.value)}`}
          style={{ display: "flex", alignItems: "center", gap: 10, height, cursor: onClick ? "pointer" : "default", opacity: hover == null || hover === i ? 1 : 0.55, transition: "opacity .12s" }}
        >
          <span style={{ width: labelWidth, flex: "none", fontSize: 12.5, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 6 }}>
            {r.icon && <span className="lg-swatch" style={{ background: r.color, width: 16, height: 16, border: 0 }}><Icon name={r.icon} size={9} /></span>}
            {r.label}
          </span>
          <div style={{ flex: 1, height: height - 9, position: "relative" }}>
            <div style={{ width: `${Math.max(0.5, (r.value / m) * 100)}%`, height: "100%", background: r.color || "var(--series-1)", borderRadius: "0 4px 4px 0" }} />
          </div>
          <span style={{ width: 86, textAlign: "right", fontSize: 12.5, fontWeight: 700, flex: "none" }}>{fmt(r.value)}</span>
        </div>
      ))}
    </div>
  );
}

/** Lightweight SVG choropleth of the 30 districts (no basemap; used in dashboards). */
export function DistrictMap({ data, indicator, selected, onSelect, height = 420 }) {
  const wrap = useRef(null);
  const [tip, setTip] = useState(null);
  const { paths, vb } = useMemo(() => {
    const lat0 = 26 * (Math.PI / 180);
    const k = Math.cos(lat0);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const proj = ([x, y]) => [x * k * 100, -y * 100];
    const out = data.districts.features.map((f) => {
      const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
      const d = polys.map((poly) => poly.map((ring) => ring.map((c, i) => {
        const [X, Y] = proj(c);
        if (X < minX) minX = X; if (X > maxX) maxX = X; if (Y < minY) minY = Y; if (Y > maxY) maxY = Y;
        return `${i ? "L" : "M"}${X.toFixed(2)},${Y.toFixed(2)}`;
      }).join("") + "Z").join("")).join("");
      return { id: f.properties.id, d };
    });
    return { paths: out, vb: `${minX - 4} ${minY - 4} ${maxX - minX + 8} ${maxY - minY + 8}` };
  }, [data]);
  const breaks = useMemo(() => classBreaks(indicator.values), [indicator]);
  const colors = indicator.higherIsWorse ? SEQ_ORANGE : SEQ_BLUE;
  const colorOf = (v) => {
    if (v == null) return "var(--surface-3)";
    let i = 0;
    while (i < breaks.length && v >= breaks[i]) i++;
    return colors[i];
  };
  return (
    <div ref={wrap} style={{ position: "relative" }}>
      <svg className="svgmap" viewBox={vb} style={{ width: "100%", height, display: "block" }} role="img" aria-label={`Map of Sindh districts coloured by ${indicator.label}`}>
        {paths.map((p) => (
          <path
            key={p.id}
            className={`d ${selected === p.id ? "sel" : ""}`}
            d={p.d}
            fill={colorOf(indicator.values[p.id])}
            onClick={() => onSelect?.(p.id)}
            onMouseMove={(e) => {
              const r = wrap.current.getBoundingClientRect();
              setTip({ x: e.clientX - r.left + 12, y: e.clientY - r.top + 12, id: p.id });
            }}
            onMouseLeave={() => setTip(null)}
          />
        ))}
      </svg>
      {tip && (
        <div className="svg-tip" style={{ left: Math.min(tip.x, (wrap.current?.clientWidth || 300) - 180), top: tip.y }}>
          <b>{DISTRICT_BY_ID[tip.id].name}</b>
          <div className="muted">{indicator.label}: <b style={{ color: "var(--text)" }}>{fmtIndicator(indicator, indicator.values[tip.id])}</b></div>
        </div>
      )}
      <div className="choro-scale" style={{ maxWidth: 360 }}>
        {colors.slice(0, breaks.length + 1).map((c, i) => (
          <div key={i}>
            <i style={{ background: c }} />
            <span>{i === 0 ? `< ${fmtIndicator(indicator, breaks[0])}` : `≥ ${fmtIndicator(indicator, breaks[i - 1])}`}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Single segmented bar for part-to-whole with legend. */
export function SegBar({ parts }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  return (
    <div>
      <div className="segbar">
        {parts.map((p) => <div key={p.label} title={`${p.label}: ${p.value}`} style={{ width: `${(p.value / total) * 100}%`, background: p.color }} />)}
      </div>
      <div className="legend-inline" style={{ marginTop: 8 }}>
        {parts.map((p) => <span key={p.label}><i style={{ background: p.color }} />{p.label} <b style={{ color: "var(--text)" }}>{p.display ?? p.value}</b></span>)}
      </div>
    </div>
  );
}
