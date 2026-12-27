import * as engine from './engine.mjs';
import {scene} from './geometry.mjs';
import {pairing} from './pairing.mjs';
import {example,guides} from './lessons.mjs';
import {topics,lessons} from './lessons.mjs';
import {mount as gallery} from '../skewb/course.mjs';
import {read,write} from '../training/store.mjs';
const {ids,apply,parse,solved,inverse,isSolved}=engine;
const key='twistforge.training.other.v1';
function prefs(){
  const data=read(key,{});
  return data&&typeof data==='object'&&!Array.isArray(data)?data:{};
}
function save(changes){write(key,{...prefs(),...changes});}
function initial(id,l){
  return l.setup?parse(id,l.setup):inverse(id,l.alg);
}
function options(id,l) {
  const alg=parse(id,l.alg),start=apply(solved(id),initial(id,l));
  if(l.id==="SQ_STAR-4")start.mono=true;
  const result=apply(start,alg);
  function validate(raw){
    const ts=parse(id,raw);
    if(!ts.length||ts.length>120)throw Error('Введите от 1 до 120 ходов.');
    const end=apply(start,ts);
    if(!(isSolved(result)&&isSolved(end))&&!end.p.every((p,i)=>p===result.p[i]))
      throw Error('Эта формула не даёт нужного результата. Проверьте исходный хват и порядок ходов.');
    return ts;
  }
  let custom;
  try{custom=validate(prefs().custom?.[l.id]);}catch{}
  return {alg,custom,validate,start,result};
}
export {initial,options,topics};
const model={...engine,scene};
export const mount=(host,ctx)=>gallery(host,ctx,{family:"other",pairing,model,ids,topics,lessons,prefs,save,initial,options,example,guides});
