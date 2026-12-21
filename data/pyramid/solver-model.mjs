import {createPolyPuzzle,parsePolyAlg,formatPolyAlg,applyPolyAlg,isPolySolved,generatePolyScramble,normalizePolyMove} from '../puzzles/poly-core.mjs';
import {solve3,analyze3,check3} from './engine.mjs';
import {validateCounts} from './solver-geometry.mjs';

export const methods={
  auto:['Автоматически','Сравнить методы и выбрать короткий план.'],
  lbl:['LBL','Собрать основание, затем последние три ребра.'],
  v:['V-First','Начать с двух рёбер и выполнить интуитивное завершение.'],
  l4e:['L4E','Построить V и решить четыре ребра одной формулой.'],
  keyhole:['Keyhole','Использовать свободное место у первого блока.'],
  oneflip:['One Flip','Построить блок с одним перевёрнутым ребром.'],
  oka:['Oka','Подготовить ребро заранее, чтобы завершить блок.'],
  optimal:['Кратчайший','Гарантированный минимум ходов. Кончики считаются отдельно.'],
  tips:['Кончики','Повернуть вершины до совпадения с основанием.'],
  reduction:['Редукция','Собрать крылья, применить метод для 3×3 и расставить центры.'],
  groups:['По группам','Собрать базовые детали и последовательно завершить каждую группу.']
};
export function choices(n) {
  return n===3?['auto','lbl','v','l4e','keyhole','oneflip','oka','optimal']:n===2?['tips']:n===4?['reduction','groups']:['groups'];
}
export function normalizeMethod(n,value) {
  const name=String(value||'').toLowerCase().replace(/[-_ ]/g,'');
  const key=({vfirst:'v',topfirst:'keyhole','1flip':'oneflip'})[name]||name;
  return choices(n).includes(key)?key:choices(n)[0];
}
export function fresh(puzzle) {
  const n=puzzle.order;
  for(let i=0;i<8;i++){
    const moves=generatePolyScramble(puzzle,{length:n===2?6:n===3?14:n*4});
    if(!isPolySolved(applyPolyAlg(puzzle.solvedState(),puzzle,moves),puzzle))return formatPolyAlg(moves,puzzle);
  }
  return 'r';
}
export function fromScramble(puzzle,text) {
  const moves=parsePolyAlg(text,puzzle);
  if(moves.length>2000)throw new RangeError('Для пошагового разбора введите до 2000 ходов.');
  return applyPolyAlg(puzzle.solvedState(),puzzle,moves);
}
export function validateInput(puzzle,state){
  const report=validateCounts(puzzle,state);
  return report.valid&&puzzle.order===3?check3(puzzle,state):report;
}
export function cost(puzzle,alg){
  const out={moves:0,tips:0,turns:0};
  for(const m of parsePolyAlg(alg,puzzle)){
    if(m.whole)out.turns++;
    else if(m.layers.length===1&&m.layers[0]===0)out.tips++;
    else out.moves++;
  }
  return out;
}

// Adjacent coaxial turns commute. Re-express them as contiguous layer ranges
// or as prefix turns, whichever is more convenient on a physical pyramid.
export function alternatives(puzzle,alg) {
  const moves=parsePolyAlg(alg,puzzle);
  const variants=new Set([formatPolyAlg(moves,puzzle)]);
  const turn=v=>[0,1,-1][(v%3+3)%3];
  for(const prefix of [false,true]){
    const result=[];
    for(let i=0;i<moves.length;){
      const axis=moves[i].axis,counts=Array(puzzle.order).fill(0);
      do{
        const m=moves[i++];
        for(const lane of m.layers)counts[lane]=turn(counts[lane]+m.turns);
      }while(moves[i]?.axis===axis);
      const add=(start,end,turns)=>{if(turns)result.push(normalizePolyMove({axis,layers:Array.from({length:end-start},(_,i)=>start+i),turns},puzzle).token);};
      if(prefix){
        for(let l=counts.length-1;l>=0;l--)add(0,l+1,turn(counts[l]-(counts[l+1]||0)));
      }else{
        for(let l=0;l<counts.length;){
          let end=l+1;
          while(end<counts.length&&counts[end]===counts[l])end++;
          add(l,end,counts[l]);l=end;
        }
      }
    }
    if(result.length)variants.add(result.join(' '));
  }
  return [...variants].sort((a,b)=>a.split(' ').length-b.split(' ').length);
}

async function byGroups(puzzle,state,onProgress){
  const {suggestPoly}=await import('../puzzles/solver-poly.mjs');
  const stages=[];
  while(!isPolySolved(state,puzzle)){
    if(stages.length>puzzle.faceletCount)throw Error('Не удалось завершить сборку по группам.');
    const next=await suggestPoly(state,puzzle,{onProgress});
    const step=next?.candidates[0];
    if(!step||!step.moves.length)throw Error('Не удалось подобрать следующий шаг.');
    const variants=alternatives(puzzle,step.moves);
    const stage={title:step.title,alg:variants[0],variants,hint:step.claim};
    state=applyPolyAlg(state,puzzle,stage.alg);
    if(!state.every((v,i)=>v===step.state[i]))throw Error('Проверка хода по группам не пройдена.');
    stages.push(stage);
  }
  return {method:puzzle.order===2?'tips':'groups',stages};
}
export async function planPyramid({size,state,method,base='auto'},onProgress) {
  const puzzle=createPolyPuzzle('pyramid',size);
  const validation=validateInput(puzzle,state);
  if(!validation.valid)throw new Error(validation.message);
  method=normalizeMethod(size,method);
  let result;
  if(isPolySolved(state,puzzle))return {method,stages:[],alg:''};
  const progress=({message})=>{if(message)onProgress?.(message);};
  if(size===3){
    const overview=analyze3(puzzle,state);
    const preferred=base==='auto'||method==='optimal'?'auto':overview.find(r=>r.color===Number(base))?.base;
    result=solve3(puzzle,state,{method,base:preferred});
    result.overview=overview;
  }else if(size===4&&method==='reduction'){
    const {masterReduction}=await import('./solver-master.mjs');
    result=masterReduction(puzzle,state);
  }else result=await byGroups(puzzle,state,progress);
  let current=state;
  for(const step of result.stages){
    const variants=[...new Set([step.alg,...step.variants])].filter(Boolean);
    const goal=applyPolyAlg(current,puzzle,step.alg);
    step.variants=variants.filter(v=>applyPolyAlg(current,puzzle,v).every((color,i)=>goal[i]===color));
    if(!step.variants.length)throw Error('Пропущено решение этапа.');
    // Keep expensive permutation builds and move parsing in the worker.
    // All variants were checked against this same physical position.
    step.after=Uint8Array.from(goal);
    step.metrics=step.variants.map(v=>cost(puzzle,v));
    current=goal;
  }
  if(!isPolySolved(current,puzzle))throw Error('Выполненные ходы не собрали пирамидку. Проверьте раскраску.');
  result.alg=result.stages.map(s=>s.alg).join(' ');
  return result;
}
