import assert from 'node:assert/strict';
import {positioningMethod as run} from './positioning-method.mjs';
const e={conflict:false,markerAvailability:'usable',markerDatumVerified:true,fallbackConfirmed:true,gpsDatumVerified:true,roadVerified:true,directionVerified:true,uniquePathVerified:true,coverageVerified:true,roadForm:'dual',carriagewayVerified:true};
assert.equal(run(e).method,'marker');
assert.equal(run({...e,markerDatumVerified:false}).status,'unconfirmed');
for(const availability of ['confirmed-no-suitable-marker','confirmed-not-visible']) {
 const g={...e,markerAvailability:availability};
 assert.equal(run(g).method,'gps');
 assert.equal(run({...g,roadForm:'single',carriagewayVerified:false}).method,'gps');
 for(const key of ['fallbackConfirmed','gpsDatumVerified','roadVerified','directionVerified','uniquePathVerified','coverageVerified','carriagewayVerified']) assert.equal(run({...g,[key]:false}).status,'unconfirmed');
 assert.equal(run({...g,conflict:true}).status,'unconfirmed');
 assert.equal(run(g).signPlacementAllowed,false);
}
assert.equal(run({...e,markerAvailability:'unknown'}).status,'unconfirmed');
assert.equal(run(e).signPlacementAllowed,false);
console.log('Marker-first method selection checks passed');
