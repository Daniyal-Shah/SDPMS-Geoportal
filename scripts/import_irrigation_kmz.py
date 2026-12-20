#!/usr/bin/env python3
"""
Import the Irrigation Department's KMZ (Google Earth export) into SDPMS GeoPortal layers.

    npm run import:irrigation
    # or: python3 scripts/import_irrigation_kmz.py "data-sources/irrigation/Irrigation Land.kmz"

What it does
  1. Reads every folder of the KMZ and classifies each placemark into a portal layer
     (canals, channels, command areas, drains, bunds, regulators/structures, small dams,
     tubewells, drainage pumping stations, lakes/reservoirs, barrages).
  2. Extracts attributes from ExtendedData and from the popup text (KEY = value,
     "Key : value", HTML tables, canal design parameters, dam parameters).
  3. Normalises tubewell status / power / water quality across the ~15 source sheets.
  4. Removes duplicates, fixes swapped coordinates, drops design/scratch folders.
  5. Assigns district and taluka from location, simplifies lines, writes GeoJSON to
     public/data/layers/, re-links demo ADP schemes that pointed at demo irrigation assets,
     and writes docs/irrigation-data-quality.md.

Standard library only. Python 3.9+.
"""
import html
import json
import math
import re
import sys
import zipfile
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "public" / "data"
NS = "{http://www.opengis.net/kml/2.2}"
SOURCE = "Irrigation Department, Govt of Sindh (KMZ, Dec 2026)"

# ----------------------------------------------------------------- exclusions --
EXCLUDE_FOLDERS = {
    "diversion": "Design option (Diversion Option-1)",
    "purposed structure darya khan branch": "Proposed structures (design)",
    "unknown": "Unnamed / unverified features",
    "unknwon ghokti drains": "Unnamed / unverified features",
    "extra": "Unnamed / unverified features",
    "freshwaterproject": "Project location map (design)",
    "roads & canal  railway": "Not irrigation assets",
    "creeks": "Creeks / coastline (not irrigation assets)",
    "sircreek": "Creeks / coastline (not irrigation assets)",
    "nai gaj": "Dam design drawings",
    "dredgging": "Works site (dredging)",
    "directorate of hydrology bmu sid": "Offices / survey points",
    "location darya khan branch drain": "Location markers",
}
SKIP_POINT_NAME = re.compile(r"^(rd[\s\-]*\d|untitled|\d+\+\d+|\d+(\.\d+)?$)", re.I)

# --------------------------------------------------------------------- helpers --
def num(s):
    if s is None:
        return None
    m = re.search(r"-?\d[\d,]*\.?\d*", str(s))
    if not m:
        return None
    try:
        return float(m.group(0).replace(",", "").rstrip("."))
    except ValueError:
        return None


def clean_text(desc):
    t = re.sub(r"(?i)<br\s*/?>", "\n", desc or "")
    t = re.sub(r"(?i)</(tr|p|div|li)>", "\n", t)
    t = re.sub(r"<[^>]+>", " ", t)
    return html.unescape(t)


def parse_desc(desc):
    """Key/value pairs from KML popup text in the several styles found in this file."""
    out = {}
    if not desc:
        return out
    for row in re.findall(r"(?is)<tr[^>]*>(.*?)</tr>", desc):
        cells = [html.unescape(re.sub(r"<[^>]+>", "", c)).strip() for c in re.findall(r"(?is)<t[dh][^>]*>(.*?)</t[dh]>", row)]
        if len(cells) == 2 and cells[0] and len(cells[0]) < 70:
            out[cells[0]] = cells[1]
    for line in clean_text(desc).split("\n"):
        line = line.strip()
        m = re.match(r"^([A-Za-z][^=:\n]{0,60}?)\s*[=:]\s*(.+)$", line)
        if m and m.group(1).lower() not in ("http", "https"):
            out.setdefault(re.sub(r"\s+", " ", m.group(1)).strip(), m.group(2).strip())
    return out


def get(a, *keys):
    """First non-empty value among keys (case/underscore-insensitive prefix match)."""
    norm = {re.sub(r"[^a-z]", "", k.lower()): v for k, v in a.items()}
    for k in keys:
        kk = re.sub(r"[^a-z]", "", k.lower())
        for nk, v in norm.items():
            if (nk == kk or nk.startswith(kk)) and str(v).strip() not in ("", "0.0"):
                return str(v).strip()
    return None


def hav(a, b):
    la1, la2 = math.radians(a[1]), math.radians(b[1])
    dl, dp = math.radians(b[0] - a[0]), la2 - la1
    h = math.sin(dp / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin(dl / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(h))


def line_km(c):
    return sum(hav(c[i], c[i + 1]) for i in range(len(c) - 1))


def simplify(pts, tol):
    """Douglas-Peucker (degrees)."""
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        s, e = stack.pop()
        (x1, y1), (x2, y2) = pts[s], pts[e]
        dx, dy = x2 - x1, y2 - y1
        L = dx * dx + dy * dy
        best, idx = -1, -1
        for i in range(s + 1, e):
            x0, y0 = pts[i]
            if L == 0:
                d = (x0 - x1) ** 2 + (y0 - y1) ** 2
            else:
                t = max(0, min(1, ((x0 - x1) * dx + (y0 - y1) * dy) / L))
                d = (x0 - x1 - t * dx) ** 2 + (y0 - y1 - t * dy) ** 2
            if d > best:
                best, idx = d, i
        if best > tol * tol:
            keep[idx] = True
            stack += [(s, idx), (idx, e)]
    return [p for p, k in zip(pts, keep) if k]


def rnd(pts, n=5):
    return [[round(x, n), round(y, n)] for x, y in pts]


# ------------------------------------------------------------------- districts --
def load_polys(path, key):
    feats = json.load(open(path))["features"]
    out = []
    for f in feats:
        g = f["geometry"]
        polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
        xs = [c[0] for p in polys for c in p[0]]
        ys = [c[1] for p in polys for c in p[0]]
        out.append((f["properties"][key], f["properties"].get("district"), polys, (min(xs), min(ys), max(xs), max(ys))))
    return out


def pip(pt, ring):
    x, y = pt
    ins = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            ins = not ins
        j = i
    return ins


def locate(pt, polys):
    for pid, parent, ps, b in polys:
        if b[0] <= pt[0] <= b[2] and b[1] <= pt[1] <= b[3] and any(pip(pt, p[0]) for p in ps):
            return pid, parent
    return None, None


DISTRICTS = load_polys(DATA / "boundaries" / "districts.geojson", "id")
TEHSILS = load_polys(DATA / "boundaries" / "tehsils.geojson", "name")


def where(pt):
    d, _ = locate(pt, DISTRICTS)
    t = None
    if d:
        for name, parent, ps, b in TEHSILS:
            if parent == d and b[0] <= pt[0] <= b[2] and b[1] <= pt[1] <= b[3] and any(pip(pt, p[0]) for p in ps):
                t = name
                break
    return d, t


# -------------------------------------------------------------- classification --
CANAL_FOLDER = [
    (re.compile(r"^main canal$", re.I), "irr-canals", "Main Canal"),
    (re.compile(r"^branch canal$", re.I), "irr-canals", "Branch Canal"),
    (re.compile(r"^(distry|distributary canal)$", re.I), "irr-channels", "Distributary"),
    (re.compile(r"^minor$", re.I), "irr-channels", "Minor"),
    (re.compile(r"^wah$", re.I), "irr-channels", "Wah"),
]


def canal_class(path, name):
    for f in reversed(path):
        for rx, layer, cls in CANAL_FOLDER:
            if rx.match(f.strip()):
                return layer, cls
    n = (name or "").lower()
    if re.search(r"feeder|main canal|\bcanal\b", n):
        return "irr-canals", "Main Canal"
    if re.search(r"branch", n):
        return "irr-canals", "Branch Canal"
    if re.search(r"distry|distributary", n):
        return "irr-channels", "Distributary"
    if re.search(r"minor", n):
        return "irr-channels", "Minor"
    if re.search(r"\bwah\b", n):
        return "irr-channels", "Wah"
    return "irr-channels", "Channel"


DRAIN_CLASS = [
    (r"leading channel", "Leading Channel"), (r"main drain", "Main Drain"), (r"branch drain", "Branch Drain"),
    (r"sub[\s\-]*dra?i?n", "Sub Drain"), (r"link drain", "Link Drain"), (r"outfall", "Outfall Drain"),
    (r"surface drain", "Surface Drain"), (r"carrier", "Carrier Drain"), (r"seepage", "Seepage Drain"),
    (r"approach", "Approach Drain"), (r"spinal", "Main Drain"), (r"dhoro", "Dhoro (natural drain)"),
    (r"lbod", "Main Drain"), (r"rbod", "Main Drain"),
]


def drain_class(path, name, attrs):
    t = get(attrs, "Type")
    if t and re.search("drain|channel", t, re.I):
        return re.sub(r"[\s\-]+", " ", t.strip()).title()
    for txt in [name or ""] + list(reversed(path)):
        for rx, cls in DRAIN_CLASS:
            if re.search(rx, txt, re.I):
                return cls
    return "Drain"


STRUCT = [
    (r"h/?r\b|head\s*reg|head regulator", "Head Regulator"), (r"x[\s\-/]*r\b|x[\s\-]*reg|cross\s*reg|\bxr\b", "Cross Regulator"),
    (r"fall", "Fall Structure"), (r"we?ie?r\b|wier", "Weir"), (r"sy?u?phon|siphon", "Syphon"),
    (r"escape|excape", "Escape"), (r"inlet", "Inlet"), (r"outfall", "Outfall Structure"), (r"aqueduct", "Aqueduct"),
    (r"bridge|\bvrb\b|\bvrc\b", "Bridge"), (r"gate", "Gated Structure"), (r"regulator|\breg\b", "Regulator"),
    (r"culvert|pipe", "Culvert / Pipe Crossing"), (r"\bw\.?/?c\b", "Watercourse Outlet"),
]


def struct_type(name, path):
    for txt in [name or ""] + list(reversed(path[-2:])):
        for rx, t in STRUCT:
            if re.search(rx, txt, re.I):
                return t
    return None


def classify(top, path, name, geom, attrs):
    """Return (layer, extra props) or (None, reason)."""
    low = [p.lower().strip() for p in path]
    for p in low:
        if p in EXCLUDE_FOLDERS:
            return None, EXCLUDE_FOLDERS[p]
        if p.startswith("rds"):
            return None, "RD chainage markers"
    if top == "Barrages" and geom == "Point":
        return "irr-barrages", {"type": "Barrage"}
    if top == "Irrigation Channels":
        if geom == "LineString":
            layer, cls = canal_class(path, name)
            return layer, {"canalClass": cls}
        if geom == "Polygon":
            return "irr-command", {"commandArea": path[-1]}
    if top == "Drainage System":
        if geom == "LineString":
            return "irr-drains", {"drainClass": drain_class(path, name, attrs)}
        if geom == "Polygon":
            if "dhands" in low and not re.search(r"creek|dhoro|outfall", name or "", re.I):
                return "irr-lakes", {"type": "Dhand"}
            return None, "Drainage areas / creeks (not mapped)"
        if geom == "Point":
            if any("pumping station" in p for p in low):
                return "irr-pumping", {}
            if not name or SKIP_POINT_NAME.match(name):
                return None, "Unnamed / RD markers"
            st = struct_type(name, path)
            return ("irr-regulators", {"type": st, "network": "Drainage"}) if st else (None, "Point of interest (not a structure)")
    if top == "Small Dams" and geom == "Point":
        return "irr-dams", {}
    if top == "Embekment/Bund":
        return ("irr-bunds", {}) if geom == "LineString" else (None, "Bund chainage points")
    if top == "Tubewells" and geom == "Point":
        if any("pumping" in p for p in low) or "Operational_Pumps" in attrs or "Name_of_Pumping_Station" in attrs:
            return "irr-pumping", {}
        return "irr-tubewells", {}
    if top == "Pumping Station" and geom == "Point":
        return "irr-pumping", {}
    if top == "Regulators":
        if geom == "Point":
            if not name or SKIP_POINT_NAME.match(name):
                return None, "Unnamed / RD markers"
            return "irr-regulators", {"type": struct_type(name, path) or "Regulator", "network": "Canal"}
        if geom == "LineString":
            layer, cls = canal_class(path, name)
            return layer, {"canalClass": cls}
        return None, "Works areas"
    if top == "Lakes":
        if geom == "Polygon":
            if not name or re.match(r"^(untitled|academy|water$|\d+$)", name, re.I):
                return None, "Unnamed polygons"
            return "irr-lakes", {"type": "Reservoir" if re.search("reservoir", name, re.I) else "Lake"}
        if geom == "LineString" and any(k in " ".join(low) for k in ("barrage region", "manchar", "makhi")):
            layer, cls = canal_class(path, name)
            return layer, {"canalClass": cls}
        if geom == "Point":
            st = struct_type(name, path) if name and not SKIP_POINT_NAME.match(name) else None
            return ("irr-regulators", {"type": st, "network": "Canal"}) if st else (None, "Point of interest (not a structure)")
        return None, "Reservoir outlines / other lines"
    return None, f"Not mapped ({top or 'root'})"


# ------------------------------------------------------------ tubewell fields --
def tubewell_props(a, path, name):
    folder = " ".join(path[-3:]).lower()
    raw = get(a, "Status of Tubewell", "Status_of_Tubewells", "_Status_of_Tubewell", "Status", "Operation")
    status = "Unknown"
    if raw:
        r = raw.lower()
        if re.search(r"non|not|burnt|faulty|out of|closed|dead|abandon", r):
            status = "Non-operational"
        elif re.search(r"operat|function|ok|working|running", r):
            status = "Operational"
    if status == "Unknown":
        op, nop = a.get("OPERATIONAL"), a.get("NON__OPERATIONAL")
        if op == "1":
            status = "Operational"
        elif nop == "1":
            status = "Non-operational"
    if status == "Unknown":
        if re.search(r"non[\s\-]*operational|notok|nonop", folder):
            status = "Non-operational"
        elif re.search(r"\boperational\b|\boks?\b|twsok", folder):
            status = "Operational"
    power = get(a, "Type__Electric___Solor_", "Electric", "Electric_")
    if not power:
        power = "Solar" if "solar" in folder else "Electric" if "electric" in folder else None
    water = get(a, "Fresh___Saline", "Types of Tubewell", "TWType")
    t = get(a, "Type")
    if not water and t and re.search("fresh|sal|sline", t, re.I):
        water = t
    if not water and a.get("Fresh") == "1":
        water = "Fresh"
    if water:
        water = "Saline" if re.search("sal|sline", water, re.I) else "Fresh" if re.search("fresh", water, re.I) else None
    twid = get(a, "Tubewell No", "T_W__", "TW_ID", "Tubewell_No", "Tubewells_No", "NAME_OF_THE_TUBEWELL", "Name_of_Tube_well", "NAME") or name
    division = next((p for p in reversed(path) if re.search(r"division", p, re.I) and not re.search(r"details|copy|\.csv", p, re.I)), None) \
        or next((p for p in reversed(path) if re.search(r"^scarp", p, re.I)), None) \
        or " / ".join(path[:2])
    return {
        "name": f"Tubewell {twid}" if twid and not str(twid).lower().startswith("tubewell") else (twid or "Tubewell"),
        "tubewellNo": twid,
        "status": status,
        "statusAsRecorded": raw or None,
        "power": (power or "Unknown").title() if power else "Unknown",
        "waterQuality": water or "Unknown",
        "dischargeCusecs": num(get(a, "Discharge")),
        "motorHP": num(get(a, "HP", "H_P")),
        "deh": get(a, "Deh", "DEH"),
        "uc": get(a, "UC"),
        "division": division,
    }


def canal_props(a, text):
    def rx(p):
        m = re.search(p, text, re.I)
        return num(m.group(1)) if m else None
    ch = get(a, "Channel Name") or ""
    parent = re.search(r"\bEx[\s\-]+(.+?)(?:\s+RD[\s\-]*([\d\.\+]+))?$", ch, re.I)
    return {
        "offtake": (parent.group(1).strip() + (f" RD {parent.group(2)}" if parent.group(2) else "")) if parent else None,
        "lengthRDs": rx(r"Length\s*([\d\.,]+)\s*RD"),
        "gcaAcres": rx(r"Gross Command Area[^\d]*([\d\.,]+)"),
        "ccaAcres": rx(r"Culturable Command Area[^\d]*([\d\.,]+)"),
        "fullSupplyDepthFt": rx(r"Full Supply Depth[^\d]*([\d\.]+)"),
        "bedWidthFt": rx(r"Bed Width[^\d]*([\d\.]+)"),
        "fullSupplyLevelFt": rx(r"Full Supply Level[^\d]*([\d\.]+)"),
        "designDischargeCusecs": rx(r"Design Discharge[^\d]*([\d\.,]+)"),
    }


def dam_props(text):
    def rx(p):
        m = re.search(p, text, re.I)
        return m.group(1).strip() if m else None
    loc = rx(r"located at\s+([^.]+?)\.\s")
    return {
        "damType": rx(r"million\s+(\w+)\s+type"),
        "locatedAt": loc,
        "reservoirMAF": num(rx(r"Reservoir Capacity\s*([\d\.]+)")),
        "catchmentSqMi": num(rx(r"Catchment Area\s*([\d\.,]+)")),
        "spillwayHeightFt": num(rx(r"Height of spillway\s*([\d\.]+)")),
        "spillwayLengthFt": num(rx(r"Length of Spillway\s*([\d\.,]+)")),
        "benefitAcres": num(rx(r"benefit+ed\s*([\d\.,]+)")),
    }


# ------------------------------------------------------------------------ main --
def main(kmz_path):
    with zipfile.ZipFile(kmz_path) as z:
        kml_name = next(n for n in z.namelist() if n.lower().endswith(".kml"))
        raw = z.read(kml_name).decode("utf-8", errors="replace")
    raw = re.sub(r"<ns1:link[^>]*>(</ns1:link>)?", "", raw)  # stray Google Earth tag with an undeclared prefix
    doc = ET.fromstring(raw)

    placemarks = []

    def walk(el, path):
        for ch in el:
            tag = ch.tag.replace(NS, "")
            if tag in ("Folder", "Document"):
                walk(ch, path + [(ch.findtext(NS + "name") or "").strip()])
            elif tag == "Placemark":
                placemarks.append((path, ch))

    walk(doc, [])
    report = {"total": len(placemarks), "excluded": Counter(), "duplicates": Counter(), "swapped": 0, "outside": 0}
    layers = defaultdict(list)
    seen = {}

    for path, pm in placemarks:
        # path = [<kmz doc>, "Irrigation Land", <top folder>, ...]
        top = path[2] if len(path) > 2 else ""
        name = (pm.findtext(NS + "name") or "").strip()
        geom_el = None
        for gt in ("Point", "LineString", "Polygon"):
            geom_el = pm.find(".//" + NS + gt)
            if geom_el is not None:
                break
        if geom_el is None:
            report["excluded"]["No geometry"] += 1
            continue
        attrs = {}
        for s in pm.iter(NS + "SimpleData"):
            attrs[s.get("name")] = (s.text or "").strip()
        for s in pm.iter(NS + "Data"):
            attrs[s.get("name")] = (s.findtext(NS + "value") or "").strip()
        desc = pm.findtext(NS + "description") or ""
        attrs.update({k: v for k, v in parse_desc(desc).items() if k not in attrs})
        layer, extra = classify(top, path[3:], name, gt, attrs)
        if layer is None:
            report["excluded"][extra] += 1
            continue

        ring = geom_el.find(".//" + NS + "outerBoundaryIs") if gt == "Polygon" else geom_el
        pts = []
        for c in (ring if ring is not None else geom_el).iter(NS + "coordinates"):
            for tok in (c.text or "").split():
                xy = tok.split(",")
                try:
                    pts.append((float(xy[0]), float(xy[1])))
                except (ValueError, IndexError):
                    pass
            break
        if not pts:
            report["excluded"]["No coordinates"] += 1
            continue
        if all(23 < x < 29.5 and 66 < y < 72 for x, y in pts[:3]):
            pts = [(y, x) for x, y in pts]
            report["swapped"] += 1
        if not all(66 < x < 72 and 23 < y < 29.5 for x, y in pts[:3]):
            report["outside"] += 1
            continue

        # de-duplicate
        if layer == "irr-tubewells":
            key = (layer, round(pts[0][0], 5), round(pts[0][1], 5))
        else:
            key = (layer, name.lower(), round(pts[0][0], 4), round(pts[0][1], 4), round(pts[-1][0], 4), round(pts[-1][1], 4), len(pts))
        if key in seen:
            report["duplicates"][layer] += 1
            prev = seen[key]
            for k, v in attrs.items():  # keep the richer record
                prev["_attrs"].setdefault(k, v)
            continue

        text = " ".join(clean_text(desc).split())
        props = {"name": name or None, **extra}
        if layer == "irr-tubewells":
            props.update(tubewell_props(attrs, path[3:], name))
        elif layer in ("irr-canals", "irr-channels"):
            props.update(canal_props(attrs, text))
        elif layer == "irr-dams":
            props.update(dam_props(text))
        elif layer == "irr-drains":
            props.update({
                "lengthRDs": num(get(attrs, "Length")),
                "dischargeCusecs": num(get(attrs, "Discharge Cusecs", "Discharge")),
                "offtake": get(attrs, "Off Taking Point"),
                "bedWidthFt": num(get(attrs, "DESIGN BED WIDTH")),
                "subDivision": get(attrs, "Sub Division"),
                "division": get(attrs, "Division"),
            })
        elif layer == "irr-pumping":
            props.update({
                "name": name or get(attrs, "Name_of_Pumping_Station", "Pumping_Station", "Name_of_Location") or "Pumping Station",
                "pumps": num(get(attrs, "Total_No_of_pumps", "Total_Motors", "Total_Installed_Pumps", "Installed_Capacity_of_Pumping_Station__Number")),
                "operationalPumps": num(get(attrs, "Operational_Pumps")),
                "capacityCusecs": num(get(attrs, "Discharge_Capacity___Total", "Total_Pumps_Capacity", "Installed_Capacity_of_Pumping_Station__Total")),
                "motorHP": num(get(attrs, "Motor_HP", "HP_of_each", "H_P")),
                "outfall": get(attrs, "Out_falls_Point", "Outfall_Point", "Disposal_Point", "Disposal_Location"),
                "status": (lambda s: None if not s or s.strip() in ("0", "1") else "Non-operational" if re.search("non|not", s, re.I) else "Operational" if re.search("operat|function|ok", s, re.I) else None)(get(attrs, "Status", "Remarks")),
            })
        elif layer == "irr-regulators":
            props.update({
                "parent": get(attrs, "Parent"),
                "gates": num(get(attrs, "No of Gate", "Number of Gates")),
                "designDischargeCusecs": num(get(attrs, "Design Discharge", "Discharge")),
            })
        rec = {"layer": layer, "geom": gt, "pts": pts, "props": props, "path": path[2:], "_attrs": attrs}
        seen[key] = rec
        layers[layer].append(rec)

    # -------------------------------------------------------------- write --
    prefix = {"irr-canals": "IRR-CNL", "irr-channels": "IRR-CHN", "irr-command": "IRR-CMD", "irr-drains": "IRR-DRN", "irr-bunds": "IRR-BND",
              "irr-regulators": "IRR-STR", "irr-dams": "IRR-DAM", "irr-tubewells": "IRR-TW", "irr-pumping": "IRR-PS", "irr-lakes": "IRR-LAK", "irr-barrages": "IRR-BRG"}
    summary = {}
    for layer, recs in sorted(layers.items()):
        feats = []
        for i, r in enumerate(recs, 1):
            p = {k: v for k, v in r["props"].items() if v not in (None, "", [])}
            pts = r["pts"]
            if r["geom"] == "Point":
                geom = {"type": "Point", "coordinates": rnd(pts[:1])[0]}
                anchor = pts[0]
            elif r["geom"] == "LineString":
                p["lengthKm"] = round(line_km(pts), 2)
                geom = {"type": "LineString", "coordinates": rnd(simplify(pts, 0.00012))}
                anchor = pts[len(pts) // 2]
                ds = []
                for q in pts[:: max(1, len(pts) // 15)] + [pts[-1]]:
                    d, _ = where(q)
                    if d and d not in ds:
                        ds.append(d)
                p["districts"] = ",".join(ds)
            else:
                ring = simplify(pts, 0.00008)
                if ring[0] != ring[-1]:
                    ring.append(ring[0])
                if len(ring) < 4:
                    continue
                geom = {"type": "Polygon", "coordinates": [rnd(ring)]}
                xs, ys = [x for x, _ in pts], [y for _, y in pts]
                anchor = ((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2)
                # shoelace area in km² (local equirectangular)
                k = math.cos(math.radians(anchor[1]))
                a = sum((pts[j][0] * pts[j + 1][1] - pts[j + 1][0] * pts[j][1]) for j in range(len(pts) - 1)) / 2
                p["areaKm2"] = round(abs(a) * 111.32 * 110.574 * k, 2)
            d, t = where(anchor)
            if not d and r["geom"] == "LineString" and p.get("districts"):
                d = p["districts"].split(",")[0]
            p["id"] = f"{prefix[layer]}-{i:05d}"
            if not p.get("name"):
                p["name"] = f"{p.get('canalClass') or p.get('drainClass') or p.get('type') or 'Feature'} (unnamed)"
            p["district"] = d
            if t:
                p["tehsil"] = t
            p["sourceFolder"] = " / ".join(x for x in r["path"] if x)
            feats.append({"type": "Feature", "properties": p, "geometry": geom})
        (DATA / "layers" / f"{layer}.json").write_text(json.dumps({"type": "FeatureCollection", "name": layer, "real": True, "source": SOURCE, "features": feats}, separators=(",", ":")))
        summary[layer] = len(feats)

    relinked = relink_schemes(layers, summary)
    mpath = DATA / "manifest.json"
    if mpath.exists():
        manifest = json.load(open(mpath))
        manifest.setdefault("layers", {}).update(summary)
        manifest["real"] = {"irrigation": SOURCE}
        mpath.write_text(json.dumps(manifest, indent=1))
    stats = write_report(report, summary, relinked)
    print(json.dumps(stats, indent=1))


def relink_schemes(layers, summary):
    """Demo ADP schemes linked to demo irrigation assets -> nearest real asset in the same district."""
    path = DATA / "layers" / "adp-schemes.json"
    fc = json.load(open(path))
    real = {}
    for lid in ("irr-dams", "irr-regulators", "irr-barrages"):
        f = json.load(open(DATA / "layers" / f"{lid}.json"))["features"]
        real[lid] = f
    out = Counter()
    for f in fc["features"]:
        p = f["properties"]
        ll = p.get("linkedLayer")
        if ll not in ("irr-dams", "irr-barrages", "irr-regulators"):
            continue
        if p.get("linkedAsset", "").startswith("IRR-") and any(g["properties"]["id"] == p["linkedAsset"] for g in real[ll]):
            continue
        targets = ["irr-dams", "irr-regulators"] if ll == "irr-dams" else ["irr-regulators", "irr-barrages"]
        here = f["geometry"]["coordinates"]
        best = None
        for lid in targets:
            cands = [g for g in real[lid] if g["properties"].get("district") == p["district"]]
            if cands:
                best = (lid, min(cands, key=lambda g: hav(here, g["geometry"]["coordinates"])))
                break
        if not best:
            p["name"] = p["name"].replace(p.get("linkedAssetName", ""), "irrigation structures").strip()
            p["linkedAsset"] = p["linkedLayer"] = p["linkedAssetName"] = ""
            out["unlinked"] += 1
            continue
        lid, g = best
        old = p.get("linkedAssetName", "")
        p["name"] = p["name"].replace(old, g["properties"]["name"]) if old else p["name"]
        p["linkedAsset"], p["linkedLayer"], p["linkedAssetName"] = g["properties"]["id"], lid, g["properties"]["name"]
        x, y = g["geometry"]["coordinates"]
        f["geometry"]["coordinates"] = [round(x + 0.0012, 5), round(y + 0.0009, 5)]
        out["relinked"] += 1
    path.write_text(json.dumps(fc, separators=(",", ":")))
    return dict(out)


def write_report(report, summary, relinked):
    tw = json.load(open(DATA / "layers" / "irr-tubewells.json"))["features"]
    st = Counter(f["properties"]["status"] for f in tw)
    raw_forms = Counter(f["properties"].get("statusAsRecorded") or "(blank)" for f in tw)
    no_district = sum(1 for lid in summary for f in json.load(open(DATA / "layers" / f"{lid}.json"))["features"] if not f["properties"].get("district"))
    kept = sum(summary.values())
    stats = {"placemarksInFile": report["total"], "featuresKept": kept, "duplicatesRemoved": sum(report["duplicates"].values()),
             "excluded": sum(report["excluded"].values()), "coordinatesSwappedFixed": report["swapped"], "outsideSindhDropped": report["outside"],
             "withoutDistrict": no_district, "layers": summary, "tubewellStatus": dict(st), "schemeRelinks": relinked}
    (DATA / "aggregates" / "irrigation-import.json").write_text(json.dumps(stats, indent=1))
    L = [
        "# Irrigation data: import and quality note",
        "",
        f"Source: `Irrigation Land.kmz` from the Irrigation Department, Government of Sindh. Imported into SDPMS GeoPortal by `scripts/import_irrigation_kmz.py`.",
        "",
        "## Result",
        "",
        f"- {report['total']:,} placemarks in the file; **{kept:,} features kept** in {len(summary)} map layers.",
        f"- {sum(report['duplicates'].values()):,} duplicate features removed (the same feature exported more than once).",
        f"- {sum(report['excluded'].values()):,} features left out because they are design options, markers or not irrigation assets (table below).",
        f"- {report['swapped']} feature(s) had latitude and longitude swapped; corrected. {report['outside']} feature(s) outside Sindh dropped.",
        f"- {no_district} kept feature(s) fall just outside the portal's district boundaries and have no district.",
        "",
        "| Layer | Features |",
        "| --- | --- |",
        *[f"| {k} | {v:,} |" for k, v in summary.items()],
        "",
        "## Left out, by reason",
        "",
        "| Reason | Features |",
        "| --- | --- |",
        *[f"| {k} | {v:,} |" for k, v in report["excluded"].most_common()],
        "",
        "## Duplicates removed, by layer",
        "",
        "| Layer | Duplicates |",
        "| --- | --- |",
        *[f"| {k} | {v:,} |" for k, v in report["duplicates"].most_common()],
        "",
        "## Tubewell status",
        "",
        f"The tubewells come from about 15 different spreadsheets with different columns. Status was recorded in {len(raw_forms)} different ways and has been mapped to three values.",
        "",
        "| Status in the portal | Tubewells |",
        "| --- | --- |",
        *[f"| {k} | {v:,} |" for k, v in st.most_common()],
        "",
        "| Status as written in the file | Tubewells |",
        "| --- | --- |",
        *[f"| {k} | {v:,} |" for k, v in raw_forms.most_common(20)],
        "",
        "## Requests to the Irrigation Department",
        "",
        "1. Confirm the folders left out above are not official assets (especially \"Diversion Option-1\" and the unnamed drains).",
        "2. Provide one tubewell register with the same columns for every division: ID, deh, taluka, district, status, power source, water quality, discharge.",
        "3. Fill in the status of tubewells recorded as blank or \"0\".",
        "4. Supply canal design data (GCA, CCA, discharge) for main and branch canals; today only minors, distributaries and wahs carry it.",
        "5. Agree an update cycle (for example monthly) and a single official export instead of merged Google Earth files.",
        "",
    ]
    (ROOT / "docs" / "irrigation-data-quality.md").write_text("\n".join(L))
    return stats


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else str(ROOT / "data-sources" / "irrigation" / "Irrigation Land.kmz"))
