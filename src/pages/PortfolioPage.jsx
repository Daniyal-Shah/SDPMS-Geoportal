import { useMemo, useState } from "react";
import { ResponsiveContainer, ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine } from "recharts";
import { Search, Map as MapIcon, X } from "lucide-react";
import { DEPARTMENTS, DEPT_BY_ID, SCHEME_STATUS, SCHEME_STATUS_COLOR } from "../config/catalog";
import { DISTRICTS, DIVISIONS, DISTRICT_BY_ID } from "../data/districts";
import { fmtInt, fmtRsM, fmtPct, pct } from "../lib/format";
import { KPI, Card, RankBars, SegBar } from "../components/charts";
import { StatusBadge } from "../components/FeatureDrawer";
import DataTable from "../components/DataTable";

export default function PortfolioPage({ data, openInAtlas }) {
  const [f, setF] = useState({ dept: "", division: "", district: "", status: "", funding: "", forum: "", linked: false, q: "" });
  const set = (k, v) => setF((x) => ({ ...x, [k]: v, ...(k === "division" ? { district: "" } : {}) }));
  const rows = useMemo(() => {
    const s = f.q.trim().toLowerCase();
    return data.schemes.filter((x) =>
      (!f.dept || x.dept === f.dept) && (!f.district || x.district === f.district) && (!f.division || DISTRICT_BY_ID[x.district]?.division === f.division) &&
      (!f.status || x.status === f.status) && (!f.funding || x.funding.startsWith(f.funding)) && (!f.forum || x.approvalForum === f.forum) && (!f.linked || x.linkedAsset) &&
      (!s || x.name.toLowerCase().includes(s) || x.id.toLowerCase().includes(s))
    );
  }, [data, f]);
  const sum = (k) => rows.reduce((a, x) => a + (x[k] || 0), 0);
  const cost = sum("costM"), alloc = sum("allocationM"), rel = sum("releasedM"), exp = sum("expenditureM");
  const avgPhys = rows.length ? rows.reduce((a, x) => a + x.physicalPct * x.costM, 0) / (cost || 1) : 0;
  const byStatus = SCHEME_STATUS.map((s) => ({ label: s, value: rows.filter((x) => x.status === s).length, color: SCHEME_STATUS_COLOR[s] }));
  const byDistrict = DISTRICTS.map((d) => ({ key: d.id, label: d.name, value: rows.filter((x) => x.district === d.id).reduce((a, x) => a + x.allocationM, 0), color: "var(--series-1)" })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
  const scatter = SCHEME_STATUS.map((s) => ({ s, pts: rows.filter((x) => x.status === s && x.status !== "New").map((x) => ({ x: x.financialPct, y: x.physicalPct, z: x.costM, name: x.name, id: x.id })) }));
  const anyFilter = Object.entries(f).some(([k, v]) => (k === "linked" ? v : !!v));

  const columns = [
    { key: "id", label: "ID", cls: "mono" },
    { key: "name", label: "Scheme", cls: "name-cell", render: (r) => <span title={r.name}>{r.name}</span> },
    { key: "sector", label: "Department" },
    { key: "district", label: "District", render: (r) => DISTRICT_BY_ID[r.district]?.name, csvValue: (r) => DISTRICT_BY_ID[r.district]?.name },
    { key: "costM", label: "Cost", num: true, render: (r) => fmtRsM(r.costM) },
    { key: "allocationM", label: "Alloc. 26-27", num: true, render: (r) => fmtRsM(r.allocationM) },
    { key: "releasedM", label: "Released", num: true, render: (r) => fmtRsM(r.releasedM) },
    { key: "physicalPct", label: "Physical", num: true, render: (r) => <div style={{ display: "flex", alignItems: "center", gap: 6, justifyContent: "flex-end" }}><div className="bar-mini" style={{ width: 60 }}><i style={{ width: `${r.physicalPct}%`, background: SCHEME_STATUS_COLOR[r.status] }} /></div>{r.physicalPct}%</div>, csvValue: (r) => r.physicalPct },
    { key: "financialPct", label: "Financial", num: true, render: (r) => `${r.financialPct}%` },
    { key: "status", label: "Status", render: (r) => <StatusBadge value={r.status} /> },
    { key: "funding", label: "Funding", render: (r) => <span className="muted small">{r.funding.replace("Foreign Project Assistance", "FPA")}</span> },
    { key: "linkedAssetName", label: "Linked asset", render: (r) => (r.linkedAssetName ? <span className="chip" title={r.linkedAssetName} style={{ maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis" }}>{r.linkedAssetName}</span> : <span className="muted">-</span>) },
  ];

  return (
    <div className="page">
      <div className="page-inner">
        <div className="page-title">
          <div>
            <h1>Development Portfolio (ADP 2026-27)</h1>
            <p>Scheme-level monitoring from SDPMS: approvals, funds released and spent, physical progress, and the departmental asset each scheme is building or improving.</p>
          </div>
          <button className="btn primary" onClick={() => openInAtlas({ layers: ["adp-schemes"], district: f.district || null })}><MapIcon size={15} /> Map these schemes</button>
        </div>

        <div className="card" style={{ padding: 12, marginBottom: 14 }}>
          <div className="filters">
            <div className="tb-group" style={{ boxShadow: "none" }}><div className="search-box"><Search size={14} className="s-icon" /><input placeholder="Search scheme name or ADP ID..." value={f.q} onChange={(e) => set("q", e.target.value)} style={{ width: 240 }} /></div></div>
            <select className="select" value={f.dept} onChange={(e) => set("dept", e.target.value)}><option value="">All departments</option>{DEPARTMENTS.map((d) => <option key={d.id} value={d.id}>{d.short}</option>)}</select>
            <select className="select" value={f.division} onChange={(e) => set("division", e.target.value)}><option value="">All divisions</option>{DIVISIONS.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
            <select className="select" value={f.district} onChange={(e) => set("district", e.target.value)}><option value="">All districts</option>{DISTRICTS.filter((d) => !f.division || d.division === f.division).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
            <select className="select" value={f.status} onChange={(e) => set("status", e.target.value)}><option value="">All statuses</option>{SCHEME_STATUS.map((s) => <option key={s}>{s}</option>)}</select>
            <select className="select" value={f.funding} onChange={(e) => set("funding", e.target.value)}><option value="">All funding</option>{["Provincial ADP", "District ADP", "Federal PSDP", "Foreign Project Assistance"].map((s) => <option key={s}>{s}</option>)}</select>
            <select className="select" value={f.forum} onChange={(e) => set("forum", e.target.value)}><option value="">All forums</option>{["DDWP", "PDWP", "CDWP / ECNEC"].map((s) => <option key={s}>{s}</option>)}</select>
            <label className="chip" style={{ cursor: "pointer" }}><input type="checkbox" checked={f.linked} onChange={(e) => set("linked", e.target.checked)} /> Linked to an asset</label>
            {anyFilter && <button className="btn sm ghost" onClick={() => setF({ dept: "", division: "", district: "", status: "", funding: "", forum: "", linked: false, q: "" })}><X size={13} /> Reset</button>}
          </div>
        </div>

        <div className="grid kpis" style={{ marginBottom: 14 }}>
          <KPI icon="ClipboardList" label="Schemes" value={fmtInt(rows.length)} sub={`${fmtInt(rows.filter((r) => r.linkedAsset).length)} linked to assets`} color="#0f7a4a" />
          <KPI icon="Banknote" label="Approved cost (PC-I)" value={fmtRsM(cost)} color="var(--series-1)" />
          <KPI icon="Wallet" label="Allocation 2026-27" value={fmtRsM(alloc)} sub={`Released ${fmtPct(pct(rel, alloc))}`} color="var(--series-3)" />
          <KPI icon="TrendingUp" label="Spent from releases" value={fmtPct(pct(exp, rel))} sub={fmtRsM(exp)} color="var(--series-4)" />
          <KPI icon="Gauge" label="Weighted physical progress" value={fmtPct(avgPhys)} sub="Weighted by cost" color="var(--series-2)" />
        </div>

        <div className="grid cols-12" style={{ marginBottom: 14 }}>
          <Card className="span-7" title="Physical vs financial progress" sub="Each dot is a scheme. Dots well below the diagonal: money spent ahead of physical progress, worth an M&E visit">
            <div style={{ height: 330 }}>
              <ResponsiveContainer>
                <ScatterChart margin={{ top: 10, right: 16, bottom: 18, left: -6 }}>
                  <CartesianGrid />
                  <XAxis type="number" dataKey="x" name="Financial" unit="%" domain={[0, 100]} tickLine={false} label={{ value: "Financial progress (%)", position: "insideBottom", offset: -10, fill: "var(--text-3)", fontSize: 11.5 }} />
                  <YAxis type="number" dataKey="y" name="Physical" unit="%" domain={[0, 100]} tickLine={false} label={{ value: "Physical (%)", angle: -90, position: "insideLeft", offset: 18, fill: "var(--text-3)", fontSize: 11.5 }} />
                  <ReferenceLine segment={[{ x: 0, y: 0 }, { x: 100, y: 100 }]} stroke="var(--text-3)" strokeDasharray="4 4" />
                  <Tooltip cursor={{ strokeDasharray: "3 3" }} content={({ active, payload }) => active && payload?.length ? (
                    <div className="chart-tip"><div className="t" style={{ maxWidth: 280 }}>{payload[0].payload.name}</div><div className="r"><span>Physical</span><b>{payload[0].payload.y}%</b></div><div className="r"><span>Financial</span><b>{payload[0].payload.x}%</b></div><div className="r"><span>Cost</span><b>{fmtRsM(payload[0].payload.z)}</b></div></div>
                  ) : null} />
                  {scatter.map(({ s, pts }) => <Scatter isAnimationActive={false} key={s} name={s} data={pts} fill={SCHEME_STATUS_COLOR[s]} fillOpacity={0.7} shape={(p) => <circle cx={p.cx} cy={p.cy} r={3.6} fill={SCHEME_STATUS_COLOR[s]} fillOpacity={0.7} stroke="var(--surface)" strokeWidth={0.8} />} onClick={(p) => openInAtlas({ layers: ["adp-schemes"], select: p.id ?? p.payload?.id, district: null })} />)}
                </ScatterChart>
              </ResponsiveContainer>
            </div>
            <div className="legend-inline">{SCHEME_STATUS.filter((s) => s !== "New").map((s) => <span key={s}><i style={{ background: SCHEME_STATUS_COLOR[s], borderRadius: "50%" }} />{s}</span>)}<span className="muted">New schemes (not started) not plotted</span></div>
          </Card>
          <div className="span-5 grid" style={{ alignContent: "start" }}>
            <Card title="Status of filtered schemes"><SegBar parts={byStatus} /></Card>
            <Card title="Allocation 2026-27 by district" sub="Top 12">
              <RankBars rows={byDistrict.slice(0, 12)} fmt={(v) => fmtRsM(v)} onClick={(r) => set("district", r.key)} labelWidth={130} />
            </Card>
          </div>
        </div>

        <Card title="Scheme register" sub="Click a scheme to locate it on the map" bodyStyle={{ padding: 0 }}>
          <DataTable columns={columns} rows={rows} pageSize={15} exportName="adp-schemes-2026-27" initialSort={{ key: "costM", dir: "desc" }} onRowClick={(r) => openInAtlas({ layers: ["adp-schemes", ...(r.linkedLayer ? [r.linkedLayer] : [])], select: r.id, district: null })} />
        </Card>
      </div>
    </div>
  );
}

export { DEPT_BY_ID };
