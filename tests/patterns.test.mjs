import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyAlg,solvedState,isSolved} from '../data/puzzles/core.mjs';
import {replay,reverse,adapt,expand,buildFormula,choices} from '../data/patterns/engine.mjs';
const catalog=JSON.parse(readFileSync(new URL('../data/catalog.json',import.meta.url)));
const rows=catalog.phases.find(p=>p.id==='PATTERNS').items.filter(i=>!i.editor);
test('Gallery diagrams and every playable variant agree on six faces, forward and reverse',()=>{
  assert.equal(rows.length,69);
  assert.equal(new Set(rows.map(r=>r.patternFaces)).size,rows.length);
  for(const row of rows){
    assert.ok(row.title&&row.variants.length>=2);
    assert.ok(!isSolved(expand(row.patternFaces,3),3));
    for(const n of [2,3,4,5,7,10,50]){
      const target=expand(row.patternFaces,n);
      const opts=choices(row.variants.map(s=>adapt(s,n)),n);
      for(const opt of opts){
        assert.ok(opts[0].count<=opt.count);
        assert.deepEqual(replay(n,opt.formula),target,row.title+' '+n+' direct');
        assert.deepEqual(applyAlg(target,n,reverse(opt.formula,n)),solvedState(n),row.title+' '+n+' reverse');
      }
    }
  }
});
test('Rings combine the nested cube and a further corner cycle with a closed outline',()=>{
  const at=name=>rows.find(r=>r.title===name).variants[0];
  const combined=replay(3,[at('Тройной куб'),at('Мезон')]);
  assert.deepEqual(combined,replay(3,at('Кольца')));
  assert.equal(combined.slice(18,27).join(''),'020022000');
});
test('Constructor recovers the exact grip and all colors from painted input alone',async()=>{
  for(const [n,alg] of [[2,"R U R' F2 x"],[3,"M U S2 R E'"],[3,"x y R U F2"],[4,"Rw U R' F"],[5,"Rw U R' x"]]){
    const target=replay(n,alg);
    const formula=await buildFormula(target,n);
    assert.deepEqual(replay(n,formula),target);
    assert.deepEqual(applyAlg(target,n,reverse(formula,n)),solvedState(n));
  }
});
test('Constructor rejects impossible or blank drawings',async()=>{
  const flip=solvedState(3);
  [flip[7],flip[19]]=[flip[19],flip[7]];
  await assert.rejects(buildFormula(flip,3),/реб|рёб|ориент/i);
  const twist=solvedState(2);
  [twist[3],twist[4],twist[9]]=[twist[4],twist[9],twist[3]];
  await assert.rejects(buildFormula(twist,2));
  await assert.rejects(buildFormula(solvedState(3),3));
  const counts=solvedState(4);counts[0]=1;
  await assert.rejects(buildFormula(counts,4),/цвета/);
});


test('Short painted designs avoid a full constructive reduction, including a wide band on 50×50',async()=>{
  for(const n of [4,5,6,7,8,9,10,50]){
    const target=replay(n,"Rw U R' F2");
    const result=await buildFormula(target,n);
    assert.ok(result.split(' ').length<=4,n+' long solution');
    assert.deepEqual(replay(n,result),target);
  }
});
test('Constructor still runs the full solvers beyond the short search',async()=>{
  for(const [n,seq] of [[2,"R U F2 U' R2 U"],[3,"L U2 F M R' D F2 E"],[4,"Rw U R' F2 U F'"],[5,"Rw U R' x U F'"]]){
    const state=replay(n,seq);
    assert.deepEqual(replay(n,await buildFormula(state,n)),state);
  }
});
