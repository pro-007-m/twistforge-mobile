import {summary,dateKey,format} from './store.mjs';
import {download,upload} from './transfer.mjs';
const msText=ms=>ms>0?format(ms)+' с':'—';
const pct=(a,b)=>b?Math.round(a*100/b)+'%':'—';
const duration=t=>t>=3600000?Math.floor(t/3600000)+' ч '+Math.floor(t/60000%60)+' мин':t>=60000?Math.floor(t/60000)+' мин '+Math.floor(t/1000%60)+' с':Math.round(t/1000)+' с';
const family=k=>({cube:'Куб',pyramid:'Пирамидка',dodecahedron:'Додекаэдр'})[k]||'Куб';
const names={alphabet:'Азбука',recognition:'Распознавание',execution:'Исполнение',stages:'По этапам','blind-practice':'Блайнд'};
export function mountProgress(host,ctx){
  const {esc,go,icon}=ctx;
  const {timed,attempts,time,tries,judged,hits,topics,activity}=summary();
  const stats=(list)=>`<div class="tr-boxes">${list.map(([name,value])=>`<div><small>${name}</small><strong>${value}</strong></div>`).join('')}</div>`;
  const days=Array.from({length:28},(_,index)=>{const d=new Date();d.setDate(d.getDate()-27+index);return [d,activity[dateKey(d)]||0]});
  const high=Math.max(1,...days.map(([,n])=>n));
  const measured=attempts.filter(e=>e.id==='recognition'&&e.ms>0);
  const mean=measured.reduce((sum,e)=>sum+e.ms,0)/Math.max(measured.length,1);
  const devices=new Map();
  for(const item of timed.slice().reverse())devices.set(item.kind+':'+item.size,['skewb','mods','other'].includes(item.kind)?item.session:family(item.kind)+' '+item.size+'×'+item.size);
  const timedGroups=[...devices];
  const picks=topics.filter(row=>!row.mastered||row.score>=2).slice(0,5);
  const list=(items)=>items.map(row=>`<button data-repeat="${topics.indexOf(row)}"><span><small>${names[row.last.id]} · ${esc(row.last.params?.family||row.last.params?.mode||'Практика')}</small><b>${esc(row.last.label)}</b><small>${row.reason}${row.avg?' · '+msText(row.avg):''}</small></span>${icon('arrow')}</button>`).join('');
  host.innerHTML=`<section class="tr-progress">
    ${stats([['Сборки',timed.length],['Ответы',tries],['Точность',pct(hits,judged)],['Время попыток',duration(time)]])}
    <div class="tr-pair">
    <article><h2>Что повторить</h2><div class="tr-repeats">${list(picks)||`<p>${topics.length?'Сейчас нет заданий с частыми ошибками. Попробуйте новую группу.':'После первых ответов здесь появятся упражнения для повторения.'}</p><button class="tr-cta" data-start>Начать распознавание ${icon('arrow')}</button>`}</div>
    </article>
    <article><h2>Активность за 28 дней</h2>
      <div class="tr-bars">${days.map(([day,n])=>`<button data-day="${day.toLocaleDateString('ru-RU')} · ${n}" title="${day.toLocaleDateString('ru-RU')} · ${n}" aria-label="${day.toLocaleDateString('ru-RU')}, попыток ${n}" style="--height:${n*100/high}%"></button>`).join('')}</div>
      <p class="tr-between"><span>${days[0][0].toLocaleDateString('ru-RU',{day:'numeric',month:'short'})}</span><b data-day-label>Сегодня · ${days.at(-1)[1]}</b></p>
      <p>Среднее время распознавания <b>${msText(mean)}</b></p>
      <p>Без ошибок в последних повторах <b>${topics.filter(r=>r.mastered).length} из ${topics.length}</b></p>
      <small>Для освоения нужны хотя бы пять ответов без ошибок. Учитываются до десяти последних ответов по каждому заданию.</small>
    </article></div>
    ${timed.length?`<article><div class="tr-between"><h2>Личные рекорды</h2><select aria-label="Головоломка" data-sub>${timedGroups.map(([k,label],index)=>`<option value="${index}">${esc(label)}</option>`).join('')}</select></div><div data-personal></div></article>`:''}
    ${topics.length?`<details><summary>Все упражнения · ${topics.length}</summary><div class="tr-repeats">${list(topics)}</div></details>`:''}
    <article class="tr-transfer"><h2>Перенос между устройствами</h2>
    <p>Один файл для Windows и Android. Сохраняет сессии таймера, упражнения, избранное, личные алгоритмы, замеры и словари. Для переноса сохраните файл и откройте его на другом устройстве.</p>
    <div class="tr-actions"><button class="tr-cta" data-save>Сохранить в файл</button><button class="tr-quiet" data-load>Загрузить из файла</button></div></article>
    <small>Статистика хранится на этом устройстве. Для рекомендаций берём до 2 400 последних ответов. Время попыток включает замеры таймера и упражнений.</small>
    </section>`;
  const $=s=>host.querySelector(s);
  function refresh(){
    const key=timedGroups[Number($('[data-sub]').value)][0];
    const rows=timed.filter(t=>t.kind+':'+t.size===key),good=rows.filter(t=>!t.dnf);
    let minimum=Infinity;const pbs=[];
    for(const t of good)if(t.ms<minimum){minimum=t.ms;pbs.push(t);}
    $('[data-personal]').innerHTML=stats([['Лучшее',good.length?msText(minimum):'—'],['Сборки',rows.length],['DNF',rows.length-good.length],['Рекорды',pbs.length]])+
      `<div class="tr-results">${pbs.reverse().map(p=>`<div class="tr-between"><strong>${msText(p.ms)}</strong><span>${esc(p.session)}</span><small>${p.at?new Date(p.at).toLocaleDateString('ru-RU'):'—'}</small></div>`).join('')}</div>`;
  }
  if(timed.length){$('[data-sub]').onchange=refresh;refresh();}
  for(const el of host.querySelectorAll('[data-day]'))el.onfocus=el.onpointerenter=el.onclick=()=>{$('[data-day-label]').textContent=el.dataset.day;};
  for(const el of host.querySelectorAll('[data-repeat]'))el.onclick=()=>{const {last}=topics[+el.dataset.repeat];if(last.mode==='library'&&last.libraryId)globalThis.RG2App.openItem(last.libraryId);else go(last.id,last.params);};
  if($('[data-start]'))$('[data-start]').onclick=()=>go('recognition',{});
  $('[data-save]').onclick=()=>download(ctx);
  $('[data-load]').onclick=()=>upload(ctx);
}
