// The preview and virtual puzzle use the same scene, move parser and permutations.
export function preview(host,adapter,moves,{signal,esc,toast,compact=false}){
  const n=moves.length,{size,kind}=adapter.spec;
  const $=s=>host.querySelector(s);
  let pos=n,scene=null,current,playing=false,animating=false,epoch=0,stopped=false,loading=false;
  const ctrl=(cmd,label,text)=>`<button type="button" data-player="${cmd}" aria-label="${label}" title="${label}">${text}</button>`;
  const note=kind==='cube'?'Белый сверху · зелёный спереди · красный справа':kind==='pyramid'?'U · L · R · B — вершины. Строчная буква поворачивает только кончик.':'A–L — обозначения граней TwistForge. Один поворот равен 72°.';
  host.innerHTML=`<div class="tc-sequence" aria-label="Скрамбл">${moves.map((m,i)=>`<button type="button" data-move="${i+1}" aria-label="Ход ${i+1} · ${esc(adapter.format(m))}">${esc(adapter.format(m))}</button>`).join('')}</div>
    <div class="tc-note">${note}</div>
    <details class="tc-scene" ${compact?'':'open'}><summary>3D-модель · <span data-count></span></summary>
    <div class="tc-preview"></div><div class="tc-center tc-player">
      ${ctrl('start','Начальная позиция','↤')}${ctrl('prev','Ход назад','←')}
      ${ctrl('play','Воспроизвести','Пуск')}${ctrl('next','Ход вперёд','→')}${ctrl('end','После всех ходов','↦')}
      ${ctrl('camera','Сбросить ракурс','Ракурс')}
      <select aria-label="Скорость воспроизведения"><option>0.5×</option><option selected>1×</option><option>2×</option><option>4×</option></select>
    </div><input aria-label="Номер хода" type="range" min="0" max="${n}" value="${n}" step="1">
    <p class="tc-note" data-transfer hidden></p></details>`;
  const list=$('.tc-sequence'),box=$('details'),strip=$('.tc-player'),slider=$('input');
  const paint=()=>{
    slider.value=pos;$('[data-count]').textContent=`${pos} / ${n}`;
    const info=$('[data-transfer]');
    info.hidden=pos===n;
    if(!info.hidden)info.textContent=pos?`В другой инструмент перейдёт позиция после хода ${pos}. Кнопка ↦ вернёт полный скрамбл.`:'Сейчас головоломка собрана. Сделайте хотя бы один ход для передачи позиции.';
    const play=$('[data-player=play]');
    play.textContent=playing?'Пауза':pos===n?'Повторить':'Пуск';
    play.setAttribute('aria-label',play.textContent);play.title=play.textContent;
    for(const cmd of ['start','prev'])$(`[data-player=${cmd}]`).disabled=!pos;
    for(const cmd of ['end','next'])$(`[data-player=${cmd}]`).disabled=pos===n;
    list.querySelector('[aria-current]')?.removeAttribute('aria-current');
    const active=list.children[pos-1];
    if(active&&box.open){
      active.setAttribute('aria-current','step');
      const y=active.getBoundingClientRect().top-list.getBoundingClientRect().top;
      if(y<0||y+active.offsetHeight>list.clientHeight)list.scrollTop+=y-list.clientHeight/2;
    }
  };
  function pause(){
    epoch++;playing=false;animating=false;
    if(scene&&current)scene.setState(current);
    paint();
  }
  async function load(){
    if(loading||scene||stopped||!box.open)return;
    loading=true;
    try{
      const {createRenderer}=await (kind==='cube'?import('../puzzles/renderer.mjs'):import('../puzzles/poly-renderer.mjs'));
      if(stopped||!box.open)return;
      const frame=$('.tc-preview');
      scene=createRenderer(frame,{size,puzzle:adapter.puzzle,orbitOnly:true,quality:'auto',mobile:matchMedia('(pointer:coarse)').matches,onStatus:toast});
      scene.canvas.setAttribute('aria-label','Перетащите для осмотра, измените масштаб двумя пальцами или колёсиком');
      pos=0;current=adapter.solved();seek(Number(slider.value));
    }catch(e){if(!stopped){$('.tc-preview').textContent='3D-модель недоступна на этом устройстве. Последовательность можно скопировать.';strip.hidden=true;slider.hidden=true;}}
    finally{loading=false;}
  }
  function seek(target){
    if(!scene){pos=target;paint();return;}
    epoch++;playing=false;animating=false;
    if(target<pos/2){current=adapter.solved();pos=0;}
    while(pos>target)current=adapter.apply(current,adapter.inverse(moves[--pos]));
    while(pos<target)current=adapter.apply(current,moves[pos++]);
    scene.setState(current);paint();
  }
  async function step(d,continuous=false){
    if(!scene||stopped)return;
    if(animating)pause();
    if(continuous&&pos===n)seek(0);
    const run=++epoch;
    playing=continuous;paint();
    try{
      do{
        if(pos+d<0||pos+d>n)break;
        const move=d>0?moves[pos]:adapter.inverse(moves[pos-1]);
        animating=true;
        const speed=parseFloat($('select').value);
        await scene.playMove(move,{duration:matchMedia('(prefers-reduced-motion: reduce)').matches?40:410/speed,signal});
        if(stopped||run!==epoch)return;
        current=adapter.apply(current,move);
        scene.setState(current);pos+=d;animating=false;paint();
      }while(playing&&pos<n);
    }catch(e){if(!stopped&&e.name!=='AbortError')toast?.(e.message);}
    finally{if(!stopped&&run===epoch){playing=false;animating=false;paint();}}
  }
  strip.onclick=e=>{
    const cmd=e.target.closest('button')?.dataset.player;
    if(!scene)return;
    if(cmd==='play')return playing?pause():step(1,true);
    if(cmd==='camera')return scene.resetCamera();
    if(cmd==='start'||cmd==='end')return seek(cmd==='end'?n:0);
    if(cmd==='prev'||cmd==='next')step(cmd==='prev'?-1:1);
  };
  list.onclick=e=>{
    const target=+e.target.closest('[data-move]')?.dataset.move;
    if(!target)return;
    box.open=true;seek(target);load();
  };
  slider.oninput=()=>seek(+slider.value);
  box.ontoggle=()=>{if(!stopped){if(box.open){load();paint();scene?.resize();}else seek(n);}};
  paint();load();
  const dispose=()=>{
    if(stopped)return;
    stopped=true;epoch++;scene?.dispose();scene=null;
    signal?.removeEventListener('abort',dispose);
  };
  signal?.addEventListener('abort',dispose,{once:true});
  return {dispose,get position(){return box.open?pos:n;},pause(){if(playing||animating)pause();}};
}
