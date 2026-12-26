import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {trainingSet,families} from '../data/training/pool.mjs';
import {check,study,weightedPick,startState} from '../data/training/cases-data.mjs';
import {picture} from '../data/training/cases-view.mjs';
import {puzzleAdapter} from '../data/puzzles/model.mjs';
import {buildCrossTable} from '../data/solver/search.mjs';
import {solvedSlots,isCross,isF2L} from '../data/solver/core.mjs';
import {readPersonal} from '../data/pocket/personal.mjs';

globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(await readFile(url,'utf8'))});
function mock(){
  const data=new Map();
  return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),get:k=>JSON.parse(data.get(k))};
}
test('Exercise variants use legal setups and reach the advertised goals, including inner and wide turns',async()=>{
  for(const kind of ['cube','pyramid','dodecahedron']){
    for(const size of [2,3,4,5,6,7,9,20,...(kind==='cube'?[50]:[])]){
      const a=await puzzleAdapter({kind,size});
      for(const {id:family} of families(kind,size)){
        const pool=await trainingSet({kind,size,family,count:2});
        assert.ok(pool.length);
        assert.equal(new Set(pool.map(r=>r.id)).size,pool.length);
        for(const c of pool){
          assert.ok(c.setup&&c.label&&c.lessonId);
          const initial=startState(c,a);
          for(const o of study(c,a,mock()).options){
            assert.ok(check(c,a,o.alg).ok,[c.kind,c.size,c.id,o.alg].join(' · '));
          }
          if(size<7)for(const mode of ['top','diagram','three'])assert.doesNotMatch(picture(c,a,initial,mode),/undefined|NaN/);
        }
      }
    }
  }
});
test('Cross minimum, pairs, combined stages and last layer have matching starts and verified exemplars',async()=>{
  const a=await puzzleAdapter({size:3});
  for(const family of ['CROSS','PLUS','FOUR','SLOT','LL']){
    for(const c of await trainingSet({family,count:14})){
      const s=startState(c,a),answer=check(c,a,c.options[0].alg);
      if(family==='CROSS'){
        assert.equal(c.minimum,buildCrossTable().distance(s));assert.equal(answer.htm,c.minimum);assert.ok(answer.comparable);
        assert.equal(check(c,a,'U').ok,false);
      }
      if(family==='PLUS')assert.equal(isCross(s),false);
      if(family==='FOUR'){assert.equal(solvedSlots(s).length,0);assert.ok(isCross(s))}
      if(family==='SLOT')assert.equal(solvedSlots(s).length,3);
      if(family==='LL')assert.ok(isF2L(s));
      assert.ok(answer.ok);
    }
  }
});
test('Preferences, notes, custom solutions and physical results round-trip to the original course records',async()=>{
  const localStorage=mock(),a=await puzzleAdapter({size:3});
  const c=(await trainingSet({family:'PLL'}))[0];
  const formula=c.options[0].alg;
  localStorage.setItem('rg2.pll.v1.1',JSON.stringify({results:{[formula]:{times:[890],note:'ok',rating:4}},personal:{raw:formula,rotation:''}}));
  const book=study(c,a,localStorage);assert.equal(book.options.length,4);
  book.update(0,840);book.update(3);
  assert.deepEqual(localStorage.get('rg2.pll.v1.1').results[formula],{times:[890,840],note:'ok',rating:4});
  assert.equal(study(c,a,localStorage).preferred,3);
  const two=(await trainingSet({size:2,family:'CLL'}))[0];
  const pocket=study(two,await puzzleAdapter({size:2}),localStorage);
  pocket.update(1,803);pocket.update(1);
  assert.equal(readPersonal(two.record,{localStorage}).preferred,1);
  assert.deepEqual(study(two,a,localStorage).options[1].times,[803]);
  for(const [kind,size,family] of [['pyramid',3,'L4E'],['dodecahedron',3,'METHOD'],['cube',8,'edges']]){
    const c=(await trainingSet({kind,size,family}))[0],adapter=await puzzleAdapter({kind,size});
    study(c,adapter,localStorage).update(0,760);
    assert.deepEqual(study(c,adapter,localStorage).options[0].times,[760]);
  }
});
test('Recognition selection weights slow responses and repeated mistakes, excludes the previous question',()=>{
  const p=[{id:'Ga'},{id:'Gb'},{id:'Ja'}],h=[{caseId:'Ga',at:10,correct:false,ms:6000},{caseId:'Gb',at:10,correct:true,ms:20}];
  assert.equal(weightedPick(p,h,'Ja',10,()=>.75).id,'Ga');
  assert.equal(weightedPick(p,h,'Ga',10,()=>0).id,'Gb');
});
