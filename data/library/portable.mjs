// Library-only transfers merge into the destination. They never erase unrelated training sessions.
import {normalize,key,activity,status} from './model.mjs';
const pins='twistforge.training.bookmarks.v1',own='twistforge.patterns.v1',fav='rg2.favorites';
const unique=values=>[...new Set(values)];
function read(store,k,def){return JSON.parse(store.getItem(k)||'null')??def;}
function limit(text){
  if(typeof text!=='string'||new TextEncoder().encode(text).length>8*1024*1024)throw Error('Максимальный размер файла — 8 МБ.');
}
export function collectionFile(store=localStorage,validator=globalThis.RG2Storage){
  const db=normalize(read(store,key,{})),stars=read(store,fav,[]);
  const attempts=activity(read(store,'twistforge.training.journal.v1',[]));
  for(const id of stars){
    const last=attempts.get(id)?.at(-1);
    if(last&&last.at>(db.marks[id]?.at||0))db.marks[id]={stage:status({id},db,attempts).stage,at:last.at};
  }
  const b=Object.fromEntries(Object.entries(read(store,pins,{})).filter(([id])=>stars.includes(id)));
  const items=read(store,own,[]);
  const data={ [key]:JSON.stringify(db),[fav]:JSON.stringify(stars),[own]:JSON.stringify(items),[pins]:JSON.stringify(b) };
  validator.validateEntries(Object.entries(data));
  const result=JSON.stringify({format:'twistforge-library',version:1,scope:'training',data});
  limit(result);return result;
}
export function mergePlan(text,store=localStorage,validator=globalThis.RG2Storage){
  limit(text);
  const raw=JSON.parse(text.replace(/^\uFEFF/,''));
  if(raw?.format!=='twistforge-library'||raw.version!==1||!raw.data||[key,fav,own,pins].some(k=>typeof raw.data[k]!=='string')||Object.keys(raw.data).length!==4)
    throw Error('Нужен файл личной библиотеки TwistForge.');
  validator.validateEntries(Object.entries(raw.data));
  const from=k=>JSON.parse(raw.data[k]);
  const local=normalize(read(store,key,{})),incoming=normalize(from(key));
  const mapping=new Map(),patterns=read(store,own,[]),bookmarks=read(store,pins,{});
  function newId(prefix,exists){
    let n=Date.now();
    while(exists(prefix+n.toString(36)))n++;
    return prefix+n.toString(36);
  }
  for(const p of from(own)){
    const same=patterns.find(q=>q.title===p.title&&q.n===p.n&&q.formula===p.formula);
    const used=id=>patterns.some(q=>q.id===id);
    const id=same?.id||(used(p.id)?newId('own-',used):p.id);
    mapping.set(p.id,id);
    if(!same)patterns.push({...p,id});
  }
  for(const [old,p] of Object.entries(from(pins))){
    if(!/^exercise:[\w-]+$/.test(old))throw Error('Повреждён идентификатор тренировки.');
    const same=Object.keys(bookmarks).find(k=>JSON.stringify(bookmarks[k])===JSON.stringify(p));
    const used=id=>Object.hasOwn(bookmarks,id);
    const id=same||(used(old)?newId('exercise:',used):old);
    mapping.set(old,id);bookmarks[id]=p;
  }
  const remap=id=>mapping.get(id)||id;
  const stars=unique([...read(store,fav,[]),...from(fav).map(remap)]);
  for(const g of incoming.groups){
    const other=local.groups.find(x=>x.name.toLowerCase()===g.name.toLowerCase());
    const members=g.ids.map(remap).filter(i=>stars.includes(i));
    if(other)other.ids=unique([...other.ids,...members]);
    else {
      const used=id=>local.groups.some(x=>x.id===id);
      local.groups.push({...g,id:used(g.id)?newId('g-',used):g.id,ids:members});
    }
  }
  local.recent=unique([...local.recent,...incoming.recent.map(remap)]).slice(0,24);
  local.queries=unique([...local.queries,...incoming.queries]).slice(0,10);
  const marks=new Map(Object.entries(local.marks));
  for(const [k,v] of Object.entries(incoming.marks)){
    const id=remap(k);
    if(!marks.has(id)||marks.get(id).at<v.at)marks.set(id,v);
  }
  local.marks=Object.fromEntries(marks);
  const entries=[[fav,stars],[key,local],[own,patterns],[pins,bookmarks]].map(([k,v])=>[k,JSON.stringify(v)]);
  validator.validateEntries(entries);
  return {entries,groups:incoming.groups.length,count:from(fav).length};
}
export function mergeWrite(store,plan){
  const before=plan.entries.map(([k])=>[k,store.getItem(k)]);
  try{for(const [k,v] of plan.entries)store.setItem(k,v);}
  catch{
    for(const [k] of before)store.removeItem(k);
    for(const [k,v] of before)if(v!==null)store.setItem(k,v);
    throw Error('Не удалось сохранить библиотеку. Проверьте свободное место.');
  }
}
