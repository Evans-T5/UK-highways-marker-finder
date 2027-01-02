import {readFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
// Inventory existing offline extracts only; no inference of direction or coverage.
const box=[-1.65,52.85,-1.25,53.05];
const inside=p=>Array.isArray(p)&&p.length>=2&&p[0]>=box[0]&&p[0]<=box[2]&&p[1]>=box[1]&&p[1]<=box[3];
const tagged=v=>typeof v==='string'&&v.split(/[;,]/).some(s=>s.trim().toUpperCase()==='A52');
const report=[];
for(const file of readdirSync('.').filter(f=>f.endsWith('.geojson'))) {
 const data=JSON.parse(readFileSync(file,'utf8'));
 const counts={mainline:0,slip:0,junction:0,other:0,mainlineWithDirection:0};
 for(const f of data.features??[]) {
  const p=f.properties??{},g=f.geometry??{};
  if(!['ref','destination:ref','road','motorway'].some(k=>tagged(p[k]))) continue;
  const pts=g.type==='Point'?[g.coordinates]:g.type==='LineString'?g.coordinates:g.type==='MultiLineString'?g.coordinates.flat():[];
  if(!pts.some(inside)) continue;
  if(g.type==='Point'&&p.highway==='motorway_junction') counts.junction++;
  else if(/_link$/.test(p.highway??'')) counts.slip++;
  else if(tagged(p.ref)&&['trunk','primary','secondary','motorway'].includes(p.highway)&&g.type==='LineString') {
   counts.mainline++;
   if(['yes','no','-1'].includes(p.oneway)) counts.mainlineWithDirection++;
  } else counts.other++;
 }
 if(Object.values(counts).some(Boolean)) report.push({file,...counts});
}
assert.ok(readdirSync('.').filter(f=>f.endsWith('.geojson')).length>0);
console.log(JSON.stringify({box,report,limitations:'Vertex-in-box inventory, not full intersection or coverage audit. Duplicate extracts may repeat features. Tags are not verified direction or topology. No sign locations.'},null,2));
