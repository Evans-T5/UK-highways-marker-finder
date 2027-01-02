// Offline geometry audit. No GPS evidence, selected carriageway or sign outputs.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const source = JSON.parse(readFileSync(new URL('./M25_A282_mainline.geojson',import.meta.url),'utf8'));
const radians = Math.PI/180;
const earth = 6371000;
function metres([x,y],[u,v]) {
  const h = Math.sin((v-y)*radians/2)**2 +
    Math.cos(y*radians)*Math.cos(v*radians)*Math.sin((u-x)*radians/2)**2;
  return 2*earth*Math.asin(Math.min(1,Math.sqrt(h)));
}

const starts = new Map(), ends = new Map();
const segments = [];
function add(map,key,way) {
  if (!map.has(key)) map.set(key,[]);
  map.get(key).push(way);
}
const ways = source.features.map(({id,properties,geometry}) => {
  const {ref,carriageway_ref:side,oneway} = properties;
  assert.ok(['M25','A282'].includes(ref) && ['A','B'].includes(side));
  assert.equal(oneway,'yes');
  assert.equal(geometry.type,'LineString');
  const points = geometry.coordinates;
  assert.ok(points.length >= 2 && points.every(p => p.length === 2 && p.every(Number.isFinite)));
  const start = JSON.stringify(points[0]), end = JSON.stringify(points.at(-1));
  const way = {id,ref,side,start,end,points,length:0};
  add(starts,start,way);
  add(ends,end,way);
  for (let i=1; i<points.length; i++) {
    const a = points[i-1], b = points[i], length = metres(a,b);
    assert.ok(length > 0);
    segments.push({way,a,b,prior:way.length});
    way.length += length;
  }
  return way;
});
assert.equal(new Set(ways.map(w => w.id)).size,ways.length);
const main = ways.filter(w => w.ref === 'M25');
const probes = segments.filter(s => s.way.ref === 'M25');

// Exact coordinate adjacency is only a hypothesis. Stop at every discontinuity,
// ambiguous split or join, and at either a road or carriageway label change.
function previous(way) {
  const incoming = ends.get(way.start) ?? [];
  if (!incoming.length) return {stop:'missing'};
  if (incoming.length !== 1 || starts.get(way.start).length !== 1) return {stop:'ambiguous'};
  const [next] = incoming;
  if (way.ref !== next.ref || way.side !== next.side) return {stop:'changed'};
  return {next};
}
const continuity = {same:0,missing:0,ambiguous:0,changed:0};
for (const way of main) continuity[previous(way).stop ?? 'same']++;

// Compare each complete backwards run with direct separation to its first
// available vertex. There is no interpolation of a sign or target coordinate.
function upstream(probe,fix) {
  let way = probe.way, length = probe.prior + metres(probe.a,fix);
  const seen = new Set([way]);
  while (true) {
    const {stop,next} = previous(way);
    if (stop) return {stop,length,chord:metres(fix,way.points[0]),count:seen.size};
    assert.ok(!seen.has(next),'Unexpected upstream cycle, review fixture');
    seen.add(next);
    length += next.length;
    way = next;
  }
}

// Local tangent-plane approximation near the fix, used only to count
// competing segments. Search the whole file before considering road labels.
function separation([x,y],{a,b}) {
  const north = earth*radians, east = north*Math.cos(y*radians);
  const ax = (a[0]-x)*east, ay = (a[1]-y)*north;
  const dx = (b[0]-a[0])*east, dy = (b[1]-a[1])*north;
  const t = Math.max(0,Math.min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy)));
  return Math.hypot(ax+t*dx,ay+t*dy);
}

const sweep = [1,5,10,20,50].map(radiusMetres => ({
  radiusMetres,isolated:0,rejected:0,otherSegment:0,oppositeSide:0,otherRoad:0
}));
const stops = {missing:0,changed:0,ambiguous:0};
let acrossWays = 0, largestShortfall = 0, shorterByOneMetre = 0;
for (const probe of probes) {
  const fix = probe.a.map((v,i) => (v+probe.b[i])/2);
  const run = upstream(probe,fix);
  stops[run.stop]++;
  if (run.count > 1) acrossWays++;
  const shortfall = run.length-run.chord;
  assert.ok(shortfall >= -1e-6);
  largestShortfall = Math.max(shortfall,largestShortfall);
  if (shortfall >= 1) shorterByOneMetre++;

  assert.ok(separation(fix,probe) < 1e-6);
  let competitor = Infinity, opposite = Infinity, otherRoad = Infinity;
  for (const segment of segments) {
    if (segment === probe) continue;
    const distance = separation(fix,segment);
    competitor = Math.min(competitor,distance);
    if (segment.way.ref !== probe.way.ref) otherRoad = Math.min(otherRoad,distance);
    else if (segment.way.side !== probe.way.side) opposite = Math.min(opposite,distance);
  }
  const boundary = Math.min(metres(fix,probe.a),metres(fix,probe.b));
  for (const row of sweep) {
    const radius = row.radiusMetres;
    if (competitor <= radius) row.otherSegment++;
    if (opposite <= radius) row.oppositeSide++;
    if (otherRoad <= radius) row.otherRoad++;
    if (competitor <= radius || boundary <= radius) row.rejected++;
    else row.isolated++;
  }
}

// Baseline for this extract. Review source updates before changing the counts.
assert.equal(source.timestamp,'2026-11-25T00:19:58Z');
assert.deepEqual([ways.length,segments.length,main.length,probes.length],[187,1075,84,778]);
assert.deepEqual(continuity,{same:80,missing:2,ambiguous:0,changed:2});
assert.deepEqual(stops,{missing:389,changed:389,ambiguous:0});
assert.deepEqual([acrossWays,shorterByOneMetre,Math.round(largestShortfall)],[670,715,526]);
for (const row of sweep) assert.equal(row.isolated+row.rejected,probes.length);
assert.deepEqual(sweep.map(r => [r.radiusMetres,r.rejected,r.otherSegment,r.oppositeSide,r.otherRoad]),[
  [1,0,0,0,0], [5,2,2,0,0], [10,11,11,0,0], [20,717,717,691,25], [50,778,778,751,28]
]);

const report = {
  sourceTimestamp:source.timestamp, attribution:source.copyright,
  ways:ways.length, segments:segments.length, m25Ways:main.length, midpointProbes:probes.length,
  upstreamEndpoints:continuity, runStops:stops, acrossWays, chordsShorterByAtLeastOneMetre:shorterByOneMetre,
  largestChordShortfallMetres:Math.round(largestShortfall), sweep,
  limitations:[
    'Synthetic M25 segment midpoints only. Source coordinates and one-way tags cannot verify connectivity, grade, orientation or turns.',
    'All M25 and A282 segments compete. The mainline extract omits potential competitors. Isolation gives no route confirmation.',
    'Illustrative radii only. Rejection includes nearby segment ends. Competitor categories overlap.',
    'Runs overlap and end at the first source boundary or label change. Chord comparisons are diagnostic only.'
  ],
  signPlacementAllowed:false
};
console.log(JSON.stringify(report,null,2));
