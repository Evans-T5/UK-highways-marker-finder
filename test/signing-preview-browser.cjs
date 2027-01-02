const assert = require("node:assert/strict");

module.exports = async function checkPreview(page, taper) {
  const get = id => page.locator("#" + id);
  const preview = get("previewSigningStatus");
  const rows = preview.locator("li");
  const show = async () => {
    await get("previewSigning").click();
    await page.waitForFunction(() => !document.querySelector("#previewSigningStatus").textContent.includes("Checking"));
  };
  const choose = async direction => {
    await get("previewDirection").selectOption(direction);
    await get("trialArrangement").check();
  };
  const empty = async () => assert.equal(await rows.count(), 0, "Unexpected marker sequence");
  const original = page.viewportSize();
  await get("taperGpsLon").fill("");
  await get("signageRoadType").selectOption("dualNSL");
  await get("signageSchemeType").selectOption("relaxation");
  await taper("M25", "P18/8A", "M25 P18/8A");
  await show();
  await empty();
  await get("previewDirection").selectOption("increasing");
  await show();
  await empty();
  await choose("increasing");
  await show();
  assert.match(await preview.textContent(), /TEST ONLY.*M25 P18\/8A.*increasing/);
  assert.deepEqual(await rows.locator("strong").allTextContents(), ["1 mile","800 m","600 m","400 m","200 m"]);
  assert.deepEqual(await rows.locator("div").allTextContents(), [
    "P17/1A (+90.7 m)", "P17/2A (-9.3 m)", "P18/0A (0.0 m)", "P18/2A (0.0 m)",
    "P18/4A (0.0 m)", "P18/6A (0.0 m)"
  ]);
  for (const width of [320, 360, 390, 540, 768]) {
    await page.setViewportSize({width, height:740});
    const issues = await get("signage-calculator").evaluate(panel => {
      const issues = [];
      for (const el of panel.querySelectorAll("fieldset, button, select, input, li, label, .calculator-result")) {
        const r = el.getBoundingClientRect();
        if (r.left < 0 || r.right > innerWidth || el.scrollWidth > el.clientWidth + 1)
          issues.push(el.id || el.outerHTML.slice(0,70));
        if (el.matches("button, select, input:not([type=checkbox]), .calculator-check") && r.height < 44)
          issues.push("small target " + el.id);
      }
      return issues;
    });
    assert.deepEqual(issues, [], "Mobile layout at " + width + "px " + issues.join(", "));
  }
  await page.setViewportSize({width:375, height:750});
  await get("signageCongestion").check();
  await empty();
  assert.match(await get("signageCalculatorResults").textContent(), /Relaxation unavailable/);
  assert.equal(await page.locator(".calculator-result").count(),0);
  await show();
  await empty();
  await get("signageCongestion").uncheck();
  await show();
  assert.equal(await rows.count(), 5);
  await get("taperRoad").evaluate(el => {
    el.value = "M1";
    el.dispatchEvent(new Event("change"));
  });
  await empty();
  await choose("increasing");
  await show();
  await empty();
  assert.match(await preview.textContent(), /Locate a unique/);
  await taper("M1","PM 100/5B","M1 P100/5B");
  await choose("decreasing");
  await show();
  assert.equal(await rows.count(), 5);
  assert.match(await rows.first().textContent(), /P102\/1B.*P102\/2B/);
  await get("taperGpsLat").fill("51");
  await empty();
  await show();
  await empty();
  await get("taperGpsLat").fill("");
  await show();
  assert.equal(await rows.count(),5);
  await get("previewDirection").selectOption("");
  await empty();
  await choose("decreasing");
  await get("signageSchemeType").selectOption("standard");
  await show();
  await empty();
  await get("signageSchemeType").selectOption("relaxation");
  await taper("A1","P56/1A","A1 P56/1A");
  await choose("increasing");
  await show();
  await empty();
  await page.setViewportSize(original);
  console.log("Signing preview passed both carriageways, invalidation, congestion, GPS isolation and five widths.");
};
