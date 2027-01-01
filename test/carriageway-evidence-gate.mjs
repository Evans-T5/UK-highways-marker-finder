// Synthetic evidence contract only. Flags must eventually be derived from verified sources.
export function directionEvidenceGate(e) {
  const fail = reason => ({status:'unconfirmed',reason,signPlacementAllowed:false});
  if (!e || e.synthetic !== true) return fail('synthetic-only');
  for (const key of ['roadIdentityVerified','mainlineVerified','uniqueLinkVerified','orientationVerified','sourceVersionVerified']) {
    if (e[key] !== true) return fail(key);
  }
  if (e.conflict !== false) return fail('conflicting-or-unknown-evidence');
  if (!['forward','reverse'].includes(e.approach)) return fail('approach-unconfirmed');
  if (!Array.isArray(e.permittedDirections) || !e.permittedDirections.length ||
      e.permittedDirections.some(d=>!['forward','reverse'].includes(d)) ||
      !e.permittedDirections.includes(e.approach)) return fail('direction-not-permitted');
  if (e.roadForm === 'dual') {
    if (!['A','B'].includes(e.markerCarriageway) || e.markerCarriageway !== e.linkCarriageway ||
        e.carriagewayVerified !== true || new Set(e.permittedDirections).size !== 1) return fail('carriageway-unconfirmed');
  } else if (e.roadForm === 'single') {
    if (e.approachExplicitlyVerified !== true) return fail('approach-unconfirmed');
  } else return fail('road-form-unconfirmed');
  return {status:'synthetic-trace-candidate',approach:e.approach,signPlacementAllowed:false};
}
