const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const reportPath = path.join(__dirname, "m6-overpass-regional-comparison-report.json");
const expectedIds = [
  "way/3092022",
  "way/3092050",
  "way/3092051",
  "way/3135246",
  "way/3239957",
  "way/3239964",
  "way/3239965",
  "way/3239975",
  "way/3239976",
  "way/3239997",
  "way/3240004",
  "way/3289082",
  "way/3995601",
  "way/3995602",
  "way/4289762",
  "way/4289763",
  "way/4306889",
  "way/4414283",
  "way/4570315",
  "way/4570316",
  "way/4584496",
  "way/4584497",
  "way/4584498",
  "way/4584499",
  "way/4720088",
  "way/8126587",
  "way/23873376",
  "way/25409482",
  "way/25409515",
  "way/27406579",
  "way/27406580",
  "way/27406581",
  "way/27406582",
  "way/27406583",
  "way/27406584",
  "way/27406586",
  "way/27406587",
  "way/32880844",
  "way/33706255",
  "way/55832320",
  "way/55832321",
  "way/78209235",
  "way/78209277",
  "way/78212867",
  "way/136412514",
  "way/136412515",
  "way/136412517",
  "way/142576840",
  "way/142576843",
  "way/142576859",
  "way/142578211",
  "way/142578215",
  "way/142578219",
  "way/165356266",
  "way/181088013",
  "way/182738475",
  "way/195866726",
  "way/204901082",
  "way/204901083",
  "way/206184727",
  "way/230597668",
  "way/230597670",
  "way/232730738",
  "way/232730739",
  "way/232730740",
  "way/232730741",
  "way/270190101",
  "way/270190102",
  "way/270190103",
  "way/275996284",
  "way/435137561",
  "way/435137563",
  "way/435137575",
  "way/891865625",
  "way/934683483",
  "way/1045115724",
  "way/1074522637",
  "way/1080978934",
  "way/1091092222",
  "way/1252381911",
  "way/1252381912",
  "way/1252381913",
  "way/1252381914",
  "way/1252381915",
  "way/1252381916",
  "way/1252381917",
  "way/1337576994",
  "way/1337576995",
  "way/1338732184",
  "way/1338732185",
  "way/1546572618",
  "way/1581791432"
];
const targets = [
  { junction: "M6 J1 Rugby", lat: 52.408100, lon: -1.245700 },
  { junction: "M6 J2 Ansty", lat: 52.437900, lon: -1.429800 },
  { junction: "M6 J30 Blacow Bridge", lat: 53.735900, lon: -2.648700 }
];
const SEARCH_RADIUS_METRES = 2500;
const MAX_NEAREST = 12;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
function lineStrings(geometry) {
  if (!geometry) return [];
  if (geometry.type === "LineString") return [geometry.coordinates];
  if (geometry.type === "MultiLineString") return geometry.coordinates;
  if (geometry.type === "GeometryCollection") return (geometry.geometries || []).flatMap(lineStrings);
  return [];
}
function pointSegmentDistance(lat, lon, a, b) {
  const kx = 111320 * Math.cos(lat * Math.PI / 180);
  const ax = (a[0] - lon) * kx, ay = (a[1] - lat) * 111320;
  const bx = (b[0] - lon) * kx, by = (b[1] - lat) * 111320;
  const dx = bx - ax, dy = by - ay;
  const denominator = dx * dx + dy * dy;
  const t = denominator ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / denominator)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}
function featureId(feature, file, index) {
  const props = feature.properties || {};
  return feature.id || props["@id"] || props.id || (props.type && props.id ? props.type + "/" + props.id : null) || file + "#feature-" + index;
}

(async () => {
  assert(expectedIds.length === 92 && new Set(expectedIds).size === 92,
    "The frozen Overpass reference list must contain exactly 92 unique OSM way IDs.");
  const mainlineFiles = new Set(["M25_A282_mainline.geojson", "scotland-m8-m9-mainline.geojson"]);
  const files = fs.readdirSync(root).filter(name => name.toLowerCase().endsWith(".geojson") && !mainlineFiles.has(name)).sort();
  assert(files.length === 27, "Expected 27 root regional junction/slip-road GeoJSON exports (excluding separately catalogued mainline files); found " + files.length);

  const expectedSet = new Set(expectedIds);
  const foundIn = new Map();
  const regionalElements = new Map();
  const fileStats = [];

  for (const file of files) {
    const collection = JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
    assert(collection.type === "FeatureCollection" && Array.isArray(collection.features),
      "Invalid GeoJSON FeatureCollection: " + file);
    let matchedIds = 0, lineFeatures = 0;
    for (let index = 0; index < collection.features.length; index++) {
      const feature = collection.features[index];
      const id = featureId(feature, file, index);
      if (expectedSet.has(id)) {
        matchedIds++;
        if (!foundIn.has(id)) foundIn.set(id, []);
        foundIn.get(id).push(file);
      }
      const lines = lineStrings(feature.geometry);
      if (!lines.length) continue;
      lineFeatures++;
      const props = feature.properties || {};
      const existing = regionalElements.get(id);
      if (existing) {
        if (!existing.sources.includes(file)) existing.sources.push(file);
      } else {
        regionalElements.set(id, { id, properties: props, lines, sources: [file] });
      }
    }
    fileStats.push({
      file, featureCount: collection.features.length, lineFeatureCount: lineFeatures,
      matchedOverpassIdCount: matchedIds, timestamp: collection.timestamp || null
    });
  }

  const proximityResults = targets.map(target => {
    const ranked = [];
    for (const element of regionalElements.values()) {
      let nearest = Infinity;
      for (const line of element.lines) {
        for (let i = 1; i < line.length; i++) {
          const a = line[i - 1], b = line[i];
          if (!Array.isArray(a) || !Array.isArray(b) || a.length < 2 || b.length < 2) continue;
          nearest = Math.min(nearest, pointSegmentDistance(target.lat, target.lon, a, b));
        }
      }
      if (nearest <= SEARCH_RADIUS_METRES) {
        const p = element.properties;
        ranked.push({
          osmId: element.id, distanceMetres: Math.round(nearest),
          highway: p.highway || null, ref: p.ref || null, name: p.name || null,
          sources: element.sources.slice().sort()
        });
      }
    }
    ranked.sort((a, b) => a.distanceMetres - b.distanceMetres || a.osmId.localeCompare(b.osmId));
    return {
      junction: target.junction, coordinate: { lat: target.lat, lon: target.lon },
      regionalLineFeatureCountWithinRadius: ranked.length,
      nearestFeatures: ranked.slice(0, MAX_NEAREST),
      nearestMotorwayFeatures: ranked.filter(x => x.highway === "motorway").slice(0, MAX_NEAREST),
      nearestMotorwayLinks: ranked.filter(x => x.highway === "motorway_link").slice(0, MAX_NEAREST),
      nearestTrunkLinks: ranked.filter(x => x.highway === "trunk_link").slice(0, MAX_NEAREST)
    };
  });

  const matchedIds = expectedIds.filter(id => foundIn.has(id));
  const report = {
    createdAt: new Date().toISOString(),
    purpose: "Read-only comparison of 92 OSM way IDs from the supplied three-area Overpass Turbo GeoJSON against all 27 root regional GeoJSON exports, with nearby regional line geometry retained as separate evidence.",
    source: {
      suppliedOverpassFeatureCount: 92,
      suppliedOverpassDistinctWayIdCount: new Set(expectedIds).size,
      sourceFile: "export(1).geojson (user-supplied; not copied into or required by the application)",
      targetCoordinates: targets,
      overpassQueryRadiusMetres: 1200
    },
    method: "Compare exact OSM IDs using feature.id first, then properties['@id']; independently calculate nearest regional line geometry using a local equirectangular point-to-segment approximation. Nearby geometry does not imply identical OSM identity or physical junction connection.",
    regionalExportCount: files.length,
    regionalUniqueLineElementCount: regionalElements.size,
    exactIdMatches: matchedIds.length,
    exactIdMissingCount: expectedIds.length - matchedIds.length,
    exactIdMatchesByWay: matchedIds.map(id => ({ osmId: id, sourceFiles: foundIn.get(id) })),
    missingOverpassWayIds: expectedIds.filter(id => !foundIn.has(id)),
    files: fileStats,
    proximitySearchRadiusMetres: SEARCH_RADIUS_METRES,
    proximityResults
  };

  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log("M6 OVERPASS / REGIONAL EXPORT COMPARISON");
  console.log(JSON.stringify({
    regionalExportCount: report.regionalExportCount,
    suppliedOverpassWayIds: expectedIds.length,
    exactIdMatches: report.exactIdMatches,
    exactIdMissingCount: report.exactIdMissingCount,
    regionalUniqueLineElementCount: report.regionalUniqueLineElementCount,
    filesWithExactMatches: fileStats.filter(x => x.matchedOverpassIdCount).map(x => ({
      file: x.file, matched: x.matchedOverpassIdCount
    })),
    proximity: proximityResults.map(x => ({
      junction: x.junction,
      lineFeaturesWithinRadius: x.regionalLineFeatureCountWithinRadius,
      nearest: x.nearestFeatures.slice(0, 5)
    }))
  }, null, 2));
})().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
