import {solvedState,applyAlg,applyMove,parseAlg,formatAlg,invertAlg,isSolved,normalizeMove} from '../puzzles/core.mjs';

export const equal=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
export const replay=(n,moves)=>applyAlg(solvedState(n),n,moves);
export const countColors=state=>Array.from({length:6},(_,c)=>state.reduce((count,v)=>count+(v===c),0));
export const reverse=(moves,n)=>formatAlg(invertAlg(moves,n),n);

// A middle slice in a 3×3 design represents the whole inner band on a larger cube.
// A pocket cube retains the corners only. Do not apply this projection to user formulas.
export function adapt(formula,n){
  if(n===3)return formula;
  const inner=Array.from({length:n-2},(_,i)=>i+1);
  const moves=parseAlg(formula,3).flatMap(({axis,layers,turns,token})=>
    layers.length===1&&layers[0]===1 ? (inner.length?[normalizeMove({axis,layers:inner,turns},n)]:[]) : [token]);
  return formatAlg(moves,n);
}
export function expand(key,n){
  const pos=i=>i===0?0:i===n-1?2:1;
  return Uint32Array.from({length:6*n*n},(_,i)=>Number(key[Math.floor(i/(n*n))*9+pos(Math.floor(i/n)%n)*3+pos(i%n)]));
}
export function choices(variants,n){
  const rows=[...new Set(variants)].map(formula=>{
    const moves=parseAlg(formula,n);
    // Estimate finger comfort separately from notation length. Repeated triggers
    // are easier to learn. An awkward regrip or rear turn costs more than U or R.
    const weight={U:1,R:1,F:1.35,L:1.7,B:2.55,D:1.85,M:1.55,E:2.5,S:2.8,x:1.85,y:1.55,z:2.3};
    const chunks=new Set();
    let effort=0;
    for(let i=0;i<moves.length;i++){
      const m=moves[i],face=m.token.match(/[URFDLBMESxyz]/)?.[0];
      const trigger=i?moves[i-1].token+' '+m.token:'';
      const repeated=trigger&&chunks.has(trigger);
      if(trigger)chunks.add(trigger);
      effort+=((weight[face]||1.7)+(Math.abs(m.turns)===2?.18:0))*(repeated?.84:1);
    }
    return {formula,count:moves.length,effort};
  }).sort((a,b)=>a.count-b.count||a.effort-b.effort);
  const best=rows.reduce((a,b)=>b.effort<a.effort?b:a);
  return rows.map((r,i)=>({...r,label:rows.length===1?'Формула':i===0?(r===best?'Быстрый и удобный':'Быстрый'):r===best?'Удобный':i===1&&!/[xyzMSEw]/.test(r.formula)?'Внешние грани':i===1?'Альтернатива':'Вариант '+(i+1)}));
}

function frameTo(state,n){
  // The constructive solvers may finish in any of the 24 grips.
  const queue=[[solvedState(n),[]]],seen=new Set();
  for(const [s,path] of queue){
    if(equal(state,s))return path;
    const key=[s[0],s[n*n]].join();
    if(seen.has(key))continue;
    seen.add(key);
    for(const axis of ['x','y','z'])queue.push([applyMove(s,n,axis),[...path,axis]]);
  }
  throw Error('Проверьте взаимное расположение цветов куба.');
}
export async function buildFormula(target,n){
  if(target.length!==6*n*n||countColors(target).some(c=>c!==n*n))
    throw Error('Нужно ровно '+n*n+' клеток каждого цвета. Сверьтесь со счётчиками.');
  if(isSolved(target,n))throw Error('Все грани одноцветные. Добавьте рисунок.');
  const {shortFormula}=await import('./short.mjs');
  const short=shortFormula(target,n);
  if(short&&equal(replay(n,short),target))return short;
  let current=Uint32Array.from(target),solution=[];
  const append=moves=>{
    const parsed=parseAlg(moves,n);
    current=applyAlg(current,n,parsed);
    solution=solution.concat(parsed);
  };
  if(n===2){
    const {suggest2,validate2}=await import('../puzzles/solver-two.mjs');
    const check=validate2(current);
    if(!check.valid)throw Error(check.errors.join(' '));
    for(let i=0;i<3&&!isSolved(current,n);i++){
      const pick=suggest2(current,{crossColor:3,maxCandidates:1,maxMs:4000}).candidates[0];
      if(!pick)break;
      append(pick.moves);
    }
  }else{
    if(n%2){
      const {validate,restoreFrameSequence}=await import('../solver/core.mjs');
      const middle=n===3?current:Uint8Array.from({length:54},(_,i)=>current[Math.floor(i/9)*n*n+Math.floor(n*n/2)]);
      const check=validate(middle);
      if(!check.valid)throw Error(check.errors.map(e=>e.message).join(' '));
      append(restoreFrameSequence(middle,[0,1,2,3,4,5]));
    }
    if(n===3){
      const {solvePattern}=await import('../puzzles/vendor/cubing/chunks/search-dynamic-solve-3x3x3-6UMZH4WB.js');
      append(solvePattern(Array.from(current,i=>'URFDLB'[i]).join('')).trim());
    }else{
      const {solveNxN}=await import('../puzzles/solver-nxn.mjs');
      append((await solveNxN(current,n)).moves);
    }
  }
  if(!isSolved(current,n))throw Error('Не удалось собрать куб из этого состояния. Проверьте раскраску.');
  const result=formatAlg([...frameTo(current,n),...invertAlg(solution,n)],n);
  if(!equal(replay(n,result),target))throw Error('Результат не совпал с рисунком. Проверьте раскраску.');
  return result;
}
