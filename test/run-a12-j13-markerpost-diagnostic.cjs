const { chromium } = require("playwright");
const { spawn } = require("child_process");
const http = require("http");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const reportPath = path.join(__dirname, "a12-j13-markerpost-diagnostic-report.json");
const port = 8773;
const expectedMarkerKm = 109.6;
const diagnosticRadiusMetres = 15000;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function distance(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const x = Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function markerKm(reference) {
  const match = String(reference || "").trim().toUpperCase().match(/^P?(\d+)\/(\d+)([AB])$/);
  return match ? Number(match[1]) + Number(match[2]) / 10 : null;
}

(async () => {
  const server = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], {
    cwd: root, stdio: "ignore"
  });
  let browser;
  try {
    await new Promise((resolve, reject) => {
      const started = Date.now();
      const check = () => {
        if (server.exitCode !== null) return reject(new Error("Local web server exited."));
        const req = http.get(`http://127.0.0.1:${port}/test/`, res => { res.resume(); resolve(); });
        req.on("error", () => {
          if (Date.now() - started > 15000) reject(new Error("Local web server did not start."));
          else setTimeout(check, 250);
        });
      };
      check();
    });

    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage();
    page.setDefaultTimeout(120000);
    const pageErrors = [];
    page.on("pageerror", error => pageErrors.push(error.message));

    await page.goto(`http://127.0.0.1:${port}/test/`, { waitUntil: "load" });
    await page.waitForFunction(() =>
      document.querySelector("#status")?.textContent.includes("All marker-post, junction and slip-road data is ready.")
    );

    const loaded = await page.evaluate(() => ({
      csv: document.querySelector("#csvMessage")?.textContent || "",
      geo: document.querySelector("#geoMessage")?.textContent || "",
      points: junctions.map(j => ({
        lat: j.lat, lon: j.lon, name: j.name, ref: j.ref,
        junctionTag: j.junctionTag, highway: j.highway, tags: j.tags
      })),
      posts: markerPosts.filter(p =>
        String(p.road).trim().toUpperCase() === "A12" &&
        /^[P]?\d+\/\d+[AB]$/i.test(String(p.reference).trim())
      ).map(p => ({ reference: p.reference, road: p.road, lat: p.lat, lon: p.lon }))
    }));

    assert(loaded.csv.includes("89,520 marker posts"), "Marker-post database did not load: " + loaded.csv);
    assert(loaded.geo.includes("30 of 30 files"), "All 30 map files did not load: " + loaded.geo);

    const normal = value => String(value || "").trim().toUpperCase().replace(/[^0-9A-Z]/g, "");
    const numbered = loaded.points.filter(j => [
      j.ref, j.tags?.ref, j.tags?.["junction:ref"], j.junctionTag
    ].some(value => normal(value) === "13"));
    const candidates = numbered.map(point => ({
      point: { name: point.name, ref: point.ref, lat: point.lat, lon: point.lon,
        osmId: point.tags?.["@id"] || point.tags?.id || null },
      nearestPostDistance: Math.min(...loaded.posts.map(post => distance(point, post)))
    })).filter(x => x.nearestPostDistance <= diagnosticRadiusMetres)
      .sort((a, b) => a.nearestPostDistance - b.nearestPostDistance);

    assert(candidates.length > 0, "No A12 J13 candidate point found within the diagnostic radius.");
    const point = candidates[0].point;
    const spatial = loaded.posts.map(post => ({
      ...post,
      distanceMetres: Math.round(distance(point, post)),
      markerKm: markerKm(post.reference)
    })).sort((a, b) => a.distanceMetres - b.distanceMetres);
    const byReference = loaded.posts.map(post => ({
      ...post,
      markerKm: markerKm(post.reference),
      differenceKm: Math.abs(markerKm(post.reference) - expectedMarkerKm),
      distanceMetres: Math.round(distance(point, post))
    })).sort((a, b) => a.differenceKm - b.differenceKm || a.distanceMetres - b.distanceMetres);

    // Report gaps in the A12 A/B marker-post gazetteer around J13.
    // This is a coverage warning only: absent rows do not prove physical posts are absent.
    const referencePositions = new Map();
    loaded.posts.forEach(post => {
      const km = markerKm(post.reference);
      if (km === null || km < 108 || km > 115.9) return;
      const key = km.toFixed(1);
      if (!referencePositions.has(key)) referencePositions.set(key, []);
      referencePositions.get(key).push(post.reference);
    });
    const missingTenths = [];
    for (let tenths = 1080; tenths <= 1159; tenths++) {
      const key = (tenths / 10).toFixed(1);
      if (!referencePositions.has(key)) missingTenths.push(key);
    }
    const missingRanges = [];
    missingTenths.forEach(value => {
      const last = missingRanges[missingRanges.length - 1];
      if (last && Math.round(Number(last.to) * 10) + 1 === Math.round(Number(value) * 10)) {
        last.to = value;
        last.count++;
      } else {
        missingRanges.push({ from: value, to: value, count: 1 });
      }
    });
    const postsInCoverageWindow = loaded.posts.filter(post => {
      const km = markerKm(post.reference);
      return km !== null && km >= 108 && km <= 115.9;
    });
    const markerReferenceCoverage = {
      windowKm: { from: 108.0, to: 115.9 },
      expected100mReferencePositions: 80,
      representedReferencePositions: referencePositions.size,
      unrepresentedReferencePositions: missingTenths.length,
      unrepresentedRanges: missingRanges,
      postRowsInWindow: postsInCoverageWindow.length,
      suffixCounts: {
        A: postsInCoverageWindow.filter(post => /A$/i.test(post.reference)).length,
        B: postsInCoverageWindow.filter(post => /B$/i.test(post.reference)).length
      },
      interpretation: "This identifies positions with no A12 A/B gazetteer row in the selected reference window. It is a source-data coverage warning, not proof that physical marker posts are absent and not permission to infer a junction match."
    };

    // Historical cross-check against Highways England's official 2015 marker-post listing.
    // The PDF lists A12 P108/0A-P108/4A, then resumes at P113/3A; the 48 intervening
    // tenths are not listed. It then continues through P115/9A in this window.
    // This records what the 2015 source says; it does not establish whether physical signs existed.
    const historicExpectedReferences = [];
    for (let tenths = 1080; tenths <= 1084; tenths++) {
      const value = (tenths / 10).toFixed(1).split(".");
      historicExpectedReferences.push("P" + value[0] + "/" + value[1] + "A");
    }
    for (let tenths = 1133; tenths <= 1159; tenths++) {
      const value = (tenths / 10).toFixed(1).split(".");
      historicExpectedReferences.push("P" + value[0] + "/" + value[1] + "A");
    }
    const historicExpectedSet = new Set(historicExpectedReferences);
    const currentReferenceSet = new Set(postsInCoverageWindow.map(post =>
      String(post.reference || "").trim().toUpperCase()
    ));
    const missingFromCurrent = historicExpectedReferences.filter(reference =>
      !currentReferenceSet.has(reference)
    );
    const additionalInCurrent = Array.from(currentReferenceSet).filter(reference =>
      !historicExpectedSet.has(reference)
    ).sort();
    const p1084 = loaded.posts.find(post => normal(post.reference) === "P1084A");
    const p1133 = loaded.posts.find(post => normal(post.reference) === "P1133A");
    assert(p1084 && p1133, "Expected the historic A12 anchor posts P108/4A and P113/3A.");
    const historicSourceComparison = {
      source: {
        publisher: "Highways England",
        publicationDate: "2015-07-03",
        landingPage: "https://www.gov.uk/government/publications/marker-post-locations",
        document: "Marker Posts PDF (6.44 MB, 1,599 pages)",
        documentPage: 104,
        documentUrl: "https://assets.publishing.service.gov.uk/media/5a74f61540f0b6399b2af8f9/Copy_of_MarkerpostFinder.pdf#page=104"
      },
      referenceRangesListed: [
        { from: "108.0", to: "108.4", suffix: "A", junctionRange: "J12/13", count: 5 },
        { from: "113.3", to: "115.1", suffix: "A", junctionRange: "J13/14", count: 19 },
        { from: "115.2", to: "115.9", suffix: "A", junctionRange: "J14/15", count: 8 }
      ],
      historicUnlistedRange: {
        from: "108.5",
        to: "113.2",
        tenthsWithoutA12ReferenceRows: 48,
        exactP1096AorBListed: false
      },
      currentDataset: {
        rowsInWindow: postsInCoverageWindow.length,
        distinctReferencesInWindow: currentReferenceSet.size,
        suffixCounts: markerReferenceCoverage.suffixCounts,
        missingHistoricReferences: missingFromCurrent,
        additionalReferencesNotInHistoricList: additionalInCurrent,
        exactReferenceSetMatch: missingFromCurrent.length === 0 && additionalInCurrent.length === 0
      },
      spatialAnchors: {
        junctionPoint: { name: point.name, lat: point.lat, lon: point.lon, osmId: point.osmId },
        beforeGap: {
          reference: p1084.reference,
          lat: p1084.lat,
          lon: p1084.lon,
          distanceFromJunctionMetres: Math.round(distance(point, p1084))
        },
        afterGap: {
          reference: p1133.reference,
          lat: p1133.lat,
          lon: p1133.lon,
          distanceFromJunctionMetres: Math.round(distance(point, p1133))
        },
        straightLineBetweenAnchorPostsMetres: Math.round(distance(p1084, p1133))
      },
      separateJunctionReference: {
        source: "Roads.org.uk",
        sourceUrl: "https://www.roads.org.uk/motorway/a12/370",
        reportedA12J13MarkerpostKm: expectedMarkerKm,
        note: "This is a secondary junction-page reference. It is not an exact marker-post row in the 2015 Highways England listing."
      },
      interpretation: "The current app's A12 records in 108.0-115.9 km match the reference set recorded in the official 2015 Highways England listing: 32 A-suffix rows, with the same 108.5-113.2 km reference gap. The gap therefore predates the current app dataset and is not explained by a recent app import alone. The listing does not prove that physical posts were absent. The separate 109.6 km junction reference needs reconciliation against the official marker-post sequence before it is used as an exact post expectation. No junction match or matching-rule change is authorised by this evidence."
    };
    assert(historicSourceComparison.currentDataset.exactReferenceSetMatch,
      "Current A12 marker references differ from the 2015 Highways England listing. Missing: " +
      missingFromCurrent.join(", ") + "; additional: " + additionalInCurrent.join(", "));
    assert(postsInCoverageWindow.length === 32 && markerReferenceCoverage.suffixCounts.A === 32 &&
      markerReferenceCoverage.suffixCounts.B === 0,
      "Unexpected A12 J13 coverage-window row or suffix count.");

    // Public National Highways sources do not expose a direct crosswalk between
    // Roads.org.uk's route-level markerpost value and NH's section-local chainage.
    // Record the source schemas and the remaining evidence needed; do not infer a match.
    const publicLinearReferenceAssessment = {
      secondaryReference: {
        source: "Roads.org.uk",
        field: "Markerpost",
        valueKm: expectedMarkerKm,
        sourceUrl: "https://www.roads.org.uk/motorway/a12/370",
        classification: "Secondary route/junction reference; not an exact P-format post row."
      },
      official2021MarkerPostDataset: {
        publisher: "Highways England",
        publicationDate: "2021-09-02",
        sourceUrl: "https://www.gov.uk/government/publications/marker-posts-on-the-strategic-road-network",
        csvPreviewUrl: "https://www.gov.uk/csv-preview/6130c709d3bf7f037f163089/SRN_Marker_Posts.csv",
        previewedFields: [
          "central_asset_id", "section", "asset_number", "contract_area_code",
          "ward_code", "area_code", "customer_code", "feature_type_code",
          "feature_group_code", "feat_ext_1_easting", "feat_ext_1_northing"
        ],
        previewedFeatureCodes: ["MKRF"],
        assetCatalogueDefinition: {
          assetCode: "MKRF",
          sourceUrl: "https://nationalhighways.co.uk/media/vjybq5ev/admmv13_part_4_asset_reference_catalogue_final.pdf",
          page: 56,
          description: "Physical reference markers typically located on the hard shoulder or central reserve, showing the direction to the nearest ERT approximately every 100m on motorway sections."
        },
        limitation: "The previewed records use the MKRF reference-marker asset code. National Highways defines that as a physical reference-marker asset class; the published preview does not provide a crosswalk from those asset IDs to the app's P-format A/B driver-location references. They must not be treated as equivalent without further evidence."
      },
      currentNationalHighwaysNetworkModel: {
        publisher: "National Highways",
        sourceUrl: "https://services-eu1.arcgis.com/mZXeBXkkZpekxjXT/arcgis/rest/services/Network_Model_Public_view2/FeatureServer",
        metadataUrl: "https://www.arcgis.com/sharing/rest/content/items/4b64217e40dc48ebb38315a9a95c96e5/info/metadata/metadata.xml?format=default&output=html",
        linkLayer: {
          id: 1,
          exposedReferenceFields: [
            "linkref", "linkcategory", "linkdesc", "linkform", "directionality",
            "direction", "carriageway", "roadname", "startnode", "endnode"
          ],
          exposesSectionChainage: false
        },
        junctionTable: {
          id: 14,
          exposedFields: ["roadnumber", "junctionnumber", "junctionname", "toid"],
          exposesChainage: false
        },
        junctionReferenceTable: {
          id: 15,
          exposedFields: ["junctionid", "nodeid", "junctiontoid", "nodetoid"],
          exposesChainage: false
        },
        limitation: "The public Link, Junction and Junction_Reference schemas reviewed do not expose section start/end chainage or a route-kilometre crosswalk."
      },
      nationalHighwaysLinearReferencingStandard: {
        document: "Asset Data Management Manual, Part 2, Version 13.0",
        date: "2021-10",
        sourceUrl: "https://nationalhighways.co.uk/media/jrzbnvrl/admmv13_part_2_requirements_and_additional_information_final.pdf",
        relevantPages: [25, 26, 27, 52],
        principles: [
          "The Approved Network Model divides roads into sections with fixed start and end positions.",
          "Chainage is measured from each section start to its end in metres and follows the section reference direction.",
          "Section labels are not required to be sequential along a road; each side of a dual carriageway is referenced separately.",
          "Assets are associated with a section label and start and/or end chainage."
        ]
      },
      conclusion: "The public material reviewed does not provide a verified conversion from the secondary 109.6 km junction reference to National Highways section-local chainage or to a physical P109/6A or P109/6B marker post. An authoritative reconciliation requires National Highways to confirm the applicable A12 section label(s), direction, section start/end chainage and any relevant roadside reference-marker or driver-location-sign asset record at J13. No physical-post absence, exact post identity, junction match or matching-rule change is inferred."
    };
    assert(publicLinearReferenceAssessment.official2021MarkerPostDataset.previewedFields.includes("section") &&
      publicLinearReferenceAssessment.currentNationalHighwaysNetworkModel.linkLayer.exposesSectionChainage === false &&
      publicLinearReferenceAssessment.nationalHighwaysLinearReferencingStandard.principles.length === 4,
      "Public linear-reference source assessment is incomplete.");
    
    const report = {
      createdAt: new Date().toISOString(),
      purpose: "Read-only A12 J13 source-history diagnostic. It compares the app's A/B marker-post records with the official 2015 Highways England marker-post listing and a separately published 109.6km junction reference. This is investigative only and does not change junction acceptance thresholds or assign a junction match.",
      dataLoad: { csv: loaded.csv, geo: loaded.geo },
      publishedReference: { road: "A12", junction: "J13", name: "Trueloves Interchange", markerKm: expectedMarkerKm, source: "Roads.org.uk", sourceUrl: "https://www.roads.org.uk/motorway/a12/370" },
      diagnosticRadiusMetres,
      candidatePointCount: candidates.length,
      candidatePoints: candidates,
      a12ABPostCount: loaded.posts.length,
      markerReferenceCoverage,
      historicSourceComparison,
      publicLinearReferenceAssessment,
      exactP1096AorBPresent: loaded.posts.some(p => /^P?109\/6[AB]$/i.test(String(p.reference).trim())),
      nearestByGeography: spatial.slice(0, 25),
      nearestByPublishedMarkerReference: byReference.slice(0, 25),
      pageErrors
    };

    assert(pageErrors.length === 0, "Browser JavaScript errors: " + pageErrors.join(" | "));
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log("A12 J13 markerpost diagnostic: " + loaded.posts.length + " A/B posts; exact P109/6 present: " + report.exactP1096AorBPresent);
    console.log("A12 marker-reference coverage 108.0-115.9: " + markerReferenceCoverage.representedReferencePositions + "/80 positions represented; gaps: " + markerReferenceCoverage.unrepresentedRanges.map(g => g.from + "-" + g.to + " (" + g.count + ")").join("; "));
    console.log("2015 Highways England source comparison: " + historicSourceComparison.currentDataset.exactReferenceSetMatch + " (" + historicSourceComparison.currentDataset.distinctReferencesInWindow + " current references match " + historicExpectedReferences.length + " historic references).");
    console.log("Public linear-reference assessment: no verified public crosswalk from 109.6km to NH section chainage or a P109/6 physical post.");
    console.log("Nearest geographically: " + spatial.slice(0, 8).map(p => p.reference + " " + p.distanceMetres + "m").join("; "));
    console.log("Nearest reference: " + byReference.slice(0, 8).map(p => p.reference + " " + p.distanceMetres + "m (" + p.differenceKm.toFixed(1) + "km ref offset)").join("; "));
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
  }
})().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
