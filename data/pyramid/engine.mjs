import {decode,tables} from './engine-tables.mjs';
import {bases,build,catalog,variants} from './engine-routes.mjs';

export function check3(puzzle,state){
  try{
    const {colors,goal}=decode(puzzle,state);
    return {valid:true,colors,goal,message:'Позиция достижима.'};
  }catch(error){return {valid:false,message:error.message};}
}
export function cases3(puzzle){return catalog(tables(puzzle));}
export function analyze3(puzzle,state){
  const {id,colors}=decode(puzzle,state);
  return bases(tables(puzzle),id,colors);
}
const methods=['lbl','v','l4e','keyhole','oneflip','oka'];
export function solve3(puzzle,state,{method='auto',base='auto'}={}){
  const t=tables(puzzle),{id,colors,goal,tipMoves}=decode(puzzle,state);
  const name=String(method).toLowerCase().replace(/[-_ ]/g,'');
  const key=({vfirst:'v',topfirst:'keyhole','1flip':'oneflip'})[name]||name;
  if(!methods.includes(key)&&key!=='auto'&&key!=='optimal')throw new Error('Неизвестный метод сборки пирамидки.');
  const selection=base==null||base==='auto'?[0,1,2,3]:[Number(base)];
  if(!selection.every(n=>Number.isInteger(n)&&n>=0&&n<4))throw new Error('Выберите грань основания.');
  const plans=[];
  for(const candidate of key==='auto'?methods:[key]){
    for(const i of candidate==='optimal'?selection.slice(0,1):selection)plans.push(build(t,id,candidate,i));
  }
  plans.sort((a,b)=>a.total-b.total||a.stages.length-b.stages.length);
  const best=plans[0],stages=best.stages.map(stage=>variants(t,stage));
  if(tipMoves.length){
    const alg=tipMoves.join(' ');
    stages.push({id:'tips',title:'Кончики',hint:'Совместите свободные вершины с осевыми элементами. Эти повороты можно сделать и раньше.',alg,variants:[alg]});
  }
  return {method:best.method,base:best.base,color:colors[best.base],goal,stages,alg:stages.map(s=>s.alg).join(' '),
    moves:best.total,tips:tipMoves.length,total:best.total+tipMoves.length};
}
