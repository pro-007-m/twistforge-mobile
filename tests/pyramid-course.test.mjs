import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {puzzleFor,faceXY,cover} from '../data/pyramid/art.mjs';
import {layout} from '../data/pyramid/solver-geometry.mjs';
import {cards,walk,ranked,holds,fits} from '../data/pyramid/cases.mjs';
import {notes} from '../data/pyramid/notes.mjs';
import {applyPolyAlg as apply,isPolySolved} from '../data/puzzles/poly-core.mjs';

const phases=JSON.parse(readFileSync(new URL('../data/catalog.json',import.meta.url),'utf8')).phases.filter(x=>x.pyramid&&x.id!=='MAIN_PYRAMINX');
const items=n=>phases.filter(x=>x.pyrSize===Math.min(n,5)).flatMap(x=>x.items);
const state=(p,card)=>apply(p.solvedState(),p,card.setup);
test('The underside and all other faces use the same positions in the lesson, camera and editor',()=>{
 for(let n=2;n<=20;n++){
  const p=puzzleFor(n),faces=layout(p);
  assert.equal(holds(p).length,12);
  for(const [k,face] of faces.entries())for(const cell of face){
    const [x,y]=faceXY(p,k,p.facelets[cell.index].center);
    assert.ok(Math.abs((x-4)/192-cell.center[0])<.0001);
    assert.ok(Math.abs((y-10)/166.277-cell.center[1])<.0001);
  }
  assert.equal(cover(n).match(/data-facelet/g).length,2*n*n);
 }
});
test('Every exercise is nontrivial, every offered formula hits its goal, and personal moves depend on the grip',()=>{
 let attempts=0;
 for(const n of [2,3,4,5,6,9,20]){
  const p=puzzleFor(n);
  for(const item of items(n)){
   if(['map','inspect'].includes(item.topic))continue;
   assert.equal(notes(item.topic,n)?.length,3,item.topic);
   const deck=cards(p,item);
   assert.ok(deck.length,item.id);
   for(const card of deck){
    const setup=state(p,card);
    assert.ok(!isPolySolved(setup,p),item.id+' '+n+' '+card.title);
    for(const {alg} of ranked(p,card)){
     assert.ok(fits(p,card,alg),item.id+' '+alg);
     attempts++;
    }
    assert.ok(!fits(p,card,"L L'"),item.id+' '+card.title);
   }
  }
 }
 const p=puzzleFor(3),c=cards(p,items(3).find(i=>i.topic==='l4e'))[0];
 assert.ok(fits(p,c,"Lv' "+c.variants[0],'Lv'));
 assert.ok(!fits(p,c,c.variants[0],'Lv'));
 assert.ok(attempts>350);
});
test('Stage boundaries agree with the following setup, then finish the actual model',()=>{
 for(let n=2;n<=20;n++){
  const p=puzzleFor(n);
  for(const method of n===3?['lbl','v','keyhole','oneflip','oka','l4e']:n>=4?['groups','reduction']:['tips']){
   const steps=walk(p,method);
   let pos=state(p,steps[0]);
   for(const step of steps){
    assert.deepEqual(pos,state(p,step),n+' '+method+' '+step.title);
    pos=apply(pos,p,step.variants[0]);
   }
   assert.ok(isPolySolved(pos,p));
  }
 }
});
