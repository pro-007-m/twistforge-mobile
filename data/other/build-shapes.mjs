import {apply,solved,sq,format,inverse} from './engine.mjs';
export const pattern=p=>p.slice(0,24).reduce((a,v,i)=>a*2+(i===0||i===12||p[i-1]!==v?1:0),0);
function odd(p){
  let parity=0;
  const u=[...new Set(p.slice(0,24))];
  for(let i=0;i<16;i++)for(let j=0;j<i;j++)if(u[i]<u[j])parity^=1;
  return parity;
}
function turns(p,b){
  const valid=[];
  for(let j=0;j<12;j++)if(p[b+j]!==p[b+(j+11)%12]&&p[b+(j+6)%12]!==p[b+(j+5)%12])valid.push(j>6?j-12:j);
  return valid;
}
export function shapeTable(){
  const home=solved(sq),queue=[home],seen=new Map([[pattern(home.p),[]]]),parity=new Map([[pattern(home.p),0]]);
  let loop;
  for(let i=0;i<queue.length;i++){
    const s=queue[i],path=seen.get(pattern(s.p));
    const a=turns(s.p,0),b=turns(s.p,12);
    for(const u of a)for(const d of b){
      const step=[...(u||d?[format(u,-d)]:[]),'/'],next=apply(s,step),key=pattern(next.p);
      if(!seen.has(key)){
        seen.set(key,path.concat(step));parity.set(key,odd(next.p));queue.push(next);
      }else if(!loop&&parity.get(key)!==odd(next.p))loop=path.concat(step,inverse(sq,seen.get(key)));
    }
  }
  return {seen,loop};
}
export function restore(s,map){
  let best;
  for(const a of turns(s.p,0))for(const b of turns(s.p,12)){
    const ts=a||b?[format(a,-b)]:[],route=map.get(pattern(apply(s,ts).p));
    if(route&&(!best||ts.length+route.length<best.length))best=ts.concat(inverse(sq,route));
  }
  if(!best)throw Error('Форма не допускает среза.');
  return best;
}
