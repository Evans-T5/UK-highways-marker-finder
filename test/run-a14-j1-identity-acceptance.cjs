const { chromium } = require("playwright");
const { spawn } = require("child_process");
const http = require("http");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const reportPath = path.join(__dirname, "a14-j1-identity-acceptance-report.json");
const port = 8770;
const candidate = { lat: 52.396502, lon: -1.031899 };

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

    const csv = await page.locator("#csvMessage").textContent();
    const geo = await page.locator("#geoMessage").textContent();
    assert(csv.includes("89,520 marker posts"), "Expected all 89,520 marker posts: " + csv);
    assert(geo.includes("30 of 30 files"), "Expected all 30 map files: " + geo);

    const anchorEvidence = await page.evaluate(async (target) => {
      const response = await fetch("../Gazetteer_All_Mposts_with_GPS.csv");
      if (!response.ok) throw new Error("Could not independently reload marker-post gazetteer.");
      const parsed = Papa.parse(await response.text(), { header: true, skipEmptyLines: true });
      const rad = value => value * Math.PI / 180;
      const distance = (lat, lon) => {
        const dLat = rad(lat - target.lat);
        const dLon = rad(lon - target.lon);
        const a = Math.sin(dLat / 2) ** 2 +
          Math.cos(rad(target.lat)) * Math.cos(rad(lat)) * Math.sin(dLon / 2) ** 2;
        return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      };
      const anchors = ["P10/2A", "P10/2B"].map(reference => {
        const rows = parsed.data.filter(row => row.BD === reference && row.DD === "A14")
          .map(row => ({
            reference,
            lat: Number(row.Latitude),
            lon: Number(row.Longitude),
            tn: row.TN
          }))
          .filter(row => Number.isFinite(row.lat) && Number.isFinite(row.lon))
          .map(row => ({ ...row, distanceMetres: Math.round(distance(row.lat, row.lon)) }))
          .sort((a, b) => a.distanceMetres - b.distanceMetres);
        return rows.length ? { found: true, candidateCount: rows.length, ...rows[0] } :
          { reference, found: false, candidateCount: 0 };
      });
      return { errors: parsed.errors.length, anchors };
    }, candidate);

    assert(anchorEvidence.errors === 0, "Marker-post CSV parsing reported errors.");
    for (const anchor of anchorEvidence.anchors) {
      assert(anchor.found, "Missing independent A14 mainline anchor " + anchor.reference);
      assert(anchor.distanceMetres <= 300,
        anchor.reference + " is outside the 300m mainline confirmation threshold: " + anchor.distanceMetres + "m");
    }

    async function search(junction) {
      await page.locator("#markerSearch").fill(junction);
      await page.locator("#roadSearch").fill("A14");
      await page.locator("#searchButton").click();
      await page.waitForFunction(() =>
        !document.querySelector("#results")?.textContent.includes("Searching...")
      );
      return page.locator("#results").innerText();
    }

    const j1 = await search("J1");
    assert(/A14 J1 — 1 numbered point\(s\) confirmed/.test(j1),
      "Expected exactly one independently confirmed A14 J1 candidate: " + j1);
    assert(j1.includes("Naseby Interchange"), "A14 J1 did not identify Naseby Interchange: " + j1);
    assert(j1.includes("P10/2A"), "A14 J1 did not use its nearest A14 mainline anchor P10/2A: " + j1);
    assert(!j1.includes("Dock Gate 1 Roundabout") && !j1.includes("OSM tag ref=62"),
      "A14 J1 incorrectly matched the unrelated A14 J62 Dock Gate 1 point: " + j1);

    const j62 = await search("J62");
    assert(j62.includes("Dock Gate 1 Roundabout") && j62.includes("OSM tag ref=62"),
      "A14 J62 should still identify Dock Gate 1 Roundabout with exact ref=62: " + j62);

    const j2 = await search("J2");
    assert(j2.includes("Kelmarsh"), "A14 J2 Kelmarsh regression check failed: " + j2);

    assert(pageErrors.length === 0, "Browser JavaScript errors: " + pageErrors.join(" | "));

    const report = {
      outcome: "PASS",
      road: "A14",
      junction: "J1",
      name: "Naseby Interchange",
      candidateCoordinate: candidate,
      candidateSource: "Roads.org.uk A14 J1 entry; Geograph photo 7835468 object location at the A5199 bridge over A14 and eastbound off-slip.",
      dataLoad: { csv, geo },
      independentMainlineAnchors: anchorEvidence.anchors,
      checks: {
        a14J1IdentifiesNaseby: true,
        a14J1ExcludesDockGate1: true,
        a14J62StillMatchesDockGate1: true,
        a14J2KelmarshStillMatches: true
      },
      a14J1Result: j1,
      a14J62Result: j62,
      a14J2Result: j2,
      pageErrors
    };
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log("A14 J1 NASEBY EVIDENCE ACCEPTANCE PASSED");
    console.log(JSON.stringify(report, null, 2));
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
  }
})().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});