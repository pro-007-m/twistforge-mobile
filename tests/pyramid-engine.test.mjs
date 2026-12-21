import assert from 'node:assert/strict';
import {applyPolyAlg,createPolyPuzzle,parsePolyAlg} from '../data/puzzles/poly-core.mjs';
import {analyze3,cases3,check3,solve3} from '../data/pyramid/engine.mjs';
import {distances,tables} from '../data/pyramid/engine-tables.mjs';

const p=createPolyPuzzle('pyramid',3),goal=p.solvedState(),axes=['U','L','R','B'];
const apply=(state,alg)=>applyPolyAlg(state,p,alg);
const bases=[0,1,2,3],methods=['lbl','v','l4e','keyhole','oneflip','oka'];
const edges=['UL','UR','UB','LR','LB','RB'];
const stickers=Object.fromEntries(edges.map(edge=>[edge,p.facelets.filter(f=>
  [...edge].every(a=>p.layerFor(a,f.index)===1)).map(f=>f.index)]));
const centers=axes.map(a=>p.facelets.filter(f=>p.layerFor(a,f.index)===1&&
  axes.filter(b=>p.layerFor(b,f.index)===1).length===1).map(f=>f.index));
const fixed=(state,target,edge)=>stickers[edge].every(i=>state[i]===target[i]);
const center=(state,target,base)=>centers[base].every(i=>state[i]===target[i]);
const oriented=(state,target)=>bases.every(b=>center(state,target,b));
const bottom=base=>edges.filter(e=>!e.includes(axes[base]));
const top=base=>edges.filter(e=>e.includes(axes[base]));
const count=(state,target,list)=>list.filter(e=>fixed(state,target,e)).length;
let plans=0,replays=0;

// Each edge of the state graph changes the proposed distance by at most
// one, and every nonzero state has a descent to the unique origin. These
// give matching lower and upper bounds without repeating the solver BFS.
const t=tables(p),dist=distances(t),histogram=[];
assert.equal(dist.length,933120);
assert.equal(dist[0],0);
for(let s=0;s<dist.length;s++){
  const d=dist[s];
  histogram[d]=(histogram[d]||0)+1;
  let descent=s===0;
  for(let m=0;m<8;m++){
    const n=t.next(s,m);
    if(t.next(n,m^1)!==s||Math.abs(dist[n]-d)>1)assert.fail('Invalid transition at '+s);
    if(dist[n]===d-1)descent=true;
  }
  if(!descent)assert.fail('Missing shortest path at '+s);
}
assert.deepEqual(histogram,[1,8,48,288,1728,9896,51808,220111,480467,166276,2457,32]);

function verifyVariants(item,state,expected){
  assert.equal(new Set(item.variants).size,item.variants.length);
  for(const alg of item.variants){
    assert.ok(alg);
    assert.deepEqual(apply(state,alg),expected,item.title+' '+alg);
    replays++;
  }
}
function verifyBeginner(item,limit=8){
  assert.equal(typeof item.beginner,'string');
  assert.ok(item.variants.includes(item.beginner));
  const tokens=item.beginner.split(' ');
  assert.ok(tokens.length>0&&tokens.length<=limit&&tokens.length%4===0);
  const inverse=m=>m.endsWith("'")?m[0]:m+"'";
  for(let i=0;i<tokens.length;i+=4){
    const [a,b,c,d]=tokens.slice(i,i+4);
    assert.notEqual(a[0],b[0]);
    assert.equal(c,inverse(a));
    assert.equal(d,inverse(b));
  }
}
function verifyArrows(state,hint){
  const pair=(s,e)=>stickers[e].map(i=>s[i]).sort().join('');
  const arrows=[...hint.matchAll(/([ULRB]{2}) → (?=([ULRB]{2}))/g)];
  for(const [,from,to] of arrows)assert.equal(pair(state,from),pair(goal,to),hint);
  assert.equal(arrows.length,edges.filter(e=>pair(state,e)!==pair(goal,e)).length,hint);
}

// Enumerate the orbits using actual facelet turns, including regrips for
// the second L3E set. No member may occur under two different case numbers.
const catalog=cases3(p);
for(const [group,size,coverage,keep,turn] of [
  ['l4e',35,95,['LB','RB'],'U'],['l3e',5,11,bottom(0),'U'],['keyhole',5,11,top(0),'Uv']
]){
  const items=catalog[group],seen=new Set();
  assert.equal(items.length,size);
  assert.equal(new Set(items.map(item=>item.hint)).size,size);
  for(const item of items){
    const state=apply(goal,item.setup);
    verifyVariants(item,state,goal);
    verifyArrows(state,item.hint);
    if(group!=='l4e')verifyBeginner(item);
    assert.equal(item.variants[0].split(' ').length,solve3(p,state,{method:'optimal'}).moves);
    const orbit=new Map();
    for(const setup of [item.setup,turn+"' "+item.setup+' '+turn,turn+' '+item.setup+' '+turn+"'"]){
      const start=apply(goal,setup);
      assert.ok(oriented(start,goal));
      assert.equal(count(start,goal,keep),keep.length);
      assert.ok(!p.isSolved(start));
      orbit.set(start.join(''),start);
    }
    assert.equal(orbit.size,item.orbit);
    for(const [key,start] of orbit){
      assert.ok(!seen.has(key));
      seen.add(key);
      for(const method of group==='keyhole'?['keyhole','oneflip','oka']:[group==='l4e'?'l4e':'lbl']){
        const result=solve3(p,start,{method,base:0});
        assert.deepEqual(result.stages.map(s=>s.id),[group==='l4e'?'l4e':'l3e']);
        const [stage]=result.stages;
        if(group!=='l4e')verifyBeginner(stage);
        verifyVariants(stage,start,goal);
        verifyArrows(start,stage.hint);
      }
    }
  }
  assert.equal(seen.size,coverage);
}

function verifyPlan(input,method,base='auto'){
  const copy=input.slice(),plan=solve3(p,input,{method,base});
  assert.deepEqual(input,copy);
  if(base!=='auto')assert.equal(plan.base,base);
  if(method!=='auto')assert.equal(plan.method,method);
  const target=plan.goal,b=plan.base,low=bottom(b),high=top(b);
  let state=input;
  for(const stage of plan.stages){
    assert.equal(stage.variants[0],stage.alg);
    const next=apply(state,stage.alg);
    verifyVariants(stage,state,next);
    if(stage.id==='l3e'){
      verifyBeginner(stage,plan.method==='v'?12:8);
      assert.ok(oriented(state,target));
      if(plan.method==='lbl')assert.equal(count(state,target,low),3);
      else if(plan.method==='v')assert.ok(count(state,target,edges)>=3);
      else assert.equal(count(state,target,high),3);
    }
    if(stage.id==='v'||stage.id==='l4e'){
      const v=stage.id==='v'?next:state;
      assert.ok(oriented(v,target)&&count(v,target,low)>=2);
    }
    if(plan.method==='lbl'&&stage.id.startsWith('edge')){
      assert.ok(count(next,target,low)>=Number(stage.id.at(-1)));
      for(const e of low)if(fixed(state,target,e))assert.ok(fixed(next,target,e));
    }
    state=next;
  }
  assert.deepEqual(state,target);
  assert.deepEqual(apply(input,plan.alg),target);
  const tokens=parsePolyAlg(plan.alg,p);
  assert.equal(plan.total,tokens.length);
  assert.equal(plan.tips,tokens.filter(m=>m.layers.length===1).length);
  assert.equal(plan.moves,plan.total-plan.tips);
  plans++;
  return plan;
}

const hardest="B L B L U' L B' R U L' U'";
// Every prefix of a shortest scramble is shortest. Independent tips
// must never change the core distance or be charged as full turns.
for(let n=0;n<=11;n++){
  const input=apply(goal,hardest.split(' ').slice(0,n).join(' ')+" u r' b l'");
  const plan=verifyPlan(input,'optimal');
  assert.equal(plan.moves,n);
  assert.equal(plan.tips,4);
}
let seed=0x5dca324a;
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const samples=['','r u',hardest,"Uv R L' B U' L B' b r'",...Array.from({length:8},()=>
  Array.from({length:22},()=>axes[Math.floor(random()*4)]+(random()<.5?"'":'')).join(' '))];
for(const scramble of samples){
  const input=apply(goal,scramble),check=check3(p,input),overview=analyze3(p,input);
  assert.ok(check.valid);
  assert.deepEqual(overview.map(o=>o.base),bases);
  assert.deepEqual(overview.map(o=>o.color),check.colors);
  const shortest=verifyPlan(input,'optimal').moves;
  const scores=[];
  for(const row of overview){
    const v=apply(input,row.setup);
    assert.ok(oriented(v,check.goal)&&count(v,check.goal,bottom(row.base))>=2);
    assert.equal(row.moves,parsePolyAlg(row.setup,p).length);
    assert.equal(row.total,row.moves+solve3(p,v,{method:'optimal'}).moves);
    const candidates=methods.map(method=>verifyPlan(input,method,row.base));
    assert.equal(candidates[2].moves,row.total);
    const best=Math.min(...candidates.map(c=>c.moves));
    assert.ok(best>=shortest);
    assert.equal(verifyPlan(input,'auto',row.base).moves,best);
    scores.push(best);
  }
  assert.equal(verifyPlan(input,'auto').moves,Math.min(...scores));
}
for(const [alias,key] of [['Top First','keyhole'],['V-First','v'],['1flip','oneflip']])
  assert.equal(solve3(p,apply(goal,hardest),{method:alias}).method,key);
assert.throws(()=>solve3(p,goal,{method:'invalid'}));
assert.throws(()=>solve3(p,goal,{base:4}));
assert.ok(!check3(p,goal.slice(1)).valid);
const flipped=goal.slice(),[a,b]=stickers.UL;
[flipped[a],flipped[b]]=[flipped[b],flipped[a]];
assert.match(check3(p,flipped).message,/нечётное/);
const swapped=goal.slice();
for(let j=0;j<2;j++){
  const x=stickers.UL[j],y=stickers.UR[j];
  [swapped[x],swapped[y]]=[swapped[y],swapped[x]];
}
assert.match(check3(p,swapped).message,/перестановка/);
console.log(JSON.stringify({pass:true,states:dist.length,diameter:histogram.length-1,plans,replays,
  cases:Object.fromEntries(Object.entries(catalog).map(([k,v])=>[k,v.length]))}));
