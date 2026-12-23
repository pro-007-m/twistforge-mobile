import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createPolyPuzzle,applyPolyAlg,invertPolyAlg} from '../data/puzzles/poly-core.mjs';
import {createTrack,mountPlayer} from '../data/dodeca/player.mjs';
import {art,faceView,projection,maskState} from '../data/dodeca/art.mjs';

test('Thumbnails show the same front-facing stickers as the player, with a bounded path count',()=>{
  for(const n of [2,3,4,5,7,20]){
    const p=createPolyPuzzle('minx',n),setup=n>=4?"A D2' 2E":"A D2' E";
    const state=applyPolyAlg(p.solvedState(),p,setup);
    const svg=art(n,setup);
    assert.equal(svg,art(n,state));
    assert.notEqual(svg,art(n));
    assert.doesNotMatch(svg,/NaN|undefined|Infinity/);
    const {visible}=projection(p);
    assert.equal(svg.match(/M-?\d/g).length,p.hull.filter(visible).length+p.facelets.filter(f=>!f.hidden&&visible(f)).length);
    assert.ok(svg.match(/<path/g).length<=13);
    const count=group=>maskState(p,p.solvedState(),group).filter(v=>v<12).length;
    assert.equal(count('corners'),60);
    if(n>2)assert.equal(count('edges'),60*(n-2));
    if(n===3)assert.equal(count('centers'),12);
  }
  assert.throws(()=>art(3,'<script>'));
});
test('Inspecting any face rotates the geometry AND move axes, without changing a layer or sticker ID',()=>{
  const p=createPolyPuzzle('minx',4);
  for(const face of p.hull){
    const view=faceView(p,face.id),front=view.hull[face.index];
    const {project,visible}=projection(view);
    assert.ok(visible(front));
    assert.ok(Math.hypot(...project(front.center))<1e-8);
    const move='2'+face.id;
    assert.deepEqual(view.moveInfo(move).affectedIndices,p.moveInfo(move).affectedIndices);
    assert.deepEqual(view.moveInfo(move).axis,front.normal);
    for(const f of view.facelets)assert.ok(Math.abs(f.center.reduce((a,x,i)=>a+x*f.normal[i],0)-1)<1e-7);
  }
});
test('Setup, mask, scrub and exact reverse replay use the same positions, including slices and broad turns',()=>{
  for(const size of [2,3,4,6,9,20]){
    const q=createPolyPuzzle('minx',size),alg=size>=4?"A2 D' 2D E2 Dw' L K":"A2 D' C E2 F' L K";
    const setup=invertPolyAlg(alg,q),t=createTrack({size,setup,alg,focus:'changed'});
    const initial=applyPolyAlg(q.solvedState(),q,setup),mask=maskState(q,initial,'changed');
    const exact=createTrack({size,state:initial,alg:t.moves,verifiedEnd:q.solvedState()});
    for(const index of [1,5,2,7,6,0,4]){
      t.seek(index);exact.seek(index);
      const interval=t.moves.slice(0,index);
      assert.deepEqual(t.state,applyPolyAlg(initial,q,interval));
      assert.deepEqual(exact.state,t.state);
      assert.deepEqual(t.visible,applyPolyAlg(mask,q,interval));
    }
    assert.throws(()=>t.seek(8));assert.throws(()=>t.seek(-1));
  }
});

test('Offline fallback: named face views, clickable moves, pause/resume at the inclusive drill boundary and abort',async()=>{
  const {window:w}=new JSDOM('<main/>',{pretendToBeVisual:true});
  const old=Object.getOwnPropertyDescriptor(globalThis,'AbortController');
  Object.defineProperty(globalThis,'AbortController',{configurable:true,value:w.AbortController});
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const root=w.document.querySelector('main'),controller=new w.AbortController();
  const events=[];
  try{
    const p=mountPlayer(root,{size:3,setup:"D' C' B' A'",alg:'A B C D',focus:'changed',signal:controller.signal,onChange:e=>events.push(e)});
    const control=key=>root.querySelector(`[data-dv="${key}"]`);
    assert.equal(p.length,4);
    root.querySelector('select').value='3';
    await delay(55);
    assert.ok(root.querySelector('.ddv-fallback svg'));
    control('bottom').click();await delay(60);
    assert.ok(!root.querySelector('.ddv-labels').lastElementChild.hidden);
    control('face').click();control('home').click();control('colors').click();
    assert.equal(control('colors').getAttribute('aria-pressed'),'true');
    root.querySelector('[data-goto="2"]').click();assert.equal(p.index,2);
    assert.equal(p.drill(0,2),false);assert.equal(p.drill(2,3),true);
    p.pause();await delay(240);assert.equal(p.index,1);
    p.play();
    for(let i=0;i<60&&p.playing;i++)await delay(40);
    assert.deepEqual(events.at(-1),{index:3,total:4,playing:false,done:false});
    p.play();
    for(let i=0;i<60&&p.playing;i++)await delay(40);
    assert.equal(p.index,4);assert.ok(events.at(-1).done);
    assert.deepEqual(p.getState(),createPolyPuzzle('minx',3).solvedState());
    p.play();controller.abort();await delay(230);
    assert.equal(root.children.length,0);
    assert.equal(p.index,0);p.dispose();
  }finally{
    controller.abort();w.close();
    if(old)Object.defineProperty(globalThis,'AbortController',old);
    else delete globalThis.AbortController;
  }
});
