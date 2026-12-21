import {applyPolyAlg as apply,formatPolyAlg as format,invertPolyAlg as inverse,parsePolyAlg} from '../puzzles/poly-core.mjs';
import {solve3,cases3} from './engine.mjs';
import {groups,inner} from './big.mjs';
import {family} from './art.mjs';

export const examples=["L U L R' B L U' B' R B u l'","U B' R U R' U' B L' R B' l u r","R L' U B L R' U L B' u r","U B L R B' U R' U L R' b r' u"];
export const pathFor=topic=>({keyhole:'keyhole',block:'keyhole',opposite:'keyhole',insert:'keyhole',last:'keyhole',oneflip:'oneflip',oka:'oka',top:'keyhole',intuitive:'v',v:'v',l4e:'l4e',reduce:'reduction',groups:'groups'}[topic]||'lbl');
const reverse=(p,alg)=>format(inverse(alg,p),p);
const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
const grips=new Map();
export function holds(p){
 if(grips.has(p.order))return grips.get(p.order);
 const all=new Map([['',p.solvedState()]]);
 for(const [turns,s] of all)for(const m of ['Uv','Lv','Rv','Bv',"Uv'","Lv'","Rv'","Bv'"]){
   const next=apply(s,p,m);
   if(![...all.values()].some(t=>same(t,next)))all.set((turns+' '+m).trim(),next);
 }
 const result=[...all.keys()];grips.set(p.order,result);return result;
}
export function fits(p,item,alg,grip=''){
 const turns=parsePolyAlg(alg,p);
 if(!turns.length||turns.length>240||!holds(p).includes(grip))return false;
 const initial=apply(p.solvedState(),p,item.setup);
 const target=apply(initial,p,item.variants[0]);
 const result=apply(apply(initial,p,grip),p,turns);
 return holds(p).some(h=>same(apply(target,p,h),result));
}
export function ranked(p,item){
 const list=[...new Set(item.variants)].map(alg=>{
  const seq=parsePolyAlg(alg,p),moves=seq.filter(m=>!m.whole).length;
  const time=seq.reduce((t,m)=>t+(m.whole?2.5:m.axis==='B'?1.5:m.axis==='U'?1.1:1)+.08*Math.max(0,m.layers.length-2),0);
  const effort=new Set(seq.map(m=>m.token)).size+seq.filter(m=>m.axis==='B'||m.whole).length*2+.28*moves;
  return {alg,moves,time,effort};
 }).sort((a,b)=>a.time-b.time);
 const easiest=[...list].sort((a,b)=>a.effort-b.effort)[0];
 const middle=[...list].filter(t=>t!==list[0]&&t!==easiest&&t.alg!==item.beginner).sort((a,b)=>a.time+a.effort-b.time-b.effort)[0];
 return list.map((v,i)=>({...v,label:[!i&&'Быстрый',v===easiest&&'Удобный',v===middle&&'Баланс',v.alg===item.beginner&&'По связкам'].filter(Boolean).join(' · ')||'Вариант '+(i+1)}));
}
const simple=(p,title,alg,hint,extra=[])=>({title,setup:reverse(p,alg),variants:[format(alg,p),...extra],hint});
function wide(p,alg){return alg.replaceAll('3',String(p.order-1));}
function paired(p){
 const first=wide(p,"3Rw' 3Lw 3Rw 3Lw'"),second=wide(p,"3Uw' 3Lw' 3Uw 3Lw"),alg=first+' '+second;
 const c=simple(p,'Два ребра без смены хвата',alg,'Запомните общую левую ось. В первой четвёрке работает правая рука, во второй замените правую ось верхней и смените направление левой.');
 const labels=Uint32Array.from(p.facelets,f=>f.index);
 for(const h of ['Lv',"Lv'"]){
  const next=second.replaceAll('U','R'),trial=[h,next,reverse(p,h)].join(' ');
  if(same(apply(labels,p,trial),apply(labels,p,second))){c.variants.push(first+' '+trial);break;}
 }
 return c;
}
export function walk(p,method='lbl',scramble){
 const n=p.order;
 if(n>4&&method==='groups')return groups(p);
 if(n===3){
  let setup=scramble||examples[method==='lbl'?0:method==='v'?2:1];
  const s=apply(p.solvedState(),p,setup);
  return solve3(p,s,{method,base:0}).stages.map(stage=>{
   const result={...stage,setup};
   setup=(setup+' '+stage.alg).trim();return result;
  });
 }
 let actions=n===2?[['Передние вершины',"l r'"],['Верхняя и задняя вершины',"u b"]]:[
  ['Кончики',"r l' u"],['Оси основания',"B L'"],['Середины и крылья',"3Rw' 3Lw 3Rw 3Lw'"],
  ['Две кромки',paired(p).variants[0]],['Крылья',"R' 3Lw R 3Lw'"],['Верхняя ось',"(R' 3Lw R' 3Lw')2"],['Центры',"(3Rw' R 3Lw 3Rw' R 3Lw')2"]
 ];
 if(method==='reduction'||n>4)actions=[['Кончики и оси',"r l' u B"],['Соединение крыльев',"L 3Rw' L' 3Rw"],['Как на 3×3',"3Rw' 3Lw 3Rw 3Lw'"],['Финиш центров',"(3Rw' R 3Lw 3Rw' R 3Lw')2"]];
 const algs=actions.map(([,a])=>format(wide(p,a),p));
 return actions.map(([title],i)=>({title,setup:reverse(p,algs.slice(i).join(' ')),variants:[algs[i]],hint:i===actions.length-1?'Закончите пример и проверьте одноцветность всех четырёх граней.':'Сравните положение деталей до и после связки. Следующий шаг начнётся ровно там, где закончился этот.'}));
}
function stage(p,method,k,index=1){
 const list=walk(p,method,examples[index]);return list.find(t=>t.id===k)||list[0];
}
function basics(p,topic){
 const c=(...args)=>simple(p,...args);
 const tips=[c('По часовой стрелке','u','Смотрите на верхнюю вершину прямо вдоль оси. Поверните только кончик на треть оборота.'),c('Обратный поворот',"r'",'Штрих меняет направление. Остановитесь, когда все три цвета совпадут с соседними.')];
 switch(topic){
  case 'tips':return tips;
  case 'mini':return [c('Все четыре кончика',"u l' r b'",'Сначала определите направление заднего кончика. Выполните четыре поворота в любом удобном порядке.',["b' l' u r"])];
  case 'base':return [stage(p,'lbl','centers',1),stage(p,'lbl','centers',0)];
  case 'edges':return [c('Правая вставка',"R U' R'",'Откройте место справа, подведите ребро сверху и верните правую часть.'),c('Левая вставка',"L' U L",'Зеркальная вставка сохраняет две остальные кромки основания.'),stage(p,'lbl','edge3',2)];
  case 'l3e':return cases3(p).l3e;
  case 'last':return cases3(p).keyhole;
  case 'keyhole':case 'block':return [stage(p,'keyhole','block',topic==='block'?2:1),stage(p,'keyhole','block',3)];
  case 'opposite':return [stage(p,'keyhole','centers'),stage(p,'keyhole','centers',2)];
  case 'insert':return [stage(p,'keyhole','insert'),stage(p,'keyhole','insert',3),stage(p,'keyhole','insert',2)];
  case 'top':return ['keyhole','oneflip','oka'].map((m,i)=>({...stage(p,m,'block'),title:['Keyhole','One Flip','Oka'][i]}));
  case 'v':return [stage(p,'v','v',2),stage(p,'v','v',1)];
  case 'intuitive':return [stage(p,'v','insert',2),stage(p,'v','l3e',2)];
  case 'oneflip':case 'oka':return ['block','insert','l3e'].map(k=>stage(p,topic,k,3));
  case 'parts':case 'masterbase':return [...tips.slice(0,1),c('Ось с кончиком','R','Заглавная буква поворачивает два слоя вместе.'),c('Широкая вставка',"3Rw' 3Lw 3Rw 3Lw'",'Захватите три слоя. Число перед буквой обозначает ширину, а не количество повторов.')].slice(topic==='parts'?0:1);
  case 'flip':return [paired(p)];
  case 'axis':return ["(R' 3Lw R' 3Lw')2","(3Lw R 3Lw' R)2"].map((a,i)=>c(['Первое направление','Обратное направление'][i],a,'Сравните наклейки оси с гранями по обе стороны. Выполните две одинаковые четвёрки и проверьте рёбра.'));
  case 'centers':case 'bigcen':{
   const a=wide(p,"(3Rw' R 3Lw 3Rw' R 3Lw')2");
   return [c('Цикл вперёд',a,'Определите, куда должна перейти первая деталь. Найдите неподвижную группу и сохраните её.'),c('Цикл назад',reverse(p,a),'Смените направление цикла. Каждая деталь должна сразу попасть на целевую грань.'),c('Две пары',wide(p,Array(3).fill("3Rw' 3Lw 3Rw 3Lw'").join(' ')),'Сгруппируйте цвета попарно. Повторите одну и ту же четвёрку трижды.')];
  }
  case 'groups':case 'reduce':return walk(p,topic==='reduce'?'reduction':'groups');
  case 'triples':case 'wings':case 'bigwing':{
   const list=topic==='triples'?["3Rw' 3Lw 3Rw 3Lw'","3Lw 3Rw' 3Lw' 3Rw","R' 3Lw R 3Lw'","L 3Rw' L' 3Rw"]:["R' 3Lw R 3Lw'","L 3Rw' L' 3Rw","3Rw' L 3Rw L'","3Lw R' 3Lw' R","3Lw R' 3Lw' R U R' 3Lw R 3Lw'"];
   const outer=list.map((a,i)=>c((i===4?'Освобождение места':i<2&&topic==='triples'?'Широкая вставка':'Смешанная вставка')+' · '+(i+1),wide(p,a),i===4?'Выньте мешающую деталь, поверните верхнюю ось и верните связку в обратном порядке.':'Следите за одним крылом. Поворот уводит соседнюю деталь, возврат восстанавливает её положение.'));
   return topic==='bigwing'?[...outer,...inner(p)]:outer;
  }
 }
 throw new Error('Неизвестный урок '+topic);
}
export function cards(p,item){
 if(item.topic==='l4e')return [cases3(p).l4e[item.index]];
 return basics(p,item.topic);
}
export function focusFor(p,card){
 const s=apply(p.solvedState(),p,card.setup),end=apply(s,p,card.variants[0]);
 const active=new Set(s.flatMap?[]:Array.from(s,(_,i)=>i).filter(i=>s[i]!==end[i]));
 const ids=Uint32Array.from(s,(_,i)=>i);
 const perm=apply(ids,p,card.variants[0]);
 for(let i=0;i<perm.length;i++)if(perm[i]!==i)active.add(perm[i]);
 return active.size?active:'all';
}
export function groupKey(p,i){return family(p,i)+' · '+p.axes.map(a=>p.layerFor(a.id,i)+1).sort((a,b)=>a-b).join(' / ');}
