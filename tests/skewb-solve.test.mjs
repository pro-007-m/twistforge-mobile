import test from 'node:test';
import assert from 'node:assert/strict';
import {apply, ids, inverse, isSolved, moves, slots, solved} from '../data/skewb/engine.mjs';
import {calculate, solve, solveState} from '../data/skewb/solve.mjs';

const sequence=seed=>id=>{
  const all=moves(id);
  return Array.from({length:29},()=>all[(seed=seed*48271%2147483647)%all.length]);
};
const same=(p,q,indices)=>indices.every(i=>p[i]===q[i]);

function verify(state,{stages,total}){
  const {id}=state, slotsFor=slots(id), route=stages.flatMap(s=>s.moves);
  const end=apply(state,route);
  assert.ok(isSolved(end),id);
  assert.equal(total,route.length);
  const indices=test=>slotsFor.flatMap((s,i)=>test(s)?[i]:[]);
  const lower=indices(s=>s.piece[1]===-1), corners=indices(s=>s.kind==='corner');
  const centers=indices(s=>s.kind==='center'), pivots=id==='CLOVER'?indices(s=>s.kind==='edge'):corners;
  for(const {title,tip,moves:word} of stages){
    assert.ok(word.length&&title&&tip);
    const prev=state.p;
    state=apply(state,word);
    const p=state.p;
    assert.notDeepEqual(prev,p);
    if(['SKEWB','TW_SKEWB','CONTAINER'].includes(id)){
      assert.ok(same(p,end.p,lower),id+' / '+title);
      if(title==='Верхние углы')assert.ok(same(p,end.p,corners));
      if(title==='Места центров')for(const i of centers)assert.deepEqual(slotsFor[p[i]].piece,slotsFor[end.p[i]].piece);
      if(title==='Разворот центров')assert.ok(same(p,end.p,centers));
    }else{
      assert.ok(same(p,end.p,pivots));
      if(title.startsWith('Цикл')){
        const changed=[];
        for(let i=0;i<p.length;i++)if(prev[i]!==p[i])changed.push(i);
        assert.equal(changed.length,id==='REDI'?6:3);
        assert.ok(changed.every(i=>prev[i]!==i));
        assert.ok(changed.some(i=>p[i]===i));
      }
    }
  }
}

for(const id of ids){
  test(id+' · position-only staged solution fixes every promised group in its physical frame',async()=>{
    const random=sequence(14271);
    for(let i=0;i<60;i++){
      const state=apply(solved(id),random(id)), before=state.p.slice();
      const plan=i===0?await solveState(state,{mode:'learn'}):calculate(state,'learn');
      verify(state,plan);
      assert.deepEqual(state.p,before);
    }
  });

  test(id+' · short routes solve every generator and dispatch is independent of redundant history',async()=>{
    for(const t of moves(id)){
      const state=apply(solved(id),[t]);
      const plan=calculate(state,'auto');
      assert.equal(plan.total,1);
      assert.ok(isSolved(apply(state,plan.stages[0].moves)));
    }
    const random=sequence(27182), setup=random(id), prefix=random(id);
    const padded=[...prefix,...inverse(id,prefix),...setup], state=apply(solved(id),setup);
    const direct=await solve(id,setup), longer=await solve(id,padded);
    assert.deepEqual(direct,longer);
    assert.ok(isSolved(apply(state,direct.stages.flatMap(s=>s.moves))));
    const reverse=await solve(id,setup,{mode:'reverse'});
    assert.deepEqual(reverse.stages.flatMap(s=>s.moves),inverse(id,setup));
    assert.deepEqual((await solve(id,[...setup,...inverse(id,setup)])).stages,[]);
  });
}

test('Reject damaged positions and unsupported move requests. Abort before starting a worker.',async()=>{
  const state=solved('REDI');
  state.p[0]=state.p[1];
  await assert.rejects(solveState(state));
  const swapped=solved('SKEWB');
  [swapped.p[24],swapped.p[25]]=[swapped.p[25],swapped.p[24]];
  await assert.rejects(solveState(swapped,{mode:'learn'}));
  await assert.rejects(solve('IVY','R unknown'));
  await assert.rejects(solve('IVY','R',{mode:'unknown'}));
  await assert.rejects(solveState(apply(solved('SKEWB'),'R'),{mode:'reverse'}));
  const c=new AbortController();c.abort();
  await assert.rejects(solve('REDI','R',{signal:c.signal}),{name:'AbortError'});
});

test('A long virtual session does not get replayed by the teaching solver',async()=>{
  const random=sequence(4096);
  for(const id of ids){
    const history=Array.from({length:345},()=>random(id)).flat().slice(0,10000);
    const state=apply(solved(id),history), report=await solve(id,history,{mode:'learn'});
    assert.ok(report.total<100);
    verify(state,report);
  }
});
