import test from 'node:test';
import assert from 'node:assert/strict';
import {apply,axis,ids,inverse,isSolved,moves,movesSlot,parse,scene,scramble,slots,solved,targets} from '../data/skewb/engine.mjs';
import {shapeScene} from '../data/notation/shapes.mjs';
import {jumble} from '../data/skewb/jumble.mjs';

const expected={
  SKEWB:    {slots:30,pieces:14,goals:12,moving:15,stickers:30,axes:8},
  TW_SKEWB: {slots:36,pieces:14,goals:48,moving:18,stickers:34,axes:8},
  IVY:      {slots:18,pieces:10,goals:1,moving:6,stickers:18,axes:4},
  REDI:     {slots:48,pieces:20,goals:1,moving:9,stickers:48,axes:8},
  CLOVER:   {slots:48,pieces:36,goals:1,moving:6,stickers:48,axes:12},
  CONTAINER:{slots:36,pieces:14,goals:48,moving:18,stickers:18,axes:8}
};
const dot=([x,y,z],[a,b,c])=>x*a+y*b+z*c;
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const point=v=>v.map(x=>Math.round(x*1e7)).join(',');
const shape=points=>points.map(point).sort().join('/');
const skin=faces=>faces.filter(f=>f.sticker!==-1).map(f=>f.sticker+'@'+f.color+'@'+shape(f.points)).sort();
const piece=s=>s.kind+s.piece+(s.kind==='petal'?'@'+s.normal:'');
const same=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<1e-8);

function assertClosed(faces,owner){
  const borders=new Map();
  for(const f of faces){
    const vs=f.points.map(point), key=owner(f);
    for(let i=0;i<vs.length;i++){
      const a=vs[i],b=vs[(i+1)%vs.length];
      assert.notEqual(a,b);
      const k=key+'|'+[a,b].sort().join('/');
      borders.set(k,(borders.get(k)||0)+(a<b?1:-1));
    }
    const [a,b,c]=f.points,normal=cross(sub(b,a),sub(c,a));
    assert.ok(Math.hypot(...normal)>1e-9,'nondegenerate');
    for(const v of f.points)assert.ok(Math.abs(dot(normal,sub(v,a)))<1e-8,'planar');
  }
  for(const [key,value] of borders)assert.equal(value,0,key);
}
assert.deepEqual(ids,Object.keys(expected));
for(const id of ids){
  const home=solved(id), data=slots(id), all=moves(id), stats=expected[id];
  const word=Array.from({length:31},(_,i)=>all[(7*i+Math.floor(i/5))%all.length]);
  const mixed=apply(home,word);
  test(id+' addresses and legal turns',()=>{
    assert.equal(data.length,stats.slots);
    assert.equal(new Set(data.map(piece)).size,stats.pieces);
    assert.equal(targets(id).length,stats.goals);
    assert.equal(new Set(targets(id).map(v=>v.join(','))).size,stats.goals);
    for(const p of targets(id))assert.ok(isSolved({id,p}));
    assert.equal(all.filter(t=>!t.endsWith("'")).length,stats.axes);
    assert.equal(new Set(all.map(t=>point(axis(id,t)))).size,stats.axes);
    assert.deepEqual(apply(mixed,inverse(id,word)),home);
    assert.deepEqual(home,solved(id));
    for(const token of all){
      assert.ok(Math.abs(Math.hypot(...axis(id,token))-1)<1e-8);
      const next=apply(home,token);
      assert.ok(!isSolved(next));
      assert.deepEqual(next.p.slice().sort(),home.p);
      assert.equal(next.p.filter((v,i)=>v!==i).length,stats.moving);
      assert.deepEqual(apply(mixed,[token,...inverse(id,[token])]),mixed);
      assert.deepEqual(apply(mixed,Array(id==='CLOVER'?2:3).fill(token)),mixed);
      for(const [i,v] of next.p.entries()){
        assert.equal(movesSlot(id,token,i),v!==i);
        assert.equal(data[v].kind,data[i].kind);
      }
    }
    for(const n of [1,2,12,23]){
      const seq=scramble(id,n);
      assert.equal(seq.length,n);
      assert.ok(!isSolved(apply(home,seq)));
      assert.deepEqual(parse(id,seq.join(' ').toLowerCase().replaceAll("'",'′')),seq);
    }
    assert.throws(()=>parse(id,'???'));
    assert.throws(()=>parse(id,all[0]+"''"));
    assert.throws(()=>scramble(id,-1));
  });
  test(id+' closed rigid surfaces and animation endpoints',()=>{
    const rigid=id==='CONTAINER'||id==='TW_SKEWB';
    const start=scene(mixed);
    assert.equal(new Set(start.filter(f=>f.sticker>=0).map(f=>f.sticker)).size,stats.stickers);
    assertClosed(start,rigid?f=>piece(data[mixed.p[f.slot]]):()=>0);
    for(const token of all){
      const half=scene(mixed,token,.5);
      assertClosed(half,rigid?f=>piece(data[mixed.p[f.slot]]):f=>Number(f.moving));
      for(const f of half){
        if(f.sticker!==-1){
          assert.equal(mixed.p[f.slot],f.sticker);
          assert.equal(f.color,data[f.sticker].color);
        }
        assert.equal(f.moving,movesSlot(id,token,f.slot));
      }
      assert.deepEqual(skin(scene(mixed,token,0)),skin(start));
      assert.deepEqual(skin(scene(mixed,token,1)),skin(scene(apply(mixed,token))));
    }
  });
}
test('Compatibility with the rotation alphabet, including which stickers move',()=>{
  const codes={SKEWB:'R L U B F D',CONTAINER:'RU LU RD LD',IVY:'R L',REDI:'R L',CLOVER:'R L'};
  for(const [id,tokens] of Object.entries(codes)){
    for(const token of tokens.split(' ')){
      const ref=shapeScene('BASIC_'+id,token);
      assert.ok(same(axis(id,token),ref.turns[0].axis));
      const signature=f=>[shape(f.points),f.color,Number(f.moving??f.band)].join('/');
      const expected=ref.faces.filter(f=>f.color!=='#222837').map(signature).sort();
      const actual=scene(solved(id),token,0).filter(f=>f.sticker!==-1).map(signature).sort();
      assert.deepEqual(actual,expected);
    }
  }
});
test('Shape modifications need the correct side-centre orientation, but not lid orientation',()=>{
  for(const id of ['TW_SKEWB','CONTAINER']){
    const list=slots(id);
    for(const [i,s] of list.entries()){
      if(s.kind!=='center'||i%2)continue;
      const state=solved(id);
      [state.p[i],state.p[i+1]]=[state.p[i+1],state.p[i]];
      assert.equal(isSolved(state),s.normal[1]!==0);
    }
  }
});

// Intersect a moving edge with the opposing plane, then apply even-odd
// inclusion in the dominant projection (the edge caps are concave).
function pierces(points,face){
  const [a,b,c]=face;
  const n=cross(sub(b,a),sub(c,a));
  const drop=n.map(Math.abs).indexOf(Math.max(...n.map(Math.abs)));
  const x=(drop+1)%3, y=(drop+2)%3;
  for(let i=0;i<points.length;i++){
    const u=points[i],v=points[(i+1)%points.length];
    const d=dot(sub(u,a),n),e=dot(sub(v,a),n);
    if(d*e>=-1e-18)continue;
    const px=u[x]+(v[x]-u[x])*d/(d-e),py=u[y]+(v[y]-u[y])*d/(d-e);
    let inside=false;
    for(let k=0;k<face.length;k++){
      const l=face[k],r=face[(k+1)%face.length];
      if((l[y]>py)!==(r[y]>py)&&l[x]+(r[x]-l[x])*(py-l[y])/(r[y]-l[y])>px)inside=!inside;
    }
    if(inside)return true;
  }
  return false;
}

test('Clover partial-turn drill folds exactly two petals and retraces its steps',()=>{
  const state=solved('CLOVER');
  const visible=t=>jumble(state,t).filter(f=>f.sticker>=0);
  const initial=visible(0);
  const flat=f=>Math.abs(f.points[0][1]-1)<1e-8&&f.points.every(v=>Math.abs(v[1]-1)<1e-8);
  const upper=initial.filter(f=>flat(f)&&slots('CLOVER')[f.slot].kind==='petal').map(f=>f.slot);
  assert.equal(upper.length,4);
  assert.equal(visible(.5).filter(f=>upper.includes(f.slot)&&!flat(f)).length,2);
  for(let i=1;i<=240;i++){
    const t=i/480,fs=visible(t);
    const moving=fs.filter(f=>f.moving),fixed=fs.filter(f=>!f.moving);
    assert.equal(moving.length,6);
    assert.equal(fixed.length,42);
    for(const a of moving)for(const b of fixed){
      assert.ok(!pierces(a.points,b.points)&&!pierces(b.points,a.points));
    }
    if(i%20===0)assert.deepEqual(skin(fs),skin(visible(1-t)));
  }
  assert.deepEqual(skin(initial),skin(visible(1)));
  assert.deepEqual(state,solved('CLOVER'));
  assert.throws(()=>jumble(solved('SKEWB'),.5));
});
