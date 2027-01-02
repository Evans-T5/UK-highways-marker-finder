// Diagnostic only. Evidence flags must eventually come from independently verified sources.
export function gpsFallbackGate(e) {
 const fail=reason=>({status:'unconfirmed',reason,signPlacementAllowed:false});
 if(!e || !['confirmed-no-suitable-marker','confirmed-not-visible'].includes(e.markerAvailability)) return fail('marker-first');
 if(e.fallbackConfirmed!==true) return fail('fallback-unconfirmed');
 if(!Number.isFinite(e.latitude)||!Number.isFinite(e.longitude)||e.latitude<49||e.latitude>61||e.longitude< -9||e.longitude>3) return fail('invalid-coordinate');
 if(!Number.isFinite(e.accuracyMetres)||e.accuracyMetres<0) return fail('accuracy-unknown');
 for(const k of ['datumVerified','roadVerified','directionVerified','uniquePathVerified','coverageVerified']) if(e[k]!==true) return fail(k);
 if(e.roadForm==='dual' && e.carriagewayVerified!==true) return fail('carriageway-unconfirmed');
 if(!['single','dual'].includes(e.roadForm)||e.conflict!==false) return fail('road-or-conflict-unconfirmed');
 return {status:'diagnostic-only',source:'gps-fallback',signPlacementAllowed:false};
}
