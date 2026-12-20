import { useMemo, useState } from "react";
import { Check, Minus, ChevronRight, ChevronDown, Search, X, Dot, Spline, Square } from "lucide-react";
import { DEPARTMENTS, SECTORS, PRESETS } from "../config/catalog";
import { fmtInt } from "../lib/format";
import Icon from "./Icon";

const GEOM_ICON = { point: Dot, line: Spline, polygon: Square };

export default function LayerPanel({ data, active, setActive, focusDistrict, collapsed }) {
  const [open, setOpen] = useState(() => new Set(["pnd", "health"]));
  const [q, setQ] = useState("");

  const count = (lid) => (focusDistrict ? data.countsByLayerDistrict[lid]?.[focusDistrict] || 0 : data.layers[lid].features.length);
  const s = q.trim().toLowerCase();
  const filtered = useMemo(
    () => DEPARTMENTS.map((d) => ({ ...d, layers: d.layers.filter((l) => !s || l.name.toLowerCase().includes(s) || d.name.toLowerCase().includes(s)) })).filter((d) => d.layers.length),
    [s]
  );

  const toggleLayer = (id) => {
    const n = new Set(active);
    n.has(id) ? n.delete(id) : n.add(id);
    setActive(n);
  };
  const toggleDept = (d) => {
    const n = new Set(active);
    const all = d.layers.every((l) => n.has(l.id));
    d.layers.forEach((l) => (all ? n.delete(l.id) : n.add(l.id)));
    setActive(n);
  };
  const toggleOpen = (id) => {
    const n = new Set(open);
    n.has(id) ? n.delete(id) : n.add(id);
    setOpen(n);
  };
  const activeCount = active.size;
  const activeFeatures = [...active].reduce((a, id) => a + count(id), 0);

  return (
    <aside className={`layer-panel ${collapsed ? "collapsed" : ""}`}>
      <div className="lp-head">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h2>Data layers</h2>
            <div className="muted small">{activeCount} layers on · {fmtInt(activeFeatures)} features</div>
          </div>
          <button className="btn sm ghost" onClick={() => setActive(new Set())} title="Turn all layers off"><X size={14} /> Clear</button>
        </div>
        <div className="tb-group" style={{ marginTop: 10, boxShadow: "none" }}>
          <div className="search-box" style={{ flex: 1 }}>
            <Search size={15} className="s-icon" />
            <input placeholder="Filter departments or layers..." value={q} onChange={(e) => setQ(e.target.value)} style={{ width: "100%" }} />
          </div>
        </div>
        <div className="lp-presets">
          {PRESETS.map((p) => (
            <button key={p.id} onClick={() => setActive(new Set(p.layers))} title={`Show: ${p.name}`}>
              <Icon name={p.icon} size={13} /> {p.name}
            </button>
          ))}
        </div>
      </div>
      <div className="lp-body">
        {SECTORS.map((sec) => {
          const depts = filtered.filter((d) => d.sector === sec.id);
          if (!depts.length) return null;
          return (
            <div key={sec.id}>
              <div className="lp-sector">{sec.name}</div>
              {depts.map((d) => {
                const on = d.layers.filter((l) => active.has(l.id)).length;
                const state = on === 0 ? "off" : on === d.layers.length ? "on" : "part";
                const isOpen = open.has(d.id) || !!s;
                const total = d.layers.reduce((a, l) => a + count(l.id), 0);
                return (
                  <div key={d.id} className={`lp-dept ${isOpen ? "open" : ""}`}>
                    <div className="lp-dept-row" onClick={() => toggleOpen(d.id)}>
                      <span className="lp-badge" style={{ background: d.color }}><Icon name={d.icon} size={15} /></span>
                      <span className="lp-name">
                        {d.short}{d.real && <span className="tag-real" title={d.source}>REAL DATA</span>}
                        <small>{d.layers.length} layer{d.layers.length > 1 ? "s" : ""} · {fmtInt(total)} records{d.recommended ? " · suggested" : ""}</small>
                      </span>
                      <span
                        className={`check ${state}`}
                        style={state !== "off" ? { background: d.color } : undefined}
                        onClick={(e) => { e.stopPropagation(); toggleDept(d); }}
                        role="checkbox"
                        aria-checked={state === "on" ? "true" : state === "part" ? "mixed" : "false"}
                        title={state === "on" ? "Hide all layers" : "Show all layers"}
                      >
                        {state === "on" && <Check size={12} strokeWidth={3.5} />}
                        {state === "part" && <Minus size={12} strokeWidth={3.5} />}
                      </span>
                      {isOpen ? <ChevronDown size={15} className="muted" /> : <ChevronRight size={15} className="muted" />}
                    </div>
                    {isOpen && (
                      <div className="lp-layers">
                        {d.layers.map((l) => {
                          const G = GEOM_ICON[l.geom];
                          const isOn = active.has(l.id);
                          return (
                            <div key={l.id} className="lp-layer" onClick={() => toggleLayer(l.id)} role="checkbox" aria-checked={isOn}>
                              <span className={`check ${isOn ? "on" : ""}`} style={isOn ? { background: d.color } : undefined}>{isOn && <Check size={12} strokeWidth={3.5} />}</span>
                              <span className="geom-glyph" title={l.geom}><G size={l.geom === "point" ? 22 : 13} /></span>
                              <span style={{ flex: 1, minWidth: 0 }}>{l.name}</span>
                              <span className="cnt">{fmtInt(count(l.id))}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
