const { chromium } = require("playwright");
const { spawn } = require("child_process");
const http = require("http");
const path = require("path");

const root = path.resolve(__dirname, "..");
const port = 8769;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitForResults(page) {
  await page.waitForFunction(() => {
    const text = document.querySelector("#results")?.textContent || "";
    return text && !text.includes("Searching...");
  });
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
    assert(csv.includes("89,520 marker posts"), "Expected all marker posts: " + csv);
    assert(geo.includes("30 of 30 files"), "Expected all 30 map files: " + geo);

    const cases = [
      {
        query: "J52",
        road: "A1M",
        name: "Catterick Central",
        anchors: ["P124/3A", "P125/2A"],
        distances: ["86m", "28m"]
      },
      {
        query: "J53",
        road: "A1M",
        name: "Scotch Corner",
        anchors: ["P131/5B", "P132/4B"],
        distances: ["17m", "33m"]
      }
    ];

    const results = [];
    for (const item of cases) {
      await page.locator("#markerSearch").fill(item.query);
      await page.locator("#roadSearch").fill(item.road);
      await page.locator("#searchButton").click();
      await waitForResults(page);
      const resultText = await page.locator("#results").innerText();

      assert(resultText.includes("2 numbered point(s) confirmed"),
        item.query + " should return exactly two numbered junction points: " + resultText);
      assert(resultText.includes(item.name), item.query + " omitted expected junction name.");
      for (const anchor of item.anchors) {
        assert(resultText.includes(anchor), item.query + " omitted marker-post anchor " + anchor);
      }
      for (const distance of item.distances) {
        assert(resultText.includes(distance), item.query + " omitted expected anchor distance " + distance);
      }
      results.push({ query: item.query, name: item.name, anchors: item.anchors, distances: item.distances, outcome: "PASS" });
    }

    // The same four A1-coded anchor nodes must not leak into A14 junction searches.
    for (const item of [
      { query: "J52", expected: "Claydon", excluded: "Catterick Central" },
      { query: "J53", expected: "Whitehouse", excluded: "Scotch Corner" }
    ]) {
      await page.locator("#markerSearch").fill(item.query);
      await page.locator("#roadSearch").fill("A14");
      await page.locator("#searchButton").click();
      await waitForResults(page);
      const resultText = await page.locator("#results").innerText();
      assert(resultText.includes(item.expected),
        "A14 " + item.query + " should identify " + item.expected + ": " + resultText);
      assert(!resultText.includes(item.excluded),
        "A14 " + item.query + " incorrectly included crossing A1(M) junction " + item.excluded + ": " + resultText);
      results.push({ query: "A14 " + item.query, expected: item.expected, excluded: item.excluded, outcome: "PASS" });
    }

    // This exception is junction-evidence-only: exact marker searches must
    // still respect the source DD route code and reject A1-coded posts on A1M.
    await page.locator("#markerSearch").fill("P124/3A");
    await page.locator("#roadSearch").fill("A1M");
    await page.locator("#searchButton").click();
    await waitForResults(page);
    const wrongRouteText = await page.locator("#results").innerText();
    assert(wrongRouteText.includes("No matching marker posts found."),
      "The junction-only alias incorrectly widened ordinary A1M marker-post search.");

    assert(pageErrors.length === 0, "Browser JavaScript errors: " + pageErrors.join(" | "));
    console.log("A1(M) J52/J53 ROUTE EVIDENCE ACCEPTANCE PASSED.");
    console.log(JSON.stringify({ results, strictMarkerRouteRejection: "PASS" }, null, 2));
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
  }
})().catch(error => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
