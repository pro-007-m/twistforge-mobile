import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {mount} from '../data/training/blind.mjs';
import {alphabetKey,checkAlphabet} from '../data/training/blind-profile.mjs';
import {listStickers,solveBlind} from '../data/blind/core.mjs';
import {mountCourse} from '../data/blind/course.mjs';
import {COURSE,DICT} from '../data/blind/memo.mjs';

const trainerData=JSON.parse(readFileSync(new URL('../data/trainer-data.json',import.meta.url)));
const {azbuka}=trainerData;

async function start(t,id,params={},saved={}){
  const window=new JSDOM('<main></main>',{url:'https://twistforge.local/'}).window;
  const {document,localStorage}=window;
  for(const [k,v] of Object.entries(saved))localStorage.setItem(k,JSON.stringify(v));
  const read=k=>JSON.parse(localStorage.getItem(k));
  const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
  const click=selector=>{assert.ok($(selector),selector);$(selector).click();};
  const action=name=>click('[data-do="'+name+'"]');
  const btn=name=>click('[data-blt="'+name+'"]');
  const input=(selector,value,event='change')=>{
    const f=$(selector);
    if(f.type==='checkbox')f.checked=value;else f.value=value;
    f.dispatchEvent(new window.Event(event,{bubbles:true}));
  };
  const controller=new window.AbortController(),records=[],options=[],route=[];
  const ctx={id,params,signal:controller.signal,trainerData,record:r=>records.push(r),remember:o=>options.push(o),go:(...a)=>route.push(a),
    openItem:v=>route.push([v]),createRenderer:()=>{throw Error('Use net');},toast:()=>{}};
  t.after(()=>{controller.abort();window.close();});
  await mount($('main'),ctx);
  return {window,$,all,click,action,btn,input,read,records,options,route,controller};
}
test('Both entry points use the same sticker map, Anton preferences and separate error history',async t=>{
  const sticker=listStickers(azbuka,'edge').find(x=>x.letter!==azbuka.alphabets.anton[x.original]);
  const letter=azbuka.alphabets.anton[sticker.original];
  const {window,$,all,click,btn,input,read,records,options,controller}=await start(t,'alphabet',{target:sticker.target},
    {[alphabetKey]:{scheme:'anton',type:'edges',limit:5,custom:azbuka.alphabets.maxim}});
  assert.equal($('[data-scheme]').value,'anton');
  assert.equal($('[data-limit]').value,'5');
  assert.equal($('.blt-selected').dataset.stickerId,String(sticker.target));
  assert.equal(all('.blt-keys button').length,24);
  btn('key-'+letter);
  assert.equal(records.at(-1).correct,true);
  assert.equal(records.at(-1).params.target,sticker.target);
  assert.equal(records.at(-1).params.scheme,'anton');
  assert.equal(records.at(-1).params.kind,'edge');
  const stats=read('rg2.blind.letters.v1');
  assert.deepEqual(stats.anton[sticker.target],[1,0]);
  assert.deepEqual(stats.counts[sticker.target],[0,0]);
  input('[data-limit]','0');btn('mode-map');
  assert.equal(options.at(-1).mode,'map');
  assert.equal($('[data-sticker-id="'+sticker.target+'"]').textContent,letter);
  controller.abort();
  const next=new window.AbortController();
  await mountCourse($('main'),{azbuka,id:11,favorites:new Set(),signal:next.signal,icon:()=>'',esc:s=>s,toast:()=>{}});
  assert.equal($('[data-scheme]').value,'anton');
  assert.equal($('[data-sticker-id="'+sticker.target+'"]').textContent,letter);
  assert.match($('.blt-stats').textContent,/1 из 1/);
  assert.equal(read(COURSE).log.length,1);
  next.abort();
});
test('Custom stickers are validated by piece type and never override the solver or default dictionary',async t=>{
  const before=solveBlind('U R F',azbuka);
  const {btn,$,all,input,click,read}=await start(t,'alphabet',{mode:'map'});
  const [a,b]=listStickers(azbuka,'edge');
  btn('edit');assert.equal(all('[data-custom]').length,48);
  const target='[data-custom="'+a.original+'"]';
  input(target,b.letter);
  click('.blt-editor [type=submit]');
  assert.match($('.blt-inline').textContent,/уже занято/);
  input(target,'A1');click('.blt-editor [type=submit]');
  assert.equal($('[data-scheme]').value,'custom');
  assert.equal(read(alphabetKey).custom[a.original],'A1');
  assert.equal($('[data-sticker-id="'+a.target+'"]').textContent,'A1');
  assert.ok(checkAlphabet(azbuka.alphabets.maxim,azbuka).custom);
  assert.deepEqual(solveBlind('U R F',azbuka),before);
});
test('Expired questions are recorded once, with elapsed time and a visible correct answer',async t=>{
  const {records,$,window}=await start(t,'alphabet',{limit:5});
  const now=Date.now;
  try{
    Date.now=()=>now()+6100;
    await new Promise(resolve=>window.setTimeout(resolve,300));
  }finally{Date.now=now;}
  assert.match($('.blt-feedback').textContent,/Время истекло/);
  assert.equal(records.length,1);
  assert.equal(records[0].timeout,true);
  assert.equal(records[0].correct,false);
  assert.equal(records[0].ms,5000);
});
test('Shared memory settings, dictionary, delay, distraction and exercise navigation',async t=>{
  const {$,all,btn,click,input,read,records,route,options}=await start(t,'blind-practice',{mode:'sequence',delay:3,n:3,sec:0,distraction:true});
  input('[data-pref=stories]',true);
  click('[data-bt=dictionary]');input('[name=word]','кровать');click('.bt-dict [type=submit]');
  assert.equal(read(DICT)['КР'],'кровать');
  click('[data-bt=dictionary]');
  assert.equal(read(COURSE).settings.stories,true);
  assert.equal(read(COURSE).settings.voice,false);
  click('.blt-go');
  const solution=all('.blt-images span').map(x=>x.lastChild.textContent.slice(0,2)).join('');
  assert.equal(solution.length,6);assert.ok($('.blt-story'));
  btn('remember');assert.equal($('.blt-images'),null);
  assert.equal($('.blt-time').textContent,'3 с');
  btn('skip');
  const nums=$('.blt-field').textContent.match(/\d+/g).map(Number);
  input('[data-answer]',nums[0]+nums[1]);click('.blt-go');
  input('[data-answer]',solution);click('.blt-go');
  assert.equal(records.at(-1).correct,true);
  assert.equal(records.at(-1).params.n,3);
  btn('mode-recall');
  assert.equal(options.at(-1).mode,'order');
  click('[data-bt=guide]');assert.deepEqual(route.at(-1),['BLIND-37']);
  click('[data-bt=challenge]');click('[data-bt=solver]');
  assert.equal(route.at(-1)[0],'blind-3x3');
  assert.equal(route.at(-1)[1].scramble,$('[name=raw]').value);
});
test('Single-block recall uses a matching scramble, hides cues, grades letters and reports timings',async t=>{
  for(const preset of ['edges','corners']){
    const {$,all,action,records,input}=await start(t,'blind-practice',{mode:'recall',preset,blockSize:4,delay:5,distraction:true});
    const result=solveBlind($('[name=raw]').value,azbuka);
    assert.equal(result[preset].length,4);
    assert.equal(result[preset==='edges'?'corners':'edges'].length,0);
    action('start');action('remember');
    assert.ok($('.bch-scene').hidden);
    action('skip');
    const numbers=$('.bch-task label').textContent.match(/\d+/g).map(Number);
    input('[name=sum]',numbers[0]+numbers[1]);clickSum();
    function clickSum(){$('.bch-task [type=submit]').click();}
    assert.equal(all('.bch-chain input').length,1);
    assert.ok($('.bch-parity').hidden);
    input('.bch-chain input',result[preset].map(x=>x.letter).join(''),'input');
    action('check');
    assert.equal(records[0].correct,true);
    assert.equal(records[0].mode,'recall');
    assert.equal(records[0].params.preset,preset);
    assert.equal(records[0].ms,records[0].memoMs+records[0].executionMs);
  }
});
test('Direct setup drill accepts one-button base moves and returns a replayable result',async t=>{
  const {$,action,click,records}=await start(t,'blind-practice',{mode:'drill',preset:'first'});
  const result=solveBlind($('[name=raw]').value,azbuka);
  action('start');
  for(const step of result.steps){
    for(const side of ['setup','undo']){
      if(side==='undo')click('[data-base="'+step.key+'"]');
      for(const token of step[side]){
        if(token.endsWith("'"))action('inverse');
        if(token.endsWith("2"))action('double');
        click('[data-face="'+token[0]+'"]');
      }
    }
    action('verify');
  }
  assert.equal(records[0].correct,true);
  assert.equal(records[0].mode,'drill');
  assert.ok($('[name=review]'));
});
