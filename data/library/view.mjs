import {setups} from '../lessons/setups.mjs';
import {entry,queryOf,match,normalize,activity,status,stages,levels,key,findView,colors,views} from './model.mjs';
import {record,history} from '../training/store.mjs';
import {download,upload} from '../training/transfer.mjs';
const unique=a=>[...new Set(a.filter(Boolean))];
const empty=()=>({puzzle:'',method:'',section:'',difficulty:'',stage:'',order:'',group:'',local:'',limit:24,filters:false});
const themeNames=['Белый','Красный','Зелёный','Жёлтый','Оранжевый','Синий','Любой, кроме жёлтого','Неизвестно'];
const suggestions=['OLL 20','F2L','Блайнд','Паритет','M2 S2 E2'];
const cache=new WeakMap();

export function rememberItem(read,write,id){
  const db=normalize(read(key,{}));
  if(db.recent[0]===id)return;
  db.recent=unique([id,...db.recent]).slice(0,24);
  write(key,db);
}
export function forgetItem(read,write,id){
  const db=normalize(read(key,{}));
  for(const g of db.groups)g.ids=g.ids.filter(x=>x!==id);
  write(key,db);
}
export function ownPattern(read,id){
  if(typeof id!=='string'||!/^own-[\w-]+$/.test(id))return;
  const rows=read('twistforge.patterns.v1',[]);
  const p=Array.isArray(rows)&&rows.find(x=>x?.id===id);
  if(p&&typeof p.title==='string'&&typeof p.formula==='string'&&Number.isInteger(p.n)&&p.n>=2&&p.n<=50)
    return {id,title:p.title,summary:'Мои узоры',n:p.n,kind:'article',pattern:true,own:true,variants:[p.formula]};
}
function build(entries,ctx){
  if(cache.has(entries))return cache.get(entries);
  const extended=new Map();
  const base=entries.map(e=>entry(e,e.item.oll?{ollSetup:setups[e.item.oll.number-1]?.formula}:undefined));
  // Navigation stays synchronous. Extra algorithms are loaded once, from the same
  // local sources as the interactive players, and never require a network request.
  const data={base,ready:false};
  cache.set(entries,data);
  if(!ctx.fetchData)return data;
  data.done=(async()=>{
    const tasks=['basics','advanced'].map(async name=>{
      for(const r of await ctx.fetchData('pocket/'+name+'.json'))extended.set(r.id,r);
    });
    tasks.push(...[4,5,6,7].map(async n=>{
      const kit=n===4?await import('../four/cases.mjs'):n===5?await import('../five/cases.mjs'):(await import('../nxn/cases.mjs')).makeCases(n);
      for(const row of kit.lessons){
        const id=n===7?'nxn:7:'+row.id:row.id;
        extended.set(id,{family:({centers:'Центры',edges:'Рёбра',parity:'Паритет',yau:'Yau',hoya:'Hoya'})[row.group],
          algorithms:row.cases.flatMap(x=>x.algorithms),hint:row.cases.map(x=>x.recognize).join(' '),setups:row.cases.map(x=>kit.caseSetup(x))});
      }
    }));
    tasks.push(import('./sources.mjs').then(mod=>mod.expand(entries,extended)));
    const outcomes=await Promise.allSettled(tasks);
    for(const task of outcomes)if(task.status==='rejected')console.error('Library source',task.reason);
    data.partial=outcomes.some(r=>r.status==='rejected');
    data.base=entries.map((e,i)=>extended.has(e.item.id)?entry(e,extended.get(e.item.id)):base[i]);
    data.ready=true;
  })();
  return data;
}

export function library(host,ctx){
  const {esc:h,icon,read,write,favorites,savedLesson,illustration,lessonsUI,entries,navigate,route,toast}=ctx;
  const win=host.ownerDocument.defaultView;
  const saved=route.type==='favorites';
  let q=saved?'':String(route.q||'').trim();
  const db=normalize(read(key,{})),data=build(entries,ctx);
  const stats=activity(history());
  const state=ctx.state[saved?'favorites':'search']??=empty();
  if(!saved&&state.last!==q){state.limit=24;state.last=q;}
  const $=s=>host.querySelector(s);
  const store=()=>write(key,db);
  const btn=(act,text,cls='',attrs='')=>`<button type="button" class="lib-btn ${cls}" data-lib="${act}" ${attrs}>${text}</button>`;
  const group=()=>db.groups.find(g=>g.id===state.group);
  const marked=(id,attr='row')=>`data-${attr}="${h(id)}"`;
  const listSelect=(name,label,values,selected)=>`<label class="lib-select"><span>${label}</span><select data-field="${name}" aria-label="${label}">${values.map(v=>{
    const [value,t]=Array.isArray(v)?v:[v,v];
    return `<option value="${h(value)}" ${selected===value?'selected':''}>${h(t)}</option>`;
  }).join('')}</select></label>`;
  const tabs=()=>`<div class="lib-tabs">${btn('search','Поиск',!saved&&!state.visual?'on':'')}
    ${btn('visual','По рисунку',!saved&&state.visual?'on':'')}
    ${btn('saved','Избранное <b>'+favorites.size+'</b>',saved?'on':'')}</div>`;
  let rows=[],byId=new Map(),output=[],round=null,emptyTimer,settledAt=0;
  const historyIds=()=>db.recent.map(id=>byId.get(id)).filter(Boolean);
  function refresh(){
    byId=new Map(data.base.map(row=>[row.id,row]));
    const mine=read('twistforge.patterns.v1',[]);
    for(const id of [...favorites,...db.recent,...(Array.isArray(mine)?mine.map(a=>a?.id):[])]){
      if(!id||byId.has(id))continue;
      const item=savedLesson(id);
      if(item)byId.set(id,entry({item,path:item.own?'Мои узоры':item.kind==='training'?'Тренажёры':'Избранное',text:item.summary||''}));
    }
    for(const raw of entries){
      const l=raw.item.lesson;
      const old=byId.get(raw.item.id);
      if(!l&&old?.puzzle!=='2×2')continue;
      const personal=!l?read('rg2.pocket.personal.v1.'+raw.item.id,null)?.mine?.formula:read('rg2.'+(l.family||'oll').toLowerCase()+'.v1.'+l.number,null)?.personal?.raw;
      if(personal)byId.set(raw.item.id,entry(raw,old?.extra,personal));
    }
    rows=saved?[...favorites].reverse().map(id=>byId.get(id)).filter(Boolean):[...byId.values()];
    for(const r of rows)r.progress=status(r,db,stats);
    if(!group())state.group='';
  }
  const filters=['puzzle','method','section','difficulty','stage'];
  const filterCount=()=>filters.filter(k=>state[k]).length;
  function filterPanel(){
    const choices=(k,label,all,values)=>listSelect(k,label,[['',all],...unique(values||rows.map(x=>x[k])).sort((a,b)=>a.localeCompare(b,'ru',{numeric:true}))],state[k]);
    return `<div class="lib-filters" ${state.filters?'':'hidden'}>
      ${choices('puzzle','Головоломка','Все головоломки')}
      ${choices('method','Метод','Все методы')}
      ${choices('section','Этап','Все этапы')}
      ${listSelect('difficulty','Сложность',[['','Любая'],...levels],state.difficulty)}
      ${listSelect('stage','Освоение',[['','Любое'],...stages],state.stage)}
      ${btn('reset','Сбросить','link')}</div>`;
  }
  const art=row=>{
    if(row.item.lesson)return lessonsUI.diagram(row.item.lesson.pattern);
    if(row.extra?.setup&&row.puzzle==='2×2'){
      const s=views(row)[0].facelets;
      const pieces=[0,1,2,3,21,20,4,5,8,9,16,17];
      const boxes=[[14,14,34,34],[51,14,34,34],[14,51,34,34],[51,51,34,34],[14,2,34,9],[51,2,34,9],[88,51,9,34],[88,14,9,34],[14,88,34,9],[51,88,34,9],[2,14,9,34],[2,51,9,34]];
      return '<svg viewBox="0 0 99 99" role="img" aria-label="Вид сверху">'+pieces.map((i,k)=>{
        const [x,y,w,b]=boxes[k];return `<rect x="${x}" y="${y}" width="${w}" height="${b}" rx="3" fill="${colors[s[i]]}"/>`;
      }).join('')+'</svg>';
    }
    return illustration(row.item.nxn?'SIZE_'+(row.item.size||6):row.item.own?'SIZE_'+row.item.n:row.item);
  };
  function tile({row,formula,view}){
    const {id,title,progress:p}=row,star=favorites.has(id);
    const f=formula||row.formulas[0];
    const label=unique([row.puzzle,row.method,row.section]).slice(0,3).join(' · ');
    const description=row.item.summary||row.item.lesson?.pattern?.description||row.extra?.hint||row.path;
    const turn=view?[view.auf&&inverse(view.auf),view.grip&&inverse(view.grip)].filter(Boolean).join(' '):'';
    const count=db.groups.filter(g=>g.ids.includes(id)).length;
    return `<article class="lib-tile search-result" ${marked(id)}>
      <button class="result-open lib-open" data-open-item="${h(id)}">
        <span class="result-icon menu-image">${art(row)}</span>
        <span class="lib-copy"><small>${h(label)}</small><strong class="result-title">${h(title)}</strong>
        ${turn?`<span class="lib-turn">К исходному хвату · ${h(turn)}</span>`:''}
        ${f?`<code>${h(f)}</code>`:`<span class="lib-desc">${h(description)}</span>`}</span>
      </button>
      <button class="card-favorite" aria-label="${star?'Убрать из избранного':'В избранное'} · ${h(title)}" aria-pressed="${star}" data-favorite="${h(id)}">${icon('star')}</button>
      <footer>${btn('edit',`<i class="lib-meter m${p.stage}"></i>${stages[p.stage]}${p.attempts?' · '+p.wins+'/'+p.total:''}`,'plain','aria-label="Освоение · '+h(title)+'"')}
      ${f?btn('copy','Копировать','plain','data-formula="'+h(f)+'"'):''}
      ${btn('edit',count?'Коллекции · '+count:'+ В коллекцию','plain plus')}</footer></article>`;
  }
  function inverse(t){return t.endsWith('2')?t:t.endsWith("'")?t[0]:t+"'";}
  function typing(){
    settledAt=Date.now()+400;
  }
  function draw(){
    win.clearTimeout(emptyTimer);
    const g=group(),query=queryOf(saved?state.local:q);
    const matches=[];
    const home=!saved&&!q&&!state.visual&&!filterCount();
    for(const row of rows){
      if(g&&!g.ids.includes(row.id))continue;
      if(filters.some(k=>state[k]&&state[k]!== (k==='stage'?stages[row.progress.stage]:row[k])))continue;
      const score=match(row,query);
      if(!score)continue;
      let view;
      if(state.visual){
        if(state.family&&row.section!==state.family)continue;
        view=findView(row,state.n,state.paint);
        if(!view)continue;
      }
      matches.push({row,view,...score});
    }
    if(state.order==='az')matches.sort((a,b)=>a.row.title.localeCompare(b.row.title,'ru',{numeric:true}));
    else if(state.order==='study')matches.sort((a,b)=>a.row.progress.stage-b.row.progress.stage);
    else if(['method','puzzle'].includes(state.order))matches.sort((a,b)=>a.row[state.order].localeCompare(b.row[state.order],'ru',{numeric:true}));
    else if(state.order==='old')matches.reverse();
    else if(!saved)matches.sort((a,b)=>b.score-a.score);
    output=matches;
    if(home){
      const seen=historyIds();
      const picks=['OLL-0','PATTERNS-1','F2L-CASE-1','CLL-1','PLL-0','BEGIN_4X4-0'].map(id=>byId.get(id)).filter(Boolean);
      output=(seen.length?seen:picks).map(row=>({row}));
    }
    // Hits are immediate. Only defer an empty result, including on slow first load.
    if(!output.length&&!state.visual&&(saved?state.local.trim():q)){
      const remaining=settledAt-Date.now();
      if(remaining>0||(!data.ready&&data.done)){
        $('.lib-output').innerHTML='<p class="lib-pending">Ищем…</p>';
        if(remaining>0)emptyTimer=win.setTimeout(draw,remaining);
        return;
      }
    }
    const label=home?(historyIds().length?'Недавно открывали':'Попробуйте найти'):saved?(g?g.name:'Все сохранённые'):state.visual?'Подходящие случаи':'Результаты';
    const menu=listSelect('order','Сортировка',[[ '',saved?'Сначала новые':'По совпадению'],['az','По названию'],['study','По освоению'],['puzzle','По головоломкам'],['method','По методам'],...(saved?[['old','Сначала старые']]:[])],state.order);
    $('.lib-output').innerHTML=`<div class="lib-line"><h2>${h(label)} <small>${output.length}</small></h2>
      ${home?(db.recent.length?btn('clearRecent','Очистить','link'):''):menu}
      ${saved&&output.length?btn('practice','Тренироваться','primary'):''}</div>
      ${data.partial?'<p>Часть дополнительных формул не загрузилась.</p>':''}
      ${output.length?`<div class="lib-grid">${output.slice(0,state.limit).map((hit,k)=>{
        const key=state.order;
        const split=!home&&['puzzle','method'].includes(key)&&hit.row[key]!==output[k-1]?.row[key];
        return (split?'<h3 class="lib-divider">'+h(hit.row[key])+'</h3>':'')+tile(hit);
      }).join('')}</div>
      ${output.length>state.limit?btn('more','Показать ещё · '+(output.length-state.limit),'more'):''}`:
      `<div class="lib-empty"><h3>${saved&&!rows.length?'Здесь будут ваши закладки':g&&!g.ids.length?'Коллекция пока пуста':'Совпадений нет'}</h3>
      <p>${saved&&!rows.length?'Нажмите звезду рядом с уроком или алгоритмом.':g&&!g.ids.length?'В поиске нажмите «В коллекцию» на нужной карточке.':state.visual?'Проверьте хват или оставьте часть наклеек серыми.':'Попробуйте другое название или снимите фильтры.'}</p>
      ${btn(saved&&(!rows.length||g&&!g.ids.length)?'search':'reset',saved&&(!rows.length||g&&!g.ids.length)?'Открыть поиск':'Начать заново','primary')}</div>`}`;
    const total=$('[data-count]');
    if(total)total.textContent=String(output.length);
    const filter=$('[data-lib="filters"]');
    if(filter)filter.textContent='Фильтры'+(filterCount()?' · '+filterCount():'');
  }
  function paintPanel(){
    const n=state.n;
    const face=(id,title)=>`<div class="lib-face" style="grid-area:${title}">${Array.from({length:n*n},(_,k)=>{
      const i=id*n*n+k,c=state.paint[i],center=n===3&&k===4;
      return `<button type="button" class="lib-cell ${c===6?'no-yellow':''}" data-cell="${i}" style="--cell:${colors[c]||'var(--lib-blank)'}" aria-label="${title} ${k+1} · ${themeNames[c??7]}">${center?title:''}</button>`;
    }).join('')}</div>`;
    const families=unique(rows.filter(r=>n===2?r.extra?.setup&&r.puzzle==='2×2':r.item.lesson).map(r=>r.section));
    return `<div class="lib-visual"><div class="lib-net" style="--n:${n}">${['U','R','F','D','L','B'].map((name,i)=>face(i,name)).join('')}</div>
      <div class="lib-paint"><div class="lib-line">${listSelect('n','Размер',[['3','3×3'],['2','2×2']],String(n))}
        ${listSelect('family','Этап',[['','Все случаи'],...families],state.family)}</div>
      <h3>Отметьте знакомые цвета</h3><p>Жёлтый сверху, синий спереди. Смотрите прямо на каждую грань. Серые клетки не участвуют в поиске.</p>
      <div class="lib-colors">${themeNames.map((name,i)=>`<button type="button" data-color="${i}" class="${i===6?'no-yellow':''}" style="--cell:${colors[i]||'var(--lib-blank)'}" aria-pressed="${i===state.color}" title="${name}" aria-label="${name}">${i===7?'×':''}</button>`).join('')}</div>
      <div class="lib-line"><span data-brush>${themeNames[state.color]}</span>${btn('clearPaint','Очистить','link')}</div>
      ${btn('results','К результатам · <span data-count></span>','primary')}</div></div>`;
  }
  function paint(reindex=true){
    if(reindex)refresh();
    const g=group();
    const chips=(arr)=>arr.map(s=>btn('query',h(s),'chip','data-query="'+h(s)+'"')).join('');
    host.innerHTML=`<header class="lib-head${q?' has-query':''}"><div class="lib-line"><div><div class="eyebrow">TWISTFORGE · Библиотека</div><h1>${saved?'Избранное':state.visual?'Поиск по рисунку':'Поиск'}</h1></div>${tabs()}</div>
    ${saved?`<div class="lib-line collections">${btn('collection','Все · '+rows.length,!g?'on':'','data-id=""')}
      ${db.groups.map(t=>btn('collection',h(t.name)+' · '+t.ids.filter(id=>favorites.has(id)).length,t===g?'on':'','data-id="'+h(t.id)+'"')).join('')}
      ${btn('new','+ Создать','link')}
      ${g?btn('manage','Изменить','link'):''}</div>`:
    state.visual?paintPanel():q?'':`<p>Ищите по названию, номеру случая или последовательности ходов.</p>
    <div class="lib-line lib-chips">${chips(suggestions)}</div>
    ${db.queries.length?`<div class="lib-line lib-chips"><small>История</small>${chips(db.queries.slice(0,5))}${btn('clear','Очистить','link')}</div>`:''}`}
    </header>
    <div class="lib-bar">
      ${saved?'<input type="search" data-local placeholder="Найти в избранном" aria-label="Найти в избранном" value="'+h(state.local)+'">':''}
      ${btn('filters','Фильтры',state.filters?'on':'','aria-expanded="'+state.filters+'"')}
      ${filterCount()?btn('reset','Сбросить','link'):''}
      ${saved?btn('transfer','Перенос данных','link'):''}
      ${!saved&&!state.visual&&q?`<span class="lib-query">«${h(q)}»</span>${btn('clearQuery','Сбросить запрос','link')}`:''}
    </div>${filterPanel()}<section class="lib-output" aria-live="polite"></section><dialog class="lib-dialog"></dialog>`;
    draw();
  }
  function dialog(name,contents){
    const d=$('dialog');
    d.innerHTML=`<div class="lib-line"><h2>${h(name)}</h2>${btn('close','×','plain close','aria-label="Закрыть"')}</div>${contents}`;
    if(!d.open)d.showModal();
  }
  function updateQuery(value){
    const next=String(value||'').trim();
    if(q===next)return;
    const rebuild=state.visual||!q||!next;
    if(state.visual)Object.assign(state,empty(),{visual:false});
    state.last=q=next;
    state.limit=24;
    typing();
    if(rebuild)paint(false);
    else {
      $('.lib-query').textContent='«'+q+'»';
      draw();
    }
  }
  function saveQuery(){
    if(!q||saved||!output.length||q.length>160||db.queries[0]===q)return;
    db.queries=unique([q,...db.queries]).slice(0,10);store();
  }
  function reset(){
    const visual=state.visual,n=state.n;
    Object.assign(state,empty(),{visual,n,family:'',paint:{}});
    if(q)navigate({type:'search',q:''},{replace:true});else paint();
  }
  const inputName=(v='')=>`<label class="lib-name">Название<input maxlength="48" autocomplete="off" placeholder="Например, перед турниром" value="${h(v)}"></label>`;
  function changeGroup(row,create=false){
    const g=create?null:group(),edit=!!row;
    dialog(edit?row.title:g?.name||'Новая коллекция',
      `<form data-edit="${edit?'row':g?'manage':'new'}" ${marked(row?.id||'')}>
      ${edit?`${listSelect('progress','Освоение',stages.map((s,i)=>[String(i),s]),String(row.progress.stage))}
      <p>Пять верных ответов подряд отмечают случай как освоенный. Оценку можно изменить вручную.</p>
      <h3>Коллекции</h3>${db.groups.map(t=>`<label class="lib-check"><input type="checkbox" name="group" value="${t.id}" ${t.ids.includes(row.id)?'checked':''}>${h(t.name)}</label>`).join('')}
      <p>Добавьте новую коллекцию или выберите существующую. Карточка сохранится в избранном.</p>`:''}
      ${inputName(edit?'':g?.name||'')}
      <div role="alert"></div><div class="lib-line"><button class="lib-btn primary" type="submit">${edit||g?'Сохранить':'Создать'}</button>
      ${!edit&&g?btn('delete','Удалить коллекцию','link'):''}</div></form>`);
  }
  function practice(){
    const cards=output.map(x=>x.row);
    const sets=new Map();
    for(const row of cards){
      const size=row.puzzle==='2×2'?2:3;
      if(!(size===2?row.extra?.setup&&['OLL','PLL','ORTEGA','PBL','CLL','EG1','EG2'].includes(row.section):row.item.lesson&&['F2L','OLL','PLL','COLL'].includes(row.section)))continue;
      const title=row.puzzle+' · '+row.section;
      if(!sets.has(title))sets.set(title,{kind:'cube',size,family:row.section,only:[],order:'mixed'});
      sets.get(title).only.push(row.id);
    }
    round={cards,sets:[...sets.values()],at:0,hits:0};
    dialog('Тренировка',`<p>В подборке · ${cards.length}. Повторите карточки по памяти или запустите тренажёр нужного этапа.</p>
      ${btn('next','Повторить все карточки','primary')}
      ${[...sets.keys()].map((t,k)=>`<h3>${h(t)} · ${round.sets[k].only.length}</h3><div class="lib-line">
        ${btn('quiz','Распознавание','','data-set="'+k+'"')}
        ${btn('execute','Исполнение','','data-set="'+k+'"')}</div>`).join('')}`);
  }
  function nextCard(reveal=false){
    const row=round.cards[round.at];
    if(!row){
      round=null;paint();return;
    }
    const prompt=row.formulas.length?'Вспомните алгоритм':'Вспомните основные действия';
    if(!reveal)round.start=Date.now();
    const answer=row.formulas[0]||row.item.summary||row.text||row.path;
    dialog('Карточка '+(round.at+1)+' из '+round.cards.length,`<div class="lib-flash">${art(row)}<h3>${h(row.title)}</h3>
      ${reveal?`<p>${h(answer)}</p><div class="lib-line">${btn('bad','Повторить')}
       ${btn('good','Вспомнил','primary')}</div>`:`<p>${prompt}</p>${btn('answer','Показать ответ','primary')}`}</div>`);
  }
  function assess(ok){
    const row=round.cards[round.at++];
    if(ok)round.hits++;
    const event={label:row.title,libraryId:row.id,caseId:row.id,mode:'library',correct:ok,ms:round.ms,params:{libraryId:row.id},at:Date.now()};
    record('recognition',event);
    if(!stats.has(row.id))stats.set(row.id,[]);
    stats.get(row.id).push(event);
    row.progress=status(row,db,stats);
    if(round.at<round.cards.length)return nextCard();
    const count=round.at,hits=round.hits;
    round=null;draw();
    dialog('Повторение завершено',`<p>Вспомнили ${hits} из ${count}. Результаты сохранены в «Мой прогресс».</p>${btn('close','Готово','primary')}`);
  }
  host.addEventListener('submit',e=>{
    e.preventDefault();
    const f=e.target,name=f.querySelector('.lib-name input').value.trim(),mode=f.dataset.edit,id=f.dataset.row;
    const duplicate=db.groups.some(t=>t.name.toLowerCase()===name.toLowerCase()&&(mode!=='manage'||t!==group()));
    const err=m=>f.querySelector('[role=alert]').textContent=m;
    if(duplicate)return err('Коллекция с таким названием уже есть.');
    if(mode!=='row'&&!name)return err('Укажите название.');
    if(name&&mode!=='manage'&&db.groups.length>=100)return err('Сохранено уже 100 коллекций.');
    if(mode==='manage')group().name=name;
    else if(name){
      const t={name,id:'g-'+Date.now().toString(36),ids:[]};db.groups.push(t);
      if(mode==='new')state.group=t.id;
    }
    if(mode==='row'){
      const chosen=[...f.querySelectorAll('input:checked')].map(x=>x.value);
      for(const t of db.groups){
        t.ids=t.ids.filter(v=>v!==id);
        if(t.name===name||chosen.includes(t.id))t.ids.push(id);
      }
      const stage=Number(f.querySelector('select').value);
      if(stage!==byId.get(id).progress.stage)db.marks[id]={stage,at:Date.now()};
    }
    store();
    $('dialog').close();
    if(mode==='row'&&!favorites.has(id))ctx.toggleFavorite(id);
    if(host.isConnected)paint();
  });
  host.addEventListener('input',e=>{
    if(e.target.matches('[data-local]')){state.local=e.target.value;state.limit=24;typing();draw();}
  });
  host.addEventListener('change',e=>{
    const f=e.target.dataset.field;
    if(!f||f==='progress')return;
    if(f==='n'){state.n=Number(e.target.value);state.family='';state.paint={};}
    else state[f]=e.target.value;
    state.limit=24;
    if(f==='order'||f==='family')draw();else paint();
  });
  host.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b)return;
    const {lib:act,color,cell}=b.dataset;
    const row=byId.get(b.closest('[data-row]')?.dataset.row);
    if(b.dataset.openItem){saveQuery();return;}
    if(b.dataset.favorite){
      e.preventDefault();
      const id=b.dataset.favorite;
      if(favorites.has(id))for(const t of db.groups)t.ids=t.ids.filter(i=>i!==id);
      ctx.toggleFavorite(id);if(host.isConnected)paint();return;
    }
    if(color!==undefined){
      state.color=Number(color);
      for(const swatch of host.querySelectorAll('[data-color]'))swatch.setAttribute('aria-pressed',String(swatch===b));
      $('[data-brush]').textContent=themeNames[state.color];return;
    }
    if(cell!==undefined){
      const c=state.color;
      if(c===7||state.paint[cell]===c)delete state.paint[cell];else state.paint[cell]=c;
      b.style.setProperty('--cell',colors[state.paint[cell]]||'var(--lib-blank)');
      b.classList.toggle('no-yellow',state.paint[cell]===6);
      b.setAttribute('aria-label',b.getAttribute('aria-label').split(' · ')[0]+' · '+themeNames[state.paint[cell]??7]);
      draw();return;
    }
    if(!act)return;
    e.preventDefault();
    switch(act){
      case 'saved':if(!saved)navigate({type:'favorites'});break;
      case 'search':case 'visual':{
        const search=ctx.state.search=empty();
        Object.assign(search,{visual:act==='visual',n:3,color:3,paint:{},family:''});
        if(saved||q)navigate({type:'search',q:''});
        else {Object.assign(state,search);ctx.state.search=state;paint();}
        if(act==='search')ctx.search.focus();
        break;
      }
      case 'results':$('.lib-output').scrollIntoView({block:'start'});break;
      case 'query':case 'clearQuery':
        Object.assign(state,empty(),{visual:false});navigate({type:'search',q:b.dataset.query||''},{replace:true});break;
      case 'clearPaint':state.paint={};paint();break;
      case 'clearRecent':db.recent=[];store();paint();break;
      case 'clear':db.queries=[];store();paint();break;
      case 'filters':state.filters=!state.filters;paint();break;
      case 'more':state.limit+=24;draw();break;
      case 'reset':reset();break;
      case 'copy':ctx.copyText(b.dataset.formula);saveQuery();break;
      case 'transfer':dialog('Перенос данных',`<h3>Личная библиотека</h3><p>Избранное, коллекции, отметки освоения, история и личные узоры. При импорте коллекции с одинаковыми названиями объединятся.</p><div class="lib-line">${btn('export','Экспорт библиотеки','primary')}${btn('import','Импорт файла')}</div><h3>Полная копия прогресса</h3><p>Дополнительно включает результаты тренировок, замеры, словари и личные алгоритмы. Восстановление полной копии заменяет данные после подтверждения.</p>${btn('full','Экспорт с прогрессом')}`);break;
      case 'export':download({toast,libraryOnly:true});break;
      case 'full':download({toast});break;
      case 'import':upload({toast});break;
      case 'edit':changeGroup(row);break;
      case 'new':changeGroup(null,true);break;
      case 'manage':changeGroup();break;
      case 'collection':Object.assign(state,empty(),{group:b.dataset.id});paint();break;
      case 'delete':dialog('Удалить «'+group().name+'»?',`<p>Карточки останутся в избранном.</p>${btn('confirmDelete','Удалить коллекцию','primary')}`);break;
      case 'confirmDelete':db.groups=db.groups.filter(g=>g.id!==state.group);store();state.group='';paint();break;
      case 'practice':practice();break;
      case 'quiz':case 'execute':ctx.go(act==='quiz'?'recognition':'execution',round.sets[Number(b.dataset.set)]);break;
      case 'next':nextCard();break;
      case 'answer':round.ms=Date.now()-round.start;nextCard(true);break;
      case 'good':case 'bad':assess(act==='good');break;
      case 'close':$('dialog').close();round=null;draw();break;
    }
  });
  if(q&&state.visual)Object.assign(state,empty(),{visual:false});
  if(q)typing();
  paint();
  if(!data.ready)data.done?.then(()=>{
    if(host.isConnected&&!$('dialog')?.open){
      if(state.visual||state.filters)paint();
      else {refresh();draw();}
    }
  });
  return {updateQuery,commit:saveQuery,dispose(){
    win.clearTimeout(emptyTimer);
    $('dialog')?.close?.();
  }};
}
