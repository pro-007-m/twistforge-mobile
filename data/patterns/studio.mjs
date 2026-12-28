import {parseAlg,applyMove,solvedState,isSolved} from '../puzzles/core.mjs';
import {adapt,expand,replay,choices} from './engine.mjs';
import {turns,sizeMenu,dimensions,thumbnail,makeModel} from './view.mjs';
import {player} from './player.mjs';
import {editor} from './editor.mjs';

const key='twistforge.patterns.v1';
const filters={tab:'all',group:'',search:''};
function getOwn(){
  try{
    const rows=JSON.parse(localStorage.getItem(key));
    if(Array.isArray(rows))return rows.filter(r=>r&&/^own-[\w-]+$/.test(r.id)&&typeof r.title==='string'&&typeof r.formula==='string'&&Number.isInteger(r.n)&&r.n>=2&&r.n<=50);
  }catch{}
  return [];
}
function saveOwn(rows){
  try{localStorage.setItem(key,JSON.stringify(rows));}
  catch{throw Error('Не удалось записать узор на устройство. Скопируйте формулу и освободите место.');}
}
function collection(phase,n){
  const list=[],seen=new Set();
  for(const item of phase.items){
    if(item.editor)continue;
    const state=expand(item.patternFaces,n);
    if(n===2&&(isSolved(state,n)||seen.has(state.join(''))))continue;
    if(n===2)seen.add(state.join(''));
    list.push({...item,n,state,options:choices(item.variants.map(s=>adapt(s,n)),n)});
  }
  return list;
}
function personal(row){
  const state=replay(row.n,row.formula);
  return {...row,own:true,state,options:choices([row.formula],row.n),group:'Мои узоры'};
}
export function mount(host,ctx){
  const {phase,item,route,signal,navigate,icon,favorites}=ctx;
  host.className='pt-studio';
  const toolbar=document.querySelector('#workspace .toolbar');
  if(toolbar){
    const adjust=()=>host.style.setProperty('--pt-sticky',Math.ceil(toolbar.getBoundingClientRect().height)+'px');
    const observer=new ResizeObserver(adjust);
    observer.observe(toolbar);adjust();
    signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
  }
  const params=route.params||{},mine=getOwn(),find=id=>mine.find(r=>r.id===id);
  const own=find(params.own),edit=find(params.edit);
  const requested=Number(route.size);
  const n=own?.n||edit?.n||(Number.isInteger(requested)&&requested>=2&&requested<=50?requested:3);
  const built=collection(phase,n);
  const gallery=(size=n)=>navigate({type:'phase',id:phase.id,size});
  function open(row){
    navigate({type:'item',id:row.own?'PATTERNS-16':row.id,size:row.n,...(row.own?{params:{own:row.id}}:{})});
  }
  function create(base,formula){
    const params=base?.own?{edit:base.id}:base?{base:base.id,variant:base.options.findIndex(o=>o.formula===formula)}:{};
    navigate({type:'item',id:'PATTERNS-16',size:base?.n||n,params});
  }
  const star=row=>`<button class="pt-star card-favorite" aria-label="Избранное · ${ctx.esc(row.title)}" aria-pressed="${favorites.has(row.id)}" data-favorite="${row.id}">${icon('star')}</button>`;
  const env={...ctx,n,built,mine,host,gallery,open,create,star,filters,
    q:sel=>host.querySelector(sel),all:sel=>[...host.querySelectorAll(sel)],
    back:`<button class="pt-back" data-gallery>${icon('back')} Все узоры</button>`,
    goCube:(size,scramble)=>navigate({type:'tool',id:'virtual-puzzles',kind:'cube',size,source:'patterns',scramble}),
    remove(id){if(favorites.has(id))ctx.toggleFavorite?.(id);saveOwn(getOwn().filter(r=>r.id!==id));filters.tab='mine';gallery();},
    store(data){
      const rows=getOwn().filter(r=>r.id!==data.id);
      saveOwn([data,...rows]);
      Object.assign(filters,{tab:'mine',search:'',group:''});
      open({...data,own:true});
    }};
  if(!item)return showGallery(env);
  if(item.editor&&!params.own){
    const base=built.find(row=>row.id===params.base);
    editor(env,edit,edit?.formula||base?.options[params.variant]?.formula||base?.options[0].formula||'');
  }else{
    let row;
    try{row=own?personal(own):built.find(r=>r.id===item.id);}catch{}
    if(row)player(env,row);
    else{
      host.innerHTML=env.back+'<p>Узор недоступен для этого размера или был удалён.</p>';
    }
  }
  env.q('[data-gallery]').onclick=()=>gallery();
}

function showGallery(env){
  const {host,n,signal,filters,mine,built,open,create,star,esc,icon,q,all,favorites}=env;
  const groups=[...new Set(built.map(r=>r.group))];
  if(!groups.includes(filters.group))filters.group='';
  const tabs=[['all','Галерея'],['stars','Избранное'],['mine','Мои узоры']];
  host.innerHTML=`<header class="pt-hero">
    <div><div class="pt-kicker">TwistForge · Мастерская</div><h1>Узоры на кубике</h1>
    <p>Выберите рисунок, разберите его по ходам или создайте свой.</p>
    <div class="pt-tools"><button class="pt-primary" data-create>＋ Создать узор</button>${sizeMenu(n)}</div></div>
    <canvas aria-hidden="true"></canvas></header>
    <div class="pt-filter"><div class="pt-switch">${tabs.map(([id,label])=>`<button data-tab="${id}">${label}</button>`).join('')}</div>
    <div class="pt-fields"><select aria-label="Серия" data-group><option value="">Все серии</option>${groups.map(g=>`<option>${esc(g)}</option>`).join('')}</select>
    <input type="search" aria-label="Поиск по узорам" placeholder="Найти узор" maxlength="80"></div></div>
    <div class="pt-count"><span></span><span class="pt-hover-hint">Наведите на куб, чтобы увидеть сборку</span></div>
    <div class="pt-grid"></div>`;
  const featured=built.find(x=>x.id==='PATTERNS-2')||built[0];
  thumbnail(q('.pt-hero canvas'),featured.state,n);
  q('[data-create]').onclick=()=>create();
  q('.pt-size select').onchange=e=>{filters.tab='all';env.gallery(+e.target.value);};
  q('[data-group]').value=filters.group;
  q('[data-group]').onchange=e=>{filters.group=e.target.value;draw();};
  q('input').value=filters.search;
  q('input').oninput=e=>{filters.search=e.target.value;draw();};
  all('[data-tab]').forEach(button=>button.onclick=()=>{
    filters.tab=button.dataset.tab;filters.search=q('input').value='';filters.group=q('[data-group]').value='';draw();
  });

  // One WebGL context is shared across all hover previews.
  let timer,active,renderer,previewSize;
  // Defer offscreen grids. Each 50×50 card has 7,500 visible stickers.
  const pending=new WeakMap();
  const thumbnails=new IntersectionObserver(entries=>{
    for(const entry of entries){
      if(!entry.isIntersecting)continue;
      const canvas=entry.target,row=pending.get(canvas);
      if(row&&canvas.isConnected)thumbnail(canvas,row.state,row.n);
      thumbnails.unobserve(canvas);
    }
  },{rootMargin:'350px'});
  const box=document.createElement('span');box.className='pt-hover';
  function stop(){
    clearTimeout(timer);active?.abort();active=null;box.remove();
  }
  signal.addEventListener('abort',()=>{stop();thumbnails.disconnect();renderer?.dispose();},{once:true});
  async function preview(card,row){
    stop();
    const run=active=new AbortController();
    try{
      card.append(box);
      if(!renderer)renderer=makeModel(box,row.n);
      else if(previewSize!==row.n)renderer.setPuzzle(row.n);
      previewSize=row.n;
      renderer.resize();renderer.resetCamera();
      let state=solvedState(row.n);renderer.setState(state);
      const seq=parseAlg(row.options[0].formula,row.n);
      for(const move of seq){
        if(run.signal.aborted)return;
        await renderer.playMove(move,{duration:Math.max(100,Math.min(290,2800/seq.length)),signal:run.signal});
        if(run.signal.aborted)return;
        state=applyMove(state,row.n,move);renderer.setState(state);
      }
    }catch{if(!run.signal.aborted)stop();}
  }
  function draw(){
    stop();
    thumbnails.disconnect();
    const own=filters.tab==='mine';
    q('[data-group]').hidden=own;
    q('.pt-size').hidden=own;
    q('.pt-hover-hint').hidden=own&&!mine.length;
    all('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===filters.tab)));
    const text=filters.search.trim().toLowerCase().replaceAll('ё','е');
    const rows=(own?mine.flatMap(row=>{try{return [personal(row)];}catch{return [];}}):built).filter(row=>
      (filters.tab!=='stars'||favorites.has(row.id))&&(!filters.group||row.group===filters.group||own)&&
      (row.title+' '+row.group+' '+dimensions(row.n)).toLowerCase().replaceAll('ё','е').includes(text));
    q('.pt-count span').textContent=(own?'Все размеры':dimensions(n))+'   ·   Узоров '+rows.length;
    q('.pt-grid').innerHTML=rows.map((row,i)=>`<article class="pt-card">
      <button class="pt-tile" data-pattern="${row.id}"><span class="pt-meta">${own?dimensions(row.n):esc(row.group)}</span>
      <span class="pt-cover"><canvas aria-hidden="true"></canvas></span>
      <strong>${esc(row.title)}</strong><small>${turns(row.options[0].count)}</small></button>${star(row)}</article>`).join('')||
      `<div class="pt-empty">${text||filters.group?'По этому запросу узоров нет.':own?'Сохраните первый рисунок в конструкторе. Он появится здесь.':'Нажмите звезду на карточке узора, чтобы добавить его сюда.'}</div>`;
    all('.pt-tile').forEach((card,i)=>{
      const row=rows[i],cover=card.querySelector('.pt-cover');
      if(row.n<8)thumbnail(cover.firstChild,row.state,row.n);
      else{pending.set(cover.firstChild,row);thumbnails.observe(cover.firstChild);}
      card.onclick=()=>open(row);
      if(matchMedia('(hover:hover) and (prefers-reduced-motion:no-preference)').matches){
        card.onpointerenter=()=>{stop();timer=setTimeout(()=>preview(cover,row),240);};
        card.onpointerleave=stop;
      }
    });
    if(filters.tab==='stars')all('[data-favorite]').forEach(b=>b.onclick=()=>queueMicrotask(()=>{if(!signal.aborted)draw();}));
  }
  draw();
}
