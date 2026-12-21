import {formatPolyAlg,invertPolyAlg} from '../puzzles/poly-core.mjs';

// Each two-colour piece has two layer numbers a,b at the ends of its
// edge. For the two triangle orientations a+b equals n+1 or n+2.
function cycle(n,a,b){
  const first="["+a+"R',"+b+"L]";
  // The second orientation also moves centre stickers. The commutator
  // with the opposite end layers cancels those changes, leaving a 3-cycle.
  return a+b===n+1?first:'['+first+',['+n+'R,'+n+'L]]';
}
function layers(n){
  const rows=[];
  for(let a=3;a<=Math.ceil(n/2);a++){
    for(const b of [n+1-a,n+2-a]){
      if(a>=b)continue; // a=b is the unique middle piece
      rows.push({
        title:'Внутренние крылья · слои '+a+' и '+b,
        alg:cycle(n,a,b),
        hint:'Считайте от концов ребра. У нужного крыла номера слоёв '+a+' и '+b+
          '. Следите за обеими наклейками. '+(a+b===n+1?
            'Четыре хода меняют местами три крыла. Сравните с соседней деталью ближе к вершине.':
            'Разделите формулу на четыре четвёрки. В третьей и четвёртой отмените движения первых двух в том же порядке. '+n+'R поворачивает только крайний слой напротив R.')
      });
    }
  }
  return rows;
}
const reverse=(p,alg)=>formatPolyAlg(invertPolyAlg(alg,p),p);
function card(p,{title,alg,hint},setup){
  return {title,setup:setup??reverse(p,alg),variants:[formatPolyAlg(alg,p)],hint};
}
export function inner(p){
  const rows=layers(p.order);
  if(rows.length===1)rows.push({
    title:'Внутренние крылья · обратный цикл',alg:reverse(p,rows[0].alg),
    hint:'Найдите те же три позиции на слоях 3 и 4. Сравните, куда должно уйти первое крыло. Для обратного цикла начните с крайних слоёв.'
  });
  return rows.map(row=>card(p,row));
}
export function groups(p){
  const n=p.order,middle=Math.floor(n/2)+1;
  const rows=[
    {title:'Кончики',alg:"u l' r b'",hint:'Поверните каждый кончик к цветам осевой детали. Дальше они будут двигаться вместе.'},
    {title:'Осевые детали',alg:"B' L R",hint:'Смотрите на наклейки под кончиками. Разверните три оси к общему цвету основания.'},
    {title:'Середины рёбер',alg:cycle(n,middle,middle),
      hint:'Отсчитайте от обоих концов ребра слой '+middle+'. У средней детали два номера совпадают. Проследите за циклом трёх таких деталей.'},
    {title:'Внешние крылья',alg:cycle(n,2,n-1),
      hint:'Начните со второго слоя от вершины. Поворот '+(n-1)+'L захватывает один слой. По окончании проверьте середины рёбер.'},
    ...layers(n),
    {title:'Пять центральных наклеек',alg:"[3R',"+(n-1)+"L]3",
      hint:'После первой четвёрки временно сместятся три крыла. Повторите четвёрку ещё дважды. Крылья вернутся на место, а пять наклеек внутри граней завершат свой цикл.'}
  ];
  // Build one continuous worked solve. Every following card starts at
  // exactly the sticker arrangement produced by the preceding card.
  const cards=[];
  let setup='';
  for(const row of rows.reverse()){
    setup=(setup+' '+reverse(p,row.alg)).trim();
    cards.unshift(card(p,row,setup));
  }
  return cards;
}
