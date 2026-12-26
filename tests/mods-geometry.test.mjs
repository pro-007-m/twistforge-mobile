import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../data/mods/engine.mjs';
import {geometry,scene,frameScene,digits} from '../data/mods/geometry.mjs';
import {lessons} from '../data/mods/lessons.mjs';
import {options,initial} from '../data/mods/course.mjs';
import {homeView,raster,gesture} from '../data/skewb/render.mjs';
import {applyAlg,SOLVED,FACE_NAMES} from '../data/solver/core.mjs';
const {dot,map,apply,move,inverse,solved,slots,ids,basis,moves,isSolved,domino}=E;
function volume(f){return f.reduce((s,{points:p,tag})=>tag==='digit'?s:s+p.slice(1,-1).reduce((a,v,i)=>a+dot(p[0],E.cross(v,p[i+2]))/6,0),0)}
const key=v=>v.map(t=>Math.round(t*1e7)).join(',');
function unmatched(fs){
 const edges=new Map();
 for(const {points:p,tag} of fs)if(tag!=='digit')for(let i=0;i<p.length;i++){
   const a=key(p[i]),b=key(p[(i+1)%p.length]),k=a<b?a+'/'+b:b+'/'+a;
   edges.set(k,(edges.get(k)||0)+(a<b?1:-1));
 }
 return [...edges.values()].filter(Boolean).length;
}


test('Each physical part has a closed, oriented shell. Cubes, tetrahedron, cylinder and prism partition their envelopes',()=>{
 const b={MIRROR:1/3,AXIS:1/3,GHOST:.312,WINDMILL:.374,FISHER:.438,BRICK:.325,SUDOKU:1/3,PYRAMORPHIX:.324,PRISMA:.433,CYLINDER:1/3};
 const totals={BRICK:8*1.24*.96*.81,PYRAMORPHIX:8/3*(Math.sqrt(3)*.83)**3,PRISMA:8-4*(1-.433)**2,CYLINDER:96*Math.tan(Math.PI/48)};
 for(const id of ids){
   const parts=geometry(id);
   assert.equal(parts.length,id===domino?18:26);
   for(const fs of parts){
     assert.ok(fs.some(f=>f.sticker>=0),id);
     assert.equal(unmatched(fs),0,id);
     assert.ok(volume(fs)>0,id);
     for(const f of fs)assert.ok(f.points.flat().every(Number.isFinite));
   }
   const total=parts.reduce((s,fs)=>s+volume(fs),0);
   if(id in b)assert.ok(Math.abs(total+(2*b[id])**3-(totals[id]??8))<1e-7,id+' '+total);
   if(id===domino)assert.ok(Math.abs(total-16/3)<1e-7);
 }
 for(const s of digits)assert.equal([...s].sort().join(''),'123456789');
});

test('The solved-state predicate matches independent comparison of every transformed coloured patch',()=>{
 for(const id of ids.filter(v=>v!=='GEAR')){
  const gs=geometry(id);
  const sig=(i,k)=>gs[i].filter(f=>f.tag).map(f=>f.color+f.points.map(v=>key(map(k,v))).sort().join(';')).sort().join('|');
  const originals=new Set(gs.map((_,i)=>sig(i,0)));
  for(const [i,h] of slots(id).entries())for(let k=0;k<24;k++){
   if(dot(h,h)===1&&dot(map(k,h),h)!==1)continue; // fixed centres
   assert.equal(E.equivalent(id,h,k),originals.has(sig(i,k)),id+' '+i+' '+k);
  }
 }
 assert.ok(isSolved(apply(solved('CYLINDER'),"U D'")));
 assert.ok(!isSolved(apply(solved('PYRAMORPHIX'),lessons.PYRAMORPHIX[1].setup)));
});

test('24 exact rotations, inverse moves, legal periods and agreement with independent 3×3 facelet engine',()=>{
 assert.equal(basis.length,24);
 for(const [x,y,z] of basis)assert.equal(dot(E.cross(x,y),z),1);
 for(const id of ids){
  const home=solved(id);
  let s=home,ref=SOLVED;
  for(const t of moves(id)){
   const period=id==='GEAR'?12:t.endsWith('2')?2:4;
   let a=s;
   for(let j=1;j<=period;j++){a=move(a,t);assert.equal(JSON.stringify(a)===JSON.stringify(s),j===period,id+' '+t);}
   assert.deepEqual(move(move(s,t),E.invert(t)),s);
   s=move(s,t);
   assert.equal(new Set(slots(id).map((h,i)=>key(map(s.p[i],h)))).size,s.p.length);
   if(id!==domino&&id!=='GEAR'){
    ref=applyAlg(ref,t);
    assert.equal(E.facelets(s),Array.from(ref,v=>FACE_NAMES[v]).join(''));
   }
  }
  assert.deepEqual(apply(s,inverse(id,moves(id))),home);
 }
 assert.throws(()=>E.parse(domino,'R'));assert.throws(()=>E.parse('GEAR','U2'));
 assert.deepEqual(E.angles('GEAR','U',[1,0,1]),[1,1]);
 assert.deepEqual(E.angles('GEAR','U',[1,1,1]),[2,0]);
});

function same(a,b){
 assert.equal(a.length,b.length);
 for(let i=0;i<a.length;i++){
  const p=a[i].points,q=b[i].points;
  assert.equal(a[i].sticker,b[i].sticker);assert.equal(p.length,q.length);
  for(let j=0;j<p.length;j++)for(let k=0;k<3;k++)assert.ok(Math.abs(p[j][k]-q[j][k])<1e-7);
 }
}
test('Every animated step of every lesson is rigid, starts and ends at the exact logical pose',()=>{
 assert.equal(ids.length,14);
 assert.equal(Object.values(lessons).flat().length,105);
 for(const id of ids){
  const previews=new Set();
  for(const l of lessons[id]){
   const {alg,start,validate,result}=options(id,l);
   assert.ok(!isSolved(start),l.id);assert.ok(l.pause>0&&l.pause<alg.length);
   assert.deepEqual(start,apply(solved(id),initial(id,l)));
   assert.deepEqual(result,solved(id));assert.deepEqual(validate(l.alg),alg);
   assert.throws(()=>validate(''));assert.throws(()=>validate('X'));
   let s=start;
   const pix=raster(scene(s),100,homeView(id),undefined,true).pix;
   assert.ok(pix.filter((v,i)=>i%4===3&&v>0).length>850);
   previews.add(Buffer.from(pix).toString('base64'));
   for(const t of alg){
    const next=move(s,t),a=scene(s,t,0),b=scene(s,t,.45);
    same(a,scene(s));same(scene(s,t,1),scene(next));
    assert.equal(a.length,b.length);
    for(let i=0;i<a.length;i++){
     const span=({points:p})=>Math.hypot(...E.add(p[0],E.mul(p[1],-1)));
     assert.ok(Math.abs(span(a[i])-span(b[i]))<1e-7);
    }
    s=next;
   }
   assert.deepEqual(s,solved(id));
  }
  assert.equal(previews.size,lessons[id].length,id);
  if(id!=='GEAR'&&id!==domino)for(const t of moves(id))same(frameScene(solved(id),t,1),frameScene(move(solved(id),t)));
 }
});

test('Swiping a rendered detail selects a legal turn and reversing the swipe reverses the move',()=>{
 for(const id of ids){
  const s=solved(id),view=homeView(id),buf=raster(scene(s),150,view);
  let found=0;
  for(let u=2;u<19;u++)for(let v=2;v<19;v++){
   const swipe=d=>gesture(s,view,buf,u/20,v/20,d,0,E),t=swipe(20);
   if(!t)continue;
   found++;assert.ok(moves(id).includes(t));assert.equal(swipe(-20),E.invert(t));
  }
  assert.ok(found>12,id);
 }
});
