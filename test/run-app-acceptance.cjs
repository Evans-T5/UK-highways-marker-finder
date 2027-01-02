const { chromium } = require("playwright");
const fs = require("fs");
const { spawn } = require("child_process");
const http = require("http");

const root = require("path").resolve(__dirname, "..");
const port = 8766;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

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
        const req = http.get(`http://127.0.0.1:${port}/test/`, res => {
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
    const page = await browser.newPage();
    page.setDefaultTimeout(120000);
    const pageErrors = [];
    page.on("pageerror", error => pageErrors.push(error.message));

    await page.goto(`http://127.0.0.1:${port}/test/`, { waitUntil: "load" });
    await page.waitForFunction(() =>
      document.querySelector("#status")?.textContent.includes("All marker-post, junction and slip-road data is ready.")
    );

    // Guard the test app's slip-road proximity path against regressions:
    // cache each line's bounds and use a conservative lower-bound prefilter
    // without changing the exact 150m / 250m acceptance thresholds.
    const testHtml = fs.readFileSync(require("path").join(root, "test", "index.html"), "utf8");
    assert(testHtml.includes("bounds: getLineBounds(path)"),
      "Slip-road GeoJSON sections must retain precomputed bounds.");
    assert(testHtml.includes("slip.bounds, MAX_NEARBY_SLIP_DISTANCE"),
      "Junction link highlighting must use the safe bounded distance prefilter.");
    assert(testHtml.includes("road.bounds,\n          150"),
      "Nearby slip-road display must use the safe bounded 150m prefilter.");
    assert(testHtml.includes("Math.max(Math.abs(lat), Math.abs(bounds.minLat), Math.abs(bounds.maxLat))"),
      "Longitude prefilter must use a conservative scale across query and line latitudes.");

    const csvStatus = await page.locator("#csvMessage").textContent();
    const geoStatus = await page.locator("#geoMessage").textContent();
    assert(csvStatus.includes("89,520 marker posts"), "Marker CSV did not load the expected 89,520 records: " + csvStatus);
    assert(geoStatus.includes("30 of 30 files"), "Not all 30 map files loaded: " + geoStatus);

    // Experimental taper lookup: exact road and carriageway, no sign placement.
    const taper = async (road, ref, expected) => {
      await page.locator("#taperRoad").fill(road);
      await page.locator("#taperReference").fill(ref);
      await page.locator("#locateTaper").click();
      await page.waitForFunction(expected => document.querySelector("#taperStatus").textContent.includes(expected), expected);
      assert((await page.locator("#taperStatus").textContent()).includes("Sign placement disabled"), "Taper lookup must not authorise placement.");
    };
    await taper("M1", "PM 210/5A", "M1 P210/5A");
    assert((await page.locator("#taperStatus").textContent()).includes("Carriageway hint: A"), "Wrong carriageway hint.");
    // Compare independently supplied coordinates, preserving the original datum.
    const markerStatus = await page.locator("#taperStatus").textContent();
    const coords = markerStatus.match(/GPS: (-?\d+\.\d+), (-?\d+\.\d+)/);
    assert(coords, "Taper coordinates missing.");
    await page.locator("#taperGpsLat").fill(coords[1]);
    await page.locator("#taperGpsLon").fill(coords[2]);
    await page.locator("#compareTaperGps").click();
    await page.waitForFunction(() => document.querySelector("#taperGpsStatus").textContent.includes("GPS separation: 0 m"));
    assert(await page.locator("#taperStatus").textContent() === markerStatus, "GPS moved marker datum.");
    assert((await page.locator("#taperGpsStatus").textContent()).includes("Sign placement disabled"), "GPS must not authorise placement.");
    await page.locator("#taperGpsLat").fill("0");
    await page.locator("#compareTaperGps").click();
    await page.waitForFunction(() => document.querySelector("#taperGpsStatus").textContent.includes("invalid-coordinate"));
    await page.locator("#taperGpsLat").fill("");
    await page.locator("#compareTaperGps").click();
    assert((await page.locator("#taperGpsStatus").textContent()).includes("Enter both GPS coordinates"), "Missing GPS not rejected.");
    await page.locator("#taperReference").fill("P210/5B");
    await page.locator("#compareTaperGps").click();
    assert((await page.locator("#taperGpsStatus").textContent()).includes("Locate a unique marker post first"), "Stale GPS datum accepted.");
    assert((await page.locator("#taperStatus").textContent()).includes("Locate the start of taper again"), "Stale taper result retained.");
    await taper("M1", "P469/B", "invalid-input");
    await taper("A1", "P43/6B", "ambiguous");
    await taper("A1", "P56/1A", "A1 P56/1A");
    await taper("NOT-A-ROAD", "P210/5A", "not-found");
    await require("./signing-preview-browser.cjs")(page, taper);

    const search = async (reference, road = "") => {
      await page.locator("#markerSearch").fill(reference);
      await page.locator("#roadSearch").fill(road);
      await page.locator("#searchButton").click();
    };

    // Marker-post search without requiring the leading P; both carriageways should appear.
    await search("210/5", "M1");
    let results = page.locator("#results .result");
    await results.first().waitFor();
    let texts = await results.allTextContents();
    assert(texts.length === 2, "M1 210/5 should return exactly two carriageway posts; found " + texts.length);
    assert(texts.some(t => t.includes("P210/5A")), "M1 210/5A was not returned.");
    assert(texts.some(t => t.includes("P210/5B")), "M1 210/5B was not returned.");

    const directions = page.locator("#results a");
    assert(await directions.count() === 2, "Each marker-post result should have a Google Maps directions link.");
    const href = await directions.first().getAttribute("href");
    assert(href.startsWith("https://www.google.com/maps/dir/?api=1&destination="), "Directions link has an unexpected destination URL.");
    assert((await page.locator("#status").textContent()).includes("matching marker posts displayed"), "Marker search status was not updated.");

    // Exact single-post search and safe rejection of a wrong road/reference combination.
    await search("P210/5A", "M1");
    results = page.locator("#results .result");
    await results.first().waitFor();
    assert(await results.count() === 1, "Exact M1 P210/5A search should return one result.");
    await search("P469/B", "M1");
    assert((await page.locator("#results").textContent()).includes("No matching marker posts found."), "Invalid M1 P469/B search was not rejected.");

    // Junction search uses the same main search box and must retain all separately supported points.
    await search("M25 J16");
    let junctionText = await page.locator("#results").textContent();
    assert(junctionText.includes("M25 J16 — 4 numbered point(s) confirmed"), "M25 J16 did not return four confirmed points.");
    for (const post of ["P102/5B", "P102/6A", "P101/9A", "P103/1B"]) {
      assert(junctionText.includes(post), "M25 J16 result omitted marker-post anchor " + post);
    }

    await search("M25 J27");
    junctionText = await page.locator("#results").textContent();
    assert(junctionText.includes("M25 J27 — 4 numbered point(s) confirmed"), "M25 J27 did not return four confirmed points.");
    for (const post of ["P158/7A", "P159/0A", "P160/8B", "P160/5B"]) {
      assert(junctionText.includes(post), "M25 J27 result omitted marker-post anchor " + post);
    }

    assert(pageErrors.length === 0, "Browser JavaScript errors: " + pageErrors.join(" | "));
    console.log("APP ACCEPTANCE PASSED: auto-load, marker search, carriageway results, directions links, invalid-road rejection, M25 J16 and M25 J27.");
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
  }
})().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
