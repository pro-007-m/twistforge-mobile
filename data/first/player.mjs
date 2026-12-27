import {applyAlg,applyMove,centers,parseAlg,invertAlg,EDGE_FACELETS,CORNER_FACELETS} from '../solver/core.mjs';
import {findPiece,colors} from './engine.mjs';
export const palette=['#f8f8fa','#f52a32','#00c853','#ffe600','#ff7a00','#1565e8','#8995a8'];
export function grip(s){return [31,4,22,13].map((i,n)=>colors[s[i]]+' '+['снизу','сверху','спереди','справа'][n]).join(' · ');}
function marks(t){
  const indices=[...findPiece(t.before,t.focus),...findPiece(t.before,t.also)];
  return indices.map(index=>({index,role:'target'}));
}
export function masked(t){
  const s=t.before,show=new Set([4,13,22,31,40,49,...marks(t).map(m=>m.index)]);
  for(const p of [...EDGE_FACELETS,...CORNER_FACELETS]){
    const bottom=p.some(i=>s[i]===s[31]),top=p.some(i=>s[i]===s[4]);
    const visible={
      flower:bottom&&p.length===2,cross:bottom&&p.length===2,layer:bottom,middle:!top,
      topCross:top&&p.length===2,face:top,edges:top&&p.length===2,corners:top&&p.length===3
    }[t.code]??true;
    if(visible)for(const i of p)if(t.code!=='face'&&t.code!=='topCross'||s[i]===s[4])show.add(i);
  }
  return s.map((color,i)=>show.has(i)?color:6);
}
// U row 0 borders B. F row 0 touches U row 2. R col 0 touches F col 2.
export function diagram(s,label='Исходное положение'){
  const faces=[[0,1,.48,-1,.48,51,2],[18,1,.48,0,1.08,3,25.04],[9,1,-.48,0,1.08,51,48.08]];
  return `<svg class="fs-art" role="img" aria-label="${label}" viewBox="0 0 102 104">${faces.map(([start,...matrix])=>`<g transform="matrix(${matrix.join(' ')})">${Array.from({length:9},(_,j)=>`<rect x="${j%3*16+.45}" y="${Math.floor(j/3)*16+.45}" width="15.1" height="15.1" rx="1.85" fill="${palette[s[start+j]]}"/>`).join('')}</g>`).join('')}</svg>`;
}
const fmt=t=>t.replaceAll("'","′");
const dir=a=>a.endsWith('2')?'на 180°':a.endsWith("'")?'против часовой':'по часовой';
function describe(a){
  const side={U:'Верхнюю грань',R:'Правую грань',F:'Переднюю грань',L:'Левую грань',D:'Нижнюю грань',B:'Заднюю грань',x:'Весь куб, как R',M:'Средний слой, как L'};
  return (a.startsWith('Rw')?'Два правых слоя':side[a[0]])+' · '+dir(a);
}
export function player(host,t,renderer,{complete=()=>{},demo=true,signal}={}){
  const $=sel=>host.querySelector(sel);
  const controller=new AbortController(),life=controller.signal;
  let run=null,playing=false,manual=!demo,history=[],busy=false,muted=masked(t).includes(6),hint=false;
  let autoPause=true;
  const keys=['R','U','F','L','D','B',...new Set(t.moves.map(m=>m.replace(/[2']/g,'')).filter(m=>!['R','U','F','L','D','B'].includes(m)))];
  const btn=(act,text,cl='')=>`<button type="button" class="fs-btn ${cl}" data-fs="${act}">${text}</button>`;
  host.innerHTML=`<div class="fs-line fs-tabs">${btn('show','Показ') }${btn('self','Сам')}<span class="fs-counter"></span></div>
    <div class="fs-tape" aria-label="Последовательность ходов"></div><div class="fs-model"></div>
    <div class="fs-desc" aria-live="polite"></div>
    <div class="fs-line fs-controls">${btn('back','← Ход') }${btn('play','Пуск','fs-main')}${btn('next','Ход →')}${btn('reset','Сначала')}</div>
    ${t.cuts?.length?'<label class="fs-split"><input type="checkbox" checked> Пауза между связками</label>':''}
    <div class="fs-hand" hidden><div class="fs-keys" aria-label="Вращения">${['',"'","2"].flatMap(s=>keys.map(k=>`<button data-turn="${k+s}" class="fs-btn">${fmt(k+s)}</button>`)).join('')}</div>
    <div class="fs-line fs-controls">${btn('undo','Отменить ход')}${btn('hint','Подсказка')}${btn('check','Проверить','fs-main')}</div></div>
    <div class="fs-tools">${btn('view','К виду ходов') }${muted?btn('mask','Все цвета'):''}<label>Темп <select aria-label="Скорость показа"><option value="800">0,6×</option><option value="480" selected>1×</option><option value="240">2×</option></select></label></div>`;
  $('.fs-keys').style.setProperty('--count',keys.length);
  const pad=$('.fs-model'), tape=$('.fs-tape'), msg=$('.fs-desc');
  if($('.fs-split input'))$('.fs-split input').onchange=e=>{autoPause=e.target.checked;};
  const current=()=>applyAlg(t.before,history);
  function paint(){
    delete msg.dataset.result;
    const seq=manual?history:t.moves;
    const i=history.length;
    const state=current();
    renderer.setState(muted?applyAlg(masked(t),history):state);
    const positions=applyAlg(Uint8Array.from({length:54},(_,n)=>n),history);
    renderer.setHighlights?.(marks(t).map(m=>({...m,index:positions.indexOf(m.index)})));
    tape.innerHTML=seq.length?seq.map((a,n)=>`<span class="${!manual&&t.cuts?.includes(n+1)?'fs-group ':''}${n<i?'fs-past':n===i?'fs-now':''}">${fmt(a)}</span>`).join(''):'Сделайте первый ход';
    const cur=tape.querySelector('.fs-now')||tape.lastElementChild;
    if(cur)tape.scrollLeft=cur.offsetLeft-tape.clientWidth/2+cur.offsetWidth/2;
    $('.fs-counter').textContent=manual?'Ходов · '+i:i+' / '+seq.length;
    if($('.fs-split'))$('.fs-split').hidden=manual;
    $('.fs-hand').hidden=!manual;$('.fs-controls').hidden=manual;
    for(const k of ['show','self'])$('[data-fs="'+k+'"]').setAttribute('aria-pressed',String((k==='self')===manual));
    $('[data-fs=play]').textContent=playing?'Пауза':i===seq.length?'Повторить':'Пуск';
    $('[data-fs=next]').disabled=i>=seq.length;
    $('[data-fs=back]').disabled=$('[data-fs=undo]').disabled=!i;
    if(manual){
      const onTrack=history.every((a,n)=>a===t.moves[n]);
      msg.textContent=hint?(onTrack&&t.moves[i]?fmt(t.moves[i])+' · '+describe(t.moves[i]):'Сверьте результат или вернитесь к началу примера.'):'Попробуйте сами и проверьте результат.';
    }else msg.textContent=i<seq.length?describe(seq[i]):'Готово. Сверьте результат и повторите сами.';
  }
  function stop(){
    playing=false;run?.abort();run=null;busy=false;
  }
  async function turn(a,back=false){
    if(busy||!a)return;
    const action=run=new AbortController();busy=true;
    try{
      await renderer.animateMove(a,{duration:manual?175:Number($('select').value),signal:action.signal});
      if(action!==run||life.aborted)return;
      if(back)history.pop();else history.push(a);
      hint=false;
    }catch(error){if(error.name!=='AbortError'){stop();msg.textContent='Не удалось показать ход. Повторите пример.';}}
    finally{if(action===run&&!life.aborted){busy=false;paint();}}
  }
  async function perform(act){
    if(act==='show'||act==='self'||act==='reset'){
      stop();if(act!=='reset')manual=act==='self';history=[];hint=false;renderer.resetCamera();paint();return;
    }
    if(act==='view'){renderer.resetCamera();return;}
    if(act==='play'&&playing){playing=false;$('[data-fs=play]').textContent='Пуск';return;}
    if(busy)return;
    if(act==='mask'){muted=!muted;$('[data-fs=mask]').textContent=muted?'Все цвета':'Только важное';paint();}
    if(act==='hint'){hint=true;paint();}
    if(act==='undo'||act==='back')await turn(invertAlg(history.slice(-1))[0],true);
    if(act==='next')await turn(t.moves[history.length]);
    if(act==='play'){
      if(history.length===t.moves.length)history=[];
      playing=true;paint();
      while(!life.aborted&&playing&&history.length<t.moves.length){
        await turn(t.moves[history.length]);
        if(playing&&autoPause&&t.cuts?.includes(history.length)){
          playing=false;paint();$('[data-fs=play]').textContent='Продолжить';break;
        }
      }
      if(!life.aborted&&playing){playing=false;paint();}
    }
    if(act==='check'){
      const state=current();
      const ok=t.test(state)&&centers(state).every((c,i)=>c===t.after[9*i+4]);
      msg.textContent=ok?'Верно! Цель достигнута.':'Пока не совпало. Проверьте хват и нужные детали.';
      msg.dataset.result=ok?'ok':'retry';if(ok)complete(state,[...history]);
    }
  }
  host.onclick=e=>{
    const button=e.target.closest('button');
    if(button?.dataset.turn&&manual)turn(button.dataset.turn);
    else if(button?.dataset.fs)perform(button.dataset.fs);
  };
  document.addEventListener('keydown',e=>{
    if(!manual||e.metaKey||e.repeat||e.target.matches('input,textarea,select,[contenteditable]')||!host.isConnected)return;
    const key=e.code.replace(/^Key/,'');
    const k=key==='X'&&keys.includes('x')?'x':key;
    if(!keys.includes(k))return;
    e.preventDefault();turn(k+(e.ctrlKey?"'":e.altKey||e.shiftKey?'2':''));
  },{signal:life});
  const dispose=()=>{controller.abort();stop();host.onclick=null;};
  signal?.addEventListener('abort',dispose,{once:true});
  return {pad,paint,dispose};
}
