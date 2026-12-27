// Orbit transversals for fixed shapes. Each row moves a particular piece
// home without disturbing any earlier row. Only independent stickers are indexed.
import {ids,pent,box,sq,star,seq,parse,solved,apply,inverse,mod,format,pair,disk,amount,moves} from './engine.mjs';
import {shapeTable,restore} from './build-shapes.mjs';
export const labels={
 [sq]:[13,16,19,22,1,4,7,10,12,15,18,21,0,3,6,9,24],
 [star]:[6,7,8,9,10,11,0,1,2,3,4,5,12],
 [box]:[14,16,18,22,0,3,6,9,24,26,28,30],
 [pent]:[14,16,18,22,0,3,6,9]
};
export const signed=(n,b)=>{n=mod(n,b);return n>b/2?n-b:n;};
export function compress(id,ts){
  const out=[];
  for(const t of ts){
    const pre=out.at(-1);
    if(!pre||pre[0]!==t[0]){out.push(t);continue;}
    out.pop();
    if(t==='/')continue;
    if(t[0]==='('){
      const [a,b]=pair(t),[x,y]=pair(pre),n=id===sq?12:6,u=signed(a+x,n),d=signed(b+y,n);
      if(u||d)out.push(format(u,d));
    }else{
      const k=signed(amount(t)+amount(pre),disk(t)?5:4);
      if(k)out.push(t[0]+(Math.abs(k)===2?'2':'')+(k<0?"'":""));
    }
  }
  return out;
}
let cache;
export function getShape(){return cache??=shapeTable();}
export function shapeMoves(s){return restore(s,getShape().seen);}
export function generators(id){
  if(id===sq)return ['(3,0)','(-3,0)','(6,0)','(0,3)','(0,-3)','(0,6)','(0,-1)/(0,1)','(1,0)/(-1,0)',compress(sq,getShape().loop)];
  if(id===star)return ['(1,0)','(-1,0)','(2,0)','(-2,0)','(3,0)','(0,1)','(0,-1)','(0,2)','(0,-2)','(0,3)','/'];
  return moves(id).filter(t=>!disk(t));
}
