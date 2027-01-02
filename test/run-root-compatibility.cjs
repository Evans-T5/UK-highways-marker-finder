const { chromium } = require("playwright");
const fs = require("fs");
const { spawn } = require("child_process");
const http = require("http");
const path = require("path");

const root = path.resolve(__dirname, "..");
const port = 8767;

// The root GeoJSON parsers must retain original OSM evidence for the
// conservative junction matcher; display fields alone are insufficient.
// Windows checkouts can use CRLF. Keep the exact multi-line assertions below.
const rootHtml = fs.readFileSync(path.join(root, "index.html"), "utf8").replace(/\r\n/g, "\n");
assert((rootHtml.match(/tags: Object\.assign\(\{\}, props\)/g) || []).length >= 4,
  "Manual and automatic junction/slip parsers must preserve complete source tags.");
assert((rootHtml.match(/osmId: feature\.id \|\| props\["@id"\] \|\| ""/g) || []).length >= 4,
  "Manual and automatic junction/slip parsers must preserve source feature identifiers.");
assert(rootHtml.includes('junctionTag: props["junction:ref"] || ""'),
  "Junction parser must retain the explicit junction:ref value.");
assert(rootHtml.includes('destinationRef: props["destination:ref"] || ""'),
  "Slip-road parser must retain destination:ref for diagnostic route attribution.");
assert(rootHtml.includes("function getLineBounds(coordinates)"),
  "Root app must calculate bounds for verified mainline sections.");
assert(rootHtml.includes("bounds: getLineBounds(coordinates)"),
  "Verified mainline sections must store their bounds for fast proximity rejection.");
assert(rootHtml.includes("distanceToLine(lat, lon, coordinates, bounds, maxDistance)"),
  "Line-distance helper must support bounded exact-distance checks.");
assert(rootHtml.includes("Math.max(Math.abs(lat), Math.abs(bounds.minLat), Math.abs(bounds.maxLat))"),
  "Longitude prefilter must use a conservative scale across the full line latitude range.");
assert((rootHtml.match(/bounds: getLineBounds\(path\)/g) || []).length >= 2,
  "Manual and automatic slip-road sections must store conservative bounds.");
assert(rootHtml.includes('input:not([type="file"]), button {\n      min-height: 48px;'), "Root text inputs and buttons must retain phone-friendly 48px touch targets.");
assert(rootHtml.includes("road.bounds,\n          150"),
  "Nearby slip-road display must use the safe 150m bounds prefilter.");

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
        const req = http.get("http://127.0.0.1:" + port + "/", res => {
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
    page.setDefaultTimeout(30000);
    const pageErrors = [];
    page.on("pageerror", error => pageErrors.push(error.message));

    await page.goto("http://127.0.0.1:" + port + "/", { waitUntil: "load" });

    await page.waitForFunction(() =>
      document.querySelector("#csvMessage")?.textContent.includes("marker posts loaded automatically.")
    );
    await page.waitForFunction(() =>
      document.querySelector("#geoMessage")?.textContent.includes("loaded automatically from 27 of 27 files.")
    , null, { timeout: 120000 });
    await page.waitForFunction(() =>
      document.querySelector("#mainlineMessage")?.textContent.includes("loaded automatically from 2 of 2 files.")
    , null, { timeout: 120000 });
    const mainlineMessage = await page.locator("#mainlineMessage").textContent();
    const mainlineCount = mainlineMessage.match(/([\d,]+) verified mainline sections loaded automatically from 2 of 2 files\./);
    assert(mainlineCount && Number(mainlineCount[1].replace(/,/g, "")) === 688,
      "The curated M25/A282 and Scottish M8/M9 mainline datasets did not load as expected: " + mainlineMessage);

    const automaticGeoMessage = await page.locator("#geoMessage").textContent();
    const automaticGeoCounts = automaticGeoMessage.match(/([\d,]+) junctions and ([\d,]+) slip-road sections loaded automatically from 27 of 27 files\./);
    assert(automaticGeoCounts, "The 27 repository junction/slip-road files did not all load automatically: " + automaticGeoMessage);
    assert(Number(automaticGeoCounts[1].replace(/,/g, "")) > 0,
      "Automatic GeoJSON loading did not produce junction points.");
    assert(Number(automaticGeoCounts[2].replace(/,/g, "")) > 0,
      "Automatic GeoJSON loading did not produce slip-road sections.");
    assert(await page.locator("#csvMessage").textContent().then(text => /89,520 marker posts loaded automatically\./.test(text)),
      "The repository marker-post database did not load automatically.");

    const csv = [
      "UserFormat,BD,DD,Latitude,Longitude",
      "210/5A,P210/5A,M1,53.500000,-2.500000",
      "210/5B,P210/5B,M1,53.500100,-2.500100",
      "210/6A,P210/6A,M6,53.510000,-2.510000"
    ].join("\n");

    await page.locator("#csvFile").setInputFiles({
      name: "root-compatibility-fixture.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csv)
    });
    await page.waitForFunction(() =>
      document.querySelector("#csvMessage")?.textContent.includes("3 marker posts loaded.")
    );

    const junction = {
      type: "FeatureCollection",
      features: [{
        type: "Feature",
        id: "node/fixture-99",
        properties: {
          "@id": "node/fixture-99",
          highway: "motorway_junction",
          ref: "J99",
          "junction:ref": "J99",
          name: "Fixture Junction"
        },
        geometry: { type: "Point", coordinates: [-2.5005, 53.5005] }
      }]
    };
    const slip = {
      type: "FeatureCollection",
      features: [{
        type: "Feature",
        properties: { highway: "motorway_link", name: "Fixture Slip Road" },
        geometry: { type: "LineString", coordinates: [[-2.5000, 53.5000], [-2.4990, 53.5010]] }
      }]
    };

    await page.locator("#geojsonFiles").setInputFiles([
      { name: "fixture-junction.geojson", mimeType: "application/geo+json", buffer: Buffer.from(JSON.stringify(junction)) },
      { name: "fixture-slip.geojson", mimeType: "application/geo+json", buffer: Buffer.from(JSON.stringify({
        type: "FeatureCollection",
        features: slip.features.concat([{
          type: "Feature",
          properties: { highway: "motorway_link", name: "Distant Fixture Slip Road" },
          geometry: { type: "LineString", coordinates: [[-2.7000, 53.7000], [-2.6990, 53.7010]] }
        }])
      })) }
    ]);
    await page.waitForFunction(() =>
      document.querySelector("#geoMessage")?.textContent.includes("1 junctions and 2 slip-road sections loaded from 2 files.")
    );

    // Preserve the root app's substring reference and road-search behavior.
    await page.locator("#markerSearch").fill("210/5");
    await page.locator("#roadSearch").fill("M");
    await page.locator("#searchButton").click();

    const results = page.locator("#results .result");
    await results.first().waitFor();
    assert(await results.count() === 2, "Partial reference 210/5 plus partial road M should return two posts.");
    const resultText = (await results.allTextContents()).join(" ");
    assert(resultText.includes("P210/5A") && resultText.includes("P210/5B"),
      "The partial search did not return both fixture carriageway posts.");

    const links = page.locator("#results a");
    assert(await links.count() === 2, "Each result should retain its Google Maps directions link.");
    const href = await links.first().getAttribute("href");
    assert(href.startsWith("https://www.google.com/maps/dir/?api=1&destination="),
      "A marker result has an unexpected directions URL.");

    // Search results must be keyboard reachable and selectable with Enter.
    assert(await results.first().getAttribute("role") === "button",
      "Marker results must expose button semantics for assistive technology.");
    assert(await results.first().getAttribute("tabindex") === "0",
      "Marker results must be keyboard focusable.");
    await results.first().focus();
    await page.keyboard.press("Enter");
    await page.waitForFunction(() =>
      document.querySelector("#status")?.textContent.includes("Selected P210/5A on M1")
    );

    // Selecting a marker must retain nearby junction and slip-road information.
    await page.waitForFunction(() =>
      document.querySelector("#nearby")?.textContent.includes("Fixture Junction")
    );
    const nearby = await page.locator("#nearby").textContent();
    assert(nearby.includes("Fixture Junction"), "Nearby junction information was not displayed.");
    assert(nearby.includes("slip-road sections within 150 m"), "Nearby slip-road summary was not displayed.");

    // Junction lookup must share the primary search box and require independent
    // A/B marker-post or matching mainline evidence before confirming a point.
    await page.locator("#markerSearch").fill("M1 J99");
    await page.locator("#roadSearch").fill("");
    await page.locator("#searchButton").click();
    const junctionResult = await page.locator("#results").textContent();
    assert(junctionResult.includes("1 numbered point(s) confirmed"),
      "M1 J99 should be confirmed by the nearby A/B mainline marker-post fixture.");
    assert((await page.locator("#nearby").textContent()).includes("M1 J99"),
      "Confirmed junction search did not update the nearby status.");

    // The same numbered point must not be accepted for an unrelated route
    // when neither its marker-post anchors nor mapped mainline support it.
    await page.locator("#markerSearch").fill("M6 J99");
    await page.locator("#searchButton").click();
    const unsupportedJunctionResult = await page.locator("#results").textContent();
    assert(unsupportedJunctionResult.includes("none met the independent mainline confirmation thresholds"),
      "M6 J99 must fail closed without an independent mainline anchor.");
    assert(unsupportedJunctionResult.includes("No junction has been selected."),
      "An unsupported junction candidate must remain unselected.");

    // A narrower exact road search must still isolate the correct record.
    await page.locator("#markerSearch").fill("P210/6A");
    await page.locator("#roadSearch").fill("M6");
    await page.locator("#searchButton").click();
    assert(await page.locator("#results .result").count() === 1,
      "Exact marker and road search should return one record.");

    assert(pageErrors.length === 0, "Browser JavaScript errors: " + pageErrors.join(" | "));
    console.log("ROOT APP COMPATIBILITY PASSED: automatic repository CSV and 27 regional GeoJSON files, manual CSV/GeoJSON overrides, multiple GeoJSON uploads, partial reference and road search, marker selection, nearby map data and directions links.");
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
  }
})().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
