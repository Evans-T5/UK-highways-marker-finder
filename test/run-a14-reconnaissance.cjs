const { chromium } = require("playwright");
const { spawn } = require("child_process");
const http = require("http");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const reportPath = path.join(__dirname, "a14-reconnaissance-report.json");
const port = 8767;

// Full A14 junction reconnaissance. Names are descriptive references, not acceptance assertions.
// Names are descriptive references for the report, not acceptance assertions.
const candidates = [
  ["A14","J1","Naseby"],
  ["A14","J2","Kelmarsh"],
  ["A14","J3","Rothwell"],
  ["A14","J4","Kettering Road"],
  ["A14","J5","Rothwell Lodge"],
  ["A14","J6","Rothwell Grange"],
  ["A14","J7","Glebe Farm"],
  ["A14","J8","Broughton"],
  ["A14","J9","Wicksteed Park"],
  ["A14","J10","Burton Latimer"],
  ["A14","J11","Cranford"],
  ["A14","J12","Islip"],
  ["A14","J13","Thrapston"],
  ["A14","J14","Polopit"],
  ["A14","J15","Toll Bar Lane"],
  ["A14","J16","Fox Road"],
  ["A14","J17","Leighton Bromswold"],
  ["A14","J18","Spaldwick"],
  ["A14","J19","Easton Road"],
  ["A14","J19A","Woolley Hill"],
  ["A14","J20","Ellington"],
  ["A14","J21","New Ellington"],
  ["A14","J22","Brampton"],
  ["A14","J23","Ermine Street"],
  ["A14","J24","Swavesey"],
  ["A14","J24A","Swavesey A1307"],
  ["A14","J24B","Swavesey"],
  ["A14","J25","Bar Hill"],
  ["A14","J31","Girton"],
  ["A14","J32","Histon"],
  ["A14","J33","Milton"],
  ["A14","J34","Fen Ditton"],
  ["A14","J35","Quy"],
  ["A14","J36","Nine Mile Hill"],
  ["A14","J37","Exning"],
  ["A14","J38","Waterhall"],
  ["A14","J39","Kentford"],
  ["A14","J40","Higham"],
  ["A14","J41","Risby"],
  ["A14","J42","Westley"],
  ["A14","J43","St Saviours"],
  ["A14","J44","Moreton Hall"],
  ["A14","J45","Rookery Crossroads"],
  ["A14","J46","Beyton"],
  ["A14","J47","Woolpit"],
  ["A14","J47A","Haughley"],
  ["A14","J49","Tot Hill"],
  ["A14","J50","Cedars"],
  ["A14","J51","Beacon Hill"],
  ["A14","J52","Claydon"],
  ["A14","J53","Whitehouse"],
  ["A14","J54","Sproughton"],
  ["A14","J55","Copdock"],
  ["A14","J56","Wherstead"],
  ["A14","J57","Nacton"],
  ["A14","J58","Seven Hills"],
  ["A14","J59","Trimley"],
  ["A14","J60","Dockspur"],
  ["A14","J61","Port of Felixstowe"],
  ["A14","J62","Dock Gate 1 Roundabout"]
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
      purpose: "A14 reconnaissance across all currently numbered mainline junctions, including lettered junctions. Candidate names are descriptive only; proximity matches remain review candidates, not accepted identities.",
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
    console.log("A14 RECONNAISSANCE " + JSON.stringify(report.counts));
    for (const r of records) console.log(r.road + " " + r.junction + ": " + r.outcome + " (" + r.points + " points)");
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
  }
})().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
