const { chromium } = require("playwright");
const { spawn } = require("child_process");
const http = require("http");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const reportPath = path.join(__dirname, "a1m-j5-acceptance-report.json");
const port = 8769;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function distanceMetres(lat1, lon1, lat2, lon2) {
  const toRad = value => value * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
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

    const csv = await page.locator("#csvMessage").textContent();
    const geo = await page.locator("#geoMessage").textContent();
    assert(csv.includes("89,520 marker posts"), "Expected all 89,520 marker posts: " + csv);
    assert(geo.includes("30 of 30 files"), "Expected all 30 map files: " + geo);

    const anchorEvidence = await page.evaluate(async () => {
      const response = await fetch("../Gazetteer_All_Mposts_with_GPS.csv");
      if (!response.ok) throw new Error("Could not independently reload marker-post gazetteer.");
      const parsed = Papa.parse(await response.text(), { header: true, skipEmptyLines: true });
      const selected = ["P36/9A", "P36/9B"].map(reference => {
        // Marker references repeat on different roads and sections. Select the
        // closest matching A1M record to the candidate, not the first CSV row.
        const target = { lat: 51.8023659, lon: -0.2281354 };
        const rad = value => value * Math.PI / 180;
        const candidates = parsed.data
          .filter(item => item.BD === reference && item.DD === "A1M")
          .map(row => {
            const lat = Number(row.Latitude);
            const lon = Number(row.Longitude);
            const dLat = rad(lat - target.lat);
            const dLon = rad(lon - target.lon);
            const a = Math.sin(dLat / 2) ** 2 +
              Math.cos(rad(target.lat)) * Math.cos(rad(lat)) * Math.sin(dLon / 2) ** 2;
            const metres = 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
            return { lat, lon, distanceMetres: Math.round(metres), road: row.DD, tn: row.TN };
          })
          .filter(row => Number.isFinite(row.lat) && Number.isFinite(row.lon))
          .sort((a, b) => a.distanceMetres - b.distanceMetres);
        if (!candidates.length) return { reference, found: false, candidateCount: 0 };
        return { reference, found: true, candidateCount: candidates.length, ...candidates[0] };
      });
      return { errors: parsed.errors.length, anchors: selected };
    });

    assert(anchorEvidence.errors === 0, "Marker-post CSV parsing reported errors.");
    for (const anchor of anchorEvidence.anchors) {
      assert(anchor.found, "Missing independent A1M mainline anchor " + anchor.reference);
      assert(anchor.distanceMetres <= 300,
        anchor.reference + " is outside the 300m mainline confirmation threshold: " + anchor.distanceMetres + "m");
    }

    await page.locator("#markerSearch").fill("J5");
    await page.locator("#roadSearch").fill("A1M");
    await page.locator("#searchButton").click();
    await page.waitForFunction(() =>
      !document.querySelector("#results")?.textContent.includes("Searching...")
    );

    const result = await page.locator("#results").innerText();
    const nearby = await page.locator("#nearby").innerText();
    assert(/A1M J5 — 1 numbered point\(s\) confirmed/.test(result),
      "Expected exactly one independently confirmed A1(M) J5 candidate: " + result);
    assert(result.includes("Lemsford Interchange"), "J5 result did not identify Lemsford: " + result);
    assert(result.includes("P36/9A"), "J5 result did not use the closest A1M mainline anchor P36/9A: " + result);
    assert(nearby.includes("nearby link section(s) highlighted"),
      "Expected mapped slip-road diagnostics for the one-sided J5: " + nearby);

    assert(pageErrors.length === 0, "Browser JavaScript errors: " + pageErrors.join(" | "));

    const report = {
      outcome: "PASS",
      road: "A1M",
      junction: "J5",
      name: "Lemsford Interchange",
      junctionType: "Restricted northbound-entry-only junction",
      candidateCoordinate: { lat: 51.8023659, lon: -0.2281354 },
      candidateSource: "Northern endpoint of OSM motorway_link way/1346912438, continuing way/147369385; both tagged junction:ref=5 and destination:ref=A1(M), one-way.",
      dataLoad: { csv, geo },
      independentMainlineAnchors: anchorEvidence.anchors,
      appResult: result,
      nearbyLinkDiagnostics: nearby,
      pageErrors
    };
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log("A1(M) J5 LEMSFORD ACCEPTANCE PASSED");
    console.log(JSON.stringify(report, null, 2));
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
  }
})().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
