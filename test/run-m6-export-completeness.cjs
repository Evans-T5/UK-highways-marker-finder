const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const reportPath = path.join(__dirname, "m6-export-completeness-report.json");
const targets = [
  { junction: "M6 J1 Rugby", lat: 52.408100, lon: -1.245700 },
  { junction: "M6 J2 Ansty", lat: 52.437900, lon: -1.429800 },
  { junction: "M6 J8 Ray Hall", lat: 52.561401, lon: -1.983462 },
  { junction: "M6 J8 M5 side", lat: 52.551013, lon: -1.941753 },
  { junction: "M6 J10A Essington", lat: 52.627160, lon: -2.045505 },
  { junction: "M6 J11A Saredon", lat: 52.674696, lon: -2.083271 },
  { junction: "M6 J30 Blacow Bridge", lat: 53.737839, lon: -2.649888 }
];
const LIMIT_METRES = 2500;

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
  const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(ax + t * dx, ay + t * dy);
}
function osmId(properties, fallback) {
  return properties["@id"] || properties.id || (properties.type && properties.id ? properties.type + "/" + properties.id : null) || fallback;
}

(async () => {
  const mainlineFiles = new Set(["M25_A282_mainline.geojson", "scotland-m8-m9-mainline.geojson"]);
  const files = fs.readdirSync(root).filter(name => name.toLowerCase().endsWith(".geojson") && !mainlineFiles.has(name)).sort();
  assert(files.length === 27, "Expected 27 root regional GeoJSON exports; found " + files.length);
  const elements = new Map();
  const fileStats = [];
  for (const file of files) {
    const fullPath = path.join(root, file);
    const collection = JSON.parse(fs.readFileSync(fullPath, "utf8"));
    assert(collection.type === "FeatureCollection" && Array.isArray(collection.features),
      "Invalid GeoJSON FeatureCollection: " + file);
    let lineFeatureCount = 0;
    for (let index = 0; index < collection.features.length; index++) {
      const feature = collection.features[index];
      const lines = lineStrings(feature.geometry);
      if (!lines.length) continue;
      lineFeatureCount++;
      const props = feature.properties || {};
      const id = osmId(props, file + "#feature-" + index);
      const existing = elements.get(id);
      if (existing) {
        if (!existing.sources.includes(file)) existing.sources.push(file);
      } else {
        elements.set(id, {
          id, properties: props, lines, sources: [file]
        });
      }
    }
    fileStats.push({ file, features: collection.features.length, lineFeatures: lineFeatureCount,
      timestamp: collection.timestamp || null });
  }

  const results = targets.map(target => {
    const ranked = [];
    for (const element of elements.values()) {
      const props = element.properties;
      const highway = props.highway || "";
      let nearest = Infinity;
      for (const line of element.lines) {
        for (let i = 1; i < line.length; i++) {
          const a = line[i - 1], b = line[i];
          if (!Array.isArray(a) || !Array.isArray(b) || a.length < 2 || b.length < 2) continue;
          nearest = Math.min(nearest, pointSegmentDistance(target.lat, target.lon, a, b));
        }
      }
      if (nearest <= LIMIT_METRES) {
        ranked.push({
          osmId: element.id,
          distanceMetres: Math.round(nearest),
          highway,
          ref: props.ref || null,
          name: props.name || null,
          sources: element.sources.slice().sort(),
          duplicateSourceCount: element.sources.length
        });
      }
    }
    ranked.sort((a, b) => a.distanceMetres - b.distanceMetres || a.osmId.localeCompare(b.osmId));
    return {
      junction: target.junction,
      coordinate: { lat: target.lat, lon: target.lon },
      nearestAnyRoadLinks: ranked.filter(x => /_link$/.test(x.highway)).slice(0, 10),
      nearestMotorwayLinks: ranked.filter(x => x.highway === "motorway_link").slice(0, 10),
      nearestTrunkLinks: ranked.filter(x => x.highway === "trunk_link").slice(0, 10),
      nearestLineFeatures: ranked.slice(0, 10)
    };
  });

  const duplicateIds = [...elements.values()].filter(x => x.sources.length > 1)
    .map(x => ({ osmId: x.id, sources: x.sources.slice().sort() }));
  const report = {
    createdAt: new Date().toISOString(),
    purpose: "Read-only audit of the 27 root regional junction/slip-road GeoJSON exports (excluding separately catalogued mainline geometry) against seven M6 junction reference coordinates. Distances are diagnostics only and do not establish physical connection or junction identity.",
    method: "Deduplicate by OSM element ID, retain every source filename, and calculate point-to-segment distance in a local equirectangular approximation. No app matching thresholds or datasets are changed.",
    regionalExportCount: files.length,
    uniqueLineElementCount: elements.size,
    duplicateElementCount: duplicateIds.length,
    duplicateElements: duplicateIds,
    files: fileStats,
    searchRadiusMetres: LIMIT_METRES,
    results
  };
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  console.log("M6 REGIONAL EXPORT COMPLETENESS AUDIT");
  console.log(JSON.stringify({
    regionalExportCount: report.regionalExportCount,
    uniqueLineElementCount: report.uniqueLineElementCount,
    duplicateElementCount: report.duplicateElementCount,
    results: results.map(x => ({
      junction: x.junction,
      nearestMotorwayLinks: x.nearestMotorwayLinks.slice(0, 3),
      nearestAnyRoadLinks: x.nearestAnyRoadLinks.slice(0, 3)
    }))
  }, null, 2));
})().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
