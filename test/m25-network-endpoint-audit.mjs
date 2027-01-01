import fs from 'node:fs';
import assert from 'node:assert/strict';
const data=JSON.parse(fs.readFileSync(new URL('./M25_A282_mainline.geojson',import.meta.url),'utf8'));
const starts=new Map();
for(const f of data.features){
 assert.equal(f.geometry.type,'LineString');
 assert.equal(f.properties.oneway,'yes');
 assert.ok(['A','B'].includes(f.properties.carriageway_ref));
 const k=JSON.stringify(f.geometry.coordinates[0]);
 starts.set(k,[...(starts.get(k)||[]),f]);
}
const counts={same:0,roadOrSideChange:0,missing:0,ambiguous:0};
const exceptions=[];
for(const f of data.features){
 const next=starts.get(JSON.stringify(f.geometry.coordinates.at(-1)))||[];
 const category=next.length===0?'missing':next.length>1?'ambiguous':
 next[0].properties.ref===f.properties.ref&&next[0].properties.carriageway_ref===f.properties.carriageway_ref?'same':'roadOrSideChange';
 counts[category]++;
 if(category!=='same')exceptions.push({id:f.id,category,next:next.map(n=>n.id)});
}
assert.deepEqual(counts,{same:180,roadOrSideChange:4,missing:2,ambiguous:1});
console.log(JSON.stringify({sourceTimestamp:data.timestamp,counts,exceptions,connectivityVerified:false,signPlacementAllowed:false},null,2));
