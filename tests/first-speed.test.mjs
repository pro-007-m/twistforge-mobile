import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyAlg, SOLVED, centers, validate, isSolved, stateKey} from '../data/solver/core.mjs';
import {lessons} from '../data/first/lessons.mjs';
import {plan,HOME,goals} from '../data/first/engine.mjs';
import {diagram,masked} from '../data/first/player.mjs';
import {suggest} from '../data/puzzles/solver-client.mjs';
import {applyAlg as virtual} from '../data/puzzles/core.mjs';

const library=Object.values(lessons).flat();
const catalog=JSON.parse(readFileSync(new URL('../data/catalog.json',import.meta.url)));
const records=catalog.phases.flatMap(p=>p.items).filter(i=>i.first&&i.kind==='article');
test('44 beginner lessons retain IDs, their exact setups, grips, masks and checkpoints',()=>{
  assert.equal(library.length,44);
  assert.deepEqual(records.map(x=>x.id).sort(),library.map(x=>x.id).sort());
  assert.equal(lessons.ACCEL.length,21);
  for(const t of library){
    const row=records.find(i=>i.id===t.id);
    assert.equal(row.title,t.title);
    assert.equal(row.module,'TwistForge');
    assert.ok(!row.html&&!row.icon);
    assert.equal(validate(t.before).valid,true,t.id);
    assert.deepEqual(applyAlg(HOME,t.setup),t.before,t.id);
    assert.equal(t.test(t.before),false,t.id);
    assert.ok(t.test(applyAlg(t.before,t.moves)),t.id);
    assert.deepEqual([...virtual(t.before,3,t.moves)],[...t.after],t.id);
    const mask=masked(t);
    assert.ok(t.cuts.every((c,i)=>c>0&&c<t.moves.length&&(i===0||c>t.cuts[i-1])),t.id);
    assert.deepEqual(row.firstFaces,[0,18,9].map(n=>Array.from(mask.slice(n,n+9),x=>'wruyova'[x]).join('')));
    assert.ok(mask.every((c,i)=>c===6||c===t.before[i]));
    assert.deepEqual(centers(t.before),centers(mask));
    assert.equal(diagram(mask).match(/<rect /g).length,27);
  }
  for(const i of [2,3,4,8,9,11,13,14])assert.ok(goals.topCross(lessons.ACCEL[i].before),i+' cross');
  for(const i of [5,6,10,15,16,17,18,19,20])assert.ok(goals.face(lessons.ACCEL[i].before),i+' face');
});
test('both methods solve scanned/painted states in six frames, no skipped checkpoints or scramble history',()=>{
  let seed=90215;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(const method of ['flower','layer']){
    assert.equal(plan(SOLVED,method).steps.length,0);
    assert.throws(()=>plan(new Uint8Array(54),method));
    for(let i=0;i<120;i++){
      const alg=Array.from({length:25},()=>'RUFDBL'[Math.floor(rand()*6)]+['',"'",'2'][Math.floor(rand()*3)]);
      const s=applyAlg(SOLVED,alg),initial=s.slice(),p=plan(s,method,i%6);
      let v=applyAlg(s,p.frame.moves);
      assert.equal(v[31],i%6);
      for(const t of p.steps){
        assert.ok(library.some(l=>l.id===t.lesson));
        assert.deepEqual(v,t.before);
        assert.ok(!t.test(v));
        v=applyAlg(v,t.moves);
        assert.deepEqual(v,t.after);
        assert.ok(t.test(v));
        assert.equal(v[31],i%6);
      }
      assert.ok(isSolved(v));
      assert.deepEqual(initial,s);
    }
  }
});
test('next-step recommendations from the virtual 3x3 always terminate after re-planning',async()=>{
  for(const method of ['flower','layer'])for(let crossColor=0;crossColor<6;crossColor++){
    let state=applyAlg(SOLVED,"U F2 R U' B L2 U2 L B D2 R2 D' F2 L' B2 R D U2");
    const seen=new Set();
    while(!isSolved(state)){
      const key=stateKey(state);
      assert.ok(!seen.has(key)&&seen.size<25,method+' repeated position');
      seen.add(key);
      const result=await suggest({spec:{kind:'cube',size:3},state},{method,crossColor});
      const c=result.candidates[0];
      assert.ok(c.verified&&library.find(l=>l.id===c.lessonId));
      state=virtual(state,3,c.moves);
      assert.deepEqual([...state],c.state);
    }
  }
});
