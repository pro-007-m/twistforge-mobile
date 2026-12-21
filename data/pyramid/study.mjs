import {applyPolyAlg as apply,formatPolyAlg as format,parsePolyAlg} from '../puzzles/poly-core.mjs';
import {cover,diagram} from './art.mjs';
import {cards,walk,ranked,holds,fits,focusFor,pathFor} from './cases.mjs';
import {inspect,layerMap} from './drill.mjs';
import {notes} from './notes.mjs';
import {practice} from './practice.mjs';

const read=key=>{try{return JSON.parse(localStorage.getItem(key))||{};}catch{return {};}};
const save=(key,obj,c)=>{try{localStorage.setItem(key,JSON.stringify(obj));}catch{c.toast('Не удалось сохранить данные на устройстве.');}};
const seconds=ms=>(ms/1000).toFixed(2).replace('.',',')+' с';
const attr=x=>x?'true':'false';

export function study(h,c){
 const {item,phase,p,signal,source,esc,size:n}=c;
 const topic=item?.topic||source;
 if(topic==='map')return layerMap(h,c);
 if(topic==='inspect')return inspect(h,c);
 if(topic==='practice')return practice(h,c);
 const path=topic==='walk'?(n===3?'lbl':'groups'):pathFor(topic);
 const deck=item?cards(p,item):walk(p,path);
 let k=Math.min(deck.length-1,Number(/^example-(\d+)$/.exec(source||'')?.[1])||0);
 const index=item?.index;
 const title=item?.title||(path==='reduction'?'Редукция':'Первая сборка');
 const summary=item?.summary||'Выполните первый скрамбл один раз. В конце каждого этапа сверьте положение деталей, затем откройте следующий шаг.';
 const detail=notes(topic,n);
 let v,timer,start=0,cleanup;
 const $=s=>h.querySelector(s);
 const stop=()=>{clearInterval(timer);start=0;};
 const clear=()=>{v?.destroy();cleanup?.abort();stop();};
 signal.addEventListener('abort',clear,{once:true});
 function next(dir){
  if(k+dir>=0&&k+dir<deck.length){k+=dir;render();h.scrollIntoView({block:'start'});}
  else if(item&&phase.items[index+dir])c.lesson(phase.items[index+dir].id);
  else if(dir>0)c.hub();
 }
 document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.shiftKey||e.target.matches('input,textarea,select,button,[contenteditable]'))return;
  if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();next(e.key==='ArrowRight'?1:-1);}
 },{signal});
 function render(){
  clear();cleanup=new AbortController();
  const card=deck[k],setup=card.setup,key='twistforge.py.v1.'+n+'.'+(item?.id||topic)+'.'+k;
  const data=read(key),rows=ranked(p,card);
  data.times??={};
  if(data.custom)try{if(fits(p,card,data.custom.alg,data.custom.grip))rows.unshift({...data.custom,label:'Личный',moves:parsePolyAlg(data.custom.alg,p).length});}catch{}
  const initial=apply(p.solvedState(),p,setup);
  const mask=['l4e','l3e','last','walk','reduce','groups','oneflip','oka','top','keyhole','opposite','insert','base','v','intuitive'].includes(topic)?'all':focusFor(p,card);
  const back=item?`<button class="back-link" data-py="phase:${phase.id}">← ${phase.title}</button>`:'<button class="back-link" data-py="hub">← Пирамидка '+n+'×'+n+'</button>';
  h.innerHTML=`<div class="fc-top">${back}${item?c.star(item):''}</div>
   <div class="fc-heading"><div class="eyebrow">Пирамидка ${n}×${n} · ${item?String(index+1).padStart(2,'0')+' / '+phase.items.length:'По шагам'}</div><h1>${title}</h1><p>${summary}</p></div>
   ${deck.length>1?`<div class="fc-actions py-steps">${deck.map((s,i)=>`<button data-index="${i}" aria-pressed="${attr(k===i)}">${i+1} · ${s.title}</button>`).join('')}</div>`:''}
   <div class="py-pair"><div><div data-media></div><div class="fc-actions py-links"><button data-virtual>На виртуальной модели</button><button data-solve>В решатель</button></div>
   <details class="fc-page"><summary>Все четыре грани в начале</summary><div data-faces></div></details></div>
   <div class="py-stack"><div class="fc-page py-copy"><small>${k&&!item?'Позиция перед этапом':'Смоделировать на собранной пирамидке'}</small><code>${setup||'Собранная позиция'}</code>
   <div class="fc-actions"><button data-copy>Копировать скрамбл</button><button data-setup>Показать подготовку</button></div></div>
   <div class="fc-page"><h2>${card.title}</h2><p>${card.hint}</p>
   ${detail?.length?`<details class="py-how"><summary>Разбор и ускорение</summary>${detail.map((s,i)=>`<p><b>${['Как выполнить','Как ускорить','Проверка'][i]}</b> ${s}</p>`).join('')}</details>`:''}</div>
   <div class="fc-page"><div class="fc-actions"><button data-tab="play" aria-pressed="true">Формулы</button><button data-tab="test" aria-pressed="false">Мои замеры</button></div>
   <div data-algs></div>
   <div data-measure hidden><p>Подготовьте позицию со скрамбла. Запустите таймер кнопкой или пробелом. После выполнения остановите его тем же способом.</p>
   <div class="fc-actions"><button class="fc-primary" data-watch>Старт</button><output data-time>0,00 с</output><button data-undo>Отменить замер</button></div><p data-stats></p>
   <form data-custom><h2>Личный алгоритм</h2><label>Начальный хват<select data-grip></select></label><div class="py-hold"></div><label>Ходы<input data-personal maxlength="600" placeholder="Например, R U' R'" autocapitalize="off" autocomplete="off"></label>
   <div class="fc-actions"><button class="fc-primary">Проверить и сохранить</button>${data.custom?'<button type="button" data-remove>Убрать личный</button>':''}</div><p data-feedback role="status"></p></form></div>
   </div></div></div>
   <div class="fc-actions py-foot"><button data-prev ${!k&&!index?'disabled':''}>← Назад</button><button class="fc-primary" data-next>${k+1<deck.length?'Следующий пример':item&&phase.items[index+1]?'Следующий урок':'К разделу'} →</button></div>`;
  h.querySelectorAll('[data-index]').forEach(b=>b.onclick=()=>{k=+b.dataset.index;render();});
  $('[data-next]').onclick=()=>next(1);$('[data-prev]').onclick=()=>next(-1);
  $('[data-copy]').onclick=()=>c.copy(setup);
  $('[data-solve]').onclick=()=>c.solve(setup,path);
  $('[data-virtual]').onclick=()=>c.virtual(setup);
  let selected=0,expanded=false,preparing=false;
  const current=()=>rows[selected];
  const signature=()=>[current().grip||'',current().alg].join('|');
  const begin=()=>apply(initial,p,current().grip||'');
  function viewer(prep=false){
   v?.destroy();preparing=prep;
   const grip=current().grip||'',seq=[setup,grip].filter(Boolean).join(' ');
   $('[data-setup]').textContent=prep?'К выполнению':'Показать подготовку';
   v=c.player($('[data-media]'),prep?{state:p.solvedState(),alg:seq,autoplay:true}:{state:begin(),alg:current().alg,mask:grip?'all':mask});
   $('[data-faces]').innerHTML=diagram(p,begin());
  }
  $('[data-setup]').onclick=()=>viewer(!preparing);
  function stats(){
   const times=(data.times[signature()]||[]).slice().sort((a,b)=>a-b),mid=times.length>>1;
   $('[data-undo]').disabled=!times.length||!!start;
   $('[data-stats]').textContent=times.length?'Попыток · '+times.length+'   Лучшее · '+seconds(times[0])+'   Медиана · '+seconds((times[mid]+times[(times.length-1)>>1])/2):'Для выбранной формулы пока нет замеров.';
  }
  function options(){
   const best=rows.map((r,i)=>[r,i]).filter(([r,i])=>expanded||!r.label.startsWith('Вариант ')||i===selected);
   $('[data-algs]').innerHTML=best.map(([r,i])=>`<button data-alg="${i}" aria-pressed="${attr(selected===i)}"><b>${r.label} · ${r.moves} х.</b>${r.grip?'<span>Сначала перехват '+esc(r.grip)+'</span>':''}<code>${esc(r.alg)}</code></button>`).join('')+
    `<div class="fc-actions">${rows.length>best.length?'<button data-all>Все варианты · '+rows.length+'</button>':''}<button data-copy-alg>Копировать формулу</button></div><p class="py-meta">Скорость оценена по движениям и перехватам. Удобство можно сравнить по своим замерам.</p>`;
   if($('[data-all]'))$('[data-all]').onclick=()=>{expanded=true;options();};
   $('[data-copy-alg]').onclick=()=>c.copy([current().grip,current().alg].filter(Boolean).join(' '));
   h.querySelectorAll('[data-alg]').forEach(b=>b.onclick=()=>{if(start)return;selected=+b.dataset.alg;viewer();options();$('[data-time]').textContent='0,00 с';});
   stats();
  }
  const toggle=()=>{
   if(!start){
    v.pause();start=performance.now();$('[data-watch]').textContent='Стоп';
    timer=setInterval(()=>{$('[data-time]').textContent=seconds(performance.now()-start);},35);
   }else{
    const ms=Math.round(performance.now()-start);stop();
    $('[data-watch]').textContent='Старт';$('[data-time]').textContent=seconds(ms);
    (data.times[signature()]??=[]).push(ms);save(key,data,c);
   }
   stats();
  };
  document.addEventListener('keydown',e=>{
   if(e.code==='Space'&&!e.repeat&&!$('[data-measure]').hidden&&!e.target.matches('textarea,input,select,[contenteditable]')){
    e.preventDefault();toggle();
   }
  },{signal:cleanup.signal});
  $('[data-watch]').onclick=toggle;
  $('[data-undo]').onclick=()=>{data.times[signature()]?.pop();save(key,data,c);stats();};
  h.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{
   if(start)return;
   h.querySelectorAll('[data-tab]').forEach(x=>x.setAttribute('aria-pressed',attr(x===b)));
   $('[data-measure]').hidden=b.dataset.tab!=='test';
  });
  const grips=holds(p);
  $('[data-grip]').innerHTML=grips.map(x=>`<option value="${x}">${x||'Без перехвата'}</option>`).join('');
  $('[data-grip]').value=data.custom?.grip||'';
  $('[data-grip]').onchange=()=>{
   const state=apply(initial,p,$('[data-grip]').value);
   $('.py-hold').innerHTML=cover(n,state)+diagram(p,state);
  };
  $('[data-grip]').onchange();
  $('[data-personal]').value=data.custom?.alg||'';
  $('[data-custom]').onsubmit=e=>{
   e.preventDefault();
   const feedback=$('[data-feedback]');
   try{
    const alg=format($('[data-personal]').value,p),grip=$('[data-grip]').value;
    if(!fits(p,card,alg,grip)){feedback.textContent='Результат отличается от цели урока. Проверьте хват и направление осей.';return;}
    data.custom={alg,grip};save(key,data,c);render();c.toast('Личный алгоритм сохранён.');
   }catch(error){feedback.textContent='Проверьте запись. '+error.message;}
  };
  if($('[data-remove]'))$('[data-remove]').onclick=()=>{delete data.custom;save(key,data,c);render();};
  viewer();options();
 }
 render();
}
