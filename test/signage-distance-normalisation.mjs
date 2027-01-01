// Unit conversion only: no Chapter 8 applicability or placement decision.
export function normaliseSigningDistance(value) {
 const fail=()=>({status:'unconfirmed',signPlacementAllowed:false});
 if(typeof value!=='string') return fail();
 const m=value.trim().match(/^(\d+)(?:[–-](\d+))? (m|mile|miles)$/);
 if(!m) return fail();
 const a=Number(m[1]),b=Number(m[2]??m[1]),factor=m[3]==='m'?1:1609.344;
 if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||a<=0||b<a||!Number.isSafeInteger(Math.ceil(b*factor))) return fail();
 return {status:'conversion-only',minimumMetres:a*factor,maximumMetres:b*factor,sourceText:value,signPlacementAllowed:false};
}
