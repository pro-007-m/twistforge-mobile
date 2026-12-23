import {mountPlayer} from './player.mjs';
import {checkFormula,fragment,rateOptions,load,puzzleFor,save,seconds,sessionTimes,stats} from './state.mjs';
import {speedPanel} from '../acceleration.mjs';
import {lessonKeys} from '../lessons/keys.mjs';
import {formatPolyAlg,applyPolyAlg} from '../puzzles/poly-core.mjs';

function timer(panel,c){
 const {signal,button}=c;
 let key,start,frame,records,active=false;
 panel.innerHTML=`<h3>Замеры на головоломке</h3><div class="dd-actions"><output class="dd-clock">0,00 с</output>${button('clock','Старт',true)}${button('cancel','Отмена')}</div><p class="dd-records"></p><div class="dd-actions">${button('undo','Убрать последний замер')}</div>`;
 const clock=panel.querySelector('output'),run=panel.querySelector('[data-dd="clock"]'),cancel=panel.querySelector('[data-dd="cancel"]'),undo=panel.querySelector('[data-dd="undo"]');
 function render(){
   run.textContent=active?'Стоп':'Старт';cancel.hidden=!active;undo.hidden=active||!records.length;
   panel.querySelector('p').textContent=stats(records);
 }
 function tick(){if(active){clock.textContent=seconds(performance.now()-start);frame=requestAnimationFrame(tick)}}
 function stop(record){
   if(!active)return;
   active=false;cancelAnimationFrame(frame);
   const elapsed=performance.now()-start;
   if(record){records=[...records,elapsed].slice(-50);save('time.'+key,records)}
   clock.textContent=seconds(records.at(-1)||0);render();
 }
 run.onclick=()=>{if(active)return stop(true);start=performance.now();active=true;render();tick()};
 cancel.onclick=()=>stop(false);
 undo.onclick=()=>{records.pop();save('time.'+key,records);clock.textContent=seconds(records.at(-1)||0);render()};
 signal.addEventListener('abort',()=>{active=false;cancelAnimationFrame(frame)},{once:true});
 return k=>{stop(false);key=k;records=sessionTimes(key);clock.textContent=seconds(records.at(-1)||0);render()};
}

export function study(h,c){
 const {lesson:l,lessons,size:n,button,esc,signal,copy,toast}=c;
 const key=n+'.'+l.id,idx=lessons.indexOf(l),next=lessons[idx+1],prev=lessons[idx-1];
 const p=puzzleFor(n),normalize=s=>formatPolyAlg(s,p);
 const stock=[{label:'Основной',alg:l.alg},...(l.variants||[])].map(v=>({...v,alg:normalize(v.alg)}));
 const badges=rateOptions(p,stock);
 const stored=load('own.'+key,'');
 let personal='';
 if(stored&&typeof stored==='string')try{personal=checkFormula(n,l.setup,stored)}catch{/* An older setup can invalidate the saved formula. */}
 const variants=()=>personal?[...stock,{label:'Личный',alg:personal}]:stock;
 const preferred=load('pick.'+key);
 let selected=variants().findIndex(v=>v.alg===preferred);
 if(selected<0)selected=0;
 let player,range;
 save('last',{size:n,id:l.id});
 const foot=`<div class="dd-line dd-nav">${prev?button('open:'+prev.id,'← '+esc(prev.title)):button('course','← К урокам')}${next?button('open:'+next.id,esc(next.title)+' →'):button('course','Все уроки →')}</div>`;
 h.innerHTML=`<div class="dd-line"><button class="back-link" data-dd="course">← ${c.heading}</button>${c.star(l.id)}</div>
 <header class="dd-heading"><div class="eyebrow">Урок ${idx+1} из ${lessons.length} · ${c.heading}</div><h1>${esc(l.title)}</h1><p>${esc(l.goal)}</p></header>
 <section class="dd-panel dd-setup"><div><strong>Подготовка</strong><p>${esc(l.grip||'A сверху · D спереди')}</p></div><code>${esc(l.setup)}</code>${button('copy-setup','Копировать')}</section>
 <div class="dd-lesson"><div class="dd-stage"><div data-dd-player></div>
 <div class="dd-actions">${button('virtual','На виртуальной модели')}${button('solve','Решить по шагам')}</div></div>
 <div class="dd-side"><section class="dd-panel"><h3>Как собрать</h3><ol>${l.steps.map(s=>`<li>${esc(s)}</li>`).join('')}</ol>
 <h3>Алгоритм</h3><div class="dd-variants"></div>${badges.some(b=>b.length)?'<p class="dd-hint">Оценка по длине, двойным поворотам, рабочим граням и глубине слоёв. Сравните варианты в «Моих замерах».</p>':''}<div class="dd-actions">${button('copy-alg','Копировать ходы')}${button('setup','Показать подготовку')}</div></section>
 <div data-dd-tip></div>
 <section class="dd-panel"><h3>Закрепите приём</h3><p>${esc(l.drill)}</p><p><strong>Проверка.</strong> ${esc(l.check)}</p>${button('done','Отметить пройденным')}</section>
 <details class="dd-panel dd-measure"><summary>Мои замеры и свой алгоритм</summary>
 <div data-dd-timer></div><form><label>Личная формула<input name="moves" type="text" autocomplete="off" spellcheck="false" maxlength="512" placeholder="Например, D E D' E'"></label>
 <p>Начните с позиции из «Подготовки». Используйте буквы A–L. Проверю цвета всех деталей после последнего хода.</p>
 <div class="dd-actions"><button type="submit" class="dd-btn dd-primary">Проверить и сохранить</button>${button('remove','Убрать личный')}</div>
 <p role="status"></p></form></details>
 </div></div>${foot}`;
 const $=s=>h.querySelector(s),on=(k,cb)=>$('[data-dd="'+k+'"]').onclick=cb;
 const form=$('form'),input=form.elements.moves,status=form.querySelector('[role=status]'),setTimer=timer($('[data-dd-timer]'),c);
 input.value=personal||stored;
 function current(){return variants()[selected]}
 function display(i){
   const list=variants();selected=i;
   const v=list[i],moves=p.parseAlg(v.alg);
   save('pick.'+key,v.alg);setTimer(key+'.'+v.alg);
   $('.dd-variants').innerHTML=list.map((option,j)=>`<button type="button" class="dd-variant" data-option="${j}" aria-pressed="${j===i}"><strong>${esc(option.label)}</strong><small>${p.parseAlg(option.alg).length} ход.</small>${badges[j]?.length?`<span class="dd-tags">${badges[j].join(' · ')}</span>`:''}<code>${esc(option.alg)}</code></button>`).join('');
   $('[data-dd="remove"]').hidden=!personal&&!stored;
   range=fragment(moves,i===0?l.drillRange:null);
   const passage=moves.slice(range[0]-1,range[1]).map(m=>m.token).join(' ');
   const tip=i===0?l.tip:(v.tip||'Пройдите связку в одном ритме. Перед последним движением найдите грань, с которой начнётся продолжение.');
   const opened=$('details.tf-speed')?.open??true;
   $('[data-dd-tip]').innerHTML=speedPanel(l.summary,tip+' Связка для повтора — '+passage+'.',l.check);
   const details=$('details.tf-speed');details.open=opened;
   details.insertAdjacentHTML('beforeend',`<div class="dd-fragment">${button('drill','Показать связку · '+(range[0]===range[1]?'ход '+range[0]:'ходы '+range.join('–')),true)}</div>`);
   const view=(setupMode=false)=>{
     player?.dispose();
     player=mountPlayer($('[data-dd-player]'),{size:n,setup:setupMode?'':l.setup,alg:setupMode?l.setup:v.alg,focus:setupMode?'all':l.focus,top:/OLL|PLL/.test(l.title),signal});
     $('[data-dd="setup"]').textContent=setupMode?'Вернуть алгоритм':'Показать подготовку';
     on('setup',()=>{view(!setupMode);if(!setupMode)player.play();reveal()});
     on('drill',()=>{if(setupMode)view();player.drill(...range);reveal()});
   };
   view();
 }
 function reveal(){
   const b=$('.dd-stage').getBoundingClientRect();
   if(b.top<45||b.top>innerHeight*.45)$('.dd-stage').scrollIntoView({block:'start'});
 }
 $('.dd-variants').onclick=e=>{const b=e.target.closest('[data-option]');if(b)display(+b.dataset.option)};
 on('copy-setup',()=>copy(l.setup));on('copy-alg',()=>copy(current().alg));
 function done(){const b=$('[data-dd="done"]'),passed=!!load('done.'+key);b.setAttribute('aria-pressed',String(passed));b.textContent=passed?'✓ Пройдено':'Отметить пройденным'}
 on('done',()=>{save('done.'+key,!load('done.'+key));done()});done();
 form.onsubmit=e=>{
   e.preventDefault();
   try{
     const alg=checkFormula(n,l.setup,input.value);
     personal=alg;
     if(!save('own.'+key,alg))throw Error('Не удалось сохранить формулу на устройстве.');
     input.value=alg;display(stock.length);status.textContent='Все 12 граней совпали. Выбран личный вариант.';
   }catch(error){status.textContent=error.message}
 };
 on('remove',()=>{save('own.'+key,'');input.value=personal='';display(0);$('[data-dd="remove"]').hidden=true;status.textContent='Выбран основной алгоритм.'});
 lessonKeys(document,{signal,navigate:delta=>{const target=lessons[idx+delta];if(target)c.open(target.id)},variant:delta=>display((selected+delta+variants().length)%variants().length),step:delta=>player.seek(Math.min(player.length,Math.max(0,player.index+delta)))});
 display(selected);
}

export function practice(h,c){
 const {size:n,lessons,button,esc,signal}=c;
 const p=puzzleFor(n);
 const deck=lessons.map(l=>({...l,start:applyPolyAlg(p.solvedState(),p,l.setup)}));
 const rand=a=>a[Math.floor(Math.random()*a.length)];
 const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
 let roundController;
 signal.addEventListener("abort",()=>roundController?.abort(),{once:true});
 let last,seen=0,right=0,mode='recognize',player;
 function round(){
   roundController?.abort();roundController=new AbortController();
   player?.dispose();
   const l=rand(deck.filter(v=>v!==last));last=l;
   const choices=[l],goal=p.solvedState();
   for(const v of shuffle([...deck])){
     if(choices.length===3)break;
     if(choices.some(item=>item.alg===v.alg))continue;
     if(applyPolyAlg(l.start,p,v.alg).some((x,i)=>x!==goal[i]))choices.push(v);
   }
   h.innerHTML=`<button class="back-link" data-dd="course">← ${c.heading}</button>
   <div class="dd-heading"><div class="eyebrow">Практика · ${c.heading}</div><h1>Тренировка</h1></div>
   <div class="dd-actions">${[['recognize','Распознавание'],['memory','По памяти'],['timer','На время']].map(([k,label])=>`<button type="button" data-mode="${k}" aria-pressed="${mode===k}" class="dd-btn">${label}</button>`).join('')}</div>
   <div class="dd-lesson"><div data-dd-player></div><section class="dd-panel dd-question">
   <h2>${mode==='recognize'?'Какая формула соберёт модель?':esc(l.title)}</h2>
   <p>${esc(l.grip||'A сверху · D спереди')}</p>
   ${mode==='recognize'?`<div class="dd-variants">${shuffle(choices).map((v,index)=>`<button type="button" class="dd-variant" data-answer="${index}"><code>${esc(v.alg)}</code></button>`).join('')}</div>`:
     `<p>Создайте позицию на собранной головоломке.</p><code>${esc(l.setup)}</code>
      ${mode==='timer'?'<div data-dd-timer></div>':'<form><label>Восстановите решение<input autocomplete="off" name="moves" maxlength="512" spellcheck="false"></label><button class="dd-btn dd-primary">Проверить</button></form>'}`}
   <p role="status"></p><div data-explain></div><div class="dd-actions">${button('answer','Показать ответ')}${button('again','Следующее задание')}</div><p class="dd-score"></p></section></div>`;
   const $=s=>h.querySelector(s);
   player=mountPlayer($('[data-dd-player]'),{size:n,setup:l.setup,alg:'',focus:'all',signal});
   const score=()=>$('.dd-score').textContent='Верно с первой попытки · '+right+' из '+seen;
   let tried=false,revealed=false;
   function explain(alg=l.alg){
     if(revealed)return;
     revealed=true;
     if(!tried&&mode!=='timer'){seen++;score()}
     h.querySelectorAll('[data-answer],form button,[data-dd="answer"]').forEach(b=>b.disabled=true);
     $('[data-explain]').innerHTML=`<h3>Решение</h3><code>${esc(alg)}</code><p>${esc(l.tip)}</p>${button('open:'+l.id,'К уроку')}`;
     player.dispose();player=mountPlayer($('[data-dd-player]'),{size:n,setup:l.setup,alg,signal});
   }
   function check(alg){
     if(revealed)return;
     if(!tried)seen++;
     try{
       const result=checkFormula(n,l.setup,alg);
       if(!tried)right++;
       $('[role="status"]').textContent='Верно! Можно посмотреть выполнение.';tried=true;explain(result);
     }catch(error){$('[role="status"]').textContent=error.message;tried=true}
     score();
   }
   if(mode!=='timer')score();
   if(mode==='timer')timer($('[data-dd-timer]'),{...c,signal:roundController.signal})(n+'.'+l.id+'.'+formatPolyAlg(l.alg,p));
   if(mode==='memory')$('form').onsubmit=e=>{e.preventDefault();check(e.target.elements.moves.value)};
   h.querySelectorAll('[data-answer]').forEach(b=>b.onclick=()=>{b.disabled=true;check(choices[+b.dataset.answer].alg)});
   $('[data-dd="answer"]').onclick=()=>explain();
   $('[data-dd="again"]').onclick=round;
   h.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;seen=right=0;round()});
 }
 round();
}
