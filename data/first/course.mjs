import {lessons,tracks} from './lessons.mjs';
import {player,masked,grip,diagram} from './player.mjs';
import {plan,names} from './engine.mjs';
import {createRenderer} from '../solver/renderer.mjs';

const all=Object.values(lessons).flat();
const code=n=>String(n).padStart(2,'0');
const button=(id,label,primary=false)=>`<button class="fs-btn ${primary?'fs-main':''}" data-open-item="${id}">${label}</button>`;
const route=(id,label)=>`<button class="fs-btn" data-first-page="${id}">${label}</button>`;
const store='twistforge.first.v1';
function progress(){
  try{const v=JSON.parse(localStorage.getItem(store));return v&&typeof v==='object'&&!Array.isArray(v)?v:{};}catch{return {};}
}
function remember(id,complete=false){
  const data=progress();
  data.last=id;
  if(complete)data[id]=true;
  try{localStorage.setItem(store,JSON.stringify(data));}catch{}
}
function createBoard(el,t,signal,done){
  let renderer;
  const dispose=()=>renderer?.dispose();
  try{
    const panel=player(el,t,{
      setState:s=>renderer.setState(s),setHighlights:m=>renderer.setHighlights(m),
      resetCamera:()=>renderer.resetCamera(),animateMove:(...args)=>renderer.animateMove(...args)
    },{signal,complete:done});
    renderer=createRenderer(panel.pad);
    renderer.setEditable(false);panel.paint();
    signal.addEventListener('abort',dispose,{once:true});
  }catch(error){
    dispose();
    el.innerHTML=`<div class="fs-fallback">${diagram(t.before)}<p>Для интерактивного показа нужен WebGL 2.</p><code>${t.moves.join(' ')}</code></div>`;
    console.error(error);
  }
}
function favorite(id,ctx){
  const yes=ctx.favorites.has(id);
  return `<button type="button" class="icon-button fs-star" data-favorite="${id}" aria-label="Избранное" aria-pressed="${yes}">${ctx.icon(yes?'check':'star')}</button>`;
}
const solverButton=(method)=>`<button data-first-solve="${method}" class="fs-btn">Свой куб · Решатель</button>`;
export function mount(host,ctx){
  const {phase,item,navigate,signal,copy}=ctx;
  host.className='fs';
  const group=phase.id,key=group==='FIRST3'?'BEGIN':group;
  const status=progress(),current=all.find(l=>l.id===status.last);
  const title=tracks[key]?.[0]||'Основы',method=tracks[key]?.[3]||'flower';
  host.addEventListener('click',e=>{
    const d=e.target.closest('button')?.dataset;
    if(d?.firstPage)navigate({type:'phase',id:d.firstPage});
    if(d?.firstSolve)navigate({type:'tool',id:'solver',size:3,source:d.firstSolve});
  },{signal});
  if(group==='FIRST3'){
    host.innerHTML=`<div class="fs-banner"><div><div class="eyebrow">Кубик 3×3 · Первая сборка</div><h1>Для начинающих</h1>
      <p>Если куб в руках впервые, начните с ромашки. Уже умеете собирать крест? Откройте послойный маршрут.</p>
      <div class="fs-line">${button('MAIN3X3-0','Познакомиться с кубом',!current||current.id==='MAIN3X3-0')}${current&&current.id!=='MAIN3X3-0'?button(current.id,'Продолжить · '+current.title,true):''}${solverButton('flower')}</div></div>
      ${diagram(lessons.BEGIN[3].before,'Ромашка')}</div>
      <div class="fs-cards fs-paths">${Object.entries(tracks).map(([id,[name,count,desc]],i)=>{
        const list=lessons[id],n=list.filter(t=>status[t.id]).length;
        return `<article class="fs-card">${favorite(phase.items[i].id,ctx)}<button data-open-item="${phase.items[i].id}">
          ${diagram(masked(list[[3,2,2][i]]),name)}<div><span class="fs-tag">${code(i+1)} / ${count}</span><h2>${name}</h2><p>${desc}</p>
          <progress value="${n}" max="${list.length}"></progress><small>Проверено · ${n} из ${list.length}</small></div></button></article>`;
      }).join('')}</div>
      <div class="fs-line">${route('MAIN3X3','← Кубик 3×3') }${route('G2F','Дальше · CFOP')}</div>`;
    return;
  }
  const list=lessons[group];
  if(!item){
    const first=list.find(t=>!status[t.id])||list[0];
    const isSpeed=group==='ACCEL';
    host.innerHTML=`<div class="fs-line">${route('FIRST3','← Для начинающих')}${solverButton(method)}</div>
      <div class="fs-banner"><div><div class="eyebrow">3×3 · ${tracks[key][1]}</div><h1>${title}</h1>
      <p>${tracks[key][2]}</p><div class="fs-line">${button(first.id,(first===list[0]?'Начать':'Продолжить')+' · '+first.title,true)}
      ${!isSpeed?route('ACCEL','Ускорения'):route('G2F','К гайду CFOP')}</div></div>${diagram(masked(first),first.title)}</div>
      ${isSpeed?'<div class="fs-line fs-filter">'+['Все','Пары','Ориентация','Перестановка'].map((l,i)=>`<button class="fs-btn" data-filter="${i}" aria-pressed="${!i}">${l}</button>`).join('')+'</div>':''}
      <div class="fs-cards">${list.map((t,i)=>`<article class="fs-card" data-set="${t.code==='middle'?1:t.code==='face'?2:3}">
        ${favorite(t.id,ctx)}<button data-open-item="${t.id}">${diagram(masked(t),t.title)}<div><span class="fs-tag">${code(isSpeed?i:i+1)} ${status[t.id]?' · Проверено ✓':''}</span><h2>${t.title}</h2><p>${isSpeed?t.look:t.goal}</p></div></button></article>`).join('')}</div>`;
    for(const filter of host.querySelectorAll('[data-filter]'))filter.onclick=()=>{
      for(const b of host.querySelectorAll('[data-filter]'))b.setAttribute('aria-pressed',String(b===filter));
      for(const card of host.querySelectorAll('[data-set]'))card.hidden=filter.dataset.filter!=='0'&&filter.dataset.filter!==card.dataset.set;
    };
    return;
  }
  const i=list.findIndex(l=>l.id===item.id),t=list[i],prev=list[i-1],next=list[i+1];
  remember(t.id);
  const choices=group==='MAIN3X3'?route('FIRST3','Выбрать маршрут →'):next?button(next.id,'Далее · '+next.title,true):group==='ACCEL'?route('G2F','Дальше · CFOP'):route('ACCEL','К ускорениям →');
  const related={'BEGIN-5':'ROZOV-3','ROZOV-3':'BEGIN-5','BEGIN-7':'ROZOV-4','BEGIN-8':'ACCEL-11','BEGIN-9':'ACCEL-16','ROZOV-4':'BEGIN-7','ROZOV-6':'ACCEL-15','ROZOV-7':'ACCEL-17'}[item.id];
  host.innerHTML=`<div class="fs-line">${route(group,'← '+(group==='MAIN3X3'?'Кубик 3×3':title))}${solverButton(method)}${favorite(t.id,ctx)}</div>
    <div class="fs-lesson"><div class="fs-tag">${title} · ${code(i+1)} / ${code(list.length)}</div><h1>${t.title}</h1><p>${t.goal}</p></div>
    <div class="fs-layout"><section class="fs-box fs-player"></section><div class="fs-text">
      <div class="fs-grip"><strong>Как держать</strong><p>${grip(t.before)}</p></div>
      <h2>Что найти</h2><p>${t.look}</p><h2>Как сделать</h2><p>${t.how}</p>
      <div class="fs-out">${diagram(masked({...t,before:t.after}),'Результат')}<div><strong>Самопроверка</strong><p>${t.check}</p></div></div>
      <details class="fs-setup"><summary>Установка и формула</summary>
      <p>Начните с собранного куба. Белый снизу, синий спереди, красный справа. Выполните установку слева направо.</p>
      <strong>Установка</strong><code>${t.setup}</code><strong>Формула</strong><code>${t.moves.join(' ')}</code><div class="fs-line"><button class="fs-btn" data-first-copy>Копировать установку</button><button class="fs-btn" data-first-alg>Копировать формулу</button><button class="fs-btn" data-first-game>Виртуальный куб</button></div></details>
      <div class="fs-line">${related?button(related,all.find(l=>l.id===related).title):''}${t.link?route(t.link,'Примеры · '+t.link.split('_')[0]):''}</div>
    </div></div>
    <div class="fs-line fs-bottom">${prev?button(prev.id,'← '+prev.title):route('FIRST3','К маршрутам')}${choices}</div>`;
  host.querySelector('[data-first-copy]').onclick=()=>copy(t.setup,'Установка скопирована');
  host.querySelector('[data-first-alg]').onclick=()=>copy(t.moves.join(' '));
  host.querySelector('[data-first-game]').onclick=()=>navigate({type:'tool',id:'virtual-puzzles',kind:'cube',size:3,source:method,paint:t.before.join('')});
  createBoard(host.querySelector('.fs-player'),t,signal,()=>{
    remember(t.id,true);host.querySelector('.fs-lesson .fs-tag').textContent=title+' · Проверено ✓';
  });
}

// Share the scanner, manual net, color frame and validation with the main solver.
export function beginnerControls(container,view,initial,restart){
  const root=container.querySelector('.cfop-tool');
  const bar=document.createElement('div'),area=document.createElement('section');
  bar.className='fs fs-line fs-methods';area.className='fs fs-solution';
  root.querySelector('.cfop-heading').after(bar);
  root.querySelector('.cfop-workbench').after(area);
  bar.innerHTML=Object.entries({cfop:'CFOP + COLL',...names}).map(([k,v])=>`<button class="fs-btn" data-first-method="${k}">${v}</button>`).join('');
  let method,controller;
  function clear(){
    area.onclick=null;controller?.abort();area.replaceChildren();root.classList.remove('fs-solving');
  }
  function change(m){
    method=Object.hasOwn(names,m)?m:'cfop';
    root.classList.toggle('fs-beginner',method!=='cfop');
    for(const b of bar.children)b.setAttribute('aria-pressed',String(b.dataset.firstMethod===method));
    root.querySelector('h1').innerHTML=names[method]||'CFOP <span>+ COLL</span>';
    const auto=root.querySelector('[data-setting=crossColor] option[value=auto]');
    auto.textContent=method==='cfop'?'Сравнить все цвета':'Текущий цвет снизу';
  }
  change(initial);
  bar.onclick=e=>{if(e.target.dataset.firstMethod){change(e.target.dataset.firstMethod);restart();}};
  function solve(){
    if(method==='cfop')return false;
    const frame=view.getFrame();
    const solution=plan(frame.state,method,frame.state[31]);
    const steps=solution.steps;
    if(!steps.length){view.showStatus('Куб уже собран.');return true;}
    root.classList.add('fs-solving');view.collapseEditor();
    view.showStatus('Разбор готов. Останавливайтесь после каждого этапа и сверяйте куб.');
    function show(i){
      controller?.abort();controller=new AbortController();
      const t=steps[i];
      area.innerHTML=`<div class="fs-grip"><strong>Исходный хват ${frame.moves.join(' ')}</strong><p>${grip(t.before)}</p></div>
        <div class="fs-layout"><section class="fs-box fs-player"></section><div class="fs-text">
        <div class="fs-tag">Шаг ${i+1} из ${steps.length}</div><h2>${t.title}</h2><p>${t.hint}</p>
        <div class="fs-line"><button class="fs-btn" data-fsm="${i-1}" ${!i?'disabled':''}>← Назад</button>
        <button class="fs-btn fs-main" data-fsm="${i+1}">${i===steps.length-1?'Проверить итог':'Дальше →'}</button>
        ${button(t.lesson,'К уроку')}</div>
        <nav class="fs-index" aria-label="План сборки"></nav></div></div>`;
      const indexButtons=()=>steps.map((step,n)=>`<button data-fsm="${n}" aria-current="${i===n}"><span>${code(n+1)}</span><div>${step.title}<code>${step.moves.join(' ')}</code></div></button>`).join('');
      function refresh(){
        area.querySelector('.fs-tag').textContent='Шаг '+(i+1)+' из '+steps.length;
        const index=area.querySelector('.fs-index');
        index.innerHTML=indexButtons();
        index.scrollTop=index.querySelector('[aria-current=true]').offsetTop;
      }
      refresh();
      createBoard(area.querySelector('.fs-player'),t,controller.signal,(state,history)=>{
        if(!state.every((v,n)=>v===steps[i].after[n])){
          const continuation=plan(state,method,state[31]);
          steps.splice(i,steps.length-i,{...t,after:state,moves:history,cuts:[]},...continuation.steps);
          refresh();
          view.showStatus('Верный вариант. Следующие шаги пересчитаны для вашего куба.');
          const next=area.querySelector('.fs-main[data-fsm]');
          next.textContent=i===steps.length-1?'Проверить итог':'Продолжить со своего куба';
        }
      });
    }
    area.onclick=e=>{
      const b=e.target.closest('[data-fsm]');if(!b)return;
      const i=+b.dataset.fsm;
      if(i<0||i>steps.length)return;
      if(i===steps.length){
        controller?.abort();
        area.innerHTML=`<div class="fs-out">${diagram(steps.at(-1).after)}<div><h2>Куб собран</h2><p>Проверьте все шесть граней. Каждая должна быть одноцветной.</p><button class="fs-btn" data-fsm="0">С начала</button></div></div>`;
        view.showStatus('Решение проверено на модели.');
      }else show(i);
      area.scrollIntoView({block:'start'});
    };
    show(0);return true;
  }
  return {clear,solve};
}
