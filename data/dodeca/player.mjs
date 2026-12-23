import {createPolyRenderer} from '../puzzles/poly-renderer.mjs';
import {createPolyInput} from '../puzzles/poly-input.mjs';
import {createPolyPuzzle,parsePolyAlg,invertPolyMove,invertPolyAlg,applyPolyAlg} from '../puzzles/poly-core.mjs';
import {projection,faceView,maskState,home,renderArt} from './art.mjs';

export function createTrack({size,alg='',setup='',state,mask,focus,verifiedEnd}){
  const puzzle=createPolyPuzzle('dodecahedron',size),moves=parsePolyAlg(alg,puzzle);
  const initial=state?Uint32Array.from(state):applyPolyAlg(puzzle.solvedState(),puzzle,setup);
  if(initial.length!==puzzle.faceletCount||initial.some(c=>c>12))throw new RangeError('Размер или цвета позиции не соответствуют модели.');
  const visible=maskState(puzzle,initial,mask??focus),masked=initial!==visible;
  const start={index:0,state:initial,visible};
  let pos=start;
  const end=!masked&&verifiedEnd?.length===initial.length?Uint32Array.from(verifiedEnd):null;
  const last=end?{index:moves.length,state:end,visible:end}:null;
  function seek(index){
    if(!Number.isInteger(index)||index<0||index>moves.length)throw new RangeError('Неверный номер хода.');
    if(Math.abs(index-pos.index)>index)pos=start;
    if(last&&Math.abs(index-pos.index)>moves.length-index)pos=last;
    if(index===pos.index)return;
    const alg=index<pos.index?invertPolyAlg(moves.slice(index,pos.index),puzzle):moves.slice(pos.index,index);
    if(!masked){
      const state=applyPolyAlg(pos.state,puzzle,alg);
      pos={index,state,visible:state};
    }else{
      // Compose one permutation for the entire interval, carrying muted
      // sticker IDs with their pieces in both directions.
      const ids=Uint32Array.from(pos.state,(_,i)=>i),perm=applyPolyAlg(ids,puzzle,alg);
      pos={index,state:perm.map(i=>pos.state[i]),visible:perm.map(i=>pos.visible[i])};
    }
  }
  return {puzzle,moves,masked,seek,get index(){return pos.index;},get state(){return pos.state;},get visible(){return pos.visible;}};
}

// Keep orbit controls usable when WebGL is disabled on a device.
function svgViewer(container,puzzle,refresh,raf,cancelFrame){
  const surface=container.ownerDocument.createElement('div');
  surface.className='ddv-fallback';surface.tabIndex=0;
  container.replaceChildren(surface);
  let frame=0,model=puzzle,camera={...home},state=puzzle.solvedState();
  function draw(){
    if(!frame)frame=raf(()=>{
      frame=0;
      surface.innerHTML=renderArt(model,state,camera,false);
      refresh();
    });
  }
  const input=createPolyInput(surface,{getPuzzle:()=>model,getHit:()=>null,getCamera:()=>camera,keyboardMap:{},
    onOrbit(next){Object.assign(camera,next);draw();},onZoom(distance){camera.distance=distance;draw();}});
  function playMove(move,{duration,signal}){
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{signal.removeEventListener('abort',cancel);resolve();},duration);
      function cancel(){clearTimeout(timer);reject(new DOMException('Отменено','AbortError'));}
      signal.addEventListener('abort',cancel,{once:true});
    });
  }
  return {canvas:surface,setPuzzle(next){model=next;},setState(next){state=next;draw();},getVisualState:()=>camera,
    playMove,resetCamera(){camera={...home};draw();},dispose(){input.dispose();cancelFrame(frame);surface.remove();}};
}

export function mountPlayer(host,options={}){
  const track=createTrack(options),{moves,puzzle}=track,total=moves.length;
  const controller=new AbortController(),{signal}=controller,doc=host.ownerDocument,win=doc.defaultView;
  const raf=win.requestAnimationFrame?.bind(win)??(fn=>win.setTimeout(fn,16));
  const cancelFrame=win.cancelAnimationFrame?.bind(win)??win.clearTimeout.bind(win);
  const el=doc.createElement('div');
  el.className='ddv';
  el.innerHTML=`<div class="ddv-top" ${total?'':'hidden'}>
      <div class="ddv-tokens" aria-label="Ходы алгоритма"></div>
      <span class="ddv-count"></span></div>
    <div class="ddv-stage">
      <div class="ddv-canvas"></div><div class="ddv-labels" aria-hidden="true">${puzzle.hull.map(f=>`<span>${f.id}</span>`).join('')}</div>
    </div>
    <div class="ddv-transport" ${total?'':'hidden'}>
      <input class="ddv-seek" type="range" min="0" max="${total}" step="1" value="0" aria-label="Выполнено ходов">
      <div class="ddv-row">
        <button type="button" data-dv="start">Сначала</button>
        <button type="button" data-dv="back" aria-label="Ход назад" title="Ход назад">←</button>
        <button type="button" data-dv="play">Пуск</button>
        <button type="button" data-dv="next" aria-label="Ход вперёд" title="Ход вперёд">→</button>
        <select aria-label="Скорость ходов">${[.25,.5,.75,1,1.5,2,3].map(x=>`<option value="${x}" ${x===1?'selected':''}>${String(x).replace('.',',')}×</option>`).join('')}</select>
      </div>
    </div>
    <div class="ddv-view">
      <button type="button" data-dv="home">Исходный вид</button>
      <button type="button" data-dv="top">Вид сверху</button>
      <button type="button" data-dv="bottom">Вид снизу</button>
      ${total?'<button type="button" data-dv="face" title="Посмотреть прямо на грань следующего хода">К ходу</button>':''}
      <button type="button" data-dv="labels" aria-pressed="true" aria-label="Метки граней">Метки</button>
      ${track.masked?'<button type="button" data-dv="colors" aria-pressed="false">Все цвета</button>':''}
    </div>
    <div class="ddv-status" role="status" hidden></div>`;
  host.replaceChildren(el);
  const $=s=>el.querySelector(s),btn=id=>$(`[data-dv="${id}"]`);
  const stage=$('.ddv-stage'),canvas=$('.ddv-canvas'),labels=$('.ddv-labels'),strip=$('.ddv-tokens');
  const range=$('.ddv-seek'),count=$('.ddv-count'),rate=$('select'),message=$('.ddv-status');
  let renderer,view=puzzle,viewFace='',all=false,playing=false,task=null,stopAt=total,labelsFrame=0;
  function status(text){message.hidden=!text;message.textContent=text;}
  function activeAxis(){return (moves[track.index]||moves.at(-1))?.axis;}
  function placeLabels(){
    labelsFrame=0;
    if(signal.aborted||labels.hidden||!renderer)return;
    const {project,visible}=projection(view,renderer.getVisualState());
    const w=stage.clientWidth,h=stage.clientHeight;
    for(const f of view.hull){
      const label=labels.children[f.index],show=visible(f);
      label.hidden=!show;
      if(!show)continue;
      const [x,y]=project(f.center);
      label.style.left=(w/2+x*h)+'px';label.style.top=((y+.5)*h)+'px';
      label.classList.toggle('ddv-target',f.id===activeAxis()&&track.index<total);
    }
  }
  function queueLabels(){if(!labelsFrame&&!signal.aborted&&!labels.hidden)labelsFrame=raf(placeLabels);}
  try{
    renderer=createPolyRenderer(canvas,{puzzle,orbitOnly:true,keyboardMap:{},onStatus:status,onCommand:cmd=>{if(cmd==='pause')toggle();}});
  }catch{
    renderer=svgViewer(canvas,puzzle,queueLabels,raf,cancelFrame);
    status('Устройство использует упрощённый вид. Ходы отображаются пошагово.');
  }
  renderer.canvas.setAttribute('aria-label','Додекаэдр. Потяните, чтобы повернуть модель. Два пальца или колесо мыши меняют масштаб.');
  renderer.canvas.addEventListener('pointermove',ev=>{if(ev.buttons||ev.pointerType==='touch')queueLabels();},{signal});
  renderer.canvas.addEventListener('wheel',queueLabels,{signal,passive:true});
  const observer=win.ResizeObserver?new win.ResizeObserver(queueLabels):null;
  observer?.observe(stage);
  function paint(){renderer.setState(all?track.state:track.visible);queueLabels();}
  function notify(){
    if(!signal.aborted)options.onChange?.({index:track.index,total,playing,done:total>0&&track.index===total});
  }
  function update(){
    if(!total||signal.aborted)return;
    const index=track.index,offset=Math.max(0,index-12);
    btn('back').disabled=btn('start').disabled=!index&&!task;
    btn('next').disabled=index===total&&!task;
    btn('play').textContent=playing?'Пауза':index===total?'Ещё раз':index?'Дальше':'Пуск';
    range.value=String(index);
    count.textContent=index+' / '+total;
    strip.replaceChildren(...moves.slice(offset,index+16).map((move,j)=>{
      const i=offset+j,b=doc.createElement('button');
      b.type='button';b.dataset.goto=i+1;b.textContent=move.token;b.title=`Перейти к ходу ${i+1}`;
      if(i<index)b.className='ddv-past';
      if(i===index)b.setAttribute('aria-current','step');
      return b;
    }));
    const current=strip.querySelector('[aria-current]')||strip.lastElementChild;
    if(current)strip.scrollLeft=Math.max(0,current.offsetLeft-strip.clientWidth*.4);
  }
  function interrupt(){
    playing=false;
    task?.abort();task=null;
  }
  function pause(){
    if(signal.aborted)return;
    const active=playing||task;
    interrupt();
    if(active){update();notify();}
  }
  function setView(face=''){
    if(signal.aborted)return;
    pause();
    if(viewFace!==face){
      viewFace=face;view=face?faceView(puzzle,face):puzzle;renderer.setPuzzle(view);paint();
    }
    renderer.resetCamera();queueLabels();
  }
  function seek(target){
    if(signal.aborted||!Number.isInteger(target))return;
    interrupt();stopAt=total;track.seek(Math.max(0,Math.min(target,total)));
    paint();update();notify();
  }
  async function step(dir=1,loop=false){
    if(!loop){interrupt();stopAt=total;}
    const next=track.index+dir;
    if(task||signal.aborted||next<0||next>total){if(!signal.aborted&&!loop)update();return;}
    const current=new AbortController();task=current;
    const move=dir>0?moves[track.index]:invertPolyMove(moves[next],puzzle);
    const duration=(Math.abs(move.turns)===2?780:540)/Number(rate.value);
    try{
      await renderer.playMove(move,{duration,signal:current.signal});
      if(current.signal.aborted||signal.aborted)return;
      track.seek(next);
    }catch(error){
      if(!current.signal.aborted&&!signal.aborted){pause();paint();status('Поворот прерван. Повторите ход.');}
      return;
    }
    task=null;
    if(next===stopAt||next===total)playing=false;
    paint();update();notify();
    if(loop&&playing)step(1,true);
  }
  function run(end){
    if(signal.aborted||!total)return;
    interrupt();stopAt=end;playing=true;update();notify();
    if(playing)step(1,true);
  }
  function play(){
    if(!total||playing)return;
    if(track.index===total)seek(0);
    run(track.index<stopAt?stopAt:total);
  }
  function toggle(){playing?pause():play();}
  function drill(start,end){
    if(!Number.isInteger(start)||!Number.isInteger(end)||start<1||start>end||end>total)return false;
    seek(start-1);run(end);return true;
  }
  const actions={start:()=>seek(0),back:()=>step(-1),next:()=>step(1),play:toggle,home:()=>setView(),top:()=>setView('A'),bottom:()=>setView('L'),face:()=>setView(activeAxis()),
    labels(){labels.hidden=!labels.hidden;btn('labels').setAttribute('aria-pressed',String(!labels.hidden));queueLabels();},
    colors(){pause();all=!all;btn('colors').setAttribute('aria-pressed',String(all));paint();}};
  el.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(button?.dataset.goto)seek(Number(button.dataset.goto));
    else actions[button?.dataset.dv]?.();
  },{signal});
  range.addEventListener('input',()=>seek(Number(range.value)),{signal});
  win.addEventListener('rg2:pause',pause,{signal});
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)pause();},{signal});
  function dispose(){
    if(signal.aborted)return;
    controller.abort();interrupt();observer?.disconnect();cancelFrame(labelsFrame);
    renderer.dispose();el.remove();options.signal?.removeEventListener('abort',dispose);
  }
  options.signal?.addEventListener('abort',dispose,{once:true});
  paint();update();
  if(options.top)setView('A');
  if(options.signal?.aborted)dispose();else if(options.autoplay)play();
  return {dispose,pause,play,drill,seek,resetView:()=>setView(),getState:()=>track.state.slice(),
    get index(){return track.index;},get length(){return total;},get playing(){return playing;}};
}
