import { useMemo, useState } from "react";
import { Check, Minus, ChevronRight, ChevronDown, Search } from "lucide-react";
import { buildTree, setNode, onlyNode, allOff, matches, SEP } from "../lib/facets";
import { fmtInt } from "../lib/format";

/**
 * Drop-down checklists under a layer: one block per facet. Tree facets
 * (Barrage > Canal system > Canal) expand level by level, like the
 * Irrigation Department portal's layer menu.
 */
export default function FacetFilter({ layer, features, layerFilter, onChange, focusDistrict, color }) {
  return (
    <div className="facets" onClick={(e) => e.stopPropagation()}>
      {layer.facets.map((fc) => (
        <Facet key={fc.key} layer={layer} facet={fc} features={features} layerFilter={layerFilter} focusDistrict={focusDistrict} color={color}
          onChange={(off) => onChange({ ...(layerFilter || {}), [fc.key]: off })} />
      ))}
    </div>
  );
}

function Facet({ layer, facet, features, layerFilter, focusDistrict, color, onChange }) {
  const tree = useMemo(() => buildTree(features, layer, facet, layerFilter, focusDistrict), [features, layer, facet, layerFilter, focusDistrict]);
  const [open, setOpen] = useState(() => new Set());
  const [q, setQ] = useState("");
  const off = layerFilter?.[facet.key];
  const s = q.trim().toLowerCase();
  const leaves = useMemo(() => { let n = 0; const walk = (ns) => ns.forEach((x) => (x.children.length ? walk(x.children) : n++)); walk(tree); return n; }, [tree]);
  const toggleOpen = (k) => { const n = new Set(open); n.has(k) ? n.delete(k) : n.add(k); setOpen(n); };

  // Checkbox state comes from this facet alone; the count shows the combined effect of all facets.
  const offKeys = off ? [...off] : [];
  const renderNode = (n, ancestorOff = false) => {
    if (!matches(n, s)) return null;
    const own = ancestorOff || off?.has(n.key);
    const state = own ? "off" : offKeys.some((k) => k.startsWith(n.key + SEP)) ? "part" : "on";
    const kids = n.children.length > 0;
    const isOpen = kids && (open.has(n.key) || (!!s && n.children.some((c) => matches(c, s))));
    return (
      <div key={n.key}>
        <div className="fc-row" style={{ paddingLeft: 4 + n.depth * 16 }} role="checkbox" aria-checked={state === "on" ? "true" : state === "part" ? "mixed" : "false"}
          onClick={() => onChange(setNode(off, tree, n.key, state !== "on"))}>
          {kids ? (
            <button className="fc-twisty" onClick={(e) => { e.stopPropagation(); toggleOpen(n.key); }} aria-label={isOpen ? "Collapse" : "Expand"}>
              {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            </button>
          ) : <span className="fc-twisty" />}
          <span className={`check sm ${state}`} style={state !== "off" ? { background: color } : undefined}>
            {state === "on" && <Check size={10} strokeWidth={3.5} />}
            {state === "part" && <Minus size={10} strokeWidth={3.5} />}
          </span>
          <span className="fc-label" title={n.label}>{n.label}</span>
          <button className="fc-only" onClick={(e) => { e.stopPropagation(); onChange(onlyNode(tree, n.key)); }} title={`Show only ${n.label}`}>only</button>
          <span className="cnt">{n.visible === n.count ? fmtInt(n.count) : `${fmtInt(n.visible)}/${fmtInt(n.count)}`}</span>
        </div>
        {isOpen && n.children.map((c) => renderNode(c, own))}
      </div>
    );
  };

  return (
    <div className="fc-block">
      <div className="fc-head">
        <span>{facet.label}</span>
        <button onClick={() => onChange(new Set())}>All</button>
        <button onClick={() => onChange(allOff(tree))}>None</button>
      </div>
      {leaves > 12 && (
        <div className="fc-search">
          <Search size={12} />
          <input placeholder={`Find in ${facet.label.toLowerCase()}...`} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      )}
      <div className="fc-list">{tree.map((n) => renderNode(n))}</div>
    </div>
  );
}
