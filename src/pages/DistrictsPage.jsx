import { useMemo, useState } from "react";
import { Map as MapIcon } from "lucide-react";
import { DEPARTMENTS, SCHEME_STATUS, SCHEME_STATUS_COLOR, DEFAULT_LAYERS } from "../config/catalog";
import { DISTRICTS, DIVISIONS, DISTRICT_BY_ID, DIVISION_BY_ID, SINDH_POPULATION } from "../data/districts";
import { fmtInt, fmtRsM, fmtCompact, fmtPct } from "../lib/format";
import { KPI, Card, RankBars, DistrictMap, SegBar } from "../components/charts";
import { fmtIndicator } from "../components/Legend";
import { StatusBadge } from "../components/FeatureDrawer";
import DataTable from "../components/DataTable";

const COMPARE = ["literacyPct", "outOfSchoolPct", "fullImmunisationPct", "electrificationPct", "multidimensionalPovertyPct", "healthPer100k", "bedsPer10k", "schoolsPer10k", "waterFunctionalPct", "poorRoadsPct", "adpPerCapita", "floodAffectedPct2022"];

export default function DistrictsPage({ data, districtId, setDistrictId, openInAtlas }) {
  const [mapInd, setMapInd] = useState("adpPerCapita");
  const d = DISTRICT_BY_ID[districtId] || DISTRICTS[0];
  const area = data.areaById[d.id];
  const ind = data.indicatorList.find((i) => i.key === mapInd);

  const sch = useMemo(() => data.schemes.filter((s) => s.district === d.id), [data, d.id]);
  const alloc = sch.reduce((a, s) => a + s.allocationM, 0);
  const assets = DEPARTMENTS.filter((x) => x.id !== "pnd").map((x) => ({ key: x.id, label: x.short, color: x.color, icon: x.icon, value: x.layers.reduce((a, l) => a + (data.countsByLayerDistrict[l.id][d.id] || 0), 0) })).sort((a, b) => b.value - a.value);
  const totalAssets = assets.reduce((a, x) => a + x.value, 0);
  const statusParts = SCHEME_STATUS.map((s) => ({ label: s, value: sch.filter((x) => x.status === s).length, color: SCHEME_STATUS_COLOR[s] }));

  const cmp = COMPARE.map((k) => data.indicatorList.find((i) => i.key === k)).filter(Boolean).map((i) => {
    const vals = DISTRICTS.map((x) => ({ v: i.values[x.id], w: x.population })).filter((x) => x.v != null);
    const avg = vals.reduce((a, x) => a + x.v * x.w, 0) / vals.reduce((a, x) => a + x.w, 0);
    const max = Math.max(...vals.map((x) => x.v), avg) * 1.08;
    const v = i.values[d.id];
    const better = i.higherIsWorse ? v <= avg : v >= avg;
    const ranked = DISTRICTS.filter((x) => i.values[x.id] != null).sort((a, b) => (i.higherIsWorse ? 1 : -1) * (i.values[a.id] - i.values[b.id]));
    const rank = v == null ? null : ranked.findIndex((x) => x.id === d.id) + 1;
    return { i, v, avg, max, better, rank };
  });

  const columns = [
    { key: "id", label: "ID", cls: "mono" },
    { key: "name", label: "Scheme", cls: "name-cell", render: (r) => <span title={r.name}>{r.name}</span> },
    { key: "sector", label: "Department" },
    { key: "costM", label: "Cost", num: true, render: (r) => fmtRsM(r.costM) },
    { key: "allocationM", label: "Alloc. 26-27", num: true, render: (r) => fmtRsM(r.allocationM) },
    { key: "physicalPct", label: "Physical", num: true, render: (r) => `${r.physicalPct}%` },
    { key: "status", label: "Status", render: (r) => <StatusBadge value={r.status} /> },
  ];

  return (
    <div className="page">
      <div className="page-inner">
        <div className="page-title">
          <div>
            <h1>District Profiles</h1>
            <p>Every department's data brought together for one district, compared against the provincial average.</p>
          </div>
          <div className="filters">
            <select className="select" value={d.id} onChange={(e) => setDistrictId(e.target.value)} aria-label="Select district" style={{ fontWeight: 700 }}>
              {DIVISIONS.map((dv) => <optgroup key={dv.id} label={`${dv.name} Division`}>{DISTRICTS.filter((x) => x.division === dv.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</optgroup>)}
            </select>
            <button className="btn primary" onClick={() => openInAtlas({ layers: DEFAULT_LAYERS, district: d.id })}><MapIcon size={15} /> Open {d.name} on the map</button>
          </div>
        </div>

        <div className="grid cols-12">
          <div className="span-4 grid" style={{ alignContent: "start" }}>
            <Card title="Select a district" right={<select className="select" value={mapInd} onChange={(e) => setMapInd(e.target.value)} style={{ maxWidth: 190 }} aria-label="Map indicator">{data.indicatorList.map((i) => <option key={i.key} value={i.key}>{i.label}</option>)}</select>}>
              <DistrictMap data={data} indicator={ind} selected={d.id} onSelect={setDistrictId} height={400} />
            </Card>
            <Card title="Mapped assets by department" sub={`${fmtInt(totalAssets)} records in ${d.name}`}>
              <RankBars rows={assets.slice(0, 16)} fmt={fmtInt} labelWidth={140} onClick={(r) => openInAtlas({ layers: DEPARTMENTS.find((x) => x.id === r.key).layers.map((l) => l.id), district: d.id })} />
            </Card>
          </div>
          <div className="span-8 grid" style={{ alignContent: "start" }}>
            <div className="card" style={{ padding: "16px 18px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, borderTop: "4px solid var(--gold)" }}>
              <div>
                <div className="muted small" style={{ fontWeight: 700, textTransform: "uppercase", letterSpacing: ".08em" }}>{DIVISION_BY_ID[d.division].name} Division</div>
                <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: "-0.02em" }}>{d.name} District</div>
              </div>
              <div style={{ display: "flex", gap: 26, flexWrap: "wrap" }}>
                <Stat label="Population" value={fmtCompact(d.population)} sub={`${fmtPct((d.population / SINDH_POPULATION) * 100, 1)} of Sindh`} />
                <Stat label="Area" value={`${fmtInt(area)} km²`} />
                <Stat label="Density" value={`${fmtInt(d.population / area)} / km²`} />
                <Stat label="Union councils" value={fmtInt(data.indicators.values[d.id].unionCouncils)} />
              </div>
            </div>
            <div className="grid kpis">
              <KPI icon="ClipboardList" label="ADP schemes" value={fmtInt(sch.length)} sub={`Cost ${fmtRsM(sch.reduce((a, s) => a + s.costM, 0))}`} color="#0f7a4a" />
              <KPI icon="Wallet" label="Allocation 2026-27" value={fmtRsM(alloc)} sub={`Rs ${fmtInt((alloc * 1e6) / d.population)} per person`} color="var(--series-1)" />
              <KPI icon="TriangleAlert" label="Delayed schemes" value={fmtInt(statusParts.find((p) => p.label === "Delayed").value)} color="var(--critical)" tone="var(--critical)" />
              <KPI icon="MapPin" label="Mapped assets" value={fmtInt(totalAssets)} color="var(--series-3)" />
            </div>
            <Card title={`${d.name} compared with the Sindh average`} sub="Bar = district value · black tick = population-weighted Sindh average · rank among districts (1 = best)">
              <div style={{ display: "grid", gridTemplateColumns: "minmax(180px, 1.1fr) 2fr 90px 60px", gap: "8px 14px", alignItems: "center", fontSize: 12.5 }}>
                {cmp.map(({ i, v, avg, max, better, rank }) => (
                  <Row key={i.key} label={i.label} sub={i.dept}>
                    <div style={{ position: "relative", height: 14, background: "var(--surface-3)", borderRadius: 4 }} title={`${d.name}: ${fmtIndicator(i, v)} · Sindh avg: ${fmtIndicator(i, avg)}`}>
                      <div style={{ width: `${(Math.max(0, v ?? 0) / max) * 100}%`, height: "100%", background: better ? "var(--series-1)" : "var(--series-2)", borderRadius: "0 4px 4px 0" }} />
                      <div style={{ position: "absolute", left: `${(avg / max) * 100}%`, top: -3, bottom: -3, width: 2.5, background: "var(--text)", borderRadius: 2 }} />
                    </div>
                    <b style={{ textAlign: "right" }}>{fmtIndicator(i, v)}</b>
                    <span className="muted" style={{ textAlign: "right" }}>{rank ? `#${rank}` : "-"}</span>
                  </Row>
                ))}
              </div>
              <div className="legend-inline" style={{ marginTop: 10 }}><span><i style={{ background: "var(--series-1)" }} />Better than Sindh average</span><span><i style={{ background: "var(--series-2)" }} />Worse than Sindh average</span></div>
            </Card>
            <Card title="ADP schemes in district" sub="Status of portfolio" bodyStyle={{ padding: 0 }}>
              <div style={{ padding: "6px 16px 14px" }}><SegBar parts={statusParts} /></div>
              <DataTable columns={columns} rows={sch} pageSize={10} exportName={`${d.id}-adp-schemes`} initialSort={{ key: "costM", dir: "desc" }} onRowClick={(r) => openInAtlas({ layers: ["adp-schemes"], select: r.id, district: d.id })} maxHeight={420} />
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, sub }) {
  return (
    <div>
      <div className="muted small" style={{ fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: 18, fontWeight: 800 }}>{value}</div>
      {sub && <div className="muted small">{sub}</div>}
    </div>
  );
}
function Row({ label, sub, children }) {
  return (
    <>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</div>
        <div className="muted" style={{ fontSize: 11 }}>{sub}</div>
      </div>
      {children}
    </>
  );
}
