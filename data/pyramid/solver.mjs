import {createPolyPuzzle,isPolySolved,formatPolyAlg} from '../puzzles/poly-core.mjs';
import {methods,choices,normalizeMethod,fromScramble,fresh,validateInput,planPyramid} from './solver-model.mjs';
import {layout,scanOrder,grips,colors,palette,unknown,triangle,faceNames,paintOptions,rotateTriangle} from './solver-geometry.mjs';
import {openPyramidCamera} from './camera.mjs';

const dot=i=>`<i style="--pyr-color:${palette[i]}"></i>`;
const action=(id,label,primary=false)=>`<button type="button" data-pyr-action="${id}" class="${primary?'py-primary':''}">${label}</button>`;
const counter=({moves,tips,turns})=>[`Ходы · ${moves}`,`Кончики · ${tips}`,`Перехваты · ${turns}`].map(x=>`<span>${x}</span>`).join('');
const updatePressed=(buttons,current)=>{for(const b of buttons)b.setAttribute('aria-pressed',String(b===current));};

export function mountSolver(host,ctx){
  const n=Number(ctx.size),puzzle=createPolyPuzzle('pyramid',n),faces=layout(puzzle);
  const esc=ctx.esc,events=new AbortController(),flags={signal:events.signal};
  const editor=host.ownerDocument.createElement('section');
  editor.className='pyr-solver';
  host.replaceChildren(editor);
  const $=s=>editor.querySelector(s),all=s=>editor.querySelectorAll(s),button=id=>$(`[data-pyr-action="${id}"]`);
  let disposed=false,view=null,worker=null,active=0,timeout,scanner;
  let mode=ctx.initialState?.length?'paint':'scramble',chosen=0,focus=3,origin=puzzle.solvedState();
  let painted=origin.slice(),method=normalizeMethod(n,ctx.method),base='auto',plan=null,part=0;
  let starts=[],valid=false,solving=false;
  editor.innerHTML=`<div class="py-top"><button class="back-link" data-pyr-action="back">← Выбор головоломки</button>
    <button class="back-link" data-pyr-action="hub">К урокам ${n}×${n} →</button></div>
    <div class="eyebrow">Пирамидки · Решатель</div><h1>Pyraminx ${n}×${n}</h1>
    <div class="py-box py-input">
      <div class="py-row py-tabs">
       ${action('scramble','Скрамбл')}${action('paint','Раскраска')}${n===3?action('camera','Камера'):''}
      </div>
      <div data-pyr-scramble>
       <label for="py-alg">Как перемешана пирамидка?</label>
       <textarea id="py-alg" spellcheck="false" autocorrect="off" autocapitalize="off" rows="2" placeholder="${n===2?"u l r' b":"R U' L B' u"}"></textarea>
       <div class="py-row">${action('random','Перемешать')}${action('copy','Копировать')}${action('transfer','В раскраску')}</div>
       <p>${n===2?'Строчные буквы u, l, r, b поворачивают кончики.':'Начните с жёлтой грани к себе и синей снизу. U, L, R, B — два слоя. u, l, r, b — кончики.'}
       ${n>=4?'3Rw — три слоя от R, 3R — только третий слой.':''} Штрих меняет направление поворота.</p>
      </div>
      <div data-pyr-paint hidden>
       <p>Выберите цвет и нажимайте на наклейки развёртки или модели. Обозначения вершин в исходном хвате — U вверху, L слева, R справа, B сзади.</p>
       <div class="py-row">${action('clear','Очистить')}${action('solved','Собранная')}
       ${action('restore','Из скрамбла')}${action('swap','Поменять красный и зелёный')}</div>
      </div>
    </div>
    <div class="py-colors" hidden></div>
    <div class="py-answer py-box" hidden></div>
    <div class="py-grid">
     <div class="py-display py-box">
      <div data-pyr-player></div>
      <div class="py-row">${action('virtual','На виртуальную пирамидку')}${action('reset','Изменить позицию')}</div>
     </div>
     <div class="py-settings">
      <div class="py-board py-box" hidden></div>
      <div class="py-config py-box">
       <label for="py-method">Метод сборки</label>
       <select id="py-method" data-pyr-method>${choices(n).map(k=>`<option value="${k}">${methods[k][0]}</option>`).join('')}</select>
       <p class="py-method-help"></p>
       <div class="py-base" hidden>
        <b>Цвет основания</b><div class="py-row"><button data-pyr-base="auto" aria-pressed="true">Авто</button>
        ${palette.map((_,i)=>`<button data-pyr-base="${i}" aria-label="${colors[i]}" title="${colors[i]}" aria-pressed="false">${dot(i)}</button>`).join('')}</div>
       </div>
       <p class="py-report" role="status" aria-live="polite"></p>
       ${action('solve','Проверить и решить',true)}${action('cancel','Отменить расчёт')}
      </div>
     </div>
     <div class="py-options py-box" hidden></div>
    </div>`;
  const text=$('#py-alg'),selector=$('#py-method'),panel=$('.py-options');
  selector.value=method;
  text.value=String(ctx.scramble||'');
  if(ctx.initialState?.length){
    if(ctx.initialState.length!==origin.length||Array.from(ctx.initialState).some(v=>!Number.isInteger(v)||v<0||(v>3&&v!==unknown))){
      editor.textContent='Не удалось загрузить позицию. Вернитесь к выбору головоломки.';return ()=>editor.remove();
    }
    painted=Uint32Array.from(ctx.initialState);
  }
  function status(text,error=false){
    $('.py-report').textContent=text;
    $('.py-report').classList.toggle('py-error',error);
  }
  function changeMethod(){
    method=selector.value;
    $('.py-method-help').textContent=methods[method][1];
    $('.py-base').hidden=n!==3||method==='optimal';
  }
  function controls(){
    button('solve').disabled=!valid||solving;
    button('cancel').hidden=!solving;
    button('virtual').disabled=!valid||solving;
    button('virtual').textContent=plan?'Продолжить на виртуальной':'На виртуальную пирамидку';
    button('reset').hidden=!plan;
    for(const id of ['copy','transfer'])button(id).disabled=!valid||!text.value.trim();
  }
  function cancel(){
    active++;worker?.terminate();worker=null;clearTimeout(timeout);solving=false;controls();
  }
  function update(){
    if(solving)cancel();
    try{
      origin=mode==='paint'?painted.slice():fromScramble(puzzle,text.value);
      let report=validateInput(puzzle,origin);
      const empty=mode==='scramble'&&!text.value.trim();
      valid=report.valid&&!empty;
      view?.setState(origin);
      if(!report.valid)status(report.message,true);
      else if(empty)status('Введите скрамбл или нажмите «Перемешать».');
      else if(isPolySolved(origin,puzzle))status('Пирамидка уже собрана.');
      else status(n===3?'Позиция проверена. Выберите метод.':'Положение деталей будет проверено перед показом решения.');
    }catch(e){valid=false;status(e.message,true);}
    if(mode==='paint')$('.py-colors').innerHTML=paintOptions(chosen,painted,n);
    controls();
  }
  function paint(index){
    if(mode!=='paint'||plan||!Number.isInteger(index)||!puzzle.facelets[index])return;
    painted[index]=chosen;
    const cell=$(`[data-pyr-cell="${index}"]`);
    if(cell){
      cell.setAttribute('fill',palette[chosen]||'#848e9c');
      cell.setAttribute('aria-label',cell.getAttribute('aria-label').replace(/[^·]+$/,' '+(colors[chosen]||'пусто')));
    }
    update();
  }
  function board(){
    const large=n>5,top=large?`<div class="py-row py-nav">${scanOrder.map(f=>`<button data-pyr-face="${f}" aria-pressed="${focus===f}">${faceNames[f]}</button>`).join('')}</div>`:'';
    $('.py-board').innerHTML=top+`<div class="py-net ${large?'py-single':''}">${(large?[focus]:scanOrder).map(f=>
      `<div><b>${faceNames[f]}</b><div class="py-face-scroll" style="--pyr-min:${n*28}px">${triangle(faces[f],painted,{label:faceNames[f]})}</div>
       <small>${grips[f]}</small><button data-pyr-rotate="${f}">↻ 120°</button></div>`).join('')}</div>`;
  }
  function edit(requested){
    cancel();
    plan=null;part=0;mode=requested;
    const painting=mode==='paint';
    editor.classList.toggle('py-painting',painting);
    editor.classList.remove('py-playing');
    $('.py-input').hidden=$('.py-settings').hidden=false;
    $('.py-answer').hidden=panel.hidden=true;
    $('[data-pyr-scramble]').hidden=painting;
    $('[data-pyr-paint]').hidden=$('.py-board').hidden=$('.py-colors').hidden=!painting;
    updatePressed(all('.py-tabs button'),button(requested));
    view?.destroy();
    view=ctx.player($('[data-pyr-player]'),{state:painting?painted:origin,alg:'',hideMoves:true,onSticker:painting?paint:undefined});
    if(painting)board();
    changeMethod();update();
  }
  function transfer(){
    try{
      if(!text.value.trim())throw Error('Введите скрамбл.');
      painted=fromScramble(puzzle,text.value);
      edit('paint');
    }catch(e){status(e.message,true);}
  }
  function showPlan(result){
    if(!result.stages.length){status('Пирамидка собрана.');return;}
    status('Решение проверено.');
    plan=result;part=0;
    $('.py-input').hidden=$('.py-settings').hidden=$('.py-colors').hidden=true;
    panel.hidden=$('.py-answer').hidden=false;
    editor.classList.add('py-playing');
    controls();
    starts=[origin.slice(),...result.stages.map(s=>s.after)];
    showStage(0);
    $('.py-answer').scrollIntoView?.({block:'nearest'});
  }
  function solve(){
    if(!valid||solving)return;
    if(isPolySolved(origin,puzzle)){status('Пирамидка уже собрана.');return;}
    cancel();solving=true;controls();
    status('Ищу решение и проверяю все ходы…');
    const current=active;
    const data={size:n,state:origin.slice(),method,base};
    const receive=({error,plan,message})=>{
      if(current!==active||disposed)return;
      if(message){status(message);return;}
      cancel();
      if(error){status(error,true);return;}
      try{showPlan(plan);}catch(e){edit(mode);status(e.message,true);}
    };
    timeout=setTimeout(()=>receive({error:'Расчёт занял слишком много времени. Проверьте раскраску и повторите попытку.'}),180000);
    // Older WebViews may disallow module workers. Keep the same checks then.
    const locally=()=>{
      if(current!==active||disposed)return;
      worker?.terminate();worker=null;
      planPyramid(data,message=>receive({message})).then(plan=>receive({plan}),err=>receive({error:err.message}));
    };
    if(typeof Worker==='undefined')return locally();
    try{
      worker=new Worker(new URL('./solver-worker.mjs',import.meta.url),{type:'module'});
      worker.onmessage=e=>receive(e.data);
      worker.onerror=e=>{e.preventDefault();locally();};
      worker.postMessage(data);
    }catch{locally();}
  }
  function paintLog(){
    const totals={moves:0,tips:0,turns:0};
    for(const s of plan.stages){
      const step=s.metrics[s.variants.indexOf(s.alg)];
      for(const field of Object.keys(totals))totals[field]+=step[field];
    }
    const title=methods[plan.method]?.[0]||methods[method][0];
    const label=plan.color!=null&&plan.method!=='optimal'?` · ${colors[plan.color].toLowerCase()} цвет основания`:'';
    $('.py-answer').innerHTML=`<div class="py-top"><b>${title}${label}</b>${action('copy-plan','Копировать ходы')}</div>
     <div class="py-totals">${counter(totals)}</div>
     <div class="py-parts">${plan.stages.map((s,i)=>`<button type="button" data-pyr-stage="${i}" aria-pressed="${part===i}"><strong>${i+1} · ${esc(s.title)}</strong><code>${esc(s.alg)}</code></button>`).join('')}</div>
     ${plan.overview?`<details><summary>Сравнить основания для V</summary>
      <div class="py-bases">${plan.overview.map(o=>`<div>${dot(o.color)} ${colors[o.color]}<span>До V · ${o.moves} &nbsp; Всего · ${o.total}</span><code>${esc(o.setup||'V уже собрана')}</code></div>`).join('')}</div>
      <small>Ходы до V и до конца сборки без независимых кончиков.</small></details>`:''}`;
    const parts=$('.py-parts'),current=$('[data-pyr-stage][aria-pressed="true"]');
    parts.scrollTop=current.offsetTop;
  }
  function showStage(index,variant,autoplay=false){
    if(!plan||!plan.stages[index])return;
    part=index;
    const stage=plan.stages[index];
    if(variant!=null&&stage.variants[variant])stage.alg=stage.variants[variant];
    // All offered variants have the same physical end state, verified before
    // display. Switching a formula restores the exact start of this stage.
    paintLog();
    const last=index===plan.stages.length-1;
    panel.innerHTML=`<div class="eyebrow">Этап ${part+1} из ${plan.stages.length}</div><h2>${esc(stage.title)}</h2>
      <p>${esc(stage.hint||'')}</p>
      <div class="py-row">${part?action('previous','← Назад'):''}${last?action('finish','К результату',true):action('next','Следующий этап →',true)}</div>
      <p class="py-stage-note" role="status"></p><b>${stage.variants.length>1?'Выберите алгоритм':'Алгоритм'}</b>
      <div class="py-variants">${stage.variants.map((v,i)=>`<button type="button" data-pyr-action="choose" data-pyr-variant="${i}" aria-pressed="${v===stage.alg}">
        <span>${i===0?'Основной':'Вариант '+(i+1)} · ${v.split(' ').length} движ.</span><code>${esc(v)}</code></button>`).join('')}</div>`;
    view?.destroy();
    const progress=(i,total)=>{
      if(!plan||part!==index)return;
      const note=$('.py-stage-note');
      if(!note)return;
      note.textContent=i===total?(last?'Пирамидка собрана.':'Этап завершён. Перейдите к следующему шагу.'):i?'Показ хода '+i+' из '+total:'Нажмите на формулу для показа. Между этапами — пауза.';
    };
    progress(0,1);
    view=ctx.player($('[data-pyr-player]'),{state:starts[part],alg:stage.alg,autoplay,onStep:progress,verifiedEnd:starts[part+1]});
    if(autoplay)$('[data-pyr-player]').scrollIntoView?.({block:'nearest'});
  }
  function camera(){
    if(scanner||n!==3)return;
    cancel();view?.pause();
    scanner=openPyramidCamera(puzzle,{
      signal:events.signal,check:state=>validateInput(puzzle,state),onClose:()=>{scanner=null;},
      onApply:(state,run)=>{painted=state;edit('paint');if(run)solve();}
    });
  }
  function handle(e){
    const t=e.target.closest('button,[data-pyr-cell]');
    if(!t||!editor.contains(t)||t.disabled)return;
    const d=t.dataset;
    if(d.pyrCell!=null)return paint(+d.pyrCell);
    if(d.pyrColor!=null){chosen=+d.pyrColor;updatePressed(all('[data-pyr-color]'),t);return;}
    if(d.pyrBase!=null){base=d.pyrBase;updatePressed(all('[data-pyr-base]'),t);if(solving)update();return;}
    if(d.pyrFace!=null){focus=+d.pyrFace;board();return;}
    if(d.pyrRotate!=null){painted=rotateTriangle(faces[+d.pyrRotate],painted);board();update();return;}
    if(d.pyrStage!=null)return showStage(+d.pyrStage);
    switch(d.pyrAction){
      case 'back':return (ctx.back||ctx.hub)();
      case 'hub':return ctx.hub();
      case 'random':text.value=fresh(puzzle);update();return;
      case 'copy':return ctx.copy(formatPolyAlg(text.value,puzzle));
      case 'copy-plan':return ctx.copy(plan.stages.map(s=>s.alg).join(' '));
      case 'virtual':{
        if(plan&&view?.getState){view.pause();return ctx.virtual('',view.getState());}
        const setup=mode==='scramble'?formatPolyAlg(text.value,puzzle):'';
        return setup?ctx.virtual(setup):ctx.virtual('',origin.slice());
      }
      case 'paint':case 'scramble':return edit(d.pyrAction);
      case 'transfer':case 'restore':return transfer();
      case 'clear':painted.fill(unknown);board();update();return;
      case 'solved':painted=puzzle.solvedState();board();update();return;
      case 'swap':painted=painted.map(v=>v===1?2:v===2?1:v);board();update();return;
      case 'solve':return solve();
      case 'cancel':cancel();status('Расчёт отменён.');return;
      case 'reset':edit(mode);$('.py-input').scrollIntoView?.({block:'nearest'});return;
      case 'choose':return showStage(part,+d.pyrVariant,true);
      case 'previous':return showStage(part-1);
      case 'next':return showStage(part+1);
      case 'finish':return view?.seek(view.total);
      case 'camera':return camera();
    }
  }
  editor.addEventListener('click',handle,flags);
  editor.addEventListener('keydown',e=>{
    if(e.target.matches('[data-pyr-cell]')&&['Enter',' '].includes(e.key)){e.preventDefault();handle(e);}
  },flags);
  text.addEventListener('input',update,flags);
  selector.addEventListener('change',()=>{changeMethod();if(solving)update();},flags);
  function destroy(){
    if(disposed)return;disposed=true;
    cancel();events.abort();scanner?.();view?.destroy();editor.remove();
  }
  edit(mode);
  if(ctx.signal?.aborted)destroy();else ctx.signal?.addEventListener('abort',destroy,flags);
  return destroy;
}
