import {solvedState,applyAlg,formatAlg,isSolved} from '../puzzles/core.mjs';
import {PALETTE} from '../puzzles/renderer.mjs';
import {equal,countColors,replay} from './engine.mjs';
import {modelArea,sizeMenu,zoomPanel,colorNames,turns} from './view.mjs';

export function editor(env,edit,initial){
  const {host,back,n,signal,q,all,built,store,esc,navigate,copy,goCube}=env;
  const empty=solvedState(n);
  let state=initial?replay(n,initial):empty,formula=initial,ink=0,job,timer;
  const past=[],future=[];
  host.innerHTML=`<div class="pt-editor">${back}
    <header class="pt-head"><div><div class="pt-kicker">Мастерская · ${n}×${n}</div><h1>Конструктор узоров</h1></div>
      ${edit?'':sizeMenu(n)}</header>
    <div class="pt-split">
      <section class="pt-panel pt-view">
        <div class="pt-tools"><b>Ваш куб</b><button data-camera>Исходный вид</button></div>
        <div class="pt-scene"></div><p class="pt-tip">Коснитесь клетки, чтобы перекрасить. Потяните, чтобы повернуть куб.</p>
        <div class="pt-colors">${PALETTE.map((c,i)=>`<button data-ink="${i}" aria-label="${colorNames[i]}" title="${colorNames[i]}"><i style="background:${c}"></i><span></span></button>`).join('')}</div>
        <div class="pt-tools"><button data-revert>↶ Отменить</button><button data-redo>↷ Повторить</button><button data-clear>Сбросить</button></div>
      </section>
      <div class="pt-stack">
        <section class="pt-panel">
          <h2>Нарисуйте узор</h2>
          <p>Выберите цвет и закрасьте клетки на кубе или развёртке. Для каждого цвета нужно ${n*n} клеток.</p>
          <div class="pt-net"></div>${zoomPanel(n)}
          <div class="pt-tools pt-rot">Повернуть весь куб ${['x','y','z'].map(a=>`<button data-turn="${a}">${a}</button>`).join('')}</div>
          <button data-generate class="pt-primary">Проверить и найти формулу</button>
          <p class="pt-status" role="status"></p>
        </section>
        <section class="pt-panel">
          <h2>Формула из собранного куба</h2>
          <p>Можно ввести свои ходы. Начальный хват — белая сверху, зелёная спереди.</p>
          <textarea aria-label="Формула узора" spellcheck="false" rows="3" placeholder="Например, R2 L2 U2 D2 F2 B2"></textarea>
          <div class="pt-tools"><button data-apply>Применить ходы</button><button data-copy>Копировать</button></div>
          <p data-result role="status"></p>
          <label>Название<input data-name maxlength="60" placeholder="Мой узор" value="${esc(edit?.title||'')}"></label>
          <div class="pt-tools"><button class="pt-primary" data-save>${edit?'Сохранить изменения':'Сохранить узор'}</button>
          <button data-virtual>На виртуальный куб ↗</button></div>
        </section>
      </div>
    </div></div>`;
  const field=q('textarea'),status=q('.pt-status'),result=q('[data-result]'),gen=q('[data-generate]'),name=q('[data-name]');
  const draw=modelArea(host,n,signal,paint);
  function message(el,text,error=false){el.textContent=text;el.classList.toggle('pt-error',error);}
  function cancel(){
    clearTimeout(timer);job?.terminate();job=null;
    gen.textContent='Проверить и найти формулу';gen.removeAttribute('aria-busy');
  }
  signal.addEventListener('abort',cancel,{once:true});
  function ready(){
    const valid=Boolean(formula&&field.value.trim()===formula&&!isSolved(state,n));
    q('[data-save]').disabled=q('[data-virtual]').disabled=!valid;
    q('[data-copy]').disabled=!field.value.trim();
  }
  function palette(){
    const counts=countColors(state);
    all('[data-ink]').forEach((el,i)=>{
      el.setAttribute('aria-pressed',String(i===ink));
      el.querySelector('span').textContent=counts[i]+'/'+n**2;
      el.classList.toggle('pt-excess',counts[i]>n**2);
    });
  }
  function refresh(){
    cancel();draw.show(state);palette();
    field.value=formula;
    q('[data-revert]').disabled=!past.length;q('[data-redo]').disabled=!future.length;
    ready();
    message(status,'');
    message(result,formula?turns(formula.split(' ').length)+' · '+(isSolved(state,n)?'Куб собран':'Рисунок проверен'):'');
  }
  function snapshot(){return {state,formula};}
  function change(next,alg=''){
    if(equal(state,next)&&alg===formula){refresh();return;}
    past.push(snapshot());if(past.length>150)past.shift();
    future.length=0;state=next;formula=alg;refresh();
  }
  function paint(index){
    if(n%2&&index%(n*n)===Math.floor(n*n/2)){
      message(status,'У нечётного куба центр закреплён. Для смены хвата используйте x, y или z.');return;
    }
    if(state[index]===ink)return;
    const next=state.slice();next[index]=ink;change(next);
  }
  function restore(from,to){
    if(!from.length)return;
    to.push(snapshot());({state,formula}=from.pop());refresh();
  }
  q('[data-revert]').onclick=()=>restore(past,future);
  q('[data-redo]').onclick=()=>restore(future,past);
  q('[data-clear]').onclick=()=>change(empty);
  all('[data-turn]').forEach(b=>b.onclick=()=>{
    const token=b.dataset.turn;
    change(applyAlg(state,n,token),formula?formula+' '+token:'');
  });
  all('[data-ink]').forEach((b,i)=>b.onclick=()=>{ink=i;palette();});
  field.oninput=()=>{
    cancel();message(status,'');ready();
    message(result,field.value.trim()!==formula?'Нажмите «Применить ходы», чтобы обновить куб.':'');
  };
  q('[data-apply]').onclick=()=>{
    try{
      const normalized=formatAlg(field.value.trim(),n);
      if(!normalized)throw Error('Введите ходы.');
      const next=replay(n,normalized);
      change(next,normalized);
    }catch(error){message(result,error.message,true);}
  };
  q('[data-copy]').onclick=()=>copy(field.value.trim());
  q('[data-virtual]').onclick=()=>goCube(n,formula);
  gen.onclick=()=>{
    if(job){cancel();message(status,'Поиск остановлен.');return;}
    if(field.value.trim()!==formula&&field.value.trim()){
      message(status,'Примените введённые ходы или очистите поле формулы.',true);return;
    }
    const counts=countColors(state);
    if(counts.some(c=>c!==n*n)){
      message(status,counts.map((c,i)=>c!==n*n?colorNames[i]+' '+c+' из '+n*n:'').filter(Boolean).join(' · '),true);return;
    }
    if(isSolved(state,n)){message(status,'Куб собран. Добавьте рисунок.',true);return;}
    function receive(alg){
      cancel();
      try{
        if(!alg||!equal(replay(n,alg),state))throw Error('Формула не совпала с рисунком.');
        formula=alg;refresh();message(status,'Все шесть граней совпали. '+turns(alg.split(' ').length)+'.');
      }catch(error){message(status,error.message,true);}
    }
    const match=built.find(row=>equal(state,row.state))?.options[0].formula;
    if(match||formula){receive(match||formula);return;}
    try{
      const worker=job=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module'});
      gen.textContent='Отменить поиск';gen.setAttribute('aria-busy','true');
      message(status,'Проверяем детали и ищем ходы…');
      const fail=reason=>{if(job===worker){cancel();message(status,reason,true);}};
      timer=setTimeout(()=>fail('Расчёт занял слишком много времени. Проверьте раскраску или попробуйте другой размер.'),180000);
      worker.onmessage=({data})=>{if(job!==worker)return;if(data.error)fail(data.error);else receive(data.formula);};
      worker.onerror=()=>fail('Не удалось запустить решатель. Проверьте поддержку вычислений в WebView.');
      worker.postMessage({target:state,n});
    }catch(error){cancel();message(status,error.message,true);}
  };
  q('[data-save]').onclick=()=>{
    try{
      const title=name.value.trim()||'Мой узор '+(env.mine.length+1);
      const id=edit?.id||'own-'+crypto.randomUUID();
      store({id,title,n,formula});
    }catch(error){message(result,error.message,true);}
  };
  const select=q('.pt-size select');
  if(select)select.onchange=()=>{
    if(past.length||field.value.trim()||name.value.trim()){
      const size=+select.value;
      select.value=String(n);
      const confirm=document.createElement('button');
      confirm.textContent='Начать заново на '+size+'×'+size;
      confirm.onclick=()=>navigate({type:'item',id:'PATTERNS-16',size});
      q('.pt-head [data-reset-size]')?.remove();confirm.dataset.resetSize='';q('.pt-head').append(confirm);
    }else navigate({type:'item',id:'PATTERNS-16',size:+select.value});
  };
  refresh();
}
