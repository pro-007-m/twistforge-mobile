import { EDGE_FACELETS } from '../solver/core.mjs';
import { pairPieces } from './focus.mjs';

const turn = move => move.replace("'", '′');
const sequence = moves => moves.map(turn).join(' ');
const colors = ['белый','красный','зелёный','жёлтый','оранжевый','синий'];
const sides = ['спереди','справа','сзади','слева'];
const places = ['ULB','UB','UBR','UL','U','UR','UFL','UF','URF'];

// A fragment is a half-open range of moves. Frame start precedes the first
// turn and frame end already includes the last. Never re-run a setup here.
function fragment(plan, start, end, tip) {
  const moves = plan.moves.slice(start, end);
  return {start, end, tip:`«${sequence(moves)}». ${tip}`};
}

function rhythm(plan, family) {
  const m = plan.moves, n = m.length;
  const near = (i,tip) => fragment(plan,Math.max(0,i-1),Math.min(n,i+3),tip);
  if (family==='PLL' && /^U[2']?$/.test(m.at(-1))) {
    return fragment(plan,Math.max(0,n-4),n,
      `Заранее запомните последний доворот ${turn(m.at(-1))}. Соедините его с концом формулы без остановки для осмотра граней.`);
  }
  for(const size of [4,3,2]){
    for(let i=0;i+size*2<=n;i++){
      const motif=m.slice(i,i+size);
      if(!motif.every((move,j)=>move===m[i+size+j]))continue;
      return fragment(plan,i,i+size*2,
        `Дважды выполните одну связку ${sequence(motif)}. Сохраните темп на стыке повторов. Для следующей попытки вернитесь к началу фрагмента.`);
    }
  }
  for (const [pattern,tip] of [
    ["R U R' U'",'Проводите R и R′ правым запястьем, U и U′ пробуйте поочерёдно правым и левым указательными.'],
    ["L' U' L U",'Ведите L′ и L левым запястьем. Попробуйте U′ левым указательным, а U правым.'],
    ["R' F R F'",'Разучите переход с правой грани на переднюю. Заранее освободите палец для последнего F′.'],
    ["R U2 R'",'Выполните полуоборот верха двумя последовательными щелчками. Пока второй палец заканчивает U2, подготовьте возврат R′.'],
    ["L' U2 L",'Пробуйте U2 двумя пальцами левой руки подряд. На втором щелчке подготовьте возврат L.']
  ]) {
    const tokens=pattern.split(' ');
    const at=m.findIndex((_,i)=>tokens.every((t,j)=>t===m[i+j]));
    if(at>=0)return fragment(plan,at,at+tokens.length,tip);
  }
  const pivot=m.findIndex(move=>/^[xyz]/.test(move));
  if(pivot>=0)return near(pivot,`До поворота всего куба найдите цвет, который окажется спереди. После ${turn(m[pivot])} это ${colors[plan.frames[pivot+1][22]]} центр. Подготовьте следующий ход заранее.`);
  const wide=m.findIndex(move=>move.includes('w'));
  if(wide>=0)return near(wide,`Для ${turn(m[wide])} ведите оба слоя вместе. Сразу после поворота проверьте, сколько слоёв нужно захватить дальше.`);
  const slice=m.findIndex(move=>/^[MSE]/.test(move));
  if(slice>=0)return near(slice,`На ${turn(m[slice])} удерживайте внешние слои. Отработайте переход между движением среднего слоя и поворотом грани без смены хвата всего куба.`);
  const half=m.indexOf('U2');
  if(half>=0)return near(half,'Попробуйте сделать U2 двумя щелчками подряд, указательным и средним пальцами одной руки. Сравните с привычным способом.');
  const arch=m.findIndex((move,i)=>/^[FRLBUDEMS][']?$/.test(move)&&m[i+2]=== (move.endsWith("'")?move[0]:move+"'"));
  if(arch>=0)return fragment(plan,arch,arch+3,
    `Сохраните положение кисти после ${turn(m[arch])}. Вставьте ${turn(m[arch+1])} и сразу верните первую грань ходом ${turn(m[arch+2])}.`);
  const back=m.findIndex(move=>/^[BD]/.test(move));
  if(back>=0)return near(back,`Перед ${turn(m[back])} освободите безымянный палец у ${m[back][0]==='D'?'нижней':'задней'} грани. Попробуйте провести этот ход без поворота всего куба.`);
  const front=m.findIndex(move=>move[0]==='F');
  if(front>=0)return near(front,`Заранее выберите палец для ${turn(m[front])}. Попробуйте провести переднюю грань, не отпуская куб второй рукой, и сравните время с привычным хватом.`);
  const handoff=m.findIndex((move,i)=>i>0&&/^[LR]/.test(move)&&m.slice(Math.max(0,i-2),i).some(s=>s[0]===(move[0]==='R'?'L':'R')));
  if(handoff>=0)return near(handoff,`Для ${turn(m[handoff])} начните готовить ${m[handoff][0]==='R'?'правую':'левую'} кисть, пока вторая рука завершает свою часть связки.`);
  const at=Math.min(n-1,plan.groups[0]);
  return near(at,'Отработайте переход между движениями в ровном ритме. Если возникает пауза, замедлите предыдущий ход и заранее подготовьте следующий палец.');
}

function oll(state) {
  const onTop = i=>state[i]===state[4];
  const edges=[1,3,5,7].filter(onTop), corners=[0,2,6,8].filter(onTop);
  const edgeShape=edges.length===4?'крест':!edges.length?'нет жёлтых рёбер':
    (edges[0]+edges[1]===8?'линия':'угол')+' '+edges.map(i=>places[i]).join('–');
  const cornerShape=corners.length===4?'все четыре':!corners.length?'ни одного':corners.map(i=>places[i]).join(', ');
  const stickers=[18,9,45,36].flatMap((f,i)=>[f,f+2].every(onTop)?[sides[i]]:[]);
  const clue=stickers.length?`По краям верхнего ряда видны жёлтые наклейки ${stickers.join(' и ')}.`:
    corners.length===4?'Следите за разворотом рёбер. К концу формулы все четыре угла должны снова смотреть жёлтым вверх.':
    'На боковых гранях нет пары жёлтых угловых наклеек в одном ряду. Сверьте направление каждой с рисунком.';
  return `Сначала посмотрите на верхние рёбра (${edgeShape}), затем на углы жёлтым вверх (${cornerShape}). ${clue}`;
}

function pll(pattern) {
  const trace = kind=>{
    const route = pattern.arrows.find(a=>a.kind===kind);
    if(!route)return kind==='corner'?'Углы уже на своих местах.':'Рёбра уже на своих местах.';
    const what=kind==='corner'?'Угол':'Ребро';
    return `${what} ${places[route.from]} ${route.both?'меняется местами с деталью':'переходит в позицию'} ${places[route.to]}.`;
  };
  return `До первого хода проследите стрелки на схеме. ${trace('corner')} ${trace('edge')} Нижний край схемы обращён к вам.`;
}

function coll(pattern) {
  const pairs = pattern.rows.flatMap(([a,b],i)=>a===b&&a!==pattern.top[4]?[`${sides[i]} (${colors[a]} цвет)`]:[]);
  if(pairs.length)return `Проверьте жёлтый крест. Найдите совпадающие боковые цвета углов ${pairs.join(' и ')}. При выборе варианта не учитывайте цвет ребра между ними.`;
  const top = [0,2,6,8].filter(i=>pattern.top[i]!==pattern.top[4]);
  const check=top.map(i=>places[i]+' — '+colors[pattern.top[i]]).join(', ');
  return `При жёлтом кресте сравните углы, обращённые вверх боковым цветом. В этом хвате ${check}. Боковые наклейки рёбер можно пропустить.`;
}

// The physical blue/red pair can pass through several temporary contacts.
// Only use an alignment that survives all the way through the insertion.
function joined(state) {
  const {corner,edge}=pairPieces(state);
  return edge.every(i=>corner.some(j=>state[j]===state[i] && Math.floor(i/9)===Math.floor(j/9)));
}

function pair(plan,p) {
  const at = plan.frames.findLastIndex(state=>!joined(state))+1;
  const n=plan.moves.length;
  const locate=[
    `На верхнем слое найдите обе детали. Белая наклейка угла смотрит ${p.white}, синяя наклейка ребра — ${p.blue}.`,
    'Угол в нижнем слое. Сначала найдите свободное ребро сверху и проследите, как оно перемещается при выходе угла.',
    'Ребро в среднем слое. Сначала отметьте положение белой наклейки верхнего угла и проследите за ней при работе с ребром.',
    'Обе детали в слоте. Сравните их боковые цвета с центрами и проследите, как меняется взаимное положение деталей.'
  ][p.group];
  if(at===0)return {how:'Синие и красные наклейки уже образуют две совпадающие полоски. Ведите угол и ребро вместе к месту между синим и красным центрами.',
    drill:fragment(plan,0,Math.min(n,4),'Прежде чем начать, определите, каким ходом освободить место для готовой пары. Не останавливайтесь между открытием слота и вставкой.')};
  if(at===n)return {how:locate,drill:fragment(plan,Math.max(0,n-4),n,
    'Угол и ребро окончательно соединяются на последнем ходу. Выучите этот выход целиком, не тратя время на поиск готовой пары сверху.')};
  return {how:locate,drill:fragment(plan,Math.max(0,at-2),Math.min(n,at+2),
    `После хода ${at} (${turn(plan.moves[at-1])}) угол и ребро движутся вместе. Сразу переходите к ${turn(plan.moves[at])}, сохраняя взгляд на месте вставки.`)};
}

function cross(plan,goal) {
  const target=goal==='edge'?[5]:goal==='adjacent'?[5,1]:[5,1,2,4];
  const placed=(state,c)=>EDGE_FACELETS.some(edge=>edge.every(i=>state[i]===state[9*Math.floor(i/9)+4])
    && edge.some(i=>state[i]===0) && edge.some(i=>state[i]===c));
  const order=target.map(c=>({c,at:1+plan.frames.findLastIndex(state=>!placed(state,c))})).sort((a,b)=>a.at-b.at);
  const anchor=order[0].at;
  return {how:goal==='edge'?'Найдите бело-синее ребро. Проследите его путь к синему центру, сохраняя в памяти последний поворот.':
      `Запомните, на каком ходу каждое белое ребро окончательно встанет на место. Второй цвет и номер хода — ${order.map(({c,at})=>colors[c]+' ('+at+')').join(', ')}.`,
    drill:fragment(plan,Math.max(0,anchor-3),Math.min(plan.moves.length,anchor+2),goal==='edge'?
      'До старта назовите последний поворот. Доведите ребро до центра по памяти и только потом проверьте результат.':
      'Пока ставите одно ребро, следите за следующим. Если несколько рёбер встают одновременно, заранее определите их общий завершающий ход.')};
}

function roux(lesson,plan) {
  const goals={
    left:['Сначала выделите бело-оранжевое ребро и зелёно-оранжевую пару. Ведите сине-оранжевую пару к ним, сохраняя готовую часть блока.',
      'Перед завершением блока найдите бело-красное ребро второго блока. Так можно начать правую сторону без нового осмотра.',
      'У оранжевого центра готов блок 1×2×3. Обе боковые пары совпадают по цветам с соседними центрами.'],
    blocks:['Сохраните готовый оранжевый блок. Соедините сине-красную пару с нижним бело-красным ребром.',
      'Смотрите на верхние углы уже во время последнего движения. Определите, сколько жёлтых наклеек окажется сверху на углах.',
      'Готовы два боковых блока. Средний слой пока можно оставить несобранным.'],
    corners:['Смотрите на четыре верхних угла. Для CMLL сверьте жёлтые наклейки и боковые цвета углов, пропуская рёбра.',
      'Пока доворачиваете углы, найдите рёбра с белой или жёлтой наклейкой на боковой грани. Они потребуют ориентации на следующем этапе.',
      'Все углы совпадают с цветами боковых блоков. Оба блока сохранились.'],
    solved:lesson.number===4?['Найдите четыре верхних ребра и два нижних в среднем слое. Сначала проследите за белыми и жёлтыми наклейками, затем за перемещением рёбер.',
      'При переходе к перестановке заранее найдите рёбра с красным и оранжевым цветами. Продолжайте без осмотра нижней грани.',
      'Оба блока и углы на месте, все шесть граней одноцветные.']:
      ['Проследите весь путь от двух боковых блоков через верхние углы до последних шести рёбер.',
       'На последнем движении каждого этапа переведите взгляд на детали следующего. Сравните время полной попытки с суммой отдельных этапов.',
       'В конце собраны шесть граней. Повторите попытку без остановок между этапами.']
  };
  const [how,tip,check]=goals[lesson.goal];
  const n=plan.moves.length, boundary=plan.key==='personal'?null:lesson.checkpoints?.[0][0];
  const end=boundary?Math.min(n,boundary+2):n;
  return {how,check,drill:fragment(plan,Math.max(0,end-4),end,tip)};
}

export function caseSpeed(lesson,plan) {
  const family=lesson.family??'OLL';
  const p=plan.view?.pattern??lesson.pattern;
  const entry=plan.view?.rotation?`После подготовки поверните весь куб ${turn(plan.view.rotation)}. Спереди ${plan.view.front} центр. `:'';
  const restore=plan.restore?.length?`Сначала верните хват ${sequence(plan.restore)}. `:'';
  let how,check,drill;
  if(plan.key==='setup'){
    how='Начните с собранного куба, жёлтый центр сверху, синий спереди. Выполните подготовку один раз, чтобы получить исходную ситуацию.';
    check='Сравните полученную позицию со схемой. Вернитесь к решению перед тренировкой выбранного варианта.';
    drill=rhythm(plan,'setup');
  } else if (family==='CROSS') {
    ({how,drill}=cross(plan,lesson.goal));
    check={edge:'Бело-синее ребро совпадает с обоими центрами.',adjacent:'Белые наклейки двух соседних рёбер на нижней грани. Синий и красный цвета совпадают с центрами.',
      cross:'Четыре белых ребра внизу. На каждой боковой грани цвет ребра совпадает с центром.'}[lesson.goal];
  } else if(family==='ROUX'){
    ({how,check,drill}=roux(lesson,plan));
  } else if(family==='F2L'){
    ({how,drill}=pair(plan,p));
    check='Синие и красные наклейки пары совпадают с боковыми центрами, белая наклейка угла внизу. Крест и другие пары сохранены.';
  } else {
    how=family==='PLL'?pll(p):family==='COLL'?coll(p):oll(plan.frames[0]);
    check={
      PLL:'Все грани одноцветные. Если остался доворот верха, проверьте исходное положение и заключительные ходы.',
      OLL:'Все девять верхних наклеек жёлтые, два нижних слоя собраны. Перестановка верхних деталей пока не важна.',
      COLL:'Сверху девять жёлтых наклеек, боковые цвета углов совпадают с центрами. В верхнем слое допускается перестановка рёбер.'
    }[family];
    drill=rhythm(plan,family);
  }
  return {...drill,how:entry+how,check:restore+check};
}
