import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {mount} from '../data/pyramid/course.mjs';
import {mountBlind} from '../data/pyramid/blind.mjs';
import {analyzeBlind} from '../data/pyramid/blind-engine.mjs';
import {applyPolyAlg} from '../data/puzzles/poly-core.mjs';

function fixture(size=3,extra={}){
  const dom=new JSDOM('<main/>',{url:'https://twistforge.test/'}),win=dom.window;
  const host=win.document.querySelector('main'),controller=new win.AbortController();
  const $=sel=>host.querySelector(sel);
  const click=(action,i)=>$(`[data-pbl="${action}"]`+(i!==undefined?`[data-i="${i}"]`:'')).click();
  function change(selector,value){
    const el=$(selector);
    if(el.type==='checkbox')el.checked=value;else el.value=value;
    el.dispatchEvent(new win.Event('change',{bubbles:true}));
  }
  const views=[],opened=[],copied=[];
  const opts={size,signal:controller.signal,scramble:'',source:'blind',phase:{id:'MAIN_PYRAMINX'},
    player:(el,options)=>{
      const p=analyzeBlind(size,'').puzzle;
      let state=options.state;
      const view={options,getState:()=>state,seek(index){
        const moves=p.parseAlg(options.alg||'');
        state=applyPolyAlg(options.state,p,moves.slice(0,index));
        options.onStep?.(index,moves.length,state);
      },destroy(){view.disposed=true;}};
      views.push(view);return view;
    },copy:alg=>copied.push(alg),virtual:(setup,state)=>opened.push({setup,state}),...extra};
  return {win,host,$,click,change,views,opened,copied,opts,controller,
    start:()=>mountBlind(host,opts),close(){controller.abort();assert.equal(host.childElementCount,0);win.close();}};
}

test('3×3 course entry loads a worked example, and the actual flat player replays a full attempt',async()=>{
  const f=fixture(),{$,click,win}=f;
  const prev={window:globalThis.window,document:globalThis.document,AbortController:globalThis.AbortController};
  try{
    Object.assign(globalThis,{window:win,document:win.document,AbortController:win.AbortController});
    win.HTMLCanvasElement.prototype.getContext=()=>null;
    await mount(f.host,f.opts);
    assert.equal($('h1').textContent,'Сборка вслепую');
    assert.ok($('[data-pbl-input]').value);
    const plan=analyzeBlind(3,$('[data-pbl-input]').value);
    click('memo');
    assert.ok($('.fv-flat'));
    $('.fv-flat [data-facelet="2"]').dispatchEvent(new win.MouseEvent('click',{bubbles:true}));
    assert.match($('.pbl-focus').textContent,/А/);
    click('quiz');
    assert.equal($('[data-pbl-input],.pbl-net,.pbl-sequence,.four-view'),null);
    for(const b of plan.blocks)$(`[data-answer="${b.id}"]`).value=b.letters;
    $('[type=submit]').click();
    assert.equal($('[role=status]').textContent,'Запись верна');
    const count=plan.puzzle.parseAlg(plan.alg).length;
    assert.equal($('.fv-count').textContent,count+' / '+count);
    assert.equal(win.localStorage.length,0);
    click('tab',3);click('whole');click('seek');
    assert.equal($('.fv-count').textContent,count+' / '+count);
  }finally{f.close();Object.assign(globalThis,prev);}
});

test('the marked buffer, direction, words and entered code all influence the attempt',()=>{
  const f=fixture(),{$,click,change,views}=f;
  try{
    f.start();
    assert.equal(f.host.querySelectorAll('.pbl-net [data-map]').length,12);
    click('select',2);click('buffer');change('[data-pbl-direction]','1');
    const expected=analyzeBlind(3,$('[data-pbl-input]').value,{buffers:{edges:2},reverse:true});
    assert.match($('.pbl-read').textContent,/Буфер/);
    click('memo');
    assert.equal([...f.host.querySelectorAll('.pbl-sequence strong')].map(e=>e.textContent).join(''),expected.blocks[0].letters);
    assert.ok($('.pbl-sequence b'));click('words');assert.equal($('.pbl-sequence b'),null);
    click('single');
    assert.ok(views.every(v=>v.disposed));
    assert.equal(f.host.querySelectorAll('[data-answer]').length,1);
    $('[data-answer]').value='Я';
    $('[type=submit]').click();
    assert.ok($('[role=alert]'));
    assert.equal($('[data-pbl-view]'),null);
    click('retry');$('[data-answer]').value=expected.blocks[0].letters;
    $('[type=submit]').click();
    assert.match($('[role=status]').textContent,/верна/);
    click('tab',3);
    const recipe=expected.steps[0];
    assert.equal(views.at(-1).options.alg,recipe.alg);
    assert.equal(f.host.querySelectorAll('.pbl-stage').length,3);
    click('mask');assert.equal(views.at(-1).options.mask.length,6);
    click('copy-demo');
    assert.equal(f.copied[0],recipe.alg);
    click('practice');
    change('[data-pbl-target="0"]','Б');
    assert.ok(views.at(-1).options.alg.length);
  }finally{f.close();}
});

test('rotated state, valid wrong recall, opt-in history and input errors',()=>{
  const plan=analyzeBlind(3,"Uv R L U b'");
  const f=fixture(3,{initialState:plan.start}),{$,click,change}=f;
  try{
    f.start();click('virtual');
    assert.deepEqual(f.opened[0].state,plan.start);
    change('[data-pbl-history]',true);
    click('tab',2);$('[type=submit]').click();
    assert.match($('[role=status]').textContent,/изменила/);
    assert.deepEqual(f.views.at(-1).getState(),plan.start);
    click('memo');click('shuffle');click('recall',0);click('virtual');
    assert.deepEqual(f.opened.at(-1).state,plan.start);
    click('clear');assert.equal($('.pbl-history'),null);
    $('[data-pbl-input]').value='<img src=x>';click('apply');
    assert.ok($('[role=alert]'));assert.equal($('img'),null);
    click('virtual');assert.deepEqual(f.opened.at(-1).state,plan.start);
  }finally{f.close();}
});

test('mini tips, an empty memo and large puzzles use the same accessible controls',()=>{
  for(const size of [2,4,8,20]){
    const f=fixture(size),{$,click,change}=f;
    try{
      f.start();assert.ok($('[data-map]'));
      assert.equal(!!$('[data-pbl-direction]'),size!==2);
      const last=$('[data-pbl-group]').options.length-1;
      change('[data-pbl-group]',last);
      click('practice');assert.ok(f.views.at(-1).options.alg.length);
      click('tab',0);$('[data-pbl-input]').value='';click('apply');
      click('memo');assert.equal($('.pbl-sequence'),null);
      click('single');$('[type=submit]').click();assert.match($('[role=status]').textContent,/верна/);
    }finally{f.close();}
  }
});
