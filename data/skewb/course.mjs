import {apply,solved,inverse,parse,ids,isSolved} from './engine.mjs';
import {lessons} from './lessons.mjs';
import {read,write} from '../training/store.mjs';

const topics={
  SKEWB:['Скьюб','Соберите слой, разверните углы и расставьте центры. Затем отработайте короткие связки.','Повороты вокруг углов'],
  TW_SKEWB:['Twisty Skewb','Восстановите закрученную форму и проверьте направление цветных полос.','Закрученные грани'],
  IVY:['Ivy Cube','Начните с опорных углов. Перемещайте лепестки, сохраняя решённые детали.','Четыре оси'],
  REDI:['Redi Cube','Ориентируйте углы и проведите рёбра на свои места через свободную позицию.','Углы и рёбра'],
  CLOVER:['Clover Cube','Следите за лепестками и рёбрами при поворотах на 180°. Здесь играем без джамблинга.','Повороты вокруг рёбер'],
  CONTAINER:['Container Cube','Выровняйте все четыре стенки. Проверьте крышки и направление двухцветных центров.','Изменение формы']
};
const key='twistforge.training.skewb.v1';
function prefs(){
  const data=read(key,{});
  return data&&typeof data==='object'&&!Array.isArray(data)?data:{};
}
function save(changes){write(key,{...prefs(),...changes});}
function initial(id,l){
  return l.setup?parse(id,l.setup):inverse(id,l.alg);
}
function options(id,l) {
  const alg=parse(id,l.alg),start=apply(solved(id),initial(id,l));
  const result=apply(start,alg);
  function validate(raw){
    const ts=parse(id,raw);
    if(!ts.length||ts.length>120)throw Error('Введите от 1 до 120 ходов.');
    const end=apply(start,ts);
    if(!(isSolved(result)&&isSolved(end))&&!end.p.every((p,i)=>p===result.p[i]))
      throw Error('Эта формула не даёт нужного результата. Проверьте исходный хват и порядок ходов.');
    return ts;
  }
  let custom;
  try{custom=validate(prefs().custom?.[l.id]);}catch{}
  return {alg,custom,validate,start,result};
}
function mount(host,ctx,profile){
  const cfg=profile||{ids,topics,lessons,prefs,save};
  return gallery(host,ctx,cfg);
}
function gallery(host,ctx,profile){
  const {ids,topics,lessons,prefs,save,model}=profile;
  const other=profile.family==='other',family=other?'other':model?'mods':'skewb',root=other?'MAIN_OTHER':model?'MAIN_OTHER3X3':'MAIN_SKEWB';
  const titleGroup=other?'Другие головоломки':model?'Модификации 3×3':'Скьюбы';
  const {phase,item,route,tool,esc,icon,favorites,navigate,openItem,signal}=ctx;
  const mode=tool?.id||'guide';
  const id=tool?route.params?.sk:phase?.id;
  const puzzle=ids.includes(id)?id:null;
  const goPuzzle=(sk,toolId=mode,params={})=>toolId==='guide'?navigate({type:'phase',id:sk||root}):
    ctx.go(toolId,{kind:family,sk,exerciseLabel:topics[sk]?.[0],...params});
  const goLesson=l=>openItem(l.id);
  const favorite=(key,title)=>`<button class="card-favorite" aria-label="Избранное · ${esc(title)}" aria-pressed="${favorites.has(key)}" data-favorite="${key}">${icon('star')}</button>`;
  const img=(name,alt='')=>`<img class="sk-art" src="${family}/art/${name}.png" alt="${esc(alt)}">`;
  const link=(target,text,cls='')=>`<button class="sk-btn ${cls}" data-sk-to="${target}">${text}</button>`;
  const back=(text)=>`<button class="back-link" data-sk-up>${icon('back')} ${esc(text)}</button>`;
  const lesson=puzzle&&lessons[puzzle].find(l=>l.id===(item?.id||route.params?.lesson));
  const all=ids.flatMap(sk=>lessons[sk]);
  const last=all.find(l=>l.id===prefs().last);
  const done=new Set(all.filter(l=>prefs().done?.includes?.(l.id)).map(l=>l.id));
  const familySwitch=mode==='solver'?`<nav class="py-switch" aria-label="Головоломка"><button data-family="cube">Кубики</button><button data-family="pyramid">Пирамидки</button><button data-family="dodecahedron">Додекаэдры</button><button data-family="skewb" ${!model?'disabled aria-pressed="true"':''}>Скьюбы</button><button data-family="mods" ${family==="mods"?'disabled aria-pressed="true"':''}>Модификации 3×3</button><button data-family="other" ${other?'disabled aria-pressed="true"':''}>Другие головоломки</button></nav>`:'';
  host.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b)return;
    const d=b.dataset;
    if(d.family)return navigate({type:'tool',id:'solver',kind:d.family});
    if(d.skUp!==undefined){
      if(lesson&&mode==='guide')return goPuzzle(puzzle);
      if(!puzzle)return navigate({type:'tool',id:mode,params:{}});
      return goPuzzle(null);
    }
    if(model&&d.skWalk!==undefined)return goPuzzle(puzzle,'solver',{scramble:profile.example(puzzle)});
    if(d.skTo)return goPuzzle(puzzle,d.skTo,lesson?{lesson:lesson.id}:{});
    if(d.skOpen)return goPuzzle(d.skOpen);
    if(d.skItem)return openItem(d.skItem);
  },{signal});
  if(!puzzle){
    const guide=!tool;
    const subtitle=guide&&model?'Выберите головоломку. В каждом уроке можно рассмотреть разрезы, повторить подготовку и разобрать решение на модели.':guide?'От угловых поворотов до головоломок, меняющих форму. Выберите модель и соберите её по шагам.':({
      solver:'Выберите модель и введите скрамбл. В решателе можно разобрать сборку по этапам или найти короткий путь.',
      'virtual-puzzles':'Выберите модель. Вращайте её мышью или пальцем, делайте ходы и проверяйте решение.',
      recognition:'Определите, какая формула подходит к позиции на модели.',
      execution:'Выберите ситуацию и повторите алгоритм на модели или на своей головоломке.',
      timer:'Измерьте время сборки на своей головоломке.',scramble:'Получите скрамбл и посмотрите, как выполнить каждый ход.',
      stages:'Выберите позицию и разберите сборку по этапам.'
    })[mode];
    host.innerHTML=`${familySwitch}${tool&&mode!=='solver'?back(tool.title):''}
      <header class="sk-hero">
        <div><div class="eyebrow">${guide?'Школа TwistForge':esc(tool.title)}</div><h1>${titleGroup}</h1>
          <p>${subtitle}</p>${guide?`<div class="sk-row"><button class="sk-btn primary" data-sk-item="${last?.id||lessons[ids[0]][0].id}">${last?'Продолжить · '+esc(last.title):other?'Начать со Square-1':model?'Начать с Mirror Blocks':'Начать со скьюба'}</button>
          ${link('solver','Открыть решатель')}${link('virtual-puzzles','Виртуальная сборка')}</div>`:''}</div>
        <div class="sk-emblem">${img(other?'PENTACLE':model?'AXIS':'SKEWB')}</div>
      </header>
      <div class="sk-caption"><h2>${guide?other?'Четыре головоломки':model?'14 головоломок':'Шесть головоломок':'Выберите головоломку'}</h2>${guide?`<span>Пройдено ${done.size} из ${all.length}</span>`:''}</div>
      <div class="sk-grid">${ids.map((sk,i)=>{
        const [title,desc,kind]=topics[sk],count=lessons[sk].filter(l=>done.has(l.id)).length;
        return `<article class="sk-card"><button data-sk-open="${sk}">${img(sk)}
          <span><small>${esc(kind)}</small><strong>${title}</strong><span>${desc}</span>
          <em>${guide?`${count} / ${lessons[sk].length} · ${count?'Пройдено':'Уроки'}`:'Выбрать'} ${icon('arrow')}</em></span></button>
          ${guide?favorite(root+'-'+(other?i+2:i),title):''}</article>`;
      }).join('')}</div>`;
    return;
  }
  const [title,desc,kind]=topics[id],list=lessons[id];
  if(!tool&&!lesson){
    let filter='Все';
    const levels=['Все',...new Set(list.map(l=>l.level).filter(Boolean))];
    const next=list.find(l=>!done.has(l.id))||list[0];
    host.innerHTML=`${back(other?'Другие головоломки':model?'Все модификации':'Все скьюбы')}<header class="sk-hero compact">
      <div><div class="eyebrow">${kind}</div><h1>${title}</h1><p>${desc}</p><div class="sk-row">
        <button class="sk-btn primary" data-sk-item="${next.id}">${next===list[0]?'Первый урок':'Продолжить'}</button>
        ${link('solver','Решатель')}${link('virtual-puzzles','Собрать самому')}${link('recognition','Распознавание')}</div></div>${img(id)}</header>
      ${model?`<section class="sk-box sk-intro"><h2>Как собрать ${esc(title)}</h2>
        <ol>${profile.guides[id].map(step=>`<li>${esc(step)}</li>`).join('')}</ol>
        <button class="sk-btn" data-sk-walk>Разобрать полную сборку ${icon('arrow')}</button></section>`:''}
      ${profile.pairing&&id==='SQUARE'?'<div data-square-two></div>':''}
      <div class="sk-caption"><h2>${model?'Упражнения по этапам':'План сборки'}</h2><span>Пройдено ${list.filter(l=>done.has(l.id)).length} из ${list.length}</span></div>
      <div class="sk-row" data-tabs></div><div class="sk-grid" data-lessons></div>`;
    const pairing=host.querySelector('[data-square-two]');
    if(pairing)profile.pairing(pairing,ctx,model,goPuzzle);
    function filterList(){
      if(levels.length>2)host.querySelector('[data-tabs]').innerHTML=levels.map(l=>`<button class="sk-btn" aria-pressed="${filter===l}" data-level="${esc(l)}">${esc(l)}</button>`).join('');
      host.querySelector('[data-lessons]').innerHTML=list.map((l,i)=>filter==='Все'||l.level===filter?
        `<article class="sk-card"><button data-sk-item="${l.id}">${img(l.id,l.title)}
          <span><small>${String(i+1).padStart(2,'0')} · ${esc(l.level)} ${done.has(l.id)?'✓':''}</small>
          <strong>${esc(l.title)}</strong><span>${esc(l.goal)}</span></span></button>${favorite(l.id,l.title)}</article>`:'').join('');
    }
    host.querySelector('[data-tabs]').onclick=e=>{if(e.target.dataset.level){filter=e.target.dataset.level;filterList();}};
    return filterList();
  }
  if(lesson&&!tool)save({last:lesson.id});
  const heading=tool?`${esc(tool.title)} · ${title}`:esc(lesson.title);
  host.innerHTML=`${familySwitch}<div class="sk-row sk-top">${back(tool?'Выбрать головоломку':title)}
    ${tool?`<button class="sk-btn" data-sk-to="guide">К урокам</button>`:`<button class="sk-btn" data-favorite="${lesson.id}" aria-pressed="${favorites.has(lesson.id)}">${icon(favorites.has(lesson.id)?'check':'star')} ${favorites.has(lesson.id)?'В избранном':'В избранное'}</button>`}</div>
    <div class="sk-title"><div class="eyebrow">${tool?kind:title+' · '+esc(lesson.level)}</div><h1>${heading}</h1></div>
    <div data-studio></div>`;
  return import('./studio.mjs').then(mod=>{
    if(!signal.aborted)return mod.studio(host.querySelector('[data-studio]'),{...ctx,model,profile:model?profile:undefined,id,mode,list,title,lesson,goPuzzle,goLesson,link});
  });
}

export {topics,initial,options,mount,save,prefs};
