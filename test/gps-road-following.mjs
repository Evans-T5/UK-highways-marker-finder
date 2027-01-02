import {gpsEvidence} from './gps-evidence-integration.mjs';
import {upstreamChain} from './synthetic-upstream-topology.mjs';
import {upstreamPoint} from './upstream-distance-prototype.mjs';

const fail = reason => ({status:'unconfirmed', reason, signPlacementAllowed:false});
const hasId = value => typeof value === 'string' && value !== '' && value.trim() === value;
const isPoint = p => Array.isArray(p) && p.length === 2 &&
  Number.isFinite(p[0]) && Number.isFinite(p[1]);

// The fixture supplies planar metre offsets from the synthetic fix at [0,0].
// Include all competitors, even slips, crossings and roads with different names.
function matchFix(links, radius) {
  let match;
  const lengths = new Map();
  for (const link of links) {
    const points = link?.vertices;
    if (!Array.isArray(points) || points.length < 2 || !isPoint(points[0]))
      return fail('invalid-geometry');
    let length = 0;
    for (let i = 1; i < points.length; i++) {
      if (!isPoint(points[i])) return fail('invalid-geometry');
      const [x,y] = points[i-1];
      const dx = points[i][0]-x, dy = points[i][1]-y;
      const size = Math.hypot(dx,dy);
      if (!Number.isFinite(length+size) || length+size <= length) return fail('invalid-segment');
      const along = -(x*(dx/size) + y*(dy/size));
      const t = Math.max(0,Math.min(1,along/size));
      const separationMetres = Math.hypot(x+t*dx,y+t*dy);
      if (!Number.isFinite(separationMetres)) return fail('invalid-projection');
      // Rotating a line on the uncertainty boundary can round it just outside
      // the disc. Treat round-off as a possible competitor, never as a match.
      const roundoff = 32*Number.EPSILON*Math.max(Math.abs(x),Math.abs(y),size,radius);
      if (separationMetres <= radius+roundoff) {
        if (match) return fail('ambiguous-fix');
        // Do not clamp to an endpoint or guess across a bend or junction.
        if (along <= radius+roundoff || size-along <= radius+roundoff) return fail('fix-near-boundary');
        match = {id:link.id, datumMetres:length+along, separationMetres};
      }
      length += size;
    }
    lengths.set(link.id,length);
  }
  if (!match) return fail('fix-outside-network');
  if (match.separationMetres > radius) return fail('indeterminate-projection');
  return {...match,lengths};
}

// Conservative planar intersection check: touching and collinear overlap count.
function intersects(a,b,c,d) {
 const orient=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
 const values=[orient(a,b,c),orient(a,b,d),orient(c,d,a),orient(c,d,b)];
 if(values.some(v=>!Number.isFinite(v))) return true;
 const scale=Math.max(1,...[a,b,c,d].flat().map(Math.abs));
 const eps=64*Number.EPSILON*scale*scale;
 const sign=v=>Math.abs(v)<=eps?0:Math.sign(v);
 const [u,v,w,z]=values.map(sign);
 const pad=64*Number.EPSILON*scale;
 const overlap=i=>Math.max(Math.min(a[i],b[i]),Math.min(c[i],d[i]))<=Math.min(Math.max(a[i],b[i]),Math.max(c[i],d[i]))+pad;
 return overlap(0)&&overlap(1)&&u*v<=0&&w*z<=0;
}

// GPS has no marker suffix to supply. Require an independently confirmed
// carriageway instead of inventing a marker for the marker direction gate.
function verifiedDirection(link, evidence) {
  const directions = link.permittedDirections;
  if (link.road !== evidence.road ||
      link.roadForm !== evidence.roadForm || link.carriageway !== evidence.carriageway ||
      link.orientationVerified !== true || link.sourceTravelDirection !== evidence.approach ||
      !Array.isArray(directions) || directions.length > 2 || !directions.includes(evidence.approach) ||
      new Set(directions).size !== directions.length ||
      !Array.from(directions).every(d => ['forward','reverse'].includes(d))) return false;
  return evidence.roadForm === 'single'
    ? evidence.carriageway === 'single' && evidence.approachExplicitlyVerified === true
    : ['A','B'].includes(evidence.carriageway) && directions.length === 1;
}

// Synthetic, already travel-oriented fixtures only. No map coordinates or
// authorisation. Evidence flags here model independent checks, never derive them.
export function gpsRoadTrace(evidence, network, offsetMetres) {
  const gate = gpsEvidence(evidence);
  if (gate.status !== 'diagnostic-only') return gate;
  if (evidence.synthetic !== true || network?.synthetic !== true) return fail('synthetic-only');
  for (const key of ['sourceVersionVerified','roadIdentityVerified','mainlineVerified',
                     'uniqueLinkVerified','orientationVerified','linkConfirmed']) {
    if (evidence[key] !== true) return fail(key);
  }
  if (!hasId(evidence.sourceVersion) || network.sourceVersion !== evidence.sourceVersion ||
      network.latitude !== evidence.latitude || network.longitude !== evidence.longitude ||
      !hasId(evidence.linkId) || !['forward','reverse'].includes(evidence.approach))
    return fail('fixture-mismatch');
  if (!Number.isFinite(offsetMetres) || offsetMetres < 0) return fail('invalid-distance');
  if (!Number.isFinite(network.alignmentErrorMetres) || network.alignmentErrorMetres < 0)
    return fail('alignment-unknown');
  const radius = evidence.accuracyMetres + network.alignmentErrorMetres;
  if (!Number.isFinite(radius)) return fail('alignment-unknown');
  const {links} = network;
  if (!Array.isArray(links) || !links.length) return fail('invalid-network');
  for (const link of links) {
    if (link?.synthetic !== true || link.sourceVersion !== network.sourceVersion ||
        ![link.id,link.from,link.to].every(hasId))
      return fail('invalid-network');
  }
  const match = matchFix(links,radius);
  if (match.status === 'unconfirmed') return match;
  if (match.id !== evidence.linkId) return fail('confirmed-link-mismatch');
  const route = upstreamChain(links,match.id);
  if (route.status !== 'synthetic-boundary') return fail(route.reason);
  const byId = new Map(links.map(link => [link.id,link]));
  let downstream;
  for (const id of route.chain) {
    const link = byId.get(id);
    if (!verifiedDirection(link,evidence)) return fail('link-evidence-mismatch');
    if (downstream) {
      if (!link.vertices.at(-1).every((v,i) => v === downstream.vertices[0][i]))
        return fail('geometry-gap');
      if (!Number.isInteger(link.endGrade) || link.endGrade !== downstream.startGrade ||
          downstream.transitionVerified !== true) return fail('unverified-transition');
      if (links.some(other => other.from === downstream.from && other !== downstream))
        return fail('ambiguous-exit');
    }
    downstream = link;
  }

  // Check the entire candidate corridor, not merely competitors near the fix.
  // No grade-separated exception is inferred from endpoint grade metadata.
  const corridor=route.chain.slice().reverse().flatMap(id=>{
    const vertices=byId.get(id).vertices;
    return vertices.slice(1).map((p,i)=>({id,a:vertices[i],b:p}));
  });
  for(let i=0;i<corridor.length;i++) {
    const p=corridor[i];
    // Adjacent segments may share their endpoint, but must not reverse
    // back along the same line (overlap hidden by the adjacency exception).
    if(i+1<corridor.length) {
      const q=corridor[i+1];
      const u=[p.a[0]-p.b[0],p.a[1]-p.b[1]];
      const v=[q.b[0]-q.a[0],q.b[1]-q.a[1]];
      const cross=u[0]*v[1]-u[1]*v[0],dot=u[0]*v[0]+u[1]*v[1];
      const tolerance=64*Number.EPSILON*Math.hypot(...u)*Math.hypot(...v);
      if(!Number.isFinite(cross)||!Number.isFinite(dot)||!Number.isFinite(tolerance)||
         (Math.abs(cross)<=tolerance&&dot>0)) return fail('corridor-backtracking');
    }
    for(let j=i+2;j<corridor.length;j++) {
      const q=corridor[j];
      if(intersects(p.a,p.b,q.a,q.b)) return fail('corridor-self-crossing');
    }
    for(const other of links) {
      if(route.chain.includes(other.id)) continue;
      for(let j=1;j<other.vertices.length;j++)
        if(intersects(p.a,p.b,other.vertices[j-1],other.vertices[j])) return fail('corridor-crossing');
    }
  }
  let remaining = offsetMetres;
  for (const id of route.chain) {
    const available = id === match.id ? match.datumMetres : match.lengths.get(id);
    if (remaining > available) {
      remaining -= available;
      continue;
    }
    const target = upstreamPoint(byId.get(id).vertices,available,remaining);
    if (target.status !== 'synthetic-only') return fail(target.reason);
    return {
      status:'synthetic-only', signPlacementAllowed:false, source:'synthetic-gps-fallback',
      road:gate.road, roadForm:gate.roadForm, carriageway:evidence.carriageway,
      approach:evidence.approach, sourceVersion:evidence.sourceVersion,
      datum:{latitude:evidence.latitude, longitude:evidence.longitude,
        accuracyMetres:evidence.accuracyMetres, alignmentErrorMetres:network.alignmentErrorMetres,
        linkId:match.id, metresAlongLink:match.datumMetres, separationMetres:match.separationMetres},
      offsetMetres, targetLinkId:id, traversedLinks:route.chain.slice(0,route.chain.indexOf(id)+1),
      point:target.point
    };
  }
  return fail('outside-path');
}
