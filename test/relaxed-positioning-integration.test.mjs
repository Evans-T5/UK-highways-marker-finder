import assert from 'node:assert/strict';
import {relaxedPositions as run} from './relaxed-positioning-integration.mjs';
const input={roadType:'dualNSL',scheme:'relaxation',congestion:false,arrangement:'trial-relaxed-motorway-closure'};
const link={id:'a',from:'0',to:'1',vertices:[[0,0],[2000,0]],road:'M1',carriageway:'B',mainline:true,synthetic:true,roadForm:'dual',sourceTravelDirection:'forward'};
const evidence={synthetic:true,roadIdentityVerified:true,mainlineVerified:true,uniqueLinkVerified:true,orientationVerified:true,sourceVersionVerified:true,conflict:false,approach:'forward',permittedDirections:['forward'],roadForm:'dual',markerCarriageway:'B',linkCarriageway:'B',carriagewayVerified:true,linkId:'a',road:'M1'};
const result=run(input,[link],'a',1800,evidence);
assert.equal(result.status,'synthetic-only');
assert.equal(result.positions.length,5);
for(let i=0;i<5;i++) assert.ok(Math.abs(result.positions[i].point[0]-[190.656,1000,1200,1400,1600][i])<1e-8);
assert.equal(result.carriageway,'B');
assert.equal(result.signPlacementAllowed,false);
for(const result of [run(input,[link],'a',1000,evidence),run(input,[link],'a',1800,{...evidence,markerCarriageway:'A'}),run({...input,congestion:true},[link],'a',1800,evidence),run(input,[link],'a',1800,{...evidence,road:'A1'})]) {
 assert.equal(result.status,'unconfirmed');
 assert.equal(result.positions,undefined);
 assert.equal(result.signPlacementAllowed,false);
}
console.log('Relaxed positioning integration checks passed');
