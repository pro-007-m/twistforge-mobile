import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeBlind,beforeStep,memoRecipe,replayMemo,tracePermutation} from '../data/pyramid/blind-engine.mjs';
import {imageFor} from '../data/pyramid/blind-course.mjs';
import {applyPolyAlg,isPolySolved,invertPolyAlg} from '../data/puzzles/poly-core.mjs';

const sample="R L U B' L' u' b";
const answers=plan=>Object.fromEntries(plan.blocks.map(b=>[b.id,b.letters]));
const invert=(word,p)=>invertPolyAlg(word,p).map(m=>m.token).join(' ');
const end=plan=>applyPolyAlg(plan.start,plan.puzzle,plan.alg);

test('blind trace opens cycles away from the buffer, and closes them on the same target',()=>{
  const result=tracePermutation([0,2,1,4,3],0);
  assert.deepEqual(result.map(r=>r.target),[1,2,1,3,4,3]);
  assert.deepEqual(result.filter(r=>r.start).map(r=>r.target),[1,3]);
  assert.deepEqual(result.filter(r=>r.close).map(r=>r.target),[1,3]);
  assert.throws(()=>tracePermutation([1,1],0),/повторяются/);
  assert.throws(()=>tracePermutation([1,0],2),/Буфер/);
});

test('standard 3: a changed edge buffer and both directions keep the same physical goal',()=>{
  const base=analyzeBlind(3,sample);
  assert.deepEqual(answers(base),{edges:'ВГДБ',flips:'БД',axes:'БЕЖ',tips:'АЗ'});
  assert.deepEqual([...base.colors],[0,1,2,3]);
  assert.notEqual(base.alg,invert(sample,base.puzzle));
  for(let edges=0;edges<6;edges++){
    const direct=analyzeBlind(3,base.start,{buffers:{edges}});
    const reverse=analyzeBlind(3,base.start,{buffers:{edges},reverse:true});
    const b=direct.blocks[0];
    assert.equal(b.buffer,edges);
    assert.ok(!b.letters.includes(b.labels[edges].letter));
    assert.equal(b.letters.replace(/(.)(.)/gu,'$2$1'),reverse.blocks[0].letters);
    assert.deepEqual(end(direct),base.goal);
    assert.deepEqual(end(reverse),base.goal);
    assert.equal(direct.alg,reverse.alg);
    for(const step of direct.steps){
      assert.equal(step.undo,invert(step.setup,direct.puzzle));
      assert.equal(step.letters,imageFor(step.letters).split(' ').map(x=>x[0]).join('').toUpperCase());
    }
  }
});

test('every edge pair and flip pair has an actual isolated setup and return',()=>{
  const plan=analyzeBlind(3,'');
  const {puzzle:p,goal}=plan;
  for(const block of plan.blocks.slice(0,2)){
    const choices=block.labels.filter((_,i)=>block.buffer!==i);
    for(const first of choices)for(const second of choices){
      if(first===second)continue;
      const code=first.letter+second.letter,recipe=memoRecipe(plan,block,code);
      assert.equal(invert(recipe.setup,p),recipe.undo);
      const result=applyPolyAlg(goal,p,recipe.alg);
      const changed=block.labels.filter(l=>l.faces.some(i=>result[i]!==goal[i]));
      assert.deepEqual(new Set(changed),new Set(block.buffer===null?[first,second]:[first,second,block.labels[block.buffer]]));
      assert.ok(goal.every((v,i)=>block.faces.includes(i)||result[i]===v));
      assert.deepEqual(applyPolyAlg(result,p,memoRecipe(plan,block,second.letter+first.letter).alg),goal);
    }
  }
});

test('recall compiles the submitted letters, distinguishes alternatives and flags malformed pairs',()=>{
  const plan=analyzeBlind(3,sample),input=answers(plan);
  const good=replayMemo(plan,input);
  assert.ok(good.solved&&good.correct&&good.valid);
  assert.deepEqual(good.state,plan.goal);
  assert.equal(good.alg,plan.alg);
  for(const b of plan.blocks){
    const trial=replayMemo(plan,{[b.id]:b.letters.toLowerCase().split('').join(' ')},{only:b.id});
    assert.ok(trial.solved);
    assert.deepEqual(trial.start,beforeStep(plan,b.start));
  }
  const different=replayMemo(plan,{...input,flips:'ДБ'});
  assert.ok(different.solved&&!different.correct);
  const mistake=replayMemo(plan,{...input,tips:'БЗ'});
  assert.ok(mistake.valid&&!mistake.solved);
  assert.deepEqual(mistake.state,applyPolyAlg(plan.start,plan.puzzle,mistake.alg));
  assert.equal(mistake.results[3].first,0);
  for(const wrong of ['Б','ББ','АБ','ЯЮ','AB']){
    const malformed=replayMemo(plan,{...input,edges:wrong});
    assert.equal(malformed.valid,false);
    assert.ok(malformed.results[0].error);
    assert.equal(malformed.state,null);
  }
});

test('orders 2–20 solve from colours alone, preserving a rotated grip and every previous orbit',{timeout:90000},()=>{
  for(let n=2;n<=20;n++){
    const setup=n===2?"Rv u b' l":"Uv R L U B' L' u' b "+Array.from({length:n-2},(_,i)=>(i+2)+'ULRB'[i%4]+(i%2?"'":"")).join(' ');
    const sample=analyzeBlind(n,setup);
    const buffers=Object.fromEntries(sample.blocks.filter(b=>b.buffer!==null).map(b=>[b.id,b.labels.length-1]));
    const plan=analyzeBlind(n,Uint8Array.from(sample.start),{buffers,reverse:true});
    assert.equal(plan.scramble,'');
    assert.deepEqual(end(plan),plan.goal);
    assert.ok(isPolySolved(plan.goal,plan.puzzle));
    assert.equal(plan.blocks[0].id,n===2?'tips':'edges');
    const trial=replayMemo(plan,answers(plan));
    assert.ok(trial.solved&&trial.correct&&trial.valid);
    const seen=new Set();
    let state=plan.start;
    for(const b of plan.blocks){
      assert.equal(b.letters,b.steps.map(s=>s.letters).join(''));
      assert.ok(b.labels.every(l=>l.letter));
      if(b.buffer!==null)assert.equal(b.buffer,b.labels.length-1);
      const next=applyPolyAlg(state,plan.puzzle,b.steps.map(s=>s.alg));
      assert.ok([...seen].every(i=>state[i]===next[i]));
      if(b.id!=='edges')for(const i of b.faces){
        assert.equal(next[i],plan.goal[i]);
        seen.add(i);
      }
      state=next;
    }
  }
});

test('incomplete paint, impossible flips and cancelled calculations are rejected',()=>{
  const plan=analyzeBlind(3,''),state=plan.start.slice();
  assert.equal(plan.letterCount,0);
  state[0]=255;
  assert.throws(()=>analyzeBlind(3,state),/цвета/);
  const bad=plan.start.slice(),[a,b]=plan.blocks[0].labels[2].faces;
  [bad[a],bad[b]]=[bad[b],bad[a]];
  assert.throws(()=>analyzeBlind(3,bad),/перевернуть/);
  assert.throws(()=>analyzeBlind(3,sample,{signal:AbortSignal.abort()}),{name:'AbortError'});
});
