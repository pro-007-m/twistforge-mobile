import {shapeScene} from '../notation/shapes.mjs';

const BODY='#222837';
const add=([x,y,z],[a,b,c])=>[x+a,y+b,z+c];
const mul=([x,y,z],k)=>[x*k,y*k,z*k];
const dot=([x,y,z],[a,b,c])=>x*a+y*b+z*c;
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const center=points=>mul(points.reduce(add),1/points.length);
const norm=points=>points.map((v,i)=>cross(v,points[(i+1)%points.length])).reduce(add);
const rounded=v=>v.map(x=>Math.round(x*1e8)).join(',');
const Y=[0,1,0];
const origin=[0,0,0];
const quarter=([x,y,z])=>[z,y,-x];
const repeat=(fn,count,value)=>{for(let i=0;i<count;i++)value=fn(value);return value;};
const container=([x,y,z])=>[(x+z)*Math.SQRT1_2,y,(z-x)*Math.SQRT1_2];
const find=(list,kind,v,n,tangent=1)=>list.findIndex(s=>s.kind===kind&&
  String(s.piece)===String(v)&&dot(s.normal,n)===1&&(!s.tangent||s.tangent.includes(tangent)));

// For shape-preserving puzzles the notation and interactive models share
// the same exterior. Index a panel by its fixed address, independent of
// which physical sticker currently occupies it.
function fixedPanels(id,list,emit) {
  const {faces}=shapeScene('BASIC_'+id,'R');
  for(const {points,color} of faces){
    if(color===BODY)continue;
    const c=center(points);
    const n=c.map(x=>Math.abs(x)>1-1e-8?Math.sign(x):0);
    const kind=id==='REDI'?(points.length===4?'corner':'edge'):
      id==='CLOVER'?(points.length%2?'edge':'petal'):
      Math.abs(c[0])+Math.abs(c[1])+Math.abs(c[2])<1.001?'center':'corner';
    const piece=c.map(x=>Math.abs(x)<1e-8?0:Math.sign(x));
    const i=find(list,kind,piece,n);
    if(i===-1||list[i].color!==color)throw new Error('Грань вне разметки '+id);
    emit(points,i);
  }
}

// Container is cut by the same four Skewb planes in the mechanism frame.
// Its lids are single squares. Its horizontal cross section is the diamond
// |x|+|z| <= 1, so a side consists of 2 centre halves and 2 single triangles.
function containerPanels(list,emit) {
  for(const sign of [-1,1]){
    const n=mul(Y,sign);
    emit([[1,sign,0],[0,sign,1],[-1,sign,0],[0,sign,-1]],find(list,'center',n,n));
  }
  for(let turn=0;turn<4;turn++){
    const r=p=>repeat(quarter,turn,p);
    const middle=[.5,0,.5];
    for(const sign of [-1,1]){
      emit([[1,sign,0],[0,sign,1],middle].map(r),find(list,'corner',r([1,sign,1]),mul(Y,sign)));
    }
    for(const v of [[1,0,0],[0,0,1]]){
      const n=r(v);
      emit([add(v,Y),add(v,mul(Y,-1)),middle].map(r),find(list,'center',n,n,v[0]?1:-1));
    }
  }
}

// A 90° ruled twist, then four PLANAR cuts through the origin. Twisting
// already cut stickers would bend those cuts and make legal turns overlap.
// Along the green surface p(u,y) the four cut equations reduce to u=0,
// u=-2y and u=±(1±1/y). Their order is constant in each half-unit strip.
// Once cut, the shells remain rigid even when moved to different locations.
function twistedPanels(list,emit) {
  for(const sign of [-1,1]){
    const n=mul(Y,sign);
    emit([[1,sign,0],[0,sign,1],[-1,sign,0],[0,sign,-1]],find(list,'center',n,n));
    for(const x of [-1,1])for(const z of [-1,1]){
      emit([[x,sign,0],[x,sign,z],[0,sign,z]],find(list,'corner',[x,sign,z],n));
    }
  }
  for(let turn=0;turn<4;turn++){
    const r=p=>repeat(quarter,turn,p);
    const side=r([0,0,1]);
    const at=(u,y)=>{const t=(y+1)*.5;return r([t+(1-t)*u,y,1-t-t*u]);};
    function triangle(a,b,c) {
      const points=[a,b,c];
      if(Math.hypot(...norm(points))<1e-9)return;
      const v=center(points), abs=v.map(Math.abs), max=Math.max(...abs);
      if(2*max>abs[0]+abs[1]+abs[2]){
        const n=v.map(x=>Math.abs(x)===max?Math.sign(x):0);
        emit(points,find(list,'center',n,n,dot(side,n)?1:-1));
      }else{
        const n=v[1]>0?quarter(side):side;
        emit(points,find(list,'corner',v.map(Math.sign),n));
      }
    }
    for(let i=-6;i<6;i++){
      const y0=i/6,y1=(i+1)/6, mid=(y0+y1)/2;
      const edge=mid<-.5?y=>1+1/y:mid>.5?y=>-1+1/y:y=>-2*y;
      const boundaries=[()=>-1,()=>0,()=>1,edge].sort((a,b)=>a(mid)-b(mid));
      for(let j=0;j<3;j++){
        const l=boundaries[j],h=boundaries[j+1];
        const a=at(l(y0),y0), b=at(h(y0),y0), c=at(h(y1),y1), d=at(l(y1),y1);
        triangle(a,b,c);
        triangle(a,c,d);
      }
    }
  }
}

// The rotation sending one sticker frame to another is unique. For a
// centre, a reference tangent provides the second direction. For a corner,
// the cyclic axis order and signs give the exact signed permutation.
function reorient(src,dst) {
  if(src===dst)return v=>v;
  if(src.kind==='center'){
    const a=src.normal,b=src.tangent,c=cross(a,b);
    const x=dst.normal,y=dst.tangent,z=cross(x,y);
    return v=>add(add(mul(x,dot(v,a)),mul(y,dot(v,b))),mul(z,dot(v,c)));
  }
  const offset=(3+src.normal.findIndex(Boolean)-dst.normal.findIndex(Boolean))%3;
  return v=>v.map((_,i)=>v[(i+offset)%3]*src.piece[(i+offset)%3]*dst.piece[i]);
}
function interpolate(axis,angle) {
  const c=Math.cos(angle),s=Math.sin(angle);
  return v=>add(add(mul(v,c),mul(cross(axis,v),s)),mul(axis,(1-c)*dot(v,axis)));
}

const cache=new Map();
function mesh(id,list) {
  if(cache.has(id))return cache.get(id);
  const panels=[],edges=new Map(),cuts=[];
  function emit(points,index){
    if(index<0)throw new Error('Не найдена деталь '+id);
    if(dot(norm(points),center(points))<0)points=points.slice().reverse();
    panels.push({points,index});
    points.forEach((v,i)=>{
      const w=points[(i+1)%points.length];
      const k=[rounded(v),rounded(w)].sort().join('/');
      const other=edges.get(k);
      if(!other)edges.set(k,{v,w,index});
      else {
        edges.delete(k);
        if(index!==other.index)cuts.push({...other,opposite:index});
      }
    });
  }
  const rigid=id==='CONTAINER'||id==='TW_SKEWB';
  if(id==='CONTAINER')containerPanels(list,emit);
  else if(id==='TW_SKEWB')twistedPanels(list,emit);
  else fixedPanels(id,list,emit);
  if(edges.size)throw new Error('Незамкнутая оболочка '+id+': '+edges.size);
  const result={panels,cuts,rigid};
  cache.set(id,result);
  return result;
}

export function geometry({id,p},list,axis,angle,turns) {
  const {panels,cuts,rigid}=mesh(id,list);
  const destination=new Uint8Array(p.length);
  p.forEach((s,i)=>{destination[s]=i;});
  const frames=rigid?list.map((s,i)=>reorient(s,list[destination[i]])):null;
  const rotate=axis&&angle!==0?interpolate(axis,angle):null;
  const moving=list.map(turns);
  const faces=[];
  function put(points,index,body=false) {
    const slot=rigid?destination[index]:index;
    const sticker=body?-1:p[slot];
    if(rigid)points=points.map(frames[index]);
    if(id==='CONTAINER')points=points.map(container);
    if(moving[slot]&&rotate)points=points.map(rotate);
    faces.push({points,sticker,slot,interior:body,moving:moving[slot],color:body?BODY:list[sticker].color});
  }
  for(const {points,index} of panels)put(points,index);
  // Seal both sides of each exposed seam. The apex lies on the motion
  // axis and is stationary. Shape-changing pieces carry their own walls.
  if(rigid||rotate){
    const apex=rigid?origin:mul(axis,{REDI:.52,IVY:.17,CLOVER:.59,SKEWB:0}[id]);
    for(const {v,w,index,opposite} of cuts){
      if(rigid){
        if(list[index].kind===list[opposite].kind&&String(list[index].piece)===String(list[opposite].piece))continue;
      }else if(moving[index]===moving[opposite])continue;
      put([apex,w,v],index,true);
      put([apex,v,w],opposite,true);
    }
  }
  return faces;
}
