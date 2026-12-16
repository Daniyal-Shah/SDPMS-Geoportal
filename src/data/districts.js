// Sindh: 6 divisions, 30 districts (post-2020 administrative set).
// Populations are rounded approximations of Census 2023 figures, used for
// per-capita indicators in the DEMO only. Replace with Sindh Bureau of Statistics data.

export const DIVISIONS = [
  { id: "karachi", name: "Karachi" },
  { id: "hyderabad", name: "Hyderabad" },
  { id: "mirpurkhas", name: "Mirpurkhas" },
  { id: "sukkur", name: "Sukkur" },
  { id: "larkana", name: "Larkana" },
  { id: "sba", name: "Shaheed Benazirabad" },
];

// hq: [lng, lat]
export const DISTRICTS = [
  { id: "karachi-central", name: "Karachi Central", division: "karachi", population: 3822000, hq: [67.045, 24.93] },
  { id: "karachi-east", name: "Karachi East", division: "karachi", population: 3921000, hq: [67.095, 24.905] },
  { id: "karachi-south", name: "Karachi South", division: "karachi", population: 2329000, hq: [67.022, 24.852] },
  { id: "karachi-west", name: "Karachi West", division: "karachi", population: 2679000, hq: [66.99, 24.955] },
  { id: "keamari", name: "Keamari", division: "karachi", population: 2068000, hq: [66.97, 24.92] },
  { id: "korangi", name: "Korangi", division: "karachi", population: 3128000, hq: [67.135, 24.835] },
  { id: "malir", name: "Malir", division: "karachi", population: 2432000, hq: [67.205, 24.895] },

  { id: "hyderabad", name: "Hyderabad", division: "hyderabad", population: 2432000, hq: [68.368, 25.392] },
  { id: "jamshoro", name: "Jamshoro", division: "hyderabad", population: 1117000, hq: [68.28, 25.43] },
  { id: "matiari", name: "Matiari", division: "hyderabad", population: 849000, hq: [68.446, 25.597] },
  { id: "tando-allahyar", name: "Tando Allahyar", division: "hyderabad", population: 922000, hq: [68.718, 25.462] },
  { id: "tando-muhammad-khan", name: "Tando Muhammad Khan", division: "hyderabad", population: 727000, hq: [68.538, 25.123] },
  { id: "thatta", name: "Thatta", division: "hyderabad", population: 1083000, hq: [67.924, 24.747] },
  { id: "sujawal", name: "Sujawal", division: "hyderabad", population: 839000, hq: [68.08, 24.606] },
  { id: "badin", name: "Badin", division: "hyderabad", population: 1947000, hq: [68.837, 24.656] },
  { id: "dadu", name: "Dadu", division: "hyderabad", population: 1742000, hq: [67.777, 26.731] },

  { id: "mirpurkhas", name: "Mirpurkhas", division: "mirpurkhas", population: 1681000, hq: [69.012, 25.527] },
  { id: "umerkot", name: "Umerkot", division: "mirpurkhas", population: 1159000, hq: [69.742, 25.362] },
  { id: "tharparkar", name: "Tharparkar", division: "mirpurkhas", population: 1778000, hq: [69.8, 24.74] },

  { id: "sukkur", name: "Sukkur", division: "sukkur", population: 1639000, hq: [68.857, 27.705] },
  { id: "khairpur", name: "Khairpur", division: "sukkur", population: 2598000, hq: [68.76, 27.53] },
  { id: "ghotki", name: "Ghotki", division: "sukkur", population: 1772000, hq: [69.316, 28.007] },

  { id: "larkana", name: "Larkana", division: "larkana", population: 1784000, hq: [68.212, 27.558] },
  { id: "kambar-shahdadkot", name: "Kambar Shahdadkot", division: "larkana", population: 1514000, hq: [68.0, 27.588] },
  { id: "shikarpur", name: "Shikarpur", division: "larkana", population: 1386000, hq: [68.638, 27.957] },
  { id: "jacobabad", name: "Jacobabad", division: "larkana", population: 1174000, hq: [68.437, 28.281] },
  { id: "kashmore", name: "Kashmore", division: "larkana", population: 1233000, hq: [69.18, 28.24] },

  { id: "shaheed-benazirabad", name: "Shaheed Benazirabad", division: "sba", population: 1845000, hq: [68.41, 26.248] },
  { id: "naushahro-feroze", name: "Naushahro Feroze", division: "sba", population: 1777000, hq: [68.122, 26.84] },
  { id: "sanghar", name: "Sanghar", division: "sba", population: 2308000, hq: [68.948, 26.046] },
];

export const DISTRICT_BY_ID = Object.fromEntries(DISTRICTS.map((d) => [d.id, d]));
export const DIVISION_BY_ID = Object.fromEntries(DIVISIONS.map((d) => [d.id, d]));
export const SINDH_POPULATION = DISTRICTS.reduce((s, d) => s + d.population, 0);
export const SINDH_BOUNDS = [[66.35, 23.6], [71.25, 28.55]];
