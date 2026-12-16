import { fmtInt, fmtRsM, fmt1 } from "../lib/format";
import { DISTRICT_BY_ID } from "../data/districts";

// Display labels / formatters for attribute keys. Unknown keys fall back to a
// humanised key name, so new departmental fields show up automatically.
export const FIELDS = {
  id: { label: "Record ID" },
  semis: { label: "SEMIS code" },
  adpNo: { label: "ADP No." },
  sector: { label: "Sector / Dept." },
  category: { label: "Category" },
  type: { label: "Type" },
  level: { label: "Level" },
  gender: { label: "Gender" },
  status: { label: "Status" },
  condition: { label: "Condition" },
  district: { label: "District", fmt: (v) => DISTRICT_BY_ID[v]?.name || v },
  districts: { label: "Districts traversed", fmt: (v) => String(v).split(",").map((d) => DISTRICT_BY_ID[d]?.name || d).join(", ") },
  tehsil: { label: "Taluka / Tehsil" },
  beds: { label: "Beds", fmt: fmtInt },
  doctors: { label: "Doctors", fmt: fmtInt },
  nurses: { label: "Nurses / LHVs", fmt: fmtInt },
  opdMonthly: { label: "OPD / month", fmt: fmtInt },
  management: { label: "Managed by" },
  solarised: { label: "Solarised" },
  enrolment: { label: "Enrolment", fmt: fmtInt },
  girls: { label: "of which girls", fmt: fmtInt },
  teachers: { label: "Teachers", fmt: fmtInt },
  classrooms: { label: "Classrooms", fmt: fmtInt },
  drinkingWater: { label: "Drinking water" },
  boundaryWall: { label: "Boundary wall" },
  costM: { label: "Approved cost (PC-I)", fmt: (v) => fmtRsM(v) },
  allocationM: { label: "Allocation 2026-27", fmt: (v) => fmtRsM(v) },
  releasedM: { label: "Released (to date)", fmt: (v) => fmtRsM(v) },
  expenditureM: { label: "Expenditure 2026-27", fmt: (v) => fmtRsM(v) },
  cumExpenditureM: { label: "Cumulative expenditure", fmt: (v) => fmtRsM(v) },
  physicalPct: { label: "Physical progress", fmt: (v) => `${v}%` },
  financialPct: { label: "Financial progress", fmt: (v) => `${v}%` },
  approvalForum: { label: "Approval forum" },
  funding: { label: "Funding source" },
  startYear: { label: "Start (FY)" },
  completionYear: { label: "Planned completion (FY)" },
  lastInspection: { label: "Last M&E inspection" },
  linkedAssetName: { label: "Linked asset" },
  lengthKm: { label: "Length", fmt: (v) => `${fmt1(v)} km` },
  areaKm2: { label: "Area", fmt: (v) => `${fmt1(v)} km²` },
  capacityMW: { label: "Capacity", fmt: (v) => `${fmt1(v)} MW` },
  capacityGPD: { label: "Capacity", fmt: (v) => `${fmtInt(v)} gallons/day` },
  capacityTons: { label: "Capacity", fmt: (v) => `${fmtInt(v)} tonnes` },
  capacityTPD: { label: "Capacity", fmt: (v) => `${fmtInt(v)} tonnes/day` },
  capacityMVA: { label: "Capacity", fmt: (v) => `${fmtInt(v)} MVA` },
  designDischargeCusecs: { label: "Design discharge", fmt: (v) => `${fmtInt(v)} cusecs` },
  dischargeCusecs: { label: "Discharge", fmt: (v) => `${fmtInt(v)} cusecs` },
  commandAreaMAcres: { label: "Command area", fmt: (v) => (v == null ? "-" : `${fmt1(v)} M acres`) },
  linedPct: { label: "Lined", fmt: (v) => `${v}%` },
  beneficiaries: { label: "Beneficiaries", fmt: fmtInt },
  populationServed: { label: "Population served", fmt: fmtInt },
  budgetM: { label: "Annual budget", fmt: (v) => fmtRsM(v) },
  ownRevenueM: { label: "Own-source revenue", fmt: (v) => fmtRsM(v) },
  firs2026: { label: "FIRs registered (2026)", fmt: fmtInt },
  sanctionedStrength: { label: "Sanctioned strength", fmt: fmtInt },
  actualStrength: { label: "Actual strength", fmt: fmtInt },
  authorisedCapacity: { label: "Authorised capacity", fmt: fmtInt },
  inmates: { label: "Inmates", fmt: fmtInt },
  occupancyPct: { label: "Occupancy", fmt: (v) => `${v}%` },
  annualVisitors: { label: "Annual visitors", fmt: fmtInt },
  dailyRidership: { label: "Daily ridership", fmt: fmtInt },
  dailyRiders: { label: "Daily riders", fmt: fmtInt },
  aadt: { label: "Avg. daily traffic", fmt: fmtInt },
  progressPct: { label: "Progress", fmt: (v) => `${v}%` },
  housesTarget: { label: "Houses (target)", fmt: fmtInt },
  housesCompleted: { label: "Houses completed", fmt: fmtInt },
  storageAF: { label: "Storage", fmt: (v) => `${fmtInt(v)} acre-ft` },
  updated: { label: "Last updated" },
  codYear: { label: "Commercial operation" },
  reservesBT: { label: "Reserves", fmt: (v) => `${v} bn tonnes` },
  annualOutputMT: { label: "Annual output", fmt: (v) => `${v} M tonnes` },
  areaAcres: { label: "Area", fmt: (v) => `${fmt1(v)} acres` },
  areaHa: { label: "Area", fmt: (v) => `${fmtInt(v)} ha` },
  spanM: { label: "Span", fmt: (v) => `${fmtInt(v)} m` },
  coveredAreaSqft: { label: "Covered area", fmt: (v) => `${fmtInt(v)} sq ft` },
  procuredTons2026: { label: "Procured 2026", fmt: (v) => `${fmtInt(v)} t` },
  targetTons: { label: "Procurement target", fmt: (v) => `${fmtInt(v)} t` },
  stockTons: { label: "Current stock", fmt: (v) => `${fmtInt(v)} t` },
  saplingsStock: { label: "Saplings in stock", fmt: fmtInt },
  fryProductionM: { label: "Fry production", fmt: (v) => `${v} M` },
};

// Keys never shown in the generic attribute table.
export const HIDDEN = new Set(["name", "lineColor", "linkedAsset", "linkedLayer", "photos", "line", "dept"]);

export function fieldLabel(k) {
  return FIELDS[k]?.label || k.replace(/([a-z])([A-Z0-9])/g, "$1 $2").replace(/^./, (c) => c.toUpperCase());
}
export function fieldValue(k, v) {
  if (v == null || v === "") return "-";
  const f = FIELDS[k]?.fmt;
  if (f) return f(v);
  if (typeof v === "number") return fmtInt(v);
  return String(v);
}
