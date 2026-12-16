import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Download, ChevronLeft, ChevronRight } from "lucide-react";
import { downloadCSV, fmtInt } from "../lib/format";

export default function DataTable({ columns, rows, pageSize = 20, onRowClick, exportName, initialSort, maxHeight = 560 }) {
  const [sort, setSort] = useState(initialSort || null); // {key, dir}
  const [page, setPage] = useState(0);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    const get = col?.sortValue || ((r) => r[sort.key]);
    return [...rows].sort((a, b) => {
      const x = get(a), y = get(b);
      if (x == null) return 1;
      if (y == null) return -1;
      return (x > y ? 1 : x < y ? -1 : 0) * (sort.dir === "asc" ? 1 : -1);
    });
  }, [rows, sort, columns]);
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const p = Math.min(page, pages - 1);
  const view = sorted.slice(p * pageSize, (p + 1) * pageSize);
  const toggle = (k) => setSort((s) => (s?.key === k ? { key: k, dir: s.dir === "asc" ? "desc" : "asc" } : { key: k, dir: "desc" }));

  return (
    <div>
      <div className="table-wrap" style={{ maxHeight }}>
        <table className="tbl">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key} className={`${c.num ? "num" : ""} sortable`} onClick={() => toggle(c.key)} style={c.width ? { width: c.width } : undefined}>
                  {c.label}
                  {sort?.key === c.key && (sort.dir === "asc" ? <ArrowUp size={11} style={{ marginLeft: 4 }} /> : <ArrowDown size={11} style={{ marginLeft: 4 }} />)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {view.map((r, i) => (
              <tr key={r.id || i} className={onRowClick ? "clickable" : ""} onClick={onRowClick ? () => onRowClick(r) : undefined}>
                {columns.map((c) => <td key={c.key} className={`${c.num ? "num" : ""} ${c.cls || ""}`}>{c.render ? c.render(r) : r[c.key]}</td>)}
              </tr>
            ))}
            {!view.length && <tr><td colSpan={columns.length} className="muted" style={{ padding: 20, textAlign: "center" }}>No records match the filters.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="pager">
        <span>{fmtInt(sorted.length)} records{pages > 1 ? ` · page ${p + 1} of ${pages}` : ""}</span>
        <span style={{ display: "flex", gap: 6 }}>
          {exportName && <button className="btn sm" onClick={() => downloadCSV(`${exportName}.csv`, sorted, columns.filter((c) => c.csv !== false).map((c) => ({ label: c.label, key: c.key, csv: c.csvValue })))}><Download size={13} /> Export CSV</button>}
          <button className="btn sm" disabled={p === 0} onClick={() => setPage(p - 1)} aria-label="Previous page"><ChevronLeft size={14} /></button>
          <button className="btn sm" disabled={p >= pages - 1} onClick={() => setPage(p + 1)} aria-label="Next page"><ChevronRight size={14} /></button>
        </span>
      </div>
    </div>
  );
}
