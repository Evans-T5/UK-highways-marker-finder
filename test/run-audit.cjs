const { chromium } = require("playwright");
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const reportPath = path.join(__dirname, "automated-audit-report.json");
const port = 8765;

(async () => {
  const server = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], {
    cwd: root,
    stdio: "ignore"
  });
  let browser;
  try {
    await new Promise((resolve, reject) => {
      const started = Date.now();
      const check = () => {
        if (server.exitCode !== null) return reject(new Error("Local web server exited."));
        const http = require("http");
        const req = http.get(`http://127.0.0.1:${port}/test/audit.html`, res => {
          res.resume();
          resolve();
        });
        req.on("error", () => {
          if (Date.now() - started > 15000) reject(new Error("Local web server did not start."));
          else setTimeout(check, 250);
        });
      };
      check();
    });

    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ acceptDownloads: true });
    page.setDefaultTimeout(600000);
    page.on("console", msg => {
      if (msg.type() === "error") process.stderr.write("[browser] " + msg.text() + "\n");
    });
    page.on("pageerror", error => process.stderr.write("[page error] " + error.message + "\n"));

    await page.goto(`http://127.0.0.1:${port}/test/audit.html`, { waitUntil: "load", timeout: 120000 });
    await page.waitForFunction(() => {
      const status = document.querySelector("#status")?.textContent || "";
      return status.includes("All automated searches completed") || status.startsWith("Audit stopped:");
    }, { timeout: 600000 });

    const status = await page.locator("#status").textContent();
    if (!status.includes("All automated searches completed")) {
      const diagnostics = await page.locator("#diagnostics").textContent();
      throw new Error("Audit did not complete: " + status + "\n" + diagnostics.slice(-5000));
    }

    const downloadPromise = page.waitForEvent("download");
    await page.locator("#download").click();
    const download = await downloadPromise;
    await download.saveAs(reportPath);

    const report = JSON.parse(fs.readFileSync(reportPath, "utf8"));
    console.log("AUDIT SUMMARY " + JSON.stringify({
      testCount: report.testCount,
      matched: report.matched,
      failed: report.failed,
      checked: report.checked,
      dataLoad: report.dataLoad,
      targetResults: report.results.filter(r =>
        /^(M1 J19|M27 J3|M40 J9)$/.test(r.label)
      )
    }, null, 2));

    if (!report.dataLoad?.geo?.includes("29 of 29 files loaded")) {
      throw new Error("Expected all 29 map data files to load. Actual: " + report.dataLoad?.geo);
    }
    if (!report.dataLoad?.csv?.includes("89,520 marker posts loaded automatically")) {
      throw new Error("Marker-post database did not report the expected 89,520 records.");
    }
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
  }
})().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
