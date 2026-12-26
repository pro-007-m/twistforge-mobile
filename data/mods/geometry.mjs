// Planar cuts in the mechanism frame. Clip complete solids, including the
// internal walls: rotations transform rigid pieces, never just the decals.
import {add,mul,unit,cross,dot,vec,map,rotate,slots,faces,angles,domino,isSolved,move} from './engine.mjs';
const {R:X,U:Y,F:Z}=vec,pi=Math.PI,rad=pi/180;
const palette={U:'#F6F7F9',R:'#F12D39',F:'#00C775',D:'#FFE31B',L:'#FF8214',B:'#226EF0'};
const iron='#232E40',eps=1e-8;
const surfaces=new Map();
const avg=ps=>mul(ps.reduce(add),1/ps.length);
const tidy=ps=>ps.filter((v,i)=>Math.hypot(...add(v,mul(ps[(i+1)%ps.length],-1)))>eps);
function clip(solid,n,d,tag){
  const ring=[],out=[];
  for(const f of solid){
    const pts=f.points,res=[];
    for(let i=0;i<pts.length;i++){
      const a=pts[i],b=pts[(i+1)%pts.length],x=dot(a,n)-d,y=dot(b,n)-d;
      if(x<=eps)res.push(a);
      if((x>eps)!==(y>eps)){
        const q=add(a,mul(add(b,mul(a,-1)),x/(x-y)));
        if(!ring.some(t=>Math.hypot(...add(q,mul(t,-1)))<eps))ring.push(q);
        res.push(q);
      }
    }
    const clean=tidy(res);
    if(clean.length>=3)out.push({...f,points:clean});
  }
  if(ring.length>2){
    const m=avg(ring),u=unit(add(ring[0],mul(m,-1))),v=cross(n,u);
    const angle=p=>{const r=add(p,mul(m,-1));return Math.atan2(dot(r,v),dot(r,u))};
    out.push({points:ring.sort((a,b)=>angle(a)-angle(b)),tag});
  }
  return out;
}
function box(bounds){
  return [...faces].map(f=>{
    const n=vec[f],i=n.findIndex(Boolean),u=(i+1)%3,v=(i+2)%3;
    const points=[[0,0],[1,0],[1,1],[0,1]].map(([j,k])=>{
      const p=[];p[i]=bounds[i][+(n[i]>0)];p[u]=bounds[u][j];p[v]=bounds[v][k];return p;
    });
    if(n[i]<0)points.reverse();
    return {points,tag:null};
  });
}
const circle=(axis,p,t)=>rotate(p,axis,t);
const ghostTilt=v=>rotate(rotate(rotate(v,unit([1,1,1]),pi/3),Z,7*rad),X,-5*rad);
export const ghostOffset=h=>h[1]===1?45*rad:h[1]===0?0:-30*rad;
function cuts(id,h){
  const b=id==='PRISMA'?.433:id==='FISHER'?.438:id==='WINDMILL'?.374:id==='BRICK'?.325:id==='PYRAMORPHIX'?.324:id==='GHOST'?.312:id==='PENROSE'?.34:1/3;
  return h.map((s,i)=>{
    // A quarter turn can exchange any two axes. Their cut offsets must match.
    const a=i===1&&id===domino?0:b;
    return s===0?[-a,a]:s>0?[a,3]:[-3,-a];
  });
}
function shell(id,h){
  const planes=[],plane=(n,d,tag)=>planes.push([n,d,tag]);
  if(id==='PYRAMORPHIX'){
    // Four alternating cube vertices give the normals of a regular tetrahedron.
    [[1,1,1],[-1,-1,1],[1,-1,-1],[-1,1,-1]].forEach((a,i)=>plane(unit(a),.83,'FRDU'[i]));
  }else if(id==='CYLINDER'||id==='PRISMA'){
    const n=id==='PRISMA'?8:48;
    plane(Y,1,'U');plane(vec.D,1,'D');
    for(let j=0;j<n;j++){
      const tag=id==='PRISMA'?'FRBL'[Math.floor(j/2)]:(h[1]===1?'B':h[1]===0?'R':'F');
      plane(rotate(Z,Y,j*2*pi/n),id==='PRISMA'&&j%2?(1+.433)/Math.SQRT2:1,tag);
    }
  }else {
    for(const f of faces){
      let n=vec[f],d=1,tag=f;
      if(id==='MIRROR')d+=dot(n,[.13,.29,.055]);
      if(id==='GHOST')n=rotate(ghostTilt(n),Y,-ghostOffset(h));
      if(id==='AXIS')n=rotate(n,unit([1,1,1]),pi/3);
      if(id==='FISHER')n=rotate(n,Y,pi/4);
      if(id==='WINDMILL')n=rotate(n,Y,Math.atan(.5));
      if(id==='BRICK'){d=f==='R'||f==='L'?1.24:f==='U'||f==='D'?.96:.81;n=rotate(n,Y,Math.atan(.43));}
      if(id===domino&&n[1])d=2/3;
      if(id==='PENROSE')tag='UF'.includes(f)?'U':'RB'.includes(f)?'R':'B';
      plane(n,d,tag);
    }
    if(id==='PENROSE')for(const [a,b,tag] of [['U','F','U'],['R','B','R'],['D','L','B']]){
      for(let j=1;j<12;j++){
        const c=Math.cos(j*pi/24),s=Math.sin(j*pi/24);
        plane(add(mul(vec[a],c),mul(vec[b],s)),.5+.5*(c+s),tag);
      }
    }
  }
  let solid=box(cuts(id,h));
  for(const plane of planes)solid=clip(solid,...plane);
  return solid;
}
// A twisted wall is a triangular strip. Intersect each watertight slice
// with the grid and remove only the temporary interior horizontal caps.
function twist(h){
  const bounds=cuts('TW_CUBE',h),out=[];
  const point=(p,y)=>rotate([p[0],y,p[2]],Y,-pi/4+y*pi/4);
  const corners=[[1,0,1],[1,0,-1],[-1,0,-1],[-1,0,1]];
  for(let j=0;j<8;j++){
    const y=(h[1]*8-4+j)/12,z=y+1/12;
    let layer=[{points:corners.map(p=>point(p,y)).reverse(),tag:y===-1?'D':!j?null:'omit'},
      {points:corners.map(p=>point(p,z)),tag:z===1?'U':j===7?null:'omit'}];
    for(let i=0;i<4;i++){
      const a=corners[i],b=corners[(i+1)%4],tag='RBLF'[i];
      layer.push({points:[point(a,y),point(b,y),point(b,z)],tag},
        {points:[point(a,y),point(b,z),point(a,z)],tag});
    }
    for(const i of [0,2])for(const sign of [1,-1]){
      const x=sign*bounds[i][+(sign>0)];
      if(x<2)layer=clip(layer,mul(i?Z:X,sign),x,null);
    }
    out.push(...layer.filter(f=>f.tag!=='omit'));
  }
  return out;
}
const glyph=['1111110','0110000','1101101','1111001','0110011','1011011','1011111','1110000','1111111','1111011'];
export const digits=['152396874','143275896','397615824','269481357','684732519','918547263'];
function numeral(f,h){
  const n=vec[f],a=n[1]?X:cross(Y,n),b=n[1]?mul(Z,-n[1]):Y;
  const j=4+dot(a,h)-3*dot(b,h),digit=+digits[faces.indexOf(f)][j];
  const center=add(mul(n,1.005),add(mul(a,dot(h,a)*2/3),mul(b,dot(h,b)*2/3)));
  function mark(x,y,w,l){
    return {tag:'digit',points:[[-w,-l],[w,-l],[w,l],[-w,l]].map(([r,s])=>add(center,add(mul(a,x+r),mul(b,y+s))))};
  }
  return [[0,.19,.09,.021],[.1,.095,.023,.085],[.1,-.095,.023,.085],[0,-.19,.09,.021],[-.1,-.095,.023,.085],[-.1,.095,.023,.085],[0,0,.09,.021]]
    .filter((_,i)=>glyph[digit][i]==='1').map(t=>mark(...t)).concat(mark(0,-.255,.065,.01));
}
function gear(h){
  if(dot(h,h)!==2){
    const corner=dot(h,h)===3;
    const solid=box(h.map(v=>v===0?[-.321,.321]:v>0?[corner?.36:.35,1]:[-1,corner?-.36:-.35]));
    for(let i=0;i<6;i++){
      const f=faces[i];
      if(dot(h,vec[f])===1)solid[i].tag=f;
    }
    return solid;
  }
  const axial=unit(h),u=unit(cross(axial,h[0]?Y:X)),v=cross(axial,u);
  const rim=(i,r,z)=>add(mul(axial,z),add(mul(u,r*Math.cos(i*pi/12)),mul(v,r*Math.sin(i*pi/12))));
  const out=box(h.map(v=>v===0?[-.318,.318]:v>0?[.33,.79]:[-.79,-.33])).map(f=>({...f,fixed:true})),cols=[...faces].filter(f=>dot(vec[f],h)>0);
  for(let j=0;j<24;j++){
    const r=i=>i%4<2?.348:.277;
    const a=rim(j,r(j),1.34),b=rim(j+1,r(j+1),1.34),c=rim(j+1,r(j+1),.54),d=rim(j,r(j),.54);
    const mid=avg([a,b]),tag=dot(mid,vec[cols[0]])>dot(mid,vec[cols[1]])?cols[0]:cols[1];
    out.push({points:[d,c,b,a],tag},{points:[rim(0,0,1.34),a,b],tag},{points:[rim(0,0,.54),c,d],tag:null});
  }
  return out;
}
function tint(col,n){
  if(!col)return iron;
  const factor=.8+.2*Math.abs(n[1])+.11*Math.abs(n[2]);
  return '#'+col.slice(1).match(/../g).map(s=>Math.min(255,Math.round(parseInt(s,16)*factor)).toString(16).padStart(2,'0')).join('');
}
export function geometry(id){
  if(!surfaces.has(id))surfaces.set(id,slots(id).map((h,i)=>{
    const body=id==='TW_CUBE'?twist(h):id==='GEAR'?gear(h):shell(id,h);
    if(id==='FRAME'&&dot(h,h)===1){
      const a=h[1]?X:cross(Y,h),b=h[1]?mul(Z,-h[1]):Y;
      body.push({tag:'mark',points:[[-.106,.075],[.106,.075],[0,.225]].map(([x,y])=>add(mul(h,1.006),add(mul(a,x),mul(b,y))))});
    }
    if(id==='SUDOKU')for(const f of faces)if(dot(vec[f],h)===1)body.push(...numeral(f,h));
    return body.filter(f=>f.points.length>=3).map(({points,tag,fixed})=>{
      const color=tag==='digit'?'#FBF5DD':tag==='mark'?iron:!tag?null:id==='SUDOKU'?'#284061':id==='MIRROR'?'#D0E0EC':id==='GHOST'?'#FFDA68':palette[tag];
      const sticker=tag&&faces.includes(tag)?i*6+faces.indexOf(tag):-1;
      return {points,tag,sticker,color,fixed};
    });
  }));
  return surfaces.get(id);
}
export function frameScene(state,t,fraction){
  return scene({id:'FRAME',p:state.p},t,fraction);
}
export function scene(state,t=null,fraction=0){
  const {id,p}=state,hs=slots(id),shapes=geometry(id),output=[];
  const fold=id==='GHOST'?(isSolved(state)?Math.max(0,1-fraction*3):t&&isSolved(move(state,t))?Math.max(0,3*fraction-2):0):0;
  let part=fraction;
  if(id==='GHOST'&&t){
    if(isSolved(state))part=Math.max(0,1.5*fraction-.5);
    else if(isSolved(move(state,t)))part=Math.min(1,1.5*fraction);
  }
  const scale=id==='PYRAMORPHIX'?.74:id==='BRICK'?.94:id==='MIRROR'?.9:1;
  for(let i=0;i<p.length;i++){
    const code=p[i],at=map(code,hs[i]),[quarter,steps]=t?angles(id,t,at):[0,0];
    const spin=(Math.floor(code/24)+steps*part)*pi/3;
    const transform=(v,spinGear=true)=>{
      let q=map(code,v);
      if(spin&&spinGear)q=rotate(q,unit(at),spin);
      if(quarter&&part)q=rotate(q,vec[t[0]],-quarter*part*pi/2);
      if(fold)q=rotate(q,Y,fold*ghostOffset(hs[i]));
      return mul(q,scale);
    };
    const slot=hs.findIndex(h=>dot(h,h)===dot(at,at)&&dot(h,at)===dot(at,at));
    for(const f of shapes[i]){
      const points=f.points.map(v=>transform(v,!f.fixed)),n=unit(cross(add(points[1],mul(points[0],-1)),add(points[2],mul(points[0],-1))));
      if(!Number.isFinite(n[0]))continue;
      output.push({points,sticker:f.sticker,slot,interior:!f.tag,moving:!!quarter,color:tint(f.color,n)});
    }
  }
  return output;
}
