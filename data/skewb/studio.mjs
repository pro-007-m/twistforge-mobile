import * as standard from './engine.mjs';
import {player} from './player.mjs';
import * as course from './course.mjs';
import {record,history,remember,format,addSkewbTime,skewbTimes} from '../training/store.mjs';

const sample=a=>a[Math.floor(Math.random()*a.length)];
function studio(host,ctx){
  const {model,profile}=ctx,other=profile?.family==='other',kindId=other?'other':model?'mods':'skewb';
  const {apply,solved,inverse,parse,moves,describe,isSolved,scramble}=model||standard;
  const {prefs,initial,options,save}=profile||course;
  const {id,mode,signal,title,list,lesson,route,esc,icon,copy,toast,goPuzzle,goLesson,link,modelImageSettings}=ctx;
  const $=s=>host.querySelector(s),guide=mode==='guide',virtual=mode==='virtual-puzzles',quiz=mode==='recognition';
  const scrambleInput=route.scramble??route.params?.scramble;
  const base=solved(id),labels={solver:'Решатель',scramble:'Скрамбл','virtual-puzzles':'Собрать самому',timer:'Таймер',recognition:'Распознавание',execution:'Исполнение',stages:'По этапам'};
  let setup=[],active=lesson||list[0],ticket=0,controller,began=null,clockFrame,when=0,measured=false,answered=false,personal=!!route.params?.personal&&!!lesson&&!!options(id,lesson).custom,practice=false;
  const params=()=>({kind:kindId,sk:id,exerciseLabel:title,...(guide||quiz||mode==='execution'||mode==='stages'?{lesson:active.id}:{})});
  function log(kind,data){
    record(kind,{kind:kindId,label:title+(guide||quiz||mode==='execution'||mode==='stages'?' · '+active.title:''),params:params(),...data});
  }
  if(!guide)remember(mode,params());
  const moveCount=n=>n+' '+(n%100>=11&&n%100<=14?'ходов':n%10===1?'ход':n%10>=2&&n%10<=4?'хода':'ходов');
  function value(ts){return esc(ts.join(' '));}
  function btn(code,text,main=false){return `<button class="sk-btn ${main?'primary':''}" data-do="${code}">${text}</button>`;}
  const tab=(name)=>`<button class="sk-btn" data-mode="${name}" aria-pressed="${name===mode}">${labels[name]}</button>`;
  const formula=(label,ts)=>`<div class="sk-formula"><div><small>${label}</small><code>${value(ts)||'Собранная головоломка'}</code></div>
    ${ts.length?`<button data-copy="${value(ts)}" aria-label="Скопировать · ${label}" title="Копировать">${icon('copy')}</button>`:''}</div>`;
  const grip=model?profile.topics[id][3]+' Буквы привязаны к исходному виду, даже если вы повернули камеру.':'Перед перемешиванием белый сверху, зелёный спереди, красный справа. Буквы указывают ось в исходном хвате. Осмотр модели не меняет обозначения.';
  const notation=`<details class="sk-box"><summary>Обозначения и хват</summary>
    <p>${esc(grip)}</p>
    ${model?.frameScene&&id!==model.domino&&id!=='GEAR'?'<p>«Каркас 3×3» показывает те же детали на обычном кубе. В исходном хвате белый сверху, зелёный спереди, красный справа. Треугольники показывают поворот центров.</p>':''}
    ${other&&model.ring(id)?'<p>Положительное число задаёт поворот по часовой стрелке, отрицательное против. Оба слоя в паре движутся одновременно.</p>':id==='CLOVER'?'<p>Только полные повороты рёбер на 180°. Промежуточные положения с джамблингом не используются.</p>':'<p>Смотрите на ось снаружи. Штрих меняет направление поворота.</p>'}
    ${moves(id).filter(t=>!t.endsWith("'")&&(!model||!t.endsWith('2')||!moves(id).includes(t[0]))).map(t=>`<div class="sk-legend"><b>${t}</b><span>${esc(describe(id,t))}</span></div>`).join('')}</details>`;
  const tools=guide?['execution','recognition','solver','virtual-puzzles']:Object.keys(labels);
  host.innerHTML=`${guide?'':`<nav class="sk-row sk-tabs">${tools.map(tab).join('')}</nav>`}
    <div class="sk-layout"><div class="sk-left"><div data-player></div><div data-live aria-live="polite"></div></div>
    <div class="sk-right"><div data-panel></div>${notation}
    ${guide?`<div class="sk-row">${tools.map(tab).join('')}</div>`:''}</div></div>`;
  const panel=$('[data-panel]'),live=$('[data-live]');
  const p=player($('[data-player]'),{id,model,signal,settings:modelImageSettings,toast,esc,copy,
    onChange({group,index,total,free,busy,state}){
      if(free){
        const counter=$('[data-score]');
        if(counter)counter.textContent=(isSolved(state)?'Собрано':'В процессе')+' · '+moveCount(index);
        if(virtual&&!busy)save({games:{...prefs().games,[id]:{setup,trace:p.trace}}});
      }
      for(const row of host.querySelectorAll('[data-jump]'))row.classList.toggle('here',+row.dataset.jump===group?.start);
      if(group?.tip)live.textContent=group.tip;
    },
    onFinish(state){
      if(virtual||practice){
        if(!measured&&setup.length&&isSolved(state)){
          measured=true;
          log(virtual?'virtual-puzzles':'execution',{correct:true,mode:'model',ms:Math.round(performance.now()-when)});
          toast('Собрано! Результат сохранён.');
        }
      }else if(guide&&isSolved(state))toast('Готово. Повторите на своей головоломке.');
    }
  });
  const switchTo=(name,data)=>goPuzzle(id,name,data);
  function checked(raw){
    const ts=parse(id,raw);
    if(ts.length>750)throw Error('Для одного разбора укажите не больше 750 ходов.');
    if(other)apply(base,ts);
    return ts;
  }
  function stopTimer(){cancelAnimationFrame(clockFrame);began=null;}
  function stopSearch(){ticket++;controller?.abort();}
  signal.addEventListener('abort',()=>{stopTimer();stopSearch();},{once:true});
  function reset(){
    stopSearch();stopTimer();practice=false;measured=false;live.textContent='';when=performance.now();
  }
  function showLesson(){
    reset();
    const l=active,i=list.indexOf(l),o=options(id,l);
    setup=initial(id,l);if(other)base.mono=!!o.start.mono;
    const chosen=personal&&o.custom?o.custom:o.alg;
    const done=listOfDone().includes(l.id);
    panel.innerHTML=`<section class="sk-box"><small>Цель</small><h2>${esc(l.goal)}</h2>
      <p class="sk-grip">${esc(l.grip)}</p>
      ${formula('Подготовка из собранного положения',setup)}
      ${o.custom?`<div class="sk-row"><button class="sk-btn" data-do="standard" aria-pressed="${!personal}">Учебный</button><button class="sk-btn" data-do="personal" aria-pressed="${personal}">Личный</button></div>`:''}
      ${formula(personal?'Личный алгоритм':'Алгоритм',chosen)}
      <div class="sk-row">${btn('setup','Показать подготовку')}${btn('demo','Проиграть решение',true)}</div></section>
      ${l.id==='CLOVER-1'?'<section class="sk-box"><small>Отдельный пример</small><h2>Джамблинг</h2><p>Начните с собранного куба. Стрелка указывает направление неполного поворота до совмещения разрезов. После четырёх движений осмотрите выступающие лепестки и верните форму.</p>'+btn('jumble','Показать изменение формы')+'</section>':''}
      <section class="sk-box"><h2>Как выполнить</h2><ol>${l.steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol>
      <div class="sk-check"><small>Проверка</small><p>${esc(l.check)}</p></div></section>
      <div class="sk-box"><small>Разбор и ускорение</small><p>${esc(l.tip)}</p>
      ${l.pause?`<button class="sk-btn" data-do="transition">Переход после ${l.pause}-го хода</button>`:''}</div>
      ${personalPanel(o)}
      <div class="sk-row">${btn('done',done?'✓ Пройдено':'Отметить пройденным',!done)}
        ${i?btn('before','← Назад'):''}${i<list.length-1?btn('after','Далее →',done):link('guide','К урокам')}</div>`;
    p.start({from:o.start,tokens:chosen,pause:personal?0:l.pause,caption:personal?'Личный':'Решение'});
  }
  function personalPanel(o){
    return `<details class="sk-box" data-private><summary>Мой алгоритм и замеры</summary>
      <p>Начните с показанной позиции. Для проверки выполните всю последовательность в том же хвате.</p>
      <textarea maxlength="500" aria-label="Мой алгоритм" placeholder="Введите ходы через пробел">${o.custom?value(o.custom):''}</textarea>
      <div class="sk-row">${btn('validate','Проверить и сохранить',true)}${o.custom?btn('forget','Убрать'):''}</div>
      <div data-feedback role="status"></div><div class="sk-row">${btn('measure','Замерить на своём')}</div>${guide?stats('execution'):''}</details>`;
  }
  function stats(which){
    const rows=which==='timer'?skewbTimes(kindId).filter(t=>t.size===id):history().filter(x=>x.id===which&&x.params?.sk===id&&x.ms>0&&(which!=='execution'||x.params.lesson===active.id));
    if(!rows.length)return '<p class="sk-muted">Здесь появятся результаты.</p>';
    const recent=rows.slice(-5);
    const mean=recent.reduce((n,x)=>n+x.ms,0)/recent.length;
    return `<div class="sk-stats"><span>Попыток<b>${rows.length}</b></span><span>Лучшее<b>${format(Math.min(...rows.map(x=>x.ms)))}</b></span><span>Среднее из ${recent.length}<b>${format(mean)}</b></span></div>
      <p class="sk-muted">Последние · ${recent.map(x=>format(x.ms)).join(' · ')}</p>`;
  }
  function timerBlock(){
    return `<section class="sk-box"><small>Сборка на время</small><button class="sk-timer" data-do="time"><b>0.00</b><span>Коснитесь для старта или нажмите пробел</span></button>
    <div data-stats>${stats(mode==='timer'?'timer':'execution')}</div></section>`;
  }
  function time(){
    if(!$('.sk-timer'))return;
    const el=$('.sk-timer b'),note=$('.sk-timer span');
    if(began===null){
      began=performance.now();
      note.textContent='Нажмите ещё раз для остановки';
      const loop=()=>{el.textContent=format(performance.now()-began);clockFrame=requestAnimationFrame(loop);};
      loop();
    }else{
      const ms=Math.max(1,Math.round(performance.now()-began));
      stopTimer();const kind=mode==='timer'?'timer':'execution';
      if(kind==='timer')addSkewbTime(id,title,ms,kindId);
      else log(kind,{ms,mode:personal?'personal':'physical',detail:setup.join(' ')});
      el.textContent=format(ms);note.textContent='Сохранено · повторить';
      $('[data-stats]').innerHTML=stats(kind);
    }
  }
  function exerciseSelect(){
    return `<label class="sk-label">Учебная позиция<select data-lesson>${list.map(l=>`<option value="${l.id}" ${l===active?'selected':''}>${esc(l.title)}</option>`).join('')}</select></label>`;
  }
  function showTraining(){
    reset();setup=initial(id,active);
    const o=options(id,active);if(other)base.mono=!!o.start.mono;personal=!!o.custom&&personal;
    const tokens=personal?o.custom:o.alg;
    panel.innerHTML=`<section class="sk-box">${exerciseSelect()}<p>${esc(active.grip)}</p>
      ${formula('Подготовка',setup)}${formula(personal?'Личный':'Учебный',tokens)}
      ${o.custom?`<div class="sk-row">${btn(personal?'standard':'personal',personal?'Взять учебный':'Взять личный')}</div>`:''}
      <div class="sk-row">${btn('practice','Решить на модели',true)}${btn('demo','Показать')}${btn('lesson','К уроку')}</div></section>
      ${timerBlock()}${personalPanel(o)}`;
    p.start({from:o.start,tokens,caption:'Исполнение',pause:personal?0:active.pause});
  }
  function solvesQuiz(l){
    try{return isSolved(apply(options(id,active).start,l.alg));}catch{return false;}
  }
  function question(next=false){
    reset();answered=false;
    if(next||!lesson)active=sample(list.filter(l=>l!==active||!next));
    setup=initial(id,active);
    if(other)base.mono=active.id==='SQ_STAR-4';
    const incorrect=list.filter(l=>l!==active&&!solvesQuiz(l));
    const choices=[active];
    while(incorrect.length&&choices.length<4)choices.push(incorrect.splice(Math.floor(Math.random()*incorrect.length),1)[0]);
    for(let i=choices.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[choices[i],choices[j]]=[choices[j],choices[i]];}
    panel.innerHTML=`<section class="sk-box"><small>Распознавание</small><h2>Какой алгоритм соберёт эту позицию?</h2>
      <p>Рассмотрите все стороны. Оси ходов остаются в исходном хвате.</p>
      <div class="sk-answers">${choices.map(l=>`<button data-answer="${l.id}">${esc(l.alg)}</button>`).join('')}</div>
      <div role="status" data-feedback></div></section>`;
    p.start({from:options(id,active).start});
    when=performance.now();
  }
  function answer(b){
    if(answered)return;
    const l=list.find(l=>l.id===b.dataset.answer),ok=solvesQuiz(l);
    answered=true;
    log('recognition',{correct:ok,ms:Math.round(performance.now()-when),mode:'recognition'});
    for(const a of host.querySelectorAll('[data-answer]')){
      a.disabled=true;if(a.dataset.answer===active.id)a.classList.add('good');
    }
    if(!ok)b.classList.add('miss');
    $('[data-feedback]').innerHTML=`<h2>${ok?'Верно':'Проверьте ещё раз'} · ${esc(active.title)}</h2><p>${esc(active.tip)}</p>
      <div class="sk-row">${btn('demo','Разобрать')}${btn('lesson','Урок')}${btn('again','Следующая',true)}</div>`;
  }
  function virtualGame(trace=[]){
    reset();
    if(other)base.mono=active?.id==='SQ_STAR-4'&&!!lesson;
    const start=apply(base,setup);
    if(trace.length)apply(start,trace);
    panel.innerHTML=`<section class="sk-box"><small>Свободная сборка</small><h2 data-score></h2>
      ${formula('Скрамбл',setup)}<div class="sk-row">${btn('random','Перемешать',true)}${btn('reset','Собранная')}${btn('restart','Сначала')}</div>
      <p>Осмотрите модель и верните исходный вид перед вводом формулы. Нажмите на клавишу хода, чтобы повернуть детали.</p>
      <div class="sk-row">${btn('toSolver','Решить эту позицию',true)}${btn('copyGame','Копировать все ходы')}</div></section>`;
    p.start({from:start,tokens:trace,interactive:true,caption:'Ваши ходы'});
    if(trace.length)p.jump(trace.length);
  }
  function position(){
    reset();
    const solver=mode==='solver'||mode==='stages';
    if(other)base.mono=active.id==='SQ_STAR-4'&&(!!lesson||mode==='stages');
    panel.innerHTML=`${mode==='timer'?timerBlock():''}<section class="sk-box">${mode==='stages'?exerciseSelect():''}
      <small>${solver?'Исходное положение':'Перемешивание'}</small>
      <h2>${solver?'Укажите скрамбл':'Повторите ходы на головоломке'}</h2>
      <p>Начните с собранной головоломки. ${model?esc(grip):'Белый сверху, зелёный спереди, красный справа.'}</p>
      <textarea aria-label="Скрамбл" data-input placeholder="Введите последовательность ходов" maxlength="6000">${value(setup)}</textarea>
      <div class="sk-row">${btn('random','Новый скрамбл')}${btn('showMix','Показать')}${btn('copyMix','Копировать')}</div>
      ${solver?`<label class="sk-label">Способ решения<select data-method><option value="learn">Учебный · по этапам</option><option value="auto">Поиск короткого пути</option><option value="reverse">Обратить скрамбл</option></select></label>
        <div class="sk-row">${btn('solve','Найти решение',true)}${btn('toGame','На модели')}</div>`:
        `<div class="sk-row">${btn('toSolver','Разобрать решение',true)}${btn('toGame','На модели')}${mode!=='timer'?btn('toTimer','На время'):''}</div>`}
      <div role="status" data-feedback></div></section><div data-stages></div>`;
    p.start({from:base,tokens:setup,caption:'Скрамбл'});p.jump(setup.length);
  }
  function readSetup(){
    if($('[data-input]'))setup=checked($('[data-input]').value);
    if(!setup.length)throw Error('Введите скрамбл или создайте новый.');
    return setup;
  }
  async function findSolution(){
    readSetup();reset();
    const n=ticket;controller=new AbortController();
    const result=$('[data-stages]'),msg=$('[data-feedback]');
    result.replaceChildren();msg.textContent='Подбираю ходы…';
    const start=apply(base,setup);
    p.start({from:start});
    const {solve}=other?await import('../other/solve.mjs'):model?await import('../mods/solve.mjs'):await import('./solve.mjs');
    if(n!==ticket)return;
    const plan=await solve(id,setup,{mono:base.mono,mode:$('[data-method]').value,signal:controller.signal});
    if(n!==ticket)return;
    msg.textContent=plan.total?plan.method+' · '+moveCount(plan.total):'Уже собрано';
    const tokens=[],sections=[];
    for(const s of plan.stages){
      if(!s.moves.length)continue;
      const start=tokens.length;tokens.push(...s.moves);sections.push({name:s.title,tip:s.tip,start,end:tokens.length});
    }
    result.innerHTML=sections.map((s,i)=>`<button class="sk-step" data-jump="${s.start}"><small>Этап ${i+1}</small><strong>${esc(s.name)}</strong><span>${esc(s.tip)}</span>
      <code>${value(tokens.slice(s.start,s.end))}</code></button>`).join('');
    p.start({from:start,tokens,sections});log('solver',{mode:$('[data-method]').value});
    if(sections.length&&matchMedia('(max-width: 760px)').matches)$('[data-player]').scrollIntoView({block:'start'});
  }
  function showPlayer(){
    if(matchMedia('(max-width: 850px)').matches)$('[data-player]').scrollIntoView({block:'start'});
  }
  function run(action){
    if(['demo','setup','showMix','transition','practice','jumble'].includes(action))showPlayer();
    if(action==='time')return time();
    if(action==='before'||action==='after'){const l=list[list.indexOf(active)+(action==='before'?-1:1)];if(l)goLesson(l);return;}
    if(action==='done'){
      const done=new Set(listOfDone());
      if(done.has(active.id))done.delete(active.id);else done.add(active.id);
      save({done:[...done]});showLesson();return;
    }
    if(action==='copyGame')return copy([...setup,...p.trace].join(' '));
    if(action==='random'||action==='reset'||action==='restart'){
      if(action!=='restart')setup=action==='reset'?[]:scramble(id);
      return virtual?virtualGame():position();
    }
    if(action==='solve')return findSolution();
    if(action==='showMix'||action==='copyMix'){
      readSetup();if(action==='copyMix')return copy(setup.join(' '));
      stopSearch();$('[data-stages]').replaceChildren();$('[data-feedback]').textContent='';live.textContent='';
      p.start({from:base,tokens:setup,caption:'Скрамбл'});p.play();return;
    }
    if(['toSolver','toGame','toTimer'].includes(action)){
      if(p.busy)throw Error('Дождитесь окончания хода.');
      const ts=virtual?[...setup,...p.trace]:readSetup();
      return switchTo(({toSolver:'solver',toGame:'virtual-puzzles',toTimer:'timer'})[action],{scramble:ts.join(' '),...(other&&base.mono?{lesson:'SQ_STAR-4'}:{})});
    }
    if(action==='lesson')return goLesson(active);
    if(action==='again')return question(true);
    if(action==='measure'){if(mode==='execution')return $('.sk-timer')?.scrollIntoView({block:'center'});return switchTo('execution',{lesson:active.id,personal});}
    const o=options(id,active);
    if(action==='forget'||action==='validate'){
      const custom={...prefs().custom};
      if(action==='forget')delete custom[active.id];
      else custom[active.id]=o.validate($('[data-private] textarea').value).join(' ');
      save({custom});personal=action==='validate';
      toast(personal?'Решение проверено и сохранено':'Личный вариант убран');
      return guide?showLesson():showTraining();
    }
    if(action==='standard'||action==='personal'){
      personal=action==='personal';return guide?showLesson():showTraining();
    }
    practice=false;live.textContent='';
    if(action==='jumble'){
      p.start({tokens:['L↻','R↺','L↺','R↻','R↺','L↻','R↻','L↺'],jumble:true,pause:4,
        sections:[{name:'Джамблинг',start:0,end:4},{name:'Возврат',start:4,end:8}]});p.play();return;
    }
    if(action==='setup'){p.start({from:base,tokens:setup,caption:'Подготовка'});p.play();}
    if(action==='demo'||action==='transition'){
      const custom=action!=='transition'&&personal&&o.custom;
      p.start({tokens:custom||o.alg,from:o.start,pause:custom?0:active.pause,caption:custom?'Личный':'Решение'});
      if(action==='transition')p.jump(Math.max(0,active.pause-1));
      p.play();
    }
    if(action==='practice'){
      practice=true;measured=false;when=performance.now();
      p.start({from:o.start,interactive:true,caption:'Попытка'});
    }
  }
  function listOfDone(){const d=prefs().done;return Array.isArray(d)?d:[];}
  function fail(e){
    if(e.name==='AbortError'||signal.aborted)return;
    const msg=$('[data-private][open] [data-feedback]')||$('[data-feedback]');
    if(msg)msg.textContent=e.message;toast(e.message);
  }
  host.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b)return;
    const d=b.dataset;
    if(d.mode){
      if(d.mode===mode)return;
      if(p.busy&&virtual)return toast('Дождитесь окончания хода.');
      const info=other&&base.mono?{lesson:'SQ_STAR-4'}:{};
      if(['execution','stages'].includes(d.mode)&&!(quiz&&!answered))info.lesson=active.id;
      if(['solver','virtual-puzzles','timer','scramble'].includes(d.mode)&&!(quiz&&!answered)){
        const ts=virtual?[...setup,...p.trace]:setup;
        info.scramble=ts.join(' ');
      }
      return switchTo(d.mode,info);
    }
    if(d.copy)return copy(d.copy);
    if(d.jump!==undefined){showPlayer();p.jump(+d.jump);p.play();return;}
    if(d.answer)return answer(b);
    if(d.do)Promise.resolve().then(()=>run(d.do)).catch(fail);
  },{signal});
  host.addEventListener('change',e=>{
    if(e.target.matches('[data-lesson]')){
      active=list.find(l=>l.id===e.target.value);personal=false;
      remember(mode,params());
      if(mode==='stages'){if(other)base.mono=active.id==='SQ_STAR-4';setup=initial(id,active);position();findSolution().catch(fail);}else showTraining();
    }
  },{signal});
  host.addEventListener('input',e=>{
    if(!e.target.matches('[data-input]'))return;
    stopSearch();$('[data-stages]').replaceChildren();live.textContent='';$('[data-feedback]').textContent='';
    try{setup=checked(e.target.value);p.start({from:base,tokens:setup,caption:'Скрамбл'});p.jump(setup.length);}
    catch(err){setup=[];p.start();$('[data-feedback]').textContent=err.message;}
  },{signal});
  document.addEventListener('keydown',e=>{
    if(e.code!=='Space'||e.target.closest?.('input,textarea,select,[contenteditable=true]')||!$('.sk-timer'))return;
    e.preventDefault();if(!e.repeat)time();
  },{signal});
  if(guide)return showLesson();
  if(quiz)return question();
  if(mode==='execution')return showTraining();
  if(mode==='stages'){if(other)base.mono=active.id==='SQ_STAR-4';setup=initial(id,active);position();findSolution().catch(fail);return;}
  if(virtual&&scrambleInput===undefined&&!lesson){
    const game=prefs().games?.[id];
    try{setup=checked(game?.setup||[]);return virtualGame(other?parse(id,game?.trace||[]):checked(game?.trace||[]));}catch{setup=[];}
  }
  try{setup=scrambleInput!==undefined?checked(scrambleInput):lesson?initial(id,lesson):mode==='solver'?[]:scramble(id);}
  catch(e){toast(e.message);setup=[];}
  if(virtual)virtualGame();else position();
  if(model&&mode==='solver'&&(scrambleInput===profile.example(id)||other&&id==='SQUARE'&&route.params?.reduced===true))findSolution().catch(fail);
}

export {studio};
