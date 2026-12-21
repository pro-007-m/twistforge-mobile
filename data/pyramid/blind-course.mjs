import {faceXY,names,palette} from './art.mjs';
import {alphabet} from './blind-engine.mjs';

export const sideNames=['Снизу','Справа','Слева','Спереди'];
const adjectives='алый белый высокий громкий дикий еловый жёлтый золотой игрушечный круглый ледяной маленький'.split(' ');
const objects='автобус барабан велосипед гриб дом енот жираф зонт индюк кит лев маяк'.split(' ');
export function imageFor(code){
  const [a,b]=[...code].map(c=>alphabet.indexOf(c));
  return b===undefined?objects[a]:adjectives[a]+' '+objects[b];
}
export const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const button=(id,label,attrs='')=>`<button type="button" class="pbl-action" data-pbl="${id}" ${attrs}>${label}</button>`;
export const option=(value,label,on)=>`<option value="${value}" ${on?'selected':''}>${label}</option>`;

export function guide(plan,block){
  const {id,labels,buffer,reverse}=block;
  const intro=plan.order===2?
    'Здесь поворачиваются только кончики. Сравните их цвета с неподвижными треугольниками на гранях.':
    'Сохраняйте хват во время чтения и сборки. Сначала найдите места рёбер, затем проверьте их перевороты. Дальше идут осевые детали и кончики.'+
    (plan.order>3?' Крылья и центры разбирайте в конце. Каждая орбита объединяет детали, которые могут занять места друг друга.':'');
  let steps;
  if(id==='axes'||id==='tips'){
    steps=[
      id==='axes'?'У каждой вершины найдите три наклейки сразу под кончиком. Сравните их с цветами собранных граней. Здесь важно только направление поворота.':
      plan.order===2?'Цвет кончика должен совпасть с центральным треугольником на каждой прилегающей грани.':
      'Сравните кончик с осевой деталью прямо под ним. Даже если ось повёрнута, запоминайте только разницу между ними. При выполнении ось повернётся вместе с кончиком.',
      'Обойдите вершины U, L, R, B. Посмотрите со стороны каждой вершины к центру. Выберите поворот на 120° по часовой стрелке ↻ или против неё ↺, который исправит положение. Верные вершины пропустите.',
      id==='axes'?'Запишите по одной букве на поворот. Для каждой буквы выполните всю формулу. Рёбра останутся на месте, а три цвета оси совпадут с гранями.':
      'Прочитайте по одной букве. Строчная буква хода поворачивает только кончик. После хода все три наклейки должны совпасть с соседними.'
    ];
  }else if(id==='flips'){
    steps=[
      'Проверьте ориентацию отдельно от перестановки. Для каждой позиции порядок цветов задан в карточке под схемой. Сначала найдите место детали по двум цветам, затем сравните их порядок.',
      'Если цвета идут в обратном порядке, запомните букву места, куда попадёт деталь. В этой схеме формулы перестановки переносят первую наклейку на первую. На этапе переворотов рёбра уже на своих местах.',
      'Читайте буквы по азбуке и объединяйте соседние в пары. Бывший буфер тоже можно перевернуть. Одна формула разворачивает оба ребра, сохраняя их места. На исправной пирамидке одиночного переворота не бывает.'
    ];
  }else{
    const code=block.steps[0]?.letters||labels.filter((_,i)=>i!==buffer).slice(0,2).map(l=>l.letter).join('');
    const [a,b]=reverse?[code[1],code[0]]:code,buf=labels[buffer].letter;
    const type=id==='edges'?'Ребро опознаётся по паре цветов. Их порядок проверим позже.':
      labels[0].faces.length===2?'У крыльев важны оба цвета и их порядок. Читайте наклейки в последовательности, указанной в карточке.':
      'Центры одного цвета внутри орбиты взаимозаменяемы. Сначала оставьте верные на месте. Для остальных выбирайте первую свободную позицию нужного цвета, по возможности замыкая цикл.';
    steps=[
      `${type} Буфер ${buf} — начальная позиция. Найдите место детали из буфера на собранной схеме. Прочитайте букву этого места, затем проследите, куда идёт деталь оттуда.`,
      'При возвращении в буфер не записывайте его букву. Если остались другие циклы, начните с первой неверной позиции по азбуке и повторите её букву при замыкании. Делите всю строку на пары, сохраняя границы между группами.',
      `${reverse?'Внутри каждой пары поменяйте буквы местами при записи и читайте стрелки справа налево.':'Запишите цели по ходу движения.'} Для ${code} деталь из ${buf} идёт в ${a}, из ${a} в ${b}, из ${b} в ${buf}. После всех пар каждая деталь должна занять своё место.`
    ];
    if(block.swap)steps.push('Для чётного числа букв здесь изменены назначения двух одинаковых центров. Их позиции — '+block.swap.map(i=>labels[i].letter).join(' и ')+'.');
  }
  return `<p>${intro}</p><ol>${steps.map(x=>'<li>'+x+'</li>').join('')}</ol>`;
}

// Project every label from the same triangular sticker coordinates as the 3D player.
export function letterMap(plan,block,state,selected,zoom){
  const p=plan.puzzle,n=plan.order,marks=new Map();
  block.labels.forEach((l,i)=>l.faces.forEach(f=>{
    if(!marks.has(f))marks.set(f,[]);
    marks.get(f).push(i);
  }));
  function face(index){
    const xy=v=>faceXY(p,index,v),digits=v=>v.toFixed(2);
    const tiles=[],text=[];
    for(const f of p.facelets){
      if(f.faceIndex!==index)continue;
      const ids=marks.get(f.index),[x,y]=xy(f.center),c=state[f.index];
      const points=f.vertices.map(v=>xy(v).map(digits).join(',')).join(' ');
      tiles.push(`<polygon points="${points}" fill="${ids?palette[c]:'var(--soft)'}"/>`);
      if(!ids)continue;
      const active=ids.includes(selected),buffer=ids.includes(block.buffer);
      const label=ids.map(i=>block.labels[i].letter).join('');
      const r=46/n;
      text.push(`<g transform="translate(${digits(x)} ${digits(y)})" data-map="${ids[0]}" class="${active?'pbl-chosen':''}">
        <circle r="${r}" fill="${active?'#fff':'#142337'}" stroke="${buffer?'#fa62df':active?'#142337':'#fff'}" stroke-width="${(buffer?10:3.5)/n}"/>
        <text y="${12/n}" text-anchor="middle" fill="${active?'#142337':'white'}" stroke="none" font-size="${(ids.length>1?37:52)/n}" font-weight="700">${label}</text>
      </g>`);
    }
    return `<figure><svg viewBox="0 0 200 181" role="img" aria-label="${sideNames[index]}">
      <g stroke="var(--line)" stroke-width="${3/n}">${tiles.join('')}</g>${text.join('')}</svg>
      <figcaption>${sideNames[index]} · ${names[plan.colors[index]]}</figcaption></figure>`;
  }
  return `<div class="pbl-net ${zoom?'pbl-zoom':''}">${[3,1,2,0].map(face).join('')}</div>`;
}
export function positionCard(plan,block,state,selected){
  const label=block.labels[selected];
  const colors=s=>label.faces.map(i=>`<span><i style="background:${palette[s[i]]}"></i>${names[s[i]]}</span>`).join(' ');
  return `<div class="pbl-read"><strong>${label.letter} · ${label.axis?label.name:label.faces.map(i=>sideNames[plan.puzzle.facelets[i].faceIndex]).join(' / ')}${block.buffer===selected?' · Буфер':''}</strong>
    <div>На этапе ${colors(state)}</div><div>В сборке ${colors(plan.goal)}</div>
    ${block.map?`<p>Деталь отсюда идёт в позицию <b>${block.labels[block.map[selected]].letter}</b>.</p>`:
      label.axis?`<p>Поворот ${label.dir===1?'по часовой стрелке':'против часовой стрелки'}, если смотреть от вершины ${label.axis} к центру.</p>`:''}</div>`;
}
