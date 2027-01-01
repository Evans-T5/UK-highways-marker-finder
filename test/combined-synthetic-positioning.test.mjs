import assert from 'node:assert/strict';
import {syntheticPosition as pos, evidenceBoundPosition as bound} from './combined-synthetic-positioning.mjs';
const link=(id,from,to,vertices,extra={})=>({id,from,to,vertices,road:'M1',carriageway:'B',mainline:true,synthetic:true,...extra});
const a=link('a','0','1',[[0,0],[100,0]]);
const b=link('b','1','2',[[100,0],[100,100]]);
const c=link('c','2','3',[[100,100],[200,100]]);
const network=[a,b,c];
for(const [offset,point] of [[0,[150,100]],[50,[100,100]],[100,[100,50]],[150,[100,0]],[200,[50,0]],[250,[0,0]]]){
 const result=pos(network,'c',50,offset);
 assert.equal(result.status,'synthetic-only');
 assert.deepEqual(result.point,point);
 assert.equal(result.signPlacementAllowed,false);
}
for(const [links,datum,offset,reason] of [
 [network,50,251,'outside-path'],
 [network,101,0,'invalid-datum-distance'],
 [network,-1,0,'invalid-datum-distance'],
 [network,50,-1,'invalid-distance'],
 [[a,{...b,vertices:[[101,0],[100,100]]},c],50,10,'geometry-gap'],
 [[a,{...b,vertices:[[100,0],[100,0]]},c],50,10,'invalid-segment'],
 [[a,{...b,vertices:null},c],50,10,'invalid-geometry'],
 [[a,b,c,link('branch','9','2',[[0,0],[100,100]])],50,10,'ambiguous-transition'],
 [[a,{...b,carriageway:'A'},c],50,10,'unverified-transition']
]){
 const result=pos(links,'c',datum,offset);
 assert.equal(result.status,'unconfirmed');
 assert.equal(result.reason,reason);
 assert.equal(result.signPlacementAllowed,false);
}
console.log('Combined synthetic positioning checks passed');

const oriented=network.map(l=>({...l,roadForm:'dual',sourceTravelDirection:'forward'}));
const evidence={synthetic:true,roadIdentityVerified:true,mainlineVerified:true,uniqueLinkVerified:true,orientationVerified:true,sourceVersionVerified:true,conflict:false,approach:'forward',permittedDirections:['forward'],roadForm:'dual',markerCarriageway:'B',linkCarriageway:'B',carriagewayVerified:true,linkId:'c',road:'M1'};
const accepted=bound(oriented,'c',50,100,evidence);
assert.equal(accepted.status,'synthetic-only');
assert.deepEqual(accepted.point,[100,50]);
assert.equal(accepted.signPlacementAllowed,false);
for(const patch of [{linkId:'b'},{road:'M6'},{approach:'reverse',permittedDirections:['reverse']},{markerCarriageway:'A',linkCarriageway:'A'},{roadForm:'single',approachExplicitlyVerified:true}]){
 const result=bound(oriented,'c',50,100,{...evidence,...patch});
 assert.equal(result.status,'unconfirmed');
 assert.equal(result.reason,'evidence-link-mismatch');
 assert.equal(result.signPlacementAllowed,false);
}
for(const patch of [{uniqueLinkVerified:false},{orientationVerified:false},{conflict:true},{synthetic:false}]){
 const result=bound(oriented,'c',50,100,{...evidence,...patch});
 assert.equal(result.status,'unconfirmed');
 assert.equal(result.signPlacementAllowed,false);
}
assert.equal(bound(oriented,'c',50,100,null).status,'unconfirmed');
console.log('Datum-bound direction integration checks passed');
