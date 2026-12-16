const nf0 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

export const fmtInt = (n) => (n == null || Number.isNaN(n) ? "-" : nf0.format(Math.round(n)));
export const fmt1 = (n) => (n == null || Number.isNaN(n) ? "-" : nf1.format(n));

export function fmtCompact(n) {
  if (n == null || Number.isNaN(n)) return "-";
  const a = Math.abs(n);
  if (a >= 1e9) return nf1.format(n / 1e9) + " bn";
  if (a >= 1e6) return nf1.format(n / 1e6) + " M";
  if (a >= 1e4) return nf1.format(n / 1e3) + " k";
  return nf0.format(n);
}

/** Rupees given in millions -> "Rs 12.4 bn" / "Rs 350 M" */
export function fmtRsM(m, { short = false } = {}) {
  if (m == null || Number.isNaN(m)) return "-";
  if (Math.abs(m) >= 1000) return `${short ? "" : "Rs "}${nf1.format(m / 1000)} bn`;
  return `${short ? "" : "Rs "}${nf0.format(m)} M`;
}
export const fmtPct = (v, digits = 0) => (v == null || Number.isNaN(v) ? "-" : `${v.toFixed(digits)}%`);
export const pct = (a, b) => (b ? (a / b) * 100 : 0);

export function labelize(key) {
  return key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/Pct$/i, " %")
    .replace(/^./, (c) => c.toUpperCase());
}

export function downloadCSV(filename, rows, columns) {
  const esc = (v) => {
    if (v == null) return "";
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = columns.map((c) => esc(c.label)).join(",");
  const body = rows.map((r) => columns.map((c) => esc(c.csv ? c.csv(r) : r[c.key])).join(",")).join("\n");
  const blob = new Blob(["﻿" + head + "\n" + body], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
