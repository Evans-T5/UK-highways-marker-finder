// Experimental datum resolver. No routing or sign placement.
export function resolveTaperDatum(rows, road, reference) {
  const normRoad = v => String(v ?? '').trim().toUpperCase();
  const normRef = v => String(v ?? '').trim().toUpperCase().replace(/^PM\s*/, 'P');
  const targetRoad = normRoad(road), targetRef = normRef(reference);
  if (!targetRoad || !/^P\d+\/\d+[AB]?$/.test(targetRef))
    return { status: 'invalid-input' };
  if (!Array.isArray(rows) || !rows.length) return { status: 'data-unavailable' };
  const matches = rows.filter(row => normRoad(row.DD) === targetRoad &&
    normRef(row.BD || row.UserFormat) === targetRef);
  if (!matches.length) return { status: 'not-found' };
  if (matches.length !== 1 && !(String(matches[0].OA ?? '').trim() &&
      matches.every(row => JSON.stringify(row) === JSON.stringify(matches[0]))))
    return { status: 'ambiguous', count: matches.length };
  const row = matches[0];
  const coordinate = v => typeof v === 'number' || (typeof v === 'string' && v.trim()) ? Number(v) : NaN;
  const lat = coordinate(row.Latitude), lon = coordinate(row.Longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < 49 || lat > 61 || lon < -9 || lon > 3)
    return { status: 'invalid-coordinate' };
  return { status: 'awaiting-confirmation', source: 'gazetteer', road: targetRoad,
    reference: targetRef, latitude: lat, longitude: lon,
    duplicateCopies: matches.length - 1,
    assetId: String(row.OA ?? '').trim() || null,
    locationType: String(row.LocationType ?? '').trim() || null,
    recordType: String(row.RecordType ?? '').trim() || null,
    carriagewayHint: targetRef.match(/[AB]$/)?.[0] ?? null,
    directionConfirmed: false, signPlacementAllowed: false };
}
