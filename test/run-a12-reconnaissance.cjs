const { chromium } = require("playwright");
const { spawn } = require("child_process");
const http = require("http");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const reportPath = path.join(__dirname, "a12-reconnaissance-report.json");
const port = 8771;

// A12 numbered junctions, based on the published route list.
// Names are descriptive only; proximity matches remain review candidates.
const candidates = [
  ["A12", "J11", "Brook Street (M25 J28)"],
  ["A12", "J12", "Marylands"],
  ["A12", "J13", "Trueloves"],
  ["A12", "J14", "Furze Hill"],
  ["A12", "J15", "Webb's Farm"],
  ["A12", "J16", "Stock Road"],
  ["A12", "J17", "Howe Green"],
  ["A12", "J18", "Sandon"],
  ["A12", "J19", "Boreham"],
  ["A12", "J20A", "Hatfield Peverel South"],
  ["A12", "J20B", "Hatfield Peverel North"],
  ["A12", "J21", "Lynfield Motors"],
  ["A12", "J22", "Coleman's"],
  ["A12", "J23", "Kelvedon South"],
  ["A12", "J24", "Kelvedon North"],
  ["A12", "J25", "Marks Tey"],
  ["A12", "J26", "Colchester West"],
  ["A12", "J27", "Colchester Central"],
  ["A12", "J28", "Colchester North"],
  ["A12", "J29", "Ardleigh Crown"],
  ["A12", "J30", "Park Lane Birchwood"],
  ["A12", "J31", "East Bergholt"],
  ["A12", "J32A", "Capel St Mary South"],
  ["A12", "J32B", "Bentley Longwood"],
  ["A12", "J33", "Copdock Mill (A14 J55)"]
];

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
    assert(csv.includes("89,520 marker posts"), "Expected 89,520 marker posts: " + csv);
    assert(geo.includes("30 of 30 files"), "Expected all 30 map files: " + geo);

    const records = [];
    for (const [road, junction, expectedName] of candidates) {
      await page.locator("#markerSearch").fill(junction);
      await page.locator("#roadSearch").fill(road);
      await page.locator("#searchButton").click();
      await page.waitForFunction(() =>
        !document.querySelector("#results")?.textContent.includes("Searching...")
      );
      const result = await page.locator("#results").innerText();
      const nearby = await page.locator("#nearby").innerText();
      const match = result.match(/—\\s*(\\d+)\\s+numbered (?:junction )?point\\(s\\) confirmed/i);
      const points = match ? Number(match[1]) : 0;
      const outcome = points > 0 ? "PROXIMITY MATCH — REVIEW REQUIRED" :
        /No junction point numbered/i.test(result) ? "NO NUMBERED POINT IN EXPORT" :
        (/none was close enough/i.test(result) || result.includes("no A/B mainline post within")) ? "NOT CONFIRMED BY CURRENT EVIDENCE" :
        /No matching marker posts found/i.test(result) ? "SEARCH DID NOT ENTER JUNCTION MODE" : "UNRESOLVED";
      records.push({ road, junction, expectedName, outcome, points, result, nearby });
    }

    assert(pageErrors.length === 0, "Browser JavaScript errors: " + pageErrors.join(" | "));
    const report = {
      createdAt: new Date().toISOString(),
      purpose: "A12 numbered junction reconnaissance. Published junction names are labels for review only; proximity matches are not accepted identities.",
      dataLoad: { csv, geo },
      candidateCount: records.length,
      counts: {
        proximityMatches: records.filter(r => r.points > 0).length,
        noNumberedPoint: records.filter(r => r.outcome === "NO NUMBERED POINT IN EXPORT").length,
        notConfirmed: records.filter(r => r.outcome === "NOT CONFIRMED BY CURRENT EVIDENCE").length,
        searchModeErrors: records.filter(r => r.outcome === "SEARCH DID NOT ENTER JUNCTION MODE").length,
        unresolved: records.filter(r => r.outcome === "UNRESOLVED").length
      },
      results: records,
      pageErrors
    };
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log("A12 RECONNAISSANCE " + JSON.stringify(report.counts));
    for (const r of records) console.log(r.road + " " + r.junction + ": " + r.outcome + " (" + r.points + " points)");
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
  }
})().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
