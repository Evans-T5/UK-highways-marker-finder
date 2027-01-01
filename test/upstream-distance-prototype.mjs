// Synthetic planar geometry only. Not a geographic route engine.
// Vertices ordered upstream to downstream, in metres, on one preselected path.
export function upstreamPoint(vertices, datumMetres, offsetMetres) {
  const fail = reason => ({status:'unconfirmed', reason, signPlacementAllowed:false});
  if (!Array.isArray(vertices) || vertices.length < 2 ||
      vertices.some(p => !Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite)))
    return fail('invalid-geometry');
  if (!Number.isFinite(datumMetres) || !Number.isFinite(offsetMetres) ||
      datumMetres < 0 || offsetMetres < 0) return fail('invalid-distance');
  const lengths = [0];
  for (let i=1;i<vertices.length;i++) {
    const d=Math.hypot(vertices[i][0]-vertices[i-1][0],vertices[i][1]-vertices[i-1][1]);
    if (!Number.isFinite(d) || d<=0) return fail('invalid-segment');
    lengths.push(lengths[i-1]+d);
  }
  const total=lengths.at(-1), target=datumMetres-offsetMetres;
  if (!Number.isFinite(total) || datumMetres>total || target<0) return fail('outside-path');
  for (let i=1;i<lengths.length;i++) {
    if (target<=lengths[i]) {
      const t=(target-lengths[i-1])/(lengths[i]-lengths[i-1]);
      return {status:'synthetic-only', point:vertices[i-1].map((v,j)=>v+t*(vertices[i][j]-v)),
        distanceAlongPath:target, signPlacementAllowed:false};
    }
  }
  return fail('outside-path');
}
