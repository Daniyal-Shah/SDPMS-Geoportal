#!/usr/bin/env python3
"""Add grouping fields to the imported irrigation layers so the map can filter
them the way the Irrigation Department's own GIS portal does.

Run after import_irrigation_kmz.py (npm run import:irrigation does both).

Fields added
  irr-canals, irr-channels  barrage, canalSystem, systemBasis
  irr-regulators            barrage, canalSystem (canal structures only)
  irr-drains                drainSystem
  irr-bunds                 bundGroup
  irr-pumping               scheme

Canal systems come from the department portal's layer menu
(data-sources/irrigation/canal-hierarchy.json: Barrage > Main canal > Branch > ...).
A canal is matched by name where the name is unique in that menu ("name").
Everything else is traced along the network: a channel whose end touches an
already-assigned canal joins that canal's system ("traced"). What is still left
goes to the nearest assigned canal within 8 km ("nearest"); the rest stay
"Not traced". systemBasis records which rule was used so it can be checked.
"""
import json
import math
import re
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LAYERS = ROOT / "public" / "data" / "layers"
HIER = ROOT / "data-sources" / "irrigation" / "canal-hierarchy.json"

# Department menu name -> name shown in the app
SYSTEM_LABEL = {
    "K.B.Feeder Upper": "Kalri Baghar Feeder",
    "K.B.Feeder Lower": "Kalri Baghar Feeder",
    "Old Phulleli Canal": "Pinyari Feeder (Old Phuleli)",
    "Khairpur Feeder West": "Khairpur West Feeder",
}
# Names used in the KMZ for the main canals themselves
SYSTEM_ALIASES = {
    "Ghotki Feeder": ["ghotki feeder"],
    "Begari Sindh Feeder": ["b s feeder", "begari sindh feeder", "begari canal"],
    "Desert Pat Feeder": ["desert pat feeder", "desert canal"],
    "Nara Canal": ["nara canal"],
    "Rohri Canal": ["rohri canal"],
    "Khairpur East Feeder": ["khairpur east feeder"],
    "Khairpur West Feeder": ["khairpur feeder west", "khairpur west feeder"],
    "North West Canal": ["north west canal"],
    "Rice Canal": ["rice canal"],
    "Dadu Canal": ["dadu canal"],
    "Akram Wah": ["akram wah"],
    "Phuleli Canal": ["phuleli canal", "phuleli branch"],
    "Pinyari Feeder (Old Phuleli)": ["old phulleli canal", "pinyari feeder lower", "pinyari branch"],
    "Kalri Baghar Feeder": ["k b feeder regulator", "k b feeder lower", "k b feeder upper", "kalri baghar feeder lower", "kalri baghar feeder upper", "kalri baghar link canal"],
}

KX = 111.32 * math.cos(math.radians(25.5))
KY = 110.57


def norm(s):
    s = (s or "").lower()
    s = re.sub(r"[^a-z0-9]+", " ", s)
    s = re.sub(r"\bdistributary\b|\bdistry\b|\bdisty\b", "distry", s)
    s = re.sub(r"\bphulleli\b|\bfuleli\b", "phuleli", s)
    return re.sub(r"\s+", " ", s).strip()


def load(layer):
    return json.loads((LAYERS / f"{layer}.json").read_text())


def save(layer, fc):
    (LAYERS / f"{layer}.json").write_text(json.dumps(fc, separators=(",", ":")))


def lines_of(geom):
    if geom["type"] == "LineString":
        return [geom["coordinates"]]
    if geom["type"] == "MultiLineString":
        return geom["coordinates"]
    return []


def xy(c):
    return (c[0] * KX, c[1] * KY)


class SegIndex:
    """Grid index of line segments in km space."""

    def __init__(self, cell=2.0):
        self.cell = cell
        self.grid = defaultdict(list)

    def add(self, coords_list, tag):
        for coords in coords_list:
            pts = [xy(c) for c in coords]
            for a, b in zip(pts, pts[1:]):
                x0, x1 = sorted((a[0], b[0]))
                y0, y1 = sorted((a[1], b[1]))
                for gx in range(int(x0 // self.cell), int(x1 // self.cell) + 1):
                    for gy in range(int(y0 // self.cell), int(y1 // self.cell) + 1):
                        self.grid[(gx, gy)].append((a, b, tag))

    def nearest(self, p, maxd):
        best, tag = maxd, None
        r = int(math.ceil(maxd / self.cell))
        gx, gy = int(p[0] // self.cell), int(p[1] // self.cell)
        for i in range(gx - r, gx + r + 1):
            for j in range(gy - r, gy + r + 1):
                for a, b, t in self.grid.get((i, j), ()):
                    d = seg_dist(p, a, b)
                    if d < best:
                        best, tag = d, t
        return tag, best


def seg_dist(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    L = dx * dx + dy * dy
    t = 0 if L == 0 else max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L))
    qx, qy = a[0] + t * dx, a[1] + t * dy
    return math.hypot(p[0] - qx, p[1] - qy)


def main():
    hier = json.loads(HIER.read_text())["paths"]
    barrage_of = {}
    name_systems = defaultdict(set)
    for p in hier:
        if len(p) < 2:
            continue
        system = SYSTEM_LABEL.get(p[1], p[1])
        barrage_of[system] = p[0]
        for n in p[1:]:
            name_systems[norm(n)].add(system)
    alias = {}
    for system, names in SYSTEM_ALIASES.items():
        for n in names:
            alias[norm(n)] = system

    canals, channels = load("irr-canals"), load("irr-channels")
    feats = canals["features"] + channels["features"]
    sys_of = {}
    basis = {}
    for f in feats:
        n = norm(f["properties"].get("name"))
        if n in alias:
            sys_of[f["properties"]["id"]], basis[f["properties"]["id"]] = alias[n], "name"
        elif len(name_systems.get(n, ())) == 1:
            sys_of[f["properties"]["id"]], basis[f["properties"]["id"]] = next(iter(name_systems[n])), "name"
    named = len(sys_of)

    # Trace along the network: an unassigned line whose start or end touches an
    # assigned line joins its system. Repeat until nothing changes.
    def build_index():
        idx = SegIndex()
        for f in feats:
            fid = f["properties"]["id"]
            if fid in sys_of:
                idx.add(lines_of(f["geometry"]), sys_of[fid])
        return idx

    for tol in (0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 1.0, 1.0, 1.0, 1.0):
        idx = build_index()
        changed = 0
        for f in feats:
            fid = f["properties"]["id"]
            if fid in sys_of:
                continue
            votes = defaultdict(float)
            for coords in lines_of(f["geometry"]):
                for end in (coords[0], coords[-1]):
                    tag, d = idx.nearest(xy(end), tol)
                    if tag:
                        votes[tag] += 1 / (0.05 + d)
            if votes:
                sys_of[fid], basis[fid] = max(votes, key=votes.get), "traced"
                changed += 1
        if not changed and tol == 1.0:
            break
    traced = len(sys_of) - named

    idx = build_index()
    for f in feats:
        fid = f["properties"]["id"]
        if fid in sys_of:
            continue
        coords = lines_of(f["geometry"])
        if not coords:
            continue
        mid = coords[0][len(coords[0]) // 2]
        tag, _ = idx.nearest(xy(mid), 8.0)
        if tag:
            sys_of[fid], basis[fid] = tag, "nearest"
    nearest = len(sys_of) - named - traced

    for f in feats:
        p = f["properties"]
        s = sys_of.get(p["id"])
        p["canalSystem"] = s or "Not traced"
        p["barrage"] = barrage_of.get(s, "Not traced")
        p["systemBasis"] = basis.get(p["id"], "none")
    save("irr-canals", canals)
    save("irr-channels", channels)

    # Canal structures take the system of the canal they sit on (within 1 km)
    regs = load("irr-regulators")
    idx = build_index()
    reg_hit = 0
    for f in regs["features"]:
        p = f["properties"]
        p.pop("canalSystem", None)
        p.pop("barrage", None)
        if p.get("network") != "Canal" or f["geometry"]["type"] != "Point":
            p["canalSystem"] = p["barrage"] = "Drainage network" if p.get("network") == "Drainage" else "Not traced"
            continue
        tag, _ = idx.nearest(xy(f["geometry"]["coordinates"]), 1.0)
        p["canalSystem"] = tag or "Not traced"
        p["barrage"] = barrage_of.get(tag, "Not traced")
        reg_hit += bool(tag)
    save("irr-regulators", regs)

    drains = load("irr-drains")
    for f in drains["features"]:
        sf = f["properties"].get("sourceFolder", "")
        if "LBOD" in sf:
            g = "LBOD (Left Bank Outfall Drain)"
        elif "RBOD" in sf:
            g = "RBOD (Right Bank Outfall Drain)"
        elif "Southern Surface Drainage" in sf:
            g = "Southern Surface Drainage (Thatta, Sujawal, TM Khan)"
        elif "SCARP" in sf:
            g = "SCARP drains (Sukkur, Khairpur, Benazirabad)"
        elif "SIDA" in sf:
            g = "SIDA Ghotki drainage"
        else:
            g = "Other drains & dhoros"
        f["properties"]["drainSystem"] = g
    save("irr-drains", drains)

    bunds = load("irr-bunds")
    for f in bunds["features"]:
        sf = f["properties"].get("sourceFolder", "")
        f["properties"]["bundGroup"] = (
            "Left bank (2010 survey)" if "Bunds Left" in sf else
            "Right bank (2010 survey)" if "Bunds Right" in sf else
            "SIDA bunds" if "SIDA" in sf else "Other bunds"
        )
    save("irr-bunds", bunds)

    pumping = load("irr-pumping")
    for f in pumping["features"]:
        sf = f["properties"].get("sourceFolder", "")
        f["properties"]["scheme"] = (
            "SCARP Nawabshah / Benazirabad" if ("Nawabshah" in sf or "Benazirabad" in sf) else
            "SCARP Khairpur" if "Khairpur" in sf and "Sukkur" not in sf else
            "SCARP Sukkur (right bank)" if "Sukkur" in sf else
            "Southern drainage (TM Khan)" if "TANDO" in sf else "Other"
        )
    save("irr-pumping", pumping)

    by_sys = defaultdict(int)
    for f in feats:
        by_sys[(f["properties"]["barrage"], f["properties"]["canalSystem"])] += 1
    print(f"canals+channels: {len(feats)}  by name {named}, traced {traced}, nearest {nearest}, not traced {len(feats) - len(sys_of)}")
    print(f"canal structures linked to a system: {reg_hit}")
    for k, v in sorted(by_sys.items()):
        print(f"  {k[0]:<11} {k[1]:<32} {v}")


if __name__ == "__main__":
    main()
