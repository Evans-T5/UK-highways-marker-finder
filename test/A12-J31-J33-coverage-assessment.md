# A12 J31–J33 marker-post coverage assessment

**Status:** report-only investigation. No junction match is accepted by this assessment.

## Purpose

Record the A12 marker-post register boundary around J31–J33 and distinguish source-data coverage from physical roadside sign presence. This note does not alter marker-post matching, junction acceptance thresholds, map data, or the live application.

## Register inspection

The repository's `Gazetteer_All_Mposts_with_GPS.csv` was parsed using its quoted CSV fields and filtered on the `DD` road field = `A12`, retaining P-format A/B references.

- A12 records inspected: **685** (620 A-suffix and 65 B-suffix records).
- First reference in the A12 set: **P100/8A**.
- Last reference in the A12 set: **P173/1A**, whose location field is **J29/30**.
- No A12 A/B record in this dataset has a reference greater than P173/1A.
- The 2015 Highways England FOI marker-post listing independently shows A12 P173/1A as the last A12 entry in the relevant section, also labelled J29/30.

This is evidence of a **register coverage boundary** in the available source records. It does not establish that physical signs are absent beyond P173/1A, nor that the dataset is complete or current for every later road alteration.

## Junction identity and published chainage evidence

The 2013 Highways Agency A12/A120 Route Based Strategy lists the following sequence:

| Junction | Published identity |
|---|---|
| J31 | Four Sisters |
| J32 | Capel St Mary South |
| J32a | Capel St Mary |
| J32b | Bentley Long Wood |
| J33 / A14 J55 | Copdock Mill |

The same strategy identifies J33/A14 J55 as an A14-priority grade-separated junction. It is useful official evidence for junction numbering and identity, but does not provide the marker-post chainages used below.

Secondary junction-reference pages on Roads.org.uk list:
- A12 J31 Four Sisters: **175.7 km**.
- A12 J32B Bentley Longwood: **180.6 km**.
- A12 J32A: no marker-post value was available on the inspected page; leave it **unknown**.
- A12 J33 / A14 J55 Copdock: **188.6 km** on the A14 J55 entry and also shown as the A12 terminus entry. Treat this as a shared-junction reference, not proof of an A12-specific driver-location sign reference.

National Highways' 2021 A14 J55 assessment says the A12 joins the A14 at J55 and runs coincident with the A14 until A14 J58 Seven Hills. Consequently, the route identity becomes shared at Copdock; do not assume A12-only marker-post numbering continues through the concurrency.

## OSM candidate diagnostics

The existing report-only candidate diagnostic (15 km investigation radius) found these local numbered-point candidates. Distances are straight-line distances to the nearest A12 A/B post in the repository register; they are diagnostic only.

| Junction | Candidate point | Nearest A/B reference | Distance |
|---|---|---|---:|
| J31 | 51.9871857, 1.0082517 | P173/1A | 2,496 m |
| J31 | 51.9872851, 1.0092809 | P173/1A | 2,554 m |
| J32A | 51.9977380, 1.0482229 | P173/1A | 5,375 m |
| J32A | 52.0080980, 1.0617900 | P173/1A | 6,798 m |
| J32B | 52.0108702, 1.0643521 | P173/1A | 7,125 m |
| J32B | 52.0184655, 1.0765958 | P173/1A | 8,306 m |
| J33 | 52.0355644, 1.0974385 | P173/1A | 10,628 m |

These are candidate OSM points, not surveyed or verified junction references. The diagnostic radius is not an acceptance threshold. None of these distances satisfies the application's existing 300 m A/B marker-post evidence rule, and none is accepted as a junction match by this report.

## Decision

1. Keep J31, J32A, J32B and J33 unresolved in the application unless independent evidence supports an exact junction match under the existing rules.
2. Do not create inferred A12 references from 175.7, 180.6 or 188.6 km.
3. Keep J32A's marker-post chainage unknown.
4. Keep A14 J55 / A12 J33 route concurrency explicit; do not conflate A12 and A14 marker-post records.
5. Await National Highways' response to the separate A12 J13 information request before treating any supplied chainage or crosswalk as authoritative.
6. Any future extension should be based on a current National Highways A12/A14 driver-location-sign register or an explicit NH crosswalk, not proximity alone.

## Sources

### Primary / official
- Highways Agency, *A12/A120 Route Based Strategy* (March 2013), Appendix B junction list: https://assets.publishing.service.gov.uk/media/5a7d6deaed915d269ba8a9f2/FINAL_A12_RBS__with_figures_.pdf#page=32
- Highways England, *Marker post locations* FOI release (3 July 2015), including the 1,599-page marker-post listing: https://www.gov.uk/government/publications/marker-post-locations
- Highways England, *A14 J55 Copdock Interchange – Staged Overview of Assessment Report* (5 July 2021), section 2.1.2: https://nationalhighways.citizenspace.com/he/a14-j55-copdock-public-consultation/supporting_documents/HE604639JACGENSCHW_00RPZ0017%200.3.pdf

### Secondary junction-reference data
- Roads.org.uk, A12 J31 Four Sisters: https://www.roads.org.uk/motorway/a12/100
- Roads.org.uk, A12 J32B Bentley Longwood: https://www.roads.org.uk/motorway/a12/60
- Roads.org.uk, A12 J32A / Capel St Mary stage page: https://stage.roads.org.uk/motorway/a12/70
- Roads.org.uk, A14 J55 Copdock: https://www.roads.org.uk/motorway/a14/770

**Scope guard:** this file documents an evidence gap only. It does not change application data, matching code, acceptance thresholds, or the root live app.
