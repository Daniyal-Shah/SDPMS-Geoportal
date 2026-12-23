/**
 * Sub-layer filters ("facets"), modelled on the Irrigation Department GIS
 * portal's layer menu: each layer can be split by one field (a checklist) or a
 * chain of fields (a tree such as Barrage > Canal system > Canal).
 *
 * Filter state per layer: { [facet.key]: Set<nodeKey> } holding the nodes the
 * user switched OFF. A node key is the path of values joined by SEP; a feature
 * is hidden when any prefix of its path is switched off. An empty state means
 * "show everything", so new data shows by default.
 */
export const SEP = "\u001f";
const MISSING = "Not recorded";

// Upstream-to-downstream and good-to-bad orderings read better than counts.
const FIRST = ["Guddu", "Sukkur", "Kotri", "Guddu Barrage", "Sukkur Barrage", "Kotri Barrage", "Operational", "Main Canal", "Branch Canal", "Distributary", "Minor", "Wah", "Canal"];
const LAST = ["Not traced", "Unknown", MISSING, "Drainage network", "Other", "Other drains & dhoros", "Other bunds", "Channel"];
const rank = (v) => (FIRST.includes(v) ? FIRST.indexOf(v) - 100 : LAST.includes(v) ? 100 + LAST.indexOf(v) : 0);

export const valueOf = (props, field) => {
  const v = props[field];
  return v == null || v === "" ? MISSING : String(v);
};
export const pathOf = (props, facet) => facet.fields.map((f) => valueOf(props, f));

/** True when the feature is switched off by this facet's state. */
function hiddenBy(props, facet, off) {
  if (!off || !off.size) return false;
  let k = "";
  for (const f of facet.fields) {
    k = k ? k + SEP + valueOf(props, f) : valueOf(props, f);
    if (off.has(k)) return true;
  }
  return false;
}

export function isHidden(props, layer, layerFilter) {
  if (!layerFilter || !layer.facets) return false;
  return layer.facets.some((fc) => hiddenBy(props, fc, layerFilter[fc.key]));
}

export const hasActiveFilter = (layerFilter) => !!layerFilter && Object.values(layerFilter).some((s) => s && s.size);

/** Ids of features the filter hides (for the map's filter expression). */
export function hiddenIds(features, layer, layerFilter) {
  if (!hasActiveFilter(layerFilter)) return [];
  const out = [];
  for (const f of features) if (isHidden(f.properties, layer, layerFilter)) out.push(f.properties.id);
  return out;
}

export function visibleFeatureCount(features, layer, layerFilter, focusDistrict) {
  let n = 0;
  for (const f of features) {
    const p = f.properties;
    if (focusDistrict && !(p.district === focusDistrict || (p.districts || "").includes(focusDistrict))) continue;
    if (!isHidden(p, layer, layerFilter)) n++;
  }
  return n;
}

/**
 * Build the checklist tree for one facet. Each node: { key, label, depth,
 * count, visible, children }. `visible` respects every facet of the layer, so a
 * node reads "partly on" when another facet hides some of its features.
 */
export function buildTree(features, layer, facet, layerFilter, focusDistrict) {
  const root = { key: "", children: new Map(), count: 0, visible: 0 };
  for (const f of features) {
    const p = f.properties;
    if (focusDistrict && !(p.district === focusDistrict || (p.districts || "").includes(focusDistrict))) continue;
    const vis = !isHidden(p, layer, layerFilter);
    let node = root;
    let key = "";
    facet.fields.forEach((field, depth) => {
      const label = valueOf(p, field);
      key = key ? key + SEP + label : label;
      let child = node.children.get(label);
      if (!child) node.children.set(label, (child = { key, label, depth, field, children: new Map(), count: 0, visible: 0 }));
      child.count++;
      if (vis) child.visible++;
      node = child;
    });
  }
  const finish = (node) => {
    const kids = [...node.children.values()].map(finish);
    const alpha = kids[0]?.field === "name";
    kids.sort((a, b) => rank(a.label) - rank(b.label) || (alpha ? a.label.localeCompare(b.label) : b.count - a.count || a.label.localeCompare(b.label)));
    return { ...node, children: kids };
  };
  return finish(root).children;
}

const descendantsOf = (key) => (k) => k.startsWith(key + SEP);

/** Switch a node on or off; returns the facet's new "off" set. */
export function setNode(off, tree, key, show) {
  const next = new Set([...(off || [])].filter((k) => k !== key && !descendantsOf(key)(k)));
  if (!show) {
    next.add(key);
    return next;
  }
  // Turning a node on under a switched-off ancestor: open the ancestor up and
  // switch its other children off explicitly, so only this branch comes back.
  const parts = key.split(SEP);
  let level = tree;
  for (let i = 0; i < parts.length - 1; i++) {
    const anc = parts.slice(0, i + 1).join(SEP);
    const node = level.find((n) => n.key === anc);
    if (!node) break;
    if (next.has(anc)) {
      next.delete(anc);
      const onPath = parts.slice(0, i + 2).join(SEP);
      for (const c of node.children) if (c.key !== onPath) next.add(c.key);
    }
    level = node.children;
  }
  return next;
}

/** Show only this node: everything else in the facet goes off. */
export function onlyNode(tree, key) {
  const parts = key.split(SEP);
  const off = new Set();
  let level = tree;
  for (let i = 0; i < parts.length; i++) {
    const onPath = parts.slice(0, i + 1).join(SEP);
    for (const n of level) if (n.key !== onPath) off.add(n.key);
    const node = level.find((n) => n.key === onPath);
    if (!node) break;
    level = node.children;
  }
  return off;
}

export const allOff = (tree) => new Set(tree.map((n) => n.key));

/** Does the node or any descendant match the search text? */
export function matches(node, s) {
  if (!s) return true;
  if (node.label.toLowerCase().includes(s)) return true;
  return node.children.some((c) => matches(c, s));
}
