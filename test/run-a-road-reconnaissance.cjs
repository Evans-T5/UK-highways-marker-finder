const { chromium } = require("playwright");
const { spawn } = require("child_process");
const http = require("http");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const reportPath = path.join(__dirname, "a-road-reconnaissance-report.json");
const port = 8767;

// Southern A1(M) section and the Alconbury-to-Peterborough section.
// Names are descriptive references for the report, not acceptance assertions.
const candidates = [
  ["A1M", "J1", "Bignells Corner"],
  ["A1M", "J2", "Roestock"],
  ["A1M", "J3", "Roehyde"],
  ["A1M", "J4", "Oldings Corner"],
  ["A1M", "J5", "Lemsford"],
  ["A1M", "J6", "The Clock"],
  ["A1M", "J7", "Langley Sidings"],
  ["A1M", "J8", "Corey's Mill"],
  ["A1M", "J9", "Letchworth Gate"],
  ["A1M", "J10", "Stotfold"],
  ["A1M", "J14", "Alconbury"],
  ["A1M", "J15", "Sawtry"], ["A1M", "J16", "Norman Cross"],
  ["A1M", "J17", "Fletton Parkway"], ["A1M", "J34", "Blyth Interchange"],
  ["A1M", "J35", "Wadworth Interchange"], ["A1M", "J36", "Warmsworth Interchange"],
  ["A1M", "J37", "Marr"], ["A1M", "J38", "Redhouse"],
  ["A1M", "J40", "Darrington Interchange"], ["A1M", "J41", "Holmfield Interchange"],
  ["A1M", "J42", "Selby Fork Interchange"], ["A1M", "J43", "Hook Moor"],
  ["A1M", "J44", "Bramham"], ["A1M", "J45", "Grange Moor Roundabout"],
  ["A1M", "J46", "Kirk Deighton Interchange"], ["A1M", "J47", "Allerton Park Interchange"],
  ["A1M", "J48", "Unnamed junction (A6055/A168)"],
  ["A1M", "J49", "Dishforth Interchange"], ["A1M", "J50", "Baldersby Interchange"],
  ["A1M", "J51", "Leeming Interchange"], ["A1M", "J52", "Catterick Central"],
  ["A1M", "J53", "Scotch Corner"], ["A1M", "J56", "Barton Junction"],
  ["A1M", "J57", "Blackwell Roundabout"], ["A1M", "J58", "Burtree Interchange"],
  ["A1M", "J59", "Aycliffe Interchange"], ["A1M", "J60", "Bradbury"],
  ["A1M", "J61", "Bowburn Interchange"], ["A1M", "J62", "Carrville Interchange"],
  ["A1M", "J63", "Blind Lane"], ["A1M", "J64", "Washington"],
  ["A1M", "J65", "Birtley"]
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
      // The app's junction parser expects the complete J-prefixed reference.
      await page.locator("#markerSearch").fill(junction);
      await page.locator("#roadSearch").fill(road);
      await page.locator("#searchButton").click();
      await page.waitForFunction(() =>
        !document.querySelector("#results")?.textContent.includes("Searching...")
      );
      const result = await page.locator("#results").innerText();
      const nearby = await page.locator("#nearby").innerText();
      const match = result.match(/—\s*(\d+)\s+numbered (?:junction )?point\(s\) confirmed/i);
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
      purpose: "A1(M) reconnaissance covering the southern J1-J10 section, Alconbury J14, and all previously explored numbered junctions. Candidate names are descriptive only; proximity matches remain review candidates, not accepted identities.",
      dataLoad: { csv, geo },
      candidateCount: records.length,
      counts: {
        proximityMatches: records.filter(r => r.points > 0).length,
        noNumberedPoint: records.filter(r => r.outcome === "NO NUMBERED POINT IN EXPORT").length,
        notConfirmed: records.filter(r => r.outcome === "NOT CONFIRMED BY CURRENT EVIDENCE").length,
        searchModeErrors: records.filter(r => r.outcome === "SEARCH DID NOT ENTER JUNCTION MODE").length,
        unresolved: records.filter(r => r.outcome === "UNRESOLVED").length
      },
      results: records
    };
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log("A-ROAD RECONNAISSANCE " + JSON.stringify(report.counts));
    for (const r of records) console.log(r.road + " " + r.junction + ": " + r.outcome + " (" + r.points + " points)");
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
  }
})().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
