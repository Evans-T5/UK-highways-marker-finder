import assert from 'node:assert/strict';
import {upstreamChain as trace} from './synthetic-upstream-topology.mjs';
const link=(id,from,to,extra={})=>({id,from,to,road:'M1',carriageway:'B',mainline:true,synthetic:true,...extra});
const a=link('a','n0','n1'), b=link('b','n1','n2'), c=link('c','n2','n3');
assert.deepEqual(trace([a,b,c],'c').chain,['c','b','a']);
assert.equal(trace([a,b,c],'c').status,'synthetic-boundary');
assert.equal(trace([a,b,c],'c').signPlacementAllowed,false);
assert.deepEqual(trace([a,b,c,link('opposite','n3','n4',{carriageway:'A'})],'c').chain,['c','b','a']);
for(const [links,id,reason] of [
 [[a,b,c,link('branch','n9','n2')],'c','ambiguous-transition'],
 [[a,b,c,link('slip','n9','n2',{mainline:false})],'c','ambiguous-transition'],
 [[{...b,carriageway:'A'},c],'c','unverified-transition'],
 [[{...b,road:'M6'},c],'c','unverified-transition'],
 [[{...b,mainline:false},c],'c','unverified-transition'],
 [[a,b,c,link('loop','n3','n0')],'c','cycle'],
 [[a,a],'a','duplicate-link'],
 [[{...a,synthetic:false}],'a','invalid-network'],
 [[a],'missing','invalid-datum-link'],
 [[{...a,mainline:false}],'a','invalid-datum-link'],
 [[link('self','n1','n1')],'self','invalid-network']
]){
 const result=trace(links,id);
 assert.equal(result.status,'unconfirmed');
 assert.equal(result.reason,reason);
 assert.equal(result.signPlacementAllowed,false);
}
assert.deepEqual(trace([a,c],'c').chain,['c']);
console.log('Synthetic upstream topology checks passed');
