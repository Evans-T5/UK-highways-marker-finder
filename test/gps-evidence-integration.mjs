import {gpsFallbackGate} from './gps-fallback-gate.mjs';
import {positioningMethod} from './positioning-method.mjs';
// A single diagnostic gate, not proof that the supplied evidence is true.
export function gpsEvidence(e) {
 const fail=reason=>({status:'unconfirmed',reason,signPlacementAllowed:false});
 const method=positioningMethod(e);
 if(method.method!=='gps') return fail(method.reason??'marker-first');
 const gate=gpsFallbackGate(e);
 if(gate.status!=='diagnostic-only') return fail(gate.reason);
 if(typeof e.road!=='string'||! /^(?:M[1-9]\d*|A[1-9]\d*(?:\(M\))?)$/.test(e.road)) return fail('road-identity-invalid');
 return {status:'diagnostic-only',method:'gps',road:e.road,roadForm:e.roadForm,signPlacementAllowed:false};
}
