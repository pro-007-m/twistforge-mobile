import test from 'node:test';
import assert from 'node:assert/strict';
import {solved,slots,scene,apply} from '../data/skewb/engine.mjs';
import {jumble} from '../data/skewb/jumble.mjs';

const puzzle=solved('CLOVER'), parts=slots(puzzle.id);
const panels=(progress,state=puzzle)=>jumble(state,progress).filter(f=>f.sticker>=0).sort((a,b)=>a.slot-b.slot);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const dot=([a,b,c],[d,e,f])=>a*d+b*e+c*f;
const cross=([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d];
const near=(a,b)=>Math.hypot(...sub(a,b))<1e-8;
const average=ps=>[0,1,2].map(i=>ps.reduce((s,p)=>s+p[i],0)/ps.length);

test('Clover fold is a three-cycle with two adjacent protruding petals',()=>{
  assert.throws(()=>jumble(solved('SKEWB'),.5),/Clover/);
  const before=panels(0), after=panels(.5);
  const moved=[],upright=[];
  assert.equal(after.length,48);
  for(const f of after){
    const orig=before[f.slot], from=average(orig.points), to=average(f.points);
    if(Math.hypot(...sub(to,from))<.01)continue;
    assert.equal(parts[f.slot].kind,'petal');
    assert.ok(Math.abs(from[1]-1)<1e-8);
    const address=p=>[Math.sign(p[0]),Math.sign(p[2])].join(',');
    moved.push(address(from)+' → '+address(to));
    if(f.points.some(p=>p[1]>1.5))upright.push(address(to));
  }
  assert.deepEqual(moved.sort(),['-1,1 → 1,1','1,-1 → -1,1','1,1 → 1,-1']);
  assert.deepEqual(upright.sort(),['1,-1','1,1']);
});

test('Every Clover partial turn engages four petals and the two stickers of one edge',()=>{
  const state=apply(puzzle,'L R UL FR'),initial=state.p.slice();
  for(let i=0;i<8;i++){
    const moving=panels((i+.5)/8,state).filter(f=>f.moving);
    const edge=moving.filter(f=>parts[f.slot].kind==='edge');
    assert.equal(moving.length,6);
    assert.equal(edge.length,2);
    for(const f of edge)assert.deepEqual(parts[f.slot].piece, [0,2,5,7].includes(i)?[0,1,1]:[1,1,0]);
  }
  for(const t of [0,1])assert.deepEqual(jumble(state,t),scene(state));
  // Sample just inside both endpoints too, so a hard reset at t=1 cannot mask a bad inverse.
  for(const t of [1e-9,.032,.125,.246,.31,.375,.457,.49]){
    const back=panels(1-t,state);
    for(const f of panels(t,state)){
      assert.equal(back[f.slot].sticker,state.p[f.slot]);
      assert.ok(f.points.every((p,i)=>near(p,back[f.slot].points[i])));
    }
  }
  assert.deepEqual(state.p,initial);
});

test('The Clover inset follows a rigid full-size backing through all eight turns',()=>{
  const original=panels(0);
  for(let i=1;i<32;i++){
    const all=jumble(puzzle,i/32);
    for(const f of all.filter(f=>f.sticker>=0&&parts[f.slot].kind==='petal')){
      const backing=all.find(g=>g.slot===f.slot&&g.sticker===-1&&g.points.length===f.points.length);
      assert.ok(backing);
      for(let j=1;j<f.points.length;j++){
        const distance=p=>Math.hypot(...sub(p.points[j],p.points[0]));
        assert.ok(Math.abs(distance(backing)-distance(original[f.slot]))<1e-8);
        assert.ok(Math.abs(distance(f)-.991*distance(backing))<1e-8);
      }
    }
  }
});

// Intersect a boundary segment with the true panel plane, then use an even-odd
// point-in-polygon test. Triangulating by a fan creates false positives for
// the concave edge stickers. Shared seams and tangencies count as contact.
function plane(f){
  const p=f.points, a=p[0], k=Math.floor(p.length/3);
  const n=cross(sub(p[k],a),sub(p[2*k],a));
  const size=Math.hypot(...n);
  assert.ok(size>1e-4);
  const normal=n.map(c=>c/size), d=dot(normal,a);
  const major=n.map(Math.abs).indexOf(Math.max(...n.map(Math.abs)));
  return {...f,normal,d,x:(major+1)%3,y:(major+2)%3};
}
function inside(p,{points,x,y}){
  let odd=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const a=points[i],b=points[j];
    if((a[y]>p[y])!==(b[y]>p[y])&&p[x]<a[x]+(p[y]-a[y])*(b[x]-a[x])/(b[y]-a[y]))odd=!odd;
  }
  return odd;
}
function penetrates(a,b){
  let prev=a.points.at(-1),d0=dot(b.normal,prev)-b.d;
  for(const v of a.points){
    const d1=dot(b.normal,v)-b.d;
    if((d0>1e-8&&d1< -1e-8)||(d0< -1e-8&&d1>1e-8)){
      const t=d0/(d0-d1);
      if(inside(v.map((x,i)=>prev[i]+(x-prev[i])*t),b))return true;
    }
    prev=v;d0=d1;
  }
  return false;
}
test('Clover inlays clear adjacent stickers across the fold and return',()=>{
  for(let frame=1;frame<240;frame++){
    const fs=panels(frame/240).map(plane);
    for(const a of fs)for(const b of fs){
      if(a.slot===b.slot)continue;
      if(penetrates(a,b))assert.fail('Panel '+a.slot+' crosses '+b.slot+' at frame '+frame);
    }
  }
});
