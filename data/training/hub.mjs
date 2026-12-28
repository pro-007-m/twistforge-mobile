export {library,ownPattern,rememberItem,forgetItem} from '../library/view.mjs';
import {home,layout,record,remember,history,summary,format,paramsOf,slots,practiceIds,read,write} from './store.mjs';
import {mountProgress} from './progress.mjs';

export const definitions=[
  ['timer','Таймер','Сессии, инспекция и этапы сборки','timer'],
  ['scramble','Скрамблы','Перемешивание и просмотр по ходам','scramble'],
  ['solver','Решатель','Кубы, скьюбы, пирамидки, додекаэдры и другие головоломки','solver'],
  ['virtual-puzzles','Виртуальные головоломки','Свободная сборка и подсказки','virtual-puzzles'],
  ['recognition','Распознавание','Узнайте ситуацию по схеме или модели','pll'],
  ['execution','Исполнение','Сетапы, повторы и личные алгоритмы','tools'],
  ['stages','По этапам','От креста до последнего слоя','G2F'],
  ['blind-practice','Блайнд','Образы, память и сборка вслепую','blind-3x3'],
  ['alphabet','Азбука блайнда','Буквы рёбер и углов на 3×3','alphabet'],
  ['progress','Мой прогресс','Статистика, повторение и перенос данных','progress'],
  ['blind-3x3','Разбор блайнда','Цепочки букв и исполнение на 3×3','blind-3x3']
].map(([id,title,description,art])=>({id,title,description,art}));
export const def=id=>definitions.find(t=>t.id===id);
const bookmarks='twistforge.training.bookmarks.v1';
function catalogs({phases,esc,icon}){
  const links=['F2L_CASES','OLL','COLL_CASES','PLL'].map(id=>{
    const total=phases?.get(id)?.items.filter(item=>item.lesson).length;
    if(!total)return '';
    const route=esc(JSON.stringify({type:'phase',id,source:'tools'}));
    return `<button class="tr-quiet" data-route="${route}">${id.replace('_CASES','')} · ${total} ${icon('arrow')}</button>`;
  }).join('');
  return links?`<h2 class="tr-catalog-title">Алгоритмы 3×3</h2><div class="tr-actions tr-catalogs">${links}</div>`:'';
}
export function saved(key){
  const entry=read(bookmarks,{})[key],t=def(entry?.id);
  if(!t||!key.startsWith('exercise:'))return;
  return {id:key,title:String(entry.title||t.title),tool:t.art,kind:'training',dest:t.id,params:paramsOf(entry.params)};
}
const note=(id,params={})=>{
  const group={CROSS:'Крест',PLUS:'Крест + пара',FOUR:'Все пары F2L',SLOT:'Последняя пара + OLL',LL:'Последний слой',centers:'Центры',edges:'Рёбра',parity:'Последние рёбра',METHOD:'Сборка по этапам',SPEED:'Ускорения',BASIC:'Начальные приёмы'};
  const generator={normal:'Обычный',state:'Случайное состояние',custom:'По параметрам',case:'По ситуации',stage:'По этапу',bulk:'Пакет',own:'Свой скрамбл'};
  const family=(id!=='scramble'||['case','stage'].includes(params.generator))?params.family:null;
  const labels=[params.exerciseLabel,({edge:'Рёбра',corner:'Углы',pyramid:'Пирамидка',dodecahedron:'Додекаэдр'})[params.kind],
    params.size>1?params.size+'×'+params.size:'',generator[params.generator],group[family]||family,
    ({cfop:'CFOP',blind:'Блайнд'})[params.split],params.only?.length?'Выбрано '+params.only.length:''];
  return [def(id)?.title,...labels].filter(Boolean).join(' · ');
};
function findSet(db,id,p){
  const signature=JSON.stringify(p);
  return Object.keys(db).find(k=>db[k]?.id===id&&JSON.stringify(db[k].params)===signature);
}
function pin(ctx,id,params,title){
  const db=read(bookmarks,{}),p=paramsOf(params);
  const existing=findSet(db,id,p);
  const key=existing||'exercise:'+Date.now().toString(36);
  for(const k of Object.keys(db))if(!ctx.favorites.has(k))delete db[k];
  if(existing&&ctx.favorites.has(existing)){
    ctx.toggleFavorite(key);
    delete db[key];write(bookmarks,db);
  }else{
    db[key]={id,params:p,title:String(title||note(id,p)).slice(0,142)};
    if(write(bookmarks,db))ctx.toggleFavorite(key);
  }
}
function pad(n){return String(n).padStart(2,'0');}
function tiles(ctx,ids,custom,opt){
  const {esc,icon,illustration}=ctx;
  return ids.map(id=>{
    const t=def(id),pinned=opt.pinned.includes(id),idx=opt.order.indexOf(id);
    return `<article class="tr-tile" data-tile="${id}">
      <button class="tr-open" data-tool="${id}">
       ${illustration(t.art)}<span><strong>${t.title}</strong><small>${t.description}</small></span>${icon('arrow')}
      </button>
      ${custom?`<div class="tr-arrange">
        <button data-change="pin" aria-pressed="${pinned}">${icon('star')}${pinned?'Открепить':'Закрепить'}</button>
        <button data-change="up" aria-label="Раньше · ${esc(t.title)}" ${idx===0?'disabled':''}>↑</button>
        <button data-change="down" aria-label="Позже · ${esc(t.title)}" ${idx===opt.order.length-1?'disabled':''}>↓</button>
      </div>`:''}
    </article>`;
  }).join('');
}
export function hub(host,ctx){
  const {esc,icon,illustration,go}=ctx;
  let custom=false;
  function show(focus){
    const opt=home(),stats=summary(),id=opt.last||'timer',params=opt.options[id]||{},recent=stats.timed.at(-1);
    const list=opt.order.filter(k=>!opt.pinned.includes(k)),pins=opt.order.filter(k=>opt.pinned.includes(k));
    const indicators=[
      ['Сборки',stats.timed.length],['Ответы',stats.tries],
      ['Точность',stats.judged?Math.round(100*stats.hits/stats.judged)+'%':'—']
    ];
    const grid=ids=>`<div class="tr-grid">${tiles(ctx,ids,custom,opt)}</div>`;
    const subhead=(title,count)=>`<h2 class="tr-caption">${title}<span>${pad(count)}</span></h2>`;
    const blurb=opt.last?note(id,params):'Начните с таймера или выберите упражнение';
    host.innerHTML=`<section class="tr-home">
      <div class="tr-title"><h1>Тренажёры</h1><button class="tr-quiet" data-edit aria-pressed="${custom}">${icon(custom?'check':'settings')}${custom?'Готово':'Настроить'}</button></div>
      ${custom?`<div class="tr-help">Закреплённые инструменты будут сверху. Стрелки меняют порядок плиток. <button data-reset>Вернуть исходный порядок</button></div>`:
      `<div class="tr-splash">
        <div><div class="eyebrow">${opt.last?'Последняя тренировка':'Быстрый старт'}</div><h2>${esc(blurb)}</h2>
          <div class="tr-actions"><button class="tr-cta" data-resume>${icon('play')}${opt.last?'Продолжить':'Открыть таймер'}</button>
          <button class="tr-quiet" data-blind>Разобрать блайнд ${icon('arrow')}</button></div>
        </div>
        <div class="tr-sculpt">${illustration(def(id)?.art||'timer')}</div>
        <button class="tr-overview" data-stats><span>Мой прогресс ${icon('arrow')}</span>
          <span class="tr-metrics">${indicators.map(([label,value])=>`<span><b>${value}</b>${label}</span>`).join('')}</span>
          <small>${recent?'Последняя сборка · '+(recent.dnf?'DNF':format(recent.ms)+' с'):'Здесь появятся результаты тренировок'}</small>
        </button>
      </div>`}
      ${custom?grid(opt.order):`${pins.length?subhead('Закреплено',pins.length)+grid(pins):''}
        ${list.length?subhead(pins.length?'Остальные инструменты':'Все инструменты',list.length)+grid(list):''}${catalogs(ctx)}`}
    </section>`;
    host.querySelector('[data-edit]').onclick=()=>{custom=!custom;show('[data-edit]');};
    if(custom){
      host.querySelector('[data-reset]').onclick=()=>{layout({order:[...slots],pinned:[]});show('[data-reset]');};
      host.querySelectorAll('[data-change]').forEach(b=>b.onclick=()=>{
        const action=b.dataset.change,key=b.closest('[data-tile]').dataset.tile;
        if(action==='pin')layout({pinned:opt.pinned.includes(key)?opt.pinned.filter(k=>k!==key):[...opt.pinned,key]});
        else{
          const pos=opt.order.indexOf(key),next=pos+(action==='up'?-1:1);
          if(next>=0&&next<opt.order.length){
            [opt.order[next],opt.order[pos]]=[opt.order[pos],opt.order[next]];layout({order:opt.order});
          }
        }
        show(`[data-tile="${key}"] [data-change="${action}"]`);
      });
    }else{
      host.querySelector('[data-resume]').onclick=()=>go(id,params);
      host.querySelector('[data-stats]').onclick=()=>go('progress',{});
      host.querySelector('[data-blind]').onclick=()=>go('blind-3x3',{});
    }
    host.querySelector(focus||'[data-no-focus]')?.focus({preventScroll:true});
  }
  show();
}
export async function mount(host,ctx){
  const {id,signal,icon}=ctx;
  if(!ctx.fresh&&!['mods','skewb','other'].includes(home().options[id]?.kind))ctx.params={...home().options[id],...ctx.params};
  if(id!=='progress')remember(id,ctx.params);
  const star=host.parentElement.querySelector('[data-tr-star]');
  function refresh(){
    if(!star)return;
    const active=ctx.favorites.has(findSet(read(bookmarks,{}),id,home().options[id]));
    star.setAttribute('aria-pressed',String(active));
    star.title=active?'Убрать набор из избранного':'Добавить текущий набор в избранное';
    star.innerHTML=icon('star')+(active?' В избранном':' Сохранить набор');
  }
  ctx.remember=p=>{remember(id,p);refresh();};
  ctx.pin=(p,title)=>{pin(ctx,id,p,title);refresh();};
  ctx.history=history;
  ctx.record=e=>record(id,e);
  if(star){
    refresh();
    star.onclick=()=>ctx.pin(home().options[id]||ctx.params);
  }
  if(id==='progress')return mountProgress(host,ctx);
  const mod=await (id==='timer'||id==='scramble'?import('./clock.mjs'):
    id==='alphabet'||id==='blind-practice'?import('./blind.mjs'):import('./cases.mjs'));
  if(signal.aborted)return;
  host.replaceChildren();
  const dispose=await mod.mount(host,ctx);
  if(typeof dispose==='function'){if(signal.aborted)dispose();else signal.addEventListener('abort',dispose,{once:true});}
}
