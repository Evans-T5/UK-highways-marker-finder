import assert from 'node:assert/strict';
import {gpsRoadTrace} from './gps-road-following.mjs';

// Fictional coordinates and lengths. The road label asserts no actual road form.
const frame = {synthetic:true, latitude:52, longitude:-1, sourceVersion:'fixture-1'};
const road = {road:'A52', roadForm:'single', carriageway:'single'};
const evidence = {
  ...frame, ...road, linkId:'datum', approach:'forward', accuracyMetres:4,
  markerAvailability:'confirmed-no-suitable-marker', fallbackConfirmed:true,
  gpsDatumVerified:true, datumVerified:true, roadVerified:true, directionVerified:true,
  uniquePathVerified:true, coverageVerified:true, conflict:false,
  sourceVersionVerified:true, roadIdentityVerified:true, mainlineVerified:true,
  uniqueLinkVerified:true, orientationVerified:true, linkConfirmed:true,
  approachExplicitlyVerified:true
};
const link = (id,from,to,vertices) => ({
  id, from, to, vertices, ...road, synthetic:true, mainline:true,
  sourceVersion:frame.sourceVersion, sourceTravelDirection:'forward',
  permittedDirections:['forward','reverse'], orientationVerified:true,
  startGrade:0, endGrade:0, transitionVerified:true
});
const a = link('first','n1','n2',[[-150,-98],[-50,-98]]);
const b = link('bend','n2','n3',[[-50,-98],[-50,-48],[-50,2]]);
const c = link('datum','n3','n4',[[-50,2],[50,2]]);
const network = {...frame, alignmentErrorMetres:1, links:[c,a,b]};
const run = (e={},n={},offset=175) => gpsRoadTrace({...evidence,...e},{...network,...n},offset);
function reject(result, reason) {
  assert.equal(result.status,'unconfirmed',JSON.stringify(result));
  assert.equal(result.signPlacementAllowed,false);
  if (reason) assert.equal(result.reason,reason);
  assert.ok(!('point' in result || 'datum' in result));
}
function check(result,id,point) {
  assert.equal(result.status,'synthetic-only');
  assert.equal(result.source,'synthetic-gps-fallback');
  assert.equal(result.signPlacementAllowed,false);
  assert.equal(result.targetLinkId,id);
  assert.deepEqual(result.point,point);
}

for (const [offset,id,point] of [
  [0,'datum',[0,2]], [25,'datum',[-25,2]], [50,'datum',[-50,2]],
  [100,'bend',[-50,-48]], [125,'bend',[-50,-73]], [150,'bend',[-50,-98]],
  [175,'first',[-75,-98]], [250,'first',[-150,-98]]
]) {
  const result = run({}, {}, offset);
  check(result,id,point);
  assert.equal(result.offsetMetres,offset);
  assert.equal(result.sourceVersion,frame.sourceVersion);
  const chain = ['datum','bend','first'];
  assert.deepEqual(result.traversedLinks,chain.slice(0,chain.indexOf(id)+1));
  assert.deepEqual(result.datum,{latitude:52, longitude:-1, accuracyMetres:4,
    alignmentErrorMetres:1, linkId:'datum', metresAlongLink:50, separationMetres:2});
}
check(run({markerAvailability:'confirmed-not-visible'}),'first',[-75,-98]);
reject(run({}, {}, 251),'outside-path');
for (const offset of [-1, Infinity, NaN, '5', null]) reject(run({}, {}, offset),'invalid-distance');
reject(gpsRoadTrace(null,null,0));
reject(gpsRoadTrace(evidence,null,0));
for (const markerAvailability of ['usable','unknown','ambiguous','data-unavailable',null]) {
  reject(run({markerAvailability,markerDatumVerified:true}));
  reject(run({markerAvailability,markerDatumVerified:false}));
}
for (const [key,value] of Object.entries(evidence)) {
  if (value === true) reject(run({[key]:false}));
  reject(run({[key]:undefined}));
}
for (const patch of [{road:'A53'}, {conflict:true}, {linkId:'first'}, {approach:'reverse'},
  {latitude:53}, {longitude:0}, {accuracyMetres:NaN}, {accuracyMetres:Number.MAX_VALUE},
  {sourceVersion:'stale'}, {carriageway:'B'}]) reject(run(patch));
for (const alignmentErrorMetres of [-1,undefined,NaN,Infinity,'5',1n]) reject(run({}, {alignmentErrorMetres}));
reject(run({accuracyMetres:0},{alignmentErrorMetres:0}),'fix-outside-network');
reject(run({}, {synthetic:false}));
reject(run({}, {sourceVersion:'stale'}));

// Reverse travel on an explicitly re-oriented two-way fixture.
const opposite = {...c,from:'n4',to:'n3',vertices:[[50,2],[-50,2]],sourceTravelDirection:'reverse'};
check(run({approach:'reverse'},{links:[opposite]},25),'datum',[25,2]);
reject(run({approach:'reverse'},{links:[{...opposite,permittedDirections:['forward']}]},25));
// Rotating the geometry through a 3-4-5 triangle preserves every along-road
// distance, including exact vertex and link boundaries.
const rotate = ([x,y]) => [(3*x-4*y)/5,(4*x+3*y)/5];
const rotated = network.links.map(l => ({...l,vertices:l.vertices.map(rotate)}));
for (let offset = 0; offset <= 250; offset++) {
  const original = run({}, {}, offset);
  const transformed = run({}, {links:rotated}, offset);
  assert.equal(transformed.status,'synthetic-only');
  assert.equal(transformed.signPlacementAllowed,false);
  const expected = rotate(original.point);
  assert.ok(transformed.point.every((v,i) => Math.abs(v-expected[i]) < 1e-10));
}
const dual = {roadForm:'dual',carriageway:'B'};
const divided = network.links.map(l => ({...l,...dual,permittedDirections:['forward']}));
const confirmed = {...dual,carriagewayVerified:true, approachExplicitlyVerified:undefined};
check(run(confirmed,{links:divided}),'first',[-75,-98]);
for (const patch of [{carriageway:'A'},{carriagewayVerified:undefined},{carriageway:'single'}])
  reject(run({...confirmed,...patch},{links:divided}));
reject(run(confirmed,{links:[{...divided[0],permittedDirections:['forward','reverse']}]},0));

// Include the uncertainty boundary and all identities before selecting a road.
const parallel = link('other','x','y',[[-50,5],[50,5]]);
for (let degrees = 0; degrees < 360; degrees++) {
  const angle = degrees*Math.PI/180;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const turn = ([x,y]) => [cos*x-sin*y,sin*x+cos*y];
  const links = [...network.links,parallel].map(l => ({...l,vertices:l.vertices.map(turn)}));
  reject(run({}, {links}),'ambiguous-fix');
  reject(run({}, {links:links.reverse()}),'ambiguous-fix');
}
reject(run({}, {links:[{...c,vertices:[[-50,5+1e-14],[50,5+1e-14]]}]},0),'indeterminate-projection');
for (const patch of [{},{road:'M1'},{mainline:false},{vertices:[[0,-50],[0,50]]},
                     {vertices:[[-50,0],[50,0]]}]) {
  for (const links of [[a,b,c,{...parallel,...patch}],[{...parallel,...patch},c,b,a]])
    reject(run({}, {links}),'ambiguous-fix');
}
reject(run(confirmed,{links:[...divided,{...parallel,...dual,carriageway:'A'}]}),'ambiguous-fix');
check(run({}, {links:[a,b,c,{...parallel,vertices:[[-50,6],[50,6]]}]}),'first',[-75,-98]);
reject(run({}, {links:[{...c,vertices:[[-5,2],[50,2]]}]},0),'fix-near-boundary');
reject(run({}, {links:[{...c,vertices:[[-50,2],[50,2],[50,-2],[-50,-2]]}]},0),'ambiguous-fix');
reject(run({}, {links:[{...c,vertices:[[-50,20],[50,20]]},parallel]},0),'confirmed-link-mismatch');
reject(run({}, {links:[a,b,c,{...parallel,to:'n3',vertices:[[-70,20],[-50,2]]}]}),'ambiguous-transition');
reject(run({}, {links:[a,b,c,{...parallel,from:'n3',vertices:[[-50,2],[-70,20]]}]}),'ambiguous-exit');
reject(run({}, {links:[a,b,c,{...parallel,from:'n4',to:'n1',vertices:[[50,2],[50,20]]}]}),'cycle');
reject(run({}, {links:[a,b,c,a]}),'duplicate-link');
for (const patch of [
  {mainline:false},{road:'A50'},{roadForm:'dual'},{carriageway:'A'},{sourceVersion:'old'},
  {sourceTravelDirection:'reverse'},{orientationVerified:false},{permittedDirections:[]},
  {permittedDirections:['forward','forward']},{from:' n2'},{to:'n3 '},
  {permittedDirections:['forward',,'reverse']},{endGrade:1},{startGrade:undefined},
  {transitionVerified:false},{synthetic:false},{vertices:[[-50,-98],[-50,3]]}
]) reject(run({}, {links:[a,{...b,...patch},c]}));
for (const links of [null,[],[a,,c],[null,c]]) reject(run({}, {links}));
for (const vertices of [null,[],[[1,2]],[[1,1],[1,1]],[[1,2],,[3,4]],[[1,2],[3,]],
  [[1,2],[NaN,3]],[[1,2],[Infinity,3]],[[1,2],[3,'2']],[[1,2],[-Number.MAX_VALUE,Number.MAX_VALUE]]])
  reject(run({}, {links:[a,b,c,{...parallel,vertices}]}));

console.log('Synthetic GPS road-following checks passed');

// A crossing far from the GPS fix must not silently pass.
reject(run({}, {links:[a,b,c,link('cross','x','y',[[-100,-120],[-100,-80]])]}),'corridor-crossing');
reject(run({}, {links:[a,b,c,link('touch','x','y',[[-100,-120],[-100,-98]])]}),'corridor-crossing');
reject(run({}, {links:[a,b,c,link('overlap','x','y',[[-120,-98],[-80,-98]])]}),'corridor-crossing');

// Adjacent reversal is not an ordinary shared endpoint.
reject(run({}, {links:[a,b,{...c,vertices:[[-50,2],[50,2],[25,2]]}]}),'corridor-backtracking');
// Nonadjacent segments crossing on the same link.
reject(run({}, {links:[a,b,{...c,vertices:[[-50,2],[50,2],[50,30],[25,-10]]}]}),'corridor-self-crossing');
