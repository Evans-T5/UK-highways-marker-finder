# Chapter 8 calculator validation

Reviewed on 2 January 2027 against the [DfT Traffic Signs Manual](https://www.gov.uk/government/publications/traffic-signs-manual), Chapter 8, 2026 edition, ISBN 9780717668410. PDF SHA-256 `ef70022e8b89a58be687c1803c20891b10b649b4ca10e0e933908535dcd717b5`. The links below open PDF pages, two pages ahead of the printed numbering.

## What was checked

The test page matches all eight rows of [Table A1.1, printed p. 510](https://assets.publishing.service.gov.uk/media/6af1b68efcf06b4d956c99b6/traffic-sign-manual-chapter-8.pdf#page=512) for first sign siting, visibility, minimum sign size and end distance. This includes the two visibility values on faster single carriageways, three congestion variants of standard provision, three relaxation entries and the separate hard-shoulder-only row.

Run `node test/chapter8-calculator.test.mjs` from the repository root. The tests execute the test page's inline calculator with simulated controls. They cover 32 input combinations, including attempts to force a disabled option, and check transitions between rows and schemes. Distance conversion preserves the source range. The nominal sequence helper may return diagnostics only for the trial combination. Neither helper may grant placement permission.

## Limits of the results

- **Relaxation eligibility.** The test page withholds relaxation values when congestion is selected. This conservative trial rule reflects the flow requirement in [§2.3, printed p. 21](https://assets.publishing.service.gov.uk/media/6af1b68efcf06b4d956c99b6/traffic-sign-manual-chapter-8.pdf#page=23). Clearing the box cannot establish flow, duration, visibility, weather, staffing, risk or plan suitability.
- **Queues.** The lookup does not model queue length or extra advance warning. See [§5.8, printed p. 175](https://assets.publishing.service.gov.uk/media/6af1b68efcf06b4d956c99b6/traffic-sign-manual-chapter-8.pdf#page=177) and [Plan DZA3, printed p. 276](https://assets.publishing.service.gov.uk/media/6af1b68efcf06b4d956c99b6/traffic-sign-manual-chapter-8.pdf#page=278). DZA3 note 1 conditions the possible omission of the two-mile warning on relaxation and no expected queues.
- **Trial distances.** Plan DZA3 illustrates 1,600 m intervals. The helper converts a mile to 1,609.344 m. [Figure 7.25, printed p. 296](https://assets.publishing.service.gov.uk/media/6af1b68efcf06b4d956c99b6/traffic-sign-manual-chapter-8.pdf#page=298) depicts the four shorter metric offsets. Combining the offsets with a converted mile does not establish a complete layout. Check [§§5.3.8–14, printed pp. 161–162](https://assets.publishing.service.gov.uk/media/6af1b68efcf06b4d956c99b6/traffic-sign-manual-chapter-8.pdf#page=163) for geometry, plate units and tolerance. Do not apply an extra tolerance to nominal marker references.
- **Scope.** Table notes on repeaters, off-carriageway exceptions and side-specific signing need separate assessment. These tests cannot establish route identity, taper datum, sign visibility, site suitability or operational approval. Recheck the fixtures and source links when the official edition changes.
