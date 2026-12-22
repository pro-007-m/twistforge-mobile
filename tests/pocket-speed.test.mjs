import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {caseNotes,planNotes,guideNotes,exampleNotes,blindNotes,transition,transitionRange} from '../data/pocket/speed.mjs';
import {mountPlayer} from '../data/pocket/player.mjs';
import {grips,inverse,checkPersonal,turn,home} from '../data/pocket/engine.mjs';
import {exercises} from '../data/pocket/beginner.mjs';
import {createBlindEngine} from '../data/pocket/blind-engine.mjs';
import {mountBlind} from '../data/pocket/blind.mjs';
import {mountTraining} from '../data/pocket/training.mjs';
import {mountSolution} from '../data/pocket/solution.mjs';
import {firstScramble} from '../data/pocket/illustrations.mjs';
import {methodNames} from '../data/pocket/syllabus.mjs';
import {plan2} from '../data/pocket/plan.mjs';
import {mount} from '../data/pocket/course.mjs';

const load=name=>JSON.parse(readFileSync(new URL('../data/'+name+'.json',import.meta.url)));
const records=[...load('pocket/advanced'),...load('pocket/basics')];
const trainerData=load('trainer-data');
function valid(parts){
  assert.equal(parts.length,3);
  for(const s of parts){
    assert.ok(typeof s==='string'&&s.trim().length>10,s);
    assert.doesNotMatch(s,/undefined|NaN|null|\[object Object\]/);
  }
}
function fixture(t){
  const {window:w}=new JSDOM('<main></main>',{url:'https://rg2.local/',pretendToBeVisual:true});
  const host=w.document.querySelector('main'),c=new w.AbortController();
  t.after(()=>{c.abort();w.close();});
  return {w,host,signal:c.signal,q:s=>host.querySelector(s),text:()=>[...host.querySelectorAll('.tf-speed dd')].map(x=>x.textContent)};
}

test('2×2 breakdown follows the actual formula and grip for every case, including EG final permutations',()=>{
  assert.equal(records.length,158);
  for(const row of records){
    for(const alg of [...row.algorithms,row.basic].filter(Boolean)){
      const notes=caseNotes(row,alg);
      valid(notes);
      assert.ok(notes[1].includes(transition(alg)),row.id);
      const {start,end,text}=transitionRange(alg);
      const seq=alg.split(' ');
      assert.ok(start>=0&&start<end&&end<=seq.length,row.id);
      assert.ok(seq.slice(start,end).join(' ').startsWith(text.match(/«([^»]+)»/)[1]),row.id);
    }
    for(const grip of grips){
      const {formula}=checkPersonal(row,(inverse(grip)+' '+row.algorithms[0]).trim(),grip);
      const parts=caseNotes(row,formula,grip);
      valid(parts);
      if(row.group==='EG1'){
        const s=turn(turn(home,row.setup),grip);
        const at=[10,6,22,18].findIndex(i=>s[i]===s[i+1]);
        assert.ok(at>=0);
        assert.ok(parts[0].includes('нижнюю пару '+['спереди','справа','сзади','слева'][at]),row.id);
      }
      if(row.group==='EG2')assert.match(parts[0],/EG-2/);
    }
  }
});

test('All examples, notation controls and blind targets provide a three-part explanation',()=>{
  for(const id of ['P2_BASE-0','ADVANCED_2X2-0','CLL-0'])valid(guideNotes(id));
  for(const face of 'RUFLDBxyz')for(const power of ['',"'","2"]){
    const notes=guideNotes('P2_BASE-1',face+power);
    valid(notes);assert.ok(notes[0].includes(face+power));
  }
  for(const i of [0,1,2]){
    const {rows,goal}=exercises('BEGIN_2X2-'+i,records);
    for(const row of rows)valid(exampleNotes(row,goal));
  }
  const engine=createBlindEngine(trainerData.azbuka);
  for(const recipe of engine.recipes.values()){
    const notes=blindNotes('setups',recipe);
    valid(notes);assert.ok(notes[0].includes(recipe.slot.letter));
  }
});

test('In the real 2×2 lesson, a personal variant updates the open breakdown',async t=>{
  const {w,host,signal,q,text}=fixture(t);
  const saved={window:globalThis.window,localStorage:globalThis.localStorage,fetch:globalThis.fetch};
  t.after(()=>Object.assign(globalThis,saved));
  Object.assign(globalThis,{window:w,localStorage:w.localStorage,fetch:async url=>({ok:true,json:async()=>JSON.parse(readFileSync(url,'utf8'))})});
  const phases=new Map(load('catalog').phases.map(p=>[p.id,p]));
  const phase=phases.get('EG1'),item=phase.items[0],row=records.find(r=>r.id===item.id);
  const mine={grip:'y',formula:"y' "+row.algorithms[1]};
  w.localStorage.setItem('rg2.pocket.personal.v1.'+item.id,JSON.stringify({mine}));
  w.RG2App={items:new Map()};
  await mount(host,{phase,item,phases,signal,esc:String,icon:()=>'',favorites:new Set()});
  assert.deepEqual(text(),caseNotes(row));
  q('details.tf-speed summary').click();q('[data-choice="3"]').click();
  assert.ok(q('details.tf-speed').open);
  assert.deepEqual(text(),caseNotes(row,mine.formula,mine.grip));
  const {start,end}=transitionRange(mine.formula);
  assert.ok(q('[data-speed-run]').textContent.includes((start+1)+'–'+end));
  q('[data-setup]').click();q('[data-speed-run]').click();
  assert.equal(q('[data-replay]').hidden,true);
  assert.equal(+q('[data-p2=seek]').value,start);
  assert.equal(q('[data-p2=play]').textContent,'Пауза');
  q('[data-choice="1"]').click();
  assert.deepEqual(text(),caseNotes(row,row.algorithms[1]));
  assert.equal(q('[data-p2=play]').textContent,'Пуск');
});

test('2×2 playback starts from the indicated pose, pauses after a repeated trigger and releases the limit',t=>{
  const {w,host,signal,q}=fixture(t);
  let time=0,id=0;
  const pending=new Map();
  w.requestAnimationFrame=fn=>{pending.set(++id,fn);return id;};
  w.cancelAnimationFrame=key=>pending.delete(key);
  function finish(){
    for(let n=0;n<160&&pending.size;n++){
      const queue=[...pending.values()];pending.clear();time+=100;
      queue.forEach(fn=>fn(time));
    }
  }
  const moves="L R U R U F R2";
  const p=mountPlayer(host,{state:home,moves,signal});
  const {start,end}=transitionRange(moves);
  assert.deepEqual([start,end],[1,5]);
  p.playRange(start,end);
  assert.deepEqual(p.state,turn(home,'L'));
  finish();
  assert.equal(p.index,5);assert.equal(p.playing,false);
  assert.deepEqual(p.state,turn(home,'L R U R U'));
  assert.equal(q('[data-p2=play]').textContent,'Пуск');
  q('[data-p2=play]').click();finish();
  assert.deepEqual(p.state,turn(home,moves));
  p.playRange(start,end);p.seek(0);p.play();finish();
  assert.equal(p.index,7);
});

test('Whole solution and individual steps update their speed panel for all five methods',async t=>{
  const {host,signal,q,text}=fixture(t);
  for(const method of Object.keys(methodNames)){
    const plan=await plan2(turn(home,firstScramble),{method,records:load('pocket/advanced')});
    const ctrl=mountSolution(host,plan,{signal,esc:String});
    valid(text());
    q('.tf-speed summary').click();
    for(const [i,row] of plan.rows.entries()){
      q('[data-stage="'+i+'"]').click();
      assert.ok(q('.tf-speed').open);
      assert.deepEqual(text(),planNotes(plan.rows,i));
      assert.ok(text()[1].includes(transition(row.moves)));
    }
    q('[data-all]').click();assert.deepEqual(text(),planNotes(plan.rows));
    ctrl.destroy();
  }
});

test('Recognition and blind recall hide advice while the answer is being entered',t=>{
  const {host,signal,q,text}=fixture(t);
  const stop=mountTraining(host,{signal,records,tab:'recognition'});
  assert.equal(q('.tf-speed'),null);
  q('[data-choice]').click();valid(text());
  q('[data-pt=next]').click();assert.equal(q('.tf-speed'),null);
  stop();
  mountBlind(host,{signal,trainerData});
  for(const tab of ['intro','setups','trace','recall']){
    q('[data-tab='+tab+']').click();valid(text());
  }
  q('[data-pb=remember]').click();
  assert.ok(q('[name=letters]'));
  assert.equal(q('.tf-speed'),null);
});
