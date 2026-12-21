import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createPolyPuzzle,applyPolyAlg,isPolySolved} from '../data/puzzles/poly-core.mjs';
import {choices,fromScramble,normalizeMethod,planPyramid,cost,validateInput} from '../data/pyramid/solver-model.mjs';
import {layout,rotateTriangle,palette,scanOrder,unknown} from '../data/pyramid/solver-geometry.mjs';
import {identify,readTriangle,openPyramidCamera} from '../data/pyramid/camera.mjs';
import {mountSolver} from '../data/pyramid/solver.mjs';

const model=n=>createPolyPuzzle('pyramid',n);
const scramble="R U' L B' u";
async function verify(puzzle,original,method,base='auto'){
  const state=original.slice();
  const result=await planPyramid({size:puzzle.order,state,method,base});
  assert.deepEqual(state,original,'input was mutated');
  assert.ok(result.stages.length);
  assert.equal(result.stages.map(s=>s.alg).join(' '),result.alg);
  let current=original;
  for(const s of result.stages){
    assert.ok(s.title);
    assert.ok(s.variants.includes(s.alg));
    const expected=applyPolyAlg(current,puzzle,s.alg);
    assert.deepEqual(s.after,Uint8Array.from(expected));
    assert.deepEqual(s.metrics,s.variants.map(v=>cost(puzzle,v)));
    for(const option of s.variants)assert.deepEqual(applyPolyAlg(current,puzzle,option),expected,s.title);
    current=expected;
  }
  assert.ok(isPolySolved(current,puzzle),result.alg);
  return result;
}

test('Classic methods preserve the requested base colour even after a regrip',async()=>{
  const p=model(3),state=fromScramble(p,"Uv R U' L B' u");
  assert.deepEqual(cost(p,"Uv R U' L B' u"),{moves:4,tips:1,turns:1});
  assert.equal(normalizeMethod(3,'One-Flip'),'oneflip');
  assert.equal(normalizeMethod(3,'V-First'),'v');
  for(const method of choices(3)){
    const plan=await verify(p,state,method,2);
    if(method!=='optimal')assert.equal(plan.color,2);
    assert.equal(plan.overview.length,4);
    if(method!=='auto')assert.equal(plan.method,method);
  }
  assert.deepEqual((await planPyramid({size:3,state:p.solvedState()})).stages,[]);
});

test('Two-layer tips, both Master branches and bigger order groups solve from colours alone',async()=>{
  for(const size of [2,4,5,6,9,20]){
    const p=model(size);
    const alg=size===2?"Uv u l' r b":size===4?"3Lw U B 2U L' r u 3Bw Uv R'":"U R' 3Bw b";
    const state=fromScramble(p,alg);
    for(const method of choices(size)){
      const answer=await verify(p,state,method);
      assert.equal(answer.method,method);
      if(method==='reduction')assert.ok(answer.stages.some(s=>s.title.includes('крыльев')));
    }
  }
});

test('Errors reject incomplete, illegal or mismatched input',async()=>{
  const p=model(3),state=p.solvedState();
  assert.throws(()=>fromScramble(p,'R Q'));
  assert.throws(()=>fromScramble(p,'R '.repeat(2001)));
  assert.equal(validateInput(p,state.slice(1)).valid,false);
  for(const value of [unknown,2,7]){
    const bad=state.slice();bad[0]=value;
    assert.equal(validateInput(p,bad).valid,false);
    await assert.rejects(planPyramid({size:3,state:bad}));
  }
  for(const n of [2,3,4,5]){
    const m=model(n),bad=m.solvedState();
    const [a,b]=m.facelets.filter(f=>m.layerFor('U',f.index)===0).map(f=>f.index);
    [bad[a],bad[b]]=[bad[b],bad[a]];
    await assert.rejects(planPyramid({size:n,state:bad}));
  }
});
test('Every 2–20 face layout has the right tip, every polygon corresponds to exactly one physical sticker',()=>{
  for(let n=2;n<=20;n++){
    const p=model(n),faces=layout(p);
    const ids=Uint32Array.from(p.facelets,f=>f.index);
    assert.equal(new Set(faces.flat().map(c=>c.index)).size,4*n*n);
    for(const [id,cells] of faces.entries()){
      assert.equal(cells.length,n*n);
      assert.ok(cells.every(c=>p.facelets[c.index].faceIndex===id));
      assert.ok(cells.every(c=>c.points.flat().every(v=>v>=-1e-8&&v<=1+1e-8)));
      assert.equal(p.layerFor(id?'U':'B',id?cells[0].index:cells.at(-1).index),0);
      let state=ids;
      for(let j=0;j<3;j++)state=rotateTriangle(cells,state);
      assert.deepEqual(state,ids);
    }
  }
});

const rgb=palette.map(s=>s.substring(1).match(/../g).map(v=>parseInt(v,16)));
function synthetic(cells,state){
  const w=216,h=187,data=new Uint8ClampedArray(w*h*4);
  for(const {points,index} of cells){
    const edges=points.map(([x,y],i)=>{
      const [x2,y2]=points[(i+1)%3];
      return (px,py)=>(px-x)*(y2-y)-(py-y)*(x2-x);
    });
    for(let i=0;i<w*h;i++){
      const values=edges.map(fn=>fn((i%w+.5)/w,(Math.floor(i/w)+.5)/h));
      if(values.every(v=>v>.002)||values.every(v=>v<-.002))data.set([...rgb[state[index]],255],i*4);
    }
  }
  return data;
}
test('Scanner decodes all four views including the upside-down base and rejects flat backgrounds',()=>{
  const p=model(3),state=fromScramble(p,scramble),faces=layout(p);
  for(const f of scanOrder){
    const cells=faces[f],image=synthetic(cells,state),frame=readTriangle(image,cells);
    assert.equal(frame.ready,true);
    assert.deepEqual(frame.samples.map(identify),cells.map(c=>state[c.index]));
    for(let i=0;i<image.length;i+=4)image.set([...rgb[0],255],i);
    assert.equal(readTriangle(image,cells).ready,false);
    assert.ok(readTriangle(image.fill(130),cells).samples.every(s=>identify(s)===unknown));
  }
});
function domFor(t){
  const dom=new JSDOM('<main></main>',{pretendToBeVisual:true});
  const w=dom.window;
  const keys=['document','window','AbortController','navigator'];
  const old=keys.map(k=>Object.getOwnPropertyDescriptor(globalThis,k));
  keys.forEach(k=>Object.defineProperty(globalThis,k,{configurable:true,value:w[k]}));
  t.after(()=>{
    dom.window.close();
    keys.forEach((k,i)=>{if(old[i])Object.defineProperty(globalThis,k,old[i]);else delete globalThis[k];});
  });
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;};
  w.HTMLCanvasElement.prototype.getContext=()=>({clearRect(){}});
  return w;
}
const tick=()=>new Promise(resolve=>setTimeout(resolve,1));
test('Solver UI transfers input, validates the board, begins paused, replays a chosen option and restores the original position',async t=>{
  const w=domFor(t),host=w.document.querySelector('main');
  const p=model(3),controller=new AbortController();
  const el=q=>host.querySelector(q),btn=id=>el(`[data-pyr-action="${id}"]`);
  let player,lastCopy,lastVirtual;
  const ctx={size:3,signal:controller.signal,esc:s=>s,method:'v',scramble,
    player:(_,opts)=>{
      player={...opts,total:opts.alg.split(' ').length,seek(i){opts.onStep?.(i,this.total);},setState(v){this.state=v;},destroy(){}};
      return player;
    },
    copy:s=>lastCopy=s,virtual:(...args)=>lastVirtual=args
  };
  const dispose=mountSolver(host,ctx);
  assert.equal(el('#py-method').value,'v');
  assert.equal(btn('solve').disabled,false);
  btn('copy').click();assert.equal(lastCopy,scramble);
  btn('transfer').click();
  assert.equal(host.querySelectorAll('[data-pyr-cell]').length,36);
  btn('clear').click();
  assert.equal(btn('solve').disabled,true);
  el('[data-pyr-color="2"]').click();
  player.onSticker(0);assert.equal(player.state[0],2);
  el('[data-pyr-cell="1"]').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  assert.equal(player.state[1],2);
  btn('restore').click();btn('virtual').click();
  assert.deepEqual(lastVirtual,['',fromScramble(p,scramble)]);
  const base=el('[data-pyr-base="2"]');
  base.click();btn('solve').click();
  await tick();
  assert.ok(el('[data-pyr-stage]'),el('.py-report').textContent);
  assert.equal(player.autoplay,false);
  const old=player.verifiedEnd;
  el('[data-pyr-variant="1"]').click();
  assert.equal(player.autoplay,true);assert.deepEqual(player.verifiedEnd,old);
  btn('next').click();assert.equal(player.autoplay,false);
  assert.deepEqual(player.state,old);
  btn('copy-plan').click();
  assert.ok(isPolySolved(applyPolyAlg(lastVirtual[1],p,lastCopy),p));
  btn('reset').click();assert.deepEqual(player.state,lastVirtual[1]);
  btn('scramble').click();el('#py-alg').value='x*';el('#py-alg').dispatchEvent(new w.Event('input'));
  assert.equal(btn('solve').disabled,true);
  btn('random').click();assert.equal(btn('solve').disabled,false);
  controller.abort();dispose();assert.equal(host.children.length,0);
});
test('An aborted camera never retains a delayed permission stream',async t=>{
  domFor(t);
  const controller=new AbortController();
  let resolve,count=0,applied=false;
  const stream=new Promise(r=>resolve=r);
  Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:()=>stream}});
  const stop=openPyramidCamera(model(3),{signal:controller.signal,onApply:()=>{applied=true;}});
  assert.equal(document.querySelectorAll('.py-guide-grid polygon').length,9);
  controller.abort();stop();
  resolve({getTracks:()=>[{stop(){count++;}}]});
  await tick();
  assert.equal(count,1);
  assert.equal(applied,false);
  assert.equal(document.querySelector('dialog'),null);
});

test('Four stable camera views survive review, manual correction and solve handoff',async t=>{
  const w=domFor(t),p=model(3),faces=layout(p),state=fromScramble(p,scramble);
  const controller=new AbortController(),images=scanOrder.map(f=>synthetic(faces[f],state));
  const track=new w.EventTarget();
  let stopped=0,frame=0,time=0,read,accepted;
  track.stop=()=>{stopped++;};
  const stream={getTracks:()=>[track],getVideoTracks:()=>[track]};
  Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>stream}});
  const nativeSetInterval=globalThis.setInterval;
  t.mock.method(globalThis,'setInterval',(fn,ms,...rest)=>{
    if(ms===115){read=fn;return;}
    return nativeSetInterval(fn,ms,...rest);
  });
  t.mock.method(performance,'now',()=>time);
  w.HTMLCanvasElement.prototype.getContext=()=>({clearRect(){},drawImage(){},getImageData(){return {data:images[frame]};}});
  w.HTMLMediaElement.prototype.play=async()=>{};
  const close=openPyramidCamera(p,{signal:controller.signal,check:s=>validateInput(p,s),onApply:(s,solve)=>accepted={s,solve}});
  t.after(close);
  const el=q=>document.querySelector(q);
  const video=el('video');
  Object.defineProperties(video,{videoWidth:{value:1280},videoHeight:{value:720},readyState:{value:3},currentTime:{get:()=>time/1000}});
  await tick();
  for(frame=0;frame<4;frame++){
    time+=1400;
    for(let i=0;i<6;i++){time+=115;read();}
  }
  assert.equal(stopped,1);
  const solve=el('[data-pyr-scan="solve"]');
  assert.ok(!el('.py-camera-review').hidden);
  assert.equal(solve.disabled,false);
  const target=el('[data-pyr-cell="2"]');
  const paint=i=>{
    el(`[data-pyr-color="${i}"]`).click();
    target.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
  };
  paint(unknown);assert.equal(solve.disabled,true);
  paint(state[2]);assert.equal(solve.disabled,false);
  solve.click();
  assert.deepEqual(accepted,{s:state,solve:true});
  assert.equal(document.querySelector('dialog'),null);
});
