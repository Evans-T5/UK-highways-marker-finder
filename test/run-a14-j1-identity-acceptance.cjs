const { chromium } = require("playwright");
const { spawn } = require("child_process");
const http = require("http");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const reportPath = path.join(__dirname, "a14-j1-identity-acceptance-report.json");
const port = 8770;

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

    async function search(junction) {
      await page.locator("#markerSearch").fill(junction);
      await page.locator("#roadSearch").fill("A14");
      await page.locator("#searchButton").click();
      await page.waitForFunction(() =>
        !document.querySelector("#results")?.textContent.includes("Searching...")
      );
      return document.locator("#results").innerText();
    }

    const j1 = await search("J1");
    assert(!j1.includes("Dock Gate 1 Roundabout"),
      "A14 J1 incorrectly matched the unrelated name Dock Gate 1 Roundabout: " + j1);
    assert(!j1.includes("OSM tag ref=62"),
      "A14 J1 incorrectly selected OSM junction ref=62: " + j1);

    const j62 = await search("J62");
    assert(j62.includes("Dock Gate 1 Roundabout"),
      "A14 J62 should still identify Dock Gate 1 Roundabout: " + j62);
    assert(j62.includes("OSM tag ref=62"),
      "A14 J62 should retain its exact OSM ref=62 identity: " + j62);

    const j2 = await search("J2");
    assert(j2.includes("Kelmarsh"),
      "A14 J2 Kelmarsh regression check failed: " + j2);

    assert(pageErrors.length === 0, "Browser JavaScript errors: " + pageErrors.join(" | "));

    const report = {
      outcome: "PASS",
      purpose: "Prevent descriptive place names containing an unrelated bare number from being treated as junction references.",
      dataLoad: { csv, geo },
      checks: {
        a14J1DoesNotMatchDockGate1: true,
        a14J1Result: j1,
        a14J62StillMatchesDockGate1: true,
        a14J62Result: j62,
        a14J2KelmarshStillMatches: true,
        a14J2Result: j2
      },
      pageErrors
    };
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log("A14 J1 EXACT-REFERENCE ACCEPTANCE PASSED");
    console.log(JSON.stringify(report, null, 2));
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
  }
})().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
