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
      ["A303", "P97/1A", "A303", [["51.174734", "-1.337831"]]],
      ["A2", "P122/4A", "A2", [["51.125357", "1.328426"]]],
      ["A30", "P21/7A", "A30", [["50.129450", "-5.511963"]]],
      ["A12", "P100/8A", "A12", [["51.609001", "0.262956"]]],
      ["A64", "P0/1A", "A64", [["53.855620", "-1.343631"]]],
      ["A63", "P194/1B", "A63", [["53.715444", "-0.451777"]]],
      ["A27", "P47/9B", "A27", [["50.833599", "-1.049985"]]],
      ["A5", "P65/5B", "A5", [["51.975175", "-0.664632"]]],
      ["A11", "P71/3A", "A11", [["52.079154", "0.195287"]]],
      ["A20", "P109/7B", "A20", [["51.095287", "1.159617"]]],
      ["A34", "P56/3A", "A34", [["51.554060", "-1.298820"]]],
      ["A3", "P9/2A", "A3", [["50.922532", "-0.997739"], ["51.339715", "-0.409622"]]],
      ["A45", "P197/7B", "A45", [["52.187177", "-0.895015"]]],
      ["A31", "P24/3A", "A31", [["50.813401", "-1.871295"]]],
      ["A42", "P64/5B", "A42", [["52.691949", "-1.546983"]]],
      ["A23", "P0/0A", "A23", [["50.867894", "-0.156802"]]],
      ["A180", "P46/2B", "A180", [["53.603716", "-0.338357"]]],
      ["A120", "P166/1A", "A120", [["51.908487", "1.116670"]]],
      ["A417", "P35/6B", "A417", [["51.767077", "-2.018675"]]],
      ["A40", "P36/1A", "A40", [["51.894834", "-2.633235"]]],
      ["A21", "P36/1A", "A21", [["51.225901", "0.221238"]]],
      ["A500", "P9/3A", "A500", [["53.037565", "-2.211669"]]],
      ["A628", "P7/0B", "A628", [["53.495568", "-1.797162"]]],
      ["A616", "P3/6A", "A616", [["53.487317", "-1.515560"]]],
      ["A282", "P4/6A", "A282", [["51.459069", "0.252710"]]],
      ["A329M", "P8/4A", "A329(M)", [["51.435746", "-0.865445"]]],
      ["A419", "P13/6B", "A419", [["51.623357", "-1.812049"]]],
      ["A35", "P104/7B", "A35", [["50.753539", "-2.277269"]]],
      ["A3M", "P4/8A", "A3(M)", [["50.884044", "-1.006242"]]],
      ["A627M", "P0/8K", "A627(M)", [["53.574116", "-2.162529"]]],
      ["A194M", "P56/3B", "A194(M)", [["54.921973", "-1.540833"]]],
      ["A404", "P51/9B", "A404", [["51.541260", "-0.787509"]]],
      ["A414", "P34/9A", "A414", [["51.738752", "-0.382573"]]],
      ["A494", "P2/3B", "A494", [["53.238896", "-2.962345"]]],
      ["A483", "P2/0A", "A483", [["53.144713", "-2.934507"]]],
      ["A550", "P3/4A", "A550", [["53.269840", "-2.971887"]]],
      ["A404M", "P45/2A", "A404(M)", [["51.500436", "-0.725576"]]],
      ["A38M", "P0/3B", "A38(M)", [["52.490465", "-1.889264"]]],
      ["A1089", "P13/6A", "A1089", [["51.470012", "0.348111"]]],
      ["A66M", "P0/1B", "A66(M)", [["54.495795", "-1.629301"]]],
      ["A56", "P0/0B", "A56", [["53.666877", "-2.310858"]]],
      ["A14M", "P118/0A", "A14(M)", [["52.369786", "-0.241757"]]],
      ["A36", "P71/7B", "A36", [["51.036253", "-1.718904"]]],
      ["A74M", "P0/1A", "A74(M)", [["54.992164", "-3.046863"]]],
      ["A66", "P3/3A", "A66", [["54.442691", "-1.676162"]]],
      ["A5103", "P0/1A", "A5103", [["53.402256", "-2.267563"]]],
      ["A453", "P5/4A", "A453", [["52.858807", "-1.260769"]]],
      ["A74", "P0/0A", "A74", [["54.991591", "-3.045566"]]],
      ["A52", "P891/0A", "A52", [["52.915148", "-1.396643"]]],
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
