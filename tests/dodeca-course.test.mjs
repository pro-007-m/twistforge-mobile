import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {lessonsFor} from '../data/dodeca/lessons.mjs';
import {puzzleFor,fragment,rateOptions,checkFormula,save,load,sessionTimes,encodePaint,decodePaint} from '../data/dodeca/state.mjs';
import {applyPolyAlg} from '../data/puzzles/poly-core.mjs';

test('Dodecahedron links and all course entries map to lessons',()=>{
 const catalog=JSON.parse(readFileSync(new URL('../data/catalog.json',import.meta.url)));
 const phases=new Map(catalog.phases.map(p=>[p.id,p]));
 assert.equal(catalog.categories.filter(c=>c.target_phase==='MAIN_DODECA').length,1);
 assert.equal(phases.get('MAIN_OTHER').items[1].target_phase,'MEGAMINX');
 const ids=new Set();
 for(const group of phases.get('MAIN_DODECA').items){
   const phase=phases.get(group.target_phase);
   for(const lesson of phase.items){
     ids.add(lesson.id);
     const l=lessonsFor(phase.dodecaSize).find(x=>x.id===lesson.id);
     assert.equal(l.title,lesson.title);assert.equal(l.summary,lesson.summary);
   }
 }
 assert.equal(ids.size,39);
 for(let n=2;n<=20;n++)for(const entry of lessonsFor(n))assert.ok(ids.has(entry.id));
});

test('User solutions, orbit transfer and practice ranges',()=>{
 for(const n of [2,3,4,5,6,7,19,20]){
   const p=puzzleFor(n),lesson=lessonsFor(n).find(l=>l.group==='method');
   const start=applyPolyAlg(p.solvedState(),p,lesson.setup);
   assert.deepEqual(decodePaint(p,encodePaint(start)),start);
   assert.throws(()=>decodePaint(p,encodePaint(start).slice(1)));
   assert.throws(()=>checkFormula(n,lesson.setup,"A A'"));
   assert.ok(checkFormula(n,lesson.setup,lesson.alg+" A A'").length>0);
   for (const l of lessonsFor(n)){
     const options=[l,...l.variants];
     assert.equal(rateOptions(p,options).length,options.length);
     for(const v of options){
       const moves=p.parseAlg(v.alg);
       const [a,b]=fragment(moves,v.drillRange);
       assert.ok(a>=1&&a<=b&&b<=moves.length,l.id);
     }
   }
 }
});
test('Timing, completion and custom moves share one backup entry, with independent sizes',()=>{
 const memory=new Map();
 globalThis.localStorage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
 try{
   assert.ok(save('done.6.DODECA_BASE-0',true));
   assert.ok(save('time.3.MEGAMINX-0.A B',[10,25]));
   assert.ok(save('own.3.MEGAMINX-0',"A B'"));
   assert.deepEqual(sessionTimes('3.MEGAMINX-0.A B'),[10,25]);
   assert.equal(load('done.7.DODECA_BASE-0',false),false);
   assert.deepEqual([...memory.keys()],['rg2.dodeca.v1']);
 }finally{delete globalThis.localStorage}
});
