import test from 'node:test';
import assert from 'node:assert/strict';
import {solved,apply,ids,moves,isSolved,domino} from '../data/mods/engine.mjs';
import {plan,solve} from '../data/mods/solve.mjs';
import {example} from '../data/mods/walkthrough.mjs';
import {lessons} from '../data/mods/lessons.mjs';
let seed=773;
function generate(id){
 const ts=moves(id);
 return Array.from({length:21},()=>ts[(seed=(Math.imul(seed,1664525)+1013904223)>>>0)%ts.length]);
}
function verify(start,result){
 const ts=result.stages.flatMap(g=>g.moves);
 assert.equal(result.total,ts.length);
 assert.ok(isSolved(apply(start,ts)),start.id+' '+result.method);
 for(const g of result.stages)assert.ok(g.title&&g.moves.length&&g.tip);
}
test('Both solver modes recover legal states without access to the move history',async()=>{
 for(const id of ids){
  const walk=apply(solved(id),example(id)),result=await plan(walk);
  verify(walk,result);
  assert.ok(result.stages.length>=2,id);
  for(const mode of ['learn','auto']){
   const start=apply(solved(id),generate(id)),copy=JSON.stringify(start);
   verify(start,await plan(start,mode));
   assert.equal(JSON.stringify(start),copy);
  }
  for(const lesson of lessons[id]){
   const start=apply(solved(id),lesson.setup);
   verify(start,await plan(start,'learn'));
   verify(start,await solve(id,lesson.setup,{mode:'reverse'}));
  }
 }
});
test('Reject impossible moves and respect cancellation',async()=>{
 await assert.rejects(solve(domino,"L'"));
 await assert.rejects(solve('GEAR','R2'));
 await assert.rejects(solve('GHOST','U',{signal:AbortSignal.abort()}),{name:'AbortError'});
 assert.equal((await solve('CYLINDER','U')).total,0);
});
