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


## Updated carriageway-geometry source assessment (1 January 2027)

The source review has identified three credible candidates. None has yet passed local route-matching acceptance tests, so no source is approved for sign placement yet.

### Candidate A — OS NGD Transport Network (best technical fit; licensing needs resolving)

OS NGD Road Link is explicitly a topological link-and-node network. Its documentation says links can represent single carriageways, dual carriageways, slip roads and roundabouts, are split at junctions, and connect through Road Nodes. Road Link attributes include geometry, road classification, route hierarchy, start/end node identifiers and traffic directionality relative to the digitised geometry. This is a much closer technical fit than OS Open Roads for tracing an individual carriageway and its legal travel direction.

Coverage is Great Britain and the collection is updated monthly. The important limitation is access: OS says OS NGD is available to PSGA public-sector members and OS Partners; other organisations can apply for a free Data Exploration Licence, normally for six months, to evaluate it. It is not safe to assume the full production dataset is freely reusable indefinitely by this project. Before adoption, confirm the applicable licence, permitted hosting/redistribution, attribution and what happens when an evaluation licence expires.

### Candidate B — National Highways Network Model (strong SRN candidate for England)

National Highways describes its public Network Model as an authoritative representation of England's Strategic Road Network. It contains link/node layers and road location, names, lanes and widths, is updated daily, and is validated against the National Highways Operational Highway Boundary. The dataset is published under the Open Government Licence.

This is a strong candidate for the English SRN (motorways and trunk A-roads), but it does not cover all A-roads or the whole UK. National Highways says speed-limit and smart-motorway information were removed pending validation. The actual link/node schema, carriageway separation, direction semantics, junction connections and download/service limits must be inspected before it is used for route tracing.

### Candidate C — OpenStreetMap (broadly available fallback; local QA and ODbL obligations)

OSM's road-mapping convention is useful for this task: a physically divided road is normally represented by separate ways for each carriageway, typically one-way; a single carriageway is represented by one way whether it is bidirectional or one-way. This can support carriageway selection when the data is correctly mapped. OSM data is available for reuse under ODbL, with required attribution and share-alike obligations for a derivative database. The licence and database architecture need deliberate treatment before distributing an extracted/processed road dataset.

OSM is not an authoritative highway-asset record. Tag completeness, geometry quality, directionality and junction topology must be tested by route and cannot be assumed uniformly complete. A missing or conflicting one-way/direction tag, disconnected way, grade-separated crossing or incorrect junction connection must cause an unconfirmed result rather than a guessed route.

### Recommended evaluation order

1. Obtain and inspect the free OS NGD sample for the Mansfield area if it contains Road Link and Road Node features; use it to prototype the topology and direction model, not as proof of a production licence.
2. Inspect the National Highways public Network Model's downloadable link/node layers and schema. Test it against several English motorway and trunk A-road locations, including junctions and parallel carriageways.
3. Test OSM road ways in the same sample locations and in representative single-carriageway A-road locations. Record missing/ambiguous tags, disconnected topology and wrong-carriageway candidate cases.
4. Compare the three sources against known marker-post A/B carriageway identities and independently verified site direction. The marker-post gazetteer remains the primary location reference; road geometry is used to trace upstream from that datum.
5. Decide whether one licensed national source can cover the target roads, or whether a documented source hierarchy is necessary. Do not silently splice different networks together; any hybrid needs stable source identifiers, explicit provenance, licence separation, conflation checks and deterministic transition rules.
6. Only after the sample passes acceptance tests should a national extract, import pipeline and routing engine be designed.

### Source documentation

- OS NGD Road Link schema: https://docs.os.uk/osngd/data-structure/transport/transport-network/road-link
- OS NGD Transport Network coverage, topology, formats, update cadence and access: https://docs.os.uk/osngd/data-structure/transport/transport-network
- OS NGD access and Data Exploration Licence: https://docs.os.uk/osngd/getting-started/os-ngd-fundamentals/terminology-and-access
- OS Data Exploration Licence FAQs: https://docs.os.uk/osngd/getting-started/faqs
- National Highways Network Model (Public): https://open-data-highwaysengland.hub.arcgis.com/datasets/highwaysengland::vehicle-restriction/explore
- National Highways Network Model OGL dataset record: https://www.data.gov.uk/dataset/a15ee547-8503-4388-a670-ab352ab86f2a/network-model-public
- OSM carriageway mapping convention: https://wiki.openstreetmap.org/wiki/Highway_classification#Carriageways
- OSM licence and attribution: https://www.openstreetmap.org/copyright


## Sample-data availability and practical pilot area (1 January 2027)

A correction to the initial pilot suggestion: the publicly downloadable OS NGD Transport Network sample is **not available for Mansfield**. OS lists three non-standard 5 km × 5 km sample areas: Sheffield, Newport and Inverness. The Sheffield sample is therefore the nearest published English sample suitable for an initial topology prototype, but it cannot validate the marker-post gazetteer or exact road geometry around Mansfield.

OS NGD Road Link and Road Node are still the strongest technical candidate: Road Link has LineString geometry, start/end node identifiers, road classification and directionality; Road Node records explicitly distinguish physical crossings without connectivity and one-way routing starts/ends. This is the right kind of model for avoiding false connections at flyovers and junctions. It is not, however, a production licence decision.

### Practical pilot sequence

1. Use the publicly downloadable Sheffield OS NGD Transport Network sample to inspect the real Road Link/Road Node schema and build a small topology-only prototype. Do not treat this as evidence of Mansfield coverage.
2. For a true Mansfield pilot, obtain a customer-specified OS NGD extract under an appropriate Data Exploration Licence or other valid OS Data Hub access. If that is not available, use the National Highways public Network Model only for the SRN segments it actually covers, and OSM as a separately attributed research candidate for non-SRN roads.
3. National Highways' public dataset is specifically England's Strategic Road Network, published under OGL. It is not a complete all-roads dataset; its initial release also omits speed-limit and smart-motorway information pending validation. Its public record links to a Feature Service, but the live layer schema and link/node topology still need direct inspection before route-matching suitability can be claimed.
4. Keep the acceptance sample geographically diverse: one motorway dual carriageway, one trunk A-road dual carriageway, one non-trunk dual carriageway if available, and one single-carriageway two-way A-road. Include a grade-separated crossing, a complex interchange, and a junction where the route changes between mainline and slip road.
5. For each sample, compare the route selected by geometry with the marker-post A/B identity and independently verified travel direction. Do not use the nearest geometric line alone as the route-selection rule.

This supersedes the earlier wording suggesting the public OS NGD sample could be obtained for Mansfield. No data has been imported into the app and no sign-position dots are enabled.


## National Highways Network Model: layer inventory check (1 January 2027)

A further check of the official National Highways Open Data portal confirms that the public Network Model is not merely a single centreline layer. Its Feature Service advertises 29 layers, including:

- **Link** and **Node** — the core network geometry and connectivity layers.
- **Junction** and **Junction_Reference** — junction records and their relationship to nodes.
- **Lane** — lane-level records.
- **Road**, **Road_Reference**, **Street** and **Street_Reference** — road/street grouping and references.
- **Turn_Restriction** and **Turn_Restriction_Reference**, plus access and vehicle restriction layers and references.

This makes the Network Model a stronger SRN candidate than the earlier high-level description alone established. In particular, the existence of explicit link/node and junction relationships warrants a direct pilot against real network extracts rather than dismissing it as a simple road-centreline source.

The portal describes the model as England's Strategic Road Network, with daily updates, and publishes it under OGL. The data.gov.uk resource metadata still shows its original February 2025 data/metadata dates; this is a metadata-record timestamp, not proof that the live Feature Service is stale. Record both dates during future ingestion and verify the service's own layer edit/update metadata before setting an update cadence.

Important remaining checks before route use:

1. Obtain the actual public File Geodatabase or queryable Feature Service and inspect the official Link and Node field schemas and coded-value domains.
2. Confirm how Link directionality, carriageway identity, start/end node keys, grade separation and operational state are represented.
3. Confirm how Junction_Reference and Turn_Restriction_Reference constrain valid link transitions, including direction and sequence.
4. Test the dataset's actual geographic extent against known marker-post locations. It covers only the National Highways SRN, not every A-road or local road.
5. Confirm whether the downloadable GDB and live service contain the same layers/fields and how the service handles pagination, geometry precision and updates.

The official portal currently lists these 29 layers: Node, Link, Access_Restriction, Vehicle_Restriction, Turn_Restriction, Street, Street_Special_Designation_Points, Street_Special_Designation_Lines, Street_Special_Designation_Polygons, Lane, Speed_Limit, Access_Restriction_Reference, Access_Restriction_Inclusion, Access_Restriction_Exemption, Junction, Junction_Reference, Road, Road_Reference, Street_Reference, Turn_Restriction_Reference, Turn_Restriction_Inclusion, Turn_Restriction_Exemption, Vehicle_Restriction_Reference, Vehicle_Node_Restriction_Reference, Vehicle_Restriction_Inclusion, Vehicle_Restriction_Exemption, Street_Interest and Street_Construction.

Although the service catalog lists a Speed_Limit layer, the dataset's summary still states that speed-limit and smart-motorway information was removed pending validation. Do not assume the layer is populated or suitable: inspect its actual records and metadata before use.


## National Highways Link/Node schema inspection (1 January 2027)

The live public Feature Service's Link and Node layer definitions have now been inspected directly, rather than relying only on the portal's layer list.

### Link layer (FeatureServer layer 1)

The Link layer is a polyline feature layer. Its published fields include:

- `linkid` (GUID) and `linkref` — stable link identity/reference.
- `linkcategory` — includes A Road, B Road and Motorway categories.
- `linkform` — includes Dual Carriageway and other road-form values.
- `directionality` — coded as Both Directions, In Direction or In Opposite Direction.
- `direction` — a separate compass/circulation direction attribute.
- `carriageway` — includes A Carriageway, B Carriageway and exit-slip categories.
- `startgradeseparation` and `endgradeseparation` — grade-separation values at link ends.
- `startnode` and `endnode` — required GUID references to Node records.
- `operationalstate` — includes Open and construction/prospective states.
- `roadname`, `numberoflanes`, `ownership`, `srn`, and `parentlinkref`.

The layer exposes relationships from Link to Node at both start and end, plus related turn-restriction, access-restriction, road-reference, street-reference, lane and speed-limit records. Its service definition reports a maximum record count of 2,000 and supports JSON, GeoJSON and PBF query formats. Geometry is polyline with Z values; the service reports no M values.

### Node layer (FeatureServer layer 0)

The Node layer is a point feature layer. It exposes:

- `nodeid` (GUID), which is the key referenced by Link start/end nodes.
- `nodetype`, including Junction, PseudoNode and Roundabout.
- `junctionnumber1` and `junctionnumber2`.
- Node relationships back to Link start/end records and to junction-reference records.

### What this establishes — and what it does not

This schema is a strong technical fit for a carriageway-aware routing prototype: it explicitly carries carriageway identity, directionality, start/end connectivity and grade-separation attributes. It is materially more promising than a generic road centreline.

It does **not** yet prove that route tracing is safe. Before use, the prototype must inspect coded-value domains in full, confirm how geometry vertex order relates to start/end nodes and the directionality codes, test whether A/B carriageway labels consistently match the marker-post gazetteer's A/B convention, and validate link transitions at junctions, slip roads, roundabouts and grade-separated crossings. The public layer is a view with a 2,000-record query limit, so extraction must handle pagination/object-ID batching and check whether the downloadable File Geodatabase has equivalent schema and records.

No route engine or sign-position dots should be enabled until those tests pass. The source is currently approved only for a controlled technical evaluation, not as an already validated production routing source.

Official live schema references:
- Link layer: https://services-eu1.arcgis.com/mZXeBXkkZpekxjXT/ArcGIS/rest/services/Network_Model_Public_view2/FeatureServer/1
- Node layer: https://services-eu1.arcgis.com/mZXeBXkkZpekxjXT/ArcGIS/rest/services/Network_Model_Public_view2/FeatureServer/0
- Feature Service: https://services-eu1.arcgis.com/mZXeBXkkZpekxjXT/arcgis/rest/services/Network_Model_Public_view2/FeatureServer
