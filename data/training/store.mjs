// A shared, device-local journal. Timed solves stay in the timer's own sessions:
// penalties, deletions and edits are reflected immediately without double counting.
const prefix='twistforge.training.';
const prefs=prefix+'home.v1', journal=prefix+'journal.v1';
export const timerKey='rg2.desktop.timer.v1';
// Progress is opened from the overview. Filtering by this list also retires old pins.
export const slots=['timer','scramble','solver','virtual-puzzles','recognition','execution','stages','blind-practice','alphabet'];
export const practiceIds=['recognition','execution','stages','alphabet','blind-practice'];
export function read(k,def){
  try{return JSON.parse(localStorage.getItem(k))??def;}catch{return def;}
}
export function write(k,v){
  try{localStorage.setItem(k,JSON.stringify(v));return true;}catch{
    globalThis.RG2App?.toast?.('Не удалось сохранить данные. Экспортируйте прогресс и проверьте свободное место.');
    return false;
  }
}
function obj(v){return v&&typeof v==='object'&&!Array.isArray(v);}
const validParam=x=>typeof x==='string'&&x.length<=512||typeof x==='boolean'||Number.isFinite(x);
export function paramsOf(raw){
  if(!obj(raw))return {};
  return Object.fromEntries(Object.entries(raw).filter(([k,v])=>/^[a-zA-Z]\w{0,35}$/.test(k)&&!['id','type','constructor','prototype','paint','source','scramble'].includes(k)
    &&(validParam(v)||Array.isArray(v)&&v.length<=250&&v.every(validParam))).slice(0,40));
}
const safeIds=a=>Array.isArray(a)?a.filter(id=>slots.includes(id)):[];
export function home(){
  const raw=read(prefs,{});
  const order=[...new Set([...safeIds(raw.order),...slots])];
  return {order,pinned:[...new Set(safeIds(raw.pinned))],last:slots.includes(raw.last)?raw.last:null,
    options:Object.fromEntries(slots.map(id=>[id,paramsOf(raw.options?.[id])]))};
}
export function layout(change){return write(prefs,{...home(),...change});}
export function remember(id,options){
  if(!slots.includes(id))return;
  const h=home();
  if(options)h.options[id]=paramsOf(options);
  h.last=id;write(prefs,h);
}
export function history(){
  const a=read(journal,[]);
  return Array.isArray(a)?a.filter(x=>obj(x)&&Number.isFinite(x.at)&&slots.includes(x.id)):[];
}
export function record(id,event={}){
  if(!slots.includes(id)||!obj(event))return;
  const a=history(),params=paramsOf(event.params||home().options[id]);
  const e={...paramsOf(event),id,params,at:Date.now(),label:String(event.label??event.mode??id).slice(0,140)};
  if(!Number.isFinite(e.ms)||e.ms<0)delete e.ms;
  if(typeof e.correct!=='boolean')delete e.correct;
  a.push(e);
  // Keep the most recent attempts for recommendations; totals and calendar persist.
  const aggregate=read(prefix+'totals.v1',{});
  const day=dateKey(e.at);
  const x=aggregate[day]??={tries:0,hits:0,judged:0,time:0};
  x.tries++;x.time+=e.ms||0;
  if(typeof e.correct==='boolean'){x.judged++;if(e.correct)x.hits++;}
  write(prefix+'totals.v1',aggregate);
  if(a.length>2400)a.splice(0,a.length-2400);
  write(journal,a);
}
export function dateKey(at){
  const d=new Date(at);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
}
const skTimes=kind=>prefix+kind+'-times.v1';
export function skewbTimes(kind='skewb'){
  const raw=read(skTimes(kind),[]);
  return Array.isArray(raw)?raw.filter(t=>t?.kind===kind&&Number.isFinite(t.at)&&Number.isFinite(t.ms)&&t.ms>0&&typeof t.session==='string'&&typeof t.size==='string'):[];
}
export function addSkewbTime(size,session,ms,kind='skewb'){
  const times=skewbTimes(kind);
  times.push({kind,size,session,ms,at:Date.now(),dnf:false});
  return write(skTimes(kind),times.slice(-10000));
}
export function solves(){
  const raw=read(timerKey,{}),result=[];
  for(const s of Array.isArray(raw.sessions)?raw.sessions:[]){
    for(const r of Array.isArray(s?.results)?s.results:[]){
      if(!Number.isFinite(r?.ms)||r.ms<0)continue;
      result.push({at:Number(r.at)||0,ms:r.ms+(r.penalty==='+2'?2000:0),dnf:r.penalty==='DNF',
        session:String(s.name??''),size:Number(r.puzzle||s.size||3),kind:r.kind||s.kind||'cube',parts:r.parts});
    }
  }
  return result.concat(skewbTimes(),skewbTimes('mods'),skewbTimes('other')).sort((a,b)=>a.at-b.at);
}
export function summary(now=Date.now()){
  const days=read(prefix+'totals.v1',{}),timed=solves(),attempts=history();
  let time=0,tries=0,hits=0,judged=0;
  const activity={};
  for(const [day,x] of Object.entries(days)){
    if(!x)continue;
    time+=+x.time||0;tries+=+x.tries||0;hits+=+x.hits||0;judged+=+x.judged||0;
    activity[day]=+x.tries||0;
  }
  for(const t of timed){time+=t.ms;if(t.at){const k=dateKey(t.at);activity[k]=(activity[k]||0)+1;}}
  const groups=new Map();
  for(const e of attempts){
    if(!practiceIds.includes(e.id)||!(typeof e.correct==='boolean'||e.ms>0))continue;
    const k=JSON.stringify([e.id,e.params?.scheme,e.params?.family,e.params?.kind,e.params?.size,e.mode,e.label]);
    if(!groups.has(k))groups.set(k,[]);
    groups.get(k).push(e);
  }
  const topics=[...groups.values()].map(list=>{
    const last=list.at(-1),recent=list.slice(-10),tested=recent.filter(e=>typeof e.correct==='boolean');
    const miss=tested.filter(e=>!e.correct).length;
    const ms=list.filter(e=>e.ms>0&&e.correct!==false).map(e=>e.ms);
    const mean=a=>a.reduce((s,n)=>s+n,0)/Math.max(1,a.length);
    const avg=mean(ms.slice(-5)),before=mean(ms.slice(-10,-5)),slower=ms.length>=10&&before>0?Math.round(100*(avg/before-1)):0;
    const age=Math.floor((now-last.at)/86400000);
    const mastered=tested.length>=5&&miss===0;
    const reason=miss?'Ошибок за последние '+tested.length+' попыток · '+miss:
      slower>=10?'Среднее время выросло на '+slower+'%':age>=7?'Дней без повторения · '+age:
      !mastered?'Закрепить упражнение':'Серия без ошибок · '+tested.length;
    return {last,miss,avg,reason,mastered,score:miss*10+Math.min(8,Math.max(0,slower/2))+Math.min(6,age/3)+(mastered?0:1)};
  }).sort((a,b)=>b.score-a.score||b.last.at-a.last.at);
  return {attempts,timed,time,tries,hits,judged,activity,topics};
}
export function format(ms){
  if(!Number.isFinite(ms))return '—';
  const t=Math.round(ms/10),s=((t%6000)/100).toFixed(2);
  return t>=6000?Math.floor(t/6000)+':'+s.padStart(5,'0'):s;
}
