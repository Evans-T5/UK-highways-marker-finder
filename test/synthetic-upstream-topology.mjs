// Synthetic directed links only, already oriented in permitted travel direction.
// No geographic matching or operational placement.
export function upstreamChain(links, datumId) {
  const fail = reason => ({status:'unconfirmed',reason,signPlacementAllowed:false});
  if (!Array.isArray(links) || !links.length || links.some(l=>!l || l.synthetic!==true ||
      !['id','from','to','road','carriageway'].every(k=>typeof l[k]==='string' && l[k].trim()) ||
      l.from===l.to || typeof l.mainline!=='boolean')) return fail('invalid-network');
  if (new Set(links.map(l=>l.id)).size!==links.length) return fail('duplicate-link');
  let current=links.find(l=>l.id===datumId);
  if (!current?.mainline) return fail('invalid-datum-link');
  const chain=[current.id], seen=new Set(chain);
  while (true) {
    const incoming=links.filter(l=>l.to===current.from);
    if (!incoming.length) return {status:'synthetic-boundary',chain,signPlacementAllowed:false};
    // Reject competing incoming links, including slips, until transition evidence exists.
    if (incoming.length!==1) return fail('ambiguous-transition');
    const next=incoming[0];
    if (!next.mainline || next.road!==current.road || next.carriageway!==current.carriageway)
      return fail('unverified-transition');
    if (seen.has(next.id)) return fail('cycle');
    chain.push(next.id); seen.add(next.id); current=next;
  }
}
