import {nominalChainage} from './nominal-marker-chainage.mjs';
import {resolveTaperDatum} from './taper-datum-resolver.mjs';
export function markerChainageLookup(rows,road,reference,distance,direction) {
 const fail=reason=>({status:'unconfirmed',reason,signPlacementAllowed:false});
 if(!Array.isArray(rows)||rows.some(r=>!r||typeof r!=='object')) return fail('invalid-data');
 const datum=resolveTaperDatum(rows,road,reference);
 if(datum.status!=='awaiting-confirmation') return fail('datum-'+datum.status);
 const nominal=nominalChainage(datum.reference,distance,direction);
 if(nominal.status!=='nominal-only') return fail(nominal.reason);
 const brackets=[];
 for(const bracket of nominal.brackets) {
  const post=resolveTaperDatum(rows,datum.road,bracket.reference);
  if(post.status!=='awaiting-confirmation') return fail('target-'+post.status);
  if(post.carriagewayHint!==datum.carriagewayHint||post.assetId===null||post.recordType!=='LINKMP') return fail('target-provenance-unconfirmed');
  brackets.push({...bracket,assetId:post.assetId});
 }
 if(datum.assetId===null||datum.recordType!=='LINKMP'||new Set([datum.assetId,...brackets.map(p=>p.assetId)]).size!==brackets.length+1) return fail('datum-or-asset-provenance-unconfirmed');
 return {status:'nominal-records-only',road:datum.road,datum:datum.reference,direction,brackets,signPlacementAllowed:false};
}
