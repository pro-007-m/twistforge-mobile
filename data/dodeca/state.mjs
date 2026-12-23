import {createPolyPuzzle, applyPolyAlg, formatPolyAlg, parsePolyAlg} from '../puzzles/poly-core.mjs';

export const puzzleFor=size=>createPolyPuzzle('dodecahedron',size);
export const encodePaint=state=>Array.from(state,x=>x.toString(16)).join('');
export function decodePaint(p,paint){
  if(typeof paint!=='string'||paint.length!==p.faceletCount||/[^0-9abc]/.test(paint))throw Error('Размер позиции не совпадает с моделью.');
  const result=Uint32Array.from(paint,x=>parseInt(x,16)),counts=new Int32Array(13);
  for(const f of p.facelets){
    if(f.black!==(result[f.index]===12))throw Error('Область без наклеек должна оставаться пустой.');
    counts[f.color]++;counts[result[f.index]]--;
  }
  if(counts.some(Boolean))throw Error('Проверьте количество деталей каждого цвета.');
  return result;
}
export function checkFormula(size,setup,formula){
  if(!formula?.trim()||formula.length>512)throw Error('Введите формулу длиной до 512 символов.');
  const p=puzzleFor(size);
  if(/\d\s*(?:[’'′]\s*)?\d{3,}/.test(formula)||/[)\]]\s*\d{3,}/.test(formula))throw Error('Слишком много повторов.');
  const moves=parsePolyAlg(formula,p);
  if(!moves.length||moves.length>120)throw Error('Формула должна содержать от 1 до 120 ходов.');
  const goal=p.solvedState(),start=applyPolyAlg(goal,p,setup),last=applyPolyAlg(start,p,moves);
  if(last.some((v,i)=>v!==goal[i]))throw Error('После формулы остаются несовпадающие цвета. Проверьте хват и направление ходов.');
  return formatPolyAlg(moves,p);
}

export function fragment(moves,range){
  if(range&&Number.isInteger(range[0])&&Number.isInteger(range[1])&&range[0]>=1&&range[0]<=range[1]&&range[1]<=moves.length)return range;
  // Prefer a short passage on neighbouring axes. End before the grip changes.
  let best=0,score=-Infinity;
  const length=Math.min(4,moves.length);
  for(let i=0;i+length<=moves.length;i++){
    const axes=moves.slice(i,i+length).map(m=>m.token.match(/[A-L]/i)?.[0]);
    const v=(axes[0]===axes[2]?2:0)+(axes[1]===axes[3]?2:0)-new Set(axes).size;
    if(v>score){best=i;score=v}
  }
  return [best+1,best+length];
}
export const nameFor=n=>({2:'Киломинкс',3:'Мегаминкс',4:'Мастер Киломинкс',5:'Гигаминкс'}[n]||'Додекаэдр');
export const dimension=n=>n+'×'+n;
export const validSize=n=>Number.isInteger(n)&&n>=2&&n<=20;

// Use a single entry in the existing device backup, including per-formula timings.
const storageKey='rg2.dodeca.v1';
function records(){
  const data=JSON.parse(localStorage.getItem(storageKey));
  return data&&typeof data==='object'&&!Array.isArray(data)?data:{};
}
export function load(key,initial=null){
  try{return records()[key]??initial}catch{return initial}
}
export function save(key,value){
  try{localStorage.setItem(storageKey,JSON.stringify({...records(),[key]:value}));return true}catch{return false}
}
export function rateOptions(p,options){
  const values=options.map(({alg})=>{
    const moves=p.parseAlg(alg);
    const axes=new Set(moves.map(m=>m.axis)).size;
    const deep=moves.filter(m=>m.layers.some(l=>l>0)).length;
    const doubles=moves.filter(m=>Math.abs(m.turns)===2).length;
    const back=moves.filter(m=>!['A','C','D','E'].includes(m.axis)).length;
    const switches=moves.filter((m,i)=>i>0&&m.axis!==moves[i-1].axis).length;
    const speed=moves.length+.35*doubles+.33*deep+.12*back;
    const ease=2*axes+.42*back+.24*switches+.6*deep;
    return [speed,ease,.55*speed+.45*ease];
  });
  const result=options.map(()=>[]);
  if(options.length>1)for(const [i,title] of ['На скорость','Удобный хват','Баланс'].entries()){
    const scores=values.map(v=>v[i]);
    if(Math.max(...scores)-Math.min(...scores)<.001)continue;
    result[scores.indexOf(Math.min(...scores))].push(title);
  }
  return result;
}
export function sessionTimes(key){
  const times=load('time.'+key);
  return Array.isArray(times)?times.filter(v=>Number.isFinite(v)&&v>0).slice(-50):[];
}
export function stats(times){
  if(!times.length)return 'Замеров пока нет';
  const recent=times.slice(-5),mean=recent.reduce((a,b)=>a+b,0)/recent.length;
  return 'Лучшее '+seconds(Math.min(...times))+' · среднее за '+recent.length+' — '+seconds(mean);
}
export const seconds=ms=>(ms/1000).toFixed(2).replace('.',',')+' с';
