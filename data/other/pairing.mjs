// The same slice permutation works on Square-2 when every wedge has its
// own id. Only merge the two adjacent wedges in physical (possibly flipped) order.
import {sq,seq,apply,parse,inverse,solved} from './engine.mjs';
import {player} from '../skewb/player.mjs';

export const splitHome=()=>({id:sq,split:true,p:seq(26)});
export function pairs({p}){
  const joined=[];
  for(let a=1;a<24;a+=3){
    const i=p.indexOf(a),base=i<12?0:12;
    const back=(a<12)!==(i<12);
    if(p[base+(i-base+(back?11:1))%12]===a+1)joined.push(a);
  }
  return joined;
}
export function merge(s){
  if(pairs(s).length!==8)throw Error('Сначала соедините все восемь углов.');
  return {id:sq,p:s.p.map(v=>v<24&&v%3===2?v-1:v)};
}

const entries=[
  {title:'Вставка в нижний слой',target:'(0,-2)',line:'/ (-1,0) / (-1,0) / (1,0) /',
   focus:'Жёлтый угол · зелёная и красная стороны',
   grip:'Найдите жёлто-зелёную половинку внизу слева от переднего среза. Жёлто-красная стоит наверху справа от заднего среза. Поверните модель для осмотра, затем нажмите «Исходный вид».',
   effect:'Верхняя половинка займёт первое место справа от переднего среза внизу. Оставшиеся 11 нижних деталей сохранят места. Если нужная половинка уже внизу, поставьте её в это место и выполните связку, чтобы вывести наверх.',
   result:'Зелёная и красная стенки сходятся на одном выступе. На нём две жёлтые половинки. Срез сейчас проходит через их стык, поэтому перед следующим / сместите нижний слой.'},
  {title:'Обмен соседей',target:'(-5,3) / (-4,0) / (-2,6)',line:'/ (-1,0) / (1,1) / (0,-1) /',
   focus:'Белый угол · зелёная и красная стороны',
   grip:'Сверху слева от переднего среза найдите бело-зелёную половинку. Между ней и бело-красной стоит жёлто-оранжевое ребро. Под срезом оставьте два узких ребра, по одному с каждой стороны.',
   effect:'Связка меняет соседей у переднего среза одновременно сверху и снизу. Сверху половинки встанут рядом, а снизу обменяются только рёбра. Для следующего обмена снова подведите нужных соседей к срезу.',
   result:'На верхнем слое обе белые половинки образуют один зелёно-красный угол. Все восемь углов целы. Неровный контур допустим, форму вернёте по гайду Square-1.'}
];
export const demos=entries.map(e=>{
  const tokens=parse(sq,e.line),target=parse(sq,e.target),setup=target.concat(inverse(sq,tokens));
  return {...e,target,tokens,setup,from:apply(splitHome(),setup)};
});

export function pairing(slot,ctx,model,goPuzzle){
  const {signal,modelImageSettings,toast,copy,esc}=ctx;
  slot.innerHTML=`<details class="sk-box sk-intro sk-pairing" data-pairing>
    <summary>У меня Square-2 · Как соединить половинки углов</summary>
    <p>У Square-2 на каждом этаже 12 отдельных секторов по 30°. Половинка угла вытянута к вершине, у ребра наружный край ровный. Ищите две половинки одного цвета сверху или снизу. Их длинные края должны соприкоснуться, а боковые цвета идти в том же порядке, что на выровненном поясе.</p>
    <p>Начните с жёлтых углов снизу. Собирайте половинки по одной, оставив два соседних места для рёбер. Затем соберите белые углы сверху. В записи (верх, низ) единица означает 30° по часовой стрелке со стороны своего слоя. Минус меняет направление. Знак / переворачивает правую половину.</p>
    <div class="sk-row">${demos.map((d,i)=>`<button class="sk-btn" data-pair-case="${i}">${i+1}. ${esc(d.title)}</button>`).join('')}</div>
    <div class="sk-layout"><div data-pair-player></div><div class="sk-pair-text">
      <h2 data-pair-focus></h2><p data-pair-grip></p>
      <details><summary>Как поставить этот пример на своём Square-2</summary>
        <p>Начните с собранного Square-2. Белая сторона сверху, зелёная спереди. Срез проходит слева от переднего ребра.</p>
        <code data-pair-setup></code><button class="sk-btn" data-pair-copy>Копировать подготовку</button>
      </details>
      <p data-pair-effect></p><div class="sk-check"><strong aria-live="polite" data-pair-count></strong><p data-pair-result></p></div>
      <div class="sk-row"><button class="sk-btn" data-pair-end>К результату</button><button class="sk-btn primary" data-pair-go>Продолжить как Square-1</button></div>
    </div></div>
    <p>После соединения всех восьми пар считайте каждый угол единой деталью. С этого момента делайте срезы только между целыми деталями. В решатель передаётся та же позиция с цельными углами. Для неё будет показана эквивалентная подготовка на Square-1.</p>
  </details>`;
  const $=s=>slot.querySelector(s),details=$('details'),mount=$('[data-pair-player]');
  let current=0,p,controller;
  const stop=()=>{controller?.abort();p=null;mount.replaceChildren();};
  signal.addEventListener('abort',stop,{once:true});
  function show(i){
    current=i;
    const d=demos[i];
    for(const b of slot.querySelectorAll('[data-pair-case]'))b.setAttribute('aria-pressed',String(+b.dataset.pairCase===i));
    for(const k of ['focus','grip','effect'])$('[data-pair-'+k+']').textContent=d[k];
    $('[data-pair-setup]').textContent=d.setup.join(' ');
    if(!p){
      controller=new AbortController();
      p=player(mount,{id:sq,model,signal:controller.signal,settings:modelImageSettings,toast,copy,esc,
        onChange({index,total,state,busy}){
          const n=pairs(state).length,done=index===total&&!busy;
          $('[data-pair-count]').textContent='Целых углов · '+n+' из 8';
          $('[data-pair-result]').textContent=done?demos[current].result:'Нажмите «Пуск» или пройдите связку по ходам.';
          $('[data-pair-go]').disabled=!done||n!==8;
          $('[data-pair-end]').disabled=done;
        }});
    }
    p.start({from:d.from,tokens:d.tokens,caption:'Square-2',pause:4});
  }
  details.ontoggle=()=>{if(details.open&&!signal.aborted)show(current);else stop();};
  slot.onclick=e=>{
    const b=e.target.closest('button');
    if(!b||!p)return;
    const d=demos[current];
    if(b.hasAttribute('data-pair-case'))show(+b.dataset.pairCase);
    if(b.hasAttribute('data-pair-copy'))copy(d.setup.join(' '));
    if(b.hasAttribute('data-pair-end'))p.jump(d.tokens.length);
    if(b.hasAttribute('data-pair-go')){
      const reduced=merge(p.state),goal=apply(solved(sq),d.target);
      if(!reduced.p.every((v,i)=>goal.p[i]===v))return toast('Завершите соединение половинок.');
      goPuzzle(sq,'solver',{scramble:d.target.join(' '),reduced:true});
    }
  };
}
