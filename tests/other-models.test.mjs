import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../data/other/engine.mjs';
import {options,initial} from '../data/other/course.mjs';
import {lessons,example} from '../data/other/lessons.mjs';
import {scene} from '../data/other/geometry.mjs';
import {raster,gesture,homeView} from '../data/skewb/render.mjs';
import {plan,solve} from '../data/other/solve.mjs';
import {getShape,shapeMoves,labels} from '../data/other/training.mjs';
import tables from '../data/other/orbits.mjs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const {ids,apply,parse,solved,sq,star,box,pent,inverse,scramble,isSolved}=E;
const point=v=>v.map(x=>Math.round(x*1e6)).join(':');
const signature=mesh=>mesh.filter(f=>!f.interior).map(f=>f.color+' '+f.points.map(point).sort().join(';')).sort();
function rigid(mesh){
  return mesh.map(({points:p})=>p.map((a,i)=>{
    const b=p[(i+1)%p.length];
    return Math.round(1e6*Math.hypot(...a.map((v,k)=>v-b[k])));
  }));
}
function shell(mesh){
  const edges=new Map();
  for(const f of mesh){
    assert.ok(f.points.length>=3&&f.points.flat().every(Number.isFinite));
    const ps=f.points.map(point);
    for(let i=0;i<ps.length;i++){
      const id=[ps[i],ps[(i+1)%ps.length]].sort().join('/');
      edges.set(id,(edges.get(id)||0)+1);
    }
  }
  for(const [k,count] of edges)assert.equal(count%2,0,'open edge '+k);
}
test('Distinct sector widths, slash guard on both sides, star centre and independent cuts',()=>{
  const s=solved(sq);
  assert.throws(()=>apply(s,'(-1,0) /'),/верхнего/);
  assert.throws(()=>apply(s,'(0,1) /'),/нижнего/);
  assert.throws(()=>parse(sq,'(7,0)'),/Предел/);
  assert.throws(()=>parse(star,'(4,0)'),/Предел/);
  assert.deepEqual(apply(s,'/').p.slice(0,6),[16,16,15,13,13,12]);
  assert.deepEqual(apply(s,'//'),s);
  assert.deepEqual(apply(s,'( 1, 0 )/ /(-1,0)'),s);
  assert.equal(getShape().seen.size,3678);
  const x=apply(solved(star),'/ (3,0) / (3,0) / (3,0)');
  assert.deepEqual(x.p.slice(0,12),solved(star).p.slice(0,12));
  assert.equal(isSolved(x),false);
  assert.equal(isSolved(apply(solved(star),'(1,-1)')),true);
});
test('Every reachable aligned Square-1 shape returns to alternating edges and corners',()=>{
  for(const ts of getShape().seen.values()){
    const s=apply(solved(sq),ts);
    assert.ok(E.legal(s,'/'));
    const end=apply(s,shapeMoves(s));
    for(let i=0;i<24;i+=3){
      assert.equal(end.p[i]%3,0);
      assert.equal(end.p[i+1],end.p[i+2]);
      assert.equal(end.p[i+1]%3,1);
    }
  }
});
test('Cuboid axes, Pentacle 5-fold disks, one tip and two sectors per cap',()=>{
  for(const f of 'RLFB')assert.throws(()=>parse(box,f),/180/);
  for(const id of ids)for(const t of E.moves(id)){
    const p=E.permutation(id,t);
    assert.deepEqual([...p].sort((a,b)=>a-b),E.seq(p.length));
    assert.deepEqual(apply(apply(solved(id),[t]),inverse(id,[t])),solved(id));
  }
  for(const f of 'URFDLB'){
    const small=f.toLowerCase(),p=apply(solved(pent),f).p;
    const changed=p.flatMap((v,i)=>v!==i&&i>=24?[i]:[]);
    assert.equal(changed.length,12);
    assert.equal(changed.filter(i=>(i-24)%10<5).length,4);
    assert.deepEqual(apply(solved(pent),Array(5).fill(small)),solved(pent));
    assert.deepEqual(apply(solved(pent),Array(4).fill(f)),solved(pent));
    assert.ok(isSolved(apply(solved(pent),small)));
  }
});
test('All 26 lesson positions, personal inputs, image sources and rigid intermediate poses',()=>{
  assert.equal(Object.values(lessons).flat().length,26);
  for(const id of ids){
    const home=scene(solved(id));
    assert.equal(signature(home).length,({SQUARE:46,SQ_STAR:40,CUBOID_2X2X3:32,PENTACLE:90})[id]);
    shell(home);
    for(const l of lessons[id]){
      const {start,alg,result,validate}=options(id,l);
      assert.ok(!isSolved(start)&&isSolved(result),l.id);
      assert.deepEqual(validate(l.alg),alg);
      assert.throws(()=>validate(''));
      assert.ok(l.pause<alg.length&&l.steps.length>=2);
      let s=start;
      for(const token of alg){
        const next=apply(s,[token]),begin=scene(s),last=scene(s,token,1);
        assert.deepEqual(signature(begin),signature(scene(s,token,0)),l.id);
        assert.deepEqual(signature(last),signature(scene(next)),l.id+' '+token);
        const mid=scene(s,token,.48);
        shell(mid);
        assert.deepEqual(rigid(begin),rigid(mid),l.id+' '+token);
        s=next;
      }
    }
  }
});
test('Preview icons are regenerated from exact positions without image drift',()=>{
  const script=fileURLToPath(new URL('../tools/build-other-art.mjs',import.meta.url));
  assert.match(execFileSync(process.execPath,[script,'--check'],{encoding:'utf8'}),/30 Other/);
});
test('Physical order and stabilizer orbits agree independently of word choice',()=>{
  for(const id of ids){
    const rows=tables[id];
    for(let i=0;i<rows.length;i++)for(const [k,w] of Object.entries(rows[i])){
      const p=apply(solved(id),w).p;
      assert.equal(p[labels[id][i]],+k);
      for(const g of labels[id].slice(0,i))assert.equal(p[g],g);
    }
  }
});
test('Short paths from position and slice control match the physical half',()=>{
  for(const [id,line] of [[sq,'(1,0) / (3,0) /'],[star,'(2,-1) / (2,1) /'],[box,"L2 U E' B2"],[pent,"L u2 B r'"]]){
    const s=apply(solved(id),line),r=plan(s);
    assert.ok(r.total<=4, id+' '+r.total);
    assert.ok(isSolved(apply(s,r.stages.flatMap(g=>g.moves))));
    if(E.ring(id)){
      const n=E.unitCount(id);
      assert.equal(E.movesSlot(id,'/',2*n),true);
      assert.equal(E.movesSlot(id,'/',2*n+1),false);
      for(const code of ['Slash','NumpadDivide'])assert.equal(E.keyboard(id,null,{code}),'/');
    }
  }
});
test('State-only solver, lesson demos, inverse and compact modes',async()=>{
  let seed=127;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(const id of ids){
    for(let i=0;i<100;i++){
      const ts=scramble(id,1+i%24,rand),s=apply(solved(id),ts);
      const {stages}=plan({id,p:s.p.slice()});
      assert.ok(isSolved(apply(s,stages.flatMap(g=>g.moves))),id+' '+i);
      assert.deepEqual(apply(s,inverse(id,ts)),solved(id));
    }
    const ts=parse(id,example(id));
    for(const mode of ['learn','auto','reverse']){
      const r=await solve(id,ts,{mode});
      assert.ok(isSolved(apply(apply(solved(id),ts),r.stages.flatMap(g=>g.moves))));
      if(mode==='learn')assert.ok(r.stages.length>1);
    }
    await assert.rejects(solve(id,ts,{signal:AbortSignal.abort()}),{name:'AbortError'});
  }
});
test('Swipe targets use the displayed slots, remain opaque and stay in the frame',()=>{
  for(const id of ids){
    const state=solved(id),v=homeView(id),mesh=scene(state),b=raster(mesh,240,v);
    let valid=0;
    for(let i=0;i<b.slots.length;i+=81)if(b.slots[i]>=0){
      const x=(i%240+.5)/240,y=(Math.floor(i/240)+.5)/240;
      const t=gesture(state,v,b,x,y,15,50,E);
      if(!t)continue;
      assert.ok(E.moves(id).includes(t));
      assert.ok(E.legal(state,t));valid++;
    }
    assert.ok(valid>50,id);
    for(const x of [0,239])for(let i=0;i<240;i++)assert.equal(b.pix[(i*240+x)*4+3],0);
    for(const f of mesh)for(const pt of f.points)assert.ok(Math.hypot(...pt)<1.932);
  }
});

import {pairs,splitHome,demos,merge} from '../data/other/pairing.mjs';
test('Square-2 wedge profiles fit, preserve orientation and align with the Square-1 solver',()=>{
  const home=splitHome(),mesh=scene(home);
  shell(mesh);
  assert.equal(signature(mesh).length,54);
  assert.equal(pairs(home).length,8);
  assert.deepEqual(merge(home),solved(sq));
  assert.equal(new Set(home.p.slice(0,24)).size,24);
  const split=apply(home,'(-1,0) /');
  assert.ok(pairs(split).length<8);
  assert.throws(()=>merge(split),/восемь/);
  const exchange=apply(home,demos[1].tokens);
  assert.deepEqual(exchange.p.map((v,i)=>v===i?-1:i).filter(i=>i>=0),[0,11,12,23]);
  const insert=apply(home,demos[0].tokens);
  assert.equal(insert.p[12],5);
  assert.deepEqual(insert.p.slice(13),home.p.slice(13));
  for(const d of demos){
    let s=d.from;
    assert.ok(pairs(s).length<8);
    for(const t of d.tokens){
      const next=apply(s,[t]),mid=scene(s,t,.5);
      shell(mid);assert.deepEqual(rigid(scene(s)),rigid(mid));
      assert.deepEqual(signature(scene(s,t,1)),signature(scene(next)));
      s=next;
    }
    assert.equal(pairs(s).length,8);
    const reduced=merge(s);
    assert.deepEqual(reduced,apply(solved(sq),d.target));
    const moves=plan(reduced).stages.flatMap(g=>g.moves);
    assert.deepEqual(apply(s,moves),home);
  }
  let seed=123;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<100;i++){
    const ts=scramble(sq,i%17+1,rand);
    const pos=apply(home,ts);
    assert.deepEqual(merge(pos),apply(solved(sq),ts));
    assert.deepEqual(apply(pos,inverse(sq,ts)),home);
  }
});
