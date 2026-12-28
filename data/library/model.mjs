// Library entries keep the original deep link as their primary key, including sized bookmarks.
import {preparation} from '../lessons/oll.mjs';
import {applyAlg,solvedState} from '../puzzles/core.mjs';
export const key='twistforge.training.library.v1';
export const colors=['#f8f8f8','#f32b36','#00bd60','#ffe600','#ff8208','#1667e8'];
export const levels=['Начальный','Средний','Сложный'];
export const stages=['Ещё не учил','Учу','Закрепляю','Освоено'];
const aliases=new Map(Object.entries({
  олл:'oll',ол:'oll',плл:'pll',пл:'pll',колл:'coll',ф2л:'f2l',фтуэл:'f2l',кфоп:'cfop',сфоп:'cfop',
  кросс:'cross',крест:'cross',рукс:'roux',роукс:'roux',блайнд:'blind',вслепую:'blind',блд:'blind',bld:'blind',
  ортега:'ortega',пираминкс:'пирамидки',пирамидка:'пирамидки',pyraminx:'пирамидки',
  skewb:'скьюбы',скьюб:'скьюбы',megaminx:'мегаминкс',шахматка:'шахматы',шахматная:'шахматы',checkerboard:'шахматы',
  снежинка:'snowflake',сани:'sune',антисуне:'antisune',сан:'sune',узор:'узоры',паритеты:'паритет',parity:'паритет'
}));
const prime=s=>String(s??'').replace(/[′’‘`´]/g,"'").replace(/″/g,'2');
export function words(s){
  return prime(s).toLowerCase().replace(/ё/g,'е').replace(/(\d)\s*[хx×*]\s*(?=\d)/g,'$1×')
    .replace(/(oll|pll|coll|f2l|олл|плл|колл|ф2л|eg)(\d+)/g,'$1 $2')
    .replace(/[^a-zа-я0-9×']+/gu,' ').trim();
}
// Expand both directions once per entry. Keep the original text so a prefix
// or a fragment of a translated name still matches while the user is typing.
const equivalents=new Map();
for(const [alias,name] of aliases){
  if(!equivalents.has(name))equivalents.set(name,new Set([name]));
  equivalents.get(name).add(alias);
}
function searchable(text){
  const extra=new Set();
  for(const token of text.split(' ')){
    const group=equivalents.get(aliases.get(token)||token);
    if(group)for(const alternate of group)extra.add(alternate);
  }
  return ' '+text+' '+[...extra].join(' ')+' ';
}
function contains(index,token){
  if(/^\d+$/.test(token))return index.includes(' '+token+' ');
  return index.includes(token.length===1?' '+token:token);
}
// Token boundaries matter: R is not R', R2, r or Rw. A run can be pasted without spaces.
export function moves(input){
  const s=prime(input).replace(/[\s()[\],·]+/g,'').replace(/2'/g,'2');
  if(!s||s.length>2000)return '';
  const tokens=s.match(/\d*[RLUDFBMESrludfbxyz](?:w)?[2']?/g);
  if(!tokens||tokens.join('')!==s)return '';
  return tokens.map(t=>t.replace(/[rludfb]/,m=>m.toUpperCase()+'w')).join(' ');
}
const cleanId=x=>typeof x==='string'&&x.length>0&&x.length<=512;
const ids=xs=>Array.isArray(xs)?[...new Set(xs.filter(cleanId))].slice(0,2500):[];
export function normalize(data={}){
  const groups=[];
  for(const g of Array.isArray(data?.groups)?data.groups:[]){
    if(groups.length>=100||!/^g-[\w-]{1,60}$/.test(g?.id)||typeof g.name!=='string'||!g.name.trim()||groups.some(x=>x.id===g.id))continue;
    groups.push({id:g.id,name:g.name.trim().slice(0,48),ids:ids(g.ids)});
  }
  return {groups,queries:ids(data?.queries).slice(0,10),recent:ids(data?.recent).slice(0,24),
    marks:Object.fromEntries(Object.entries(data?.marks||{}).filter(([id,v])=>cleanId(id)&&Number.isInteger(v?.stage)&&stages[v.stage]&&Number.isFinite(v.at)).slice(0,2500))};
}
export function activity(log){
  const byId=new Map();
  for(const e of log){
    const id=e.libraryId||e.caseId;
    if(!id||typeof e.correct!=='boolean')continue;
    if(!byId.has(id))byId.set(id,[]);
    byId.get(id).push(e);
  }
  return byId;
}
export function status(row,db,stats){
  const a=stats.get(row.id)||[],last=a.at(-1),mark=db.marks[row.id];
  const recent=a.slice(-5),wins=recent.filter(t=>t.correct).length;
  const stage=(mark&&(!last||mark.at>=last.at))?mark.stage:!a.length?0:wins===5?3:wins>=3?2:1;
  return {stage,attempts:a.length,wins,total:recent.length};
}
export function pocketGroup(id){
  return ({P2_LBL_OLL:'OLL',P2_LBL_PLL:'PLL',P2_ORT_OLL:'ORTEGA',P2_PBL:'PBL'})[id.split('-')[0]];
}
export function entry(raw,extra,personal){
  const {item:i,path='',text=''}=raw,l=i.lesson;
  const id=i.id,title=i.title,trail=path.replace(/(\d)[хxХX](\d)/g,'$1×$2');
  const puzzle=i.kind==='training'||i.kind==='tool'?'Тренажёры':i.own?i.n+'×'+i.n:i.pocket?'2×2':i.lesson||i.first||i.pattern||i.blind?'3×3':
    i.nxn?(i.size||6)+'×'+(i.size||6):i.four?'4×4':i.five?'5×5':i.dodeca?'Додекаэдры':i.pyramid?'Пирамидки':
    i.mods?'Модификации 3×3':i.skewb?'Скьюбы':i.other?'Другие головоломки':trail.split(' / ')[0]||'Другое';
  const descriptor=trail+' '+title;
  const family=l?.family||(l?'OLL':extra?.group||pocketGroup(id)||extra?.family||'');
  const method=family==='ROUX'?'Roux':l?'CFOP':i.pattern?'Узоры':/вслепую|блайнд|BLD/i.test(descriptor)?'Блайнд':
    /ortega|ортега/i.test(descriptor)?'Ortega':/CLL/.test(descriptor)?'CLL':/EG[ -]?[12]?/.test(descriptor)?'EG':
    /LBL/.test(descriptor)?'LBL':/начинающ|перв[а-я]+ сборк|основы/i.test(descriptor)?'Основы':
    /CFOP|КФОП/i.test(descriptor)?'CFOP':/яу|yau/i.test(descriptor)?'Yau':/hoya/i.test(descriptor)?'Hoya':
    i.kind==='training'||i.tool?'Практика':i.kind==='submenu'?'Разделы':'Уроки';
  const section=family||i.group||(/паритет/i.test(descriptor)?'Паритет':/центр/i.test(descriptor)?'Центры':/р[её]бр/i.test(descriptor)?'Рёбра':'');
  const formulas=[...new Set([personal,...(l?.choices||[]).map(c=>c.formula),...(i.variants||[]),...(extra?.algorithms||[]),extra?.basic,...(extra?.setups||[]),extra?.setup,l?.setup,extra?.ollSetup].filter(f=>typeof f==='string'&&f.trim()))];
  const depth=formulas.length?Math.min(...formulas.map(s=>s.trim().split(/\s+/).length)):0;
  const difficulty=levels[method==='Основы'?0:['COLL','EG1','EG2','CLL'].includes(family)||depth>=12||/слепую|ускорени|паритет/i.test(descriptor)?2:depth>=6||['F2L','PLL','OLL','ROUX'].includes(family)||/продвинут/i.test(descriptor)?1:0];
  const heading=words(title);
  const hay=searchable(words([title,trail,text,puzzle,method,section,i.group,l?.code,l?.pattern?.description,extra?.hint,
    family==='COLL'?'колл':family==='CROSS'?'крест':'',extra?.family,extra?.number,method==='CFOP'?'кфоп':'',
    l?family+' '+l.number:'',i.pattern?'узоры':'',family==='ROUX'?'Roux':'',/мегаминкс/i.test(descriptor)?'megaminx':''].join(' ')));
  return {id,item:i,title,path:trail,text,puzzle,method,section,difficulty,formulas,extra,hay,heading,names:searchable(heading),
    notation:formulas.map(s=>moves(s)||prime(s).trim().replace(/\s+/g,' '))};
}
export function match(row,query){
  const {q,seq,tokens,exact}=query;
  if(exact&&!seq){
    const index=row.notation.indexOf(exact);
    if(index>=0)return {score:600,formula:row.formulas[index]};
  }
  if(seq){
    let pos=row.notation.indexOf(seq);
    if(pos>=0)return {score:600,formula:row.formulas[pos]};
    pos=row.notation.findIndex(s=>(' '+s+' ').includes(' '+seq+' '));
    if(pos>=0)return {score:320,formula:row.formulas[pos]};
    // Short strings such as "bl" are also the beginning of a name.
    if(exact.includes(' ')||seq.includes("'"))return;
  }
  if(!q)return exact?undefined:{score:0};
  if(!tokens.every(t=>contains(row.hay,t)))return;
  const title=row.names;
  const score=row.heading===q?500:title.includes(' '+q+' ')?430:
    row.heading.startsWith(q)?400:title.includes(' '+q)?360:title.includes(q)?300:
    tokens.every(t=>contains(title,t))?240:row.hay.includes(' '+q)?150:90;
  return {score};
}
export function queryOf(value){
  const q=words(value);
  // A method name and a spaced sequence of turns are different requests.
  const seq=/^(f2l|bld)$/.test(q)?'':moves(value);
  return {q,tokens:q.split(' '),seq,exact:prime(value).trim().replace(/\s+/g,' ')};
}
const cache=new WeakMap();
export function views(row){
  if(cache.has(row))return cache.get(row);
  const two=row.puzzle==='2×2',n=two?2:3;
  const state=two?applyAlg(applyAlg(solvedState(2),2,'x2'),2,row.extra.setup):preparation(row.item.lesson).frames.at(-1);
  // U adjusts the last layer. A y turn changes the entire grip, including the side centres.
  const list=[];
  for(const grip of ['','y','y2',"y'"]){
    let start=grip?applyAlg(state,n,grip):state;
    for(const auf of (['CROSS','ROUX'].includes(row.section)?['']:['','U','U2',"U'"])){
      const facelets=auf?applyAlg(start,n,auf):start;
      list.push({facelets,grip,auf});
    }
  }
  cache.set(row,list);
  return list;
}
export function findView(row,n,paint){
  if(n===2?(!row.extra?.setup||row.puzzle!=='2×2'):!row.item.lesson)return;
  return views(row).find(({facelets})=>Object.entries(paint).every(([i,c])=>c===6?facelets[i]!==3:facelets[i]===c));
}
