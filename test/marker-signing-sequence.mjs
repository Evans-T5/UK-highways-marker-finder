import {relaxedSequence} from './relaxed-signing-sequence.mjs';
import {markerChainageLookup} from './marker-chainage-lookup.mjs';
import {positioningMethod} from './positioning-method.mjs';
export function markerSigningSequence(rows,road,reference,direction,input,evidence) {
 const fail=reason=>({status:'unconfirmed',reason,signPlacementAllowed:false});
 if(positioningMethod(evidence).method!=='marker'||evidence.directionVerified!==true||evidence.roadVerified!==true||evidence.carriagewayVerified!==true||evidence.chainageDirection!==direction) return fail('marker-evidence-incomplete');
 return nominalSigningPreview(rows,road,reference,direction,input);
}

// For assumed directions only. Never manufactures a verified evidence object.
export function nominalSigningPreview(rows,road,reference,direction,input) {
 const fail=reason=>({status:'unconfirmed',reason,signPlacementAllowed:false});
 if(typeof road!=='string'||!/^M\d+$/.test(road.trim().toUpperCase())) return fail('outside-motorway-trial');
 const sequence=relaxedSequence(input);
 if(sequence.status!=='diagnostic-only') return fail(sequence.reason);
 const signs=[],assets=new Set(),coordinates=new Set();
 for(const sign of sequence.signs) {
  const result=markerChainageLookup(rows,road,reference,sign.upstreamMetres,direction);
  if(result.status!=='nominal-records-only') return fail(result.reason);
  for(const p of result.brackets) {
   if(assets.has(p.assetId)) return fail('reused-sign-asset');
   assets.add(p.assetId);
   const key=`${p.latitude},${p.longitude}`;
   if(coordinates.has(key)) return fail('coincident-sign-coordinates');
   coordinates.add(key);
  }
  signs.push({...sign,brackets:result.brackets});
 }
 return {status:'nominal-records-only',road,reference,direction,signs,signPlacementAllowed:false};
}
