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
        /^(M1 J19|M6 J5|M6 J6|M6 J7|M6 J8|M6 J9|M6 J10|M6 J10A|M6 J11|M6 J11A|M6 J12|M6 J13|M6 J14|M6 J15|M6 J16|M6 J17|M6 J18|M6 J19|M6 J20|M6 J21|M6 J22|M6 J23|M6 J24|M6 J25|M6 J26|M6 J27|M6 J28|M6 J29|M6 J30|M6 J31|M6 J31A|M6 J32|M6 J33|M6 J34|M6 J35|M6 J36|M6 J37|M6 J38|M6 J39|M6 J40|M6 J41|M6 J42|M6 J43|M6 J44|M6 J45|M8 J1|M27 J3|M40 J9|M58 J6)$/.test(r.label)
      )
    }, null, 2));

    if (!/loaded from 30 of 30 files/.test(report.dataLoad?.geo || "")) {
      throw new Error("Expected all 30 map data files to load. Actual: " + report.dataLoad?.geo);
    }
    if (!report.dataLoad?.csv?.includes("89,520 marker posts loaded automatically")) {
      throw new Error("Marker-post database did not report the expected 89,520 records.");
    }
    if (report.testCount !== 121) {
      throw new Error("Expected 111 audit checks; actual: " + report.testCount);
    }
    if (report.failed !== 0 || report.checked !== 0) {
      throw new Error("Audit has unresolved results: " + report.failed +
        " failed and " + report.checked + " needing review.");
    }
    const safeRejection = report.results.find(item => item.label === "M74 J1");
    if (report.safeRejected !== 11 || !safeRejection || safeRejection.outcome !== "SAFE REJECTION" ||
        !safeRejection.details.includes("Kingston") ||
        !safeRejection.details.includes("No junction has been selected") ||
        !safeRejection.details.includes("no M74 A/B marker post")) {
      throw new Error("M74 J1 must remain unselected until independent M74 mainline evidence is available.");
    }
    const requiredSafeRejections = [
      "A14 J22", "A14 J23", "A14 J38", "A14 J50", "A14 J51",
      "A12 J13", "A12 J31", "A12 J32A", "A12 J32B", "A12 J33"
    ];
    for (const label of requiredSafeRejections) {
      const result = report.results.find(item => item.label === label);
      if (!result || result.outcome !== "SAFE REJECTION" ||
          !result.details.includes("No junction has been selected") ||
          !result.details.includes("independent mainline confirmation thresholds")) {
        throw new Error("Unconfirmed " + label + " must remain safely unselected until independent mainline evidence is available.");
      }
    }
    const requiredMatches = [
      "M25 J1A", "M25 J1B", "M1 J19", "M6 J5 — Castle Bromwich Interchange", "M6 J6 — Spaghetti Junction", "M6 J7 — Great Barr Interchange", "M6 J8 — Ray Hall Interchange", "M6 J9 — Wednesbury Interchange", "M6 J10", "M6 J10A — Essington Interchange", "M6 J11 — Laney Green Interchange", "M6 J11A — Saredon", "M6 J12 — Gailey Interchange", "M6 J13 — Dunston Interchange", "M6 J14 — Creswell Interchange", "M6 J15", "M6 J16 — Barthomley Interchange", "M6 J17 — Sandbach", "M6 J18 — Middlewich Interchange", "M6 J19", "M6 J20 — Lymm Interchange", "M6 J21 — Woolston Interchange", "M6 J22 — Winwick Interchange", "M6 J23 — Haydock Island", "M6 J24 — Ashton Interchange", "M6 J25 — Bryn Interchange", "M6 J26 — Orrell Interchange", "M6 J27 — Shevington Interchange", "M6 J28 — Leyland Interchange", "M6 J29 — Bamber Bridge Interchange", "M6 J30 — Blacow Bridge", "M6 J31 — Samlesbury Interchange", "M6 J31A — Haighton Interchange", "M6 J32 — Broughton Interchange", "M6 J33 — Hampson Green Interchange", "M6 J34 — Lune Valley / Halton (source name varies)", "M6 J35 — Carnforth Interchange", "M6 J36 — Crooklands Interchange", "M6 J37 — Killington Interchange", "M6 J38 — Tebay", "M6 J39 — Shap / Hardendale Interchange", "M6 J40 — Skirsgill", "M6 J41 — Catterlen Interchange", "M6 J42 — Golden Fleece", "M6 J43 — Rosehill Roundabout", "M6 J44 — Kingstown Interchange", "M6 J45 — Guards Mill", "M6 J3 — Exhall Interchange", "M6 J3A — Coleshill Interchange (M6 Toll)", "M6 J4 — Coleshill Interchange", "M6 J4A — Water Orton Interchange",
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
    const expectedJunctions = [
      { label: "M25 J1A", points: 2, names: ["Littlebrook"], details: ["MAP REFERENCE: approximate Littlebrook interchange centre"] },
      { label: "M25 J1B", points: 1, names: ["Princes Road"] },
      { label: "M25 J2", points: 3, names: ["Darenth"] },
      { label: "M25 J3", points: 3, names: ["Swanley"] },
      { label: "M25 J4", points: 2, names: ["Hewitts"] },
      { label: "M25 J5", points: 3, names: ["Chevening"] },
      { label: "M1 J19", points: 1, names: ["Catthorpe Interchange"] },
      { label: "M8 J1", points: 1, names: ["Hermiston Gait"] },
      { label: "M58 J6", points: 1, names: ["Orrell Interchange"], markerPosts: ["P28/8A"] },
      { label: "M6 J8 — Ray Hall Interchange", points: 2, names: ["Ray Hall Interchange"], markerPosts: ["P194/3B", "P191/0A"] },
      { label: "M6 J9 — Wednesbury Interchange", points: 2, names: ["Wednesbury Interchange"], markerPosts: ["P195/4A", "P196/0A"] },
      { label: "M6 J10", points: 2, names: ["Bentley Interchange"], markerPosts: ["P198/8B", "P197/5A"] },
      { label: "M6 J10A — Essington Interchange", points: 1, names: ["Essington Interchange"], markerPosts: ["P203/4A"] },
      { label: "M6 J11 — Laney Green Interchange", points: 2, names: ["Laney Green Interchange"], markerPosts: ["P206/6A", "P207/6B"] },
      { label: "M6 J11A — Saredon", points: 1, names: ["Saredon"], markerPosts: ["P209/3A"] },
      { label: "M6 J12 — Gailey Interchange", points: 2, names: ["Gailey Interchange"], markerPosts: ["P211/0A", "P212/1A"] },
      { label: "M6 J13 — Dunston Interchange", points: 2, names: ["Dunston Interchange"], markerPosts: ["P219/4A", "P220/2B"] },
      { label: "M6 J14 — Creswell Interchange", points: 2, names: ["Creswell Interchange"], markerPosts: ["P228/1A", "P228/8B"] },
      { label: "M6 J15", points: 2, names: ["Hanchurch Interchange"], markerPosts: ["P246/5B", "P245/9B"] },
      { label: "M6 J16 — Barthomley Interchange", points: 2, names: ["Barthomley Interchange"], markerPosts: ["P260/9B", "P261/8A"] },
      { label: "M6 J17 — Sandbach", points: 2, names: ["Sandbach"], markerPosts: ["P270/7A", "P271/4B"] },
      { label: "M6 J18 — Middlewich Interchange", points: 2, names: ["Middlewich Interchange"], markerPosts: ["P276/5A", "P277/4A"] },
      { label: "M6 J20 — Lymm Interchange", points: 2, names: ["Lymm Interchange"], markerPosts: ["P299/0B", "P296/7A"] },
      { label: "M6 J21 — Woolston Interchange", points: 2, names: ["Woolston Interchange"], markerPosts: ["P303/2B", "P302/1A"] },
      { label: "M6 J22 — Winwick Interchange", points: 2, names: ["Winwick Interchange"], markerPosts: ["P308/9A", "P309/8B"] },
      { label: "M6 J23 — Haydock Island", points: 2, names: ["Haydock Island"], markerPosts: ["P313/9A", "P314/7B"] },
      // J24 and J25 each have one mapped numbered point in this dataset; preserve their route-specific A/B anchors.
      { label: "M6 J24 — Ashton Interchange", points: 1, names: ["Ashton Interchange"], markerPosts: ["P316/8B"] },
      { label: "M6 J25 — Bryn Interchange", points: 1, names: ["Bryn Interchange"], markerPosts: ["P318/2A"] },
      { label: "M6 J26 — Orrell Interchange", points: 2, names: ["Orrell Interchange"], markerPosts: ["P323/0B", "P322/4B"] },
      { label: "M6 J27 — Shevington Interchange", points: 2, names: ["Shevington Interchange"], markerPosts: ["P328/8A", "P329/8B"] },
      { label: "M6 J28 — Leyland Interchange", points: 2, names: ["Leyland Interchange"], markerPosts: ["P341/0A", "P341/3B"] },
      { label: "M6 J29 — Bamber Bridge Interchange", points: 2, names: ["Bamber Bridge Interchange"], markerPosts: ["P344/7B", "P343/3A"] },
      // J30 has one mapped point; retain its nearby A/B anchor rather than inventing a second point.
      { label: "M6 J30 — Blacow Bridge", points: 1, names: ["Blacow Bridge"], markerPosts: ["P346/6B"] },
      { label: "M6 J31 — Samlesbury Interchange", points: 2, names: ["Samlesbury Interchange"], markerPosts: ["P349/3A", "P350/3B"] },
      { label: "M6 J31A — Haighton Interchange", points: 1, names: ["Haighton Interchange"], markerPosts: ["P352/8A"] },
      { label: "M6 J32 — Broughton Interchange", points: 2, names: ["Broughton Interchange"], markerPosts: ["P357/0B", "P354/9A"] },
      { label: "M6 J33 — Hampson Green Interchange", points: 2, names: ["Hampson Green Interchange"], markerPosts: ["P377/0A", "P377/7B"] },
      // Public naming differs between Lune Valley and Halton; assert count and anchors, not a disputed label.
      { label: "M6 J34 — Lune Valley / Halton (source name varies)", points: 2, names: [], markerPosts: ["P386/2B", "P387/3B"] },
      { label: "M6 J35 — Carnforth Interchange", points: 2, names: ["Carnforth Interchange"], markerPosts: ["P394/5B", "P393/5A"] },
      { label: "M6 J36 — Crooklands Interchange", points: 2, names: ["Crooklands Interchange"], markerPosts: ["P406/7B", "P405/9A"] },
      { label: "M6 J37 — Killington Interchange", points: 2, names: ["Killington Interchange"], markerPosts: ["P418/3A", "P419/0B"] },
      { label: "M6 J38 — Tebay", points: 2, names: ["Tebay"], markerPosts: ["P432/7B", "P432/0B"] },
      { label: "M6 J39 — Shap / Hardendale Interchange", points: 2, names: ["Shap"], markerPosts: ["P440/8A", "P441/8B"] },
      { label: "M6 J40 — Skirsgill", points: 2, names: ["Skirsgill"], markerPosts: ["P458/8A", "P459/7B"] },
      { label: "M6 J41 — Catterlen Interchange", points: 2, names: ["Catterlen Interchange"], markerPosts: ["P463/9A", "P464/8B"] },
      { label: "M6 J42 — Golden Fleece", points: 2, names: ["Golden Fleece"], markerPosts: ["P483/9A", "P484/7B"] },
      { label: "M6 J3 — Exhall Interchange", points: 1, names: ["Exhall Interchange"], markerPosts: ["P156/2B"] },
      { label: "M6 J3A — Coleshill Interchange (M6 Toll)", points: 1, names: ["Coleshill Interchange"], markerPosts: ["P168/2A"] },
      { label: "M6 J4 — Coleshill Interchange", points: 2, names: ["Coleshill Interchange"], markerPosts: ["P169/5A", "P171/9B"] },
      { label: "M6 J4A — Water Orton Interchange", points: 1, names: ["Water Orton Interchange"], markerPosts: ["P175/4B"] },
      { label: "M6 J43 — Rosehill Roundabout", points: 2, names: ["Rosehill Roundabout"], markerPosts: ["P488/3A", "P489/0B"] },
      { label: "M6 J44 — Kingstown Interchange", points: 2, names: ["Kingstown Interchange"], markerPosts: ["P495/3B", "P494/4A"] },
      { label: "M6 J45 — Guards Mill", points: 1, names: ["Guards Mill"], markerPosts: ["P504/2A"] },
      { label: "M6 J19", points: 2, names: ["Tabley Interchange"], markerPosts: ["P290/5B", "P289/4A"] },
      { label: "M6 J5 — Castle Bromwich Interchange", points: 1, names: ["Castle Bromwich Interchange"], markerPosts: ["P178/1A"] },
      { label: "M6 J6 — Spaghetti Junction", points: 2, names: ["Gravelly Hill Interchange"], markerPosts: ["P184/1B", "P183/1A"] },
      { label: "M6 J7 — Great Barr Interchange", points: 2, names: ["Great Barr Interchange"], markerPosts: ["P190/7B", "P189/9A"] },
      { label: "M60 J12", points: 5, names: ["Eccles Interchange"], markerPosts: ["P19/2A", "P20/1B", "P19/8B", "P19/4A", "P19/5B"] },
      // Simister is shared by M60 J18 and M62 J18; keep each route tied to its own A/B marker-post evidence.
      { label: "M60 J18", points: 2, names: ["Simister Interchange"], markerPosts: ["P32/4B", "P31/1A"] },
      { label: "M62 J18", points: 1, names: ["Simister Interchange"], markerPosts: ["P56/8B"] },
      // Umberslade is the M42 J3A / M40 connection; retain all three independently supported numbered points.
      { label: "M42 J3A", points: 3, names: ["Umberslade"], markerPosts: ["P18/2A", "P18/6A", "P19/8B"] },
      // Croft is shared by M6 J21A and M62 J10; preserve all four independently anchored M6 numbered points.
      { label: "M6 J21A", points: 4, names: ["Croft Interchange"], markerPosts: ["P307/0A", "P307/5B", "P307/0B", "P305/9A"] },
      // Catshill is the M5 J4A / M42 connection; retain all three independently anchored numbered points.
      { label: "M5 J4A", points: 3, names: ["Catshill"], markerPosts: ["P27/6B", "P27/3A", "P25/5A"] },
      // Tingley is M62 J28; retain both independently anchored numbered points.
      { label: "M62 J28", points: 2, names: ["Tingley Roundabout"], markerPosts: ["P111/6A", "P112/6A"] },
      // Denham is the M25 J16 / M40 connection; preserve all four separately anchored numbered points.
      { label: "M25 J16", points: 4, names: ["Denham"], markerPosts: ["P102/5B", "P102/6A", "P101/9A", "P103/1B"] },
      // Theydon is M25 J27; preserve all four separately anchored numbered points.
      { label: "M25 J27", points: 4, names: ["Theydon"], markerPosts: ["P158/7A", "P159/0A", "P160/8B", "P160/5B"] },
      { label: "M27 J3", points: 1, names: ["Southampton (M271) Interchange"] },
      { label: "M40 J9", points: 1, names: ["Wendlebury Interchange"] }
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
      for (const phrase of expected.details || []) {
        if (!diagnostic.includes(phrase)) {
          throw new Error("Junction detail check failed for " + expected.label +
            ": expected diagnostic text not found: " + phrase + ".");
        }
      }
      for (const markerPost of expected.markerPosts || []) {
        if (!diagnostic.includes(markerPost)) {
          throw new Error("Junction marker-post anchor check failed for " + expected.label +
            ": expected marker post not found: " + markerPost + ".");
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
