import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { applyAlg } from '../data/solver/core.mjs';
import { indexWorkshop, indexLessons, indexPairs, indexPLL, indexCOLL, lessonPlans, preparation, marks } from '../data/lessons/oll.mjs';
import { caseSpeed } from '../data/lessons/cases-speed.mjs';
import { regripExample } from '../data/lessons/f2l.mjs';
import { checkPersonal, startingViews } from '../data/lessons/personal.mjs';
import { mount } from '../data/lessons/snowflake.mjs';

const read = file => JSON.parse(readFileSync(new URL('../data/'+file+'.json',import.meta.url)));
const catalog = read('catalog');
indexWorkshop(catalog);
for(const [load,name] of [[indexLessons,'oll'],[indexPairs,'f2l'],[indexPLL,'pll'],[indexCOLL,'coll']]){
  load(catalog,read('lessons/'+name));
}
const cases = catalog.phases.filter(p=>['CROSS','ROUX','OLL','F2L_CASES','PLL','COLL_CASES'].includes(p.id))
  .flatMap(p=>p.items.map(i=>i.oll??i.lesson));

function verify(lesson,plan){
  const {start,end,how,tip,check} = caseSpeed(lesson,plan);
  const label = (lesson.family??'OLL')+' '+lesson.number+' '+plan.key;
  assert.ok(Number.isInteger(start)&&Number.isInteger(end)&&start>=0&&start<end&&end<=plan.moves.length,label);
  const moves = plan.moves.slice(start,end);
  assert.deepEqual(applyAlg(plan.frames[start],moves),plan.frames[end],label);
  assert.ok(tip.startsWith('«'+moves.map(marks).join(' ')+'»'),label);
  for(const field of [how,tip,check]){
    assert.ok(typeof field==='string' && field.length>=24,label+' '+field);
    assert.doesNotMatch(field,/undefined|NaN|\(0\)/);
  }
  if(plan.view?.rotation)assert.ok(how.includes(marks(plan.view.rotation))&&how.includes(plan.view.front),label);
  if(plan.restore?.length)assert.ok(check.includes(plan.restore.map(marks).join(' ')),label);
}

test('All 167 lessons have playable fragments for setup, all three choices and personal variants from four grips',()=>{
  assert.equal(cases.length,167);
  for(const lesson of cases){
    const setup=preparation(lesson),plans=lessonPlans(lesson,setup);
    verify(lesson,setup);
    assert.equal(plans.length,3);
    for(const plan of plans)verify(lesson,plan);
    const views=startingViews(setup);
    for(const view of views){
      const moves=regripExample(plans[0].moves,view.rotation);
      const {plan,error}=checkPersonal(views,[...moves,'x'].join(' '),view.rotation);
      assert.ok(plan,error);
      verify(lesson,plan);
    }
  }
});

test('The selected fragment stops at its last frame, survives pause, and is discarded on choice change',async t=>{
  const dom=new JSDOM('<div class="snowflake-preview"><div class="article-heading"><div></div></div><button class="oll-practice"></button><article class="snowflake-lesson"></article></div>',{url:'https://rg2.local/',pretendToBeVisual:true});
  const w=dom.window,d=w.document,$=s=>d.querySelector(s),click=s=>$(s).click();
  const controller=new w.AbortController(),played=[],pending=[];
  t.after(()=>{controller.abort();w.close();});
  const lesson=cases.find(l=>{
    if((l.family??'OLL')!=='OLL')return false;
    const [plan]=lessonPlans(l),{start,end}=caseSpeed(l,plan);
    return start>0&&end<plan.moves.length&&end-start>1;
  });
  let frame;
  await mount($('article'),{lesson,signal:controller.signal,icon:()=>'',renderCube(target){
    target.append(d.createElement('canvas'));
    return {
      setEditable(){},resetCamera(){},setState(s){frame=s;},dispose(){},
      animateMove(move,{signal}){
        played.push(move);
        return new Promise(resolve=>pending.push({resolve,signal}));
      }
    };
  }});
  const advance=async()=>{const {resolve,signal}=pending.shift();resolve();await Promise.resolve();return signal;};
  const flush=async()=>{while(pending.length)await advance();};
  click('[data-plan=speed]');
  const [speed,balanced]=lessonPlans(lesson);
  const {start,end}=caseSpeed(lesson,speed);
  assert.ok(start>0&&end<speed.moves.length);
  click('.tf-speed summary');
  const indices=()=>Array.from(d.querySelectorAll('[data-speed-move]'),el=>+el.dataset.jump);
  assert.deepEqual(indices(),speed.moves.slice(start,end).map((_,i)=>start+1+i));
  click('[data-speed-run]');
  assert.deepEqual(frame,speed.frames[start]);
  await flush();
  assert.deepEqual(played,speed.moves.slice(start,end));
  assert.deepEqual(frame,speed.frames[end]);
  assert.match($('.sf-counter').textContent,/Связка/);
  assert.match($('.sf-play').textContent,/Продолжить/);
  click('.sf-play');
  await flush();
  assert.deepEqual(played,speed.moves.slice(start));
  assert.deepEqual(frame,speed.frames.at(-1));

  click('[data-speed-run]');
  await advance();
  click('.sf-play');
  assert.equal((await advance()).aborted,true);
  click('.sf-play');
  await flush();
  assert.deepEqual(frame,speed.frames[end]);

  click('[data-speed-run]');
  click('[data-plan=balance]');
  assert.equal((await advance()).aborted,true);
  assert.ok($('.tf-speed').open);
  assert.ok($('.tf-speed').textContent.includes(caseSpeed(lesson,balanced).tip));
  assert.deepEqual(frame,balanced.frames[0]);
  click('.sf-play');
  await flush();
  assert.deepEqual(frame,balanced.frames.at(-1));
  assert.equal(d.querySelectorAll('.tf-speed').length,1);
});
