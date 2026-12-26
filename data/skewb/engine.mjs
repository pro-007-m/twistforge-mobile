// Coordinates in the mechanism frame: +X right, +Y up, +Z front.
// Integer sticker addresses are exact. Only display vertices use floats.
import {geometry} from './geometry.mjs';

const skewb = {
  R:[1,-1,-1], L:[-1,-1,1], U:[-1,1,-1], B:[-1,-1,-1],
  F:[1,1,1], D:[1,-1,1], A:[-1,1,1], C:[1,1,-1]
};
const axes = {
  SKEWB:skewb, TW_SKEWB:skewb,
  IVY:{R:skewb.C, L:skewb.A, B:skewb.B, D:skewb.D},
  REDI:{R:skewb.F, L:skewb.A, B:skewb.U, U:skewb.C,
    DR:skewb.D, DL:skewb.L, DB:skewb.B, DU:skewb.R},
  CLOVER:{R:[1,1,0], L:[0,1,1], UL:[-1,1,0], UB:[0,1,-1],
    FR:[1,0,1], FL:[-1,0,1], BR:[1,0,-1], BL:[-1,0,-1],
    DF:[0,-1,1], DR:[1,-1,0], DL:[-1,-1,0], DB:[0,-1,-1]},
  CONTAINER:{RU:skewb.F, LU:skewb.A, RD:skewb.D, LD:skewb.L,
    BU:skewb.C, BD:skewb.R, AU:skewb.U, AD:skewb.B}
};
export const ids=Object.freeze(Object.keys(axes));
const normals=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const colors=['#F52A32','#FF7A00','#F8F8F8','#FFE600','#00C853','#1565E8'];
const dot=([a,b,c],[x,y,z])=>a*x+b*y+c*z;
const unit=v=>v.map(x=>x/Math.hypot(...v));
const signProduct=([x,y,z])=>x*y*z;
const inverseToken=(id,t)=>id==='CLOVER'?t:t.endsWith("'")?t.slice(0,-1):t+"'";
const orientable=id=>id==='TW_SKEWB'||id==='CONTAINER';
const deep=id=>id==='SKEWB'||orientable(id);
function check(id) {
  if(!Object.hasOwn(axes,id)) throw new RangeError('Неизвестная головоломка: '+id);
}
export function moves(id) {
  check(id);
  return Object.keys(axes[id]).flatMap(t=>id==='CLOVER'?[t]:[t,t+"'"]);
}
export function parse(id,input) {
  check(id);
  const words=Array.isArray(input)?input:String(input??'').trim().split(/[\s,]+/).filter(Boolean);
  return words.map(word=>{
    let token=String(word).toUpperCase().replace(/[’‘′`]/g,"'");
    const reverse=token.endsWith("'")||token.endsWith("2")&&id!=='CLOVER';
    if(reverse||id==='CLOVER'&&token.endsWith("2")) token=token.slice(0,-1);
    if(id==='CLOVER'){
      if(token==='UR') token='R';
      if(token==='UF') token='L';
    }
    if(!Object.hasOwn(axes[id],token)) throw new RangeError('Неизвестный ход «'+word+'»');
    return reverse?inverseToken(id,token):token;
  });
}
export function inverse(id,tokens) {
  return parse(id,tokens).reverse().map(t=>inverseToken(id,t));
}
const containerFrame=([x,y,z])=>[(x+z)*Math.SQRT1_2,y,(z-x)*Math.SQRT1_2];
export function axis(id,token) {
  const t=parse(id,[token])[0], a=axes[id][t.replace("'","")];
  return unit(id==='CONTAINER'?containerFrame(a):a);
}
export function describe(id,token) {
  const [x,y,z]=axis(id,token);
  const where=[x>0?'правый':x<0?'левый':'',y>0?'верхний':y<0?'нижний':'',
    z>0?'передний':z<0?'задний':''].filter(Boolean).join(' ');
  const part=id==='CLOVER'?where.split(' ').map(w=>w.replace(/ый$/,'ое').replace(/ий$/,'ее')).join(' ')+' ребро':
    id==='CONTAINER'?where+' треугольник':where+' угол';
  return part+' · '+(id==='CLOVER'?'180°':parse(id,[token])[0].endsWith("'")?'120° против часовой':'120° по часовой');
}
// Clockwise about a corner as viewed from the outside. A corner turn is
// a signed cyclic permutation of the three coordinates. An edge half-turn
// reflects two coordinates into one another and negates the remaining one.
function rotation(a,reverse) {
  if(a.includes(0))return v=>v.map((n,i)=>a[i]*dot(a,v)-n);
  const shift=(signProduct(a)>0)!==reverse?1:2;
  return v=>v.map((_,i)=>a[i]*a[(i+shift)%3]*v[(i+shift)%3]);
}
function turns(id,s,a) {
  if(deep(id)) return dot(s.piece,a)>0;
  if(id==='IVY') return dot(s.piece,a)>=(s.kind==='corner'?3:1);
  if(id==='REDI') return dot(s.piece,a)>=(s.kind==='corner'?3:2);
  return dot(s.piece,a)===2 && (s.kind==='edge'||dot(s.normal,a)===1);
}
function makeSlots(id) {
  const list=[];
  function add(kind,piece,normal,tangent=null) {
    let paint=normal;
    if(orientable(id)){
      const [x,y,z]=normal;
      if(kind==='center'&&!y&&tangent.includes(-1))paint=id==='TW_SKEWB'?[-z,0,x]:[z,0,-x];
      if(kind==='corner'&&id==='TW_SKEWB'&&piece[1]===1)paint=[-z,y,x];
      if(kind==='corner'&&id==='CONTAINER'){
        const [u,,v]=piece;
        paint=u===v?[u,0,0]:[0,0,v];
      }
    }
    const color=colors[normals.findIndex(n=>dot(n,paint)===1)];
    list.push({kind,piece,normal,color,tangent});
  }
  if(id!=='CLOVER')for(const v of Object.values(skewb)) {
    if(id==='IVY'&&signProduct(v)!==-1) continue;
    for(const n of normals)if(dot(n,v)===1)add('corner',v,n);
  }
  if(id==='REDI'||id==='CLOVER')for(const v of Object.values(axes.CLOVER)) {
    for(const n of normals)if(dot(n,v)===1)add('edge',v,n);
  }
  if(id==='CLOVER')for(const v of Object.values(skewb)){
    for(const n of normals)if(dot(n,v)===1)add('petal',v,n);
  }
  if(deep(id)||id==='IVY')for(const n of normals){
    if(orientable(id)){
      // The Skewb group preserves the two tetrahedral corner orbits.
      // A reference tangent distinguishes the two possible centre poses.
      const i=n.findIndex(Boolean);
      for(const sign of [1,-1])add('center',n,n,n.map((_,j)=>j===(i+1)%3?sign:0));
    }else add('center',n,n);
  }
  return list;
}
const cache=new Map();
const key=(v,n,t)=>v+'|'+n+'|'+t;
function build(id) {
  check(id);
  const list=makeSlots(id);
  const address=new Map(list.map(({piece,normal,tangent},i)=>[key(piece,normal,tangent),i]));
  const identity=Uint8Array.from(list,(_,i)=>i);
  function permutation(a,reverse,all=false) {
    const rotate=rotation(a,reverse), p=identity.slice();
    list.forEach((s,i)=>{
      if(!all&&!turns(id,s,a))return;
      const target=address.get(key(rotate(s.piece),rotate(s.normal),s.tangent&&rotate(s.tangent)));
      if(target===undefined)throw new Error('Поворот не попал в ячейку '+id);
      p[target]=i;
    });
    return p;
  }
  const permutations=new Map(moves(id).map(t=>[t,permutation(axes[id][t.replace("'","")],t.endsWith("'"))]));
  const rotations=[identity];
  if(deep(id)){
    const group=[skewb.R,skewb.L].map(a=>permutation(a,false,true));
    for(const p of rotations)for(const r of group){
      const q=r.map(i=>p[i]);
      if(!rotations.some(v=>v.every((x,j)=>x===q[j])))rotations.push(q);
    }
  }
  const goals=[];
  for(const p of rotations){
    goals.push(p);
    if(orientable(id)){
      // Both unmarked square lids admit either orientation.
      for(const mask of [1,2,3])goals.push(p.map(i=>list[i].kind==='center'&&
        (list[i].normal[1]===1&&mask&1 ||list[i].normal[1]===-1&&mask&2)?i^1:i));
    }
  }
  return {list,identity,permutations,goals};
}
function model(id) {
  if(!cache.has(id))cache.set(id,build(id));
  return cache.get(id);
}
export function slots(id) { return model(id).list; }
export function movesSlot(id,token,slot) {
  const s=slots(id)[slot];
  if(!s)return false;
  const t=parse(id,[token])[0];
  return turns(id,s,axes[id][t.replace("'","")]);
}
export function targets(id) { return model(id).goals; }
export function solved(id) { return {id,p:model(id).identity.slice()}; }
export function isSolved({id,p}) {
  return targets(id).some(t=>p.length===t.length&&t.every((v,i)=>v===p[i]));
}
export function apply({id,p},tokens) {
  const {permutations}=model(id);
  for(const t of parse(id,tokens)){
    const move=permutations.get(t), q=new Uint8Array(move.length);
    for(let i=0;i<move.length;i++)q[i]=p[move[i]];
    p=q;
  }
  return {id,p};
}
export function scramble(id,length) {
  check(id);
  length??={SKEWB:11,TW_SKEWB:15,IVY:9,REDI:20,CLOVER:22,CONTAINER:15}[id];
  if(!Number.isInteger(length)||length<0||length>10000)throw new RangeError('Недопустимая длина скрамбла');
  const all=moves(id).filter(t=>!deep(id)||Object.keys(axes[id]).indexOf(t.replace("'",""))<4);
  const sequence=[];
  let prev;
  for(let i=0;i<length;i++){
    const choices=all.filter(t=>{const a=axes[id][t.replace("'","")];return !prev||Math.abs(dot(prev,a))<dot(a,a);});
    const token=choices[Math.floor(Math.random()*choices.length)];
    prev=axes[id][token.replace("'","")];
    sequence.push(token);
  }
  if(length&&isSolved(apply(solved(id),sequence))){
    const last=sequence.pop();
    sequence.push(id==='CLOVER'?all.find(t=>t!==last&&t!==sequence.at(-1)):inverseToken(id,last));
  }
  return sequence;
}
export function scene(state,token=null,progress=0) {
  const {id}=state, t=token?parse(id,[token])[0]:null;
  const a=t?axes[id][t.replace("'","")]:null;
  const angle=(id==='CLOVER'?-Math.PI:(t?.endsWith("'")?1:-1)*Math.PI*2/3)*Math.min(1,Math.max(0,progress));
  return geometry(state,slots(id),a?axis(id,t):null,angle,s=>!!a&&turns(id,s,a));
}
