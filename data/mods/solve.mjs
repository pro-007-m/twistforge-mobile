import {slots,vec,dot,map,facelets,turn,move,apply,inverse,solved,compose,undo,transition,faces,domino,moves,period,parse,isSolved,face,cross} from './engine.mjs';

const cache=new Map();
const all=slots('AXIS');
const select=(hs,type,y)=>hs.flatMap((h,i)=>dot(h,h)===type&&(y===undefined||h[1]===y)?[i]:[]);
const unique=a=>[...new Set(a)];
const cycle=(line,i)=>line.replace(/[FRBL]/g,c=>'FRBL'[('FRBL'.indexOf(c)+i)%4]);
const around=lines=>lines.flatMap(line=>[0,1,2,3].map(i=>cycle(line,i)));
const top=['U',"U'",'U2'];
const fail=()=>{throw Error('Позиция не прошла проверку. Сверьте хват и скрамбл.')};
const repeat=(alg,n)=>Array(n).fill(alg).join(' ');
// Reverse breadth-first tables in the orbit of only the pieces being taught.
// Each macro preserves the locked pieces from earlier stages as a group.
function table(id,label,indices,words,flat=false){
  if(cache.has(label))return cache.get(label);
  const hs=slots(id),radix=flat?8:24;
  const ops=unique(words.flatMap(w=>[w,inverse(id,w).join(' ')]));
  const algs=ops.map(w=>inverse(id,w)),limit=flat?40320:radix**indices.length;
  const position=(j,k)=>indices.findIndex(l=>hs[l].every((v,i)=>map(k,hs[j])[i]===v));
  const read=p=>indices.reduce((code,i)=>code*radix+(flat?position(i,p[i]):p[i]),0);
  const actions=ops.map(w=>{
    const tabs=parse(id,w).map(t=>transition(id,t));
    if(flat){
      const arr=indices.map(i=>position(i,tabs.reduce((v,row)=>row[i][v],0)));
      return indices.map(()=>arr);
    }
    return indices.map(i=>Array.from({length:24},(_,v)=>tabs.reduce((k,row)=>row[i][k],v)));
  });
  const goal=read(solved(id).p);
  const seen=flat?new Map():new Uint8Array(limit);
  const get=k=>flat?seen.get(k):seen[k],set=(k,v)=>flat?seen.set(k,v):seen[k]=v;
  const queue=new Int32Array(limit);queue[0]=goal;set(goal,255);
  let head=0,end=1;
  const digits=indices.slice();
  function find(state){
    let key=read(state.p);
    while(!get(key)&&head<end){
      let n=queue[head++];
      for(let j=digits.length-1;j>=0;j--){digits[j]=n%radix;n=Math.floor(n/radix);}
      for(let i=0;i<actions.length;i++){
        const a=actions[i];
        let k=0;
        for(let j=0;j<digits.length;j++)k=k*radix+a[j][digits[j]];
        if(!get(k)){set(k,i+1);queue[end++]=k;}
      }
    }
    const result=[];
    while(key!==goal){
      if(!get(key)||result.length>500)fail();
      const seq=algs[get(key)-1];result.push(...seq);state=apply(state,seq);key=read(state.p);
    }
    return result;
  }
  cache.set(label,find);return find;
}
const insert=["R U R'","R U' R'","R U2 R'","F' U F","F' U' F","F' U2 F"];
const belts=["U R U' R' U' F' U F","U' L' U L U F U' F'"];
function regular(state,mode,emit){
  const id=state.id;
  if(mode==='learn'){
    for(const [key,name,tip,type,y,seq] of [
      ['cross','Крест','Найдите четыре ребра вокруг нижнего центра. Проверьте стыки со всех сторон.',2,-1,moves(id)],
      ['corners','Углы основания','Проверьте углы между собранными рёбрами нижнего слоя.',3,-1,[...top,...around(insert)]],
      ['belt','Средний слой','Сравните высоту и направление каждого бокового стыка.',2,0,[...top,...around(belts)]],
      ['roof','Верхние рёбра','Сопоставьте четыре ребра с центрами. Углы пока могут стоять неверно.',2,1,[...top,...around(["F R U R' U' F'","R U R' U R U2 R'","R U R' U' R' F R2 U' R' U' R U R' F'"])]],
    ]){
      state=emit(name,tip,table(id,key,select(all,type,y),seq)(state));
    }
    const pair=repeat("R' D' R D",2)+" U "+repeat("R' D' R D",4)+" U'";
    state=emit('Последние углы','Завершайте оба разворота, даже если на середине нарушился нижний слой.',
      table(id,'cap',select(all,3,1),around(["U R U' L' U R' U' L",pair]))(state));
  }
  return state;
}
function centres(state,emit){
  const order=[...faces],idx=f=>all.findIndex(h=>dot(h,h)===1&&dot(h,vec[f])===1);
  function offset(f){return [0,1,2,3].find(k=>turn(f,k)===state.p[idx(f)]);}
  function fix(seq){state=emit('Направление центров','Остальные детали временно сместятся. После связки снова сравните швы и метки.',seq);}
  const odd=order.filter(f=>offset(f)%2);
  if(!order.some(f=>offset(f)%period(state.id,all[idx(f)])))return;
  function couple(a,b){
    const c=face(cross(vec[a],vec[b]));
    if(!c){const helper=order.find(f=>!dot(vec[f],vec[a]));couple(a,helper);couple(helper,b);return;}
    const word=repeat(a+' '+c+' '+b+' '+c+"'",7);
    fix(offset(a)===3?inverse(state.id,word):word);
  }
  while(odd.length)couple(odd.shift(),odd.shift());
  for(const a of order)if(offset(a)===2&&period(state.id,all[idx(a)])===4){
    const b=order.find(f=>!dot(vec[a],vec[f]));
    fix(repeat(b+' '+a+' '+b+"' "+a,5));
  }
}
function dominoPlan(s,emit){
  const hs=slots(domino);
  s=emit('Расстановка углов','Сравните боковые цвета всех восьми углов с соседями.',table(domino,'D3',select(hs,3),moves(domino),true)(s));
  const ops=['R2 U2 L2 D2 L2 U2','F2 U2 B2 D2 B2 U2','F2 U2 F2 U2 F2 U2','R2 U2 R2 U2 R2 U2','F2 R2 L2 F2 D2 U2',"F2 B2 D B2 F2 U'",'R2 F2 B2 R2 D2 U2','F2 R2 F2 R2 F2 R2'];
  emit('Рёбра обоих слоёв','Шестиходовые связки переставляют рёбра и возвращают углы.',table(domino,'D2',select(hs,2),unique(around(ops)),true)(s));
}
// Relative to the DBL corner, opposite handles are identical up to a rigid
// half turn of the complete puzzle. Track all gear phases, not just colours.
function gearPlan(s,emit,learn){
  if(learn){
    // Solve the corners in the DBL frame, retaining all changes to the gears.
    const corners=select(all,3),handles=['R','U','F'];
    const queue=[[s,[]]],seen=new Set();
    for(let i=0;i<queue.length;i++){
      const [x,ts]=queue[i],key=corners.map(j=>x.p[j]).join(',');
      if(seen.has(key))continue;
      seen.add(key);
      if(corners.every(j=>x.p[j]===x.p[0])){
        s=emit('Опорные углы','Сравните оба угла на каждом краю. Колёса будем выравнивать после углов.',ts);
        break;
      }
      for(const f of handles)queue.push([move(x,f),[...ts,f]]);
    }
  }
  const id=s.id,ref=undo[s.p[0]%24],hs=slots(id);
  const normalize=code=>compose[ref][code%24]+24*Math.floor(code/24);
  let pos={id,p:s.p.map(normalize)};
  const index=hs.flatMap((h,i)=>dot(h,h)>1?[i]:[]);
  const key=s=>String.fromCharCode(...index.map(i=>s.p[i]));
  const keys=['R','U','F',"R'","U'","F'"],q=[solved(id)],prev=new Map([[key(q[0]),-1]]);
  const goal=key(pos);
  for(let i=0;i<q.length&&!prev.has(goal);i++){
    for(let j=0;j<6;j++){
      const n=move(q[i],keys[j]),k=key(n);
      if(!prev.has(k)){prev.set(k,j);q.push(n);}
    }
  }
  const route=[];
  while(prev.get(key(pos))!==-1){
    const j=prev.get(key(pos));if(j===undefined)fail();
    const t=keys[(j+3)%6];pos=move(pos,t);
    route.push(face(map(undo[ref],vec[t[0]]))+t.slice(1));
  }
  if(learn){
    emit('Шестерёнки','Углы могут временно уйти со своих мест. В конце проверьте цветовые границы всех колёс.',route);
    return;
  }
  let cut=0,x=s;
  for(let i=0;i<route.length;i++){
    if(select(hs,3).some(j=>x.p[j]!==x.p[0]))cut=i+1;
    x=move(x,route[i]);
  }
  emit('Опорные углы','Следите за полными полуоборотами внешних граней.',route.slice(0,cut));
  emit('Шестерёнки','Сравните направление двух цветных половин каждого колеса.',route.slice(cut));
}
function reduce(id,ts){
  const out=[],order=id==='GEAR'?12:4;
  for(const t of ts){
    const f=t[0],step=k=>k.endsWith("'")?-1:k.endsWith('2')?2:1;
    let n=step(t);
    while(out.at(-1)?.[0]===f)n+=step(out.pop());
    n=(n%order+order)%order;
    if(id!=='GEAR'&&n===2)out.push(f+'2');
    else out.push(...Array(Math.min(n,order-n)).fill(n>order/2?f+"'":f));
  }
  return out;
}
export async function plan(start,mode='learn'){
  const stages=[],id=start.id;
  let state=start;
  function emit(title,tip,seq){
    const ts=reduce(id,parse(id,seq));
    const chunk=title==='Направление центров'?28:16;
    for(let i=0;i<ts.length;i+=chunk){
      const moves=ts.slice(i,i+chunk);
      stages.push({title:title+(ts.length>chunk?' · '+(1+i/chunk):''),tip,moves});
      state=apply(state,moves);
    }
    return state;
  }
  if(isSolved(start))return {method:'Уже собрано',stages,total:0};
  if(id===domino)dominoPlan(start,emit);
  else if(id==='GEAR')gearPlan(start,emit,mode==='learn');
  else{
    if(mode==='learn')regular(start,mode,emit);
    else{
      const {solvePattern}=await import('../puzzles/vendor/cubing/chunks/search-dynamic-solve-3x3x3-6UMZH4WB.js');
      emit('Механизм 3×3','Соберите углы и рёбра по найденной последовательности.',solvePattern(facelets(start)));
    }
    if(!isSolved(state))centres(state,emit);
  }
  if(!isSolved(state))fail();
  return {method:mode==='learn'?'По этапам':'Поиск по позиции',stages,total:stages.reduce((n,s)=>n+s.moves.length,0)};
}
export async function solve(id,ts,{mode='learn',signal}={}){
  const start=apply(solved(id),ts);
  const reverse=()=>{const moves=reduce(id,inverse(id,ts));return {method:'Обратная последовательность',stages:[{title:'Возврат',tip:'Отменяйте ходы с конца записи.',moves}],total:moves.length}};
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
