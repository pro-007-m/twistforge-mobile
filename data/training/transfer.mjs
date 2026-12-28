import {collectionFile,mergePlan,mergeWrite} from '../library/portable.mjs';
// Only practice data moves between profiles. Device, updater and developer settings stay local.
const allowed=/^(?:twistforge\.patterns\.v1$|rg2\.(?:favorites$|desktop\.(?:timer|alphabet)\.|(?:oll|pll|cross|f2l|coll|roux|blind|pocket|dodeca)\.)|twistforge\.(?:training|oll|py|pyramid|four|five|nxn)\.)/;
const maxBytes=8*1024*1024;
function keys(storage){
  return Array.from({length:storage.length},(_,i)=>storage.key(i)).filter(k=>allowed.test(k));
}
export function unpack(text,validator=globalThis.RG2Storage){
  if(typeof text!=='string'||new TextEncoder().encode(text).length>maxBytes)throw Error('Максимальный размер файла — 8 МБ.');
  const raw=JSON.parse(text.replace(/^\uFEFF/,''));
  if(raw?.format!=='rg2-backup'||raw.version!==1||!raw.data||typeof raw.data!=='object'||Array.isArray(raw.data))throw Error('Нужен файл прогресса TwistForge.');
  const list=Object.entries(raw.data).filter(([k])=>allowed.test(k));
  if(!list.length)throw Error('В файле нет данных тренировок.');
  if(!validator?.validateEntries)throw Error('Модуль проверки не загрузился.');
  validator.validateEntries(list);
  return list;
}
export function pack(storage=localStorage,validator=globalThis.RG2Storage){
  const data=Object.fromEntries(keys(storage).map(k=>[k,storage.getItem(k)]));
  const result=JSON.stringify({format:'rg2-backup',version:1,scope:'training',date:new Date().toISOString(),data});
  unpack(result,validator);
  return result;
}
export function apply(storage,list){
  const previous=keys(storage).filter(k=>k!=='twistforge.patterns.v1'||list.some(([key])=>key===k)).map(k=>[k,storage.getItem(k)]);
  try{
    for(const [k] of previous)storage.removeItem(k);
    for(const [k,v] of list)storage.setItem(k,v);
  }catch{
    for(const [k] of list)storage.removeItem(k);
    for(const [k,v] of previous)storage.setItem(k,v);
    throw Error('Недостаточно места. Прежние данные восстановлены.');
  }
}
function reason(e){return e instanceof SyntaxError?'Ошибка в JSON. Проверьте файл прогресса.':e.message;}
export function receiveTraining(text){
  try{
    if(typeof text==='string'&&text.length<=maxBytes&&JSON.parse(text.replace(/^\uFEFF/,''))?.format==='twistforge-library'){
      const plan=mergePlan(text);
      if(!confirm('Объединить библиотеки? В файле сохранено карточек — '+plan.count+', коллекций — '+plan.groups+'. Текущие тренировки сохранятся.'))return false;
      mergeWrite(localStorage,plan);location.reload();return true;
    }
    const list=unpack(text);
    const sessions=JSON.parse(list.find(([k])=>k==='rg2.desktop.timer.v1')?.[1]||'{}').sessions||[];
    const n=sessions.reduce((sum,s)=>sum+s.results.length,0);
    if(!confirm('Сборок в файле — '+n+'. Данные тренировок, замеры, словари, коллекции, узоры и избранное на этом устройстве будут заменены. Сначала сохраните текущий прогресс, если хотите оставить его копию. Загрузить файл?'))return false;
    apply(localStorage,list);location.reload();return true;
  }catch(e){globalThis.RG2App?.toast(reason(e));return false;}
}
function send(type,values={}){
  const data={type,...values};
  if(globalThis.RG2NativePort?.postMessage){globalThis.RG2NativePort.postMessage(JSON.stringify(data));return true;}
  if(globalThis.chrome?.webview?.postMessage){globalThis.chrome.webview.postMessage(data);return true;}
  return false;
}
export function download({toast,libraryOnly=false}){
  try{
    const text=libraryOnly?collectionFile():pack();if(send('export-training',{text,libraryOnly}))return;
    const url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a');
    a.href=url;a.download=libraryOnly?'TwistForge-library.json':'TwistForge-progress.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }catch(e){toast(reason(e));}
}
export function upload({toast}){
  if(send('import-training'))return;
  const file=document.createElement('input');file.type='file';file.accept='application/json,.json';
  file.onchange=async()=>{if(!file.files[0])return;try{
    if(file.files[0].size>maxBytes)throw Error('Файл больше 8 МБ.');
    receiveTraining(await file.files[0].text());
  }catch(e){toast(reason(e));}};
  file.click();
}
if(typeof window!=='undefined')window.TwistForgeTraining={receiveImport:receiveTraining};
