'use strict';
const assert=require('node:assert/strict');
const data=require('../data/trainer-data.json');
for (const name of ['mainEdge', 'mainCorner', 'dopEdge', 'dopCorner']) {
  const map = data.azbuka[name];
  assert.equal(Object.keys(map).length, 24, `Wrong ${name} mapping size`);
  assert.ok(Object.values(map).every(index => Number.isInteger(index) && index >= 0 && index < 54), `Invalid ${name} identity`);
}
assert.equal(data.azbuka.mainEdge['12'], 3);
assert.equal(data.azbuka.mainCorner['12'], 0);

for (const alphabet of Object.values(data.azbuka.alphabets)) assert.equal(alphabet.length,54);
assert.equal(data.pll.length,21);
assert.equal(new Set(data.pll.map(row=>row.name)).size,21);
assert.ok(data.pll.every(row=>row.russianName));
(async()=>{
 const {rolling,resultValue}=await import('../data/training/clock-core.mjs');
 assert.equal(resultValue({ms:10000,penalty:'+2'}),12000);
 assert.equal(resultValue({ms:10000,penalty:'DNF'}),Infinity);
 assert.equal(rolling([10000,11000,12000,13000,Infinity],5).last,12000);
 assert.equal(rolling([10000,11000,12000,Infinity,Infinity],5).last,Infinity);
 const {listStickers}=await import('../data/blind/core.mjs');
 for(const kind of ['edge','corner']){
   const targets=listStickers(data.azbuka,kind);
   assert.equal(new Set(targets.map(x=>x.target)).size,24);
 }
 console.log('PASS: shared timer, 21 PLL names, 48 distinct 3BLD targets');
})().catch(err=>{console.error(err);process.exitCode=1;});
