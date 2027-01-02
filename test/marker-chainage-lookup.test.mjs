import assert from 'node:assert/strict';
import {markerChainageLookup as run} from './marker-chainage-lookup.mjs';
const row=(BD,OA,DD='M25')=>({BD,OA,DD,Latitude:51.35+Number(BD.match(/\d+/)[0])/1000+Number(BD.match(/\/(\d)/)[1])/10000,Longitude:0.15,RecordType:'LINKMP',LocationType:'BETWEEN_JUNCTIONS'});
const rows=[row('P18/8A','datum'),row('P18/6A','target'),row('P17/1A','lower'),row('P17/2A','upper')];
const calc=(r,d=200)=>run(r,'M25','P18/8A',d,'increasing');
assert.equal(calc(rows).status,'nominal-records-only');
assert.equal(calc(rows).brackets[0].reference,'P18/6A');
assert.equal(calc(rows,1609.344).brackets.length,2);
assert.equal(calc(rows.filter(r=>r.BD!=='P17/1A'),1609.344).reason,'target-not-found');
assert.equal(calc([rows[0],row('P18/6A','other','M1')]).reason,'target-not-found');
assert.equal(calc([...rows,row('P18/6A','different')]).reason,'target-ambiguous');
assert.equal(calc([rows[0],row('P18/6B','other')]).reason,'target-not-found');
assert.equal(calc([rows[0],row('P18/6A','datum')]).status,'unconfirmed');
assert.equal(calc(rows).signPlacementAllowed,false);
console.log('Marker chainage lookup checks passed');

for(const location of ['SLIP_ROAD','SERVICE_AREA','',null]) {
 assert.equal(calc(rows.map((r,i)=>i===0?{...r,LocationType:location}:r)).reason,'datum-mainline-unconfirmed');
 assert.equal(calc(rows.map((r,i)=>i===1?{...r,LocationType:location}:r)).reason,'target-provenance-unconfirmed');
}
assert.equal(calc(rows.map((r,i)=>i===1?{...r,Latitude:rows[0].Latitude,Longitude:rows[0].Longitude}:r)).reason,'coincident-marker-coordinates');

assert.equal(calc(rows.map((r,i)=>i===0?{...r,LocationType:'WITHIN_JUNCTION'}:r)).status,'nominal-records-only');
assert.equal(calc(rows.map((r,i)=>i===1?{...r,LocationType:'WITHIN_JUNCTION'}:r)).status,'nominal-records-only');
