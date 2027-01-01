// Nominal reference arithmetic only. Not a physical distance or placement verification.
export function nominalChainage(reference, upstreamMetres, direction) {
 const fail=reason=>({status:'unconfirmed',reason,signPlacementAllowed:false});
 const m=typeof reference==='string'&&reference.trim().toUpperCase().match(/^P(?:M)?(\d+)\/(\d)([AB])$/);
 if(!m||!Number.isFinite(upstreamMetres)||upstreamMetres<=0||!['increasing','decreasing'].includes(direction)) return fail('invalid-input');
 const datum=Number(m[1])*1000+Number(m[2])*100;
 if(!Number.isSafeInteger(datum)) return fail('invalid-chainage');
 const target=datum+(direction==='increasing'?-1:1)*upstreamMetres;
 if(!Number.isFinite(target)||target<0||target>Number.MAX_SAFE_INTEGER-100) return fail('outside-chainage');
 const lower=Math.floor(target/100)*100, upper=Math.ceil(target/100)*100;
 const ref=n=>'P'+Math.floor(n/1000)+'/'+(n%1000)/100+m[3];
 return {status:'nominal-only',targetChainageMetres:target,brackets:[...new Set([lower,upper])].map(n=>({reference:ref(n),nominalOffsetMetres:target-n})),signPlacementAllowed:false};
}
