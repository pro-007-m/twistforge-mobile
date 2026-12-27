import {puzzleFor,cover,diagram,maskState} from './art.mjs';
import {player} from './player.mjs';
import {applyPolyAlg as apply} from '../puzzles/poly-core.mjs';
import {examples,cards} from './cases.mjs';
import {cases3} from './engine.mjs';

const root='MAIN_PYRAMINX',sizes=[2,3,4,5,6,7,8,9];
const label=n=>n+'×'+n;
const sizeTitle=n=>n===2?'Mini':n===3?'Pyraminx':n===4?'Master':'Пирамидка';
const count=(n,forms)=>n+' '+forms[n%100>=11&&n%100<=14?2:n%10===1?0:n%10>=2&&n%10<=4?1:2];
const sub=n=>n===2?'Четыре независимые вершины':n===3?'Классика · LBL, L4E, Top-First':n===4?'Master · два пути сборки':count(2*n-5,['часть','части','частей'])+' на ребре · '+count((n-3)**2,['центр','центра','центров'])+' на грани';
const phaseFor=n=>n===2?'PY_MINI':n===3?'PYRAMINX':n===4?'PYRAMINX_4X4':'PY_BIG';
function favorite(c,i){
 if(!i)return '';
 const id=i.pyrSize===c.size?i.id:'pyr:'+c.size+':'+i.id,saved=c.favorites.has(id);
 return `<button type="button" class="card-favorite ${saved?'active':''}" aria-label="Избранное" aria-pressed="${saved}" data-favorite="${id}">${c.icon('star')}</button>`;
}
const tile=(target,title,body,image,note,star='')=>`<article class="fc-tile"><button data-py="${target}">${image}<span><small>${note}</small><b>${title}</b><span>${body}</span></span></button>${star}</article>`;
function picker(h,c){
 const solve=c.solver;
 h.innerHTML=`${solve?'<div class="py-switch"><button data-py="cubes">Кубики</button><button aria-pressed="true" disabled>Пирамидки</button><button data-py="dodeca">Додекаэдры</button><button data-py="skewb" aria-label="Решатель для скьюбов">Скьюбы</button><button data-py="mods">Модификации 3×3</button><button data-py="other">Другие головоломки</button></div>':''}
 <header class="fc-hero"><div><div class="eyebrow">${solve?'Решатель':'Школа TwistForge'}</div><h1>${solve?'Выберите размер':'Пирамидки'}</h1>
 <p>${solve?'Укажите число треугольников вдоль ребра. Затем введите скрамбл или раскрасьте грани. Для 3×3 доступна камера.':'Начните с классической пирамидки или выберите число делений на ребре своей модели.'}</p>
 <div class="fc-actions"><button class="fc-primary" data-py="n:3">${solve?'Решить 3×3':'Открыть 3×3'}</button><button data-py="custom">Свой размер · до 20</button></div></div>${cover(3)}</header>
 <form hidden class="fc-page fc-actions" data-order><label>Размер от 2 до 20 <input type="number" inputmode="numeric" min="2" max="20" required value="10"></label><button class="fc-primary">Открыть</button></form>
 <div class="fc-grid py-sizes">${sizes.map(n=>tile('n:'+n,sizeTitle(n)+' '+label(n),sub(n),cover(n),'')).join('')}</div>`;
 h.querySelector('[data-order]').onsubmit=e=>{e.preventDefault();c.choose(e.currentTarget.querySelector('input').valueAsNumber);};
}
function showHub(h,c){
 const n=c.size,p=c.p,links=[phaseFor(n)];
 if(n===3)links.push('KEYHOLE','PY_METHODS','PY_L4E');
 let resume;
 try{const id=localStorage.getItem('twistforge.pyramid.last.'+n);resume=links.flatMap(k=>c.phases.get(k).items).find(i=>i.id===id);}catch{}
 const group=(id,i)=>{
  const phase=c.phases.get(id),item=c.phases.get(root).items.find(t=>t.target_phase===id);
  const title=id==='PY_BIG'?'Сборка '+label(n):phase.title;
  const desc=({PYRAMINX:'Кончики, основание, установка рёбер и пять финишей L3E.',KEYHOLE:'Соберите блок у вершины и используйте свободное место.',PY_METHODS:'V-First, интуитивный L4E, One Flip и Oka.',PY_L4E:'Все 35 рисунков, свои формулы и замеры.',PYRAMINX_4X4:'Крылья, составные рёбра, поворот оси и циклы центров.',PY_MINI:'Как прочитать положение четырёх кончиков и повернуть их.',PY_BIG:'Отдельные группы деталей, крылья и центры на вашей модели.'})[id];
  const alg=n===2?"l u'":n===3?[examples[0],"L' R' L R","U' L B U B' R","R U' R' U' R U' R'"][i]:"3Rw' L 3Rw L'";
  return tile('phase:'+id,title,desc,cover(n,apply(p.solvedState(),p,alg)),id==='PY_L4E'?'35 ситуаций':'Уроки · '+phase.items.length,favorite(c,item));
 };
 const art=a=>cover(n,apply(p.solvedState(),p,n===2?"l u'":a),'turn');
 h.innerHTML=`<button class="back-link" data-py="menu">← Все размеры</button>
 <header class="fc-hero"><div><div class="eyebrow">${sizeTitle(n)} · ${label(n)}</div><h1>Пирамидка ${label(n)}</h1>
 <p>${n===3?'Пройдите первую сборку, сравните методы и проверьте себя на незнакомой позиции.':n===4?'Соберите Master по слоям или сведите её к классической пирамидке.':n===2?'Освойте повороты вершин и попробуйте выполнить их по памяти.':'Выберите любую деталь на схеме и проследите за её движением в своём слое.'}</p>
 <div class="fc-actions"><button class="fc-primary" data-py="${resume?'lesson:'+resume.id:'walk'}">${resume?'Продолжить · '+resume.title:'Первая сборка'}</button><button data-py="solve">Решатель ${label(n)}</button><button data-py="virtual">Виртуальная модель</button></div></div>${cover(n)}</header>
 <section class="fc-grid">${links.map(group).join('')}
 ${n===3?tile('inspect','Инспекция','Сравните четыре основания и спланируйте первые ходы за 15 секунд.',art(examples[1]),'Ускорения'):''}
 ${n>=4?tile('map','Карта слоёв','Выберите треугольник, чтобы выделить родственные детали и выполнить пробный ход.',art("R' 3Lw R 3Lw'"),'Модель'):''}
 ${n===4?tile('reduce','Редукция','Объедините части рёбер, решите основу как 3×3 и завершите центры.',art("3Rw L'"),'Второй путь'):''}
 ${tile('practice','Тренировки','Узнайте ситуацию по граням. Откройте формулу и повторите её на время.',art("R U' L"),'Распознавание')}
 ${tile('blind','Сборка вслепую','Изучите азбуку, запомните последовательность и проверьте воспроизведение.',art("B R' U"),'Память')}
 ${resume?tile('walk','Первая сборка','Разберите пример от перемешанной позиции до последнего хода.',cover(n),'По шагам'):''}
 </section>`;
}
function list(h,c){
 const {phase,size:n,p}=c,isSet=phase.id==='PY_L4E';
 const deck=isSet?cases3(p).l4e:null;
 h.innerHTML=c.top()+`<header class="fc-heading"><div class="eyebrow">Пирамидка ${label(n)}</div><h1>${phase.title}</h1>
 <div class="fc-actions"><button class="fc-primary" data-py="lesson:${phase.items[0].id}">Открыть первый урок</button><button data-py="practice">Распознавание</button><button data-py="solve">Решатель</button></div></header>
 <div class="${isSet?'py-set':'fc-grid'}">${phase.items.map((item,k)=>{
  let card=deck?.[k];
  if(!card&&!['inspect','map'].includes(item.topic))card=cards(p,item)[0];
  const state=apply(p.solvedState(),p,card?.setup||examples[0]);
  const image=isSet?diagram(p,state):cover(n,state,'turn');
  return tile('lesson:'+item.id,item.title,isSet?'':item.summary,image,isSet?'':String(k+1).padStart(2,'0'),favorite(c,item));
 }).join('')}</div>`;
}
export async function mount(host,ctx){
 const {signal,navigate,solver,source,item,phase}=ctx;
 let n=Number(ctx.size)||0;
 if(phase&&phase.id!==root&&(phase.id==='PY_BIG'?n<5||n>20:n!==phase.pyrSize))n=phase.pyrSize;
 if(!Number.isInteger(n)||n<2||n>20)n=0;
 const choose=size=>navigate(solver?{type:'tool',id:'solver',kind:'pyramid',size}:{type:'phase',id:root,size});
 const hub=source=>navigate({type:'phase',id:root,size:n,...(source?{source}:{}),...(source==='practice'&&phase?.id==='PY_L4E'?{q:'PY_L4E'}:{})});
 const solve=(scramble='',method='',state)=>navigate({type:'tool',id:'solver',kind:'pyramid',size:n,source:method,scramble,paint:state?.join('')});
 const virtual=(scramble='',state)=>navigate({type:'tool',id:'virtual-puzzles',kind:'pyramid',size:n,source:'pyramid',scramble,paint:state?.join('')});
 const lesson=(id,k=0)=>navigate({type:'item',id,size:n,...(k?{source:'example-'+k}:{})});
 const c={...ctx,size:n,choose,hub:()=>hub(),back:()=>choose(),solve,virtual,lesson,method:source,
   player:(el,opts)=>player(n,el,{...opts,signal}),star:i=>favorite(c,i),
   top:()=>`<div class="fc-top"><button class="back-link" data-py="hub">← Пирамидка ${label(n)}</button>${item?favorite(c,item):''}</div>`};
 host.classList.add('four-course');
 host.addEventListener('click',e=>{
  const b=e.target.closest('[data-py]');if(!b)return;
  const [action,id]=b.dataset.py.split(':');
  switch(action){
   case 'dodeca':return navigate({type:'tool',id:'solver',kind:'dodecahedron'});
   case 'other':return navigate({type:'tool',id:'solver',kind:'other'});
    case 'mods':return navigate({type:'tool',id:'solver',kind:'mods'});
    case 'skewb':return navigate({type:'tool',id:'solver',kind:'skewb'});
    case 'cubes':return navigate({type:'tool',id:'solver'});
   case 'custom':{const f=host.querySelector('[data-order]');f.hidden=!f.hidden;if(!f.hidden){f.querySelector('input').focus();f.querySelector('input').select();}return;}
   case 'menu':return choose();
   case 'n':return choose(+id);
   case 'phase':return navigate({type:'phase',id,size:n});
   case 'lesson':return lesson(id);
   case 'solve':return solve();
   case 'virtual':return virtual();
   case 'hub':return hub();
   default:return hub(action);
  }
 },{signal});
 if(!n)return picker(host,c);
 c.p=puzzleFor(n);
 if(ctx.paint&&ctx.paint.length===c.p.faceletCount&&/^[0-3]+$/.test(ctx.paint))c.initialState=Uint8Array.from(ctx.paint,Number);
 if(solver){const mod=await import('./solver.mjs');if(!signal.aborted)return mod.mountSolver(host,c);return;}
 if(item)try{localStorage.setItem('twistforge.pyramid.last.'+n,item.id);}catch{}
 if(!item&&phase?.id!==root)return list(host,c);
 if(!item&&source==='blind'){const mod=await import('./blind.mjs');if(!signal.aborted)return mod.mountBlind(host,c);return;}
 if(item||['inspect','practice','walk','reduce','map'].includes(source)){
  const mod=await import('./study.mjs');if(!signal.aborted)return mod.study(host,c);return;
 }
 return showHub(host,c);
}
