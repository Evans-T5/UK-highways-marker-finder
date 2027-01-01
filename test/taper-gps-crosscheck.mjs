// Diagnostic separation only; no snapping, direction inference or placement permission.
export function compareTaperGps(datum, gps) {
  const fail = reason => ({status:'unconfirmed',reason,signPlacementAllowed:false});
  if (datum?.status !== 'awaiting-confirmation' || datum.source !== 'gazetteer') return fail('marker-datum-required');
  const valid = p => p && Number.isFinite(p.latitude) && Number.isFinite(p.longitude) &&
    p.latitude >= 49 && p.latitude <= 61 && p.longitude >= -9 && p.longitude <= 3;
  if (!valid(datum) || !valid(gps)) return fail('invalid-coordinate');
  const rad = Math.PI/180;
  const a = Math.sin((gps.latitude-datum.latitude)*rad/2)**2 +
    Math.cos(datum.latitude*rad)*Math.cos(gps.latitude*rad)*Math.sin((gps.longitude-datum.longitude)*rad/2)**2;
  const separationMetres = 6371000*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,a))));
  const accuracyMetres = Number.isFinite(gps.accuracyMetres) && gps.accuracyMetres >= 0 ? gps.accuracyMetres : null;
  return {status:'comparison-only',separationMetres,accuracyMetres,
    markerLatitude:datum.latitude,markerLongitude:datum.longitude,
    directionConfirmed:false,signPlacementAllowed:false};
}
