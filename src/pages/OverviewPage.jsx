import { useMemo, useState } from "react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from "recharts";
import { ArrowRight, Lightbulb, Map as MapIcon } from "lucide-react";
import { DEPARTMENTS, DEPT_BY_ID, SCHEME_STATUS, SCHEME_STATUS_COLOR } from "../config/catalog";
import { DISTRICTS, DIVISIONS, DISTRICT_BY_ID } from "../data/districts";
import { fmtInt, fmtRsM, fmtPct, pct, fmtCompact } from "../lib/format";
import { KPI, Card, RankBars, DistrictMap, SegBar, Tip } from "../components/charts";
import { ALL_DEPARTMENTS } from "../config/allDepartments";

export default function OverviewPage({ data, openInAtlas, openDistrictProfile, openDept }) {
  const S = data.schemes;
  const [mapInd, setMapInd] = useState("adpPerCapita");
  const m = useMemo(() => {
    const alloc = S.reduce((a, s) => a + s.allocationM, 0);
    const rel = S.reduce((a, s) => a + s.releasedM, 0);
    const exp = S.reduce((a, s) => a + s.expenditureM, 0);
    const cost = S.reduce((a, s) => a + s.costM, 0);
    const status = Object.fromEntries(SCHEME_STATUS.map((st) => [st, S.filter((s) => s.status === st).length]));
    const bySector = DEPARTMENTS.map((d) => ({ d, alloc: S.filter((s) => s.dept === d.id).reduce((a, s) => a + s.allocationM, 0), n: S.filter((s) => s.dept === d.id).length })).sort((a, b) => b.alloc - a.alloc);
    const funding = {};
    for (const s of S) { const k = s.funding.startsWith("Foreign") ? "Foreign Project Assistance" : s.funding; funding[k] = (funding[k] || 0) + s.allocationM; }
    return { alloc, rel, exp, cost, status, bySector, funding };
  }, [S]);

  const integrated = ALL_DEPARTMENTS.filter((d) => d.status === "Demo layers live" || d.status === "Real data integrated").length;
  const ind = data.indicatorList.find((i) => i.key === mapInd);

  // Division coverage table
  const divRows = DIVISIONS.map((dv) => {
    const ds = DISTRICTS.filter((d) => d.division === dv.id).map((d) => d.id);
    const pop = DISTRICTS.filter((d) => d.division === dv.id).reduce((a, d) => a + d.population, 0);
    const cnt = (ids, fn) => ids.reduce((a, id) => a + data.layers[id].features.filter((f) => ds.includes(f.properties.district) && (!fn || fn(f.properties))).length, 0);
    const health = cnt(["health-tertiary", "health-dhq", "health-thq", "health-rhc", "health-bhu", "health-mch"]);
    const schools = cnt(["sch-primary", "sch-elementary", "sch-secondary"]);
    const water = cnt(["phe-water", "phe-ro"]);
    const waterOk = cnt(["phe-water", "phe-ro"], (p) => p.status === "Functional");
    const allocD = S.filter((s) => ds.includes(s.district)).reduce((a, s) => a + s.allocationM, 0);
    return { dv, pop, healthPer100k: (health / pop) * 1e5, schoolsPer10k: (schools / pop) * 1e4, waterOk: pct(waterOk, water), perCapita: (allocD * 1e6) / pop, delayed: S.filter((s) => ds.includes(s.district) && s.status === "Delayed").length };
  });

  // Auto-generated highlights
  const insights = useMemo(() => {
    const out = [];
    const delayedBy = {};
    S.filter((s) => s.status === "Delayed").forEach((s) => (delayedBy[s.district] = (delayedBy[s.district] || 0) + 1));
    const topDelay = Object.entries(delayedBy).sort((a, b) => b[1] - a[1])[0];
    out.push({ t: `${fmtInt(m.status.Delayed)} schemes (${fmtPct(pct(m.status.Delayed, S.length))}) are behind schedule. ${DISTRICT_BY_ID[topDelay[0]].name} has the most, with ${topDelay[1]}.`, action: () => openInAtlas({ layers: ["adp-schemes"], district: topDelay[0] }), cta: "See on map" });
    const tw = data.layers["irr-tubewells"].features.map((f) => f.properties).filter((p) => p.status !== "Unknown");
    const twBad = tw.filter((p) => p.status === "Non-operational").length;
    const byD = {};
    for (const p of tw) { const d = (byD[p.district] ||= { n: 0, bad: 0 }); d.n++; if (p.status === "Non-operational") d.bad++; }
    const worst = Object.entries(byD).filter(([k, v]) => k !== "undefined" && k !== "null" && v.n >= 50).sort((a, b) => b[1].bad / b[1].n - a[1].bad / a[1].n)[0];
    if (worst) out.push({ real: true, t: `Real data: ${fmtInt(twBad)} of the ${fmtInt(tw.length)} SCARP tubewells with a recorded status (${fmtPct(pct(twBad, tw.length))}) are non-operational. ${DISTRICT_BY_ID[worst[0]].name} is worst, at ${fmtPct(pct(worst[1].bad, worst[1].n))}.`, action: () => openInAtlas({ layers: ["irr-tubewells", "irr-channels", "irr-drains"], district: worst[0] }), cta: "See on map" });
    const ro = data.layers["phe-ro"].features.filter((f) => f.properties.district === "tharparkar");
    const roBad = ro.filter((f) => f.properties.status !== "Functional").length;
    out.push({ t: `${fmtPct(pct(roBad, ro.length))} of the ${fmtInt(ro.length)} RO plants in Tharparkar are non-functional or under repair.`, action: () => openInAtlas({ layers: ["phe-ro", "phe-water"], district: "tharparkar" }), cta: "See on map" });
    const sch = ["sch-primary", "sch-elementary", "sch-secondary"].flatMap((id) => data.layers[id].features);
    const closed = sch.filter((f) => f.properties.status === "Closed").length;
    out.push({ t: `${fmtInt(closed)} of ${fmtInt(sch.length)} mapped government schools are closed. ${fmtPct(pct(sch.filter((f) => f.properties.electricity === "No").length, sch.length))} have no electricity.`, action: () => openInAtlas({ layers: ["sch-primary", "sch-elementary", "sch-secondary"] }), cta: "See on map" });
    const linked = S.filter((s) => s.linkedAsset).length;
    out.push({ t: `${fmtInt(linked)} ADP schemes are already linked to a specific departmental asset (school, BHU, road...). That makes on-site verification and duplicate checks possible.`, action: () => openInAtlas({ layers: ["adp-schemes", "health-bhu", "sch-primary"] }), cta: "Explore" });
    const pc = data.indicatorList.find((i) => i.key === "adpPerCapita").values;
    const sorted = Object.entries(pc).sort((a, b) => a[1] - b[1]);
    out.push({ t: `ADP allocation per person ranges from Rs ${fmtInt(sorted[0][1])} in ${DISTRICT_BY_ID[sorted[0][0]].name} to Rs ${fmtInt(sorted.at(-1)[1])} in ${DISTRICT_BY_ID[sorted.at(-1)[0]].name}.`, action: () => openDistrictProfile(sorted[0][0]), cta: "District profile" });
    return out;
  }, [S, data, m, openInAtlas, openDistrictProfile]);

  const trend = data.trend.map((t) => ({ ...t, label: t.partial ? `${t.year}*` : t.year }));
  const fundColors = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)"];

  return (
    <div className="page">
      <div className="page-inner">
        <div className="page-title">
          <div>
            <h1>Provincial Development at a Glance</h1>
            <p>One view of the Annual Development Programme and the infrastructure and service assets reported by line departments, by district, sector and status.</p>
          </div>
          <button className="btn primary" onClick={() => openInAtlas({})}><MapIcon size={15} /> Open the GIS Atlas</button>
        </div>

        <div className="grid kpis" style={{ marginBottom: 14 }}>
          <KPI icon="Building2" label="Departments integrated" value={`${integrated} / ${ALL_DEPARTMENTS.length}`} sub="Phase-1 demo feeds live" />
          <KPI icon="MapPin" label="Geo-tagged assets" value={fmtInt(data.totalAssets)} sub="Facilities, roads, canals, sites" color="var(--series-3)" />
          <KPI icon="ClipboardList" label="ADP schemes mapped" value={fmtInt(S.length)} sub={`PC-I cost ${fmtRsM(m.cost)}`} color="#0f7a4a" />
          <KPI icon="Wallet" label="ADP allocation 2026-27" value={fmtRsM(m.alloc)} sub={`Released ${fmtRsM(m.rel)} (${fmtPct(pct(m.rel, m.alloc))})`} color="var(--series-1)" />
          <KPI icon="TrendingUp" label="Utilisation of releases" value={fmtPct(pct(m.exp, m.rel))} sub={`${fmtRsM(m.exp)} spent to date`} color="var(--series-4)" />
          <KPI icon="TriangleAlert" label="Delayed schemes" value={fmtInt(m.status.Delayed)} sub={`${fmtPct(pct(m.status.Delayed, S.length))} of portfolio`} color="var(--critical)" tone="var(--critical)" />
        </div>

        <div className="grid cols-12" style={{ marginBottom: 14 }}>
          <Card className="span-7" title="ADP allocation, releases & expenditure" sub="Rs billion by fiscal year · *2026-27 is year-to-date (15 Dec)">
            <div style={{ height: 290 }}>
              <ResponsiveContainer>
                <BarChart data={trend} barGap={2} barCategoryGap="22%" margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} />
                  <YAxis tickLine={false} axisLine={false} width={48} />
                  <Tooltip content={<Tip fmt={(v) => `Rs ${v.toFixed(1)} bn`} />} />
                  <Bar isAnimationActive={false} dataKey="allocation" name="Allocation" fill="var(--series-1)" radius={[4, 4, 0, 0]} />
                  <Bar isAnimationActive={false} dataKey="releases" name="Releases" fill="var(--series-3)" radius={[4, 4, 0, 0]} />
                  <Bar isAnimationActive={false} dataKey="expenditure" name="Expenditure" fill="var(--series-2)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="legend-inline"><span><i style={{ background: "var(--series-1)" }} />Allocation</span><span><i style={{ background: "var(--series-3)" }} />Releases</span><span><i style={{ background: "var(--series-2)" }} />Expenditure</span></div>
          </Card>
          <Card className="span-5" title="Scheme portfolio status" sub={`${fmtInt(S.length)} schemes in SDPMS`}>
            <SegBar parts={SCHEME_STATUS.map((s) => ({ label: s, value: m.status[s], color: SCHEME_STATUS_COLOR[s] }))} />
            <div className="section-label" style={{ marginTop: 18 }}>Allocation by funding source</div>
            <SegBar parts={Object.entries(m.funding).sort((a, b) => b[1] - a[1]).map(([k, v], i) => ({ label: k, value: v, display: fmtRsM(v), color: fundColors[i % 4] }))} />
            <div className="section-label" style={{ marginTop: 18 }}>Approval forum (by number of schemes)</div>
            <SegBar parts={["DDWP", "PDWP", "CDWP / ECNEC"].map((f, i) => ({ label: f, value: S.filter((s) => s.approvalForum === f).length, color: fundColors[i] }))} />
          </Card>
        </div>

        <div className="grid cols-12" style={{ marginBottom: 14 }}>
          <Card className="span-5" title="District map" sub="Click a district to open its profile"
            right={<select className="select" value={mapInd} onChange={(e) => setMapInd(e.target.value)} aria-label="Map indicator">{data.indicatorList.map((i) => <option key={i.key} value={i.key}>{i.label}</option>)}</select>}>
            <DistrictMap data={data} indicator={ind} onSelect={openDistrictProfile} height={430} />
            <div className="muted small" style={{ marginTop: 6 }}>Source: {ind.dept}{ind.year ? ` (${ind.year})` : ""}</div>
          </Card>
          <Card className="span-7" title="ADP 2026-27 allocation by executing department" sub="Click a department to drill down">
            <RankBars rows={m.bySector.slice(0, 16).map(({ d, alloc, n }) => ({ key: d.id, label: d.short, value: alloc, color: d.color, icon: d.icon, tip: `${d.name}: ${fmtRsM(alloc)} across ${n} schemes` }))} fmt={(v) => fmtRsM(v)} onClick={(r) => openDept(r.key)} labelWidth={170} height={26} />
          </Card>
        </div>

        <div className="grid cols-12" style={{ marginBottom: 14 }}>
          <Card className="span-6" title="Key messages" sub="Generated from the integrated data">
            {insights.map((x, i) => (
              <div key={i} style={{ display: "flex", gap: 10, padding: "9px 0", borderBottom: i < insights.length - 1 ? "1px solid var(--border)" : 0, alignItems: "flex-start" }}>
                <Lightbulb size={16} style={{ color: "var(--gold)", flex: "none", marginTop: 2 }} />
                <div style={{ flex: 1 }}>{x.t}</div>
                <button className="btn sm" onClick={x.action}>{x.cta} <ArrowRight size={12} /></button>
              </div>
            ))}
          </Card>
          <Card className="span-6" title="Assets mapped by department" sub="Records received from each department's feed">
            <RankBars rows={DEPARTMENTS.filter((d) => d.id !== "pnd").map((d) => ({ key: d.id, label: d.short, value: data.deptStats[d.id].total, color: d.color, icon: d.icon })).sort((a, b) => b.value - a.value).slice(0, 14)} fmt={fmtInt} onClick={(r) => openDept(r.key)} labelWidth={170} />
          </Card>
        </div>

        <Card title="Service coverage by division" sub="Derived by combining departmental layers with population" bodyStyle={{ padding: 0 }}>
          <div className="table-wrap">
            <table className="tbl">
              <thead><tr><th>Division</th><th className="num">Population</th><th className="num">Health facilities / 100k</th><th className="num">Govt schools / 10k</th><th>Functional water schemes & RO</th><th className="num">ADP per capita (Rs)</th><th className="num">Delayed schemes</th></tr></thead>
              <tbody>
                {divRows.map((r) => (
                  <tr key={r.dv.id}>
                    <td style={{ fontWeight: 700 }}>{r.dv.name}</td>
                    <td className="num">{fmtCompact(r.pop)}</td>
                    <td className="num">{r.healthPer100k.toFixed(1)}</td>
                    <td className="num">{r.schoolsPer10k.toFixed(1)}</td>
                    <td><div style={{ display: "flex", alignItems: "center", gap: 8 }}><div className="bar-mini" style={{ width: 120 }}><i style={{ width: `${r.waterOk}%`, background: r.waterOk < 60 ? "var(--critical)" : "var(--good)" }} /></div>{fmtPct(r.waterOk)}</div></td>
                    <td className="num">{fmtInt(r.perCapita)}</td>
                    <td className="num" style={{ color: "var(--critical)", fontWeight: 700 }}>{r.delayed}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <p className="muted small" style={{ marginTop: 14 }}>All figures shown are synthetic demonstration data generated for this prototype; facility locations and values are illustrative and are not official statistics.</p>
      </div>
    </div>
  );
}

export { DEPT_BY_ID };
