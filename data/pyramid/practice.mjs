import {applyPolyAlg as apply} from '../puzzles/poly-core.mjs';
import {diagram} from './art.mjs';
import {cards} from './cases.mjs';
const shuffle=list=>{
 const a=[...list];
 for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
 return a;
};
export function practice(h,c){
 const {p,size:n,phases,signal}=c;
 const sets=n===3?['PYRAMINX-3','KEYHOLE-4','PY_L4E']:n===4?['PYRAMINX_4X4-4','PYRAMINX_4X4-6']:n===2?['PY_MINI-0']:['PY_BIG-1','PY_BIG-2'];
 const lesson=id=>phases.get(id.split('-')[0]).items[+id.split('-')[1]];
 h.innerHTML=c.top()+`<header class="fc-heading"><div class="eyebrow">Пирамидка ${n}×${n} · Тренировки</div><h1>Распознавание</h1><p>Поверните модель и выберите подходящую схему. Все грани на схемах показаны снаружи, в исходном хвате.</p></header>
 <div class="fc-actions py-steps">${sets.map(id=>`<button data-set="${id}">${id==='PY_L4E'?'L4E':id==='KEYHOLE-4'?'Keyhole':lesson(id).title}</button>`).join('')}</div>
 <div class="py-pair"><div><div data-model></div><div class="fc-page"><h2 data-score></h2><p data-response role="status"></p><div class="fc-actions" data-next hidden><button class="fc-primary" data-again>Следующая позиция</button><button data-drill>К формуле и замерам</button></div></div></div><div class="py-answers"></div></div>`;
 const $=s=>h.querySelector(s);
 let deck,card,v,done,count=0,correct=0,began;
 function turn(){
  const target=shuffle(deck.filter(t=>t!==card))[0]||deck[0];card=target;
  const list=shuffle([target,...shuffle(deck.filter(t=>t!==target)).slice(0,3)]);
  done=false;v?.destroy();v=c.player($('[data-model]'),{state:card.state});$('[data-next]').hidden=true;
  $('[data-response]').textContent='Выберите схему.';$('[data-score]').textContent='Верно · '+correct+' из '+count;
  $('.py-answers').innerHTML=list.map((t,i)=>`<button data-answer="${i}" aria-label="Схема ${i+1}">${diagram(p,t.state)}</button>`).join('');
  began=performance.now();
  h.querySelectorAll('[data-answer]').forEach((b,j)=>b.onclick=()=>{
   if(done)return;done=true;count++;const ok=list[j]===target;
   if(ok)correct++;
   b.classList.add(ok?'py-ok':'py-no');
   $('[data-answer="'+list.indexOf(target)+'"]').classList.add('py-ok');
   $('[data-next]').hidden=false;
   $('[data-score]').textContent='Верно · '+correct+' из '+count;
   $('[data-response]').textContent=(ok?'Верно. ':'Верная схема выделена зелёным. ')+card.title+' · '+((performance.now()-began)/1000).toFixed(2)+' с. '+card.hint;
  });
 }
 $('[data-again]').onclick=turn;$('[data-drill]').onclick=()=>c.lesson(card.id,card.index);
 function select(id){
  h.querySelectorAll('[data-set]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.set===id)));
  const items=id==='PY_L4E'?phases.get(id).items:[lesson(id)],seen=new Set();
  deck=items.flatMap(item=>cards(p,item).map((t,index)=>({...t,id:item.id,index,state:apply(p.solvedState(),p,t.setup)}))).filter(t=>{
   const key=t.state.join('');if(seen.has(key))return false;seen.add(key);return true;
  });
  count=correct=0;turn();
 }
 h.querySelectorAll('[data-set]').forEach(b=>b.onclick=()=>select(b.dataset.set));
 select(c.source==='practice'&&c.q==='PY_L4E'?'PY_L4E':sets[0]);
}
