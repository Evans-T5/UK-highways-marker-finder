import assert from 'node:assert/strict';
import {syntheticPosition as pos} from './combined-synthetic-positioning.mjs';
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
