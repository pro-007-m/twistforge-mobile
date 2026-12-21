// Master Pyraminx: pair wings with each current middle edge. Wide turns
// preserve those triples, so the resulting skeleton is an ordinary Pyraminx.
import {createPolyPuzzle,applyPolyAlg,parsePolyAlg,formatPolyAlg,invertPolyAlg,isPolySolved} from '../puzzles/poly-core.mjs';
import {buildModel,tableForOrbit,solveOrbitColours} from '../puzzles/solver-poly-large.mjs';
import {solve3} from './engine.mjs';

let cache;
function prepare(){
  if(cache)return cache;
  const model=buildModel('pyramid',4),small=buildModel('pyramid',3),{puzzle,pieces,pieceOf,orbits}=model;
  const orbit=orbits.find(o=>o.indices.length===12&&o.stickers===2);
  // Associate stickers by the faces of their piece, distinguishing tips from axes.
  const key=(m,i)=>{
    const part=m.pieces[m.pieceOf[i]],p=m.puzzle;
    const faces=part.map(j=>p.facelets[j].faceIndex).sort().join('');
    const tip=p.axes.some(a=>p.layerFor(a.id,i)===0);
    return `${faces}.${p.facelets[i].faceIndex}.${tip}`;
  };
  const lookup=new Map();
  for(const f of puzzle.facelets)if(model.orbitOf[pieceOf[f.index]]!==orbit.id)lookup.set(key(model,f.index),f.index);
  const projection=small.puzzle.facelets.map(f=>lookup.get(key(small,f.index)));
  if(projection.some(i=>i==null)||new Set(projection).size!==36)throw Error('Не удалось выделить каркас 3×3.');
  const middles=puzzle.facelets.map(f=>lookup.get(key(model,f.index)));
  const word=['2U','3L',"2U'","3L'"];
  const perm=applyPolyAlg(Uint32Array.from(puzzle.facelets,f=>f.index),puzzle,word);
  const next=piece=>pieceOf[perm[pieces[piece][0]]],a=orbit.indices.find(piece=>next(piece)!==piece);
  const table=tableForOrbit(model,orbit,{word,cycle:[a,next(a),next(next(a))]});
  const centerAlgs=[];
  for(const {id:x} of puzzle.axes)for(const {id:y} of puzzle.axes){
    if(x===y)continue;
    const X='3'+x+'w',Y='3'+y+'w';
    // Each block acts solely on face centres. Try both orientations.
    for(const pattern of [`(${X}' ${Y} ${X} ${Y}')3`,`(${X}' ${x} ${Y} ${X}' ${x} ${Y}')2`]){
      centerAlgs.push(formatPolyAlg(pattern,puzzle),formatPolyAlg(invertPolyAlg(pattern,puzzle),puzzle));
    }
  }
  return cache={model,orbit,table,projection,middles,centerAlgs};
}

export function masterReduction(puzzle,input){
  const {model,orbit,table,projection,middles,centerAlgs}=prepare();
  const classic=createPolyPuzzle('pyramid',3),solved=puzzle.solvedState();
  const plan=solve3(classic,Uint32Array.from(projection,i=>input[i]),{method:'lbl'});
  const stages=[];
  let state=input;
  function stage(title,hint,options){
    const variants=[...new Set(options)],alg=variants[0];
    if(!alg)return;
    const after=applyPolyAlg(state,puzzle,alg);
    if(after.every((c,i)=>state[i]===c))return;
    stages.push({title,hint,alg,variants});state=after;
  }
  // The orbit solver takes solved colours as its target. Relabel *pairs* of
  // colours so its target becomes the present, possibly scrambled, middle edges.
  const facets=id=>model.pieceFacets[id];
  const labels=new Map(orbit.indices.map(id=>[facets(id).map(f=>input[middles[f]]).join(','),facets(id).map(f=>solved[f])]));
  if(labels.size!==12)throw new Error('Проверьте цвета средних рёбер.');
  const scratch=Uint32Array.from(state);
  for(const id of orbit.indices){
    const values=labels.get(facets(id).map(f=>input[f]).join(','));
    if(!values)throw Error('Неверные цвета крыльев. Сравните их со средними рёбрами.');
    facets(id).forEach((f,j)=>{scratch[f]=values[j];});
  }
  let wings;
  try{wings=solveOrbitColours(model,scratch,orbit,table);}
  catch{throw Error('Крылья не образуют допустимую перестановку. Перепроверьте их ориентацию.');}
  stage('Сопряжение крыльев','Соберите шесть троек. По обе стороны среднего ребра цвета крыльев должны совпасть с ним.',[wings.moves.join(' ')]);
  const paired=()=>orbit.indices.every(id=>facets(id).every(f=>state[f]===state[middles[f]]));
  if(!paired())throw Error('Не удалось согласовать цвета крыльев со средними рёбрами.');
  const lift=alg=>parsePolyAlg(alg,classic).map(m=>m.layers.length===1?m.token:`3${m.axis}w${m.turns<0?"'":""}`).join(' ');
  for(const s of plan.stages){
    stage(s.title,s.hint+' Тройки рёбер остаются целыми. Вместо поворота двух слоёв используйте три.',s.variants.map(lift));
    if(!paired())throw Error('Широкий ход нарушил группу рёбер.');
  }
  if(!isPolySolved(state,puzzle)){
    const options=centerAlgs.filter(alg=>isPolySolved(applyPolyAlg(state,puzzle,alg),puzzle));
    stage('Центры граней','Сравните одиночные центры с цветом собранных рёбер. Сохраняйте исходный хват.',options);
  }
  if(!isPolySolved(state,puzzle))throw Error('Цвета центров не согласуются с собранными рёбрами.');
  return {method:'reduction',stages};
}
