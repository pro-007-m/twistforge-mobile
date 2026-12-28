import {applyAlg,applyMove,parseAlg,invertAlg,invertMove,solvedState} from '../puzzles/core.mjs';
import {modelArea,zoomPanel,dimensions,turns} from './view.mjs';
import {reverse} from './engine.mjs';

export function player(env,row){
  const {host,signal,q,all,star,esc,copy,back,goCube,create,remove,toast}=env;
  const {n,options,state,title,own}=row;
  const home=solvedState(n);
  let pick=0,backward=false,pos=0,moves,current,job,playing=false;
  host.innerHTML=`<div class="pt-player">${back}
    <header class="pt-head"><div><div class="pt-kicker">${dimensions(n)} · ${esc(row.group)}</div><h1>${esc(title)}</h1></div>
    ${star(row)}<button data-edit>${own?'Редактировать':'В конструктор'}</button></header>
    <div class="pt-split">
      <section class="pt-panel pt-view">
        <div class="pt-tools"><b data-progress></b><button data-camera>Исходный вид</button></div>
        <div class="pt-scene"></div><p class="pt-tip">Поверните куб, чтобы рассмотреть рисунок</p>
        <input aria-label="Ход" type="range" min="0" data-position>
        <div class="pt-controls"><button data-start aria-label="К началу">↤</button><button data-prev aria-label="Предыдущий ход">←</button>
        <button data-play class="pt-primary">Смотреть</button><button data-next aria-label="Следующий ход">→</button><button data-end aria-label="К концу">↦</button></div>
        <label class="pt-speed">Скорость <input type="range" min="0.25" max="3" step="0.25" value="1" aria-label="Скорость"><output>1×</output></label>
      </section>
      <div class="pt-stack">
        <section class="pt-panel">
          <div class="pt-switch"><button data-build>Собрать узор</button><button data-undo>Вернуть куб</button></div>
          <p data-grip></p>
          ${options.length>1?`<div class="pt-options">${options.map((opt,i)=>`<button data-option="${i}">${opt.label} <small>${turns(opt.count)}</small></button>`).join('')}</div>
          <p class="pt-tip">Сравнение вариантов по числу ходов и удобству хвата. Повороты R и U получают приоритет.</p>`:''}
          <div class="pt-tools"><h2 data-count></h2><button data-copy>Копировать</button></div>
          <div class="pt-moves"></div>
          <div class="pt-tools"><button data-virtual>Открыть на виртуальном кубе ↗</button>
          ${own?'<button data-delete>Удалить</button>':''}</div>
          ${row.credit?`<p class="pt-tip">Идея узора · ${esc(row.credit)}</p>`:''}
        </section>
        <section class="pt-panel"><h2>Все грани</h2><div class="pt-net"></div>${zoomPanel(n)}</section>
      </div>
    </div></div>`;
  const model=modelArea(host,n,signal);
  const position=q('[data-position]'),play=q('[data-play]'),speed=q('.pt-speed input');
  let from=-1;
  function refresh(){
    model.show(current);
    position.value=String(pos);
    q('[data-progress]').textContent=(pos===moves.length?(backward?'Куб собран':'Узор собран'):pos===0?'Начало':'Ход')+' · '+pos+' / '+moves.length;
    play.textContent=playing?'Пауза':pos===moves.length?'Смотреть':'Играть';
    q('[data-prev]').disabled=q('[data-start]').disabled=!pos;
    q('[data-next]').disabled=q('[data-end]').disabled=pos===moves.length;
    const start=moves.length>160?Math.max(0,Math.min(moves.length-100,pos-40)):0;
    if(start!==from){
      from=start;
      q('.pt-moves').innerHTML=moves.slice(start,start+160).map((m,i)=>`<button data-step="${i+start+1}" aria-label="Ход ${i+start+1} · ${esc(m.token)}">${esc(m.token)}</button>`).join('');
    }
    const focus=q('[data-step="'+pos+'"]');
    all('[data-step]').forEach(b=>b.setAttribute('aria-pressed',String(b===focus)));
    if(focus){
      const box=q('.pt-moves');
      if(focus.offsetTop<box.scrollTop||focus.offsetTop+focus.offsetHeight>box.scrollTop+box.clientHeight)
        box.scrollTop=Math.max(0,focus.offsetTop-20);
    }else q('.pt-moves').scrollTop=0;
  }
  function stop(){
    playing=false;job?.abort();job=null;
  }
  signal.addEventListener('abort',stop,{once:true});
  function seek(k){
    stop();
    k=Math.max(0,Math.min(k,moves.length));
    const begin=backward?state:home,finish=backward?home:state;
    if(!k)current=begin;
    else if(k===moves.length)current=finish;
    else if(Math.abs(k-pos)<Math.min(k,moves.length-k)){
      current=applyAlg(current,n,k>pos?moves.slice(pos,k):invertAlg(moves.slice(k,pos),n));
    }else current=k<moves.length-k?applyAlg(begin,n,moves.slice(0,k)):applyAlg(finish,n,invertAlg(moves.slice(k),n));
    pos=k;refresh();
  }
  async function run(dir,auto){
    stop();
    if(auto&&pos===moves.length)seek(0);
    const task=job=new AbortController();
    playing=auto;
    if(auto)play.textContent='Пауза';
    try{
      while(!task.signal.aborted&&(dir===1?pos<moves.length:pos>0)){
        const move=dir===1?moves[pos]:invertMove(moves[pos-1],n);
        await model.animate(move,{duration:(move.turns===2?720:510)/Number(speed.value),signal:task.signal});
        if(task.signal.aborted)return;
        current=applyMove(current,n,move);pos+=dir;refresh();
        if(!auto)break;
      }
    }catch(error){if(!task.signal.aborted)toast(error.message);}
    finally{if(job===task){stop();refresh();}}
  }
  function set(index,rev){
    stop();pick=index;backward=rev;from=-1;
    const raw=options[pick].formula;
    moves=parseAlg(rev?reverse(raw,n):raw,n);
    position.max=String(moves.length);
    q('[data-count]').textContent=turns(moves.length);
    q('[data-grip]').textContent=rev?'Начните с готового узора в показанном положении. Ходы вернут куб в исходное состояние.':'Начните с собранного куба. Белая грань сверху, зелёная спереди, красная справа.';
    q('[data-build]').setAttribute('aria-pressed',String(!rev));
    q('[data-undo]').setAttribute('aria-pressed',String(rev));
    all('[data-option]').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===pick)));
    seek(rev?0:moves.length);
  }
  q('[data-build]').onclick=()=>set(pick,false);
  q('[data-undo]').onclick=()=>set(pick,true);
  all('[data-option]').forEach((b,i)=>b.onclick=()=>set(i,backward));
  play.onclick=()=>{if(playing){stop();refresh();}else run(1,true);};
  position.oninput=()=>seek(+position.value);
  speed.oninput=()=>q('.pt-speed output').textContent=speed.value+'×';
  q('[data-start]').onclick=()=>seek(0);
  q('[data-prev]').onclick=()=>run(-1,false);
  q('[data-next]').onclick=()=>run(1,false);
  q('[data-end]').onclick=()=>seek(moves.length);
  q('[data-edit]').onclick=()=>create(row,options[pick].formula);
  q('[data-virtual]').onclick=()=>goCube(n,options[pick].formula);
  q('[data-copy]').onclick=()=>copy(moves.map(m=>m.token).join(' '));
  q('.pt-moves').onclick=e=>{if(e.target.dataset.step)seek(+e.target.dataset.step);};
  if(own)q('[data-delete]').onclick=e=>{
    if(e.currentTarget.dataset.sure){
      try{remove(row.id);}catch(error){toast(error.message);}
    }else{
      const b=e.currentTarget;
      b.dataset.sure='1';b.textContent='Подтвердить удаление';
      setTimeout(()=>{delete b.dataset.sure;b.textContent='Удалить';},4500);
    }
  };
  document.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.repeat||e.target.closest('input,textarea,select,[contenteditable=true]'))return;
    if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();run(e.key==='ArrowRight'?1:-1,false);}
    if(e.code==='Space'&&!e.target.closest('button')){e.preventDefault();play.click();}
  },{signal});
  set(0,false);
}
