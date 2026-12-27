const { chromium } = require("playwright");
const { spawn } = require("child_process");
const http = require("http");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const reportPath = path.join(__dirname, "a12-candidate-diagnostics-report.json");
const port = 8772;
const refs = ["13", "31", "32A", "32B", "33"];

function assert(condition, message) {
  if (!condition) throw new Error(message);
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
      posts: markerPosts.filter(p => String(p.road).trim().toUpperCase() === "A12" && /[AB]$/i.test(String(p.reference)))
        .map(p => ({ reference: p.reference, road: p.road, lat: p.lat, lon: p.lon }))
    }));

    assert(loaded.csv.includes("89,520 marker posts"), "Marker-post database did not load: " + loaded.csv);
    assert(loaded.geo.includes("30 of 30 files"), "All 30 map files did not load: " + loaded.geo);

    function distance(a, b) {
      const rad = Math.PI / 180;
      const dLat = (b.lat - a.lat) * rad;
      const dLon = (b.lon - a.lon) * rad;
      const x = Math.sin(dLat / 2) ** 2 +
        Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
      return 6371000 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
    }

    const diagnosticRadiusMetres = 15000;
    const results = refs.map(ref => {
      const normal = value => String(value || "").trim().toUpperCase().replace(/[^0-9A-Z]/g, "");
      const numberedPoints = loaded.points.filter(j => [
        j.ref, j.tags?.ref, j.tags?.["junction:ref"], j.junctionTag
      ].some(value => normal(value) === normal(ref)));
      const allCandidates = numberedPoints.map(point => {
        const nearest = loaded.posts.map(post => ({
          ...post, distance: Math.round(distance(point, post))
        })).sort((a, b) => a.distance - b.distance).slice(0, 5);
        return {
          point: { name: point.name, ref: point.ref, junctionTag: point.junctionTag,
            highway: point.highway, lat: point.lat, lon: point.lon,
            osmId: point.tags?.["@id"] || point.tags?.id || null },
          nearestA12ABPosts: nearest,
          nearestDistanceMetres: nearest[0]?.distance ?? null,
          within300m: (nearest[0]?.distance ?? Infinity) <= 300
        };
      });
      // OSM junction refs are not globally unique. Keep only geographically
      // plausible candidates near the A12 A/B marker-post corridor; this is
      // a broad diagnostic window, not an acceptance threshold.
      const candidates = allCandidates
        .filter(candidate => candidate.nearestDistanceMetres !== null &&
          candidate.nearestDistanceMetres <= diagnosticRadiusMetres)
        .sort((a, b) => a.nearestDistanceMetres - b.nearestDistanceMetres);
      return {
        road: "A12", junction: "J" + ref,
        globallyNumberedPointCount: numberedPoints.length,
        pointCount: candidates.length,
        diagnosticRadiusMetres,
        candidates
      };
    });

    assert(pageErrors.length === 0, "Browser JavaScript errors: " + pageErrors.join(" | "));
    const report = {
      createdAt: new Date().toISOString(),
      purpose: "Independent diagnostic of A12 J13, J31, J32A, J32B and J33. OSM junction refs are not globally unique, so results include only numbered points within a broad 15km diagnostic radius of an A12 A/B marker post. This radius is for investigation only and does not change or override the app's 300m marker-post or 100m mainline acceptance thresholds.",
      dataLoad: { csv: loaded.csv, geo: loaded.geo },
      a12ABMarkerPostCount: loaded.posts.length,
      diagnosticRadiusMetres: 15000,
      results,
      pageErrors
    };
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    for (const result of results) {
      console.log(result.junction + ": " + result.pointCount +
        " local candidates (" + result.globallyNumberedPointCount +
        " globally numbered points checked)");
      for (const candidate of result.candidates) {
        console.log("  " + candidate.point.name + " " +
          candidate.point.lat + "," + candidate.point.lon +
          " nearest A/B " + candidate.nearestDistanceMetres + "m " +
          (candidate.nearestA12ABPosts[0]?.reference || "none"));
      }
    }
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
  }
})().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
