import {normalizeSpec,puzzleAdapter} from '../puzzles/model.mjs';

export const TIMER_KEY='rg2.desktop.timer.v1';
export const SCRAMBLE_KEY='twistforge.training.scrambles.v1';
export const kinds={cube:'Куб',pyramid:'Пирамидка',dodecahedron:'Додекаэдр'};
export const modes={off:'Общее время',cfop:'CFOP · 4 этапа',blind:'Блайнд · 2 этапа'};
export const stages={off:[],cfop:['Cross','F2L','OLL','PLL'],blind:['Запоминание','Исполнение']};
export const windows=[3,5,12,50,100,1000];
export const title=({kind,size})=>`${kinds[kind]} ${size}×${size}`;
export const same=(a,b)=>a.kind===b.kind&&a.size===b.size;
export const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
export function specOf(value,fallback={kind:'cube',size:3}){
  try{return normalizeSpec(value);}catch{return fallback;}
}
export function read(storage,key){
  try{const x=JSON.parse(storage.getItem(key));if(x&&typeof x==='object')return x;}catch{}
  return {};
}
export function createSession(spec,name){
  return {...normalizeSpec(spec),id:uid(),name:name.trim().slice(0,60)||title(spec),createdAt:Date.now(),results:[]};
}
// Preserve each attempt and its original date, including old sessions that mixed puzzle sizes.
export function readTimer(storage){
  const raw=read(storage,TIMER_KEY),current=specOf(raw),sessions=[];
  let active;
  for(const src of Array.isArray(raw.sessions)?raw.sessions:[]){
    if(!Array.isArray(src?.results)||typeof src.id!=='string')continue;
    const preferred=specOf({kind:src.kind||current.kind,size:src.size??current.size});
    const groups=new Map();
    for(const result of src.results){
      if(!Number.isFinite(result?.ms)||result.ms<0||typeof result.id!=='string')continue;
      const spec=specOf({kind:result.kind||src.kind||'cube',size:result.puzzle??preferred.size},preferred);
      const groupKey=spec.kind+spec.size;
      if(!groups.has(groupKey))groups.set(groupKey,{...spec,results:[]});
      groups.get(groupKey).results.push({...result,puzzle:spec.size,kind:spec.kind,
        penalty:['DNF','+2'].includes(result.penalty)?result.penalty:'',
        at:Number.isFinite(result.at)?result.at:0,scramble:typeof result.scramble==='string'?result.scramble:'',
        parts:Array.isArray(result.parts)?result.parts.filter(p=>p&&Number.isFinite(p.ms)&&p.ms>=0&&typeof p.label==='string'):[]});
    }
    const rows=[...groups.values()].sort((a,b)=>Number(same(b,preferred))-Number(same(a,preferred)));
    if(!rows.length)rows.push({...preferred,results:[]});
    rows.forEach((g,i)=>{
      const name=String(src.name||'Сессия').slice(0,60)+(rows.length>1?' · '+title(g):'');
      const session={...src,...g,name,id:i?src.id+'-'+g.kind+g.size:src.id};
      sessions.push(session);
      if(src.id===raw.activeId&&!i)active=session;
    });
  }
  if(!sessions.length)sessions.push(createSession(current,'Основная'));
  active??=sessions.find(s=>same(s,current))||sessions[0];
  const state={...raw,sessions,activeId:active.id,size:active.size,kind:active.kind,
    inspection:!!raw.inspection,hidden:!!raw.hidden,
    hold:[0,200,300,500,700,1000].includes(raw.hold)?raw.hold:500,
    split:Object.hasOwn(modes,raw.split)?raw.split:'off'};
  if(!same(active,current))selectSession(state,current);
  return state;
}
export function selectSession(state,spec,name){
  const wanted=normalizeSpec(spec);
  let session=state.sessions.find(s=>same(s,wanted)&&(name?s.name===name:s.id===state.activeId));
  session??=state.sessions.find(s=>same(s,wanted)&&(!name||s.name===name));
  if(!session){session=createSession(wanted,name||'Основная');state.sessions.push(session);}
  Object.assign(state,wanted,{activeId:session.id});
  if(state.split==='cfop'&&(state.kind!=='cube'||state.size!==3))state.split='off';
  return session;
}
export function parseTime(value){
  const s=String(value).trim().replace(',','.');
  if(!/^(?:(?:\d{1,4}):[0-5]?\d|\d{1,6})(?:\.\d{1,3})?$/.test(s))throw Error('Введите время в секундах или в формате 1:23,456.');
  const parts=s.split(':').map(Number),ms=Math.round((parts.pop()+60*(parts.pop()||0))*1000);
  if(!ms)throw Error('Время должно быть больше нуля.');
  return ms;
}
export function time(ms){
  if(ms==null||Number.isNaN(ms))return '—';
  if(!Number.isFinite(ms))return 'DNF';
  ms=Math.round(ms);
  const min=Math.floor(ms/60000),sec=Math.floor(ms/1000)%60;
  return (min?min+':'+String(sec).padStart(2,'0'):sec)+'.'+String(ms%1000).padStart(3,'0');
}
export function resultValue(r){return !r||r.penalty==='DNF'?Infinity:r.ms+(r.penalty==='+2'?2000:0);}
export const resultText=r=>time(resultValue(r))+(r?.penalty==='+2'?'+':'');
export const inspectPenalty=ms=>ms>17000?'DNF':ms>15000?'+2':'';
function lowerBound(a,v){
  let lo=0,hi=a.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(a[mid]<v)lo=mid+1;else hi=mid;}
  return lo;
}
// Mo3 retains all attempts. Longer windows trim the fastest and slowest 5% (round up).
export function rolling(values,n){
  if(values.length<n)return {last:null,best:null};
  const trim=n===3?0:Math.ceil(n/20),sorted=[];
  let sum=0,last=null,best=Infinity;
  for(let i=0;i<values.length;i++){
    const v=values[i];
    if(i>=n){
      const old=values[i-n];sorted.splice(lowerBound(sorted,old),1);
      if(Number.isFinite(old))sum-=old;
    }
    sorted.splice(lowerBound(sorted,v),0,v);
    if(Number.isFinite(v))sum+=v;
    if(i+1<n)continue;
    if(sorted[n-trim-1]===Infinity){last=Infinity;continue;}
    let middle=sum;
    for(let j=0;j<trim;j++)middle-=sorted[j]+(Number.isFinite(sorted[n-j-1])?sorted[n-j-1]:0);
    last=middle/(n-2*trim);best=Math.min(best,last);
  }
  return {last,best};
}
export function summary(results){
  let best=Infinity,dnf=0,total=0;
  const records=[],days=new Map(),values=results.map(resultValue);
  results.forEach((r,i)=>{
    const ms=values[i],day=r.at?new Date(r.at).toLocaleDateString('ru-RU'):'Без даты';
    if(ms===Infinity)dnf++;
    else{total+=ms;if(ms<best){best=ms;records.push(r);}}
    days.set(day,(days.get(day)||0)+1);
  });
  const clean=values.filter(Number.isFinite);
  return {values,clean,records,days,best:clean.length?best:null,average:clean.length?total/clean.length:null,
    dnf,windows:Object.fromEntries(windows.map(n=>[n,rolling(values,n)]))};
}
export function splitParts(split,marks,ms){
  const labels=stages[split];
  if(!labels?.length||marks.length!==labels.length-1)return [];
  return [...marks,ms].map((total,i)=>({label:labels[i],ms:Math.round(total)-Math.round(marks[i-1]||0)}));
}
export function defaultLength({kind,size}){
  if(kind==='cube')return [0,0,11,20,40,60,80,100][size]||Math.min(250,size*12);
  return Math.min(250,kind==='pyramid'?size*6:size*12);
}
export const facesOf=spec=>spec.kind==='cube'?spec.size===2?'RUF':'URFDLB':spec.kind==='pyramid'?'ULRB':'ABCDEFGHIJKL';
const axis={R:'x',L:'x',U:'y',D:'y',F:'z',B:'z'};
const choose=(arr,rng)=>arr[Math.floor(rng()*arr.length)];
export async function generate(options={}){
  const spec=normalizeSpec(options),{kind,size}=spec,{length=defaultLength(spec),rng=Math.random}=options;
  if(options.randomState){
    if(kind!=='cube'||size>3)throw Error('Случайное состояние доступно для 2×2 и 3×3.');
    const {wasmRandomScrambleForEvent}=await import('../puzzles/vendor/cubing/chunks/twips-IMF5RNH5.js');
    const text=String(await wasmRandomScrambleForEvent(size===2?'222':'333'));
    return checkSequence(await puzzleAdapter(spec),text).text;
  }
  if(!Number.isInteger(length)||length<1||length>1000)throw Error('Задайте длину от 1 до 1000 ходов.');
  const cube=kind==='cube',allowed=options.faces??facesOf(spec);
  const keys=[...(cube?'URFDLB':facesOf(spec))].filter(f=>allowed.includes(f));
  const axisOf=f=>cube?axis[f]:f;
  if(!keys.length||(length>1&&new Set(keys.map(axisOf)).size<2))throw Error('Выберите движения как минимум по двум разным осям.');
  const puzzle=cube?null:(options.adapter||await puzzleAdapter(spec)).puzzle;
  const maxWidth=cube?Math.floor(size/2):puzzle.axes[0].layerCount-(kind==='pyramid'?1:0);
  const powers=kind==='pyramid'?[1,-1]:kind==='cube'?[1,-1,2]:[1,-1,2,-2];
  const suffix=v=>Math.abs(v)===2?(v<0?"2'":'2'):v<0?"'":'';
  const power=powers.filter(v=>!options.powers||options.powers.includes(v));
  if(!power.length)throw Error('Нужно включить хотя бы один вид поворота.');
  const out=[];
  let last='';
  const normalize=cube?null:(await import('../puzzles/poly-core.mjs')).normalizePolyMove;
  for(let i=0;i<length;i++){
    const face=choose(keys.filter(f=>axisOf(f)!==last),rng);
    last=axisOf(face);
    const turns=choose(power,rng);
    const width=1+Math.floor(rng()*((options.wide??true)?maxWidth:1));
    const slice=options.inner&&maxWidth>=2&&rng()<0.3?2+Math.floor(rng()*(maxWidth-1)):0;
    if(cube)out.push((slice?slice+face:width===1?face:(width>2?width:'')+face+'w')+suffix(turns));
    else{
      const layers=slice?[slice-1]:Array.from({length:width},(_,j)=>j);
      out.push(normalize({axis:face,layers,turns},puzzle).token);
    }
  }
  return out.join(' ');
}
export function checkSequence(adapter,text){
  if(typeof text!=='string'||!text.trim())throw Error('Введите последовательность ходов.');
  if(text.length>10000)throw Error('Слишком длинная запись. Допустимо до 1000 ходов.');
  const moves=adapter.parse(text);
  if(!moves.length||moves.length>1000)throw Error('Нужно от 1 до 1000 ходов.');
  return {moves,text:moves.map(m=>adapter.format(m)).join(' ')};
}
