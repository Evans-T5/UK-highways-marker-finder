# GPS road-following experiment

Run `node test/gps-road-following.test.mjs` from the repository root. The
fixtures use invented metre offsets and an illustrative road label. They
establish no coverage, direction or carriageway layout for the A52.

## Inputs and safeguards

1. `gpsRoadTrace(evidence, network, offsetMetres)` first runs `gpsEvidence`.
   Usable, unknown, ambiguous or unavailable marker data block GPS fallback.
   Only explicit confirmation of no suitable marker or of a marker that
   cannot be seen can proceed through the remaining evidence checks.
2. The synthetic network uses a local metre grid centred on the simulated
   GPS fix. Latitude and longitude bind that frame to the evidence. No
   geographic projection, map selection or device access takes place.
   The source version, independently confirmed link, direction and road
   identity must agree. An explicit approach is required on a single
   carriageway. A dual carriageway requires independent A/B confirmation.
3. All segments compete for the fix, including parallel roads, slips and
   crossings. For this experiment the uncertainty radius is the sum of
   the fixture's device accuracy and alignment error. There is no default
   distance threshold. A possible second segment, even at the numerical
   boundary, blocks the trace. Near a vertex the trace also stops.
4. Links arrive ordered in the permitted travel direction. The trace
   follows connected mainline links upstream. It requires matching grade,
   exact geometric continuity and a verified transition into each downstream
   link. Ambiguous branches, cycles, gaps or insufficient length fail closed.
5. A successful result records the original fix, separation, along-link
   distance, traversed link IDs, upstream offset and target in the local
   metre grid. Failures return a reason without a target. Every outcome
   sets `signPlacementAllowed` to `false`.

## Limits

The tests assume a complete synthetic candidate set and independently
verified facts. They cannot detect an omitted road, establish the quality
of a location fix or validate a supplier's link orientation and turn rules.
The uncertainty model exercises ambiguity handling only. It establishes
no field tolerance or Chapter 8 requirement. The experiment is separate
from the signing calculator and supplies no sign coordinates to the map.
