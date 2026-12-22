import {home,turn,tokens,inverse,corners} from './engine.mjs';
import {speedPanel} from '../acceleration.mjs';

// Keep a reader's expanded breakdown open when changing the grip, formula or step.
export function updateSpeed(slot,notes){
  const open=slot.querySelector('details')?.open;
  slot.innerHTML=speedPanel(...notes);
  if(open)slot.querySelector('details').open=true;
}

// Derive directions from the same 24 stickers the player shows, including a personal y grip.
const sides=[8,4,20,16], sideNames=['спереди','справа','сзади','слева'];
const places=['сзади слева','сзади справа','спереди слева','спереди справа'];
const color=['белый','красный','зелёный','жёлтый','оранжевый','синий'];
const pairSides=(state,offset=0)=>sides.flatMap((i,n)=>state[i+offset]===state[i+offset+1]?[sideNames[n]]:[]);

function pairText(s,lower){
  const pairs=pairSides(s,lower?2:0);
  return pairs.length===4?'все четыре пары совпадают':pairs.length?'единственная пара '+pairs[0]:'совпадающих пар нет';
}
function bottom(s){
  const pairs=pairSides(s,2);
  return !pairs.length?'Снизу нет пар, нужен EG-2.':pairs.length===1
    ?'Для EG-1 удерживайте единственную нижнюю пару '+pairs[0]+'.'
    :'Нижний слой собран, используйте CLL.';
}
function yellow(s){
  const tops=[0,1,2,3].filter(i=>s[i]===3);
  const stripes=sides.filter(i=>s[i]===3&&s[i+1]===3).map(i=>sideNames[sides.indexOf(i)]);
  if(tops.length===4)return 'Верх уже жёлтый. В верхнем ряду '+pairText(s,false)+'.';
  if(!tops.length)return stripes.length===2
    ?'На U нет жёлтых наклеек. Две жёлтые пары '+stripes.join(' и ')+' отличают H от Pi.'
    :'На U нет жёлтых наклеек. У Pi только одна жёлтая пара, здесь она '+stripes[0]+'.';
  if(tops.length===1){
    const t=tops[0],other=t^1;
    const front=t<2?20:8, side=other%2?4:16;
    const where=s[[21,20,8,9][other]]===3?front:side;
    return 'На U жёлтая наклейка '+places[t]+'. У соседнего угла в том же ряду жёлтая наклейка на '+({8:'F',4:'R',20:'B',16:'L'})[where]+'. Так различают Sune и Anti-Sune.';
  }
  if((tops[0]^tops[1])===3)return 'Для L найдите жёлтую диагональ на U. Здесь она идёт от '+(tops[0]?'правого':'левого')+' заднего угла к противоположному переднему.';
  return stripes.length?'Две жёлтые наклейки на U рядом. Для случая U найдите вторую жёлтую пару '+stripes[0]+'.'
    :'Две жёлтые наклейки на U рядом. В случае T остальные две смотрят в разные стороны, здесь '+sides.flatMap((i,n)=>s[i]===3||s[i+1]===3?[sideNames[n]]:[]).join(' и ')+'.';
}

const solvedCheck='Сравните верхний и нижний ряды каждой грани. Все шесть сторон должны быть одноцветными.';
const layerCheck='Четыре белые наклейки снизу. На каждой боковой грани нижний ряд одноцветный.';
const faceCheck='Проверьте только четыре белые наклейки снизу. Несовпадающие боковые цвета допустимы.';
const ollCheck='Верх жёлтый, снизу сохранены белая сторона и четыре одноцветные боковые пары.';
const orientCheck='Верх жёлтый, низ белый. Сравните боковые пары в обоих слоях для выбора PBL.';

export function guideNotes(id,move='R'){
  if(id==='P2_BASE-1'){
    const face={x:'R',y:'U',z:'F'}[move[0]];
    const look=face||move[0];
    const what=face?'весь куб':'только грань '+look;
    const direction=move.endsWith('2')?'на пол-оборота':move.endsWith("'")?'против часовой стрелки':'по часовой стрелке';
    return [
      'Посмотрите со стороны '+look+'. Для '+move+' поверните '+what+' '+direction+'.',
      'Сначала назовите обратный ход '+inverse(move)+'. Затем соедините оба движения без остановки и повторите их, глядя на куб спереди.',
      'После возврата белая сторона снова внизу, синяя спереди, красная справа. Проверьте и положение, и цвета.'
    ];
  }
  if(id==='P2_BASE-0')return [
    'Найдите бело-сине-красный угол и удерживайте его спереди справа внизу. Проследите за ним при поворотах всего куба.',
    'По двум соседним цветам определите место следующего белого угла. Например, к синей наклейке слева подходит бело-сине-оранжевый угол.',
    'У двух передних нижних углов белый цвет направлен вниз, синий к вам. После четырёх поворотов y исходный хват восстановлен.'
  ];
  if(id==='ADVANCED_2X2-0')return [
    'В примере найдите белую наклейку на задней грани и белый угол спереди справа внизу. Проследите за ними во время R U2 R′.',
    'На возврате R′ уже смотрите на угол для следующей вставки F U′ F′. Соедините две тройки ходов в одном хвате.',
    layerCheck
  ];
  if(id==='CLL-0')return [
    'Убедитесь, что все четыре нижних ряда одноцветны. На U найдите жёлтую наклейку спереди слева. Это пример Sune.',
    'Проверьте диагональ от заднего левого угла к переднему правому. Здесь зелёный и синий противоположны. Ещё один ориентир — одинаковые цвета на F слева и R у переднего края.',
    solvedCheck
  ];
  throw Error('Нет урока 2×2 '+id);
}

// Choose a short transition inside the actual solution. Never rewrite a personal algorithm.
export function transitionRange(moves){
  const seq=tokens(moves);
  const clip=(start,end,text)=>({start,end:Math.min(end,seq.length),text});
  if(!seq.length)return clip(0,0,'');
  if(seq.length<=3)return clip(0,seq.length,'Наметьте сразу весь фрагмент «'+seq.join(' ')+'» и выполните его без паузы.');
  for(let n=4;n>=2;n--){
    for(let i=0;i+2*n<=seq.length;i++){
      const block=seq.slice(i,i+n).join(' ');
      if(block===seq.slice(i+n,i+2*n).join(' '))return clip(i,i+2*n,'Отработайте «'+block+'» дважды подряд, без паузы между повторами.');
    }
  }
  const i=seq.findIndex((t,k)=>k>=2&&t[0]==='F'&&seq[k-1][0]!=='F');
  if(i>=2)return clip(i-1,i+2,'Выполните связку «'+seq.slice(i-1,i+2).join(' ')+'» в ровном ритме. Подготовьте палец для '+seq[i]+' ещё на предыдущем ходе.');
  const half=seq.findIndex(t=>t==='U2');
  if(half>=0)return clip(Math.max(0,half-1),half+2,'В связке «'+seq.slice(Math.max(0,half-1),half+2).join(' ')+'» попробуйте поворачивать U2 указательным и средним пальцами одной руки подряд.');
  return clip(0,4,'Закройте запись после первых ходов «'+seq.slice(0,3).join(' ')+'» и продолжите с '+seq[3]+' без паузы.');
}
export const transition=moves=>transitionRange(moves).text;

function placement(row,s,grip){
  if(grip){
    const side=sides.flatMap((i,n)=>s.slice(i,i+4).includes(0)?[sideNames[n]]:[]);
    return [
      'После поворота '+grip+' белых наклеек снизу — '+s.slice(12,16).filter(c=>c===0).length+'. Ещё одна белая наклейка '+side[0]+'.'+(s.slice(0,4).includes(0)?' Найдите последнюю на U.':''),
      row.goal==='face'?'Следите только за белыми наклейками.':'Запомните боковые цвета нужного угла до начала вставки.',
      row.goal==='face'?faceCheck:layerCheck
    ];
  }
  if(row.goal==='face')return [
    'Оставьте три белые наклейки внизу. Найдите последнюю на задней грани и проследите её путь вниз.',
    'Для Ortega не тратьте ходы на совпадение боковых цветов. Пока заканчиваете сторону, ищите жёлтые наклейки сверху.',
    faceCheck
  ];
  if(row.id==='BEGIN_2X2-0')return [
    'Три белых угла уже стоят внизу. У четвёртого белая наклейка смотрит вправо. Подведите его на место спереди справа.',
    'Посмотрите, совпадает ли боковой цвет с соседом слева, ещё до вставки.',
    layerCheck
  ];
  if(row.id==='ADVANCED_2X2-4')return [
    'Найдите две белые наклейки внизу по диагонали. Отметьте ещё две и проследите, как они переместятся за первые два хода.',
    'Разберите начало по шагам и предскажите, куда попадёт белая наклейка с U. Затем повторите без остановки на поиск.',
    layerCheck
  ];
  return [
    'На D уже три белые наклейки. Сравните боковые цвета углов до вставки. Здесь белая сторона без исправления порядка углов не даст слой.',
    'Сначала проследите за углом с белой наклейкой на B. Повторите формулу, переключив взгляд на другой угол до конца первой вставки.',
    layerCheck
  ];
}

function tailCheck(state,seq){
  const last=seq.at(-1);
  if(!last||!['U','D'].includes(last[0]))return solvedCheck;
  const before=turn(state,seq.slice(0,-1));
  if(![0,2].every(o=>pairSides(before,o).length===4))return solvedCheck;
  return 'Перед '+last+' на F сверху виден '+color[before[8]]+' цвет, снизу '+color[before[10]]+'. После доворота все шесть граней одноцветны.';
}

// Choose a visible relationship in the current grip rather than reusing the original diagram.
function cornerCue(s){
  const slots=[0,1,2,3,8,9,4,5];
  const labels=[...places.map(p=>'U '+p),'F слева','F справа','R спереди','R сзади'];
  const choices=[];
  for(let i=0;i<slots.length;i++)for(let j=i+1;j<slots.length;j++){
    const a=slots[i],b=slots[j];
    if(s[a]===3||s[b]===3||corners.some(set=>set.includes(a)&&set.includes(b)))continue;
    if(s[a]===s[b]||Math.abs(s[a]-s[b])===3){
      choices.push(labels[i]+' и '+labels[j]+' — '+(s[a]===s[b]?'одинаковые':'противоположные')+' цвета.');
    }
  }
  return choices.length?' Сверьте ориентир в этом хвате. '+choices[0]:'';
}

export function caseNotes(row,formula=row.algorithms[0],grip=''){
  const state=turn(turn(home,row.setup),grip),seq=tokens(formula);
  const motion=transition(formula);
  if(row.goal==='layer'||row.goal==='face'){
    const [how,fast,check]=placement(row,state,grip);
    return [how,fast+' '+motion,check];
  }
  if(row.goal==='oll'||row.goal==='orient'){
    const ortega=row.goal==='orient';
    return [yellow(state),motion+' '+(ortega?'На последних ходах сравните нижние пары для PBL.':'На последних ходах ищите пару в верхнем боковом ряду для PLL.'),ortega?orientCheck:ollCheck];
  }
  if(row.family==='PBL'||row.family==='PLL'){
    const last=row.group?.startsWith('EG')?bottom(state):row.family==='PBL'?'Проверьте оба слоя до начала формулы.':'Проверьте только верхний ряд, нижний слой уже собран.';
    const how='Сверху '+pairText(state,false)+', снизу '+pairText(state,true)+'. '+last;
    const top=pairSides(state),low=pairSides(state,2);
    const cue=!top.length&&!low.length?'Оба обмена диагональные. Начинайте формулу, как только убедились, что ни в одном ряду нет пары.':
      top.length===1&&low.length===1?'Запомните взаимное положение двух пар одним взглядом.':
      top.length===4?'Начните осмотр с нижнего ряда.':low.length===4?'Не переворачивайте куб ради проверки низа.':'По единственной паре определите, в каком слое обмен соседний.';
    return [how,cue+' '+motion,tailCheck(state,seq)];
  }
  const focus={
    'Sune':'Отличите Sune от зеркального случая по соседу жёлтого угла.',
    'Anti-Sune':'Проверьте направление поворота соседнего угла до начала Anti-Sune.',
    L:'Сравните два нежёлтых цвета по второй диагонали U.',
    U:'Сначала найдите боковую жёлтую пару, затем сравните цвета над ней.',
    T:'Ориентируйтесь по двум жёлтым наклейкам на противоположных боковых гранях.',
    Pi:'Используйте единственную боковую жёлтую пару как ориентир.',
    H:'Чтобы различить варианты H, сравните цвета на U вдоль обеих жёлтых пар.'
  };
  return [bottom(state)+' '+yellow(state)+cornerCue(state),focus[row.family]+' '+motion,tailCheck(state,seq)];
}

export function exampleNotes(row,goal){
  if(goal==='layer')return [
    'Белая наклейка направлена '+row.title.toLowerCase()+'. Сопоставьте положение угла спереди справа с рисунком.',
    transition(row.moves)+' Сразу найдите место для следующего белого угла.',
    layerCheck
  ];
  return caseNotes({...row,goal,family:goal==='solved'?'PLL':'OLL'},row.moves);
}

export function planNotes(rows,index=-1){
  const row=rows[index];
  if(!row){
    const first=rows[0],next=rows[1];
    return [
      'Сначала разберите этап «'+first.title+'». Найдите на модели детали, которые меняют положение за первые ходы «'+first.moves.slice(0,3).join(' ')+'».',
      next?'На последних ходах первого этапа уже ищите ориентиры для этапа «'+next.title+'». Отдельно повторите переход «'+first.moves.slice(-2).concat(next.moves.slice(0,2)).join(' ')+'».':'Для этой позиции достаточно одного этапа. '+transition(first.moves),
      'Повторите весь разбор с исходного скрамбла. Все шесть граней должны стать одноцветными.'
    ];
  }
  const s=row.start;
  const motion=transition(row.moves);
  if(row.stage==='FIRST_LAYER'||row.stage==='D_FACE'){
    const faceOnly=row.stage==='D_FACE';
    const white=corners.filter(set=>set.some(i=>s[i]===0)).map(set=>set.find(i=>s[i]===0));
    const count=white.filter(i=>i>=12&&i<16).length;
    return ['Сначала найдите четыре угла с белой наклейкой. Сейчас на D белых наклеек — '+count+'. '+(faceOnly?'Соберите сторону, порядок углов пока свободный.':'Сопоставьте и боковые цвета соседних углов.'),motion,faceOnly?faceCheck:layerCheck];
  }
  if(row.stage==='ORIENT'||row.stage==='OLL')return [yellow(s),motion,row.stage==='OLL'?orientCheck:ollCheck];
  const how=s.slice(0,4).every(v=>v===3)?'Сверху '+pairText(s,false)+', снизу '+pairText(s,true)+'.':bottom(s)+' '+yellow(s);
  return [how,motion,tailCheck(s,row.moves)];
}

export function blindNotes(tab,recipe){
  if(tab==='intro')return [
    'Зафиксируйте хват до скрамбла. Выберите наклейку на развёртке и найдите две другие наклейки этого угла.',
    'Назовите адрес по памяти, начиная с грани выбранной наклейки. Проверьте себя на развёртке, затем повторите в обратном направлении, от адреса к букве.',
    'Для одного угла получаются три разных адреса. Буквы буферного угла А, О и И не входят в ответ.'
  ];
  if(tab==='setups')return [
    recipe.setup.length?'Для буквы '+recipe.slot.letter+' перенесите нужную наклейку в В, выполните «Австралию» и верните детали в исходный хват.':'Цель уже в В. Выполните «Австралию» сразу.',
    recipe.setup.length?'Заканчивая установку ходом '+recipe.setup.at(-1)+', запомните обратный ход '+recipe.undo[0]+'. Сразу после «Австралии» начните с него возврат.':'Отработайте конец «Австралии» без лишнего движения на возврат. Для В установка и возврат не нужны.',
    'В примере после обмена все шесть сторон одноцветны. Для другой позиции проверяйте, что обменялись только два угла.'
  ];
  if(tab==='trace')return [
    'Читайте цепочку от верхней наклейки А. Когда в буфер вернётся его угол, проверьте оставшиеся углы и при необходимости начните новый цикл.',
    'Для разрыва выберите ещё не собранный угол со знакомой установкой. Запомните вход и проследите, с какой наклейки замкнётся цикл.',
    'После последнего обмена все углы должны встать на место и правильно развернуться. У 2×2 нет рёбер, поэтому «Экватор» не требуется.'
  ];
  return [
    'Соедините буквы в пары. Последнюю одиночную букву запомните отдельно. Восстановите цепочку по образам.',
    'Перед вводом назовите по памяти только места разрыва циклов. При ошибке разберите два обмена вокруг первой неверной буквы.',
    'Сверяйте порядок букв, включая выходы из буфера. Если выбран другой допустимый разрыв, решение тоже может быть верным.'
  ];
}
