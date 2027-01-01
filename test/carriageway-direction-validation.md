# Carriageway direction validation — experimental design

## Inputs and provenance
- Resolved exact gazetteer road/reference and asset identifier; preserve original coordinates and location type.
- A/B suffix is a carriageway hint, not a compass direction or proof of mainline membership.
- Versioned network source, link ID, start/end node IDs, geometry, permitted travel direction, road reference, carriageway classification and grade separation.
- For a single carriageway with bidirectional traffic, explicitly identify the works approach direction. A road number alone is insufficient.
- GPS comparison is diagnostic only. A nearby coordinate cannot resolve competing carriageways.

## Required evidence before route tracing
1. Establish the exact road identity (including documented aliases).
2. Establish mainline versus slip road from source attributes and connectivity, not suffix alone.
3. Establish a unique datum-to-link association using independent evidence; retain competing candidates and reject ambiguity.
4. Verify that digitised geometry orientation agrees with the source's documented node and direction semantics.
5. Establish the permitted travel direction and works carriageway. Reject contradictions, missing direction and unresolved bidirectional cases.
6. Trace upstream against permitted travel direction along connected links. Stop at ambiguous branches, gaps, conflicting grade separation, road changes or unverified transitions.
7. Preserve evidence IDs, source version and rejection reason. Never infer route distance from marker numbering or straight-line separation.

## Initial acceptance matrix
| Case | Expected outcome |
|---|---|
| Divided road, matching A/B and independently verified link direction | Candidate for route tracing, not placement approval |
| A/B hint alone | Unconfirmed |
| Two parallel carriageways within GPS accuracy | Unconfirmed |
| Opposite carriageway closer than matching carriageway | Unconfirmed until independent association established |
| Slip road with A/B marker suffix | No mainline inference |
| Single carriageway, two permitted directions, no selected approach | Unconfirmed |
| Single carriageway, explicit approach and verified geometry orientation | Candidate for route tracing |
| Reversed vertex order without verified direction semantics | Unconfirmed |
| Grade-separated crossing without shared node | No transition |
| Upstream branch with multiple plausible continuations | Stop; unconfirmed |
| Missing link or insufficient upstream coverage | Stop; unconfirmed |
| Conflicting road identity or stale evidence | Unconfirmed |

## Scope
This document defines requirements, not a validated direction algorithm. No numerical proximity threshold is approved here. Real source extracts and independently checked cases are required before implementing geographic tracing. All experimental results retain signPlacementAllowed=false. Chapter 8 arrangement selection, visibility, site assessment and operational approval remain separate gates.
