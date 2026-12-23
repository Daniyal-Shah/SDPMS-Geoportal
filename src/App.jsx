import { useEffect, useState } from "react";
import { Moon, SunMedium, Maximize2, Minimize2 } from "lucide-react";
import Icon from "./components/Icon";
import { loadAll } from "./lib/data";
import { DEFAULT_LAYERS } from "./config/catalog";
import { fmtInt } from "./lib/format";
import { anchorOf } from "./lib/geo";
import AtlasPage from "./pages/AtlasPage";
import OverviewPage from "./pages/OverviewPage";
import DepartmentsPage from "./pages/DepartmentsPage";
import DistrictsPage from "./pages/DistrictsPage";
import PortfolioPage from "./pages/PortfolioPage";
import IntegrationPage from "./pages/IntegrationPage";

const PAGES = [
  { id: "overview", name: "Executive Overview", icon: "LayoutDashboard" },
  { id: "atlas", name: "GIS Atlas", icon: "Map" },
  { id: "departments", name: "Departments", icon: "Building2" },
  { id: "districts", name: "Districts", icon: "MapPinned" },
  { id: "portfolio", name: "Development Portfolio", icon: "ClipboardList" },
  { id: "integration", name: "Data Integration", icon: "Network" },
];

const readTheme = () => {
  try { return localStorage.getItem("sdpms-theme") || "light"; } catch { return "light"; }
};
const readPage = () => {
  const h = window.location.hash.replace("#/", "").split("?")[0];
  return PAGES.some((p) => p.id === h) ? h : "overview";
};

export default function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [progress, setProgress] = useState(0);
  const [page, setPage] = useState(readPage);
  const [theme, setTheme] = useState(readTheme);
  const [fs, setFs] = useState(false);
  const [atlas, setAtlas] = useState({ active: new Set(DEFAULT_LAYERS), focusDistrict: null, selected: null, flyTo: null });
  const [deptFocus, setDeptFocus] = useState(null);
  const [districtFocus, setDistrictFocus] = useState("karachi-central");

  useEffect(() => { loadAll(setProgress).then(setData).catch((e) => setError(String(e))); }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("sdpms-theme", theme); } catch { /* storage unavailable */ }
  }, [theme]);
  useEffect(() => {
    window.location.hash = `/${page}`;
  }, [page]);
  useEffect(() => {
    const onHash = () => setPage(readPage());
    const onFs = () => setFs(!!document.fullscreenElement);
    window.addEventListener("hashchange", onHash);
    document.addEventListener("fullscreenchange", onFs);
    return () => { window.removeEventListener("hashchange", onHash); document.removeEventListener("fullscreenchange", onFs); };
  }, []);

  const go = (p) => setPage(p);
  const openInAtlas = ({ layers, district, select } = {}) => {
    setAtlas((a) => ({
      ...a,
      active: layers ? new Set(layers) : a.active,
      filters: layers ? {} : a.filters,
      focusDistrict: district !== undefined ? district : a.focusDistrict,
      selected: select ? { featureId: select } : district ? { district } : null,
      flyTo: select && data?.featureById.get(select) ? { center: anchorOf(data.featureById.get(select).feature.geometry), zoom: data.featureById.get(select).feature.geometry.type === "Point" ? 12.5 : 10, n: Date.now() } : a.flyTo,
    }));
    setPage("atlas");
  };
  const openDistrictProfile = (id) => { setDistrictFocus(id); setPage("districts"); };
  const openDept = (id) => { setDeptFocus(id); setPage("departments"); };
  const toggleFs = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());

  return (
    <div className="app">
      <header className="header">
        <img className="emblem" src="/emblem.svg" alt="" />
        <div className="titles">
          <div className="gov">Government of Sindh · Planning &amp; Development Department</div>
          <div className="title">SDPMS GeoPortal<span>Integrated Provincial GIS &amp; Departmental Dashboard</span></div>
        </div>
        <div className="spacer" />
        <div className="meta">
          <span className="pill-demo" title="Irrigation layers are real Irrigation Department data; all other figures are synthetic demonstration data">DEMO DATA · IRRIGATION IS REAL</span>
          <span className="asof">Data as of 15 Dec 2026</span>
          <button className="icon-btn" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} title="Toggle dark mode" aria-label="Toggle dark mode">{theme === "dark" ? <SunMedium size={16} /> : <Moon size={16} />}</button>
          <button className="icon-btn" onClick={toggleFs} title="Presentation (full screen)" aria-label="Toggle full screen">{fs ? <Minimize2 size={16} /> : <Maximize2 size={16} />}</button>
        </div>
      </header>
      <nav className="nav">
        {PAGES.map((p) => (
          <button key={p.id} className={page === p.id ? "active" : ""} onClick={() => go(p.id)}>
            <Icon name={p.icon} size={16} /> {p.name}
          </button>
        ))}
        {data && <div className="nav-right">{fmtInt(data.totalAssets + data.schemes.length)} geo-referenced records · 25 departmental feeds · 30 districts</div>}
      </nav>
      <main className="main">
        {error && <div className="loading"><div className="box"><b>Could not load data</b><div className="muted">{error}</div></div></div>}
        {!data && !error && (
          <div className="loading"><div className="box"><div className="spinner" /><b>Loading departmental datasets…</b><div className="muted">{Math.round(progress * 100)}%</div></div></div>
        )}
        {data && page === "overview" && <OverviewPage data={data} openInAtlas={openInAtlas} openDistrictProfile={openDistrictProfile} openDept={openDept} go={go} />}
        {data && page === "atlas" && <AtlasPage data={data} theme={theme} atlas={atlas} setAtlas={setAtlas} openDistrictProfile={openDistrictProfile} />}
        {data && page === "departments" && <DepartmentsPage data={data} focus={deptFocus} setFocus={setDeptFocus} openInAtlas={openInAtlas} />}
        {data && page === "districts" && <DistrictsPage data={data} districtId={districtFocus} setDistrictId={setDistrictFocus} openInAtlas={openInAtlas} />}
        {data && page === "portfolio" && <PortfolioPage data={data} openInAtlas={openInAtlas} />}
        {data && page === "integration" && <IntegrationPage data={data} openDept={openDept} />}
      </main>
    </div>
  );
}
