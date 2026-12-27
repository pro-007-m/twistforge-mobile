import {art} from './art.mjs';
import {lessonsFor} from './lessons.mjs';
import {dimension,nameFor,validSize,decodePaint,encodePaint,puzzleFor,load} from './state.mjs';

const root='MAIN_DODECA',kind='dodecahedron';
const choices=[
 [2,'Киломинкс','Только углы. Расположите и разверните их без опоры на центры.'],
 [3,'Мегаминкс','Звезда, пары, ромбы и последний слой на двенадцати гранях.'],
 [4,'Мастер Киломинкс','Научитесь сопоставлять части ребра без средней детали.'],
 [5,'Гигаминкс','Используйте середину ребра как ориентир для двух крыльев.'],
 [6,'Чётные от 6×6','Для всех чётных размеров до 20×20. Собирайте симметричные группы.'],
 [7,'Нечётные от 7×7','Для всех нечётных размеров до 19×19. Работайте от середины к краям.']
];
const title=n=>nameFor(n)+' '+dimension(n);
const visual=(n,setup='',focus='all',top=false)=>`<span class="dd-art">${art(n,setup,focus,top)}</span>`;
const button=(id,label,primary=false)=>`<button type="button" class="dd-btn${primary?' dd-primary':''}" data-dd="${id}">${label}</button>`;
const groupTitles={basics:'Основы',method:'Пошаговая сборка',speed:'Скоростная сборка'};
function switcher(){
 return `<nav class="py-switch" aria-label="Головоломка"><button data-dd="cubes">Кубики</button><button data-dd="pyramids">Пирамидки</button><button aria-pressed="true" disabled>Додекаэдры</button><button data-dd="skewb" aria-label="Решатель для скьюбов">Скьюбы</button><button data-dd="mods">Модификации 3×3</button><button data-dd="other">Другие головоломки</button></nav>`;
}
function picker(h,c){
 const last=load('last');
 const resume=!c.solver&&validSize(last?.size)&&lessonsFor(last.size).find(l=>l.id===last.id);
 h.innerHTML=`${c.solver?switcher():''}
 <header class="dd-hero"><div><div class="eyebrow">${c.solver?'Пошаговый решатель':'Школа TwistForge'}</div>
 <h1>${c.solver?'Выберите додекаэдр':'Додекаэдры'}</h1>
 <p>${c.solver?'Укажите размер, затем введите скрамбл или задайте положение поворотами.':'Выберите свою модель. В каждом уроке можно разобрать движения по шагам и отработать короткую связку на реальной головоломке.'}</p>
 <div class="dd-actions">${resume?button('resume','Продолжить · '+c.esc(resume.title),true):button('size:3',c.solver?'Решить Мегаминкс':'Открыть Мегаминкс',true)}
 ${button('custom','Свой размер · 2–20')}</div></div>${visual(3,"D E D' E'")}</header>
 <section class="dd-panel dd-pick" hidden><label for="dd-size">Выберите размер</label><div class="dd-sizes" id="dd-size">${Array.from({length:19},(_,i)=>button('size:'+(i+2),dimension(i+2))).join('')}</div></section>
 <div class="dd-grid">${choices.map(([n,label,text])=>`<button type="button" class="dd-choice" data-dd="size:${n}">${visual(n)}
 <span><small>${n<6?dimension(n):n===6?'6 · 8 · 10 · 12 · 14 · 16 · 18 · 20':'7 · 9 · 11 · 13 · 15 · 17 · 19'}</small><strong>${label}</strong><span>${text}</span></span>${c.icon('arrow')}</button>`).join('')}</div>`;
 h.querySelector('[data-dd="custom"]').onclick=e=>{
   const panel=h.querySelector('.dd-pick');panel.hidden=!panel.hidden;
   e.currentTarget.setAttribute('aria-expanded',String(!panel.hidden));
   if(!panel.hidden)panel.querySelector('button').focus({preventScroll:true});
 };
 if(resume)h.querySelector('[data-dd="resume"]').onclick=()=>c.open(resume.id,last.size);
}
function hub(h,c){
 const {size:n,lessons,esc}=c;
 const finished=lessons.filter(l=>load('done.'+n+'.'+l.id)).length;
 const next=lessons.find(l=>!load('done.'+n+'.'+l.id))||lessons[0];
 h.innerHTML=`<div class="dd-line"><button class="back-link" data-dd="root">← Все додекаэдры</button>
 <label>Размер <select aria-label="Размер додекаэдра">${Array.from({length:19},(_,i)=>`<option value="${i+2}" ${n===i+2?'selected':''}>${dimension(i+2)}</option>`).join('')}</select></label></div>
 <header class="dd-hero"><div><div class="eyebrow">${n%2?'Нечётная модель':'Чётная модель'} · пройдено ${finished} из ${lessons.length}</div><h1>${title(n)}</h1>
 <p>${choices[Math.min(n-2,4+n%2)][2]}</p><div class="dd-actions">
 ${button('open:'+next.id,finished===0?'Начать обучение':finished===lessons.length?'Повторить курс':'Продолжить',true)}
 ${button('solve','Решатель')}${button('virtual','Свободная сборка')}${button('practice','Тренировка')}</div></div>${visual(n)}</header>
 ${Object.entries(groupTitles).map(([group,label])=>`<h2>${label}</h2><div class="dd-grid">${lessons.filter(l=>l.group===group).map(l=>{
   const done=load('done.'+n+'.'+l.id);
   return `<article class="dd-tile">${c.star(l.id)}<button type="button" class="dd-choice" data-dd="open:${l.id}">${visual(n,l.setup,l.focus,/OLL|PLL/.test(l.title))}
    <span><small>${String(lessons.indexOf(l)+1).padStart(2,'0')}${done?' · Пройдено ✓':''}</small><strong>${esc(l.title)}</strong><span>${esc(l.summary)}</span></span></button></article>`;
 }).join('')}</div>`).join('')}`;
 h.querySelector('select').onchange=e=>c.home(Number(e.target.value));
}
export async function mount(host,ctx){
 const {signal,navigate,solver,source,item,icon,favorites,esc}=ctx;
 const size=validSize(ctx.size)?ctx.size:0;
 const home=n=>navigate({type:'phase',id:root,...(validSize(n)?{size:n}:{})});
 const open=(id,n=size)=>navigate({type:'item',id,size:n});
 const dest=(tool,n,setup,state)=>navigate({type:'tool',id:tool,kind,...(n?{size:n}:{}),...(setup?{scramble:setup}:{}),...(state?{paint:encodePaint(state)}:{}),...(tool==='virtual-puzzles'?{source:'dodeca'}:{})});
 const solve=(n=size,setup,state)=>dest('solver',n,setup,state);
 const virtual=(n=size,setup,state)=>dest('virtual-puzzles',n,setup,state);
 const practice=()=>navigate({type:'phase',id:root,size,source:'practice'});
 const lessons=size&&!solver?lessonsFor(size):[];
 const star=id=>{
   const standard=ctx.phases.get(id.split('-')[0])?.dodecaSize;
   const key=standard===size?id:'dd:'+size+':'+id;
   return `<button type="button" class="card-favorite" aria-label="Избранное" aria-pressed="${favorites.has(key)}" data-favorite="${esc(key)}">${icon('star')}</button>`;
 };
 const lesson=lessons.find(l=>l.id===item?.id);
 const c={...ctx,size,lessons,lesson,open,home,solve,virtual,practice,star,button,visual,heading:title(size)};
 host.addEventListener('click',e=>{
   const cmd=e.target.closest('[data-dd]')?.dataset.dd;
   if(!cmd)return;
   const [action,value]=cmd.split(':');
   switch(action){
    case 'other':return navigate({type:'tool',id:'solver',kind:'other'});
    case 'mods':return navigate({type:'tool',id:'solver',kind:'mods'});
    case 'skewb':return navigate({type:'tool',id:'solver',kind:'skewb'});
    case 'cubes':return navigate({type:'tool',id:'solver'});
    case 'pyramids':return navigate({type:'tool',id:'solver',kind:'pyramid'});
    case 'root':return home(0);
    case 'course':return home(size);
    case 'size':return solver?solve(+value):home(+value);
    case 'open':return open(value);
    case 'practice':return practice();
    case 'solve':return solve(size,lesson?.setup);
    case 'virtual':return virtual(size,lesson?.setup);
   }
 },{signal});
 if(!size)return picker(host,c);
 if(solver){
   const {mountSolver}=await import('./solver.mjs');
   if(signal.aborted)return;
   const dispose=await mountSolver(host,{...ctx,size,setup:ctx.scramble||'',state:ctx.paint?decodePaint(puzzleFor(size),ctx.paint):undefined,
      openSize:n=>solve(n),openVirtual:virtual,onCourse:n=>home(n||size)});
   if(typeof dispose==='function'){if(signal.aborted)dispose();else signal.addEventListener('abort',dispose,{once:true})}
   return;
 }
 if(item&&!lesson){
   if(validSize(item.dodecaSize)&&item.dodecaSize!==size)return open(item.id,item.dodecaSize);
   return home(size);
 }
 if(lesson||source==='practice'){
   const ui=await import('./study.mjs');
   if(!signal.aborted)return lesson?ui.study(host,c):ui.practice(host,c);
 }else hub(host,c);
}
