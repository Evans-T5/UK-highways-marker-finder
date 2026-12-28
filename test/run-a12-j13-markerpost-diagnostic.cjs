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

    const report = {
      createdAt: new Date().toISOString(),
      purpose: "Read-only A12 J13 marker-post reference diagnostic. The published 109.6km markerpost is compared with the app's A/B marker-post records and the locally numbered OSM junction point. This is investigative only and does not change junction acceptance thresholds or assign a junction match.",
      dataLoad: { csv: loaded.csv, geo: loaded.geo },
      publishedReference: { road: "A12", junction: "J13", name: "Trueloves Interchange", markerKm: expectedMarkerKm },
      diagnosticRadiusMetres,
      candidatePointCount: candidates.length,
      candidatePoints: candidates,
      a12ABPostCount: loaded.posts.length,
      exactP1096AorBPresent: loaded.posts.some(p => /^P?109\/6[AB]$/i.test(String(p.reference).trim())),
      nearestByGeography: spatial.slice(0, 25),
      nearestByPublishedMarkerReference: byReference.slice(0, 25),
      pageErrors
    };

    assert(pageErrors.length === 0, "Browser JavaScript errors: " + pageErrors.join(" | "));
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log("A12 J13 markerpost diagnostic: " + loaded.posts.length + " A/B posts; exact P109/6 present: " + report.exactP1096AorBPresent);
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
