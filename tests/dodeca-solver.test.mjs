import test from 'node:test';
import assert from 'node:assert/strict';
import {createPolyPuzzle,applyPolyAlg,isPolySolved} from '../data/puzzles/poly-core.mjs';
import {startPosition,readPosition,shortPath,nextStep,scramble,solveRequest,verifyStage} from '../data/dodeca/solver-engine.mjs';
const model=size=>createPolyPuzzle('dodecahedron',size);

test('Each lesson opens its verified solution on the matching solver size',async()=>{
  const {lessonsFor}=await import('../data/dodeca/lessons.mjs');
  for(let n=2;n<=20;n++){
    const p=model(n),exercises=lessonsFor(n);
    for(const exercise of exercises){
      const {state,setup}=startPosition(p,exercise.setup);
      const step=await nextStep(p,state,{setup,exercises});
      assert.equal(step.stage,'LESSON',exercise.id);
      assert.equal(step.title,exercise.title);
      assert.ok(step.done);
    }
  }
});

test('Short solutions from colours alone, including inner and wide turns',async()=>{
  for(const [size,setup] of [[2,'A B C D'],[3,"A2 B A' D2"],[4,"2A Bw' C"],[5,"Cw G'"],[6,'2G D'],[7,'Jw F2'],[20,"L F2'"]]){
    const p=model(size),state=startPosition(p,setup).state;
    const step=await nextStep(p,state);
    assert.equal(step.stage,'SHORT');assert.ok(step.done);
    assert.ok(isPolySolved(applyPolyAlg(state,p,step.moves),p));
  }
});
test('Reject damaged positions, invalid bands, impossible or oversized inputs and false results',()=>{
  const p=model(4),state=p.solvedState();
  assert.throws(()=>readPosition(p,[...state,0]));
  const bad=state.slice();bad[bad.indexOf(0)]=1;
  assert.throws(()=>readPosition(p,bad));
  const x=state.indexOf(12),y=state.indexOf(2);
  [bad[x],bad[y]]=[bad[y],bad[x]];
  assert.throws(()=>readPosition(p,bad));
  assert.throws(()=>startPosition(p,'3A'));
  assert.throws(()=>startPosition(p,'(A B)2000'));
  assert.throws(()=>verifyStage(p,state,'B',{after:state}));
  assert.deepEqual(shortPath(p,state),[]);
});
test('Imported position, lesson matching, reversal and staged preview are replayable',async()=>{
  const size=3,p=model(size),setup="A B A' B'",base=startPosition(p,setup).state;
  const item={setup,title:'Практика',tip:'Проверка',alg:"B A B' A'"};
  const match=await nextStep(p,base,{exercises:[item]});
  assert.equal(match.stage,'LESSON');assert.ok(match.done);assert.equal(match.tip,item.tip);
  assert.equal(await nextStep(p,p.solvedState()),null);
  const turned=startPosition(p,'C2',base).state;
  assert.deepEqual(turned,applyPolyAlg(base,p,'C2'));
  const reverse=await nextStep(p,base,{mode:'reverse',setup});
  assert.equal(reverse.stage,'REVERSE');assert.ok(reverse.done);
  for await (const r of solveRequest({action:'preview',size,state:base,moves:['C2']}))assert.deepEqual(r.state,turned);
  const random=scramble(p);
  for await (const r of solveRequest({action:'prepare',size,setup:random}))assert.equal(r.setup,random);
});
test('Group solver finishes a complete nontrivial position without scramble history',async()=>{
  for(const size of [2,3,4]){
    const p=model(size);let state=startPosition(p,size===4?"A B C D 2D":"A B C D B' D2").state;
    let count=0;
    for await(const step of solveRequest({size,state,mode:'groups',action:'all'})){
      assert.deepEqual(applyPolyAlg(state,p,step.moves),step.end);
      state=step.end;count++;
    }
    assert.ok(count>0);assert.ok(isPolySolved(state,p));
  }
});

test('Solver controls validate moves, let the user follow a solution and preserve imported state',async()=>{
  const {JSDOM,VirtualConsole}=await import('jsdom');
  const dom=new JSDOM('<div id="mount"></div>',{pretendToBeVisual:true,url:'https://twistforge.local',virtualConsole:new VirtualConsole()});
  const old=Object.fromEntries(['window','document','AbortController'].map(k=>[k,globalThis[k]]));
  const {window}=dom;Object.assign(globalThis,{window,document:window.document,AbortController:window.AbortController});
  const errors=[];
  // jsdom has no GPU. Suppress only three.js diagnostics for the expected SVG fallback.
  const log=console.error;
  console.error=(...args)=>{if(!String(args[0]).includes('THREE.WebGLRenderer:'))log(...args);};
  window.addEventListener('error',e=>errors.push(e.message));
  try{
    const {mountSolver}=await import('../data/dodeca/solver.mjs');
    const host=window.document.querySelector('#mount');
    const q=id=>host.querySelector('[data-dds="'+id+'"]');
    const wait=async ready=>{
      const end=Date.now()+5500;
      while(!ready()){
        if(Date.now()>end)assert.fail('Timeout: '+q('status')?.textContent+' '+errors.join(', '));
        await new Promise(resolve=>setTimeout(resolve,12));
      }
    };
    let saved='',transferred;
    const context={size:3,copy:value=>{saved=value;},openVirtual:(n,s,state)=>{transferred=state;}};
    const dispose=mountSolver(host,context);
    q('scramble').value='?';q('solve').click();
    await wait(()=>q('status').classList.contains('dds-error'));
    q('clear').click();
    q('face-A').click();await wait(()=>!q('solve').disabled);
    assert.equal(q('scramble').value,'A');
    q('solve').click();await wait(()=>q('finish'));
    q('copy-part').click();
    assert.ok(isPolySolved(applyPolyAlg(startPosition(model(3),'A').state,model(3),saved),model(3)));
    q('finish').click();q('virtual').click();
    assert.ok(isPolySolved(transferred,model(3)));
    q('edit').click();q('mode').value='groups';
    q('scramble').value="A B D' C2";q('solve').click();
    await wait(()=>q('all'));
    q('all').click();await wait(()=>!q('solve').disabled&&q('copy-all'));
    q('copy-all').click();
    assert.ok(isPolySolved(applyPolyAlg(startPosition(model(3),"A B D' C2").state,model(3),saved),model(3)));
    dispose();
    assert.equal(host.childElementCount,0);
    const imported=startPosition(model(3),'B').state;
    const close=mountSolver(host,{...context,state:imported});
    await wait(()=>q('finish'));q('virtual').click();
    assert.deepEqual(transferred,imported);
    close();assert.deepEqual(errors,[]);
  }finally{console.error=log;dom.window.close();for(const [k,v] of Object.entries(old)){if(v===undefined)delete globalThis[k];else globalThis[k]=v;}}
});
