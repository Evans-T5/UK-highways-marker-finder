import assert from 'node:assert/strict';
import {markerSigningSequence as run} from './marker-signing-sequence.mjs';
const input={roadType:'dualNSL',scheme:'relaxation',congestion:false,arrangement:'trial-relaxed-motorway-closure'};
const evidence={conflict:false,markerAvailability:'usable',markerDatumVerified:true,directionVerified:true,roadVerified:true,carriagewayVerified:true,chainageDirection:'increasing'};
const refs=['P18/8A','P17/1A','P17/2A','P18/0A','P18/2A','P18/4A','P18/6A'];
const rows=refs.map((BD,i)=>({BD,DD:'M25',OA:BD,Latitude:51.35+i/1000,Longitude:0.15,RecordType:'LINKMP',LocationType:'BETWEEN_JUNCTIONS'}));
const calc=(r=rows,e=evidence,i=input)=>run(r,'M25',refs[0],'increasing',i,e);
const result=calc();
assert.equal(result.status,'nominal-records-only');
assert.deepEqual(result.signs.map(s=>s.brackets.map(p=>p.reference)),[refs.slice(1,3),...refs.slice(3).map(r=>[r])]);
assert.equal(result.signPlacementAllowed,false);
for(const r of [calc(rows.slice(0,-1)),calc(rows,{...evidence,directionVerified:false}),calc(rows,{...evidence,chainageDirection:'decreasing'}),calc(rows,evidence,{...input,congestion:true})]) {
 assert.equal(r.status,'unconfirmed');assert.equal(r.signs,undefined);
}
console.log('Marker signing sequence checks passed');

const coincident=rows.map((r,i)=>i===4?{...r,Latitude:rows[3].Latitude,Longitude:rows[3].Longitude}:r);
assert.equal(calc(coincident).reason,'coincident-sign-coordinates');
assert.equal(calc(coincident).signs,undefined);
