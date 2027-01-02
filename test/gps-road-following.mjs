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
