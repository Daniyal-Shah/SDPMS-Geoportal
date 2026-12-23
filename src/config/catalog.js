// =============================================================================
// SDPMS GeoPortal - Department & Data-Layer Catalog
// -----------------------------------------------------------------------------
// Every department that contributes data is declared here once. Each data layer
// maps 1:1 to a dataset file in /public/data/layers/<layer-id>.json (GeoJSON).
// When a department's real feed is ready, replace that file (or point `source`
// at the department API) - the map, dashboards and tables pick it up unchanged.
// =============================================================================

export const SECTORS = [
  { id: "development", name: "Development Portfolio" },
  { id: "social", name: "Social Services" },
  { id: "infrastructure", name: "Infrastructure & Mobility" },
  { id: "water", name: "Water, Irrigation & Energy" },
  { id: "economic", name: "Economy & Livelihoods" },
  { id: "environment", name: "Environment & Heritage" },
  { id: "governance", name: "Governance & Public Safety" },
];

// Status vocabularies shared by many layers.
export const FUNCTIONAL = ["Functional", "Partially Functional", "Non-Functional"];
export const SCHEME_STATUS = ["Completed", "Ongoing", "Delayed", "New"];
export const SCHEME_STATUS_COLOR = {
  Completed: "#0ca30c",
  Ongoing: "#2a78d6",
  Delayed: "#d03b3b",
  New: "#6250d6",
};
export const CANAL_CLASS_COLOR = {
  "Main Canal": "#0b4a85",
  "Branch Canal": "#1d6fb8",
  Distributary: "#3b8fe0",
  Minor: "#63a6ee",
  Wah: "#4f9be8",
  Channel: "#8fbff3",
};
export const ROAD_CONDITION_COLOR = {
  Good: "#0ca30c",
  Fair: "#eda100",
  Poor: "#d03b3b",
  "Under Construction": "#6250d6",
};

const L = (id, name, geom, icon, extra = {}) => ({ id, name, geom, icon, ...extra });

/**
 * Facet = a way to switch sub-sets of a layer on and off (like the Irrigation
 * Department portal's layer menu). One field gives a flat checklist; several
 * fields give a tree, e.g. Barrage > Canal system > Canal.
 */
const F = (fields, label) => ({ key: [].concat(fields).join(">"), fields: [].concat(fields), label });
const F_SYSTEM_TREE = F(["barrage", "canalSystem", "name"], "Barrage & canal system");
const F_SYSTEM_TREE_SHORT = F(["barrage", "canalSystem"], "Barrage & canal system");

export const DEPARTMENTS = [
  {
    id: "pnd",
    name: "Planning & Development Department",
    short: "P&D (ADP Schemes)",
    sector: "development",
    color: "#0f7a4a",
    icon: "ClipboardList",
    website: "https://pnd.sindh.gov.pk/",
    source: "SDPMS (live system)",
    description: "Annual Development Programme schemes with approval, release, expenditure and physical progress - the backbone every departmental layer is compared against.",
    layers: [
      L("adp-schemes", "ADP Development Schemes", "point", "ClipboardList", { styleBy: "status" }),
    ],
  },
  {
    id: "health",
    name: "Health Department",
    short: "Health",
    sector: "social",
    color: "#dc2626",
    icon: "HeartPulse",
    website: "https://health.sindh.gov.pk/",
    description: "Public health facilities from tertiary teaching hospitals down to Basic Health Units and MCH centres.",
    layers: [
      L("health-tertiary", "Teaching & Tertiary Hospitals", "point", "Hospital"),
      L("health-dhq", "District HQ Hospitals", "point", "Hospital"),
      L("health-thq", "Taluka HQ Hospitals", "point", "Building2"),
      L("health-rhc", "Rural Health Centres", "point", "Stethoscope"),
      L("health-bhu", "Basic Health Units", "point", "HeartPulse"),
      L("health-mch", "MCH Centres & Dispensaries", "point", "Baby"),
    ],
  },
  {
    id: "sela",
    name: "School Education & Literacy Department",
    short: "School Education",
    sector: "social",
    color: "#2563eb",
    icon: "School",
    website: "https://sindheducation.gov.pk/",
    description: "Government schools (SEMIS) with enrolment, teachers and missing-facility indicators, plus non-formal literacy centres.",
    layers: [
      L("sch-primary", "Primary Schools", "point", "School"),
      L("sch-elementary", "Middle & Elementary Schools", "point", "BookOpen"),
      L("sch-secondary", "High & Higher Secondary Schools", "point", "GraduationCap"),
      L("sch-literacy", "Literacy & Non-Formal Centres", "point", "Library"),
    ],
  },
  {
    id: "college",
    name: "College Education Department",
    short: "College Education",
    sector: "social",
    color: "#4338ca",
    icon: "GraduationCap",
    website: "https://college.sindh.gov.pk/",
    description: "Government degree colleges, higher secondary colleges and cadet colleges.",
    layers: [
      L("col-degree", "Degree Colleges", "point", "GraduationCap"),
      L("col-hsc", "Higher Secondary Colleges", "point", "BookOpen"),
      L("col-cadet", "Cadet Colleges", "point", "Award"),
    ],
  },
  {
    id: "unis",
    name: "Universities & Boards Department",
    short: "Universities & Boards",
    sector: "social",
    color: "#7c3aed",
    icon: "University",
    website: "https://universitiesboards.sindh.gov.pk/",
    description: "Public sector universities, their campuses, and Boards of Intermediate & Secondary Education.",
    layers: [
      L("uni-public", "Public Sector Universities", "point", "University"),
      L("uni-campus", "University Sub-Campuses", "point", "Building"),
      L("uni-boards", "Education Boards (BISE)", "point", "Scale"),
    ],
  },
  {
    id: "stevta",
    name: "Sindh Technical Education & Vocational Training Authority",
    short: "STEVTA",
    sector: "social",
    color: "#a21caf",
    icon: "Wrench",
    website: "https://stevta.gos.pk/",
    description: "Polytechnics, colleges of technology and vocational training centres.",
    layers: [L("tevta-institutes", "Technical & Vocational Institutes", "point", "Wrench")],
  },
  {
    id: "pwd",
    name: "Population Welfare Department",
    short: "Population Welfare",
    sector: "social",
    color: "#db2777",
    icon: "HandHeart",
    website: "https://pwd.sindh.gov.pk/",
    recommended: true,
    description: "Family Welfare Centres and Reproductive Health Services centres.",
    layers: [L("pw-centres", "Family Welfare Centres", "point", "HandHeart")],
  },
  {
    id: "sports",
    name: "Sports & Youth Affairs Department",
    short: "Sports & Youth",
    sector: "social",
    color: "#fb7185",
    icon: "Trophy",
    website: "https://sportsandyouth.sindh.gov.pk/",
    recommended: true,
    description: "Stadiums, sports complexes and youth centres.",
    layers: [L("sp-venues", "Stadiums & Sports Complexes", "point", "Trophy")],
  },
  {
    id: "wsd",
    name: "Works & Services Department",
    short: "Works & Services",
    sector: "infrastructure",
    color: "#ea580c",
    icon: "Construction",
    website: "https://wsd.sindh.gov.pk/",
    description: "Provincial highways, district roads, bridges and government buildings with asset condition.",
    layers: [
      L("ws-highways", "Highways & Motorways", "line", "Route", { styleBy: "condition" }),
      L("ws-roads", "Provincial & District Roads", "line", "Signpost", { styleBy: "condition" }),
      L("ws-bridges", "Bridges", "point", "Milestone"),
      L("ws-buildings", "Govt Buildings & Rest Houses", "point", "Building2"),
    ],
  },
  {
    id: "transport",
    name: "Transport & Mass Transit Department",
    short: "Transport",
    sector: "infrastructure",
    color: "#0891b2",
    icon: "Bus",
    website: "https://transport.sindh.gov.pk/",
    description: "People's Bus Service routes, Pink & EV buses, bus terminals and vehicle inspection centres.",
    layers: [
      L("tr-bus-routes", "People's Bus Service Routes", "line", "Bus"),
      L("tr-terminals", "Bus Terminals & Depots", "point", "Bus"),
      L("tr-veecs", "Vehicle Inspection Centres", "point", "CarFront"),
    ],
  },
  {
    id: "smta",
    name: "Sindh Mass Transit Authority",
    short: "Mass Transit (BRT)",
    sector: "infrastructure",
    color: "#155e75",
    icon: "TrainFront",
    website: "https://smta.sindh.gov.pk/",
    description: "Karachi BRT corridors (Green, Orange, Red, Yellow) and the Karachi Circular Railway.",
    layers: [
      L("smta-corridors", "BRT & KCR Corridors", "line", "TrainFront", { styleBy: "lineColor" }),
      L("smta-stations", "BRT & KCR Stations", "point", "CircleDot"),
    ],
  },
  {
    id: "lgd",
    name: "Local Government Department",
    short: "Local Government",
    sector: "infrastructure",
    color: "#be185d",
    icon: "Landmark",
    website: "https://lgdsindh.gov.pk/",
    description: "Municipal corporations, municipal & town committees, fire stations, solid waste sites and public parks.",
    layers: [
      L("lg-councils", "Municipal & Town Councils", "point", "Landmark"),
      L("lg-fire", "Fire Stations", "point", "Flame"),
      L("lg-swm", "Solid Waste Facilities", "point", "Recycle"),
      L("lg-parks", "Parks & Public Spaces", "point", "Trees"),
    ],
  },
  {
    id: "sit",
    name: "Science & Information Technology Department",
    short: "Science & IT",
    sector: "infrastructure",
    color: "#0ea5e9",
    icon: "Cpu",
    website: "https://istd.sindh.gov.pk/",
    description: "IT parks & incubators, e-governance facilitation centres and public Wi-Fi zones.",
    layers: [
      L("sit-parks", "IT Parks & Incubation Centres", "point", "Cpu"),
      L("sit-centres", "e-Governance Facilitation Centres", "point", "Monitor"),
      L("sit-wifi", "Public Wi-Fi Zones", "point", "Wifi"),
    ],
  },
  {
    id: "irrigation",
    name: "Irrigation Department",
    short: "Irrigation",
    sector: "water",
    color: "#0369a1",
    icon: "Waves",
    website: "https://irrigation.sindh.gov.pk/",
    real: true,
    source: "Irrigation Department GIS file (Irrigation Land.kmz), imported 20 Dec 2026",
    description: "Real data from the Irrigation Department's GIS file: canals and channels, canal command areas, drains, flood bunds, regulators and structures, small dams, SCARP tubewells, drainage pumping stations and lakes.",
    layers: [
      L("irr-canals", "Main & Branch Canals", "line", "Waves", { styleBy: "canalClass", facets: [F_SYSTEM_TREE, F("canalClass", "Canal type")] }),
      L("irr-channels", "Distributaries, Minors & Wahs", "line", "GitBranch", { styleBy: "canalClass", facets: [F_SYSTEM_TREE, F("canalClass", "Channel type")] }),
      L("irr-command", "Canal Command Areas (Deh)", "polygon", "LandPlot", { color: "#0ea5e9", facets: [F(["commandArea", "name"], "Command area")] }),
      L("irr-drains", "Drains (LBOD, RBOD, SCARP)", "line", "Droplet", { color: "#92622f", facets: [F(["drainSystem", "division"], "Drainage system & division"), F("drainClass", "Drain type")] }),
      L("irr-bunds", "Flood Protection Bunds", "line", "Fence", { color: "#57534e", facets: [F(["bundGroup", "name"], "Bunds")] }),
      L("irr-barrages", "Barrages", "point", "Dam", { facets: [F("name", "Barrage")] }),
      L("irr-regulators", "Regulators & Structures", "point", "SlidersHorizontal", { color: "#1d6fb8", facets: [F("type", "Structure type"), F_SYSTEM_TREE_SHORT, F("network", "Network")] }),
      L("irr-dams", "Small Dams", "point", "Mountain", { color: "#0f766e", facets: [F("damType", "Dam type"), F(["locatedAt", "name"], "Location")] }),
      L("irr-tubewells", "SCARP Tubewells", "point", "Droplets", { styleBy: "status", statusColors: { Operational: "#0ca30c", "Non-operational": "#d03b3b", Unknown: "#8b9590" }, facets: [F("status", "Status"), F("division", "SCARP division"), F("waterQuality", "Water quality"), F("power", "Power source")] }),
      L("irr-pumping", "Drainage Pumping Stations", "point", "Fan", { color: "#7c4a1e", facets: [F(["scheme", "name"], "Scheme")] }),
      L("irr-lakes", "Lakes, Reservoirs & Dhands", "polygon", "Waves", { color: "#38bdf8", facets: [F(["type", "name"], "Water body")] }),
    ],
  },
  {
    id: "phe",
    name: "Public Health Engineering & Rural Development Department",
    short: "PHE & RD",
    sector: "water",
    color: "#0d9488",
    icon: "Droplets",
    website: "https://phenrd.sindh.gov.pk/",
    description: "Drinking water supply, drainage & sewerage schemes and RO / filtration plants.",
    layers: [
      L("phe-water", "Water Supply Schemes", "point", "Droplets"),
      L("phe-drainage", "Drainage & Sewerage Schemes", "point", "Workflow"),
      L("phe-ro", "RO & Filtration Plants", "point", "FlaskConical"),
    ],
  },
  {
    id: "energy",
    name: "Energy Department",
    short: "Energy",
    sector: "water",
    color: "#f59e0b",
    icon: "Zap",
    website: "https://www.sindhenergy.gov.pk/",
    description: "Power plants, wind corridor, solar parks, Thar coal blocks and grid stations.",
    layers: [
      L("en-power", "Power Plants", "point", "Factory"),
      L("en-wind", "Wind Farms", "point", "Wind"),
      L("en-solar", "Solar Parks & Solarised Sites", "point", "Sun"),
      L("en-grid", "Grid Stations", "point", "UtilityPole"),
      L("en-coal", "Thar Coal Blocks", "polygon", "Box"),
    ],
  },
  {
    id: "agri",
    name: "Agriculture, Supply & Prices Department",
    short: "Agriculture",
    sector: "economic",
    color: "#65a30d",
    icon: "Wheat",
    website: "https://agri.sindh.gov.pk/",
    description: "Research institutes, extension offices, agricultural markets and soil & water testing labs; district crop statistics.",
    layers: [
      L("ag-research", "Research Institutes & Seed Farms", "point", "Microscope"),
      L("ag-extension", "Agriculture Extension Offices", "point", "Sprout"),
      L("ag-markets", "Agricultural Markets (Mandis)", "point", "Store"),
      L("ag-labs", "Soil & Water Testing Labs", "point", "FlaskConical"),
    ],
  },
  {
    id: "livestock",
    name: "Livestock & Fisheries Department",
    short: "Livestock & Fisheries",
    sector: "economic",
    color: "#92400e",
    icon: "Fish",
    website: "https://livestock.sindh.gov.pk/",
    recommended: true,
    description: "Veterinary hospitals, government livestock farms, fish landing centres and hatcheries.",
    layers: [
      L("ls-vet", "Veterinary Hospitals & Dispensaries", "point", "Stethoscope"),
      L("ls-farms", "Govt Livestock Farms", "point", "Tractor"),
      L("ls-fish", "Fish Landing Centres & Hatcheries", "point", "Fish"),
    ],
  },
  {
    id: "food",
    name: "Food Department",
    short: "Food",
    sector: "economic",
    color: "#ca8a04",
    icon: "Warehouse",
    website: "https://food.sindh.gov.pk/",
    recommended: true,
    description: "Wheat procurement centres and food godowns with storage capacity.",
    layers: [
      L("food-prc", "Wheat Procurement Centres", "point", "Wheat"),
      L("food-godowns", "Food Godowns & Silos", "point", "Warehouse"),
    ],
  },
  {
    id: "forest",
    name: "Forest Department",
    short: "Forests",
    sector: "environment",
    color: "#166534",
    icon: "Trees",
    website: "https://sindhforests.gov.pk/",
    description: "Riverine & irrigated plantations, Indus delta mangroves and forest nurseries.",
    layers: [
      L("fr-forests", "Riverine & Irrigated Forests", "polygon", "TreePine"),
      L("fr-mangroves", "Mangrove Forests (Indus Delta)", "polygon", "Leaf"),
      L("fr-nurseries", "Forest Nurseries", "point", "Sprout"),
    ],
  },
  {
    id: "wildlife",
    name: "Sindh Wildlife Department",
    short: "Wildlife",
    sector: "environment",
    color: "#4d7c0f",
    icon: "Bird",
    website: "https://wildlife.sindh.gov.pk/",
    description: "National parks, wildlife sanctuaries, Ramsar wetlands and the Indus Dolphin Reserve.",
    layers: [
      L("wl-protected", "National Parks & Sanctuaries", "polygon", "PawPrint"),
      L("wl-dolphin", "Indus Dolphin Reserve", "line", "Waves"),
      L("wl-wetlands", "Wetlands & Ramsar Sites", "point", "Bird"),
      L("wl-posts", "Wildlife Offices & Check Posts", "point", "Shield"),
    ],
  },
  {
    id: "culture",
    name: "Culture, Tourism & Antiquities Department",
    short: "Culture & Tourism",
    sector: "environment",
    color: "#c026d3",
    icon: "Castle",
    website: "https://sindhculture.gov.pk/",
    description: "Protected heritage & archaeological sites, museums and tourism facilities.",
    layers: [
      L("cu-heritage", "Heritage & Archaeological Sites", "point", "Castle"),
      L("cu-museums", "Museums & Cultural Centres", "point", "Library"),
      L("cu-tourism", "Tourist Resorts & Facilities", "point", "Tent"),
    ],
  },
  {
    id: "police",
    name: "Sindh Police Department",
    short: "Police",
    sector: "governance",
    color: "#1e3a8a",
    icon: "Shield",
    website: "https://www.sindhpolice.gov.pk/",
    description: "Police stations, district police offices and check posts.",
    layers: [
      L("pol-stations", "Police Stations", "point", "Shield"),
      L("pol-offices", "District Police Offices", "point", "BadgeCheck"),
      L("pol-posts", "Police Check Posts", "point", "Siren"),
    ],
  },
  {
    id: "home",
    name: "Home Department",
    short: "Home",
    sector: "governance",
    color: "#475569",
    icon: "ShieldCheck",
    website: "https://home.sindh.gov.pk/",
    description: "Prisons, Rescue 1122 emergency stations and Safe City surveillance sites.",
    layers: [
      L("home-prisons", "Prisons & Jails", "point", "Gavel"),
      L("home-rescue", "Rescue 1122 Stations", "point", "Ambulance"),
      L("home-safecity", "Safe City Surveillance Sites", "point", "Camera"),
    ],
  },
  {
    id: "rehab",
    name: "Rehabilitation Department (PDMA)",
    short: "Rehabilitation / PDMA",
    sector: "governance",
    color: "#7f1d1d",
    icon: "LifeBuoy",
    website: "https://rehabilitation.sindh.gov.pk/",
    recommended: true,
    description: "Relief warehouses, flood shelters and post-2022 flood housing reconstruction clusters.",
    layers: [
      L("rh-warehouses", "Relief Warehouses & Shelters", "point", "Package"),
      L("rh-housing", "Flood Housing Reconstruction", "point", "House"),
    ],
  },
];

// ---- Derived lookups ---------------------------------------------------------
export const DEPT_BY_ID = Object.fromEntries(DEPARTMENTS.map((d) => [d.id, d]));
export const LAYERS = DEPARTMENTS.flatMap((d) =>
  d.layers.map((l) => ({ ...l, dept: d.id, color: l.color || d.color, real: l.real ?? !!d.real }))
);
export const LAYER_BY_ID = Object.fromEntries(LAYERS.map((l) => [l.id, l]));

// One-click thematic views for presentations.
export const PRESETS = [
  { id: "schemes", name: "Development schemes", icon: "ClipboardList", layers: ["adp-schemes"] },
  { id: "health-edu", name: "Health & education access", icon: "HeartPulse", layers: ["health-tertiary", "health-dhq", "health-thq", "health-rhc", "health-bhu", "sch-secondary", "col-degree", "uni-public"] },
  { id: "connectivity", name: "Roads & mobility", icon: "Route", layers: ["ws-highways", "ws-roads", "ws-bridges", "tr-bus-routes", "tr-terminals", "smta-corridors", "smta-stations"] },
  { id: "water", name: "Water & irrigation", icon: "Waves", layers: ["irr-canals", "irr-channels", "irr-drains", "irr-barrages", "irr-regulators", "irr-lakes"] },
  { id: "irrigation", name: "Irrigation (real data)", icon: "BadgeCheck", layers: ["irr-canals", "irr-channels", "irr-drains", "irr-bunds", "irr-barrages", "irr-dams", "irr-tubewells", "irr-pumping", "irr-lakes"] },
  { id: "energy", name: "Energy & economy", icon: "Zap", layers: ["en-power", "en-wind", "en-solar", "en-grid", "en-coal", "ag-markets", "food-godowns"] },
  { id: "safety", name: "Public safety", icon: "Shield", layers: ["pol-stations", "pol-offices", "home-prisons", "home-rescue", "lg-fire"] },
  { id: "environment", name: "Environment & heritage", icon: "Trees", layers: ["fr-forests", "fr-mangroves", "wl-protected", "wl-dolphin", "wl-wetlands", "cu-heritage", "cu-museums"] },
];

export const DEFAULT_LAYERS = ["adp-schemes", "health-dhq", "health-tertiary", "ws-highways", "irr-canals"];
