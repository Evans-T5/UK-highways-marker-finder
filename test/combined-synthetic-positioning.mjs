import {upstreamChain} from './synthetic-upstream-topology.mjs';
import {upstreamPoint} from './upstream-distance-prototype.mjs';
// Synthetic planar metres only. No geographic association or placement permission.
export function syntheticPosition(links, datumId, datumMetres, offsetMetres) {
  const fail=reason=>({status:'unconfirmed',reason,signPlacementAllowed:false});
  const chain=upstreamChain(links,datumId);
  if(chain.status!=='synthetic-boundary') return fail(chain.reason);
  const byId=new Map(links.map(l=>[l.id,l]));
  const vertices=[];
  let upstreamLength=0, datumLength=0;
  for(const id of [...chain.chain].reverse()) {
    const points=byId.get(id).vertices;
    if(!Array.isArray(points)||points.length<2||points.some(p=>!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite))) return fail('invalid-geometry');
    let length=0;
    for(let i=1;i<points.length;i++){
      const d=Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]);
      if(!Number.isFinite(d)||d<=0) return fail('invalid-segment');
      length+=d;
    }
    if(vertices.length && !vertices.at(-1).every((v,i)=>v===points[0][i])) return fail('geometry-gap');
    vertices.push(...(vertices.length?points.slice(1):points));
    if(id===datumId) datumLength=length; else upstreamLength+=length;
  }
  if(!Number.isFinite(datumMetres)||datumMetres<0||datumMetres>datumLength) return fail('invalid-datum-distance');
  return upstreamPoint(vertices,upstreamLength+datumMetres,offsetMetres);
}
