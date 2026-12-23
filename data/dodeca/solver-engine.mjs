import {
  createPolyPuzzle, applyPolyAlg, generatePolyScramble, getPolyPermutation,
  invertPolyAlg, isPolySolved, parsePolyAlg, formatPolyAlg
} from '../puzzles/poly-core.mjs';
import {suggestPoly} from '../puzzles/solver-poly.mjs';

export const notationLimit=2048;
export const pageLength=24;
const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
export function readPosition(puzzle,input){
  if(!input || input.length!==puzzle.faceletCount)throw Error('Размер позиции не совпадает с выбранным додекаэдром.');
  const counts=new Int32Array(13);
  for(const f of puzzle.facelets){
    const c=input[f.index];
    if(!Number.isInteger(c)||c<0||c>12||f.black!==(c===12))throw Error('Проверьте цвета деталей и неподвижные тёмные участки.');
    counts[f.color]++;counts[c]--;
  }
  if(counts.some(Boolean))throw Error('Число наклеек каждого цвета должно совпадать с собранной головоломкой.');
  return Uint32Array.from(input);
}
export function startPosition(puzzle,setup='',base){
  const origin=base?readPosition(puzzle,base):puzzle.solvedState();
  const moves=parsePolyAlg(setup,puzzle);
  if(moves.length>notationLimit)throw Error('Введите не более '+notationLimit+' ходов за один раз.');
  return {state:applyPolyAlg(origin,puzzle,moves),setup:moves.map(m=>m.token).join(' ')};
}
export function scramble(puzzle,rng=Math.random){
  const count=puzzle.order===2?10:puzzle.order===3?18:Math.min(36,12+puzzle.order*2);
  return formatPolyAlg(generatePolyScramble(puzzle,{length:count,rng}),puzzle);
}

// Bidirectional colour search. A collision-free key avoids comparing pictures
// or depending on the scramble. The final path is replayed with poly-core.
const key=state=>String.fromCharCode(...state);
const turn=(state,permutation)=>{
  const changed=new Uint8Array(state.length);
  for(let i=0;i<changed.length;i++)changed[i]=state[permutation[i]];
  return changed;
};
function turnsOf(puzzle,setup){
  const bases=new Set(puzzle.axes.map(a=>a.id));
  if(puzzle.order>=4&&puzzle.order<=8){
    for(const a of puzzle.axes)for(const token of ['2'+a.id,a.id+'w'])bases.add(token);
  }
  // Also consider the slice widths in the input, without using their order.
  for(const move of parsePolyAlg(setup,puzzle)){
    if(!move.whole&&bases.size<48)bases.add(move.token.replace(/[12]?'?$/,''));
  }
  const generators=[];
  for(const base of bases){
    const one=getPolyPermutation(puzzle,base);
    let permutation=one;
    for(const suffix of ['','2',"2'","'"]){
      generators.push({move:base+suffix,permutation,base});
      if(suffix!=="'"){
        const next=new Uint32Array(one.length);
        for(let i=0;i<one.length;i++)next[i]=permutation[one[i]];
        permutation=next;
      }
    }
  }
  return generators;
}
export function shortPath(puzzle,state,setup=''){
  if(isPolySolved(state,puzzle))return [];
  const goal=puzzle.solvedState(),target=key(goal),start=key(state);
  const generators=turnsOf(puzzle,setup),back=new Map(),layers=[];
  for(const g of generators){
    const position=turn(goal,g.permutation),k=key(position);
    if(k===start)return invertPolyAlg([g.move],puzzle).map(m=>m.token);
    if(!back.has(k))back.set(k,[g.move]);
    layers.push([position,g]);
  }
  const front=generators.map(g=>[turn(state,g.permutation),g]);
  const join=(moves,match)=>moves.concat(invertPolyAlg(match,puzzle).map(m=>m.token));
  for(const [a,g] of front){
    const k=key(a);
    if(k===target)return [g.move];
    if(back.has(k))return join([g.move],back.get(k));
  }
  // Bound memory independently of the size of the dodecahedron.
  if(puzzle.order>5)return null;
  if(puzzle.order<=3){
    for(const [a,g] of layers)for(const h of generators){
      if(g.base===h.base)continue;
      const k=key(turn(a,h.permutation));
      if(!back.has(k))back.set(k,[g.move,h.move]);
    }
    for(const [a,g] of front){
      const k=key(a);
      if(back.has(k))return join([g.move],back.get(k));
    }
  }
  for(const [a,g] of front)for(const h of generators){
    if(g.base===h.base)continue;
    const k=key(turn(a,h.permutation));
    if(back.has(k))return join([g.move,h.move],back.get(k));
  }
  return null;
}
export function verifyStage(puzzle,state,alg,{stage='SHORT',title,after,fixed=[],newly=[],tip=''}={}){
  const moves=parsePolyAlg(alg,puzzle).map(m=>m.token);
  const end=applyPolyAlg(state,puzzle,moves);
  if(!moves.length||same(end,state)||after&&!same(end,after))throw Error('Ошибка проверки хода. Позиция осталась прежней.');
  const done=isPolySolved(end,puzzle);
  if(!after&&!done)throw Error('Формула не собирает эту позицию.');
  const faces=[...new Set(newly.map(i=>puzzle.facelets[i].face))];
  return {stage,title,moves,end,done,tip,faces,fixed:fixed.length,newly:newly.length};
}
export async function nextStep(puzzle,input,{mode='auto',setup='',exercises=[],shortOnly=false,onProgress=()=>{}}={}){
  const state=readPosition(puzzle,input);
  if(isPolySolved(state,puzzle))return null;
  if(mode==='reverse')return verifyStage(puzzle,state,invertPolyAlg(setup,puzzle),{stage:'REVERSE',title:'Обратная формула',tip:'Сверьте последний ход скрамбла. Здесь повороты идут в обратном порядке, каждый в противоположную сторону.'});
  if(mode==='auto'){
    onProgress('Сверяю с уроками и ищу короткую связку…');
    const exact=exercises.find(e=>e.setup===setup&&setup);
    const sequence=exact?[exact,...exercises.filter(e=>e!==exact)]:exercises;
    for(const exercise of sequence){
      if(!exercise.setup||!exercise.alg||!same(state,startPosition(puzzle,exercise.setup).state))continue;
      return verifyStage(puzzle,state,exercise.alg,{stage:'LESSON',title:exercise.title,tip:exercise.tip});
    }
    const short=shortPath(puzzle,state,setup);
    if(short)return verifyStage(puzzle,state,short,{stage:'SHORT',title:'Короткая связка',tip:'Проследите, как перемещаются цвета вдоль общей кромки. Положение остальных деталей сравните после всей связки.'});
  }
  if(shortOnly)throw Error('Для расчёта групп на этом размере требуется фоновый поток. Перезапустите приложение или выберите «Обратить скрамбл».');
  const plan=await suggestPoly(state,puzzle,{onProgress:p=>onProgress(p.message||'Проверяю группы деталей…')});
  const c=plan.candidates[0];
  if(!c)throw Error(plan.coverage?.message||'Нет проверенного перехода для этой позиции.');
  return verifyStage(puzzle,state,c.moves,{stage:c.stage,title:c.title,after:c.state,fixed:c.fixedIndices,newly:c.newlyFixedIndices});
}
export async function *solveRequest({size,setup='',base,state,mode='auto',action='solve',exercises=[],moves,shortOnly=false},onProgress=()=>{}){
  const puzzle=createPolyPuzzle('dodecahedron',size);
  if(action==='prepare'){
    const start=startPosition(puzzle,setup,base);
    yield {...start,done:isPolySolved(start.state,puzzle)};return;
  }
  if(action==='preview'){yield {state:applyPolyAlg(readPosition(puzzle,state),puzzle,moves)};return;}
  let current=readPosition(puzzle,state);
  // One new group per iteration. Include a safety bound for corrupt tables.
  for(let i=0;i<=puzzle.faceletCount;i++){
    const step=await nextStep(puzzle,current,{mode,setup,exercises,shortOnly,onProgress});
    if(!step)return;
    yield step;
    if(step.done||action!=='all')return;
    current=step.end;mode='groups';
  }
  throw Error('Переходы повторяются. Остановите поиск и проверьте позицию.');
}
