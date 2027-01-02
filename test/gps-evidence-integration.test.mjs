import assert from 'node:assert/strict';
import {gpsEvidence as run} from './gps-evidence-integration.mjs';
const e={road:'A52',roadForm:'single',markerAvailability:'confirmed-no-suitable-marker',fallbackConfirmed:true,gpsDatumVerified:true,datumVerified:true,roadVerified:true,directionVerified:true,uniquePathVerified:true,coverageVerified:true,conflict:false,latitude:52,longitude:-1,accuracyMetres:5};
assert.equal(run(e).status,'diagnostic-only');
assert.equal(run({...e,markerAvailability:'confirmed-not-visible'}).status,'diagnostic-only');
for(const patch of [{markerAvailability:'usable',markerDatumVerified:true},{gpsDatumVerified:false},{datumVerified:false},{roadForm:'dual'},{road:'unknown'},{accuracyMetres:NaN},{conflict:true}]) assert.equal(run({...e,...patch}).status,'unconfirmed');
assert.equal(run({...e,roadForm:'dual',carriagewayVerified:true}).status,'diagnostic-only');
for (const road of ['M0','M00025','A000(M)','A00','M1 ','A52\n',null,52])
  assert.equal(run({...e,road}).reason,'road-identity-invalid');
for (const road of ['M25','A1(M)','A52'])
  assert.equal(run({...e,road,roadForm:'dual',carriagewayVerified:true}).status,'diagnostic-only');
assert.equal(run(e).signPlacementAllowed,false);
console.log('GPS evidence integration checks passed');
