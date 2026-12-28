import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import * as lessons from '../data/lessons/oll.mjs';
import * as trainers from '../data/training/hub.mjs';
import {entry,moves,match,queryOf,views,findView,activity,status,normalize,key} from '../data/library/model.mjs';
import {expand} from '../data/library/sources.mjs';
import {pack,unpack,apply} from '../data/training/transfer.mjs';
import validate from '../data/mobile-storage.js';
import {applyAlg,solvedState} from '../data/puzzles/core.mjs';
const read=f=>readFileSync(new URL('../data/'+f,import.meta.url),'utf8');
const json=f=>JSON.parse(read(f));
const catalog=json('catalog.json');
lessons.indexWorkshop(catalog);
for(const [fn,file] of Object.entries({indexLessons:'oll',indexPairs:'f2l',indexPLL:'pll',indexCOLL:'coll'}))lessons[fn](catalog,json('lessons/'+file+'.json'));
const entries=catalog.phases.flatMap(p=>p.items.map(item=>({item:{...item,lesson:item.lesson||item.oll},path:p.title})));
const records=['advanced','basics'].flatMap(f=>json('pocket/'+f+'.json'));
const extras=new Map(records.map(row=>[row.id,row]));

test('notation, aliases, side puzzles, no old source page',async()=>{
  assert.equal(moves('RUR′U’'),"R U R' U'");
  assert.equal(moves('r2'),moves('Rw2'));
  assert.notEqual(moves('r'),moves('R'));
  assert.equal(match(entry({item:{id:'A',title:'Тест',variants:["R2 U'"]}}),queryOf('R U′')),undefined);
  const card=(title,text='')=>entry({item:{id:'T',title},text});
  for(const name of ['Снежинка','Snowflake']){
    const target=card(name);
    for(const term of ['сн','снеж','снежинк','СНЕЖИНКА','ежин','snow','owf','snowflake']){
      assert.ok(match(target,queryOf(term)),term);
      assert.ok(match(target,queryOf(term)).score>match(card('Урок',name),queryOf(term)).score);
    }
  }
  assert.ok(!match(card('OLL 20'),queryOf('ОЛЛ 2')));
  assert.ok(match(card('Рёбра'),queryOf('реб')));
  assert.ok(match(card('Пары F2L'),queryOf('f2l')));
  assert.ok(match(card('Блайнд'),queryOf('bl')));
  assert.ok(match(card('Блайнд'),queryOf('BLD')));
  assert.ok(!match(card('Пары F2L'),queryOf('F2 L')));
  assert.equal(match(entry({item:{id:'A',title:'Тест',variants:['F2 L']}}),queryOf('F2 L')).score,600);
  await expand(entries,extras);
  const rows=entries.map(e=>entry(e,extras.get(e.item.id)));
  for(const [q,id] of [['3х3 олл20','OLL-0'],['3×3 Снежинка','OLL-0'],['M2 S2 E2','PATTERNS-1'],['R2 L2 U2 D2 F2 B2','PATTERNS-1'],['Шахматная доска','PATTERNS-1'],['Ua-Perm','PLL-0'],['R U R2 U′ R2 U R','CLL-1'],['2×2 CLL Sune 1','CLL-1'],['U F2','MIRROR-0'],['/','SQUARE-0'],['R U R′ U R U R′','PY_L4E-0']]){
    assert.ok(match(rows.find(x=>x.id===id),queryOf(q)),q);
  }
  assert.equal(catalog.extraPages[0].id,'ABOUT-0');
  assert.equal(catalog.extraPages[0].module,'TwistForge');
  assert.doesNotMatch(read('catalog.json')+read('trainer-data.json'),/RubicsGuide|RG2F|icon_rg2|base\.apk/);
});

test('each 3×3 and 2×2 visual candidate matches its own setup, all grips, wildcards and sticker exclusions',()=>{
  let total=0;
  for(const e of entries){
    const l=e.item.lesson,record=records.find(r=>r.id===e.item.id);
    if(!l&&!record)continue;
    const r=entry(e,record),n=record?2:3;
    const ref=record?applyAlg(applyAlg(solvedState(2),2,'x2'),2,record.setup):lessons.preparation(l).frames.at(-1);
    const list=views(r);
    assert.deepEqual([...list[0].facelets],[...ref],r.id);
    const v=list.at(-1);
    const all=Object.fromEntries(Array.from(v.facelets,(c,i)=>[i,c]));
    assert.ok(findView(r,n,all),r.id);
    assert.ok(findView(r,n,{}));
    assert.ok(findView(r,n,{[ref.findIndex(c=>c!==3)]:6}));
    assert.equal(findView(r,n,{0:9}),undefined);
    total++;
  }
  assert.equal(total,325);
});
test('recent five attempts and later manual marks',()=>{
  const row={id:'OLL-0'},db=normalize();
  const stats=activity(Array.from({length:5},(_,at)=>({at,caseId:row.id,correct:true})));
  assert.equal(status(row,db,stats).stage,3);
  db.marks[row.id]={at:8,stage:1};
  assert.equal(status(row,db,stats).stage,1);
  stats.get(row.id).push({at:9,correct:false});
  assert.equal(status(row,db,stats).stage,2);
});
test('app navigation, existing favourites, personal pattern, collections, recall and cross-device backup',async t=>{
  const dom=new JSDOM(read('index.html'),{url:'https://rg2.local/#view=search',runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window,d=w.document,$=s=>d.querySelector(s);
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:w.localStorage});
  t.after(()=>{w.close();delete globalThis.localStorage;});
  w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')};
  w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open')};
  w.fetch=async f=>({ok:true,json:async()=>json(f)});
  w.ui=lessons;w.trainingUI=trainers;
  w.localStorage.setItem('rg2.favorites','["PLL-0"]');
  w.localStorage.setItem('twistforge.patterns.v1',JSON.stringify([{id:'own-new',title:'Личная звезда',formula:'R U',n:3}]));
  w.eval(read('algorithms.js'));
  for(const s of d.querySelectorAll('script[src^="lessons/"]'))w.eval(read(s.getAttribute('src')).replace("import('./oll.mjs')","Promise.resolve(window.ui)"));
  w.eval(read('app.js').replace("import('./training/hub.mjs')","Promise.resolve(window.trainingUI)"));
  const app=w.RG2App;
  assert.equal(await app.ready,true);
  const click=name=>$('[data-lib="'+name+'"]').click();
  const input=$('#global-search'),host=$('.tf-library');
  const typeLive=(value,field=input)=>{
    field.value=value;
    field.setSelectionRange(1,1);
    field.dispatchEvent(new w.InputEvent('input',{bubbles:true,isComposing:value==='Снеж'}));
  };
  input.focus();
  for(const part of ['С','Сн','Сне','Снеж','Снежи','Снежин','Снежинк','Снежинка','снежинк','нежин','3x3 снеж','snowf']){
    typeLive(part);
    assert.ok($('.lib-tile'),part);
    if(part.length>=2)assert.ok($('[data-open-item="OLL-0"]'),part);
    assert.equal(d.activeElement,input);
    assert.equal(input.selectionStart,1);
    assert.equal($('.tf-library'),host);
  }
  typeLive('яяяыфв');
  assert.ok($('.lib-pending'));
  assert.ok(!$('.lib-empty'));
  typeLive('снежинк');
  await new Promise(resolve=>w.setTimeout(resolve,480));
  assert.ok($('[data-open-item="OLL-0"]'));
  assert.equal(normalize(JSON.parse(w.localStorage.getItem(key))).queries.length,0);
  typeLive('яыыыыы');
  await new Promise(resolve=>w.setTimeout(resolve,480));
  assert.match($('.lib-empty').textContent,/Совпадений нет/);
  typeLive('снежинк');
  input.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  assert.equal(d.activeElement.dataset.openItem,'OLL-0');
  assert.deepEqual(normalize(JSON.parse(w.localStorage.getItem(key))).queries,['снежинк']);
  app.navigate({type:'search',q:'личная звезда'});
  assert.ok($('[data-open-item="own-new"]'));
  app.navigate({type:'search',q:'3х3 снежинка'});
  $('[data-row="OLL-0"] .plus').click();
  $('.lib-name input').value='<Test> / Повторить';
  $('form[data-edit]').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  click('saved');
  assert.ok($('[data-row="PLL-0"]'));
  typeLive('снежинк',$('[data-local]'));
  assert.ok($('[data-open-item="OLL-0"]'));
  assert.ok(!$('[data-row="PLL-0"]'));
  typeLive('',$('[data-local]'));
  $('.collections [data-id^="g-"]').click();
  assert.equal(d.querySelectorAll('.lib-tile').length,1);
  assert.ok(!$('.lib-head test'));
  click('practice');click('next');click('answer');click('good');click('close');
  assert.ok($('.lib-meter.m1'));
  const text=pack(w.localStorage,validate),entries=unpack(text,validate);
  assert.ok(entries.find(([k])=>k===key));
  const other=new JSDOM('',{url:'https://example.test/'});t.after(()=>other.window.close());
  apply(other.window.localStorage,entries);
  for(const k of [key,'rg2.favorites','twistforge.patterns.v1','twistforge.training.journal.v1'])assert.equal(other.window.localStorage.getItem(k),w.localStorage.getItem(k));
  const forged=JSON.parse(text);forged.data[key]='{"groups":[{"id":"__proto__"}]}';
  assert.throws(()=>unpack(JSON.stringify(forged),validate));
  click('manage');click('delete');click('confirmDelete');
  assert.equal(d.querySelectorAll('.lib-tile').length,2);
  assert.equal(app.state.favorites.length,2);
});

test('library-only transfer is idempotent and keeps unrelated training data even on colliding pattern IDs',async t=>{
  const {collectionFile,mergePlan,mergeWrite}=await import('../data/library/portable.mjs');
  const db=(id,title)=>{
    const dom=new JSDOM('',{url:'https://test.local/'});t.after(()=>dom.window.close());
    const store=dom.window.localStorage;
    store.setItem('rg2.favorites',JSON.stringify([id,'own-1']));
    store.setItem(key,JSON.stringify(normalize({groups:[{id:'g-one',name:'К экзамену',ids:[id,'own-1']}]})));
    store.setItem('twistforge.patterns.v1',JSON.stringify([{id:'own-1',title,n:3,formula:'R U R2'}]));
    return store;
  };
  const src=db('OLL-0','Звезда'),dest=db('PLL-0','Доска');
  dest.setItem('twistforge.training.journal.v1','[]');
  dest.setItem('rg2.theme','graphite');
  const file=collectionFile(src,validate);
  for(let i=0;i<2;i++)mergeWrite(dest,mergePlan(file,dest,validate));
  assert.equal(dest.getItem('twistforge.training.journal.v1'),'[]');
  assert.equal(dest.getItem('rg2.theme'),'graphite');
  assert.equal(JSON.parse(dest.getItem('twistforge.patterns.v1')).length,2);
  assert.equal(JSON.parse(dest.getItem(key)).groups.length,1);
  assert.equal(JSON.parse(dest.getItem(key)).groups[0].ids.length,4);
  const damaged=JSON.parse(file);damaged.data['rg2.theme']='atelier';
  assert.throws(()=>mergePlan(JSON.stringify(damaged),dest,validate));
});
