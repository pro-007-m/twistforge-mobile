import {sq,star,box,pent,apply,solved,isSolved,inverse,parse,permutation,seq,moves,legal,ring,unitCount,format} from './engine.mjs';
import {labels,shapeMoves,compress} from './training.mjs';
import orbits from './orbits.mjs';
import {lessons} from './lessons.mjs';
const fail=()=>{throw Error('Не удалось подтвердить решение этой позиции. Проверьте исходную ориентацию.')};
const colour=k=>Math.floor((k-24)/10);
const cycleSets=[];
// Conjugate two short commutators to any ordered triple. The first moves
// three tips (and may displace sectors). The second never changes tips.
function cycles(layer){
  if(cycleSets[layer])return cycleSets[layer];
  const seed=parse(pent,layer?"U f U' F d F' U f' U' F d' F'":"R u R' f R u' R' f'");
  const cells=seq(60).map(i=>24+i).filter(i=>Math.floor((i-24)%10/5)===layer);
  const effect=apply(solved(pent),seed).p;
  const [a]=cells.filter(i=>i!==effect[i]),b=effect[a],c=effect[b];
  if(effect[c]!==a||cells.filter(i=>i!==effect[i]).length!==3)fail();
  const encode=(i,j,k)=>(i*84+j)*84+k,records=new Map(),queue=[];
  const set=(i,j,k,path)=>{
    for(const key of [encode(i,j,k),encode(j,k,i),encode(k,i,j)])records.set(key,path);
    queue.push([i,j,k,path]);
  };
  const ops=moves(pent).map(t=>[t,permutation(pent,t)]);
  set(a,b,c,[]);
  for(let n=0;n<queue.length;n++){
    const [i,j,k,path]=queue[n];
    for(const [t,p] of ops)if(!records.has(encode(p[i],p[j],p[k])))set(p[i],p[j],p[k],path.concat(t));
  }
  if(records.size!==30*29*28)fail();
  return cycleSets[layer]={cells,seed,get:(i,j,k)=>records.get(encode(i,j,k))};
}
function restoreDisks(state,layer,emit){
  const {cells,seed,get}=cycles(layer);
  for(let n=0;n<30;n++){
    const s=state(),wrong=i=>colour(s.p[i])!==colour(i),missing=cells.filter(wrong);
    if(!missing.length)return;
    const i=missing[0];
    let best;
    for(const j of missing)if(colour(s.p[j])===colour(i))for(const k of cells){
      if(k===i||k===j||!wrong(k)&&colour(s.p[i])!==colour(k))continue;
      const path=get(i,j,k);
      const score=10*((colour(s.p[k])!==colour(j))+(colour(s.p[i])!==colour(k))+(!wrong(k)))+path.length;
      if(!best||score<best.score)best={score,path};
    }
    if(!best)fail();
    const word=compress(pent,[...inverse(pent,best.path),...seed,...best.path]);
    const title=(layer?'Сектора':'Лучи')+' · '+'URFDLB'[colour(i)];
    emit(title,layer?'Проверьте цвет между соседними лучами. Углы и лучи сохранятся.':'Верните треугольники к цвету центрального пятиугольника. Сектора проверим позже.',word);
    if(cells.filter(j=>colour(state().p[j])!==colour(j)).length>=missing.length)fail();
  }
}
const lower=['Нижний слой','Сравните нижние углы и две боковые наклейки каждого из них.'];
const upper=['Верхний слой','Верхние углы должны продолжить боковые цвета нижних.'];
const steps={
  [sq]:[[4,'Нижние углы','Отследите четыре широких детали снизу.'],[8,'Верхние углы','У широких деталей проверьте обе боковые наклейки.'],[12,'Нижние рёбра','Расставьте узкие детали нижнего слоя между углами.'],[16,'Верхние рёбра','Если осталась одиночная пара, восстановите чётность через смену формы.'],[17,'Пояс','Длинные и короткие стороны пояса должны совпасть.']],
  [star]:[[6,'Нижние лучи','Сведите синие лучи в один слой и проверьте боковые цвета.'],[12,'Верхние лучи','Сопоставьте пары на обеих сторонах каждого луча.'],[13,'Центр','Совместите половинки центрального диска.']],
  [box]:[[4,...lower],[8,...upper],[12,'Средний ряд','Верните четыре детали среднего ряда к своим боковым цветам.']],
  [pent]:[[4,...lower],[8,...upper]]
};
// Join two legal two-turn searches. Collapse indistinguishable Pentacle
// colours, but retain the exact widths/identities of Square-1 pieces.
const nearHome=new Map();
function neighbourhood(start){
  const {id}=start, alphabet=moves(id);
  if(ring(id)){
    const n=unitCount(id);
    alphabet.length=0;alphabet.push('/');
    for(let i=1-n/2;i<=n/2;i++)for(let j=1-n/2;j<=n/2;j++)
      if(i||j)alphabet.push(format(i,j));
  }
  if(id===pent)for(const f of 'urfdlb')alphabet.push(f+'2',f+"2'");
  const key=s=>String.fromCharCode(...(id===pent?s.p.map((v,i)=>i<24?v:24+colour(v)):s.p));
  const result=new Map([[key(start),[]]]);
  const visit=(s,line)=>{
    for(const t of alphabet){
      if(t[0]===line[0]?.[0]||!legal(s,t))continue;
      const next=apply(s,[t]),k=key(next),path=line.concat(t);
      if(!result.has(k)||result.get(k).length>path.length)result.set(k,path);
      if(!line.length)visit(next,path);
    }
  };
  visit(start,[]);
  return result;
}
function shortRoute(start){
  const {id}=start;
  if(!nearHome.has(id))nearHome.set(id,neighbourhood(solved(id)));
  const home=nearHome.get(id);
  let best;
  for(const [key,line] of neighbourhood(start)){
    const end=home.get(key);
    if(!end||best&&line.length+end.length>=best.length)continue;
    const candidate=compress(id,line.concat(inverse(id,end)));
    if(isSolved(apply(start,candidate)))best=candidate;
  }
  return best;
}
export function plan(start,mode='learn'){
  const {id}=start,stages=[];
  if(isSolved(start))return {method:'Уже собрано',stages:[],total:0};
  for(const entry of lessons[id]){
    const ts=parse(id,entry.alg);
    let end;
    try{end=apply(start,ts);}catch{continue;}
    if(!isSolved(end))continue;
    const k=entry.pause;
    const parts=k&&mode==='learn'?[ts.slice(0,k),ts.slice(k)]:[ts];
    return {method:'Учебная позиция',total:ts.length,stages:parts.map((moves,i)=>({title:i?'Завершение':entry.title,tip:entry.steps[i],moves}))};
  }
  const direct=shortRoute(start);
  if(direct)return {method:'Короткая сборка',total:direct.length,stages:[{
    title:'Завершение',tip:'Проверьте положение деталей после последнего хода.',moves:direct
  }]};
  let state=start;
  function emit(title,tip,ts){
    if(!ts.length)return;
    state=apply(state,ts);
    const previous=stages.at(-1);
    if(previous?.title===title&&previous.moves.length<28)previous.moves=compress(id,previous.moves.concat(ts));
    else stages.push({title,tip,moves:ts});
  }
  if(!isSolved(state)&&id===sq)emit('Возврат к кубу','Найдите свободный разрез на обоих слоях. В конце углы и рёбра чередуются.',shapeMoves(state));
  for(let i=0;i<labels[id].length&&!isSolved(state);i++){
    const goal=labels[id][i],at=state.p.indexOf(goal);
    if(at===goal)continue;
    const line=orbits[id][i][at];
    if(!line)fail();
    const [,title,tip]=steps[id].find(([end])=>i<end);
    emit(title,tip,parse(id,line));
    if(state.p[goal]!==goal)fail();
  }
  if(id===pent&&!isSolved(state))for(const layer of [0,1])restoreDisks(()=>state,layer,emit);
  if(!isSolved(state))fail();
  if(mode==='auto'){
    const compact=compress(id,stages.flatMap(g=>g.moves));
    return {method:'По позиции',stages:[{title:'Сборка',tip:'Соседние повороты объединены.',moves:compact}],total:compact.length};
  }
  return {method:'По этапам',stages:stages.filter(s=>s.moves.length),total:stages.reduce((n,s)=>n+s.moves.length,0)};
}

export async function solve(id,ts,{mode='learn',signal,mono=false}={}){
  const start=apply({...solved(id),mono},ts);
  const reverse=()=>{const moves=compress(id,inverse(id,ts));return {method:'Обратная последовательность',stages:[{title:'Возврат',tip:'Отменяйте ходы с конца записи.',moves}],total:moves.length}};
  if(signal?.aborted)throw new DOMException('Отменено','AbortError');
  if(isSolved(start))return {method:'Уже собрано',stages:[],total:0};
  if(mode==='reverse')return reverse();
  let result;
  if(typeof Worker==='function'){
    const worker=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});
    let cancel;
    try{result=await new Promise((ok,no)=>{
      cancel=()=>no(new DOMException('Отменено','AbortError'));
      signal?.addEventListener('abort',cancel,{once:true});
      worker.onmessage=e=>e.data.error?no(Error(e.data.error)):ok(e.data.result);
      worker.onerror=e=>{e.preventDefault();ok(null)};
      worker.postMessage({start,mode});
    });}finally{signal?.removeEventListener('abort',cancel);worker.terminate();}
  }
  result??=await plan(start,mode);
  if(!isSolved(apply(start,result.stages.flatMap(g=>g.moves))))fail();
  const back=reverse();
  if(mode==='auto'&&back.total<result.total)return {...back,method:'Короче по обратной записи'};
  return result;
}
