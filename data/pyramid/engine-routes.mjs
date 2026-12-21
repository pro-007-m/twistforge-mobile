import {bits,compose,distances,edgeCount,labels,slot,stateCount,trit,turns} from './engine-tables.mjs';

export const format=path=>path.map(i=>turns[i]).join(' ');
export const inverse=path=>path.slice().reverse().map(i=>i^1);
const axes=[0,1,2,3], absEdge=id=>Math.floor(id/81);
function comfort(path){
  let cost=0,axesUsed=0;
  for(let i=0;i<path.length;i++){
    const a=path[i]>>1;
    axesUsed|=1<<a;
    if(a===3)cost+=4;
    if(a===1)cost+=1;
    if(i>1&&(path[i-2]>>1)!==a)cost+=2;
    if(i>3&&path[i-4]===path[i])cost-=1;
  }
  return cost+bits[axesUsed]*4;
}
// List reduced paths in increasing distance. Every option has the same
// net action (not just the same visible mask) so later stages stay valid.
export function choices(t,id,wanted=5){
  const dist=distances(t),paths=[],path=[];
  if(!id)return [[]];
  function walk(s,left,prev){
    if(!s){if(!left)paths.push(path.slice());return;}
    if(!left)return;
    for(let m=0;m<8;m++){
      if((m>>1)===prev)continue;
      const n=t.next(s,m);
      if(dist[n]>=left)continue;
      path.push(m);
      walk(n,left-1,m>>1);
      path.pop();
      if(paths.length>=96)return;
    }
  }
  const short=dist[id];
  for(let d=short;d<=short+4 && paths.length<wanted;d++)walk(id,d,-1);
  const score=new Map(paths.map(a=>[a,comfort(a)]));
  const order=(a,b)=>a.length-b.length || score.get(a)-score.get(b);
  paths.sort(order);
  if(paths.length<=wanted)return paths;
  const easy=paths.reduce((a,b)=>score.get(b)<score.get(a)?b:a);
  const mid=paths.filter(a=>a!==paths[0]&&a!==easy).reduce((a,b)=>score.get(b)+6*b.length<score.get(a)+6*a.length?b:a);
  return [...new Set([paths[0],easy,mid,...paths])].slice(0,wanted);
}
const follow=(t,id,path)=>path.reduce((s,m)=>t.next(s,m),id);
// Practise complete four-turn commutators, keeping the boundary between
// two repetitions even if adjacent turns could be combined for speed.
const moves=turns.map((_,i)=>i);
const triggers=moves.flatMap(a=>moves.filter(b=>(a>>1)!==(b>>1)).map(b=>[a,b,a^1,b^1]));
function beginnerAlg(t,id){
  const single=t.triggers??=new Map(triggers.map(path=>[follow(t,0,inverse(path)),path]));
  if(single.has(id))return format(single.get(id));
  // Two triggers suffice for a complete layer or cap. V-First can leave
  // three edges on different faces and occasionally needs a third one.
  for(let count=2;count<=3;count++){
    let best,cost=Infinity;
    for(const prefix of count===2?[[]]:triggers){
      const start=follow(t,id,prefix);
      for(const block of triggers){
        const tail=single.get(follow(t,start,block));
        if(!tail)continue;
        const path=[...prefix,...block,...tail],score=comfort(path);
        if(score<cost){best=path;cost=score;}
      }
    }
    if(best)return format(best);
  }
  throw new Error('Не удалось подобрать учебные связки для трёх рёбер.');
}
function approach(t,id,goal,allowed=null){
  if(goal(id))return [];
  // One incoming move reconstructs each parent because turns are invertible.
  const dist=distances(t),q=t.queue??=new Int32Array(stateCount),via=t.via??=new Uint8Array(stateCount);
  via.fill(255);
  let length=1,head=0;
  q[0]=id;via[id]=8;
  while(head<length){
    const limit=length;
    let best=-1;
    for(;head<limit;head++){
      const s=q[head];
      for(let m=0;m<8;m++){
        if((via[s]>>1)===(m>>1))continue;
        const n=t.next(s,m);
        if(via[n]!==255||(allowed&&!allowed(n)))continue;
        via[n]=m;
        if(goal(n)){
          if(best<0||dist[n]<dist[best])best=n;
        }else if(best<0)q[length++]=n;
      }
    }
    if(best>=0){
      const path=[];
      while(best!==id){
        const m=via[best];
        path.push(m);
        best=t.next(best,m^1);
      }
      return path.reverse();
    }
  }
  throw new Error('Для этой позиции не найден переход к следующему этапу.');
}
function triangle(t,base){
  const bottom=t.g.bottom[base],top=t.g.top[base],index=2*base;
  const oriented=id=>id%81===0;
  const baseCenters=id=>axes.every(a=>a===base||!trit(id%81,a));
  const fixed=id=>t.fixed[absEdge(id)],solvedSide=id=>(fixed(id)&bottom)===bottom;
  const v=id=>oriented(id)&&bits[fixed(id)&bottom]>=2;
  const cap=id=>oriented(id)&&(fixed(id)&top)===top;
  // Undo the tip-axis turn notionally. The two edges of the block must
  // follow their centre while the opening is rotated to another vertex.
  function aligned(id){
    const digit=trit(id%81,base),e=absEdge(id);
    return digit?t.edges[e*8+index+(digit===1?1:0)]:e;
  }
  function blockMask(id){return t.fixed[aligned(id)]&top;}
  function oka(id){
    const e=aligned(id);
    if(bits[t.fixed[e]&top]!==1)return false;
    // A correctly oriented edge one step away from its own slot can be
    // inserted with an axial turn. Exclude a complete three-edge cap.
    const packed=t.packs[e];
    let around=0;
    for(let i=0;i<6;i++)if((top>>i)&1)around+=(top>>(slot(packed,i)>>1))&1;
    return around===2 && !!((t.fixed[t.edges[e*8+index]]|t.fixed[t.edges[e*8+index+1]])&top);
  }
  function flip(id){
    const e=aligned(id);
    return bits[t.fixed[e]&top]===2 && !!(t.flipped[e]&top);
  }
  return {bottom,top,baseCenters,oriented,solvedSide,v,cap,blockMask,fixed,oka,flip};
}
export function bases(t,id,colors){
  const dist=distances(t);
  return axes.map(base=>{
    const route=approach(t,id,triangle(t,base).v),target=follow(t,id,route);
    return {base,color:colors[base],moves:route.length,total:route.length+dist[target],setup:format(route),
      hint:'Основание напротив '+labels[base]+'. После V до сборки без кончиков осталось ходов — '+dist[target]+'.'};
  });
}
const edgeName=(t,i)=>t.g.edges[i].axes.map(a=>labels[a]).join('');
const faceName=['нижней','правой','левой','передней'];
function lastHint(t,id){
  if(id%81)return 'Совместите цвета рёбер и осевых элементов на всех четырёх гранях.';
  const e=absEdge(id),edges=t.g.edges,packed=t.packs[e];
  const cycles=[],flips=[],matches=[],opposite=[];
  let visited=0;
  for(let i=0;i<edges.length;i++){
    const piece=slot(packed,i),home=piece>>1,name=edgeName(t,i);
    if(home===i){
      if(piece&1)flips.push(name);
      continue;
    }
    // Slot i holds a piece whose destination is home. Follow that
    // direction so the arrows describe the solution, not the setup.
    if(!(visited&(1<<i))){
      const cycle=[];
      let j=i;
      do{
        visited|=1<<j;
        cycle.push(edgeName(t,j));
        j=slot(packed,j)>>1;
      }while(j!==i);
      cycles.push([...cycle,name].join(' → '));
    }
    const here=edges[i].faces,there=edges[home].faces;
    const shared=here.find(f=>there.includes(f));
    if(shared===undefined){
      // Opposite edges have no common face. A reference sticker is
      // needed to tell their two possible orientations apart.
      opposite.push('У '+name+' на '+faceName[here[0]]+' грани виден цвет '+faceName[there[piece&1]]+' грани.');
    }else if(here.indexOf(shared)===(there.indexOf(shared)^(piece&1)))matches.push(name);
  }
  const hint=[];
  if(cycles.length)hint.push('Путь рёбер — '+cycles.join(' и ')+'.');
  if(flips.length)hint.push('Разверните на месте '+flips.join(', ')+'.');
  if(matches.length===1)hint.push('У '+matches[0]+' одна наклейка совпадает с центром.');
  else if(matches.length)hint.push('По одной наклейке совпадает с центром у рёбер '+matches.join(', ')+'.');
  else if(cycles.length)hint.push('У смещённых рёбер ни одна наклейка не совпадает с центром.');
  return [...hint,...opposite].join(' ');
}
function l4eHint(t,id,bottom){
  const mask=t.fixed[absEdge(id)]&bottom;
  const fixed=t.g.edges.flatMap((_,i)=>mask&(1<<i)?[edgeName(t,i)]:[]);
  const open=t.g.edges.findIndex((_,i)=>(bottom&~mask)&(1<<i));
  const start=open<0?'Нижний слой готов. ':'Рёбра '+fixed.join(' и ')+' собраны. Проверьте '+edgeName(t,open)+'. ';
  return start+lastHint(t,id);
}
export function build(t,id,method,base){
  const b=triangle(t,base),apex=labels[base],stages=[];
  let current=id,total=0;
  function step(key,title,path,hint){
    if(!path.length)return;
    stages.push({id:key,title,path,hint});
    total+=path.length;
    current=follow(t,current,path);
  }
  function reach(key,title,goal,hint,allowed){
    const path=approach(t,current,goal,allowed);
    step(key,title,path,hint);
  }
  const finish=(id,title)=>{
    if(!current)return;
    const dist=distances(t),path=[];
    for(let s=current;s;){
      for(let m=0;m<8;m++){
        const n=t.next(s,m);
        if(dist[n]<dist[s]){path.push(m);s=n;break;}
      }
    }
    step(id,title,path,id==='l4e'?l4eHint(t,current,b.bottom):lastHint(t,current));
  };
  if(method==='optimal')finish('optimal','Кратчайшее решение');
  else if(method==='lbl'){
    reach('centers','Центры основания',b.baseCenters,'Основание напротив '+apex+'. Поверните осевые элементы, чтобы три наклейки на основании совпали.');
    for(let k=1;k<=3;k++){
      const keep=b.fixed(current)&b.bottom;
      if(bits[keep]>=k)continue;
      const path=approach(t,current,s=>b.baseCenters(s)&&(b.fixed(s)&keep)===keep&&bits[b.fixed(s)&b.bottom]>=k);
      const after=b.fixed(follow(t,current,path))&b.bottom;
      const names=t.g.edges.flatMap((e,i)=>(after&~keep)&(1<<i)?[edgeName(t,i)]:[]);
      step('edge'+k,'Основание · '+names.join(', '),path,'Проверьте рёбра '+names.join(', ')+'. Обе наклейки должны совпасть с соседними центрами. Собранные рёбра остаются на своих местах после вставки.');
    }
    reach('align','Выровняйте верх',b.oriented,'Разверните верх вокруг '+apex+', чтобы цвета осевых элементов совпали с боковыми центрами.');
    finish('l3e','L3E · Последние три ребра');
  }else if(method==='v'||method==='l4e'){
    reach('v','V · Два ребра и центры',b.v,'Основание напротив '+apex+'. Поставьте два его ребра на места и совместите центры.');
    if(method==='v'){
      const keep=b.fixed(current)&b.bottom;
      reach('insert','Вставка третьего ребра',s=>b.oriented(s)&&(b.fixed(s)&keep)===keep&&bits[b.fixed(s)]>=3,
        'Сохраните V. Добавьте к ней ещё одно ребро и проверьте, где остались три свободные позиции.');
      finish('l3e','L3E · Завершение');
    }else finish('l4e','L4E · Последние четыре ребра');
  }else{
    const goal=method==='oneflip'?b.flip:method==='oka'?b.oka:s=>bits[b.blockMask(s)]>=2;
    const description=method==='oneflip'?['One Flip · Перевёрнутое ребро','Установите два ребра, третье оставьте на месте в перевёрнутом положении.']:
      method==='oka'?['Oka · Смещённое ребро','Поставьте одно ребро точно. Второе оставьте в соседней позиции с правильной ориентацией.']:
      ['Keyhole · Первый блок','Соедините два ребра с осевым элементом. Через оставшееся место можно повернуть центры.'];
    if(current&&!b.cap(current)){
      reach('block',description[0],goal,'Вершина '+apex+'. '+description[1]);
      if(method==='keyhole'){
        const mask=b.blockMask(current);
        const keep=mask===b.top?mask&(mask-1):mask;
        const intact=s=>(b.blockMask(s)&keep)===keep;
        reach('centers','Центры через свободное место',s=>b.oriented(s)&&intact(s),
          'Поворачивайте вершину '+apex+', чтобы свободное место оказалось над нужным центром. Два собранных ребра следуют за вершиной.',intact);
      }
      reach('insert',method==='keyhole'?'Закройте свободное место':'Завершите вершину и центры',b.cap,
        'Совместите все три ребра у вершины '+apex+' с осевым элементом. Проверьте центры противоположной грани.');
    }
    finish('l3e','L3E · Последние три ребра');
  }
  return {method,base,stages,total};
}
export function variants(t,stage){
  const target=follow(t,0,inverse(stage.path));
  const paths=choices(t,target);
  const options=stage.id==='optimal'||stage.id==='l4e'||stage.id==='l3e'?paths:[stage.path,...paths];
  const algorithms=[...new Set(options.map(format))];
  const item={id:stage.id,title:stage.title,hint:stage.hint,alg:algorithms[0],variants:algorithms};
  return stage.id==='l3e'?withBeginner(t,target,item):item;
}
function withBeginner(t,id,item){
  const beginner=beginnerAlg(t,id);
  return {...item,beginner,variants:[...new Set([...item.variants,beginner])]};
}
function orbit(t,e,rotation){
  // For a fixed V rotate only the three upper positions. With a solved
  // cap the three free positions are below it, so rotate the whole puzzle.
  const undo=compose(rotation,rotation);
  const rotate=i=>t.rank.get(compose(undo,compose(t.packs[i],rotation)));
  return [...new Set([e,rotate(e),rotate(rotate(e))])];
}
function representatives(t,keep,rotation){
  const seen=new Set(),cases=[];
  for(let e=1;e<edgeCount;e++){
    if((t.fixed[e]&keep)!==keep||seen.has(e))continue;
    const ids=orbit(t,e,rotation);
    for(const i of ids)seen.add(i);
    const candidates=ids.map(i=>({i,paths:choices(t,i*81,8)}));
    candidates.sort((a,b)=>a.paths[0].length-b.paths[0].length||comfort(a.paths[0])-comfort(b.paths[0]));
    const {i,paths}=candidates[0];
    cases.push({i,setup:format(inverse(paths[0])),variants:paths.map(format),orbit:ids.length});
  }
  return cases;
}
export function catalog(t){
  if(t.catalog)return t.catalog;
  const l4e=[],l3e=[],keyhole=[];
  // Front is face B (index 3); edge LR is open and LB/RB form the V.
  const bottom=t.g.bottom[0];
  const open=t.g.edges.findIndex(e=>e.axes.includes(1)&&e.axes.includes(2));
  const keep=bottom&~(1<<open);
  for(const {i,...entry} of representatives(t,keep,t.packs[t.edges[0]])){
    const three=(t.fixed[i]&bottom)===bottom;
    const hint=l4eHint(t,i*81,bottom);
    const item={...entry,hint};
    l4e.push({...item,title:'L4E · '+(l4e.length+1)});
    if(three)l3e.push(withBeginner(t,i*81,{...item,title:'L3E · '+(l3e.length+1)}));
  }
  for(const {i,...entry} of representatives(t,t.g.top[0],t.g.rotation)){
    const hint='У вершины U собраны три ребра. Проверьте рёбра основания. '+lastHint(t,i*81);
    keyhole.push(withBeginner(t,i*81,{...entry,hint,title:'L3E · '+(keyhole.length+1)}));
  }
  if(l4e.length!==35||l3e.length!==5||keyhole.length!==5)throw new Error('Не удалось проверить все случаи последних рёбер.');
  t.catalog={l4e,l3e,keyhole};
  return t.catalog;
}
