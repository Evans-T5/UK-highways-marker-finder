import assert from 'node:assert/strict';
import {directionEvidenceGate as gate} from './carriageway-evidence-gate.mjs';
const base={synthetic:true,roadIdentityVerified:true,mainlineVerified:true,uniqueLinkVerified:true,orientationVerified:true,sourceVersionVerified:true,conflict:false,approach:'forward',permittedDirections:['forward'],roadForm:'dual',markerCarriageway:'B',linkCarriageway:'B',carriagewayVerified:true};
assert.equal(gate(base).status,'synthetic-trace-candidate');
assert.equal(gate(base).signPlacementAllowed,false);
for(const patch of [{synthetic:false},{roadIdentityVerified:false},{mainlineVerified:false},{uniqueLinkVerified:false},{orientationVerified:false},{sourceVersionVerified:false},{conflict:true},{conflict:undefined},{approach:'reverse'},{approach:null},{linkCarriageway:'A'},{carriagewayVerified:false},{permittedDirections:['forward','reverse']},{permittedDirections:['forward','unknown']},{roadForm:'unknown'},{roadForm:'single'}]){
 const result=gate({...base,...patch});
 assert.equal(result.status,'unconfirmed',JSON.stringify(patch));
 assert.equal(result.signPlacementAllowed,false);
}
assert.equal(gate({...base,roadForm:'single',approach:'reverse',permittedDirections:['forward','reverse'],approachExplicitlyVerified:true}).status,'synthetic-trace-candidate');
assert.equal(gate(null).status,'unconfirmed');
console.log('Synthetic direction evidence checks passed');
