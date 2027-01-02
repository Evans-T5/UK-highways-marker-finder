import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {markerSigningSequence, nominalSigningPreview} from './marker-signing-sequence.mjs';
import {markerChainageLookup} from './marker-chainage-lookup.mjs';
const rows=JSON.parse(execFileSync('python3',['-c','import csv,json; print(json.dumps(list(csv.DictReader(open("Gazetteer_All_Mposts_with_GPS.csv",encoding="utf-8-sig",newline="")))))'],{encoding:'utf8',maxBuffer:128*1024*1024}));
assert.equal(rows.length,89520);
const input={roadType:'dualNSL',scheme:'relaxation',congestion:false,arrangement:'trial-relaxed-motorway-closure'};
// Print the exact trial records before assertions so rejected categories can be reviewed.
for(const [road,refs] of [['M25',['P18/8A','P17/1A','P17/2A','P18/0A','P18/2A','P18/4A','P18/6A']],['M1',['P100/5B','P102/1B','P102/2B','P101/3B','P101/1B','P100/9B','P100/7B']]]) {
 console.log(JSON.stringify({road,records:rows.filter(r=>r.DD===road&&refs.includes(r.BD)).map(({BD,LocationType,RecordType,Latitude,Longitude})=>({BD,LocationType,RecordType,Latitude,Longitude}))}));
}
for(const [road,ref,direction] of [['M25','P18/8A','increasing'],['M1','PM100/5B','decreasing']]) {
 // Assumed directions for diagnostic arithmetic only; positive trials use the preview API.
 const evidence={conflict:false,markerAvailability:'usable',markerDatumVerified:true,directionVerified:true,roadVerified:true,carriagewayVerified:true,chainageDirection:direction};
 const result=nominalSigningPreview(rows,road,ref,direction,input);
 assert.equal(result.status,'nominal-records-only',JSON.stringify(result));
 assert.equal(result.signPlacementAllowed,false);
 const individual=[1609.344,800,600,400,200].map(distance=>({distance,...markerChainageLookup(rows,road,ref,distance,direction)}));
 if(road==='M25') {
  assert.equal(result.status,'nominal-records-only');
  assert.deepEqual(result.signs.map(s=>s.brackets.map(p=>p.reference)),[['P17/1A','P17/2A'],['P18/0A'],['P18/2A'],['P18/4A'],['P18/6A']]);
 } else {
  assert.deepEqual(result.signs.map(s=>s.brackets.map(p=>p.reference)),[['P102/1B','P102/2B'],['P101/3B'],['P101/1B'],['P100/9B'],['P100/7B']]);
 }
 assert.equal(markerSigningSequence(rows,road,ref,direction,input,{...evidence,directionVerified:false}).status,'unconfirmed');
 console.log(JSON.stringify({road,ref,assumedDirection:direction,diagnosticOnly:true,result,individual}));
}
