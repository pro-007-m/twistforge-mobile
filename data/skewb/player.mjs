import * as standard from './engine.mjs';
import {stage} from './render.mjs';

function player(host,{id,model,signal,settings,toast,esc,copy,onChange=()=>{},onFinish=()=>{}}){
  const {solved,apply,moves,describe,inverse,isSolved}=model||standard;
  const $=s=>host.querySelector(s),keys=moves(id);
  let input=solved(id),steps=[],state=input,index=0,busy=false,running=false,frame=0,free=false;
  let special=false,groups=[],marks=[],hint='',manual=false,speed=1;
  const abort=()=>{cancelAnimationFrame(frame);busy=running=false;};
  signal.addEventListener('abort',abort,{once:true});
  host.innerHTML=`<div class="sk-view"><div class="sk-seq" aria-label="Последовательность"></div>
    <div class="sk-stage"><canvas tabindex="0" aria-label="Модель головоломки. Перетащите для вращения"></canvas>
    <div class="sk-zoom"><button data-act="plus" aria-label="Приблизить">+</button><button data-act="minus" aria-label="Отдалить">−</button></div>
    <button data-act="home" class="sk-reset">Исходный вид</button>
    ${model?.frameScene&&id!==model.domino&&id!=='GEAR'?'<button data-act="frame" class="sk-reset sk-frame" title="Те же ходы на обычном кубе. Метки на центрах показывают их поворот." aria-pressed="false">Каркас 3×3</button>':''}</div>
    <div class="sk-hint"></div>
    <div class="sk-controls">
      <button data-act="rewind" title="В начало">↤</button><button data-act="prev" aria-label="Предыдущий ход">←</button>
      <button class="primary" data-act="play">Пуск</button><button data-act="next" aria-label="Следующий ход">→</button>
      <button data-act="copy">Копия</button></div>
    <div class="sk-speed"><label>Скорость <input type="range" min=".5" max="3" step=".25" value="1"></label><output>1×</output>
      <label data-hold><input type="checkbox" checked> Автопауза</label></div>
    <div class="sk-movebox" hidden>
      <div class="sk-row"><button data-act="rotate" aria-pressed="false">Осмотр</button><button data-act="undo">Отменить ход</button></div>
      <div class="sk-keys${model?.ring?.(id)?' sk-ring-keys':''}">${keys.map(t=>`<button data-key="${t}" title="${esc(describe(id,t))}">${t}</button>`).join('')}</div>
      <p class="sk-muted">Свайп по детали делает ход. Чтобы осмотреть модель, тяните за фон или включите «Осмотр». Для обратного хода удерживайте Ctrl. ${model?.ring?.(id)?'U и D поворачивают слои. Клавиша / делает срез.':id==='PENTACLE'?'Shift и буква вращают диск. Для слоя нажмите букву без Shift.':model?(id==='GEAR'?'Одна буква даёт полуоборот внешней грани.':'Shift и буква дают полуоборот.'):'Две буквы набирайте подряд. Если первая сама задаёт ход, удерживайте Shift при её вводе.'}</p>
    </div></div>`;
  const canvas=$('canvas'),painter=stage(canvas,{model,signal,settings,onMove:playMove,canMove:()=>free&&!manual&&!busy,toast});
  function labels(){
    const seq=$('.sk-seq');
    seq.innerHTML=steps.length?groups.map(({name,start,end})=>`<span class="sk-brace">${esc(name)}</span>`+
      steps.slice(start,end).map((token,i)=>`<button data-step="${start+i}">${token}</button>`).join('')).join(''):'<span class="sk-muted">Ходы появятся здесь</span>';
    $('[data-hold]').hidden=!marks.length;
  }
  function update(){
    if(free&&model?.legal){
      const cut=host.querySelector('[data-key="/"]');
      if(cut){cut.disabled=busy||!model.legal(state,'/');cut.title=cut.disabled?'Разрез перекрыт углом':describe(id,'/');}
    }
    const current=free?index-1:Math.min(index,steps.length-1);
    const group=groups.find(g=>current>=g.start&&current<g.end);
    const seq=$('.sk-seq');
    for(const b of seq.querySelectorAll('button')){
      b.classList.toggle('past',Number(b.dataset.step)<index);
      b.classList.toggle('active',Number(b.dataset.step)===current);
    }
    const now=seq.querySelector('.active');
    if(now)seq.scrollTop=now.offsetTop-seq.clientHeight/2+now.offsetHeight/2;
    $('[data-act=play]').textContent=running?'Пауза':index===steps.length&&index?'Повторить':index?'Дальше':'Пуск';
    for(const b of host.querySelectorAll('[data-act=undo],[data-act=prev],[data-act=rewind]'))b.disabled=!index||busy;
    $('[data-act=next]').disabled=index>=steps.length||busy;
    $('[data-act=play]').disabled=!steps.length;
    $('[data-act=copy]').disabled=!steps.length||special;
    $('.sk-hint').textContent=hint||(free?(model?.obstruction?.(state)?'Срез закрыт углом '+model.obstruction(state)+' слоя':isSolved(state)?'Собрано':'Проведите по детали или нажмите на ход'):steps.length?
      (index===steps.length?(isSolved(state)?'Готово · головоломка собрана':'Последний ход выполнен'):`${index+1}/${steps.length} · ${steps[index]} · ${special?'частичный поворот до совмещения разрезов':describe(id,steps[index])}`):'Вращайте модель, чтобы рассмотреть детали');
    onChange({index,total:steps.length,group,state,busy,free});
  }
  function start({from=solved(id),tokens=[],sections=[],interactive=false,caption='',pause=0,jumble=false}={}){
    abort();special=jumble;painter.jumble(null);painter.highlight(null);index=0;free=interactive;input=from;state=from;steps=tokens.slice();
    groups=sections.length?sections.map(s=>({...s})):[{name:caption||'Ходы',start:0,end:steps.length}];
    marks=groups.slice(1).map(s=>s.start);
    if(pause>0&&pause<steps.length)marks.push(pause);
    hint='';$('.sk-movebox').hidden=!free;$('.sk-speed').hidden=free;$('.sk-controls').hidden=free;
    labels();painter.draw(state,null,0);if(special)painter.jumble(0);update();
  }
  function jump(n){
    abort();hint='';index=Math.max(0,Math.min(n,steps.length));state=special?input:apply(input,steps.slice(0,index));if(special)painter.jumble(index/8);
    painter.draw(state,null,0);update();
  }
  function animate(token,dir,cb){
    busy=true;hint='';painter.highlight(null);update();
    const length=(free?300:690)*(id==='PENTACLE'&&/^[URFDLB]/.test(token)?1.5:1)*(id==="GHOST"&&(isSolved(state)||isSolved(apply(state,[token])))?1.6:1)/speed,startTime=performance.now();
    function tick(time){
      const frac=Math.min(1,Math.max(0,(time-startTime)/length));
      if(frac<1){const t=frac*frac*(3-2*frac);if(special)painter.jumble((index+dir*t)/8);else painter.draw(state,token,t);frame=requestAnimationFrame(tick);return;}
      if(!special)state=apply(state,[token]);index+=dir;if(special)painter.jumble(index/8);busy=false;
      cb?.();painter.draw(state,null,0);
      if(!free&&dir>0&&index===steps.length){running=false;if(!special)onFinish(state);}
      if(running&&marks.includes(index)&&$('[data-hold] input').checked){running=false;hint=special?'Два лепестка выступают. Нажмите «Дальше» для возврата.':'Пауза · проверьте положение деталей и нажмите «Дальше»';}
      update();
      if(running&&index<steps.length)frame=requestAnimationFrame(()=>{if(running)step(1);});
    }
    frame=requestAnimationFrame(tick);
  }
  function step(dir){
    if(busy||dir>0&&index>=steps.length||dir<0&&index<=0)return;
    const token=!special&&dir<0?inverse(id,[steps[index-1]])[0]:steps[index];
    animate(token,dir,free&&dir<0?()=>{steps.pop();groups[0].end=steps.length;labels();}:null);
  }
  function playMove(t){
    if(!free||busy||!keys.includes(t))return;
    if(model?.legal&&!model.legal(state,t)){toast('Срез перекрыт. Сместите угол '+model.obstruction(state)+' слоя.');return;}
    if(steps.length>=500)return toast('Достигнут предел одной записи в 500 ходов.');
    steps.push(t);groups[0].end=steps.length;labels();
    animate(t,1,()=>{if(isSolved(state))onFinish(state);});
  }
  function play(){
    if(running){running=false;update();return;}
    if(busy||!steps.length||free)return;
    if(index===steps.length)jump(0);
    running=true;hint='';step(1);
  }
  const action={play,rewind:()=>jump(0),prev:()=>{running=false;step(-1);},next:()=>{running=false;step(1);},
    copy:()=>copy(steps.join(' ')),home:()=>painter.reset(),plus:()=>painter.zoom(1.13),minus:()=>painter.zoom(1/1.13),
    rotate:()=>{manual=!manual;$('[data-act=rotate]').setAttribute('aria-pressed',String(manual));update();},
    frame:()=>{
      const b=$('[data-act=frame]'),active=b.getAttribute('aria-pressed')!=='true';
      b.setAttribute('aria-pressed',String(active));b.textContent=active?'К модели':'Каркас 3×3';
      painter.mechanism(active);
    },
    undo:()=>step(-1)};
  host.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.key)playMove(b.dataset.key);
    if(b.dataset.step!==undefined&&!free){jump(+b.dataset.step);step(1);}
    if(b.dataset.act)action[b.dataset.act]?.();
  },{signal});
  $('.sk-speed input').oninput=e=>{speed=+e.target.value;$('output').textContent=speed+'×';};
  function showKey(b,show){
    if(!free||busy)return;
    const t=show?b.dataset.key:null;
    if(t&&model?.legal&&!model.legal(state,t))return;
    hint=t?t+' · '+describe(id,t):'';painter.highlight(t);update();
  }
  for(const b of host.querySelectorAll('[data-key]')){
    b.onpointerenter=e=>{if(e.pointerType==='mouse')showKey(b,true);};b.onpointerleave=()=>showKey(b,false);
  }
  let prefix='',last=0;
  document.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.repeat||e.target.closest?.('input,textarea,select,[contenteditable=true]'))return;
    if(!free){
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();running=false;step(e.key==='ArrowRight'?1:-1);}
      return;
    }
    const k=e.code.match(/^Key([A-Z])$/)?.[1];
    if(model?.ring?.(id)){
      const t=model.keyboard(id,k,e);
      if(t){e.preventDefault();playMove(t);}return;
    }
    if(!k)return;
    if(id==='PENTACLE'&&keys.includes(k)){
      e.preventDefault();playMove((e.shiftKey?k.toLowerCase():k)+(e.ctrlKey?"'":""));return;
    }
    if(model){
      if(!keys.some(t=>t[0]===k))return;
      e.preventDefault();
      playMove(keys.includes(k+'2')&&(e.shiftKey||!keys.includes(k))?k+'2':k+(e.ctrlKey?"'":""));return;
    }
    if(performance.now()-last>1500)prefix='';
    let code=prefix+k;
    if(!keys.some(t=>t.startsWith(code)))code=k;
    prefix='';
    if(!keys.some(t=>t.startsWith(code)))return;
    e.preventDefault();
    if(keys.includes(code)&&!(e.shiftKey&&keys.some(t=>t.length===2&&!t.endsWith("'")&&t.startsWith(code)))){
      playMove(code+(e.ctrlKey&&id!=='CLOVER'?"'":''));
    }else{prefix=code;last=performance.now();hint=code+' …  Выберите вторую букву';update();}
  },{signal});
  return {start,jump,play,get state(){return state;},get busy(){return busy;},get trace(){return steps.slice(0,index);}};
}

export {player};
