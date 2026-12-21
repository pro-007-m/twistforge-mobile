import {analyzeBlind,beforeStep,randomScramble,replayMemo,memoRecipe} from './blind-engine.mjs';
import {escape as esc,button,option,letterMap,positionCard,guide,imageFor} from './blind-course.mjs';
import {names} from './art.mjs';

const tabs=['Азбука','Запоминание','Проверка','Исполнение'];
const main=(id,label,attrs='')=>button(id,label,'data-main '+attrs);
const pressed=on=>'aria-pressed="'+on+'"';
const disabled=on=>on?'disabled':'';
const example=n=>n===2?"u l' b":n===3?"R L U B' L' u' b":"R L U B' L' u' b 3U 2L' "+(n-1)+"R";
const moves=alg=>alg?alg.split(' ').length:0;

export function mountBlind(host,ctx){
  const n=Number(ctx.size),doc=host.ownerDocument,win=doc.defaultView;
  const root=doc.createElement('section');
  root.className='pbl';
  host.replaceChildren(root);
  const $=selector=>root.querySelector(selector);
  const historyKey='twistforge.pyramid.blind.v1.'+n;
  let plan,source,bufferMap={},reverse=false,tab=0,group=0,selected=0,home=false,zoom=false;
  let step=0,whole=false,custom='',only,answers={},report,view,spoken,disposed=false;
  let stories={},words=true,error='',history=[],saveHistory=false,showOrbit=false;
  const block=()=>plan.blocks[group];
  const letters=()=>block().labels;
  const stateForGroup=()=>beforeStep(plan,block().start);
  const speech=win.speechSynthesis;
  try{
    const previous=JSON.parse(win.localStorage.getItem(historyKey));
    if(Array.isArray(previous?.history))history=previous.history.slice(0,12);
    saveHistory=previous?.enabled===true;
  }catch{}
  function persist(){
    try{win.localStorage.setItem(historyKey,JSON.stringify({enabled:saveHistory,history}));}
    catch{ctx.toast?.('История доступна только до выхода из раздела.');}
  }
  function stop(){
    if(spoken){speech.cancel();spoken=null;}
    view?.destroy();view=null;
  }
  function destroy(){
    if(disposed)return;
    disposed=true;stop();root.remove();
    ctx.signal?.removeEventListener('abort',destroy);
  }
  function selectGroup(index){
    group=index;selected=block().buffer??0;step=block().start;
    whole=false;custom='';showOrbit=false;
  }
  function load(next,{buffers=bufferMap,direction=reverse,keep=false}={}){
    try{
      const data=analyzeBlind(n,next,{buffers,reverse:direction,signal:ctx.signal});
      plan=data;source=next;bufferMap=buffers;reverse=direction;
      stories={};answers={};report=null;error='';only=null;
      selectGroup(keep?group:0);
      if(!keep){tab=0;home=false;}
    }catch(e){error=e.message;}
    render();
  }
  function controls(){
    const value=typeof source==='string'?source:'';
    return `<div class="pbl-row pbl-balance">
      <button type="button" class="back-link" data-pbl="hub">← К урокам ${n}×${n}</button>
      ${button('shuffle','Новый скрамбл')}</div>
      <div class="eyebrow">Pyraminx ${n}×${n}</div><h1>Сборка вслепую</h1>
      <details class="pbl-box" ${error?'open':''}>
        <summary>${typeof source==='string'?'Скрамбл':'Позиция с модели'} · настройки и история</summary>
        <label>Скрамбл<textarea rows="2" data-pbl-input spellcheck="false" autocapitalize="off" placeholder="${example(n)}">${esc(value)}</textarea></label>
        <p>${n===2?'Строчная буква поворачивает только кончик.':'U, L, R, B поворачивают два слоя, u, l, r, b — кончики. Штрих меняет направление.'}
          ${n>3?'Цифра перед буквой указывает глубину одного слоя. Например, 3R поворачивает третий слой от R.':''}</p>
        <div class="pbl-row">${main('apply','Разобрать')}${button('example','Учебный пример')}
          ${value?button('copy','Копировать скрамбл'):''}${plan?button('virtual','На виртуальную пирамидку'):''}</div>
        <label class="pbl-check"><input type="checkbox" data-pbl-history ${saveHistory?'checked':''}> Хранить на устройстве до 12 проверок этого размера</label>
        ${history.length?`<div class="pbl-history">${history.map((h,i)=>`<div>${esc(h.when)} · ${esc(h.title)} · ${esc(h.score)} ${button('recall','Повторить','data-i="'+i+'"')}</div>`).join('')}${button('clear','Очистить историю проверок')}</div>`:''}
        ${error?`<p role="alert">${esc(error)}</p>`:''}
      </details>`;
  }
  function chooser(){
    return `<div class="pbl-row pbl-groups">
      <label>Группа <select data-pbl-group>${plan.blocks.map((b,i)=>option(i,(i+1)+' · '+b.title,i===group)).join('')}</select></label>
      <div class="pbl-row">${button('prev','←','aria-label="Предыдущая группа" '+disabled(!group))}
      ${button('next','→','aria-label="Следующая группа" '+disabled(group===plan.blocks.length-1))}</div></div>`;
  }
  function alphabetPanel(){
    const b=block(),s=stateForGroup();
    return `<div class="pbl-grid">
      <div class="pbl-box">
        <div class="pbl-row">${button('current','На этапе',pressed(!home))}${button('home','В сборке',pressed(home))}
          ${button('zoom',zoom?'Уменьшить':'Увеличить',pressed(zoom))}</div>
        ${letterMap(plan,b,home?plan.goal:s,selected,zoom)}
        <p>${b.buffer!==null?'Розовое кольцо отмечает буфер. ':''}${letters()[0].axis?'Первая буква пары означает ↻, вторая ↺. ':''}Выберите букву под схемой или на ней.</p>
        <div class="pbl-row pbl-letters">${letters().map((l,i)=>button('select',l.letter+(l.axis?' · '+l.name:''),'data-i="'+i+'" '+pressed(i===selected))).join('')}</div>
        ${positionCard(plan,b,s,selected)}
        ${b.buffer===null?'':`<div class="pbl-row">
          ${button('buffer',selected===b.buffer?'Буфер · '+letters()[selected].letter:'Сделать буфером '+letters()[selected].letter,disabled(selected===b.buffer))}
          <label>Запись пар <select data-pbl-direction>${option(0,'Буфер → 1 → 2',!reverse)}${option(1,'Буфер ← 1 ← 2',reverse)}</select></label>
        </div>`}</div>
      <div class="pbl-box">
        <h2>${b.title}</h2>
        <p><b>Хват</b> · ${names[plan.colors[3]]} спереди, ${names[plan.colors[0]]} снизу. Вершина U вверху, L слева, R справа, B сзади.</p>
        ${guide(plan,b)}
        <div class="pbl-row">${main('memo','Запомнить группу')}${button('practice','Подобрать формулу')}</div>
      </div></div>`;
  }
  function memo(){
    const b=block();
    return `<div class="pbl-grid"><div class="pbl-box">
      <h2>${b.title}</h2>
      <p>Посмотрите на выделенные детали в начале этапа. Составьте запись самостоятельно и сверьте её с последовательностью справа или ниже.</p>
      <div data-pbl-view></div>
      <p class="pbl-focus" role="status">Нажмите на наклейку, чтобы узнать букву позиции.</p></div>
      <div class="pbl-box">
        <div class="pbl-row pbl-balance"><h2>Запись</h2>${button('words','Слова',pressed(words))}</div>
        ${b.steps.length?`<div class="pbl-sequence">${b.steps.map(s=>`<button type="button" data-pbl="show" data-i="${s.index}">
          <strong>${s.letters}</strong><span>${words?'<b>'+imageFor(s.letters)+'</b><br>':''}${s.description}</span></button>`).join('')}</div>
          <p>Нажмите на запись для разбора ходов. ${words?'Первые буквы слов повторяют запись. Свяжите образы одним событием.':''}</p>
          <label>Своя история для этой группы<textarea rows="2" data-pbl-story placeholder="Опишите короткую сцену">${esc(stories[b.id]||'')}</textarea></label>
          ${speech&&win.SpeechSynthesisUtterance?button('voice','Озвучить запись'):'<p>Озвучка на этом устройстве недоступна.</p>'}`:
          '<p>Здесь ничего запоминать не нужно. При проверке оставьте поле пустым.</p>'}
        <div class="pbl-row">${main('single','Проверить эту группу')}
          ${plan.blocks.length>1?button('quiz','Проверить все группы'):''}
          ${group<plan.blocks.length-1?button('next','Следующая группа →'):''}</div>
        <p>Для полной попытки прочитайте все группы по очереди перед проверкой. В режиме проверки цвета, слова и история скрыты.</p>
      </div></div>`;
  }
  function quiz(){
    const blocks=only?[block()]:plan.blocks;
    if(!report)return `<form class="pbl-box" data-pbl-quiz autocomplete="off">
      <h2>${only?'Одна группа':'Вся пирамидка'}</h2>
      <p>По памяти введите русские буквы по порядку. Пробелы можно пропустить. Если ходов нет, оставьте строку пустой.</p>
      <div class="pbl-fields">${blocks.map(b=>`<label>${b.title}
        <input data-answer="${b.id}" spellcheck="false" autocomplete="off" autocorrect="off" maxlength="64">
      </label>`).join('')}</div>
      <div class="pbl-row"><button type="submit" class="pbl-action" data-main>Выполнить по памяти</button>${button('memo','Вернуться к запоминанию')}</div></form>`;
    const heading=report.correct?'Запись верна':report.solved?'Другой порядок тоже сработал':report.valid?'Запись изменила результат':'Проверьте запись';
    return `<div class="pbl-grid"><div class="pbl-box">
      <h2 role="status">${heading}</h2>
      <p>${report.valid?(only?(report.solved?'Группа собрана.':'Итог отличается от конца этапа.'):(report.solved?'Пирамидка собрана.':'Пирамидка осталась несобранной.')):'Нельзя выполнить все операции по этим буквам.'}</p>
      ${report.valid?`<div data-pbl-view></div><div class="pbl-row">${button('result','К результату')}${button('virtual-result','Продолжить на модели')}</div>`:''}
      <div class="pbl-row">${main('retry','Ещё попытка')}${button('memo','Запомнить заново')}</div>
    </div><div class="pbl-box">
      <h2>Сверка · ${report.results.filter(r=>r.correct).length} / ${report.results.length}</h2>
      <div class="pbl-results">${report.results.map(r=>`<div><b>${r.title}</b><p>${r.correct?'Верно · '+(r.letters||'пусто'):
        `Введено · ${esc(r.letters)||'пусто'}<br>В образце · ${r.expected||'пусто'}<br>Первое отличие на позиции ${r.first+1}.`}</p>
        ${r.error?`<p role="alert">${esc(r.error)}</p>`:''}
        ${r.correct?'':button('review','Разобрать','data-id="'+r.id+'"')}</div>`).join('')}</div>
      </div></div>`;
  }
  function demo(){
    const b=block(),s=plan.steps[step],training=!!custom;
    const validLetters=letters().filter((l,i)=>i!==b.buffer);
    const target=(key,index)=>`<select aria-label="${index?'Вторая буква':'Первая буква'}" data-pbl-target="${index}">${validLetters.filter(l=>!index||l.letter!==custom[0]).map(l=>option(l.letter,l.letter+(l.axis?' · '+l.name:''),l.letter===key)).join('')}</select>`;
    const detail=training?memoRecipe(plan,b,custom):b.steps.length?s:null;
    const recipe=whole?{alg:plan.alg}:detail;
    const fields=detail&&!whole?[['Установка',detail.setup],['Основная формула',detail.base],['Возврат',detail.undo]]:[];
    let cursor=0;
    const stages=fields.map(([name,word])=>{
      const start=cursor;cursor+=moves(word);
      return `<div class="pbl-stage" data-from="${start}" data-until="${cursor}"><strong>${name}</strong>
        <code>${word||'Без ходов'}</code>
        ${word?button('seek','К концу','data-i="'+cursor+'" aria-label="'+name+' · к концу"'):''}</div>`;
    }).join('');
    return `<div class="pbl-grid">
      <div class="pbl-box">
        <div class="pbl-row">${button('operation','Шаг',pressed(!whole&&!training))}
        ${button('practice','Подбор формулы',pressed(training))}
        ${button('whole','Вся сборка',pressed(whole))}</div>
        <div data-pbl-view></div>
        <div class="pbl-row">
          ${!whole&&detail?button('mask','Только цели',pressed(showOrbit)):''}
          ${recipe?.alg?button('seek','В конец','data-i="'+moves(recipe.alg)+'"'):''}
          ${button('virtual-demo','На виртуальную пирамидку')}
        </div></div>
      <div class="pbl-box">
      ${whole?`<h2>Все группы по порядку</h2><p>Все ходы получены из записи. В конце проверьте цвет каждой грани.</p>
         <p>Букв · ${plan.letterCount} &nbsp; Ходов · ${moves(plan.alg)}</p>`:
        `<h2>${b.title}</h2>
        ${training?`<div class="pbl-row">${target(custom[0],0)}${custom.length===2?target(custom[1],1):''}</div>
          <p>Пробуйте любые цели на собранной модели. ${b.buffer!==null?'Буфер · '+letters()[b.buffer].letter+(b.reverse?' ← 1 ← 2':' → 1 → 2'):''}</p>`:
        detail?`<div class="pbl-row">${b.steps.map(a=>button('show',a.letters,'data-i="'+a.index+'" '+pressed(a.index===step))).join('')}</div>
          <p>${s.description}</p>`:'<p>Для этой группы ходы не нужны.</p>'}
        ${detail?`<div class="pbl-stages">${stages}</div>
          <p>Установка подводит детали к рабочим позициям. После основной формулы отмените её ходы с конца, меняя направление каждого. Если установка не нужна, выполните только основную формулу.</p>`:''}`}
        <div class="pbl-row">
          ${recipe?.alg?button('copy-demo','Копировать ходы'):''}
          ${!whole&&!training&&step>0?button('show','← Предыдущий шаг','data-i="'+(step-1)+'"'):''}
          ${!whole&&!training&&step+Number(!!detail)<plan.steps.length?main('show','Следующий шаг →','data-i="'+(step+Number(!!detail))+'"'):''}
        </div>
      </div></div>`;
  }
  function showModel(){
    const el=$('[data-pbl-view]');if(!el)return;
    const b=block(),options={signal:ctx.signal};
    if(tab===1){
      options.state=stateForGroup();options.mask=b.faces;
      options.onSticker=i=>{
        const labels=letters().filter(l=>l.faces.includes(i));
        $('.pbl-focus').textContent=labels.length?labels.map(l=>l.letter+' · '+l.name).join(' / '):'Эта наклейка относится к другой группе.';
      };
    }else if(tab===2){
      options.state=report.start;options.alg=report.alg;
    }else{
      const s=plan.steps[step];
      options.state=whole?plan.start:custom?plan.goal:beforeStep(plan,step);
      options.alg=whole?plan.alg:custom?memoRecipe(plan,b,custom).alg:b.steps.length?s.alg:'';
      if(showOrbit&&!whole&&options.alg){
        const targets=custom?[...custom,letters()[b.buffer]?.letter]:s.targets;
        options.mask=letters().filter(l=>targets.includes(l.letter)).flatMap(l=>l.faces);
      }
      options.onStep=(i,total)=>{
        for(const el of root.querySelectorAll('.pbl-stage')){
          el.classList.toggle('pbl-active',i>=Number(el.dataset.from)&&i<Number(el.dataset.until));
        }
      };
      options.onStep(0);
    }
    view=ctx.player(el,options);
    if(tab===2)view.seek(moves(report.alg));
  }
  function render(){
    if(disposed)return;
    stop();
    root.innerHTML=(tab===2&&plan?`<h1>Проверка · Pyraminx ${n}×${n}</h1>`:controls())+(plan?
      `<nav class="pbl-tabs" aria-label="Сборка вслепую">${tabs.map((name,i)=>button('tab',name,'data-i="'+i+'" '+pressed(tab===i))).join('')}</nav>
      ${tab!==2?chooser():''}
      ${[alphabetPanel,memo,quiz,demo][tab]()}`:'');
    showModel();
  }
  function attempt(single){
    only=single?block().id:null;tab=2;answers={};report=null;
    render();$('[data-answer]').focus();
  }
  function check(){
    for(const input of root.querySelectorAll('[data-answer]'))answers[input.dataset.answer]=input.value;
    report=replayMemo(plan,answers,{only});
    if(saveHistory){
      const title=only?block().title:'Все группы';
      const score=report.results.filter(r=>r.correct).length+' / '+report.results.length;
      history.unshift({when:new Date().toLocaleString('ru-RU'),title,score,source:typeof source==='string'?source:[...plan.start],buffers:bufferMap,direction:reverse});
      history=history.slice(0,12);persist();
    }
    render();
  }
  function speak(){
    if(spoken){speech.cancel();spoken=null;return;}
    const b=block(),text=b.steps.map(s=>words?imageFor(s.letters):[...s.letters].join(', ')).join('. ');
    const voice=new win.SpeechSynthesisUtterance(text+'. '+(stories[b.id]||''));
    voice.lang='ru-RU';voice.rate=.85;
    voice.onend=()=>{if(spoken===voice)spoken=null;};
    voice.onerror=()=>{if(spoken===voice){spoken=null;ctx.toast?.('Не удалось озвучить запись.');}};
    spoken=voice;speech.speak(voice);
  }
  function practice(){
    const b=block();
    custom=letters().filter((l,i)=>i!==b.buffer).slice(0,letters()[0].axis?1:2).map(l=>l.letter).join('');
    tab=3;whole=false;
  }
  root.addEventListener('submit',e=>{
    if(e.target.matches('[data-pbl-quiz]')){e.preventDefault();check();}
  });
  root.addEventListener('input',e=>{
    if(e.target.matches('[data-pbl-story]'))stories[block().id]=e.target.value;
  });
  root.addEventListener('change',e=>{
    const el=e.target;
    if(el.matches('[data-pbl-group]'))selectGroup(Number(el.value));
    else if(el.matches('[data-pbl-direction]'))return load(source,{direction:el.value==='1',keep:true});
    else if(el.matches('[data-pbl-history]')){saveHistory=el.checked;persist();return;}
    else if(el.matches('[data-pbl-target]')){
      const code=[...custom];code[Number(el.dataset.pblTarget)]=el.value;
      if(code[0]===code[1])code[1]=custom[0];
      custom=code.join('');
    }else return;
    render();
  });
  root.addEventListener('click',e=>{
    const target=e.target.closest('[data-pbl],[data-map]');if(!target)return;
    const {pbl,id,map}=target.dataset,i=Number(target.dataset.i);
    if(map!==undefined){
      const j=Number(map);
      selected=letters()[j].axis&&j===selected?j+1:j;
      return render();
    }
    switch(pbl){
      case 'hub':return ctx.hub();
      case 'apply':{
        const value=$('[data-pbl-input]').value;
        load(value);
        if(error)$('[data-pbl-input]').value=value;
        return;
      }
      case 'example':return load(example(n));
      case 'shuffle':return load(randomScramble(n));
      case 'copy':return ctx.copy(plan.scramble);
      case 'virtual':return ctx.virtual(plan.scramble,plan.start.slice());
      case 'virtual-demo':return ctx.virtual('',view.getState());
      case 'virtual-result':return ctx.virtual('',report.state.slice());
      case 'recall':return load(history[i].source,history[i]);
      case 'clear':history=[];persist();$('.pbl-history').remove();return;
      case 'tab':if(i===2)return attempt(false);tab=i;break;
      case 'prev':selectGroup(group-1);break;
      case 'next':selectGroup(group+1);break;
      case 'home':home=true;break;
      case 'current':home=false;break;
      case 'zoom':zoom=!zoom;break;
      case 'select':selected=i;break;
      case 'buffer':return load(source,{buffers:{...bufferMap,[block().id]:selected},keep:true});
      case 'memo':tab=1;break;
      case 'words':words=!words;break;
      case 'voice':return speak();
      case 'single':return attempt(true);
      case 'quiz':return attempt(false);
      case 'retry':return attempt(!!only);
      case 'result':return view.seek(moves(report.alg));
      case 'review':selectGroup(plan.blocks.findIndex(b=>b.id===id));tab=1;break;
      case 'show':selectGroup(plan.blocks.findIndex(b=>b.id===plan.steps[i].blockId));step=i;tab=3;break;
      case 'whole':whole=true;custom='';break;
      case 'operation':whole=false;custom='';break;
      case 'practice':practice();break;
      case 'mask':showOrbit=!showOrbit;break;
      case 'seek':return view.seek(i);
      case 'copy-demo':return ctx.copy(whole?plan.alg:custom?memoRecipe(plan,block(),custom).alg:plan.steps[step].alg);
      default:return;
    }
    render();
  });
  ctx.signal?.addEventListener('abort',destroy,{once:true});
  if(ctx.signal?.aborted)destroy();
  else{
    source=ctx.initialState?.length?ctx.initialState:ctx.scramble||example(n);
    load(source);
  }
  return destroy;
}
