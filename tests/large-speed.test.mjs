import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {kit as four} from '../data/four/kit.mjs';
import {kit as five} from '../data/five/kit.mjs';
import {makeCases} from '../data/nxn/cases.mjs';
import {applyAlg,parseAlg} from '../data/puzzles/core.mjs';
import {speedDrill} from '../data/large/speed.mjs';
import {blindPanel,depthPanel,walkPanel} from '../data/large/speed-extras.mjs';
import {lessonPage} from '../data/large/lesson.mjs';
import {player} from '../data/large/player.mjs';

function check(html){
  assert.match(html,/<summary>Разбор и ускорение<\/summary>/);
  assert.doesNotMatch(html,/undefined|null|NaN|\[object Object\]/);
  assert.equal((html.match(/<dd>[^<]{20,}<\/dd>/g)||[]).length,3);
}

test('4×4–50×50 · every variant, blind topic, transition and layer depth has coaching',()=>{
  for(let n=4;n<=50;n++){
    const kit=n===4?four:n===5?five:makeCases(n);
    for(const lesson of kit.lessons)for(const item of lesson.cases)for(const alg of item.algorithms){
      const {from,to,panel,line}=speedDrill(n,lesson,item,{alg});
      check(panel);
      const moves=parseAlg(alg,n);
      assert.ok(from>=0&&to<=moves.length&&to>from&&to-from<=4);
      assert.equal(line,moves.slice(from,to).map(m=>m.token).join(' '));
      assert.ok(panel.includes(line));
    }
    for(let i=0;i<6;i++)check(walkPanel(n,i));
    for(let i=0;i<(n===4?6:n===5?8:9);i++)check(blindPanel(n,i));
    if(n>=6)for(let d=2;d<=Math.floor(n/2);d++)check(depthPanel(n,d,d===2?'Rw':d+'Rw'));
  }
  const odd=makeCases(7).lessons.find(l=>l.id==='NX_PARITY_END');
  assert.match(speedDrill(7,odd,odd.cases[0],{alg:odd.cases[0].algorithms[0]}).panel,/нечётном/);
  const own=speedDrill(4,four.lessons[0],four.lessons[0].cases[0],{alg:'R',grip:'x'});
  assert.match(own.panel,/перехвата x/);
});

test('Связка · selected case, setup preview, pause and full continuation',async t=>{
  const dom=new JSDOM('<div></div>',{url:'https://rg2.local'}),w=dom.window;
  const host=w.document.querySelector('div'),q=s=>host.querySelector(s);
  for(const key of ['window','document','localStorage','AbortController']){
    const prior=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value:w[key],configurable:true});
    t.after(()=>prior?Object.defineProperty(globalThis,key,prior):delete globalThis[key]);
  }
  t.after(()=>w.close());
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLCanvasElement.prototype.getContext=()=>null;
  const error=console.error;
  t.mock.method(console,'error',(...args)=>{if(!args.join(' ').includes('THREE.WebGLRenderer: Error creating WebGL context.'))error(...args);});
  const controller=new w.AbortController(),lesson=four.lessons.find(l=>l.id==='BEGIN_4X4-6');
  let view;
  lessonPage(four,host,{player:(el,o)=>view=player(4,el,o),signal:controller.signal,esc:s=>s,icon:()=>'',star:()=>'',
    topics:[['parity','Паритеты'],['next','Далее']]},lesson);
  q('summary').click();
  q('[data-case="1"]').click();
  assert.ok(q('details').open);
  const item=lesson.cases[1],alg=item.algorithms[0],moves=parseAlg(alg,4);
  const {to}=speedDrill(4,lesson,item,{alg});
  const before=four.start(four.caseSetup(item));
  const queue=[];
  t.mock.method(globalThis,'setTimeout',callback=>queue.push(callback));
  q('[data-demo]').click();
  q('[data-speed-run]').click();
  async function flush(){
    let count=0;
    while(queue.length){assert.ok(++count<100);queue.shift()();await Promise.resolve();}
  }
  await flush();
  assert.equal(q('[data-demo]').textContent,'Показать установку');
  assert.equal(q('.fv-count').textContent,to+' / '+moves.length);
  assert.deepEqual(view.getState(),Uint8Array.from(applyAlg(before,4,moves.slice(0,to))));
  q('[data-fv=play]').click();
  await flush();
  assert.deepEqual(view.getState(),Uint8Array.from(applyAlg(before,4,moves)));
  controller.abort();
});
