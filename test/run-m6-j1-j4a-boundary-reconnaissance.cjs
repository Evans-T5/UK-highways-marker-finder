const { chromium } = require("playwright");
const { spawn } = require("child_process");
const http = require("http");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const reportPath = path.join(__dirname, "m6-j1-j4a-boundary-report.json");
const port = 8774;
const candidates = [
  ["M6", "J1", "Rugby"],
  ["M6", "J2", "Ansty Interchange"],
  ["M6", "J3", "Exhall Interchange"],
  ["M6", "J3A", "Coleshill Interchange (M6 Toll)"],
  ["M6", "J4", "Coleshill Interchange"],
  ["M6", "J4A", "Water Orton Interchange"]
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
      if (road === "M6" && junction === "J1") {
        assert(result.includes("1 numbered point(s) confirmed"),
          "M6 J1 should have one marker-anchored Rugby candidate: " + result);
        assert(result.includes("P137/4A") || result.includes("P137/4B"),
          "M6 J1 should be anchored by P137/4A or P137/4B: " + result);
        assert(result.includes("coordinates=52.408100, -1.245700"),
          "M6 J1 should use the published Rugby reference coordinate: " + result);
      }
      if (road === "M6" && junction === "J2") {
        assert(result.includes("1 numbered point(s) confirmed"),
          "M6 J2 should have one marker-anchored Ansty candidate: " + result);
        assert(result.includes("P150/4A") || result.includes("P150/4B"),
          "M6 J2 should be anchored by P150/4A or P150/4B: " + result);
        assert(result.includes("coordinates=52.437900, -1.429800"),
          "M6 J2 should use the published Ansty reference coordinate: " + result);
      }
      const match = result.match(/—\s*(\d+)\s+numbered (?:junction )?point\(s\) confirmed/i);
      records.push({ road, junction, expectedName, points: match ? Number(match[1]) : 0, result, nearby });
    }
    assert(pageErrors.length === 0, "Browser JavaScript errors: " + pageErrors.join(" | "));
    const report = {
      createdAt: new Date().toISOString(),
      purpose: "Boundary reconnaissance for M6 J1 Rugby, J2 Ansty, J3 Exhall, J3A Coleshill (M6 Toll), J4 Coleshill and J4A Water Orton. Nearby point matches are diagnostic only; no identity is accepted from proximity alone.",
      dataLoad: { csv, geo },
      results: records
    };
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log("M6 J1/J2/J3/J3A/J4/J4A BOUNDARY RECONNAISSANCE");
    for (const r of records) console.log(JSON.stringify(r));
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
  }
})().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
