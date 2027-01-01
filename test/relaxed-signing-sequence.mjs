import {normaliseSigningDistance} from './signage-distance-normalisation.mjs';
// User-specified trial sequence, not a verified Chapter 8 layout.
export function relaxedSequence(input) {
 const fail=reason=>({status:'unconfirmed',reason,signPlacementAllowed:false});
 if(input?.roadType!=='dualNSL'||input.scheme!=='relaxation'||input.congestion!==false||input.arrangement!=='trial-relaxed-motorway-closure') return fail('outside-trial-scope');
 const signs=['1 mile','800 m','600 m','400 m','200 m'].map(label=>({label,upstreamMetres:normaliseSigningDistance(label).minimumMetres}));
 return {status:'diagnostic-only',source:'user-specified-unverified-sequence',signs,taperMetres:0,signPlacementAllowed:false};
}
