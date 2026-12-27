const { chromium } = require("playwright");
const { spawn } = require("child_process");
const http = require("http");
const path = require("path");

const root = path.resolve(__dirname, "..");
const port = 8768;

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

    const markerCases = [
      ["A1M", "P118/9A", "A1(M) Leeming segment", [["54.303778", "-1.570019"]]],
      ["A1M", "P0/8B", "A1(M) J35 and J56 sections", [["53.393121", "-1.071154"], ["54.470534", "-1.663398"]]],
      ["A1", "P124/3A", "A1-coded A1(M) Catterick segment", [["53.256068", "-0.922892"], ["54.376571", "-1.646601"]]],
      ["A1", "P125/2A", "A1-coded A1(M) Catterick segment", [["53.258729", "-0.934848"], ["54.383287", "-1.653703"]]],
      ["A1", "P131/5B", "A1-coded A1(M) Scotch Corner segment", [["53.288728", "-1.011344"], ["54.438239", "-1.668442"]]],
      ["A1", "P132/4B", "A1-coded A1(M) Scotch Corner segment", [["53.291634", "-1.023684"], ["54.446983", "-1.668279"]]],
      ["A14", "P35/5B", "A14", [["52.371720", "-0.712857"]]],
      ["A38", "P433/7A", "A38", [["52.841193", "-1.601788"]]],
      ["A46", "P1/0B", "A46", [["52.642942", "-1.222381"]]],
      ["A50", "P71/3B", "A50", [["52.845076", "-1.298730"]]],
      ["A303", "P97/1A", "A303", [["51.1747335245449", "-1.3378314049778586"]]],
      ["A2", "P122/4A", "A2", [["51.12535683941674", "1.3284260877675382"]]],
      ["A30", "P21/7A", "A30", [["50.12945014478621", "-5.511963485102021"]]],
      ["A12", "P100/8A", "A12", [["51.60900074795851", "0.2629562173901842"]]],
      ["A64", "P0/1A", "A64", [["53.85562019799494", "-1.343631121229569"]]],
      ["A63", "P194/1B", "A63", [["53.71544402768583", "-0.4517769930985632"]]],
      ["A27", "P47/9B", "A27", [["50.83359913596284", "-1.0499854192451585"]]],
      ["A5", "P65/5B", "A5", [["51.975174648617006", "-0.6646315327502895"]]],
      ["A11", "P71/3A", "A11", [["52.07915446568773", "0.19528679857313375"]]],
      ["A20", "P109/7B", "A20", [["51.09528731107403", "1.159617431800443"]]]
    ];

    const markerResults = [];
    for (const [road, reference, section, expectedCoordinates] of markerCases) {
      await page.locator("#markerSearch").fill(reference);
      await page.locator("#roadSearch").fill(road);
      await page.locator("#searchButton").click();
      await page.locator("#results .result").first().waitFor();
      const resultCount = await page.locator("#results .result").count();
      const resultText = await page.locator("#results").innerText();
      assert(resultCount === expectedCoordinates.length,
        road + " " + reference + " should return " + expectedCoordinates.length +
        " result(s) because this reference repeats on the route; found " + resultCount);
      assert(resultText.includes(reference), road + " search did not return " + reference);
      for (const [lat, lon] of expectedCoordinates) {
        assert(resultText.includes(lat + ", " + lon),
          road + " " + reference + " omitted expected location " + lat + ", " + lon);
      }
      markerResults.push({ road, reference, section, resultCount, expectedCoordinates, outcome: "PASS" });
    }

    // The marker gazetteer identifies the Catterick and Scotch Corner A1(M)
    // section as route DD=A1, not DD=A1M. Check the corresponding junction
    // searches against that actual route code and their independent MP anchors.
    const junctionCases = [
      ["A1 J52", ["P124/3A", "P125/2A"]],
      ["A1 J53", ["P131/5B", "P132/4B"]]
    ];
    const junctionResults = [];
    for (const [query, anchors] of junctionCases) {
      await page.locator("#markerSearch").fill(query);
      await page.locator("#roadSearch").fill("");
      await page.locator("#searchButton").click();
      await page.waitForFunction(() =>
        !document.querySelector("#results")?.textContent.includes("Searching...")
      );
      const resultText = await page.locator("#results").innerText();
      for (const anchor of anchors) {
        assert(resultText.includes(anchor), query + " omitted expected A1 marker-post anchor " + anchor + ": " + resultText);
      }
      junctionResults.push({ query, anchors, outcome: "PASS", result: resultText });
    }

    // Keep route identity strict: the A1-coded posts must not be returned
    // when a user searches the same reference on A1M.
    await page.locator("#markerSearch").fill("P124/3A");
    await page.locator("#roadSearch").fill("A1M");
    await page.locator("#searchButton").click();
    const wrongRouteText = await page.locator("#results").innerText();
    assert(wrongRouteText.includes("No matching marker posts found."), "A1-coded P124/3A was incorrectly returned for A1M.");

    assert(pageErrors.length === 0, "Browser JavaScript errors: " + pageErrors.join(" | "));
    console.log("A-ROAD ACCEPTANCE PASSED: " + markerResults.length + " exact marker searches across A1(M), A1, A14, A38, A46 and A50; A1 J52/J53 junction anchors; wrong-route rejection.");
    console.log(JSON.stringify({ markerResults, junctionResults, wrongRouteRejection: "PASS" }, null, 2));
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
  }
})().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
