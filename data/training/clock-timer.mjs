import {uid,createSession,selectSession,summary,resultText,resultValue,time,modes,stages,windows,inspectPenalty,splitParts,parseTime} from './clock-core.mjs';

const metric=n=>(n===3?'Mo':'Ao')+n;
const date=at=>at?new Date(at).toLocaleString('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'Без даты';
const check=(label,key,on)=>`<label class="tc-check"><input type="checkbox" data-time="${key}" ${on?'checked':''}>${label}</label>`;
const mini=(label,value)=>`<div><span>${label}</span><b>${value}</b></div>`;
const actions=r=>['+2','DNF','×'].map(v=>`<button type="button" data-penalty="${v}" ${v==='×'?'aria-label="Удалить результат"':`aria-pressed="${r.penalty===v}"`}>${v}</button>`).join('');
function charts(stats){
  if(!stats.clean.length)return '';
  const count=stats.clean.length,values=stats.clean.slice(-60);
  const lo=Math.min(...values),hi=Math.max(...values);
  const points=values.map((v,i)=>[values.length<2?150:6+288*i/(values.length-1),hi===lo?48:86-78*(v-lo)/(hi-lo)]);
  const amount=Math.min(8,Math.ceil(Math.sqrt(count))),bars=Array(amount).fill(0);
  const from=stats.best,to=stats.clean.reduce((a,b)=>Math.max(a,b),0);
  for(const ms of stats.clean)bars[Math.min(amount-1,Math.floor(amount*(ms-from)/(to-from||1)))]++;
  const peak=Math.max(...bars);
  return `<div class="tc-charts">
    <figure><figcaption>Последние сборки · ${values.length}</figcaption>
      <svg viewBox="0 0 300 94" role="img" aria-label="Время успешных сборок. Чем ниже, тем быстрее.">
      <path d="M5 8H295M5 47H295M5 86H295" stroke="var(--line)"/>
      <polyline stroke="var(--accent)" stroke-width="2" points="${points.map(p=>p.join(',')).join(' ')}"/>
      ${points.map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="2.4" fill="var(--accent)" stroke="none"><title>${time(values[i])}</title></circle>`).join('')}</svg>
      <small>От ${time(lo)} до ${time(hi)} с · ниже быстрее</small></figure>
    <figure><figcaption>Распределение времени</figcaption><div class="tc-bars">${bars.map((n,i)=>{
      const start=time(from+i*(to-from)/amount),end=time(from+(i+1)*(to-from)/amount);
      return `<div title="${start} – ${end} с"><span>${n}</span><i style="height:${n*70/peak}%"></i></div>`;
    }).join('')}</div><small>От ${time(from)} до ${time(to)} с · без DNF</small></figure>
  </div>`;
}
function analysis(stats,results,esc){
  const showParts=['cfop','blind'].map(split=>{
    const names=stages[split],attempts=results.filter(r=>r.split===split&&r.parts.length===names.length&&r.penalty!=='DNF');
    if(!attempts.length)return '';
    const last=attempts.pop();
    return `<h4>${modes[split]}</h4><table><thead><tr><th>Этап</th><th>Последняя</th><th>Ранее в среднем</th></tr></thead><tbody>${names.map((label,i)=>{
      const mean=attempts.length?attempts.reduce((sum,r)=>sum+r.parts[i].ms,0)/attempts.length:null;
      return `<tr><th>${label}</th><td>${time(last.parts[i].ms)}</td><td>${time(mean)}</td></tr>`;
    }).join('')}</tbody></table>`;
  }).join('');
  return `<div class="tc-gridstats">${mini('Сборок',results.length)}${mini('Лучшее',time(stats.best))}${mini('Среднее',time(stats.average))}${mini('DNF',stats.dnf)}</div>
  ${charts(stats)}
  <table><thead><tr><th>Серия</th><th>Текущая</th><th>Лучшая</th></tr></thead>
  <tbody>${windows.map(n=>`<tr><th>${metric(n)}</th><td>${time(stats.windows[n].last)}</td><td>${time(stats.windows[n].best)}</td></tr>`).join('')}</tbody></table>
  <p class="tc-note">Mo3 учитывает три результата. Для Ao исключаем по 5% лучших и худших с округлением вверх. DNF считается худшим.</p>
  ${showParts}
  ${stats.records.length?`<details><summary>Личные рекорды · ${stats.records.length}</summary>${stats.records.slice().reverse().map(r=>`<div class="tc-between"><span>${date(r.at)}</span><b>${resultText(r)}</b></div>`).join('')}</details>`:''}
  <details><summary>Сборки по дням</summary>${[...stats.days].reverse().map(([day,n])=>`<div class="tc-between"><span>${esc(day)}</span><b>${n}</b></div>`).join('')}</details>`;
}
// The user's physical timer is independent of 3D playback and lesson drills.
export function setupTimer(root,{signal,esc,toast},state,api){
  const win=root.ownerDocument.defaultView,doc=root.ownerDocument;
  const $=s=>root.querySelector(s),field=key=>$(`[data-time="${key}"]`);
  const panel=$('.tc-clock'),log=$('.tc-log'),settings=$('.tc-timer-options');
  const current=()=>state.sessions.find(s=>s.id===state.activeId);
  let mode='idle',held=null,born=0,inspection=null,marks=[],penalty='',raf=0,undo=null,limit=20;
  const options=(rows,value)=>rows.map(([key,label])=>`<option value="${esc(String(key))}" ${value===key?'selected':''}>${esc(label)}</option>`).join('');
  function menus(){
    const choices=state.sessions.map(s=>[s.id,`${s.name} · ${s.kind==='cube'?'':s.kind==='pyramid'?'Пир. ':'Дод. '}${s.size}×${s.size}`]);
    $('.tc-session').innerHTML=`<span>Сессия</span><select data-time="session">${options(choices,state.activeId)}</select>`;
    settings.innerHTML=`<summary>Настроить таймер и сессии</summary>
      <div class="tc-row">
        <label><span>Удержание</span><select data-time="hold">${options([0,200,300,500,700,1000].map(v=>[v,v?v+' мс':'Без задержки']),state.hold)}</select></label>
        ${check('Инспекция 15 с','inspection',state.inspection)}
        ${check('Скрывать время при сборке','hidden',state.hidden)}
        ${state.kind==='cube'&&state.size<=3?check('Случайное состояние','randomState',state.randomState):''}
      </div>
      <form class="tc-row" data-session-form><label><span>Новая сессия для этой головоломки</span><input maxlength="60" placeholder="Например, одной рукой" name="title"></label><button>Создать</button></form>
      <p class="tc-note">Смена головоломки переключает сессию. Для этапов нажимайте «Этап» или Enter. Пробел останавливает всю сборку. Esc отменяет попытку.</p>`;
    $('.tc-split').innerHTML=`<span>Режим</span><select data-time="split">${options(Object.entries(modes).filter(([id])=>id!=='cfop'||state.kind==='cube'&&state.size===3),state.split)}</select>`;
  }
  panel.innerHTML=`<div class="tc-between tc-head"><b data-label></b><button type="button" data-focus>На весь экран</button></div>
    <button class="tc-dial" type="button" aria-label="Удерживайте и отпустите для старта. Нажмите для остановки."><strong data-clock></strong><span data-hint></span></button>
    <div class="tc-center" data-running hidden><button type="button" class="tc-main" data-lap>Этап</button><button type="button" data-cancel>Отменить</button></div>
    <div data-marks class="tc-marks"></div>
    <div data-idle><div class="tc-gridstats" data-basic></div><div class="tc-center tc-edits"></div>
    <form class="tc-center" data-manual hidden><input name="time" type="text" inputmode="decimal" aria-label="Время вручную" placeholder="12,345 или 1:02,35" maxlength="14"><button class="tc-main">Записать</button></form>
    <div class="tc-note" data-clock-status role="status"></div></div>`;
  const dial=$('.tc-dial'),digits=$('[data-clock]'),hint=$('[data-hint]'),lap=$('[data-lap]'),status=$('[data-clock-status]');
  const mobile=win.matchMedia('(pointer:coarse)').matches;
  const save=()=>api.save();
  function draw(){
    const attempts=current().results,last=attempts.at(-1),stats=summary(attempts);
    const open=log.querySelector('details.tc-analysis')?.open;
    $('[data-basic]').innerHTML=mini('Сборок',attempts.length)+mini('PB',time(stats.best))+mini('Ao5',time(stats.windows[5].last))+mini('Ao12',time(stats.windows[12].last));
    $('[data-label]').textContent=current().name+' · '+state.size+'×'+state.size;
    $('.tc-edits').innerHTML=`${last?`<span data-index="${attempts.length-1}" class="tc-row">${actions(last)}</span>`:''}
      ${undo?'<button type="button" data-undo>Вернуть</button>':''}<button type="button" data-manual-toggle>Ввести время</button>`;
    log.innerHTML=`<details class="tc-analysis" ${open?'open':''}><summary>Статистика сессии</summary>${analysis(stats,attempts,esc)}</details>
      <div class="tc-between tc-log-header"><h3>История</h3><span>${attempts.length}</span></div>
      ${!attempts.length?'<p class="tc-note">Здесь появятся результаты и скрамблы этой сессии.</p>':''}
      <div class="tc-history">${attempts.slice(-limit).reverse().map((r,index)=>{
        const i=attempts.length-index-1;
        return `<article class="tc-attempt" data-index="${i}">
          <div class="tc-between"><div><strong>${resultText(r)}</strong><small>№ ${i+1} · ${date(r.at)}</small></div>
          <div class="tc-row">${actions(r)}</div></div>
          <details><summary>${r.parts.length?'Этапы и скрамбл':'Скрамбл'}</summary>
          ${r.parts.map(part=>`<div class="tc-between"><span>${esc(part.label)}</span><b>${time(part.ms)}</b></div>`).join('')}
          <p class="tc-formula">${esc(r.scramble||'Нет записи')}</p>
          ${r.scramble?'<button type="button" data-repeat>Повторить скрамбл</button>':''}</details></article>`;
      }).join('')}</div>${attempts.length>limit?'<button type="button" data-more>Показать ещё</button>':''}`;
    $('[data-marks]').innerHTML=(last?.parts||[]).map(p=>mini(esc(p.label),time(p.ms))).join('');
    digits.textContent=last?resultText(last):'0.000';
    panel.classList.toggle('tc-long',digits.textContent.length>=8);
    idleHint();
  }
  function idleHint(){
    hint.textContent=`Удерживайте ${mobile?'палец':'пробел'}${state.hold?' '+state.hold+' мс':''}. Отпустите для ${state.inspection?'инспекции':'старта'}.`;
  }
  function changed(){
    undo=null;limit=20;status.textContent='';marks=[];
    menus();draw();save();
  }
  root.addEventListener('change',e=>{
    if(mode!=='idle')return;
    const k=e.target.dataset.time;if(!k)return;
    const f=field(k);
    if(k==='session'){
      state.activeId=f.value;selectSession(state,current());
      changed();api.onSpec();return;
    }
    state[k]=k==='hold'?+f.value:k==='split'?f.value:f.checked;
    idleHint();save();if(k==='randomState')api.next();
  },{signal});
  settings.addEventListener('submit',e=>{
    e.preventDefault();if(mode!=='idle')return;
    const name=e.target.elements.title.value.trim()||'Сессия '+(state.sessions.length+1);
    const s=createSession(state,name);state.sessions.push(s);state.activeId=s.id;changed();
    settings.open=false;
  },{signal});
  const focus=value=>{
    // Older Android WebViews contain fixed-position children inside inline-size containers.
    root.closest('.tr-page')?.classList.toggle('tc-expanded',value);
    root.classList.toggle('tc-focus',value);
    $('[data-focus]').textContent=value?'Свернуть':'На весь экран';
    $('[data-focus]').setAttribute('aria-pressed',String(value));
  };
  root.addEventListener('click',e=>{
    const btn=e.target.closest('button');if(!btn)return;
    if(btn.hasAttribute('data-focus')){focus(!root.classList.contains('tc-focus'));return;}
    if(btn.hasAttribute('data-cancel')){reset();return;}
    if(btn.hasAttribute('data-lap')){mark();return;}
    if(mode!=='idle')return;
    const list=current().results,idx=Number(btn.closest('[data-index]')?.dataset.index),r=list[idx];
    if(r&&btn.hasAttribute('data-penalty')){
      const op=btn.dataset.penalty;
      if(op==='×'){undo={index:idx,value:r};list.splice(idx,1);status.textContent='Сборка удалена. Её можно вернуть.';}
      else{r.penalty=r.penalty===op?'':op;status.textContent=r.penalty?'Отмечено '+r.penalty:'Штраф снят';}
      save();draw();
    }else if(btn.hasAttribute('data-undo')&&undo){
      list.splice(undo.index,0,undo.value);undo=null;status.textContent='Результат восстановлен';save();draw();
    }else if(btn.hasAttribute('data-more')){limit+=30;draw();}
    else if(r&&btn.hasAttribute('data-repeat'))api.repeat(r.scramble);
    else if(btn.hasAttribute('data-manual-toggle')){
      const form=$('[data-manual]');form.hidden=!form.hidden;if(!form.hidden)form.elements.time.focus();
    }
  },{signal});
  $('[data-manual]').onsubmit=e=>{
    e.preventDefault();if(mode!=='idle'||!api.ready())return;
    try{const ms=parseTime(e.target.elements.time.value);e.target.reset();e.target.hidden=true;add(ms,true);reset();}catch(err){toast(err.message);}
  };
  function add(ms,manual=false){
    const session=current(),split=manual?'off':state.split;
    const r={id:uid(),ms,at:Date.now(),scramble:api.text(),penalty:manual?'':penalty,kind:state.kind,puzzle:state.size,
      split,parts:splitParts(split,marks,ms),manual};
    const best=Number.isFinite(resultValue(r))&&session.results.every(old=>resultValue(old)>resultValue(r));
    session.results.push(r);save();
    status.textContent=[best?'Личный рекорд!':'',split!=='off'&&!r.parts.length?'Не все этапы отмечены. Сохранено общее время.':''].filter(Boolean).join(' ');
    undo=null;api.next();
  }
  function setMode(next){
    const was=mode!=='idle';
    mode=next;dial.dataset.state=mode;
    const busy=mode!=='idle';
    if(busy!==was){
      root.classList.toggle('tc-busy',busy);
      $('[data-idle]').hidden=busy;$('[data-running]').hidden=!busy;
      for(const node of root.querySelectorAll('.tc-toolbar,.tc-log,.tc-timer-options,.tc-source'))node.inert=busy;
      if(busy){status.textContent='';api.pause();$('[data-marks]').innerHTML='';$('[data-manual]').hidden=true;}
    }
    lap.hidden=mode!=='running'||!stages[state.split].length;
  }
  const elapsed=()=>Math.max(1,Math.round(win.performance.now()-born));
  function mark(){
    if(mode!=='running'||!stages[state.split].length)return;
    if(marks.length>=stages[state.split].length-1){stop();return;}
    marks.push(elapsed());const prev=marks.at(-2)||0;
    $('[data-marks]').insertAdjacentHTML('beforeend',mini(stages[state.split][marks.length-1],time(marks.at(-1)-prev)));
    stageHint();
  }
  function stageHint(){
    const currentStage=stages[state.split][marks.length];
    hint.textContent=currentStage?currentStage+(mobile?' · отметьте завершение этапа':' · Enter отмечает этап'):(mobile?'Коснитесь времени для остановки':'Нажмите пробел для остановки');
    lap.textContent=currentStage?'Завершить '+currentStage:'Этап';
  }
  function stop(){
    if(mode!=='running')return;
    add(elapsed());reset();
  }
  function tick(){
    if(signal.aborted||mode==='idle')return;
    const now=win.performance.now();
    if(mode==='holding'&&now-born>=state.hold){
      setMode('ready');hint.textContent=state.inspection&&inspection==null?'Отпустите для инспекции':'Готово. Отпустите для старта.';
    }
    if(mode==='running')digits.textContent=state.hidden?'•••':time(elapsed());
    else if(inspection!=null)digits.textContent=inspectPenalty(now-inspection)||String(Math.max(0,Math.ceil(15-(now-inspection)/1000)));
    panel.classList.toggle('tc-long',digits.textContent.length>=8);
    raf=win.requestAnimationFrame(tick);
  }
  function reset(){
    win.cancelAnimationFrame(raf);held=null;inspection=null;penalty='';marks=[];setMode('idle');draw();
  }
  function press(key){
    if(mode==='running'){stop();return;}
    if(held!=null||!api.ready())return;
    held=key;born=win.performance.now();setMode('holding');digits.textContent='0.000';hint.textContent='Удерживайте…';
    win.cancelAnimationFrame(raf);tick();
  }
  function inspectHint(){
    setMode('inspection');hint.textContent='Удерживайте и отпустите для старта';
  }
  function release(key){
    if(held!==key)return;
    held=null;const now=win.performance.now();
    if(now-born<state.hold){if(inspection==null)reset();else inspectHint();return;}
    if(inspection==null&&state.inspection){inspection=now;inspectHint();return;}
    penalty=inspection!=null?inspectPenalty(now-inspection):'';
    born=now;setMode('running');stageHint();
  }
  dial.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    e.preventDefault();dial.setPointerCapture(e.pointerId);press(e.pointerId);
  };
  dial.onpointerup=e=>release(e.pointerId);
  dial.onpointercancel=dial.onlostpointercapture=e=>{if(held===e.pointerId)reset();};
  dial.oncontextmenu=e=>e.preventDefault();
  const keydown=e=>{
    if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||doc.querySelector('dialog[open]'))return;
    if(e.key==='Escape'&&(mode!=='idle'||root.classList.contains('tc-focus'))){
      e.preventDefault();e.stopPropagation();
      if(mode==='idle')focus(false);else reset();return;
    }
    if(e.target.closest?.('input,textarea,select,[contenteditable=true]'))return;
    if(e.code==='Space'){e.preventDefault();if(!e.repeat)press('keyboard');}
    if(e.key==='Enter'&&(mode==='running'||e.target===dial)){
      e.preventDefault();if(!e.repeat){if(mode==='running'&&stages[state.split].length)mark();else press('enter');}
    }
  };
  win.addEventListener('keydown',keydown,{signal,capture:true});
  win.addEventListener('keyup',e=>{if(e.code==='Space')release('keyboard');if(e.key==='Enter')release('enter');},{signal});
  const lost=()=>{if(mode!=='idle')reset();};
  win.addEventListener('blur',lost,{signal});
  win.addEventListener('rg2:pause',lost,{signal});
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)lost();},{signal});
  signal.addEventListener('abort',()=>{win.cancelAnimationFrame(raf);focus(false);},{once:true});
  menus();draw();
  return {changed};
}
