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
    });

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
        /^(M1 J19|M27 J3|M40 J9|M58 J6|M74 J1)$/.test(r.label)
      )
    }, null, 2));

    if (!/loaded from 30 of 30 files/.test(report.dataLoad?.geo || "")) {
      throw new Error("Expected all 30 map data files to load. Actual: " + report.dataLoad?.geo);
    }
    if (!report.dataLoad?.csv?.includes("89,520 marker posts loaded automatically")) {
      throw new Error("Marker-post database did not report the expected 89,520 records.");
    }
    if (report.testCount !== 67) {
      throw new Error("Expected 67 audit checks; actual: " + report.testCount);
    }
    if (report.failed !== 0 || report.checked !== 0) {
      throw new Error("Audit has unresolved results: " + report.failed +
        " failed and " + report.checked + " needing review.");
    }
    const requiredMatches = [
      "M25 J1A", "M25 J1B", "M1 J19", "M6 J6 — Spaghetti Junction",
      "M8 J1", "M9 J1A", "M27 J3", "M40 J9", "M6 J26", "M58 J6"
    ];
    for (const label of requiredMatches) {
      const result = report.results.find(item => item.label === label);
      if (!result || result.outcome !== "MATCH") {
        throw new Error("Required junction check did not MATCH: " + label +
          " (" + (result?.outcome || "missing") + ").");
      }
    }
    // A MATCH alone only proves that at least one point passed the proximity
    // rules. These identity checks also guard the expected local point count
    // and known interchange name for a small set of independently reviewed
    // junctions, so a wrong numbered point cannot silently pass the audit.
    const safeRejection = report.results.find(item => item.label === "M74 J1");
    if (!safeRejection || safeRejection.outcome !== "SAFE REJECTION" ||
        !safeRejection.details.includes("Kingston") ||
        !safeRejection.details.includes("No junction has been selected") ||
        !safeRejection.details.includes("no M74 A/B marker post")) {
      throw new Error("M74 J1 must remain unselected until independent M74 mainline evidence is available.");
    }

    const expectedJunctions = [
      { label: "M25 J1A", points: 2, names: ["Littlebrook"], details: ["MAP REFERENCE: approximate Littlebrook interchange centre"] },
      { label: "M25 J1B", points: 1, names: ["Princes Road"] },
      { label: "M25 J2", points: 3, names: ["Darenth"] },
      { label: "M25 J3", points: 3, names: ["Swanley"] },
      { label: "M25 J4", points: 2, names: ["Hewitts"] },
      { label: "M25 J5", points: 3, names: ["Chevening"] },
      { label: "M1 J19", points: 1, names: ["Catthorpe Interchange"] },
      { label: "M27 J3", points: 1, names: ["Southampton (M271) Interchange"] },
      { label: "M40 J9", points: 1, names: ["Wendlebury Interchange"] },
      { label: "M25 J7", points: 3, names: ["Merstham"], markerPosts: ["P45/0A", "P45/4A", "P47/3B"] },
      { label: "M23 J8", points: 2, names: ["Merstham"], markerPosts: ["P31/6B", "P30/0A"] },
      { label: "M4 J20", points: 2, names: ["Almondsbury"], markerPosts: ["P186/1A", "P187/4B"] },
      { label: "M5 J15", points: 2, names: ["Almondsbury"], markerPosts: ["P130/3A", "P132/0B"] },
      { label: "M6 J26", points: 2, names: ["Orrell Interchange"], markerPosts: ["P323/0B", "P322/4B"] },
      { label: "M8 J1", points: 1, names: ["Hermiston Gait"], details: ["mapped mainline=M8 at 0m"] },
      { label: "M58 J6", points: 1, names: ["Orrell Interchange"], markerPosts: ["P28/8A"] },
      { label: "M60 J12", points: 5, names: ["Eccles Interchange"], markerPosts: ["P19/2A", "P20/1B", "P19/8B", "P19/4A", "P19/5B"] },
      { label: "M60 J18", points: 2, names: ["Simister Interchange"], markerPosts: ["P32/4B", "P31/1A"] },
      { label: "M62 J18", points: 1, names: ["Simister Interchange"], markerPosts: ["P56/8B"] }
    ];
    for (const expected of expectedJunctions) {
      const result = report.results.find(item => item.label === expected.label);
      if (!result || result.outcome !== "MATCH" || result.points !== expected.points) {
        throw new Error("Junction identity check failed for " + expected.label +
          ": expected " + expected.points + " point(s), found " +
          (result?.points ?? "no result") + ".");
      }
      const diagnostic = result.details || "";
      for (const name of expected.names) {
        if (!diagnostic.toLowerCase().includes(name.toLowerCase())) {
          throw new Error("Junction identity check failed for " + expected.label +
            ": expected name not found: " + name + ".");
        }
      }
      for (const markerPost of expected.markerPosts || []) {
        if (!diagnostic.includes(markerPost)) {
          throw new Error("Junction route-identity check failed for " + expected.label +
            ": expected marker-post anchor not found: " + markerPost + ".");
        }
      }
      for (const phrase of expected.details || []) {
        if (!diagnostic.includes(phrase)) {
          throw new Error("Junction detail check failed for " + expected.label +
            ": expected diagnostic text not found: " + phrase + ".");
        }
      }
    }

    const markerChecks = report.results.filter(item =>
      item.label.startsWith("M1 210/5") || item.label.startsWith("M1 P210/5A") ||
      item.label.startsWith("M1 210/50")
    );
    if (markerChecks.length !== 3 || markerChecks.some(item => item.outcome !== "PASS")) {
      throw new Error("One or more marker-post regression checks failed.");
    }
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
  }
})().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
