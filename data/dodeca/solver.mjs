import {createPolyPuzzle,parsePolyAlg,isPolySolved} from '../puzzles/poly-core.mjs';
import {POLY_PALETTE} from '../puzzles/poly-renderer.mjs';
import {mountPlayer} from './player.mjs';
import {lessonsFor} from './lessons.mjs';
import {pageLength,scramble,readPosition,solveRequest} from './solver-engine.mjs';

const names={2:'Киломинкс',3:'Мегаминкс',4:'Мастер-киломинкс',5:'Гигаминкс'};
const button=(id,label,primary=false)=>`<button type="button" data-dds="${id}" class="${primary?'dds-primary':''}">${label}</button>`;
function explain(step,n){
  if(step.tip)return step.tip;
  if(step.stage==='FRAME')return 'Поверните всю головоломку в рабочее положение. Не сдвигайте слои относительно друг друга.';
  if(step.stage.startsWith('ORBIT_'))return step.title.includes('Рёбра')
    ?'Следите за деталями на одинаковом расстоянии от конца ребра. Углы и ранее собранные группы должны вернуться на место.'
    :'Сравните детали одного кольца на соседних гранях. В конце проверьте цвет кольца и сохранность углов.';
  const group=n===2?'углы':n%2?'углы и средние части рёбер':'основные углы';
  return `Сравните ${group}${step.faces.length?' на гранях '+step.faces.join(', '):''}. Удерживайте исходный хват. Ранее собранные детали могут сместиться внутри связки, но к концу этапа вернутся на место.`;
}
const glyph=(id,i)=>`<span class="dds-letter"><i style="background:${POLY_PALETTE[i]}"></i>${id}</span>`;
export function mountSolver(host,ctx){
  const n=Number(ctx.size),puzzle=createPolyPuzzle('dodecahedron',n),controller=new AbortController();
  const el=host.ownerDocument.createElement('section'),esc=ctx.esc||((s)=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'));
  const $=s=>el.querySelector(s),field=id=>$(`[data-dds="${id}"]`);
  let base=null,origin=puzzle.solvedState(),history=[],cursor=0,offset=0,player=null,disposed=false,active=null,worker=null,serial=0;
  let setup='',solving=false,lastPage=origin;
  const depth=puzzle.axes[0].layerCount;
  el.className='dd-solver';
  el.innerHTML=`<div class="dds-row dds-nav">${ctx.openSize?button('back','← Другой размер'):''}${ctx.onCourse?button('course','К урокам →'):''}</div>
    <div><span class="eyebrow">Додекаэдры · Решатель</span><h1>${names[n]||'Додекаэдр'} ${n}×${n}</h1></div>
    <section class="dds-card dds-editor">
      <label data-dds="label" for="dds-input">Как перемешана головоломка?</label>
      <textarea data-dds="scramble" id="dds-input" rows="2" spellcheck="false" autocapitalize="off" autocomplete="off" maxlength="16000" placeholder="Например, A B A' B'"></textarea>
      <div class="dds-row">${button('random','Перемешать')+button('copy','Копировать')+button('clear','Сбросить')}</div>
      <details class="dds-keys"><summary>Ввести повороты кнопками</summary>
        <p>Выберите направление и нажмите на грань. Цвет соответствует исходной собранной позиции.</p>
        <div class="dds-row"><select aria-label="Направление" data-dds="suffix">
          <option value="">72° по часовой</option><option value="'">72° против часовой</option>
          <option value="2">144° по часовой</option><option value="2'">144° против часовой</option></select>
          ${depth>1?`<select aria-label="Слои" data-dds="layer"><option value="1">Внешний слой</option>${Array.from({length:depth-1},(_,i)=>`<option value="${i+2}">Слой ${i+2}</option><option value="w${i+2}">Слои 1–${i+2}</option>`).join('')}</select>`:''}</div>
        <div class="dds-faces">${puzzle.axes.map(({id},i)=>button('face-'+id,glyph(id,i))).join('')}</div>${button('undo','Убрать последний ход')}
      </details>
      <p>Обозначения TwistForge · A–L. Смотрите прямо на выбранную грань. A — по часовой стрелке, A′ — против, A2 — два шага.${depth>1?' 2A — второй слой, Aw — два слоя вместе.':''}</p>
      <div class="dds-row"><label for="dds-mode">Способ</label>
        <select id="dds-mode" data-dds="mode"><option value="auto">Авто · связка или группы</option><option value="groups">По группам деталей</option><option value="reverse">Обратить скрамбл</option></select>
        ${button('solve','Проверить и решить',true)}
      </div>
    </section>
    <div class="dds-row dds-info"><p role="status" aria-live="polite" data-dds="status"></p>${button('cancel','Остановить расчёт')}</div>
    <div class="dds-layout">
      <div class="dds-card dds-preview"><div data-dds="player"></div>
        <div class="dds-row">${ctx.openVirtual?button('virtual','На виртуальной модели'):''}${button('edit','Изменить позицию')}</div>
      </div>
      <div class="dds-card dds-side">
        <div data-dds="intro">
          <h2>Порядок работы</h2>
          <p>Введите скрамбл из собранного положения или нажмите «Перемешать». В режиме «Авто» решатель сравнит позицию с упражнениями и поищет короткую связку.</p>
          <p>${n===2?'Для сложной позиции собирайте углы группами. Чёрные вставки не участвуют в проверке.':n===3?'Для сложной позиции решатель последовательно ставит группы деталей. После каждой связки проверьте отмеченные грани.':'Для сложной позиции сначала собирается основа, затем группы рёбер и центров. На больших размерах это может занять несколько минут.'}</p>
          <div class="dds-guide">${puzzle.axes.map(({id},i)=>glyph(id,i)).join('')}</div>
        </div>
        <div data-dds="plan" hidden></div>
      </div>
    </div>
    <details class="dds-card dds-history" hidden><summary></summary><div data-dds="history"></div></details>`;
  host.replaceChildren(el);
  const input=field('scramble'),mode=field('mode'),panel=field('plan');
  function report(message,error=false){
    field('status').textContent=message;
    field('status').classList.toggle('dds-error',error);
  }
  function controls(){
    field('cancel').hidden=!active;
    for(const node of el.querySelectorAll('.dds-editor button,.dds-editor textarea,.dds-editor select,.dds-side button,.dds-history button'))node.disabled=!!active;
    field('edit').hidden=!solving;
    field('intro').hidden=solving;
    $('.dds-editor').hidden=solving;
    panel.hidden=!solving;
    mode.querySelector('[value="reverse"]').disabled=!!base;
    if(base&&mode.value==='reverse')mode.value='auto';
    field('label').textContent=base?'Позиция с виртуальной модели · добавьте ходы при необходимости':'Как перемешана головоломка?';
    if(field('virtual'))field('virtual').disabled=!!active;
  }
  function cancel(){
    worker?.terminate();worker=null;
    active?.reject(new DOMException('Поиск отменён','AbortError'));active=null;
    if(!disposed)controls();
  }
  function run(request,onValue){
    const id=++serial;
    return new Promise((resolve,reject)=>{
      active={id,reject};controls();
      const finish=err=>{
        if(active?.id!==id)return;
        active=null;controls();
        if(err)reject(err);else resolve();
      };
      function accept(data){
        if(active?.id!==id||data.id!==id)return;
        if(data.error)return finish(Error(data.error));
        if(data.complete)return finish();
        if(data.progress)report((request.action==='all'?'Этапов найдено: '+history.length+' · ':'')+data.progress);
        if(data.value)onValue(data.value);
      }
      const payload={size:n,...request};
      async function local(){
        payload.shortOnly=n>5;
        try{
          for await(const value of solveRequest(payload,progress=>accept({id,progress}))){
            if(active?.id!==id)return;
            accept({id,value});await new Promise(r=>setTimeout(r,0));
          }
          finish();
        }catch(e){finish(e);}
      }
      function fallback(){
        worker?.terminate();worker=null;
        if(active?.id===id)local();
      }
      try{
        worker??=new Worker(new URL('./solver-worker.mjs',import.meta.url),{type:'module'});
        worker.onmessage=({data})=>accept(data);
        worker.onerror=e=>{e.preventDefault();fallback();};
        worker.postMessage({id,request:payload});
      }catch{fallback();}
    });
  }
  function show(state,moves=[],end){
    if(player&&lastPage===state&&!moves.length&&!player.length)return;
    player?.dispose();
    lastPage=state;
    player=mountPlayer(field('player'),{size:n,state,alg:moves,verifiedEnd:end,signal:controller.signal});
  }
  async function prepare(preview=true){
    const raw=input.value.trim();
    if(!base&&!raw)throw Error('Введите скрамбл или нажмите «Перемешать».');
    report('Проверяю позицию…');
    await run({action:'prepare',setup:raw,base},data=>{
      setup=data.setup;origin=data.state;
      input.value=setup;
    });
    const solved=isPolySolved(origin,puzzle);
    if(preview||solved||!player||n>=6)show(origin);
    report(solved?'Головоломка уже собрана.':'Позиция загружена. Проверьте цвета на модели.');
  }
  function positionBefore(index){return index?history[index-1].end:origin;}
  function summary(){
    const details=$('.dds-history');
    details.hidden=!history.length;
    const total=history.reduce((s,h)=>s+h.moves.length,0);
    details.querySelector('summary').textContent=`Этапы · ${history.length}   /   Ходы · ${total}`;
    field('history').innerHTML=`<div class="dds-row">${button('copy-all',history.at(-1)?.done?'Скопировать решение':'Скопировать найденные этапы')}</div>`+
      history.map((h,i)=>`<button type="button" data-dds="stage-${i}" aria-pressed="${cursor===i}"><strong>${i+1} · ${esc(h.title)}</strong><span>${h.moves.length}</span></button>`).join('');
  }
  function renderStage(){
    const step=history[cursor];
    summary();
    if(!step){panel.innerHTML='<h2>Подбор связки</h2><p>Проверяю позицию по цветам деталей.</p>';return;}
    const end=Math.min(step.moves.length,offset+pageLength);
    const final=cursor===history.length-1,faces=step.faces.map(face=>glyph(face,puzzle.axes.findIndex(a=>a.id===face))).join('');
    panel.innerHTML=`<div class="dds-row"><span class="eyebrow">Этап ${cursor+1}</span><span class="dds-badge">${step.done?'До сборки':'По группам'} · ${step.moves.length}</span></div>
      <h2>${esc(step.title)}</h2>
      ${faces?`<div class="dds-row">${faces}</div>`:''}
      <p>${esc(explain(step,n))}</p>
      ${step.fixed?`<p>После этапа закреплено наклеек: <strong>${step.fixed}</strong>. Проверяйте результат после всех ходов этапа.</p>`:''}
      ${step.moves.length>pageLength?`<div class="dds-row">${offset?button('prev-page','←') : ''}<b>Ходы ${offset+1}–${end} из ${step.moves.length}</b>${end<step.moves.length?button('next-page','→'):''}</div>`:''}
      <div class="dds-formula">${esc(step.moves.slice(offset,end).join(' '))}</div>
      <div class="dds-row">${button('play','Показать ходы',true)}${button('copy-part','Копировать этап')}</div>
      <div class="dds-row">${cursor?button('previous','← Этап'):''}
      ${final&&step.done?button('finish','Проверить сборку',true):button('next',final?'Выполнить этап и найти следующий':'Следующий этап →')}
      ${!history.at(-1).done?button('all','Рассчитать до конца'):''}</div>`;
    controls();
  }
  async function stage(index,page=0){
    const step=history[index];
    if(!step)return;
    let state=positionBefore(index);
    if(page){
      report('Восстанавливаю позицию…');
      await run({action:'preview',state,moves:step.moves.slice(0,page)},data=>{state=data.state;});
    }
    cursor=index;offset=page;
    const moves=step.moves.slice(offset,offset+pageLength);
    show(state,moves,offset+moves.length===step.moves.length?step.end:undefined);
    renderStage();
    report(history.at(-1).done?'Решение проверено · все 12 граней собираются.':'Этап проверен. Выполните связку или запросите продолжение.');
  }
  async function calculate(all=false){
    solving=true;
    controls();
    if(!history.length)renderStage();
    const before=history.length;
    const exercises=before||mode.value!=='auto'?[]:lessonsFor(n).map(({setup,alg,tip,title})=>({setup,alg,tip,title}));
    report('Подбираю ходы…');
    try{
      await run({state:positionBefore(before),mode:before?'groups':mode.value,setup,exercises,action:all?'all':'solve'},step=>{
        history.push(step);
        if(all)report('Проверено этапов: '+history.length+' · '+step.title);
      });
      if(history.length>before)await stage(before);
      else if(!history.length)edit();
    }catch(error){
      if(disposed)return;
      if(history.length>before)await stage(before);
      if(!history.length)edit();
      if(error.name==='AbortError')report('Расчёт остановлен. Все проверенные этапы сохранены.');
      else throw error;
    }
  }
  function edit(){
    solving=false;history=[];cursor=offset=0;
    show(origin);summary();controls();report('');
  }
  async function solve(){
    await prepare(false);
    if(isPolySolved(origin,puzzle))return;
    await calculate();
  }
  function finish(){
    const last=history.at(-1);
    if(!last||!isPolySolved(last.end,puzzle))throw Error('Остались несобранные группы.');
    cursor=history.length;
    summary();
    show(last.end);
    report('Все 12 граней одноцветны. Сборка завершена.');
    panel.innerHTML=`<span class="eyebrow">Проверка пройдена</span><h2>Головоломка собрана</h2>
      <p>Этапов: ${history.length}. Ходов: ${history.reduce((s,h)=>s+h.moves.length,0)}.</p>
      <div class="dds-row">${button('stage-0','Повторить с начала',true)+button('copy-all','Скопировать решение')+button('edit','Новая позиция')}</div>`;
  }
  async function click(id){
    if(id==='back')return ctx.openSize(0);
    if(id==='course')return ctx.onCourse(n);
    if(id==='cancel'){cancel();report('Расчёт остановлен.');return;}
    if(active)return;
    if(id.startsWith('stage-'))return stage(Number(id.slice(6)));
    if(id.startsWith('face-')||id==='undo'){
      const seq=parsePolyAlg(input.value,puzzle).map(m=>m.token);
      if(id==='undo')seq.pop();
      else{
        const layer=field('layer')?.value||'1',w=layer.startsWith('w'),k=w?layer.slice(1):layer;
        seq.push((k==='1'||w&&k==='2'?'':k)+id.slice(5)+(w?'w':'')+field('suffix').value);
      }
      input.value=seq.join(' ');
      if(!input.value&&!base){origin=puzzle.solvedState();show(origin);report('Головоломка собрана.');return;}
      return prepare();
    }
    switch(id){
      case 'random':base=null;input.value=scramble(puzzle);return prepare();
      case 'clear':base=null;origin=puzzle.solvedState();input.value=setup='';edit();return;
      case 'solve':return solve();
      case 'play':if(player.index>=player.length)player.seek(0);return player.play();
      case 'virtual':return ctx.openVirtual(n,'',player?.getState()||lastPage);
      case 'next':return cursor+1<history.length?stage(cursor+1):calculate();
      case 'all':return calculate(true);
      case 'previous':return stage(cursor-1);
      case 'prev-page':return stage(cursor,offset-pageLength);
      case 'next-page':return stage(cursor,offset+pageLength);
      case 'finish':return finish();
      case 'edit':return edit();
      case 'copy':return input.value.trim()?ctx.copy(input.value.trim()):report('Сначала введите ходы.');
      case 'copy-part':return ctx.copy(history[cursor].moves.join(' '));
      case 'copy-all':return ctx.copy(history.map(h=>h.moves.join(' ')).join(' '));
    }
  }
  function fail(err){
    if(!disposed&&err.name!=='AbortError')report(err.message||'Не удалось построить решение.',true);
  }
  function dispose(){
    if(disposed)return;
    disposed=true;cancel();controller.abort();player?.dispose();el.remove();
  }
  if(ctx.signal?.aborted){dispose();return dispose;}
  ctx.signal?.addEventListener('abort',dispose,{once:true,signal:controller.signal});
  el.addEventListener('click',e=>{
    const target=e.target.closest('button[data-dds]');
    if(target&&el.contains(target))click(target.dataset.dds).catch(fail);
  },{signal:controller.signal});
  input.addEventListener('input',()=>report('Нажмите «Проверить и решить», чтобы применить новые ходы.'),{signal:controller.signal});
  input.addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();if(!active)solve().catch(fail);}},{signal:controller.signal});
  controls();
  try{
    if(ctx.state)base=origin=readPosition(puzzle,ctx.state);
    else if(ctx.setup)input.value=String(ctx.setup);
    if(base||input.value)solve().catch(fail);else show(origin);
  }catch(error){show(origin);fail(error);}
  return dispose;
}
