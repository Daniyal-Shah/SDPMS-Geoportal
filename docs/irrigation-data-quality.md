# Irrigation data: import and quality note

Source: `Irrigation Land.kmz` from the Irrigation Department, Government of Sindh. Imported into SDPMS GeoPortal by `scripts/import_irrigation_kmz.py`.

## Result

- 15,207 placemarks in the file; **8,774 features kept** in 11 map layers.
- 2,493 duplicate features removed (the same feature exported more than once).
- 3,939 features left out because they are design options, markers or not irrigation assets (table below).
- 0 feature(s) had latitude and longitude swapped; corrected. 1 feature(s) outside Sindh dropped.
- 30 kept feature(s) fall just outside the portal's district boundaries and have no district.

| Layer | Features |
| --- | --- |
| irr-barrages | 3 |
| irr-bunds | 126 |
| irr-canals | 244 |
| irr-channels | 1,613 |
| irr-command | 69 |
| irr-dams | 207 |
| irr-drains | 955 |
| irr-lakes | 17 |
| irr-pumping | 209 |
| irr-regulators | 1,083 |
| irr-tubewells | 4,248 |

## Left out, by reason

| Reason | Features |
| --- | --- |
| Project location map (design) | 1,842 |
| Design option (Diversion Option-1) | 1,619 |
| RD chainage markers | 181 |
| Point of interest (not a structure) | 132 |
| Dam design drawings | 28 |
| Unnamed / unverified features | 23 |
| Bund chainage points | 21 |
| Unnamed polygons | 14 |
| Unnamed / RD markers | 13 |
| Reservoir outlines / other lines | 12 |
| Creeks / coastline (not irrigation assets) | 11 |
| Drainage areas / creeks (not mapped) | 10 |
| Not mapped (Directorate of Hydrology BMU SID) | 10 |
| Proposed structures (design) | 6 |
| Location markers | 6 |
| No coordinates | 4 |
| Works site (dredging) | 4 |
| Not irrigation assets | 3 |

## Duplicates removed, by layer

| Layer | Duplicates |
| --- | --- |
| irr-tubewells | 1,680 |
| irr-regulators | 474 |
| irr-channels | 131 |
| irr-drains | 93 |
| irr-bunds | 53 |
| irr-pumping | 29 |
| irr-canals | 27 |
| irr-lakes | 6 |

## Tubewell status

The tubewells come from about 15 different spreadsheets with different columns. Status was recorded in 12 different ways and has been mapped to three values.

| Status in the portal | Tubewells |
| --- | --- |
| Unknown | 1,829 |
| Non-operational | 1,360 |
| Operational | 1,059 |

| Status as written in the file | Tubewells |
| --- | --- |
| (blank) | 1,612 |
| 0 | 1,362 |
| Operational | 408 |
| Non-Operational | 259 |
| Non-Functional | 233 |
| Functional | 203 |
| Non- Opeational | 84 |
| Non Operational | 43 |
| Functioning | 41 |
| Non.Operational | 1 |
| Transformer Burnt | 1 |
| operational | 1 |

## Requests to the Irrigation Department

1. Confirm the folders left out above are not official assets (especially "Diversion Option-1" and the unnamed drains).
2. Provide one tubewell register with the same columns for every division: ID, deh, taluka, district, status, power source, water quality, discharge.
3. Fill in the status of tubewells recorded as blank or "0".
4. Supply canal design data (GCA, CCA, discharge) for main and branch canals; today only minors, distributaries and wahs carry it.
5. Agree an update cycle (for example monthly) and a single official export instead of merged Google Earth files.
