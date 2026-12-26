import {apply, inverse, isSolved, moves, parse, slots, solved, targets} from './engine.mjs';

// Keep the plan in the mechanism's coordinates. The player can orbit the
// camera without changing either the next move or a previously proved stage.
const fail=()=>{throw new Error('Проверьте положение деталей. Ходы не приводят к допустимой сборке.');};
const same=(p,q)=>p.length===q.length&&p.every((v,i)=>v===q[i]);
const key=p=>String.fromCharCode(...p);
const compose=(a,b)=>{
  const c=new Uint8Array(a.length);
  for(let i=0;i<c.length;i++)c[i]=a[b[i]];
  return c;
};
const invert=p=>{
  const q=new Uint8Array(p.length);
  for(let i=0;i<q.length;i++)q[p[i]]=i;
  return q;
};
const family=id=>['SKEWB','TW_SKEWB','CONTAINER'].includes(id);
const cache=new Map();
function model(id){
  if(cache.has(id))return cache.get(id);
  const list=slots(id), home=solved(id), identity=home.p;
  const indices=test=>list.flatMap((s,i)=>test(s)?[i]:[]);
  const anchor=list.findIndex(s=>s.kind==='corner'&&s.piece.every(v=>v===1));
  const gens=moves(id).map(t=>{
    const p=apply(home,[t]).p;
    return {t,p,q:invert(p),back:inverse(id,[t])[0],base:t.replace("'","")};
  }).filter(g=>!family(id)||g.p[anchor]===anchor);
  const axis=indices(s=>s.kind===(id==='CLOVER'?'edge':'corner'));
  const centers=indices(s=>s.kind==='center');
  const data={id,list,identity,anchor,gens,axis,centers};
  cache.set(id,data);
  return data;
}

// A rigid rotation is not a puzzle move. Fix the +++ corner to choose the
// unique reference frame, and quotient the two unmarked lid orientations.
function referenceFrames({id,p},m){
  return targets(id).filter(t=>!family(id)||p[m.anchor]===t[m.anchor])
    .map(t=>({t,relative:compose(invert(t),p)}))
    .filter(({relative})=>{
      // Each 120° move has even sign on the oriented centre addresses.
      if(id!=='TW_SKEWB'&&id!=='CONTAINER')return true;
      let parity=0;
      for(const i of m.centers)for(const j of m.centers)if(j<i&&relative[j]>relative[i])parity^=1;
      return !parity;
    });
}

// Exact bounded meet-in-the-middle search. A node stores a word from home.
// The reverse side grows strictly by depth; reject neighbouring turns on the
// same axis (one shorter move always exists). No history is used in search.
function shortRoute(m,frames){
  const {id,identity,gens}=m;
  const bound=id==='SKEWB'||id==='IVY'?11:family(id)?10:6;
  const radius=Math.floor(bound/2);
  for(const g of gens)if(frames.some(({relative})=>same(relative,g.q)))return [g.t];
  if(!m.back){
    m.back=new Map([[key(identity),[]]]);
    let layer=[{p:identity,path:[]}];
    for(let d=0;d<radius;d++){
      const next=[];
      for(const a of layer)for(const g of gens){
        if(g.base===a.base)continue;
        const p=compose(a.p,g.p), k=key(p);
        if(m.back.has(k))continue;
        const path=[...a.path,g.t];
        m.back.set(k,path);
        if(d+1<radius)next.push({p,path,base:g.base});
      }
      layer=next;
    }
  }
  const path=[];
  function walk(p,left,prev){
    if(!left){
      const tail=m.back.get(key(p));
      return tail?[...path,...inverse(id,tail)]:null;
    }
    for(const g of gens){
      if(g.base===prev)continue;
      path.push(g.t);
      const found=walk(compose(p,g.p),left-1,g.base);
      path.pop();
      if(found)return found;
    }
    return null;
  }
  for(let depth=0;depth<=bound-radius;depth++){
    let best=null;
    for(const {relative} of frames){
      const path=walk(relative,depth);
      if(path&&(!best||path.length<best.length))best=path;
    }
    if(best)return best;
  }
  return null;
}

// Skewb and its shape modifications. A single sticker address determines
// the whole corner (the two orbits of four corners never mix). Five
// addresses therefore encode the bottom layer without losing orientation.
// Use six bits per address, since the longest array has 36 entries.
function layerTable(m){
  if(m.table)return m.table;
  const {identity,list,gens}=m;
  const bottom=m.axis.filter(i=>list[i].normal[1]===-1);
  const center=m.centers.find(i=>list[i].normal[1]===-1);
  const [a,b,c,d]=bottom;
  const project=q=>q[a]+(q[b]<<6)+(q[c]<<12)+(q[d]<<18)+(q[center]<<24);
  // Two bottom corners per tetrahedral orbit. With the +++ anchor held,
  // one orbit offers 3 then 2 free locations, the other 4 then 3. Each
  // location has three poses. This bound does not rely on permutation parity.
  const capacity=9*6*12*9*m.centers.length, width=identity.length;
  const parent=new Uint32Array(capacity), via=new Uint8Array(capacity), depth=new Uint8Array(capacity);
  const seen=new Map([[project(identity),0]]), loops=new Map();
  const forward=new Uint8Array(capacity*width), backward=new Uint8Array(capacity*width);
  forward.set(identity);backward.set(identity);
  function trace(index){
    const word=new Array(depth[index]);
    while(index){
      word[depth[index]-1]=gens[via[index]].t;
      index=parent[index];
    }
    return word;
  }
  // Only nine addresses remain free after fixing the bottom: one per
  // upper corner and one per other centre. A base-36 integer is exact here
  // (36^9 < 2^53). The map stores paths rather than full permutations.
  const free=m.axis.filter(i=>list[i].normal[1]===1);
  for(const i of m.centers){
    if(list[i].normal[1]!==-1&&(!list[i].tangent||list[i].tangent.includes(1)))free.push(i);
  }
  if(free.length!==9)fail();
  const label=p=>free.reduce((k,i)=>k*width+p[i],0), home=label(identity);
  for(let n=0;n<seen.size;n++){
    const off=n*width;
    for(let move=0;move<gens.length;move++){
      const g=gens[move];
      if(n&&gens[via[n]].back===g.t)continue;
      const q=g.q;
      const mark=q[forward[off+a]]+(q[forward[off+b]]<<6)+(q[forward[off+c]]<<12)+
        (q[forward[off+d]]<<18)+(q[forward[off+center]]<<24);
      const other=seen.get(mark);
      if(other===undefined){
        const index=seen.size, pos=index*width;
        if(index>=capacity)fail();
        for(let i=0;i<width;i++){
          const j=q[forward[off+i]];
          forward[pos+i]=j;backward[pos+j]=i;
        }
        parent[index]=n;via[index]=move;depth[index]=depth[n]+1;
        seen.set(mark,index);continue;
      }
      // Schreier generator. Two paths to the same projection, followed
      // in opposite directions, act only within the layer stabilizer.
      const target=other*width;
      let k=0;
      for(let i=0;i<free.length;i++)k=k*width+backward[off+g.p[forward[target+free[i]]]];
      const cost=depth[n]+1+depth[other];
      if(k===home||cost>=(loops.get(k)?.cost??Infinity))continue;
      loops.set(k,{cost,n,g,other});
    }
  }
  const group=new Map([[key(identity),{p:identity,word:[]}]]), all=[group.get(key(identity))], basis=[];
  const candidates=[...loops.values()].sort((a,b)=>a.cost-b.cost);
  for(const {n,g,other,cost} of candidates){
    const p=new Uint8Array(width);
    for(let i=0;i<width;i++)p[i]=backward[n*width+g.p[forward[other*width+i]]];
    const k=key(p), old=group.get(k);
    if(old&&old.word.length<=cost)continue;
    const word=[...trace(n),g.t,...inverse(m.id,trace(other))];
    if(old){old.word=word;continue;}
    // Grow only when a generator enlarges the subgroup. This avoids
    // retaining a dense transition matrix on Android.
    const previous=all.length, start=basis.length;
    basis.push({p,word},{p:invert(p),word:inverse(m.id,word)});
    for(let i=0;i<all.length;i++)for(let j=i<previous?start:0;j<basis.length;j++){
      const r=compose(all[i].p,basis[j].p), label=key(r);
      if(group.has(label))continue;
      const option={p:r,word:all[i].word.concat(basis[j].word)};
      group.set(label,option);all.push(option);
    }
  }
  const options=all.sort((a,b)=>a.word.length-b.word.length);
  m.table={layer:p=>{
    const n=seen.get(project(invert(p)));
    return n===undefined?null:trace(n);
  },options,group};
  return m.table;
}

function layerPlan(m,{relative}){
  const {id,list,axis,centers}=m, table=layerTable(m);
  const result=[];
  let p=relative;
  function stage(title,tip,word){
    if(!word)fail();
    if(!word.length)return;
    p=compose(p,apply(solved(id),word).p);
    result.push({title,tip,moves:word});
  }
  function place(test){
    const match=table.options.find(option=>test(option.p));
    if(!match)fail();
    return match.word;
  }
  const layer=table.layer(p);
  if(!layer)fail();
  stage('Нижняя сторона','Соберите четыре нижних угла вокруг центра. Сверьте боковые цвета каждой пары. Держите головоломку в исходном хвате.',inverse(id,layer));
  if(!table.group.has(key(p)))fail();
  const finish=()=>table.group.get(key(invert(p)))?.word;
  if(id==='SKEWB'){
    stage('Верхние углы','Разверните верхние углы. После всей связки нижняя сторона снова будет собрана.',place(q=>axis.every(i=>p[q[i]]===i)));
    stage('Центры','Сравните каждый центр с четырьмя углами вокруг него. Проверьте и грань сзади.',finish());
  }else{
    stage('Места центров','Сопоставьте каждый центр с его местом по нижним углам. Направление боковых деталей проверим отдельно.',
      place(q=>centers.every(i=>same(list[p[q[i]]].piece,list[i].piece))));
    stage('Разворот центров',id==='CONTAINER'?'Совместите обе цветные половины боковых центров с соседними треугольниками.':'Следите за наклоном каждой боковой детали. После связки изгибы должны продолжать друг друга.',
      place(q=>centers.every(i=>p[q[i]]===i)));
    stage('Верхние углы','Разверните оставшиеся углы. К концу связки центры вернутся на свои места.',finish());
  }
  if(!same(p,m.identity))fail();
  return result;
}

// Ivy, Redi and Clover in cubic shape. First orient the independent pivots.
// A commutator of adjacent turns cycles exactly three secondary pieces.
// Conjugating these cycles explores every triple inside its actual orbit.
function threeCycles(m){
  if(m.cycles)return m.cycles;
  const {id,gens,axis,identity}=m;
  const seen=new Set(), queue=[];
  function add(p,inside,outside){
    const mark=key(p);
    if(seen.has(mark)||same(p,identity))return;
    const changed=[];
    for(let i=0;i<p.length;i++)if(i!==p[i])changed.push(i);
    if(changed.length!==(id==='REDI'?6:3)||axis.some(i=>p[i]!==i))fail();
    const word=outside?[outside.t,...inside,outside.back]:inside;
    seen.add(mark);queue.push({p,changed,word});
  }
  for(const a of gens)for(const b of gens){
    const word=[a.t,b.t,a.back,b.back];
    add(apply(solved(id),word).p,word);
  }
  for(const {p,word} of queue)for(const g of gens){
    add(compose(g.p,compose(p,g.q)),word,g);
  }
  m.cycles=queue;
  return queue;
}

function pivotPlan(m,{relative}){
  const {id,axis,gens,identity}=m, result=[], first=[];
  let p=relative;
  while(axis.some(i=>p[i]!==i)){
    let best;
    for(const g of gens){
      if(!axis.some(i=>p[i]!==i&&p[g.p[i]]===i))continue;
      const q=compose(p,g.p), score=q.reduce((n,x,i)=>n+(x===i),0);
      if(!best||best.score<score)best={score,q,t:g.t};
    }
    if(!best||first.length>=axis.length)fail();
    first.push(best.t);p=best.q;
  }
  if(first.length)result.push(id==='CLOVER'
    ?{title:'Ориентация рёбер',tip:'Каждый полуоборот разворачивает одно ребро. Лепестки пока могут менять места.',moves:first}
    :{title:'Ориентация углов',tip:'Поверните каждый указанный угол один раз. После этого все цвета на углах должны совпасть по граням.',moves:first});
  const name={REDI:'рёбер',IVY:'центров',CLOVER:'лепестков'}[id];
  for(let n=1;!same(p,identity);n++){
    let best;
    for(const cycle of threeCycles(m)){
      const {p:q,changed,word}=cycle;
      if(changed.some(i=>p[i]===i))continue;
      const gain=changed.reduce((count,i)=>count+(p[q[i]]===i),0);
      if(gain&&(!best||gain>best.gain||gain===best.gain&&word.length<best.word.length))best={q,gain,word};
    }
    if(!best)fail();
    p=compose(p,best.q);
    const setup=(best.word.length-4)/2;
    const tip=setup?'Сначала сделайте установку «'+best.word.slice(0,setup).join(' ')+'». После четырёх ходов в середине верните установку в обратном порядке.':
      'Проследите за тремя деталями. Первые два поворота смещают их, последние два восстанавливают ориентацию осевых деталей.';
    result.push({title:'Цикл '+name+' · '+n,tip,moves:best.word});
  }
  return result;
}

function plan(m,frames,mode){
  if(mode==='auto'){
    const word=shortRoute(m,frames);
    if(word)return {method:'Короткое решение',stages:[{title:'Сборка по позиции',tip:'Сохраняйте исходный хват. Сверяйте направление поворота по движению модели.',moves:word}]};
  }
  let best;
  for(const frame of frames){
    const stages=family(m.id)?layerPlan(m,frame):pivotPlan(m,frame);
    const length=stages.reduce((n,s)=>n+s.moves.length,0);
    if(!best||length<best.length)best={length,stages};
  }
  if(!best)fail();
  return {method:family(m.id)?'Сборка по слоям':'Ориентация и циклы',stages:best.stages};
}

export function calculate(state,mode='learn',history=null){
  const {id,p}=state,m=model(id);
  if(!p||p.length!==m.identity.length||new Set(p).size!==p.length||!p.every(x=>Number.isInteger(x)&&x>=0&&x<p.length))fail();
  if(!['auto','learn','reverse'].includes(mode))throw new Error('Неизвестный способ сборки.');
  if(isSolved(state))return {method:'Уже собрано',stages:[],total:0};
  if(mode==='reverse'&&!history)throw new Error('Для обратной формулы нужна запись скрамбла.');
  const result=mode==='reverse'
    ?{method:'Обратная формула',stages:[{title:'Отмена скрамбла',tip:'Начните с последнего хода и выполняйте каждый поворот в обратную сторону.',moves:inverse(id,history)}]}
    :plan(m,referenceFrames(state,m),mode);
  // Replay every emitted stage in the same engine used by the viewer.
  let current=state,total=0;
  for(const stage of result.stages){
    current=apply(current,stage.moves);total+=stage.moves.length;
  }
  if(!isSolved(current))fail();
  return {...result,total};
}

const aborted=()=>new DOMException('Поиск остановлен','AbortError');
async function dispatch(state,history,{mode='auto',signal}={}){
  if(signal?.aborted)throw aborted();
  if(typeof Worker==='function'&&mode!=='reverse'){
    let worker;
    try {worker=new Worker(new URL('./solve-worker.mjs',import.meta.url),{type:'module'});}catch{}
    if(worker){
      let cancel;
      const result=await new Promise((resolve,reject)=>{
        cancel=()=>reject(aborted());
        signal?.addEventListener('abort',cancel,{once:true});
        worker.onmessage=({data})=>data.error?reject(new Error(data.error)):resolve(data.result);
        worker.onerror=e=>{e.preventDefault();resolve(null);};
        worker.postMessage({state,mode});
      }).finally(()=>{signal?.removeEventListener('abort',cancel);worker.terminate();});
      if(result)return result;
    }
  }
  await new Promise(resolve=>setTimeout(resolve,0));
  if(signal?.aborted)throw aborted();
  return calculate(state,mode,history);
}
export async function solve(id,tokens,options){
  const history=parse(id,tokens);
  return dispatch(apply(solved(id),history),history,options);
}
export async function solveState({id,p},options){
  return dispatch({id,p:p.slice()},null,options);
}
