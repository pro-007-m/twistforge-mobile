import {families,trainingSet,stageGroups} from './pool.mjs';
import {check,study,weightedPick,startState,join} from './cases-data.mjs';
import {makeView,picture} from './cases-view.mjs';
import {puzzleAdapter,FAMILY_NAMES} from '../puzzles/model.mjs';
import {regripExample} from '../lessons/f2l.mjs';

const seconds=ms=>(ms/1000).toFixed(3).replace('.',',')+' с';
const percent=(n,N)=>N?Math.round(n*100/N)+'%':'—';
const choose=list=>list[Math.floor(Math.random()*list.length)];
const shuffled=list=>{
  const a=[...list];
  for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
  return a;
};
const canonical=s=>String(s??'').trim().toLowerCase().replace(/-perm\b/g,'').replace(/[\s.·#№-]+/g,'');
const controls={choice:'Четыре варианта',catalog:'Весь список',text:'Ввести ответ',speed:'За минуту'};
const views={diagram:'Схема',free:'3D · свободно',one:'Одна грань',two:'Две грани',three:'Три грани',top:'Сверху'};
const order={mixed:'С учётом ошибок',all:'По кругу',wrong:'Только ошибки'};
const checks={physical:'Свой куб',virtual:'Виртуально'};
const finite=(v,min,max,d)=>Number.isInteger(+v)&&+v>=min&&+v<=max?+v:d;
const allowed=(k,options)=>Object.hasOwn(options,k)?k:Object.keys(options)[0];
const time=()=>performance.now();
const escText=s=>String(s??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[k]));
const button=(id,label,primary=false)=>`<button type="button" data-tc="${id}" class="${primary?'tc-prime':''}">${escText(label)}</button>`;
const copies=(key,text)=>`<div class="tc-copy"><code>${escText(text)}</code>${button(key,'Копировать')}</div>`;
const option=(id,label,items,current)=>`<label class="tc-option">${escText(label)}<select data-config="${id}">${Object.entries(items).map(([v,title])=>`<option value="${escText(v)}"${String(current)===v?' selected':''}>${escText(title)}</option>`).join('')}</select></label>`;
const checkbox=(id,label,v)=>`<label class="tc-toggle"><input data-config="${id}" type="checkbox" ${v?'checked':''}> ${escText(label)}</label>`;
const validKey=e=>!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.isComposing&&!e.defaultPrevented&&!e.target?.closest?.('input,textarea,select,dialog,summary,[contenteditable="true"]');

export async function mount(host,ctx){
  const {id,params={},signal,toast=()=>{},trainerData}=ctx;
  const quiz=id==='recognition',stage=id==='stages';
  const cfg={
    kind:allowed(params.kind,FAMILY_NAMES),size:finite(params.size,2,50,3),family:params.family|| (stage?'CROSS':'PLL'),
    only:Array.isArray(params.only)?params.only:[],mode:allowed(params.mode,quiz?controls:checks),view:allowed(params.view,views),
    order:allowed(params.order,order),rounds:finite(params.rounds,1,100,12),rotate:params.rotate??quiz,show:params.show===true,russian:params.russian===true
  };
  const doc=host.ownerDocument,win=doc.defaultView;
  const root=doc.createElement('section');root.className='tf-cases';
  host.replaceChildren(root);
  const $=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)];
  let adapter,rows=[],rounds=[],answer,version=0,controller,ac,stageTask,lock=false,until=0,stopwatch=0,interval=0,feedback='';
  const names=new Map((trainerData?.pll||[]).map(t=>[t.name,t.russianName]));
  const alias=row=>row.family==='PLL'&&row.size===3?names.get(row.label):'';
  const label=row=>cfg.russian&&alias(row)||row.label;
  const history=()=> (ctx.history?.()||[]).filter(e=>e.id===id&&e.family===cfg.family&&e.kind===cfg.kind&&+e.size===cfg.size);
  const selected=()=>cfg.only.length?rows.filter(c=>cfg.only.includes(c.id)):rows;
  const remember=()=>ctx.remember?.({...cfg});
  const saveAttempt=(row,ok,ms,extra={})=>{
    const params={...cfg,order:'mixed',only:stageTask?[]:[row.id]};
    const event={mode:cfg.mode,family:cfg.family,kind:cfg.kind,size:cfg.size,label:row.label,correct:ok,ms,detail:row.id,caseId:row.id,params,...extra};
    rounds.push(event);ctx.record?.(event);score();
  };
  function score(){
    const n=rounds.length,good=rounds.filter(e=>e.correct),k=good.length;
    const values=[['Попытки',cfg.mode==='speed'?n:n+' / '+cfg.rounds],['Верно',k],['Точность',percent(k,n)],['Среднее',k?seconds(good.reduce((s,e)=>s+e.ms,0)/k):'—']];
    const el=$('.tc-score');if(el)el.innerHTML=values.map(([k,v])=>`<div><span>${k}</span><b>${v}</b></div>`).join('');
  }
  function stop(){
    controller?.abort();controller=null;
    clearInterval(interval);interval=0;until=0;
    ac?.abort();ac=null;stopwatch=0;
  }
  signal.addEventListener('abort',stop,{once:true});
  const sizes=()=>Object.fromEntries(Array.from({length:cfg.kind==='cube'?49:19},(_,i)=>[i+2,(i+2)+'×'+(i+2)]));
  const options=()=>{
    const entries=families(cfg.kind,cfg.size);
    if(cfg.size===3&&cfg.kind==='cube'){
      const keys=stage?['CROSS','PLUS','F2L','FOUR','SLOT','OLL','COLL','PLL','LL']:['PLL','OLL','F2L','COLL'];
      return Object.fromEntries(keys.map(k=>[k,entries.find(r=>r.id===k).label]));
    }
    return Object.fromEntries(entries.map(e=>[e.id,e.label]));
  };
  const subsetTitle=()=>cfg.only.length?'Выбрано '+selected().length+' из '+rows.length:'Все ситуации · '+rows.length;
  const position=(row,alg='')=>({kind:row.kind,size:row.size,crossColor:row.crossColor,scramble:join(row.setup,alg)});
  function config(){
    const stages=stage&&cfg.kind==='cube'&&cfg.size===3;
    const viewOptions=cfg.kind==='cube'?views:cfg.kind==='dodecahedron'?{diagram:'Схема',free:'3D · свободно',top:'Сверху'}:{diagram:'Схема',free:'3D · свободно'};
    cfg.view=allowed(cfg.view,viewOptions);
    const entries=options(),names=cfg.size===3&&cfg.kind==='cube'&&cfg.family==='PLL';
    const args=`${option('kind','Головоломка',{...FAMILY_NAMES,skewb:'Скьюбы',mods:'Модификации 3×3',other:'Другие головоломки'},cfg.kind)}${option('size','Размер',sizes(),cfg.size)}
      ${stages?'':option('family','Раздел',entries,cfg.family)}
      ${option('mode',quiz?'Ответ':'Где собирать',quiz?controls:checks,cfg.mode)}
      ${quiz?option('view','Обзор',viewOptions,cfg.view):''}`;
    root.innerHTML=`<div class="tc-config">
      <div class="tc-flex">${args}</div>
      ${stages?`<div class="tc-tabs">${Object.entries(entries).map(([k,t])=>`<button data-family="${k}" aria-pressed="${k===cfg.family}">${escText(t)}</button>`).join('')}</div>`:''}
      <div class="tc-options">
      ${!stageTask?`<details class="tc-selector"><summary>${subsetTitle()}</summary><div class="tc-selectors"><div class="tc-flex">${button('all','Выбрать все')}${button('clear','Снять все')}${button('apply','Применить',true)}</div>
       <div class="tc-list">${rows.map((r,i)=>`<label><input type="checkbox" data-row="${i}" ${!cfg.only.length||cfg.only.includes(r.id)?'checked':''}>${escText(label(r))}</label>`).join('')}</div></div></details>`:''}
      <details class="tc-settings"><summary>Настроить серию</summary><div class="tc-flex">
      ${cfg.mode==='speed'?'':`<label class="tc-option">Повторений<input data-config="rounds" type="number" min="1" max="100" step="1" inputmode="numeric" value="${cfg.rounds}"></label>`}
      ${stageTask?'':option('order','Порядок',order,cfg.order)}
      ${cfg.kind==='cube'&&cfg.size<4&&(quiz||cfg.size===3)?checkbox('rotate','Случайный ракурс',cfg.rotate):''}
      ${names&&quiz?checkbox('russian','Русские названия',cfg.russian):''}
      ${quiz?'':checkbox('show','Показывать формулу',cfg.show)}
      </div></details>
      ${button('restart','Новая серия')}</div>
    </div>
    <div class="tc-score"></div>
    <div class="tc-exercise"></div>`;
    score();
  }
  function configure(change){
    if(stopwatch){toast('Завершите или отмените замер.');return;}
    Object.assign(cfg,change);
    if(change.kind||change.size||change.family){
      cfg.only=[];cfg.order='mixed';
      if(!change.family)cfg.family=Object.keys(options())[0];
      if(stage&&cfg.kind==='cube'&&cfg.size===3&&!change.family)cfg.family='CROSS';
    }
    const expanded=$('.tc-settings')?.open;
    begin(expanded);
  }
  async function begin(expanded=false){
    stop();const key=++version;
    rounds=[];feedback='';answer=null;lock=false;
    cfg.size=finite(cfg.size,2,cfg.kind==='cube'?50:20,3);
    cfg.family=allowed(cfg.family,options());
    cfg.rounds=finite(cfg.rounds,1,100,12);
    stageTask=stageGroups.includes(cfg.family);
    if(stageTask)cfg.order='mixed';
    root.innerHTML='<div class="tc-notice">Готовлю позиции…</div>';
    try{
      const items=await trainingSet({...cfg,count:cfg.rounds});
      if(key!==version||signal.aborted)return;
      const engine=await puzzleAdapter(cfg);
      if(key!==version||signal.aborted)return;
      adapter=engine;rows=items;
      if(!rows.length)throw Error('Для этого раздела пока нет позиций.');
      cfg.only=cfg.only.filter(id=>rows.some(c=>c.id===id));
      config();remember();
      if(expanded)$('.tc-settings').open=true;
      if(quiz&&cfg.mode==='speed'){
        $('.tc-exercise').innerHTML=`<div class="tc-notice"><h2>Одна минута</h2><p>Выберите верную ситуацию. После ответа следующая позиция появится автоматически.</p>${button('sprint','Начать',true)}</div>`;
      }else await next();
    }catch(e){if(!signal.aborted&&key===version)fail(e);}
  }
  function fail(e){
    stop();root.innerHTML=`<div class="tc-notice" role="alert">${escText(e.message)} ${button('reset','К началу')}</div>`;
    console.error(e);
  }
  function end(){
    stop();answer=null;lock=true;
    const errors=rounds.filter(r=>!r.correct);
    const weak=[...new Set(errors.map(r=>r.caseId))];
    $('.tc-exercise').innerHTML=`<div class="tc-notice"><span>ИТОГ СЕРИИ</span>
      <h2>${rounds.length-errors.length} из ${rounds.length} верно</h2>
      <p>${!weak.length?'Ошибок нет.':('Повторите '+escText([...new Set(errors.map(e=>e.label))].slice(0,8).join(', ')))}</p>
      <div class="tc-flex">${button('restart','Ещё раз',true)}${weak.length&&!stageTask?button('weak','Повторить ошибки'):''}${button('progress','Мой прогресс')}</div></div>`;
  }
  function speed(){
    until=time()+60000;
    interval=setInterval(()=>{
      if(!until)return;
      if(time()>=until)return end();
      const el=$('[data-countdown]');if(el)el.textContent=Math.ceil((until-time())/1000)+' с';
    },120);
    advance();
  }
  const advance=()=>next().catch(fail);
  async function next(){
    controller?.abort();controller=new AbortController();
    const sig=controller.signal;
    if(signal.aborted)return;
    if(until?time()>=until:rounds.length>=cfg.rounds)return end();
    let pool=selected();
    const recent=history();
    if(cfg.order==='wrong'){
      const last=new Map(recent.map(e=>[e.caseId,e.correct]));
      pool=pool.filter(c=>last.get(c.id)===false);
      if(!pool.length){
        $('.tc-exercise').innerHTML=`<div class="tc-notice">В этом наборе нет неисправленных ошибок. ${button('mixed','Тренировать весь набор',true)}</div>`;
        return;
      }
    }
    const row=(cfg.order==='all'||stageTask)?pool[rounds.length%pool.length]:weightedPick(pool,recent,answer?.row.id);
    const book=study(row,adapter,win.localStorage);
    const rotation=cfg.rotate&&cfg.kind==='cube'&&(cfg.size===3||quiz&&cfg.size===2)?choose(['','y','y2',"y'"]):'';
    const chosen=book.preferred;
    answer={row,book,rotation,chosen,sig};lock=false;
    if(quiz)await question(answer);else await exercise(answer);
  }
  const nextButton=()=>button('next',rounds.length>=cfg.rounds?'Итоги серии':'Дальше →',true);
  const library=c=>ctx.navigate({type:'item',id:c.lessonId,size:c.size,...(c.index!=null?{source:(c.exercise?'case-':'example-')+c.index}:{})});
  function links(q){
    return `<div class="tc-flex tc-links">${button('lesson','К уроку')}${button('execution','Отработать')}${button('scramble','К скрамблу')}
      ${button('pin','☆ В избранное')}</div>`;
  }
  function answers(q){
    const cards=cfg.mode==='catalog'?rows:shuffled([q.row,...shuffled(rows.filter(c=>c!==q.row)).slice(0,3)]);
    q.answers=cards;
    if(cfg.mode==='text')return `<form class="tc-flex tc-form"><input name="name" aria-label="Ваш ответ" placeholder="Название или номер" maxlength="160" autocomplete="off">${button('answer','Ответить',true)}</form>`;
    return `<div class="tc-answers ${cfg.mode==='catalog'?'tc-full':''}">${cards.map((c,i)=>`<button data-answer="${i}">${cfg.mode!=='catalog'?`<small>${i+1}</small>`:''}${escText(label(c))}</button>`).join('')}</div>`;
  }
  async function question(q){
    const {row,rotation,sig}=q;
    $('.tc-exercise').innerHTML=`<div class="tc-pair"><div class="tc-left"><div class="tc-scene" data-model></div>
      <div class="tc-side">${cfg.view==='free'?button('home','Исходный вид'):button('expand','Рассмотреть в 3D')}</div></div>
      <div class="tc-right"><div class="tc-label">${until?`<strong data-countdown>${Math.ceil((until-time())/1000)} с</strong> · ${escText(feedback)}`:'Распознавание'}</div>
      <h2>Какая это ситуация?</h2>${answers(q)}
      <div class="tc-result" role="status"></div>
      <div class="tc-flex tc-skip">${button('skip','Показать ответ')}</div></div></div>`;
    const setup=startState(row,adapter,rotation);
    if(cfg.view==='free')await view(q,setup,false);
    else $('[data-model]').innerHTML=picture(row,adapter,setup,cfg.view,rotation);
    if(sig.aborted)return;
    q.born=time();if(cfg.mode==='text'&&!win.matchMedia?.('(pointer:coarse)').matches)$('input[name=name]')?.focus({preventScroll:true});
  }
  function submit(row,raw=''){
    const q=answer;if(!q?.born||q.sig.aborted||lock)return;
    if(until&&time()>=until)return end();
    const {row:c,rotation}=q,entry=canonical(raw);
    const ok=row?c===row:!!entry&&[c.label,alias(c),c.lesson?.number,c.record?.title,c.record?.number&&c.record.family+' '+c.record.number].some(t=>t&&canonical(t)===entry);
    const ms=Math.round(time()-q.born);
    lock=true;
    saveAttempt(c,ok,ms,{given:row?.label||raw||'Пропуск'});
    if(until){
      feedback=ok?'Верно · '+seconds(ms):'Ответ · '+label(c);
      clearTimeout(q.timeout);q.timeout=setTimeout(()=>{if(!q.sig.aborted)advance()},ok?180:690);
    }
    for(const b of all('[data-answer]')){
      const r=q.answers[+b.dataset.answer];b.disabled=true;
      if(r===c)b.classList.add('tc-hit');else if(r===row)b.classList.add('tc-miss');
    }
    $('.tc-skip').hidden=true;if($('.tc-form'))$('.tc-form').hidden=true;
    const wrong=row&&row!==c&&row.hint?`<p><b>${escText(label(row))}.</b> ${escText(row.hint)}</p>`:'';
    const result=$('.tc-result');
    result.innerHTML=`<p class="${ok?'tc-yes':'tc-no'}"><b>${ok?'Верно':'Ответ'} · ${escText(c.label)}${alias(c)?' · '+escText(alias(c)):''}</b> · ${seconds(ms)}</p>`;
    if(until)return;
    result.insertAdjacentHTML('beforeend',`<p>${escText(c.hint)}</p>${wrong}${rotation?'<p>Подсказка дана для исходного хвата. При показе модель вернётся в него.</p>':''}
      <div class="tc-choice"></div><div class="tc-flex">${nextButton()}${button('demo','Показать в 3D')}</div>${links(q)}`);
    optionBox(q,true);
  }
  async function view(q,state,virtual,dim=true){
    if(q.view){q.view.stop();q.view.show(state,dim);return;}
    const host=$('[data-model]');
    if(!host||q.sig.aborted)return;
    if(q.loading)await q.loading;
    if(!q.view){
      host.replaceChildren();
      q.loading=makeView(host,q.row,adapter,{signal:q.sig,virtual,dim,toast,onMove:m=>move(q,m)});
      q.view=await q.loading;
    }
    if(!q.sig.aborted)q.view.show(state,dim);
  }
  function current(q){
    const option=q.book.options[q.chosen],turn=quiz?'':q.rotation;
    const alg=turn?regripExample(option.alg.split(' '),turn).join(' '):option.alg;
    return {...option,alg,grip:join(option.grip,turn)};
  }
  function optionBox(q,visible){
    const box=$('.tc-choice'),list=q.book.options,o=current(q);
    const select=list.length>1?option('variant','Вариант',Object.fromEntries(list.map((v,i)=>[i,v.label+(i===q.book.preferred?' · основной':'')])),q.chosen):'';
    box.innerHTML=`${select}${o.grip?`<p>После сетапа поверните всю головоломку <b>${escText(o.grip)}</b>.</p>`:''}
      ${visible?copies('copy-alg',o.alg):''}`;
  }
  async function demo(q){
    if(q.busy||q.showing||stopwatch)return;
    q.showing=true;
    const o=current(q),state=startState(q.row,adapter,o.grip);
    const b=$('[data-tc=demo]');
    if(b){b.textContent='Стоп';b.dataset.tc='pause';}
    try{
      await view(q,state,false,false);
      if(q.sig.aborted||!q.showing)return;
      q.view.home();
      const moves=adapter.parse(o.alg);let n=0;
      const bar=$('.tc-side');
      bar.textContent='0 / '+moves.length;
      await q.view.animate(moves,m=>{bar.textContent=adapter.format(m)+' · '+(++n)+' / '+moves.length;},350);
    }finally{
      if(!q.sig.aborted){if(b){b.textContent='Показать в 3D';b.dataset.tc='demo';}
        q.showing=false;
        if(!quiz&&cfg.mode==='virtual')resetBoard(q);
      }
    }
  }
  function compare(q){
    const container=$('.tc-compare');if(!container)return;
    const list=q.book.options.map((o,i)=>{
      const times=o.times;
      const average=times.length?times.reduce((a,b)=>a+b)/times.length:Infinity;
      return {...o,i,average};
    });
    const leader=list.length>1&&list.every(o=>o.times.length>=3)?list.reduce((a,b)=>a.average<b.average?a:b):null;
    container.innerHTML=`<summary>Сравнить варианты · Мои замеры</summary><div class="tc-records"><span>Вариант</span><span>Среднее</span><span>Лучшее</span>
      ${list.map(o=>`<button data-variant="${o.i}" aria-pressed="${o.i===q.chosen}">${escText(o.label)} · ${o.times.length}</button><span>${o.times.length?seconds(o.average):'—'}</span><span>${o.times.length?seconds(Math.min(...o.times)):'—'}</span>`).join('')}</div>
      <p>${leader?'В среднем быстрее «'+escText(leader.label)+'».':'Здесь только замеры на своей головоломке. Виртуальные попытки хранятся отдельно.'}</p>
      ${q.chosen===q.book.preferred?'<b>Выбран основной вариант</b>':button('prefer','Сделать выбранный основным')}`;
  }
  function exercise(q){
    const {row}=q;
    const virtual=cfg.mode==='virtual';
    const controls=virtual?`<p>Проводите по граням или введите ходы. Для осмотра тяните за фон. Отсчёт с первого хода.</p>
      <form class="tc-virtual"><input autocomplete="off" spellcheck="false" name="moves" maxlength="1400" placeholder="Введите ходы" aria-label="Ходы решения">
      <div class="tc-flex">${button('check','Проверить',true)}${button('undo','← Ход')}${button('reset-board','Сначала')}</div></form>`:
      `<button type="button" class="tc-time" data-tc="clock">Старт</button><p class="tc-prompt">Нажмите на время или пробел для старта и остановки.</p>
      <div class="tc-flex tc-verdict" hidden>${button('ok','Выполнено',true)}${button('bad','Ошибка')}${button('cancel','Отменить')}</div>`;
    $('.tc-exercise').innerHTML=`<div class="tc-pair"><div class="tc-left">
       <div class="tc-scene" data-model></div><div class="tc-side">${button('home','Исходный вид')}</div>
       <div class="tc-setup"><b>Сетап</b> · ${escText(row.grip)} ${copies('copy-setup',row.setup)}</div>
       </div>
       <div class="tc-right"><div class="tc-label">${virtual?'Виртуальная проверка':'Физический замер'}</div>
       <h2>${escText(row.label)}</h2>${!row.lesson&&!row.record?`<p>${escText(row.hint)}</p>`:''}
       <div class="tc-choice"></div>
       <div class="tc-controls">${controls}</div><div class="tc-result" role="status"></div>
       <div class="tc-flex tc-player">${button('demo','Показать в 3D')}${button('reveal',cfg.show?'Скрыть формулу':'Показать формулу')}</div>
       ${q.book.linked?'<details class="tc-compare"></details>':''}
       <div class="tc-flex tc-links">${button('lesson','К уроку')}${button('scramble','Скрамбл')}${button('virtual','Свободная сборка')}${button('pin','☆ В избранное')}</div>
       </div></div>`;
    q.visible=cfg.show;q.manual=[];q.queue=[];optionBox(q,q.visible);compare(q);
    q.initial=startState(row,adapter,current(q).grip);
    return view(q,q.initial,virtual,!virtual);
  }
  function resetBoard(q){
    if(!q||q.sig.aborted||q.busy)return;
    q.manual=[];q.queue=[];q.started=0;
    q.initial=startState(q.row,adapter,current(q).grip);
    q.view?.stop();q.view?.show(q.initial,cfg.mode!=='virtual');q.view?.home();
    const field=$('[name=moves]');if(field)field.value='';
    if(!lock)$('.tc-result').textContent='';
    $('.tc-side').innerHTML=button('home','Исходный вид');
  }
  async function move(q,token){
    if(lock||q.showing||q.sig.aborted||!q.view||q.manual.length>=500)return;
    q.queue.push(token);if(q.busy)return;
    q.busy=true;
    try{
      const input=$('[name=moves]');
      if(input.value.trim()!==q.manual.join(' ')){
        q.manual=adapter.parse(input.value).map(adapter.format);
        if(q.manual.length>=500)throw Error('Не более 500 ходов.');
        q.view.show(adapter.parse(q.manual.join(' ')).reduce(adapter.apply,q.initial),false);
      }
      q.started||=time();
      while(!q.sig.aborted&&q.queue.length){
        const m=q.queue.shift();
        await q.view.animate(adapter.parse(m),()=>{q.manual.push(m);input.value=q.manual.join(' ');input.scrollLeft=input.scrollWidth},110);
      }
    }catch(e){q.queue=[];toast(e.message)}
    finally{q.busy=false}
  }
  function verify(q){
    if(q.busy||q.showing||lock||!q.view)return;
    const raw=$('[name=moves]').value;
    try{
      const result=check(q.row,adapter,raw,current(q).grip);
      q.view.show(adapter.parse(result.alg).reduce(adapter.apply,q.initial),false);
      const note=result.comparable?'Ваш результат · '+result.htm+' HTM. ':q.row.minimum?'Сравниваем только внешние повороты. ':'';
      finish(q,result.ok,Math.max(1,Math.round(time()-(q.started||time()))),note);
    }catch(e){$('.tc-result').textContent=e.message}
  }
  function clock(q){
    if(q.sig.aborted||q.showing||q.elapsed||lock)return;
    const tick=$('.tc-time');
    if(!stopwatch){
      resetBoard(q);stopwatch=time();
      interval=setInterval(()=>{tick.textContent=seconds(time()-stopwatch)},34);
      tick.textContent='0,000 с';$('.tc-prompt').textContent='Нажмите ещё раз для остановки.';
      $('.tc-verdict').hidden=false;
      $('[data-tc=ok]').hidden=$('[data-tc=bad]').hidden=true;
      root.classList.add('tc-running');
    }else{
      q.elapsed=Math.max(1,Math.round(time()-stopwatch));stopwatch=0;clearInterval(interval);
      tick.textContent=seconds(q.elapsed);
      $('.tc-prompt').textContent='Удалось выполнить упражнение?';
      $('[data-tc=ok]').hidden=$('[data-tc=bad]').hidden=false;
    }
  }
  function finish(q,ok,ms,note=''){
    if(lock)return;
    lock=true;root.classList.remove('tc-running');
    const o=current(q);
    if(cfg.mode==='physical'&&ok&&q.book.linked&&!q.rotation)try{q.book.update(q.chosen,ms)}catch{toast('Не удалось сохранить замер в уроке.')}
    if(cfg.mode==='physical'&&ok&&q.rotation)note+='Для случайного хвата результат сохранён отдельно от основного. ';
    saveAttempt(q.row,ok,ms,{variant:o.label,rotation:q.rotation});
    $('.tc-controls').hidden=true;
    $('.tc-result').innerHTML=`<h3 class="${ok?'tc-yes':'tc-no'}">${ok?'Выполнено':'Ошибка'} · ${seconds(ms)}</h3>
      <p>${escText(note)}${q.row.minimum?'Доказанный минимум креста · '+q.row.minimum+' HTM.':''}</p>
      <div class="tc-flex">${nextButton()}${button('retry','Повторить')}</div>`;
    q.visible=true;optionBox(q,true);compare(q);
  }
  function variant(q,index){
    if(stopwatch||q.elapsed&&!lock||q.busy||q.showing||!q.book.options[index])return;
    q.chosen=+index;
    optionBox(q,quiz||q.visible);compare(q);if(!quiz)resetBoard(q);
  }
  function action(key,q,b){
    if(key==='reset')return configure({kind:'cube',size:3,family:stage?'CROSS':'PLL',mode:quiz?'choice':'physical'});
    if(key==='weak')return configure({order:'mixed',only:[...new Set(rounds.filter(e=>!e.correct).map(e=>e.caseId))]});
    if(key==='mixed')return configure({order:'mixed'});
    if(key==='restart')return begin();
    if(key==='sprint')return speed();
    if(key==='all'||key==='clear')return all('[data-row]').forEach(x=>x.checked=key==='all');
    if(key==='apply'){
      const list=all('[data-row]:checked').map(el=>rows[el.dataset.row].id);
      if(!list.length)return toast('Выберите хотя бы одну ситуацию.');
      return configure({only:list.length===rows.length?[]:list});
    }
    if(!q||q.sig.aborted)return;
    const {row}=q;
    if(key==='next')return next();
    if(key==='retry'){
      if(rounds.length>=cfg.rounds)rounds=[];
      answer=null;controller.abort();controller=new AbortController();
      lock=false;score();
      answer={row,book:q.book,rotation:q.rotation,chosen:q.chosen,sig:controller.signal};
      return exercise(answer);
    }
    if(key==='home')return q.view?.home();
    if(key==='expand'){
      b.remove();$('.tc-side').innerHTML=button('home','Исходный вид');
      return view(q,startState(row,adapter,q.rotation),false);
    }
    if(key==='demo')return demo(q);
    if(key==='pause'){q.showing=false;q.view?.stop();return;}
    if(key==='answer'){
      const field=$('input[name=name]');
      if(!field.value.trim())return field.focus();
      return submit(null,field.value);
    }
    if(key==='skip')return submit(null);
    if(key==='lesson')return library(row);
    if(key==='pin')return ctx.pin?.({...cfg,only:stageTask?[]:[row.id],order:'mixed'},(quiz?'Распознать':stage?'Этап':'Повторить')+' · '+(stageTask?options()[cfg.family]:row.label));
    if(key==='execution')return ctx.go('execution',{kind:row.kind,size:row.size,family:row.family,only:[row.id],order:'mixed'});
    if(key==='scramble'||key==='virtual')return ctx.go(key==='scramble'?'scramble':'virtual-puzzles',position(row));
    if(key==='copy-setup'||key==='copy-alg')return ctx.copyText(key==='copy-setup'?row.setup:current(q).alg);
    if(key==='reveal'){q.visible=!q.visible;b.textContent=q.visible?'Скрыть формулу':'Показать формулу';optionBox(q,q.visible);return}
    if(key==='clock')return clock(q);
    if(key==='cancel'){
      clearInterval(interval);stopwatch=0;q.elapsed=0;root.classList.remove('tc-running');
      $('.tc-time').textContent='Старт';$('.tc-verdict').hidden=true;$('.tc-prompt').textContent='Попытка отменена.';
    }
    if(['ok','bad'].includes(key)&&q.elapsed)return finish(q,key==='ok',q.elapsed);
    if(key==='check')return verify(q);
    if(key==='reset-board')return resetBoard(q);
    if(key==='undo'&&!q.busy&&!q.showing){
      const field=$('[name=moves]');
      q.manual=adapter.parse(field.value).map(adapter.format);q.manual.pop();field.value=q.manual.join(' ');
      q.view.show(adapter.parse(field.value).reduce(adapter.apply,q.initial),false);
    }
    if(key==='prefer'){
      q.book.update(q.chosen);q.book.preferred=q.chosen;optionBox(q,q.visible);compare(q);
      toast(row.card?'Основной вариант тренировки сохранён.':'Предпочтение сохранено в уроке.');
    }
  }
  root.addEventListener('click',async e=>{
    const b=e.target.closest('button');
    if(!b||b.disabled)return;
    try{
      if(b.dataset.family)return configure({family:b.dataset.family});
      if(b.dataset.answer)return submit(answer.answers[b.dataset.answer]);
      if(b.dataset.variant)return variant(answer,+b.dataset.variant);
      if(b.dataset.tc)await action(b.dataset.tc,answer,b);
    }catch(error){toast(error.message)}
  },{signal});
  root.addEventListener('change',e=>{
    const key=e.target.dataset.config;
    if(!key)return;
    if(key==='kind'&&['skewb','mods','other'].includes(e.target.value))return ctx.go(id,{kind:e.target.value});
    if(key==='variant')return variant(answer,+e.target.value);
    configure({[key]:e.target.type==='checkbox'?e.target.checked:e.target.value});
  },{signal});
  root.addEventListener('input',e=>{if(answer&&e.target.name==='moves'&&e.target.value)answer.started||=time()},{signal});
  root.addEventListener('submit',e=>{e.preventDefault();action(quiz?'answer':'check',answer)},{signal});
  doc.addEventListener('keydown',e=>{
    if(!answer||!validKey(e)||answer.sig.aborted)return;
    if(e.code==='Space'&&!quiz&&cfg.mode==='physical'&&!lock){
      e.preventDefault();if(!e.repeat)clock(answer);return;
    }
    if(e.repeat)return;
    if(quiz&&!lock&&cfg.mode!=='text'&&/^[1-4]$/.test(e.key)){
      e.preventDefault();$('[data-answer="'+(+e.key-1)+'"]')?.click();
    }
    if(e.key==='Enter'&&lock&&!until){e.preventDefault();$('[data-tc=next]')?.click()}
  },{signal});
  await begin();
}
