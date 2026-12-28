const { chromium } = require("playwright");
const { spawn } = require("child_process");
const http = require("http");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const reportPath = path.join(__dirname, "m6-j20-j23-boundary-report.json");
const port = 8773;
const candidates = [
  ["M6", "J20", "Lymm"],
  ["M6", "J21", "Woolston"],
  ["M6", "J21A", "Croft Interchange"],
  ["M6", "J22", "Winwick"],
  ["M6", "J23", "Haydock"]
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
      const match = result.match(/—\s*(\d+)\s+numbered (?:junction )?point\(s\) confirmed/i);
      records.push({ road, junction, expectedName, points: match ? Number(match[1]) : 0, result, nearby });
    }
    assert(pageErrors.length === 0, "Browser JavaScript errors: " + pageErrors.join(" | "));
    const report = {
      createdAt: new Date().toISOString(),
      purpose: "Boundary reconnaissance for M6 J20 Lymm, J21 Woolston, J21A Croft Interchange, J22 Winwick and J23 Haydock. Nearby point matches are diagnostic only; proximity does not establish junction identity.",
      dataLoad: { csv, geo },
      results: records
    };
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log("M6 J20/J21/J21A/J22/J23 BOUNDARY RECONNAISSANCE");
    for (const r of records) console.log(JSON.stringify(r));
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
  }
})().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
