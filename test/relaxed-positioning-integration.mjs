import {relaxedSequence} from './relaxed-signing-sequence.mjs';
import {evidenceBoundPosition} from './combined-synthetic-positioning.mjs';
export function relaxedPositions(input,links,datumId,datumMetres,evidence) {
 const fail=reason=>({status:'unconfirmed',reason,signPlacementAllowed:false});
 const sequence=relaxedSequence(input);
 if(sequence.status!=='diagnostic-only') return fail(sequence.reason);
 if(evidence?.roadForm!=='dual'||!/^M\d+$/.test(evidence?.road??'')) return fail('outside-motorway-trial');
 const positions=[];
 for(const sign of sequence.signs) {
  const result=evidenceBoundPosition(links,datumId,datumMetres,sign.upstreamMetres,evidence);
  if(result.status!=='synthetic-only') return fail(result.reason);
  positions.push({...sign,point:result.point});
 }
 return {status:'synthetic-only',positions,road:evidence.road,carriageway:evidence.markerCarriageway,signPlacementAllowed:false};
}
