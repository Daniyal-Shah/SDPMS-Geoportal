import { useMemo, useState } from "react";
import { ArrowRight, Search, ExternalLink, Star } from "lucide-react";
import { ALL_DEPARTMENTS, NATURE } from "../config/allDepartments";
import { DEPT_BY_ID, LAYERS } from "../config/catalog";
import { fmtInt } from "../lib/format";
import { KPI, Card } from "../components/charts";
import Icon from "../components/Icon";

const PHASE = {
  1: { label: "Phase 1 · Demo live", color: "var(--good)" },
  2: { label: "Phase 2 · Next wave", color: "var(--series-1)" },
  3: { label: "Phase 3 · KPI / later", color: "var(--text-3)" },
};

const STANDARD = [
  ["record_id", "Unique, stable ID issued by the department (e.g. SEMIS code, facility code)", "Required"],
  ["name", "Official name of the facility / asset / scheme", "Required"],
  ["dept_code", "Owning department code (from SDPMS master list)", "Required"],
  ["category / type", "Asset class from the agreed code list (e.g. BHU, RHC, THQ)", "Required"],
  ["district_code, taluka_code", "PBS / Census 2023 administrative codes", "Required"],
  ["latitude, longitude", "WGS84 decimal degrees, captured on site (GPS ±10 m)", "Required for spatial"],
  ["geometry", "LineString / Polygon in GeoJSON for roads, canals, boundaries", "Lines & areas"],
  ["status", "Functional / Partially functional / Non-functional (controlled list)", "Required"],
  ["adp_scheme_ids", "SDPMS scheme numbers that built or improved the asset", "Recommended"],
  ["photos[]", "Geo-tagged photo URLs with capture date", "Recommended"],
  ["last_updated", "ISO date of last verification", "Required"],
];

export default function IntegrationPage({ data, openDept }) {
  const [q, setQ] = useState("");
  const [phase, setPhase] = useState(0);
  const [nature, setNature] = useState("");
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return ALL_DEPARTMENTS.filter((d) => (!phase || d.phase === phase) && (!nature || d.nature.includes(nature)) && (!s || d.name.toLowerCase().includes(s) || d.datasets.toLowerCase().includes(s)));
  }, [q, phase, nature]);
  const cnt = (fn) => ALL_DEPARTMENTS.filter(fn).length;
  const spatial = cnt((d) => d.nature.some((n) => "PLA".includes(n)));

  return (
    <div className="page">
      <div className="page-inner">
        <div className="page-title">
          <div>
            <h1>Data Integration Roadmap</h1>
            <p>How each department's data will flow into SDPMS. Data comes in different forms: point facilities, line networks, areas, district statistics, and records that can't be mapped. Each type has a place on the platform.</p>
          </div>
        </div>

        <div className="grid kpis" style={{ marginBottom: 14 }}>
          <KPI icon="Building2" label="Departments & bodies assessed" value={fmtInt(ALL_DEPARTMENTS.length)} sub={`${cnt((d) => d.core)} identified as priority`} />
          <KPI icon="CircleCheck" label="Phase 1 · live in demo" value={fmtInt(cnt((d) => d.phase === 1))} sub={`${LAYERS.length} map layers · ${fmtInt(data.totalAssets + data.schemes.length)} records`} color="var(--good)" />
          <KPI icon="MapPin" label="Hold mappable assets" value={fmtInt(spatial)} sub="Points, networks or areas" color="var(--series-1)" />
          <KPI icon="ChartColumn" label="District statistics only" value={fmtInt(cnt((d) => d.nature.includes("D") && !d.nature.some((n) => "PLA".includes(n))))} sub="Shown as choropleths & KPIs" color="var(--series-4)" />
          <KPI icon="FileSpreadsheet" label="Non-spatial records" value={fmtInt(cnt((d) => d.nature.length === 1 && d.nature[0] === "N"))} sub="KPIs, registers & documents" color="var(--text-3)" />
        </div>

        <Card title="Target architecture" sub="Department systems feed a shared provincial data hub. Dashboards and the GIS Atlas read only from the hub." className="" bodyStyle={{ paddingTop: 12 }}>
          <div className="flow">
            <div className="node"><h5><Icon name="Server" size={15} /> Department systems</h5><ul><li>SEMIS (Education)</li><li>DHIS / HMIS (Health)</li><li>Irrigation & W&S asset registers</li><li>Police, LGD, PHE MIS</li><li>Excel / paper (digitised)</li></ul></div>
            <div className="arrow"><ArrowRight size={22} /></div>
            <div className="node"><h5><Icon name="Plug" size={15} /> Integration layer</h5><ul><li>REST APIs / DB views</li><li>Scheduled ETL (nightly / monthly)</li><li>CSV / GeoJSON upload portal</li><li>Validation against the data standard</li></ul></div>
            <div className="arrow"><ArrowRight size={22} /></div>
            <div className="node" style={{ borderColor: "var(--brand-2)", background: "var(--brand-soft)" }}><h5><Icon name="Database" size={15} /> SDPMS Data Hub</h5><ul><li>PostgreSQL + PostGIS</li><li>Master codes (district, taluka, UC)</li><li>ADP scheme ↔ asset linkage</li><li>Audit trail & versioning</li><li>Role-based access</li></ul></div>
          </div>
          <div style={{ display: "flex", justifyContent: "center", color: "var(--text-3)", margin: "6px 0" }}><ArrowRight size={22} style={{ transform: "rotate(90deg)" }} /></div>
          <div className="flow" style={{ gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 12 }}>
            <div className="node"><h5><Icon name="Map" size={15} /> GIS Atlas</h5>Toggle department layers, district choropleths, proximity and duplicate checks before approving a scheme.</div>
            <div className="node"><h5><Icon name="LayoutDashboard" size={15} /> Executive dashboards</h5>Minister and Secretary views: KPIs, district profiles, delayed schemes.</div>
            <div className="node"><h5><Icon name="Workflow" size={15} /> SDPMS workflow</h5>PC-I appraisal pulls in the existing assets nearby, and M&E visits verify the asset on site with geo-tagged photos.</div>
          </div>
        </Card>

        <div className="grid cols-12" style={{ margin: "14px 0" }}>
          <Card className="span-7" title="Minimum data standard for every department feed" sub="Agree once, reuse for all departments" bodyStyle={{ padding: 0 }}>
            <div className="table-wrap">
              <table className="tbl"><thead><tr><th>Field</th><th>Description</th><th>Requirement</th></tr></thead>
                <tbody>{STANDARD.map(([f, d, r]) => <tr key={f}><td className="mono" style={{ fontWeight: 700 }}>{f}</td><td>{d}</td><td><span className="chip">{r}</span></td></tr>)}</tbody>
              </table>
            </div>
          </Card>
          <Card className="span-5" title="How different kinds of data are shown">
            {Object.entries(NATURE).map(([k, n]) => (
              <div key={k} style={{ display: "flex", gap: 10, padding: "8px 0", borderBottom: "1px solid var(--border)" }}>
                <span className="lg-swatch" style={{ background: "var(--brand-2)", width: 26, height: 26 }}><Icon name={n.icon} size={13} /></span>
                <div>
                  <b>{n.label}</b> <span className="muted small">· {cnt((d) => d.nature.includes(k))} departments</span>
                  <div className="muted small">{{
                    P: "Markers with icons, popups, photos and proximity analysis (hospitals, schools, police stations).",
                    L: "Styled networks with condition colours (roads, canals, BRT corridors, drains).",
                    A: "Filled areas (forests, protected areas, coal blocks; next: cadastral dehs, katchi abadis, constituencies).",
                    D: "Colour-coded district maps, 3D columns and district comparisons (literacy, crop area, flood damage).",
                    N: "KPI tiles, tables and document links in department dashboards. Not every record needs a map.",
                  }[k]}</div>
                </div>
              </div>
            ))}
          </Card>
        </div>

        <Card title="Department readiness matrix" sub="Click a live department to open its dashboard" bodyStyle={{ padding: 0 }}
          right={
            <div className="filters">
              <div className="tb-group" style={{ boxShadow: "none" }}><div className="search-box"><Search size={14} className="s-icon" /><input placeholder="Search..." value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 170 }} /></div></div>
              <div className="seg">{[0, 1, 2, 3].map((p) => <button key={p} className={phase === p ? "on" : ""} onClick={() => setPhase(p)}>{p ? `Phase ${p}` : "All"}</button>)}</div>
              <select className="select" value={nature} onChange={(e) => setNature(e.target.value)}><option value="">All data types</option>{Object.entries(NATURE).map(([k, n]) => <option key={k} value={k}>{n.label}</option>)}</select>
            </div>
          }>
          <div className="table-wrap" style={{ maxHeight: 620 }}>
            <table className="tbl">
              <thead><tr><th>Department / body</th><th>Data available</th><th>Data type</th><th>Phase</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {rows.map((d) => {
                  const cat = d.catalogId ? DEPT_BY_ID[d.catalogId] : null;
                  return (
                    <tr key={d.name} className={cat ? "clickable" : ""} onClick={cat ? () => openDept(cat.id) : undefined}>
                      <td style={{ fontWeight: 650, minWidth: 260 }}>
                        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                          {cat ? <span className="lg-swatch" style={{ background: cat.color, width: 20, height: 20 }}><Icon name={cat.icon} size={10} /></span> : <span style={{ width: 20 }} />}
                          <span>{d.name}</span>
                          {d.core && <Star size={12} style={{ color: "var(--gold)", fill: "var(--gold)" }} aria-label="Priority department" />}
                        </div>
                      </td>
                      <td className="muted" style={{ fontSize: 12.5 }}>{d.datasets}</td>
                      <td><div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>{d.nature.map((n) => <span key={n} className="chip" title={NATURE[n].label}><Icon name={NATURE[n].icon} size={11} />{NATURE[n].short}</span>)}</div></td>
                      <td><span className="status"><span className="dot" style={{ background: PHASE[d.phase].color }} />{PHASE[d.phase].label}</span></td>
                      <td>{d.status === "Real data integrated" ? <span className="chip chip-real">{d.status}</span> : d.status === "Demo layers live" ? <span className="chip" style={{ background: "color-mix(in srgb, var(--good) 16%, transparent)", color: "var(--good-ink)" }}>{d.status}</span> : <span className="chip">{d.status}</span>}</td>
                      <td><a href={d.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} title="Department website"><ExternalLink size={13} /></a></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="pager"><span>{rows.length} of {ALL_DEPARTMENTS.length} departments · <Star size={11} style={{ color: "var(--gold)", fill: "var(--gold)", verticalAlign: -1 }} /> = priority department named by P&D</span></div>
        </Card>
      </div>
    </div>
  );
}
