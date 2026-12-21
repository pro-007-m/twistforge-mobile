import {applyPolyAlg as apply,formatPolyAlg as format,parsePolyAlg} from '../puzzles/poly-core.mjs';
import {diagram,maskState,names,palette} from './art.mjs';
import {analyze3,solve3} from './engine.mjs';
import {examples,groupKey} from './cases.mjs';
import {fresh} from './solver-model.mjs';
import {notes} from './notes.mjs';

export function layerMap(h,c){
 const {p,size:n,signal}=c;
 h.innerHTML=c.top()+`<header class="fc-heading"><div class="eyebrow">${n}×${n} · Устройство</div><h1>Карта слоёв</h1><p>Нажмите на треугольник. Подсветятся детали на такой же глубине относительно четырёх вершин.</p></header>
 <div class="py-pair"><div><div class="fc-actions"><label>Ось <select data-axis>${p.axes.map(a=>`<option>${a.id}</option>`).join('')}</select></label><button data-rotate>Выполнить ход</button></div><div data-map></div></div>
 <div class="fc-page"><h2 data-piece></h2><p data-info></p><div data-board></div><div class="fc-actions"><button data-py="lesson:${n===4?'PYRAMINX_4X4-2':'PY_BIG-1'}">К упражнениям →</button></div></div></div>`;
 const $=s=>h.querySelector(s),s=p.solvedState(),groups=p.facelets.map(f=>groupKey(p,f.index));
 let v,i=p.facelets.find(f=>f.faceIndex===3&&groups[f.index].startsWith('Крылья')).index;
 function draw(){
  v?.destroy();
  const group=groups[i],mask=new Set(groups.flatMap((k,j)=>k===group?[j]:[]));
  $('[data-piece]').textContent=group.split(' · ')[0];
  const ax=$('[data-axis]').value,depth=p.layerFor(ax,i)+1;
  const token=depth===n?ax+'v':depth===1?ax.toLowerCase():depth===2?ax:depth+ax+'w';
  $('[data-info]').textContent=`Слой ${depth} из ${n} от ${ax}. ${depth===n?'Полный перехват':'Поворот от вершины до выбранного слоя'} — ${token}. Расстояния по осям от 1 до ${n} · ${p.axes.map(a=>a.id+' '+(p.layerFor(a.id,i)+1)).join(' · ')}.`;
  $('[data-board]').innerHTML=diagram(p,maskState(p,s,mask));
  $('[data-board] [data-facelet="'+i+'"]').classList.add('py-selected');
  v=c.player($('[data-map]'),{state:s,alg:token,mask,onSticker:j=>{if(!v.index){i=j;draw();}else c.toast('Верните модель в начало или выберите деталь на схеме.');}});
 }
 $('[data-axis]').onchange=draw;
 $('[data-rotate]').onclick=()=>v.play();
 $('[data-board]').onclick=e=>{const cell=e.target.closest('[data-facelet]');if(cell){i=+cell.dataset.facelet;draw();}};
 draw();
}

export function inspect(h,c){
 const {p,signal}=c;
 h.innerHTML=c.top()+`<header class="fc-heading"><div class="eyebrow">Ускорения · V-First</div><h1>Выбор основания</h1><p>За 15 секунд найдите два соседних ребра одного основания. Сравните длину начала и всего решения, включая последние четыре ребра. Кончики считаются отдельно.</p><details class="py-how"><summary>Как убрать лишние ходы</summary><p>${notes('inspect',3)[1]}</p></details></header>
 <div class="py-pair"><div><div data-model></div><div class="fc-page"><label>Скрамбл<input data-scramble value="${examples[2]}"></label><div class="fc-actions"><button data-show>Применить</button><button data-random>Другой скрамбл</button></div></div></div>
 <div class="fc-page"><h2>Инспекция</h2><div class="fc-actions"><button class="fc-primary" data-start>Начать · 15 с</button><button data-reveal>Сравнить</button></div><div data-pick class="fc-actions"></div><p data-msg role="status"></p><div data-results></div></div></div>`;
 const $=s=>h.querySelector(s);
 let v,timer,setup,state,chosen;
 function stop(){clearInterval(timer);$('[data-start]').textContent='Начать · 15 с';}
 signal.addEventListener('abort',stop,{once:true});
 function reset(){
  stop();
  try{
   const moves=parsePolyAlg($('[data-scramble]').value,p);
   if(moves.length>2000)throw new Error('Слишком много ходов.');
   setup=format(moves,p);state=apply(p.solvedState(),p,setup);
  }catch(e){$('[data-msg]').textContent=e.message;return false;}
  v?.destroy();v=c.player($('[data-model]'),{state});
  $('[data-msg]').textContent='Выберите цвет основания.';chosen=null;
  $('[data-results]').innerHTML='';
  $('[data-pick]').innerHTML=names.map((s,i)=>`<button data-base="${i}"><i style="background:${palette[i]}"></i>${s}</button>`).join('');
  return true;
 }
 function reveal(){
  stop();
  const rows=analyze3(p,state).sort((a,b)=>a.total-b.total||a.moves-b.moves);
  $('[data-msg]').textContent=chosen==null?'Первым показан самый короткий план V + L4E.':'Выбрано основание · '+names[chosen]+'. Разница с кратчайшим планом · '+(rows.find(x=>x.color===chosen).total-rows[0].total)+'.';
  $('[data-results]').innerHTML=rows.map(({base,color,setup:a,moves,total})=>`<button data-starting="${base}" aria-pressed="${color===chosen}"><b>${names[color]} · ${moves} + ${total-moves} = ${total}</b><code>${a||'V уже готова'}</code></button>`).join('')+'<p>Нажмите на план, чтобы проиграть его целиком. Следите за свободным местом уже на последнем ходе V.</p><div class="fc-actions"><button data-compare>Сравнить методы в решателе</button></div>';
  $('[data-compare]').onclick=()=>c.solve(setup,'auto');
 }
 $('[data-pick]').onclick=e=>{const b=e.target.closest('[data-base]');if(b){chosen=+b.dataset.base;reveal();}};
 $('[data-results]').onclick=e=>{const b=e.target.closest('[data-starting]');if(b){v.destroy();v=c.player($('[data-model]'),{state,alg:solve3(p,state,{method:'l4e',base:+b.dataset.starting}).alg,autoplay:true});}};
 $('[data-show]').onclick=reset;$('[data-random]').onclick=()=>{$('[data-scramble]').value=fresh(p);reset();};
 $('[data-start]').onclick=()=>{if(!reset())return;const start=performance.now();timer=setInterval(()=>{let t=15-Math.floor((performance.now()-start)/1000);$('[data-start]').textContent='Осталось · '+t+' с';if(t<=0)reveal();},100);};
 $('[data-reveal]').onclick=reveal;reset();
}
