import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const rows=JSON.parse(execFileSync('python3',['-c','import csv,json; print(json.dumps(list(csv.DictReader(open("Gazetteer_All_Mposts_with_GPS.csv",encoding="utf-8-sig",newline="")))))'],{encoding:'utf8',maxBuffer:128*1024*1024}));
assert.equal(rows.length,89520);
const a52=rows.filter(r=>String(r.DD).trim().toUpperCase()==='A52');
const derby=a52.filter(r=>Number(r.Latitude)>=52.85&&Number(r.Latitude)<=53.05&&Number(r.Longitude)>=-1.65&&Number(r.Longitude)<=-1.25);
console.log(JSON.stringify({totalRows:rows.length,a52Records:a52.length,derbyBroadBoxRecords:derby.length,derbyRecords:derby.map(r=>({ref:r.BD,lat:r.Latitude,lon:r.Longitude,type:r.RecordType})),limitations:'Broad diagnostic bounding box, not road coverage or field visibility evidence. No taper datum or placement authority.'}));
