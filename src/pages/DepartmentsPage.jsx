import { useMemo, useState } from "react";
import { ArrowLeft, ExternalLink, Map as MapIcon, Database, Search } from "lucide-react";
import { DEPARTMENTS, DEPT_BY_ID, LAYER_BY_ID, SECTORS } from "../config/catalog";
import { DISTRICTS, DISTRICT_BY_ID } from "../data/districts";
import { fmtInt, fmtRsM, fmtPct, fmtCompact } from "../lib/format";
import { statusTone, TONE_COLOR } from "../lib/data";
import { KPI, Card, RankBars, SegBar } from "../components/charts";
import { StatusBadge } from "../components/FeatureDrawer";
import DataTable from "../components/DataTable";
import Icon from "../components/Icon";

// Headline metrics per department: [attribute, label, layer filter (optional)]
const DEPT_METRICS = {
  pnd: [["costM", "Portfolio cost", null, "rsm"], ["allocationM", "Allocation 2026-27", null, "rsm"]],
  health: [["beds", "Hospital beds"], ["doctors", "Doctors"], ["opdMonthly", "OPD visits / month"]],
  sela: [["enrolment", "Students enrolled"], ["teachers", "Teachers"], ["girls", "Girls enrolled"]],
  college: [["enrolment", "Students"], ["faculty", "Faculty"]],
  unis: [["students", "Students"], ["faculty", "Faculty"]],
  stevta: [["enrolment", "Trainees"], ["trades", "Trades offered"]],
  pwd: [["clientsMonthly", "Clients / month"]],
  sports: [["capacity", "Seating capacity"]],
  wsd: [["lengthKm", "Road network (km)"], ["spanM", "Bridge spans (m)"]],
  transport: [["dailyRidership", "Daily bus ridership"], ["fleet", "Buses in service"]],
  smta: [["lengthKm", "Corridor length (km)"], ["dailyRiders", "Daily BRT riders"]],
  lgd: [["fireTenders", "Fire tenders"], ["budgetM", "Council budgets", null, "rsm"]],
  sit: [["dailyUsers", "Wi-Fi users / day"], ["startups", "Start-ups incubated"]],
  irrigation: [["lengthKm", "Canals, drains & bunds (km)"], ["capacityCusecs", "Drainage pumping capacity (cusecs)"]],
  phe: [["beneficiaries", "Population served"]],
  energy: [["capacityMW", "Installed capacity (MW)"]],
  agri: [["dailyArrivalsTons", "Market arrivals (t/day)"], ["farmersRegistered", "Farmers registered"]],
  livestock: [["animalsTreatedMonthly", "Animals treated / month"], ["vaccinationsMonthly", "Vaccinations / month"]],
  food: [["capacityTons", "Storage capacity (t)"], ["procuredTons2026", "Wheat procured 2026 (t)"]],
  forest: [["areaKm2", "Forest area (km²)"], ["saplingsStock", "Saplings in nurseries"]],
  wildlife: [["areaKm2", "Protected area (km²)"], ["waterbirdsCensus2026", "Waterbirds counted"]],
  culture: [["annualVisitors", "Annual visitors"]],
  police: [["actualStrength", "Police strength (stations)"], ["firs2026", "FIRs registered 2026"]],
  home: [["inmates", "Prison inmates"], ["authorisedCapacity", "Authorised prison capacity"], ["ambulances", "Rescue ambulances"]],
  rehab: [["housesCompleted", "Flood houses completed"], ["housesTarget", "Houses targeted"]],
};

function sumField(data, dept, key) {
  let s = 0;
  for (const l of dept.layers) for (const f of data.layers[l.id].features) s += Number(f.properties[key]) || 0;
  return s;
}

export default function DepartmentsPage({ data, focus, setFocus, openInAtlas }) {
  if (focus && DEPT_BY_ID[focus]) return <DeptDetail data={data} dept={DEPT_BY_ID[focus]} back={() => setFocus(null)} openInAtlas={openInAtlas} />;
  return (
    <div className="page">
      <div className="page-inner">
        <div className="page-title">
          <div>
            <h1>Departmental Data Hub</h1>
            <p>{DEPARTMENTS.length} departments are sending data in this demonstration. Open a department to see its assets, service status and the ADP schemes linked to them.</p>
          </div>
        </div>
        {SECTORS.map((sec) => {
          const ds = DEPARTMENTS.filter((d) => d.sector === sec.id);
          if (!ds.length) return null;
          return (
            <div key={sec.id} style={{ marginBottom: 20 }}>
              <div className="section-label">{sec.name}</div>
              <div className="dept-grid">
                {ds.map((d) => {
                  const st = data.deptStats[d.id];
                  return (
                    <div key={d.id} className="card dept-card" onClick={() => setFocus(d.id)} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setFocus(d.id)}>
                      <div className="dc-top">
                        <div className="dc-icon" style={{ background: d.color }}><Icon name={d.icon} size={20} /></div>
                        <div style={{ minWidth: 0 }}>
                          <div className="dc-name">{d.name}{d.real && <span className="tag-real" title={d.source}>REAL DATA</span>}</div>
                          <div className="muted small" style={{ marginTop: 2 }}>{d.layers.length} data layer{d.layers.length > 1 ? "s" : ""}{d.recommended ? " · suggested addition" : ""}</div>
                        </div>
                      </div>
                      <div className="dc-stats">
                        <div><b>{fmtInt(st.total)}</b>records</div>
                        <div><b>{st.goodPct == null ? "-" : fmtPct(st.goodPct)}</b>{d.id === "pnd" ? "on track / done" : "functional / good"}</div>
                        <div><b>{fmtInt(d.id === "pnd" ? st.total : st.schemes)}</b>{d.id === "pnd" ? "schemes" : "ADP schemes"}</div>
                      </div>
                      <div className="bar-mini" style={{ height: 5 }}>
                        <i style={{ width: `${st.goodPct ?? 0}%`, background: d.color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DeptDetail({ data, dept, back, openInAtlas }) {
  const st = data.deptStats[dept.id];
  const [layer, setLayer] = useState("");
  const [district, setDistrict] = useState("");
  const [q, setQ] = useState("");

  const rows = useMemo(() => {
    const out = [];
    const s = q.trim().toLowerCase();
    for (const l of dept.layers) {
      if (layer && l.id !== layer) continue;
      for (const f of data.layers[l.id].features) {
        const p = f.properties;
        if (district && p.district !== district) continue;
        if (s && !(p.name || "").toLowerCase().includes(s)) continue;
        out.push({ ...p, _layer: l.id });
      }
    }
    return out;
  }, [data, dept, layer, district, q]);

  const metrics = (DEPT_METRICS[dept.id] || []).map(([k, label, , f]) => ({ label, value: dept.id === "pnd" ? data.schemes.reduce((a, s) => a + (s[k] || 0), 0) : sumField(data, dept, k), f }));
  const byDistrict = DISTRICTS.map((d) => ({ key: d.id, label: d.name, value: st.byDistrict[d.id] || 0, color: dept.color })).sort((a, b) => b.value - a.value);
  const statusParts = Object.entries(st.statusCounts).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([s, n]) => ({ label: s, value: n, color: TONE_COLOR[statusTone(s)] === "var(--text-3)" ? "var(--series-1)" : TONE_COLOR[statusTone(s)] }));
  const deptSchemes = data.schemes.filter((s) => s.dept === dept.id);
  const metricKey = (DEPT_METRICS[dept.id] || [])[0]?.[0];

  const columns = [
    { key: "name", label: "Name", cls: "name-cell", render: (r) => <span title={r.name}>{r.name}</span> },
    { key: "_layer", label: "Layer", render: (r) => <span className="chip"><Icon name={LAYER_BY_ID[r._layer].icon} size={11} /> {LAYER_BY_ID[r._layer].name}</span>, csvValue: (r) => LAYER_BY_ID[r._layer].name },
    { key: "district", label: "District", render: (r) => DISTRICT_BY_ID[r.district]?.name || "-", csvValue: (r) => DISTRICT_BY_ID[r.district]?.name || "" },
    { key: "tehsil", label: "Taluka" },
    { key: "status", label: "Status / condition", render: (r) => <StatusBadge value={r.status || r.condition} />, sortValue: (r) => r.status || r.condition, csvValue: (r) => r.status || r.condition },
    ...(metricKey ? [{ key: metricKey, label: (DEPT_METRICS[dept.id] || [])[0][1], num: true, render: (r) => (r[metricKey] == null ? "-" : fmtInt(r[metricKey])) }] : []),
    { key: "id", label: "Record ID", cls: "mono" },
  ];

  return (
    <div className="page">
      <div className="page-inner">
        <button className="btn sm ghost" onClick={back} style={{ marginBottom: 8 }}><ArrowLeft size={14} /> All departments</button>
        <div className="page-title">
          <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
            <div className="dc-icon" style={{ background: dept.color, width: 52, height: 52, borderRadius: 14, display: "grid", placeItems: "center", color: "#fff" }}><Icon name={dept.icon} size={26} /></div>
            <div>
              <h1>{dept.name}</h1>
              <p>{dept.description} <a href={dept.website} target="_blank" rel="noreferrer">Department website <ExternalLink size={11} /></a></p>
            </div>
          </div>
          <button className="btn primary" onClick={() => openInAtlas({ layers: [...dept.layers.map((l) => l.id), ...(dept.id === "pnd" ? [] : [])], district: null })}><MapIcon size={15} /> View on the map</button>
        </div>

        <div className="grid kpis" style={{ marginBottom: 14 }}>
          <KPI icon="Database" label="Records received" value={fmtInt(st.total)} sub={`${dept.layers.length} layers · ${dept.real ? "real data, imported 20 Dec 2026" : "synced 15 Dec 2026"}`} color={dept.color} />
          <KPI icon="CircleCheck" label="Functional / good condition" value={st.goodPct == null ? "-" : fmtPct(st.goodPct)} sub={`${fmtInt(st.tones.critical)} non-functional / poor`} color="var(--good)" />
          {metrics.slice(0, 2).map((m) => <KPI key={m.label} icon="Activity" label={m.label} value={m.f === "rsm" ? fmtRsM(m.value) : fmtCompact(m.value)} color="var(--series-1)" />)}
          {dept.id !== "pnd" && <KPI icon="ClipboardList" label="Linked ADP schemes" value={fmtInt(st.schemes)} sub={`${fmtRsM(st.allocationM)} allocated 2026-27`} color="#0f7a4a" />}
        </div>

        <div className="grid cols-12" style={{ marginBottom: 14 }}>
          <Card className="span-6" title="Records by district" sub="Top 15 districts">
            <RankBars rows={byDistrict.slice(0, 15)} fmt={fmtInt} onClick={(r) => openInAtlas({ layers: dept.layers.map((l) => l.id), district: r.key })} />
          </Card>
          <div className="span-6 grid" style={{ alignContent: "start" }}>
            <Card title="Records by layer">
              <RankBars rows={st.byLayer.map((l) => ({ key: l.id, label: l.name, value: l.count, color: dept.color, icon: l.icon }))} fmt={fmtInt} labelWidth={220} onClick={(r) => openInAtlas({ layers: [r.key], district: null })} />
            </Card>
            {statusParts.length > 0 && (
              <Card title="Operational status" sub="Across all layers of this department">
                <SegBar parts={statusParts} />
              </Card>
            )}
            <Card title="Data source & integration">
              <div className="kv">
                <div className="k">Feed</div><div className="v">{dept.real ? dept.source : "GeoJSON demo feed (/data/layers)"}</div>
                <div className="k">Target integration</div><div className="v">{dept.real ? "Re-import each new official export; later a direct link to the department's GIS" : `REST API / database view from the ${dept.short} MIS`}</div>
                <div className="k">Update frequency</div><div className="v">{dept.id === "pnd" ? "Live (SDPMS)" : dept.real ? "On each new export (monthly proposed)" : "Monthly (proposed)"}</div>
                <div className="k">ADP schemes linked to assets</div><div className="v">{fmtInt(st.linkedSchemes)} of {fmtInt(deptSchemes.length)}</div>
              </div>
            </Card>
          </div>
        </div>

        <Card title="Records" sub="Click a row to locate it on the map" bodyStyle={{ padding: 0 }}
          right={
            <div className="filters">
              <div className="tb-group" style={{ boxShadow: "none" }}><div className="search-box"><Search size={14} className="s-icon" /><input placeholder="Search by name..." value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 200 }} /></div></div>
              <select className="select" value={layer} onChange={(e) => setLayer(e.target.value)}><option value="">All layers</option>{dept.layers.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select>
              <select className="select" value={district} onChange={(e) => setDistrict(e.target.value)}><option value="">All districts</option>{DISTRICTS.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
            </div>
          }>
          <DataTable columns={columns} rows={rows} pageSize={15} exportName={`${dept.id}-records`} onRowClick={(r) => openInAtlas({ layers: [r._layer], select: r.id, district: null })} />
        </Card>
      </div>
    </div>
  );
}

export { Database };
