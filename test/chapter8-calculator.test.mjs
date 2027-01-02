import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import {normaliseSigningDistance} from './signage-distance-normalisation.mjs';
import {relaxedSequence} from './relaxed-signing-sequence.mjs';

// Independent fixture from DfT Chapter 8 (2026), Table A1.1, printed p.510.
// See chapter8-validation.md for scope. No scheme or placement is approved here.
// Columns: standard siting, visibility, sign size, end distance, congested standard, relaxation.
const rows = {
  single30: ['20–45 m', '60 m', '600 mm', '10–30 m'],
  single40: ['45–110 m', '60 m', '750 mm', '30–45 m'],
  single50: ['275–450 m', '75 m at 50 mph; 90 m at 60 mph', '900 mm', '30–45 m'],
  dual40: ['300 m', '60 m', '750 mm', '45 m'],
  dual50: ['800 m', '75 m', '1,200 mm', '90 m', '1 mile', '800 m'],
  dual60: ['1 mile', '90 m', '1,500 mm', '90 m', '2 miles', '1 mile'],
  dualNSL: ['2 miles', '120 m', '1,500 mm', '90 m', '3 miles', '1 mile'],
  dualNSLHardShoulder: ['800 m', '120 m', '1,500 mm', '90 m']
};

const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const script = html.match(/\(function initialiseSignageCalculator\(\) \{[\s\S]*?\n\s*\}\)\(\);/)?.[0];
assert.ok(script, 'Expected the test page calculator initialiser');

function options(id) {
  const select = html.match(new RegExp('<select[^>]*id="' + id + '"[^>]*>([\\s\\S]*?)</select>'));
  assert.ok(select, 'Missing ' + id);
  return Array.from(select[1].matchAll(/<option[^>]*value="([^"]+)"/g), match => match[1]);
}

// Run the actual lookup and its event handlers without loading GPS, maps or network data.
function calculator() {
  const control = value => ({
    value, checked: false,
    addEventListener(event, callback) { this[event] = callback; }
  });
  const road = control('single30');
  const scheme = control('standard');
  const congestion = control('');
  const output = {innerHTML: ''};
  const controls = {
    signageRoadType: road, signageSchemeType: scheme,
    signageCongestion: congestion, signageCalculatorResults: output
  };
  runInNewContext(script, {document: {getElementById: id => controls[id]}});
  return {road, scheme, congestion, output};
}

test('Every road and scheme option has a fixture', () => {
  assert.deepEqual(options('signageRoadType').sort(), Object.keys(rows).sort());
  assert.deepEqual(options('signageSchemeType').sort(), ['relaxation', 'standard']);
  assert.match(html, /This is a table lookup aid, not a complete traffic management design/);
});

for (const [roadType, row] of Object.entries(rows)) {
  const [standard, visibility, size, end, congested, relaxation] = row;
  for (const requested of ['standard', 'relaxation']) {
    for (const queued of [false, true]) {
      test(roadType + ' / ' + requested + ' / congestion=' + queued, () => {
        const {road, scheme, congestion, output} = calculator();
        road.value = roadType;
        road.change();
        assert.equal(scheme.disabled, !relaxation);
        scheme.value = requested; // Include forced changes to disabled controls.
        scheme.change();
        congestion.checked = queued;
        congestion.change();
        const relaxed = requested === 'relaxation' && Boolean(relaxation);
        assert.equal(scheme.value, relaxed ? 'relaxation' : 'standard');

        const sequence = relaxedSequence({
          roadType, scheme: scheme.value, congestion: queued,
          arrangement: 'trial-relaxed-motorway-closure'
        });
        const trial = roadType === 'dualNSL' && relaxed && !queued;
        assert.equal(sequence.status, trial ? 'diagnostic-only' : 'unconfirmed');
        assert.equal(sequence.signPlacementAllowed, false);
        if (!trial) assert.equal(sequence.signs, undefined);

        const result = output.innerHTML;
        if (relaxed && queued) {
          assert.match(result, /Relaxation unavailable/);
          assert.match(result, /traffic-sign-manual-chapter-8\.pdf#page=23/);
          assert.doesNotMatch(result, /calculator-result|First sign siting|\d+ (?:miles?|mm|m)\b/);
          congestion.checked = false;
          congestion.change();
          assert.doesNotMatch(output.innerHTML, /Relaxation unavailable/);
          assert.ok(output.innerHTML.includes('<strong>' + relaxation + '</strong>'));
          return;
        }
        const siting = relaxed ? relaxation : queued && congested ? congested : standard;
        const cells = Array.from(result.matchAll(/<span>([^<]+)<\/span><strong>([^<]+)<\/strong>/g),
          match => [match[1], match[2]]);
        assert.deepEqual(cells, [
          ['First sign siting', siting],
          ['Minimum clear visibility', visibility],
          ['Minimum warning / regulatory sign', size],
          ['End of road works sign', end]
        ]);
        assert.match(result, relaxed ? /Table A1\.1 relaxation value/ :
          queued && congested ? /Standard value where congestion is likely/ : /Standard Table A1\.1 value/);
        assert.match(result, /straight, level roads with verges/);
        assert.match(result, /prescribed imperial units/);
        assert.match(result, /https:\/\/www\.gov\.uk\/government\/publications\/traffic-signs-manual/);
        const converted = normaliseSigningDistance(cells[0][1]);
        assert.equal(converted.status, 'conversion-only');
        assert.equal(converted.signPlacementAllowed, false);
        assert.equal(converted.sourceText, siting);
        if (siting.includes('–')) {
          assert.ok(converted.minimumMetres < converted.maximumMetres);
        } else {
          assert.equal(converted.minimumMetres, converted.maximumMetres);
        }
        if (trial) {
          assert.equal(sequence.signs[0].label, siting);
          assert.equal(sequence.signs[0].upstreamMetres, converted.minimumMetres);
        }
      });
    }
  }
}

test('Changing road type clears an inapplicable relaxation and never silently restores it', () => {
  const {road, scheme, output} = calculator();
  assert.match(output.innerHTML, /20–45 m/);
  road.value = 'dualNSL';
  road.change();
  scheme.value = 'relaxation';
  scheme.change();
  assert.match(output.innerHTML, /<strong>1 mile<\/strong>/);
  road.value = 'dualNSLHardShoulder';
  road.change();
  assert.equal(scheme.disabled, true);
  assert.equal(scheme.value, 'standard');
  assert.match(output.innerHTML, /<strong>800 m<\/strong>/);
  road.value = 'dualNSL';
  road.change();
  assert.equal(scheme.disabled, false);
  assert.equal(scheme.value, 'standard');
  assert.match(output.innerHTML, /<strong>2 miles<\/strong>/);
});

test('Selecting relaxation after congestion also clears results, then standard restores the congested row', () => {
  const {road, scheme, congestion, output} = calculator();
  road.value = 'dualNSL';
  road.change();
  congestion.checked = true;
  congestion.change();
  assert.match(output.innerHTML, /<strong>3 miles<\/strong>/);
  scheme.value = 'relaxation';
  scheme.change();
  assert.match(output.innerHTML, /Relaxation unavailable/);
  assert.doesNotMatch(output.innerHTML, /calculator-result|First sign siting/);
  scheme.value = 'standard';
  scheme.change();
  assert.match(output.innerHTML, /<strong>3 miles<\/strong>/);
  assert.doesNotMatch(output.innerHTML, /Relaxation unavailable/);
});
