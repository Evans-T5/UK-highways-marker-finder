// Method selection only; no operational positioning authority.
export function positioningMethod(e) {
 const fail=reason=>({status:'unconfirmed',reason,signPlacementAllowed:false});
 if(!e||e.conflict!==false) return fail('evidence-conflict-or-unknown');
 if(e.markerAvailability==='usable') {
  if(e.markerDatumVerified!==true) return fail('marker-datum-unverified');
  return {status:'diagnostic-only',method:'marker',signPlacementAllowed:false};
 }
 if(!['confirmed-no-suitable-marker','confirmed-not-visible'].includes(e.markerAvailability)) return fail('marker-availability-unknown');
 if(e.fallbackConfirmed!==true||e.gpsDatumVerified!==true||e.roadVerified!==true||e.directionVerified!==true||e.uniquePathVerified!==true||e.coverageVerified!==true) return fail('gps-evidence-incomplete');
 if(!['single','dual'].includes(e.roadForm)|| (e.roadForm==='dual'&&e.carriagewayVerified!==true)) return fail('road-form-or-carriageway-unverified');
 return {status:'diagnostic-only',method:'gps',signPlacementAllowed:false};
}
