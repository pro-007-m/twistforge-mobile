import {SOLVED, EDGE_FACELETS as edges, CORNER_FACELETS as corners, MOVE_TOKENS, applyAlg, invertAlg,
  parseAlg, validate, isCross, isF2L, isOLL, isSolved, rotateToCross} from '../solver/core.mjs';

export const HOME = applyAlg(SOLVED,'x2');
export const names = {flower:'Через ромашку',layer:'Послойная сборка'};
export const colors = ['белый','красный','зелёный','жёлтый','оранжевый','синий'];
export const alg = {
  right:"U R U' R' U' F' U F", left:"U' L' U L U F U' F'",
  bar:"F R U R' U' F'", fish:"R U R' U R U2 R'",
  tee:"R U R' U' R' F R2 U' R' U' R U R' F'",
  jay:"R U R' F' R U R' U' R' F R2 U' R' U'",
  cycle:"R' F R' B2 R F' R' B2 R2",ring:"R U' R U R U R U' R' U' R2"
};
const upper = ['U',"U'",'U2'], upEdges=edges.slice(0,4), upCorners=corners.slice(0,4);
const baseEdges=edges.slice(4,8), baseCorners=corners.slice(4), middle=edges.slice(8);
const match = (s,p)=>p.every(i=>s[i]===s[9*Math.floor(i/9)+4]);
const layer = s=>isCross(s)&&baseCorners.every(p=>match(s,p));
export const goals={
  flower:s=>upEdges.every(([i])=>s[i]===s[31]),cross:isCross,layer,middle:isF2L,
  topCross:s=>isF2L(s)&&upEdges.every(([i])=>s[i]===s[4]),face:isOLL,
  edges:s=>isOLL(s)&&upEdges.every(p=>match(s,p)),corners:s=>isOLL(s)&&upCorners.every(p=>match(s,p)),done:isSolved
};
export const reverse=a=>invertAlg(a).join(' ');
const around = a=>[0,1,2,3].map(n=>a.replace(/[FRBL]/g,c=>'FRBL'[('FRBL'.indexOf(c)+n)%4]));
const inserts = ["R U R'","R U' R'","R U2 R'","F' U F","F' U' F","F' U2 F"].flatMap(around);
const pairs = [alg.right,alg.left].flatMap(around);
const both=a=>[a,reverse(a)];
const last={
  topCross:[...upper,...both(alg.bar)],face:[...upper,...both(alg.fish)],
  edges:[...upper,alg.jay,alg.tee],corners:[...upper,alg.tee],
  finishCorners:both(alg.cycle).flatMap(around),finishEdges:both(alg.ring).flatMap(around)
};
// Track one particular sticker on each target cubie. Every macro is an exact permutation.
const labels=Uint8Array.from({length:54},(_,i)=>i), permutations=new Map();
function effect(a){
  if(!permutations.has(a))permutations.set(a,applyAlg(labels,invertAlg(a)));
  return permutations.get(a);
}
function locate(s,slot){
  const wanted=slot.map(i=>s[9*Math.floor(i/9)+4]);
  const pos=(slot.length===2?edges:corners).find(p=>p.every(i=>wanted.includes(s[i])));
  return pos.find(i=>s[i]===wanted[0]);
}
function path(start,actions,advance,key,goal){
  const queue=[{value:start,seq:[]}],seen=new Set([key(start)]);
  for(let n=0;n<queue.length;n++){
    const {value,seq}=queue[n];
    if(goal(value))return seq;
    for(const a of actions){
      const next=advance(value,a),k=key(next);
      if(seen.has(k))continue;
      seen.add(k);queue.push({value:next,seq:[...seq,a]});
    }
  }
  throw Error('Не удалось продолжить этот этап. Проверьте раскраску.');
}
// A four-sticker pattern, without permutations of equal petals. Lazily expand from the target.
const flowerKey=p=>p.slice().sort((a,b)=>a-b).reduce((n,i)=>n*54+i,0);
const petals=upEdges.map(p=>p[0]), flowerMap=new Map([[flowerKey(petals),null]]), pending=[petals];
let head=0;
function makeFlower(s){
  const key=flowerKey(baseEdges.map(p=>locate(s,p)));
  while(!flowerMap.has(key)&&head<pending.length){
    const from=pending[head++],prev=flowerKey(from);
    for(const move of MOVE_TOKENS){
      const perm=effect(move),to=from.map(i=>perm[i]),dest=flowerKey(to);
      if(!flowerMap.has(dest)){flowerMap.set(dest,{prev,move:reverse(move)});pending.push(to);}
    }
  }
  if(!flowerMap.has(key))throw Error('Проверьте четыре ребра креста.');
  const moves=[];
  for(let p=flowerMap.get(key);p;p=flowerMap.get(p.prev))moves.push(p.move);
  return moves;
}
function lastPath(s,stage,goal){
  const key=stage==='topCross'||stage==='face'
    ?v=>Array.from(v.slice(0,9),c=>Number(c===v[4])).join('')+
      (stage==='face'?upCorners.map(p=>p.findIndex(i=>v[i]===v[4])).join(''):'')
    :v=>Array.from(v).join('');
  return path(s,last[stage],applyAlg,key,goal);
}
const crossActions=[...MOVE_TOKENS,...['R U R',"R U' R",'R U2 R',"R' F R","R' F' R","F R F","F R' F"].flatMap(x=>around(x.startsWith("R'")?x:x+"'")),
  ...['R','R2',"R'"].flatMap(a=>around('D '+a+" D'")), ...["R' U R","R' U' R","R' U2 R"].flatMap(around)];
export function plan(raw,method='flower',color=0){
  if(!Object.hasOwn(names,method))throw Error('Выберите метод первой сборки.');
  if(!validate(raw).valid)throw Error('Проверьте раскраску куба.');
  const frame=rotateToCross(raw,Number.isInteger(+color)?+color:0);
  let s=frame.state;
  const steps=[],intro=method==='flower',prefix=intro?'BEGIN-':'ROZOV-';
  function add(code,title,lesson,moves,test,hint,focus=[],parts=[]){
    const before=s;
    if(!moves.length)return;
    s=applyAlg(s,moves);
    if(!test(s))throw Error('Ошибка проверки этапа «'+title+'».');
    const cuts=[];
    let pos=0;
    for(const part of parts.slice(0,-1)){
      pos+=parseAlg(part).length;
      if(pos>=3)cuts.push(pos);
    }
    steps.push({code,title,lesson:prefix+lesson,moves,before,after:s,test,hint,focus,cuts});
  }
  function place(slots,actions,base,code,name,lesson,hint){
    for(let i=0;i<slots.length;i++){
      const p=slots[i];
      if(match(s,p))continue;
      const locked=slots.filter(other=>match(s,other));
      const usable=actions.filter(a=>locked.every(([j])=>effect(a)[j]===j));
      const seq=path(locate(s,p),usable,(v,a)=>effect(a)[v],v=>v,v=>v===p[0]);
      const test=v=>base(v)&&[...locked,p].every(slot=>match(v,slot));
      const desc=p.map(j=>colors[s[9*Math.floor(j/9)+4]]).join(' · ');
      const trapped=code==='middle'&&middle.some(slot=>slot.includes(locate(s,p)));
      add(code,name+' — '+desc,trapped&&intro?6:lesson,seq.flatMap(parseAlg),test,hint,p,seq);
    }
  }
  if(intro&&!isCross(s)){
    const ready=baseEdges.every(p=>match(s,p)||petals.includes(locate(s,p)));
    if(!ready)add('flower','Ромашка',2,makeFlower(s),goals.flower,'Соберите вокруг верхнего центра четыре ребра цвета нижнего центра.');
    place(baseEdges,[...upper,'F2','R2','L2','B2'],()=>true,'cross','Лепесток',3,'Совместите боковую наклейку с центром и поверните эту грань на пол-оборота.');
  }else if(!isCross(s)){
    place(baseEdges,crossActions,()=>true,'cross','Крест',1,'Подведите ребро к своему центру. В конце проверьте уже собранные лучи.');
  }
  place(baseCorners,[...upper,...inserts],isCross,'layer','Нижний угол',intro?4:2,'Найдите угол по трём цветам. Подведите его над разъёмом и закройте нижний слой, не сдвигая крест.');
  place(middle,[...upper,...pairs],layer,'middle','Второй слой',intro?5:3,'Сначала найдите ребро без цветов верха и низа. Если оно зажато, освободите его другой вставкой.');
  const stages=[
    ['topCross','Крест сверху',intro?7:4,'Смотрите только на рёбра верхнего цвета. Поверните верх в положение для линии или уголка.'],
    ['face','Верхняя грань',intro?8:5,'Следите за верхними наклейками углов. Боковые цвета пока могут не совпадать.'],
    intro?['edges','Рёбра по центрам',9,'Совместите верхние рёбра с боковыми центрами. Углы пока могут меняться местами.']:['corners','Углы по местам',6,'Найдите одинаковые боковые наклейки двух углов. Расставьте углы по центрам.'],
    intro?['finishCorners','Перестановка углов',10,'Проследите, как три угла меняются местами. В конце проверьте все стороны.']:['finishEdges','Перестановка рёбер',7,'Проследите за циклом из трёх рёбер. Сверьте все шесть граней.']
  ];
  for(const [stage,title,lesson,hint] of stages){
    const code=stage.startsWith('finish')?'done':stage,test=goals[code];
    if(!test(s)){
      const parts=lastPath(s,stage,test);
      add(code,title,lesson,parts.flatMap(parseAlg),test,hint,[],parts);
    }
  }
  if(!isSolved(s))throw Error('Проверьте итоговое положение куба.');
  return {method,frame,steps};
}
export function findPiece(s,slot){
  if(!slot?.length)return [];
  const i=locate(s,slot);
  return [...edges,...corners].find(p=>p.includes(i));
}
