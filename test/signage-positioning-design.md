# Sign-positioning design: marker-post first, GPS backed

**Status:** agreed product design; implementation not yet enabled  
**Scope:** test environment and future UK Traffic Manager signage calculator. Do not change the production-root app as part of this work.

## Decision

Use a marker-post-first workflow because traffic-management operatives identify work locations by marker-post reference in normal site practice. GPS is supporting evidence and the map-positioning mechanism, not a replacement for an available marker post.

### Input priority

1. **Marker-post reference (primary).** Accept the road and marker-post reference for the start of taper. Resolve it against the marker-post gazetteer and show the matched record, road, reference and coordinates for operator confirmation.
2. **GPS cross-check (supporting).** Show the matched marker-post coordinate on the map. Where a separately captured GPS position is available, compare it with the gazetteer position and flag material disagreement for review; do not silently move the datum.
3. **GPS fallback (only when no suitable marker post exists).** Permit a coordinate entry or map-selected start-of-taper point. Make the fallback explicit in the result and retain the coordinate and its source.
4. **Unconfirmed state.** If the road, carriageway, direction or upstream route cannot be identified confidently, do not plot apparently precise sign locations. Explain what needs confirmation.

## Location and route rules

- The datum is the **start of taper**, not the start of tape.
- For marker-post input, resolve the exact marker-post record using the road plus reference. Do not guess from a marker reference alone where duplicate or ambiguous records exist.
- Use the A/B marker-post reference to identify the works carriageway where the gazetteer supports that distinction. Confirm direction of travel before placing approach signs.
- Place approach signs upstream along the **same carriageway and direction of travel** as the works. Never use straight-line offsets, cross a central reservation, or snap to the opposite carriageway.
- A GPS fallback must be snapped to a candidate road alignment and explicitly confirmed against the displayed road, carriageway and direction. If multiple plausible candidates remain, require operator selection or return unconfirmed.
- GPS is a coordinate, not proof of the correct carriageway. Device accuracy, map alignment, road separation and junction geometry must be considered.
- Do not infer chainage by assuming marker-post numbers are uniformly spaced. Use verified marker-post coordinates and a validated route/linear-reference model.
- Every plotted sign must retain its source datum, route segment, along-route distance, calculated coordinate, road/carriageway identity and confidence state.

## Signing rules and limitations

- Chapter 8 Table A1.1 is not a universal list of sign coordinates. It provides approach-signing requirements by road type and permanent speed limit. The actual sign sequence also depends on the TTM layout, standard or relaxation scheme, lane closure/works arrangement, queuing, and site conditions.
- Keep the existing scheme selection and road/speed categories. Do not broaden relaxation eligibility or alter distances without checking the current official manual and test evidence.
- Treat the table values as baseline requirements for straight, level roads with verges. Bends, gradients, side-road junctions, visibility, available verge and other site constraints require design adjustment.
- Where queuing is expected, additional signs may be required at appropriate intervals in advance of the first sign.
- The map is a setting-out aid, not confirmation that a sign can safely or legally be installed at that exact point. A competent designer/operative must check the actual roadside position, visibility, access, pedestrian needs, sign mounting and authority requirements.
- Never treat the Chapter 8 allowance for variation in a distance shown on a supplementary plate as a GPS accuracy tolerance.

## Geometry/data-source assessment

The current test app's mainline geometry is limited to specific M25/A282 and M8/M9 coverage. It is not a national carriageway-routing dataset, so it cannot safely support nationwide sign-dot placement yet.

Ordnance Survey Open Roads is a promising national road-network reference and is free OpenData, but OS describes it as a generalised approximate central alignment. OS also says detailed turn-by-turn routing is not supported. It must therefore **not** be treated as sufficient to distinguish and trace the correct carriageway for sign placement on dual carriageways or complex junctions. It may be useful for road identification or coverage analysis only.

A detailed carriageway-level source is still required. OpenStreetMap may provide separate ways for separate carriageways and direction tags, but its coverage and tagging must be validated locally, and ODbL attribution/licensing obligations must be respected. It should not be treated as authoritative without validation. Any chosen source needs documented provenance, update cadence, coverage, licence, carriageway topology and direction semantics.

## Proposed implementation stages

1. **Gazetteer resolution:** add a dedicated start-of-taper marker-post selector using road + marker reference; show the matched record and coordinate; reject ambiguous matches.
2. **Carriageway geometry assessment:** identify and validate a detailed national road-geometry source, including single-carriageway two-way roads, dual carriageways, one-way sections, slip roads, junctions and transitions.
3. **Route matching:** build a deterministic route-matching layer that can follow the selected carriageway upstream. Add safeguards for parallel carriageways, junctions, ramps, gaps and direction reversals.
4. **GPS fallback:** add coordinate/map selection only after the geometry and matching safeguards are proven. Clearly label this as GPS fallback where no suitable marker post exists.
5. **Sign sequence engine:** derive the sign sequence from the selected Chapter 8 arrangement and applicable current table/rules, not from a single generic distance list.
6. **Map display and audit trail:** plot each sign as a separate point, show its sign identity and along-route distance, and expose the datum source and confidence.
7. **Acceptance tests:** include marker-post success, missing marker-post GPS fallback, duplicate marker-post ambiguity, wrong-carriageway rejection, parallel-road ambiguity, single-carriageway bidirectional routing, dual-carriageway direction, slip-road/junction transitions, geometry gaps, and no-route/unconfirmed outcomes.

## Release gates

- Keep all changes in `test/` until separately approved for production.
- Do not enable sign-dot placement nationally until carriageway-level geometry is available and validated for the relevant route.
- Do not claim GPS precision beyond the underlying data and device accuracy.
- Preserve existing marker-post search, junction matching and audit safeguards.
- Keep the calculator clearly labelled as an aid, not a complete TTM design, risk assessment or authority approval.

## Official references checked

- Department for Transport, *Traffic Signs Manual, Chapter 8: Traffic Safety Measures and Signs for Road Works and Temporary Situations* (2026): https://assets.publishing.service.gov.uk/media/6af1b68efcf06b4d956c99b6/traffic-sign-manual-chapter-8.pdf
  - Paragraph 5.2.13: taper start points should allow the required advance warning signs and visibility distance.
  - Paragraphs 5.3.8 and 5.3.11: Tables A1.1–A1.3 give minimum requirements for straight, level roads with verges; adjust for gradients, bends and side-road junctions; Table A1.1 includes sign size/siting and minimum clear visibility to first signs.
  - Paragraphs 5.8.1–5.8.2: Table A1.1 advance-warning distances vary by speed limit; add signs where queuing is expected; relaxation works may need fewer signs.
  - Paragraph 5.3.13: the stated variation relates to distances displayed on supplementary plates; it is not a GPS tolerance.
- GOV.UK publication page for current manual: https://www.gov.uk/government/publications/traffic-signs-manual
- Ordnance Survey, OS Open Roads documentation: https://docs.os.uk/os-downloads/products/transport-network-portfolio/os-open-roads
  - Describes a generalised approximate central alignment; detailed turn-by-turn routing is not supported.
- OpenStreetMap road/carriageway tagging background: https://wiki.openstreetmap.org/wiki/Roads
