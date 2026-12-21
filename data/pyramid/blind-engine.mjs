/* Pyraminx BLD. Letters name positions in a physical orbit. Each pair is
 * evaluated as a cycle through the selected buffer, not a scramble reversal.
 * Sparse conjugations use the game's physical generators and verified seeds. */
import {applyPolyAlg, createPolyPuzzle, invertPolyAlg, normalizePolyMove} from '../puzzles/poly-core.mjs';
import {buildModel,tableForOrbit} from '../puzzles/solver-poly-large.mjs';
import {PYRAMID_TABLES} from '../puzzles/solver-poly-pyramid-data.mjs';

export const alphabet='АБВГДЕЖЗИКЛМ';
const axes='ULRB';
const unique=items=>new Set(items).size;
const join=(...words)=>words.filter(Boolean).join(' ');
const inverse=(p,s)=>invertPolyAlg(s,p).map(m=>m.token).join(' ');
const expect=(ok,message)=>{if(!ok)throw new Error(message);};
const cache=new Map();
const arrKey=a=>a.join(',');
function modelFor(order){
  if(cache.has(order))return cache.get(order);
  const model=buildModel('pyramid',order);
  model.seeds=new Map(PYRAMID_TABLES[order]?.seeds||[]);
  model.tables=new Map();
  model.macros=new Map();
  model.labels=Uint32Array.from(model.goal,(_,i)=>i);
  if(cache.size>=2)cache.delete(cache.keys().next().value);
  cache.set(order,model);return model;
}
function simplify(p,word){
  const reduced=[];
  for(const move of p.parseAlg(word)){
    const last=reduced.at(-1);
    if(last&&last.axis===move.axis&&arrKey(last.layers)===arrKey(move.layers)){
      reduced.pop();
      if((last.turns+move.turns)%3)reduced.push(normalizePolyMove({...move,turns:last.turns+move.turns},p));
    }else reduced.push(move);
  }
  return reduced.map(m=>m.token).join(' ');
}
function triple(a,b,c){return a<b&&a<c?[a,b,c]:b<c?[b,c,a]:[c,a,b];}
function pair(a,b){return a<b?[a,b]:[b,a];}

// Mapping names the home of the occupant. Two virtual swaps B↔a, B↔b
// must physically pull a ← B, b ← a, B ← b. Separate cycles reopen at
// their first target. An even permutation always gives complete pairs.
export function tracePermutation(input,buffer){
  const left=[...input],result=[];
  expect(input.every(x=>Number.isInteger(x)&&x>=0&&x<input.length)&&unique(input)===input.length,'В группе повторяются детали.');
  expect(Number.isInteger(buffer)&&buffer>=0&&buffer<left.length,'Буфер вне группы.');
  let opening=-1;
  for(let i=0;i<2*left.length;i++){
    const start=left[buffer]===buffer;
    const target=start?left.findIndex((v,j)=>v!==j):left[buffer];
    if(target<0)return result;
    if(start)opening=target;
    const close=!start&&target===opening;
    result.push({target,start,close});
    [left[buffer],left[target]]=[left[target],left[buffer]];
    if(close)opening=-1;
  }
  throw Error('Не удалось замкнуть цикл.');
}
function pairsOf(map,b){
  const trace=tracePermutation(map,b);
  expect(!(trace.length%2),'Нечётная перестановка в отдельной группе недопустима. Проверьте раскраску.');
  const result=[];
  for(let i=0;i<trace.length;i+=2){
    const first=trace[i],second=trace[i+1];
    expect(unique([b,first.target,second.target])===3,'Цикл должен затрагивать три разные детали.');
    result.push({first,second});
  }
  return result;
}
function matchHomes(model,orbit,state,buffer){
  const signature=(s,id)=>{
    const a=model.pieceFacets[id].map(i=>s[i]);return arrKey(orbit.oriented?a:a.sort());
  };
  const goals=orbit.indices.map(i=>signature(model.goal,i)),actual=orbit.indices.map(i=>signature(state,i));
  expect(arrKey([...actual].sort())===arrKey([...goals].sort()),'Проверка цветов не пройдена. В одной группе не хватает деталей или есть повторы.');
  const map=actual.map((a,i)=>a===goals[i]?i:-1);
  // One-colour centres of the same colour in an orbit are interchangeable.
  const free=new Set(map.flatMap((v,i)=>v===-1?[i]:[]));
  while(free.size){
    const first=free.has(buffer)?buffer:free.values().next().value;
    let cur=first;
    while(true){
      free.delete(cur);
      if(actual[cur]===goals[first]){map[cur]=first;break;}
      map[cur]=[...free].find(i=>goals[i]===actual[cur]);
      cur=map[cur];
    }
  }
  if(!(tracePermutation(map,buffer).length%2))return {map};
  let best=Infinity,swap;
  for(let i=0;i<map.length;i++)for(let j=i+1;j<map.length;j++)if(actual[i]===actual[j]){
    const trial=[...map];[trial[i],trial[j]]=[map[j],map[i]];
    const cost=tracePermutation(trial,buffer).length*3+Number(map[i]===i)+Number(map[j]===j);
    if(cost<best){best=cost;swap=[i,j];}
  }
  if(swap){const [i,j]=swap;[map[i],map[j]]=[map[j],map[i]];}
  return {map,swap};
}
function moved(model,perm,o){
  return o.indices.filter(id=>model.pieces[id].some(f=>perm[f]!==f));
}
const setupRecipe=(setup,base,undo)=>({setup,base,undo,alg:join(setup,base,undo)});

// A centre/edge commutator on a large order can also move twelve-piece
// orbits. Restore their *labels*, not just their colours, before finishing
// the macro. This lets the student memorise every orbit on the original puzzle.
function isolate(m,word,allowed){
  const {puzzle:p,labels,orbits,pieceOf,pieces}=m;
  const perm=applyPolyAlg(labels,p,word);
  const parts=[word];
  for(const o of orbits){
    if(allowed.includes(o.id)||!moved(m,perm,o).length)continue;
    expect(o.indices.length===12&&o.oriented,'Базовая формула затронула другую связанную группу.');
    const map=o.indices.map(i=>o.indices.indexOf(pieceOf[perm[pieces[i][0]]]));
    const i=map.findIndex((v,j)=>v!==j);
    for(const {first,second} of pairsOf(map,i)){
      const {table}=table12(m,o);
      parts.push(table.algorithm(o.indices[i],o.indices[second.target],o.indices[first.target]).join(' '));
    }
  }
  const alg=simplify(p,parts.join(' '));
  const result=applyPolyAlg(labels,p,alg);
  expect(result.every((v,i)=>v===i||allowed.includes(m.orbitOf[pieceOf[i]])),'Не удалось изолировать группу.');
  return {alg,result};
}
function table12(m,o){
  if(m.tables.has(o.id))return m.tables.get(o.id);
  let seed=m.seeds.get(o.id);
  if(!seed){
    // Coupled wings share two inner depths. Their commutator can also
    // cycle two independent centre groups, each with its own seed.
    const ds=m.generators.slice(0,m.puzzle.order-1).filter(g=>o.indices.some(i=>g.piecePermutation[i]!==i)).map(g=>g.layer+1);
    expect(ds.length===2,'Не удалось определить глубину крыльев.');
    seed=`${ds[0]}U ${ds[1]}L ${ds[0]}U' ${ds[1]}L'`;
  }
  const {alg,result}=isolate(m,seed,[o.id]);
  const changed=moved(m,result,o);
  expect(changed.length===3,'Базовая связка должна переставлять три детали.');
  const next=i=>m.pieceOf[result[m.pieces[i][0]]],a=changed[0],b=next(a),c=next(b);
  expect(next(c)===a&&unique([a,b,c])===3,'Не удалось проверить цикл.');
  const entry={base:alg,table:tableForOrbit(m,o,{cycle:[a,b,c],word:alg.split(' ')})};
  m.tables.set(o.id,entry);return entry;
}
function recipe12(m,o,slots){
  const {base,table}=table12(m,o),word=table.algorithm(...slots.map(i=>o.indices[i]));
  const half=(word.length-base.split(' ').length)/2;
  return setupRecipe(word.slice(0,half).join(' '),base,half?word.slice(-half).join(' '):'');
}

// Use the same seed from any holding angle by conjugating a small set
// of labelled targets. For middle edges each of the two stickers must
// arrive on the correct side. A different alphabet block handles flips.
function conjugations(p,bases,gens,canonical){
  const queue=[],entries=new Map();
  function add(slots,base,setup){
    const key=arrKey(canonical(...slots));
    if(entries.has(key))return;
    entries.set(key,setupRecipe(setup,base,inverse(p,setup)));queue.push({slots,base,setup});
  }
  for(const {slots,base} of bases)add(slots,base,'');
  for(const {slots,base,setup} of queue)for(const {perm,token} of gens)add(slots.map(i=>perm[i]),base,join(token,setup));
  return slots=>{
    const found=entries.get(arrKey(canonical(...slots)));
    expect(found,'Не найдена установка для выбранной пары.');return found;
  };
}
function simpleTable(m,o,flips){
  const key=o.id+'-'+flips;
  if(m.macros.has(key))return m.macros.get(key);
  const {puzzle:p,pieces}=m,n=p.order;
  const isCenter=o.stickers===1;
  const layer=isCenter?m.generators.slice(0,n).find(g=>o.indices.some(i=>g.piecePermutation[i]!==i)).layer+1:Math.floor(n/2)+1;
  const lift=word=>n===3?word:word.replace(/[ULRB]/g,x=>String(layer)+x);
  const gens=[...axes].flatMap(x=>[x,x+"'"]).map(t=>{
    const token=lift(t);return {token,perm:p.getPermutation(token)};
  });
  const bases=[];
  for(const x of (isCenter?[...axes]:['U'])){
    const adjacent=axes[(axes.indexOf(x)+1)%4];
    const centerWord=n===4?`${x} ${adjacent} ${x} ${adjacent}' ${x} ${adjacent} ${x} ${adjacent}'`:x;
    const cycleWord="U L U' L'"+(n===4?" U L U' L'":'');
    const flipWord="U L U' L R' L' R L'"+(n===4?" U R U' R'".repeat(3):'');
    const {alg,result}=isolate(m,lift(isCenter?centerWord:flips?flipWord:cycleWord),[o.id]);
    const changes=moved(m,result,o);
    expect(changes.length===(flips?2:3),'Проверьте основу формулы.');
    if(flips){
      bases.push({slots:changes.map(i=>pieces[i][0]),base:alg});
      continue;
    }
    for(const a of pieces[changes[0]]){
      const b=result[a],c=result[b];
      expect(result[c]===a,'Ошибка проверки направления цикла.');
      bases.push({slots:[a,b,c],base:alg});
      if(isCenter)bases.push({slots:[a,c,b],base:inverse(p,alg)});
    }
  }
  const find=conjugations(p,bases,gens,flips?((a,b)=>pair(m.pieceOf[a],m.pieceOf[b])):triple);
  const lookup=slots=>find(slots.map(i=>pieces[o.indices[i]][0]));
  m.macros.set(key,lookup);return lookup;
}
function axisRecipe(m,axis,reverse,tip){
  const key='axis-'+axis+reverse+tip;
  if(m.macros.has(key))return m.macros.get(key);
  let alg=tip?axis.toLowerCase():axis;
  if(!tip&&m.puzzle.order===3){
    const y=axes[(axes.indexOf(axis)+1)%4];
    alg=`${axis} ${y} ${axis} ${y}' ${axis} ${y} ${axis} ${y}'`;
  }
  const base=isolate(m,reverse?inverse(m.puzzle,alg):alg,tip?[0]:[0,1]).alg;
  const recipe=setupRecipe('',base,'');m.macros.set(key,recipe);return recipe;
}
function orientation(m,state,axis,tip){
  const {puzzle:p,goal,pieces,orbits}=m;
  const id=orbits[tip?0:1].indices.find(i=>p.layerFor(axis,pieces[i][0])===(tip?0:1));
  const indices=pieces[id];
  const turn=tip?axis.toLowerCase():axis;
  const direction=['',turn,turn+"'"].findIndex(token=>{
    const perm=token?p.getPermutation(token):null;
    return indices.every(i=>state[perm?perm[i]:i]===goal[i]);
  });
  expect(direction>=0,'Проверьте порядок цветов у вершины '+axis+'.');
  return {id,direction};
}

// The tip colour triple identifies its axis, even after a whole rotation.
// Remap colours to a fixed internal frame without changing the displayed grip.
function frame(m,input){
  const {orbits,pieces,puzzle:p}=m,colors=Array(4);
  expect(input?.length===p.faceletCount&&input.every(v=>Number.isInteger(v)&&v>=0&&v<4),'Проверьте цвета всех наклеек.');
  for(let i=0;i<4;i++){
    const id=orbits[0].indices.find(j=>p.layerFor(axes[i],pieces[j][0])===0);
    const used=pieces[id].map(k=>input[k]);
    expect(unique(used)===3,'У кончика должно быть три разных цвета.');
    colors[i]=[0,1,2,3].find(c=>!used.includes(c));
  }
  expect(unique(colors)===4&&!(tracePermutation(colors,0).length%2),'Цвета вершин не образуют допустимый хват.');
  return colors;
}

function recipeFor(m,block,letters){
  const {labels,id,buffer,orbit,reverse}=block;
  const indices=[...letters].map(c=>labels.findIndex(l=>l.letter===c));
  expect(indices.every(i=>i>=0),'В этой группе нет такой буквы.');
  if(id==='axes'||id==='tips'){
    expect(indices.length===1,'Для направления укажите одну букву.');
    const {axis,dir}=labels[indices[0]];
    return axisRecipe(m,axis,dir===2,id==='tips');
  }
  expect(indices.length===2&&indices[0]!==indices[1],'Для пары нужны две разные буквы.');
  const orbitData=m.orbits[orbit];
  if(id==='flips')return simpleTable(m,orbitData,true)(indices);
  expect(!indices.includes(buffer),'Буфер нельзя включать в пару целей.');
  const [a,b]=indices,slots=reverse?[buffer,a,b]:[buffer,b,a];
  return labels.length===12?recipe12(m,orbitData,slots):simpleTable(m,orbitData,false)(slots);
}

export function analyzeBlind(order,source,{buffers={},reverse=false,signal}={}){
  if(signal?.aborted)throw new DOMException('Отменено','AbortError');
  const m=modelFor(order),{puzzle:p,goal}=m;
  const scramble=typeof source==='string'?p.parseAlg(source).map(t=>t.token).join(' '):'';
  const input=typeof source==='string'?applyPolyAlg(goal,p,scramble):source;
  const colors=frame(m,input),start=Uint32Array.from(input);
  let state=Uint32Array.from(input,c=>colors.indexOf(c));
  const blocks=[],steps=[];
  function append(o,id,title,labels,buffer=null){
    const block={id,title,labels,buffer,reverse:buffer!==null&&reverse,steps:[],letters:'',start:steps.length,orbit:o.id,faces:o.indices.flatMap(i=>m.pieces[i])};
    blocks.push(block);return block;
  }
  function record(block,letters,description,targets){
    const recipe=recipeFor(m,block,letters);
    const step={...recipe,letters,description,targets,index:steps.length,blockId:block.id};
    state=applyPolyAlg(state,p,recipe.alg);
    steps.push(step);block.steps.push(step);block.letters+=letters;
  }
  function addOrientation(tip){
    const o=m.orbits[tip?0:1];
    const labels=[],ops=[];
    for(const axis of axes){
      const {id,direction}=orientation(m,state,axis,tip);
      for(const dir of [1,2]){
        const label={letter:alphabet[labels.length],faces:m.pieces[id],axis,dir,
          name:axis+(dir===1?' ↻':' ↺')};
        labels.push(label);
        if(direction===dir)ops.push({label,axis,reverse:dir===2});
      }
    }
    const block=append(o,tip?'tips':'axes',tip?'Кончики':'Осевые детали',labels);
    for(const {label,axis,reverse} of ops){
      record(block,label.letter,
        `${tip?'Кончики':'Оси'} · ${axis} · ${reverse?'против часовой стрелки':'по часовой стрелке'}`,[label.letter]);
    }
  }
  function addOrbit(o,id,title){
    if(signal?.aborted)throw new DOMException('Отменено','AbortError');
    const labels=o.indices.map((piece,i)=>{
      const faces=m.pieceFacets[piece],letter=alphabet[i];
      return {letter,faces,name:faces.map(f=>p.facelets[f].face).join('·')};
    });
    const buffer=buffers[id]??0;
    const block=append(o,id,title,labels,buffer);
    const {map,swap}=matchHomes(m,o,state,buffer);
    block.map=map;
    block.swap=swap;
    for(const {first,second} of pairsOf(map,buffer)){
      const a=first.target,b=second.target;
      const cycle=[buffer,a,b].map(i=>labels[i].letter);
      const markers=[first,second].flatMap((t,i)=>t.start?['начало нового цикла на '+cycle[i+1]]:t.close?['возврат к '+cycle[i+1]]:[]);
      if(reverse)[cycle[1],cycle[2]]=[cycle[2],cycle[1]];
      record(block,cycle.slice(1).join(''),cycle.concat(cycle[0]).join(reverse?' ← ':' → ')+(markers.length?' · '+markers.join(', '):''),cycle);
    }
    if(id==='edges'){
      const left=o.indices.flatMap((v,i)=>m.pieces[v].every(f=>state[f]===goal[f])?[]:[i]);
      expect(left.length%2===0,'Одно ребро нельзя перевернуть отдельно. Проверьте цвета.');
      const group=append(o,'flips','Перевороты рёбер',labels);
      for(let i=0;i<left.length;i+=2){
        const targets=left.slice(i,i+2),letters=targets.map(j=>labels[j].letter);
        record(group,letters.join(''),'Разверните оба ребра · '+letters.join(' и '),letters);
      }
    }
    expect(block.faces.every(f=>state[f]===goal[f]),'Остались несобранные детали в группе «'+title+'».');
  }
  if(order>=3){
    const edge=m.orbits.find(o=>o.indices.length===6);
    addOrbit(edge,'edges',order===3?'Рёбра':'Средние рёбра');
    addOrientation(false);
  }
  addOrientation(true);
  for(const count of [2,1]){
    let index=0;
    for(const o of m.orbits.filter(o=>o.stickers===count&&o.indices.length!==6)){
      const title=count===2?'Крылья':'Центры';
      addOrbit(o,'orbit-'+o.id,title+' · '+(++index));
    }
  }
  expect(state.every((v,i)=>v===goal[i]),'Не удалось проверить финальную позицию пирамидки.');
  const goalState=Uint32Array.from(goal,i=>colors[i]);
  return {order,puzzle:p,scramble,start,goal:goalState,colors,blocks,steps,alg:steps.map(s=>s.alg).join(' '),letterCount:blocks.reduce((sum,b)=>sum+b.letters.length,0)};
}

export function memoRecipe(plan,block,letters){
  return recipeFor(modelFor(plan.order),block,letters);
}
export const cleanLetters=s=>String(s??'').toUpperCase().replace(/[\s.,·-]/gu,'');

// Recreate each operation from what the trainee actually typed. A valid
// alternative sequence may solve the puzzle without matching the model memo.
export function replayMemo(plan,answers,{only}={}){
  const blocks=only?[plan.blocks.find(b=>b.id===only)]:plan.blocks;
  expect(blocks[0],'Выберите группу для проверки.');
  const start=only?beforeStep(plan,blocks[0].start):plan.start.slice(),steps=[],results=[];
  let state=start;
  for(const block of blocks){
    const letters=cleanLetters(answers[block.id]),width=block.id==='axes'||block.id==='tips'?1:2;
    const expected=block.letters,first=Array.from({length:Math.max(expected.length,letters.length)},(_,i)=>i).find(i=>expected[i]!==letters[i]);
    const result={id:block.id,title:block.title,letters,expected,first,correct:first===undefined};
    results.push(result);
    try{
      expect(letters.length<=40,'Проверьте длину записи для этой группы.');
      for(let i=0;i<letters.length;i+=width){
        const code=letters.slice(i,i+width),recipe=memoRecipe(plan,block,code);
        steps.push({...recipe,letters:code,blockId:block.id});
        state=applyPolyAlg(state,plan.puzzle,recipe.alg);
      }
    }catch(error){result.error=error.message;}
  }
  const valid=results.every(r=>!r.error),correct=results.every(r=>r.correct);
  const target=only?beforeStep(plan,blocks[0].start+blocks[0].steps.length):plan.goal;
  const solved=valid&&target.every((c,i)=>c===state[i]);
  return {results,valid,correct,solved,start,state:valid?state:null,alg:valid?steps.map(s=>s.alg).join(' '):null};
}
export function beforeStep(plan,index){
  let state=plan.start.slice();
  for(let i=0;i<index;i++)state=applyPolyAlg(state,plan.puzzle,plan.steps[i].alg);
  return state;
}
export function randomScramble(n){
  const p=createPolyPuzzle('pyramid',n),word=[];
  for(let i=0;i<Math.min(3*n+3,45);i++){
    const list=[...axes].filter(x=>word.at(-1)?.axis!==x);
    const axis=list[Math.floor(Math.random()*list.length)];
    const layers=n===2?[0]:n===3?[0,1]:[1+Math.floor(Math.random()*(n-2))];
    word.push(normalizePolyMove({axis,layers,turns:Math.random()<.5?-1:1},p));
  }
  if(n>2)for(const a of axes)word.push(p.parseMove(a.toLowerCase()+(Math.random()<.5?"'":'')));
  return word.map(x=>x.token).join(' ');
}
