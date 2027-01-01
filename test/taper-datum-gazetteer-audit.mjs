// Run from repository root: node test/taper-datum-gazetteer-audit.mjs
// Python's standard CSV parser handles quoted commas and embedded newlines.
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { resolveTaperDatum } from './taper-datum-resolver.mjs';
const rows = JSON.parse(execFileSync('python3', ['-c',
  'import csv,json; print(json.dumps(list(csv.DictReader(open("Gazetteer_All_Mposts_with_GPS.csv", encoding="utf-8-sig", newline="")))))'
], {encoding:'utf8', maxBuffer:128*1024*1024}));
assert.ok(rows.length > 0);
const groups = new Map();
const unsupportedPatterns = {}, ambiguousByRoad = {};
let ambiguousRows=0, identicalCoordinates=0, exactDuplicateGroups=0, exactDuplicateRows=0;
const suffixTypes={};
const examples=[];
let resolvedDuplicateGroups=0, redundantCopies=0;
const counts = { rows:rows.length, unsupported:0, unique:0, ambiguous:0, invalidCoordinate:0, roads:0 };
const norm = v => String(v ?? '').trim().toUpperCase();
for (const row of rows) {
  const road=norm(row.DD), ref=norm(row.BD || row.UserFormat).replace(/^PM\s*/, 'P');
  if (!road || !/^P\d+\/\d+[AB]?$/.test(ref)) { counts.unsupported++; const pattern=ref.replace(/\d+/g,'#'); unsupportedPatterns[pattern]=(unsupportedPatterns[pattern]||0)+1; const key=JSON.stringify([pattern,row.RecordType,row.LocationType]); suffixTypes[key]=(suffixTypes[key]||0)+1; continue; }
  if (!groups.has(road)) groups.set(road, new Map());
  const refs=groups.get(road);
  if (!refs.has(ref)) refs.set(ref, []);
  refs.get(ref).push(row);
}
counts.roads=groups.size;
for (const [road,refs] of groups) {
  for (const [ref,records] of refs) {
    const result=resolveTaperDatum(records,road,ref);
    if(records.length>1 && String(records[0].OA ?? '').trim() && records.every(r=>JSON.stringify(r)===JSON.stringify(records[0]))) {
      assert.equal(result.status,'awaiting-confirmation');
      assert.equal(result.duplicateCopies,records.length-1);
      assert.equal(result.signPlacementAllowed,false);
      resolvedDuplicateGroups++; redundantCopies+=records.length-1; counts.unique++;
    } else if(records.length>1) { assert.equal(result.status,'ambiguous'); counts.ambiguous++; ambiguousRows+=records.length; const first=records[0]; if(first.OA && records.every(r=>JSON.stringify(r)===JSON.stringify(first))) {exactDuplicateGroups++; exactDuplicateRows+=records.length;} ambiguousByRoad[road]=(ambiguousByRoad[road]||0)+1; if(new Set(records.map(r=>JSON.stringify([r.Latitude,r.Longitude]))).size===1) identicalCoordinates++; if(examples.length<20) examples.push({road,ref,records:records.map(r=>({BD:r.BD,OA:r.OA,LocationType:r.LocationType,RecordType:r.RecordType,Latitude:r.Latitude,Longitude:r.Longitude}))}); }
    else if(result.status==='invalid-coordinate') counts.invalidCoordinate++;
    else {
      assert.equal(result.status,'awaiting-confirmation');
      assert.equal(result.road,road);
      assert.equal(result.reference,ref);
      assert.equal(result.directionConfirmed,false);
      assert.equal(result.signPlacementAllowed,false);
      counts.unique++;
    }
  }
}
assert.equal(counts.rows, counts.unsupported+counts.unique+counts.invalidCoordinate+ambiguousRows+redundantCopies);
console.log(JSON.stringify({...counts,resolvedDuplicateGroups,redundantCopies,ambiguousRows,identicalCoordinates,exactDuplicateGroups,exactDuplicateRows,suffixTypes,unsupportedPatterns,ambiguousByRoad,examples},null,2));
