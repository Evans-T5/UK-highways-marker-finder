import assert from 'node:assert/strict';
import {normaliseSigningDistance as convert} from './signage-distance-normalisation.mjs';
for(const [input,min,max] of [['20–45 m',20,45],['45–110 m',45,110],['275–450 m',275,450],['300 m',300,300],['800 m',800,800],['1 mile',1609.344,1609.344],['2 miles',3218.688,3218.688],['3 miles',4828.032,4828.032]]) {
 const result=convert(input);
 assert.equal(result.status,'conversion-only');
 assert.ok(Math.abs(result.minimumMetres-min)<1e-9);
 assert.ok(Math.abs(result.maximumMetres-max)<1e-9);
 assert.equal(result.signPlacementAllowed,false);
}
for(const input of [null,'','0 m','-1 m','45–20 m','1 km','1,000 m','unknown','Infinity m']) assert.equal(convert(input).status,'unconfirmed');
console.log('Signing distance conversion checks passed');
