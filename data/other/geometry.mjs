// Camera frame and palette match the other virtual models. Every polygon
// carries its physical slot, including backs and the walls of a slice.
import {add,mul,rotate,dot,vec,faces,map,face,turn} from '../mods/engine.mjs';
import {seq,mod,axis,slots,cap,basis,amount,disk,pair,sq,star,box,unitCount} from './engine.mjs';
const pi=Math.PI,step=2*pi/5,flip=v=>-v;
export const palette={U:'#F6F7F9',R:'#F12D39',F:'#00C775',D:'#FFE31B',L:'#FF8214',B:'#226EF0',V:'#9F58EC',P:'#FF5BA9'};
const lift=([x,z],y)=>[x,y,z],ray=(a,r)=>[r*Math.sin(a),r*Math.cos(a)];
const arc=(a,b,r,n)=>seq(n+1).map(i=>ray(a+(b-a)*i/n,r));
const wall=(a,b,h,k)=>[lift(a,h),lift(b,h),lift(b,k),lift(a,k)];
function rings({id,p,mono,split},t,r,put){
  const square=id===sq,n=unitCount(id),unit=2*pi/n,off=square?-pi/12:0;
  const slash=t==='/',steps=t&&!slash?pair(t):[0,0],h=square?1:.53,gap=square?.305:0;
  const b=square?1/Math.cos(pi/12):1.04,side='FRBL',bands='DULVRP';
  function part(slot,active,angle){
    return (points,ink)=>put(slot,angle?points.map(v=>rotate(v,slash?axis(id,t):vec.U,angle*r)):points,ink,active);
  }
  for(const z of [0,1]){
    const sign=z?-1:1,top=sign*h,bottom=sign*gap;
    for(let i=0;i<n;i++){
      const slot=z*n+i,v=p[slot];
      if(v===p[z*n+mod(i-1,n)])continue;
      const back=(v>=n)!==!!z,len=square&&!split&&v%3===1?2:1;
      const a=off+unit*i,c=a+unit*len;
      const corner=split&&v%3!==0,tipFirst=corner&&((v%3===2)!==back);
      const outside=[ray(a,tipFirst?Math.SQRT2:b),...(len===2||!square?[ray((a+c)/2,square?Math.SQRT2:1.55)]:[]),ray(c,corner&&!tipFirst?Math.SQRT2:b)];
      const outline=outside.concat(square?[[0,0]]:arc(c,a,.455,8));
      const active=slash?i<n/2:!!steps[z];
      const draw=part(slot,active,slash?(active?pi:0):-sign*steps[z]*unit);
      draw(outline.map(v=>lift(v,top)),square?(v<n?'U':'D'):(v<n?'F':'B'));
      draw(outline.map(v=>lift(v,bottom)));
      for(let j=0;j<outline.length;j++){
        const w=back?outside.length-2-j:j;
        const ink=split?side[Math.floor((v%n+1)/3)%4]:square?side[(Math.floor((v%n)/3)+w)%4]:bands[(v+(mono?0:w))%6];
        draw(wall(outline[j],outline[(j+1)%outline.length],bottom,top),j<outside.length-1?ink:null);
      }
    }
  }
  for(const j of [0,1]){
    const active=slash&&!j,slot=2*n+j,mixed=p[2*n]!==2*n;
    const draw=part(slot,active,active?pi:0);
    if(square){
      const a=Math.tan(pi/12);
      const outline=[[-a,1],[1,1],[1,-1],[a,-1]].map(v=>j?v.map(flip):v);
      function addBand(points,ink){
        draw(mixed&&!j?points.map(v=>rotate(v,axis(id,'/'),pi)):points,ink);
      }
      for(const y of [gap,-gap])addBand(outline.map(v=>lift(v,y)));
      outline.forEach((v,i)=>addBand(wall(v,outline[(i+1)%4],-gap,gap),(j?'BLF':'FRB')[i]));
    }else{
      const half=arc(pi*j,pi*(1+j),.455,24);
      const turn=mixed&&!j;
      draw(half.map(v=>lift(v,h)),turn?'B':'F');
      draw(half.map(v=>lift(v,-h)),turn?'F':'B');
      half.forEach((v,i)=>draw(wall(v,half[(i+1)%half.length],-h,h)));
    }
  }
}
function cuboid({p},t,r,put){
  const normal=t?axis(box,t):vec.U;
  for(let i=0;i<32;i++){
    const {pos,f}=slots[i],active=!!t&&dot(pos,normal)===(t[0]==='E'?0:1);
    const v=basis(f),center=pos.map((n,k)=>n*(k===1?.8:.4));
    for(let j=0;j<=6;j++){
      if(j&&i%3&&i<24||j&&i>=24&&i%2)continue;
      if(j===0||faces[j-1]!==f){
        const {x,y,n}=j?basis(faces[j-1]):v;
        if(j&&dot(n,pos)>0)continue;
        const pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,w])=>{
          const point=add(center,mul(add(n,add(mul(x,u),mul(y,w))),.4));
          return active?rotate(point,normal,-r*pi/2*amount(t)):point;
        });
        put(i,pts,j?null:slots[p[i]].f,active);
      }
    }
  }
}
const contour=(a,b,r,n)=>arc(a,b,r,n);
const valley=Math.cos(step)/Math.cos(step/2);
function pentacle({p},t,r,put){
  const token=t||'U',f=token[0].toUpperCase(),normal=vec[f],layer=t&&!disk(token);
  const mid=Math.min(1,Math.max(0,(r-.2)/.6)),angle=-mid*amount(token)*pi/2;
  const align=Math.min(1,r*5),release=Math.max(0,(r-.8)*5),dest=turn(f,amount(token));
  const spin=(points,active)=>active&&mid?points.map(v=>rotate(v,normal,angle)):points;
  function local(g,[u,v]){
    const {x,y,n}=basis(g);return add(n,add(mul(x,u),mul(y,v)));
  }
  // Thin, closed backing plates keep the seams opaque and the circular
  // cutouts independent from the surrounding corner frame.
  function plate(slot,points,ink,active){
    put(slot,points,ink,active);
    const back=points.map(v=>mul(v,.91));
    put(slot,back,null,active);
    for(let i=0;i<points.length;i++){
      const j=(i+1)%points.length;
      put(slot,[points[i],points[j],back[j],back[i]],null,active);
    }
  }
  for(let i=0;i<24;i++){
    const {f:g,pos}=slots[i],{x,y}=basis(g),u=dot(x,pos),v=dot(y,pos);
    const pts=[[u,v],...contour(pi/2,0,1,20).map(([a,b])=>[a*u,b*v])];
    const active=!!layer&&dot(pos,normal)===1;
    plate(i,spin(pts.map(q=>local(g,q)),active),slots[p[i]].f,active);
  }
  function offset(g){
    const {x,y}=basis(g);
    const a=Math.atan2(dot(x,normal),dot(y,normal));return a-step*Math.round(a/step);
  }
  for(const g of faces){
    const {n}=basis(g),base=24+faces.indexOf(g)*10;
    const adjacent=!!layer&&!dot(normal,n),direct=t&&disk(token)&&f===g;
    const k=cap(g,normal);
    const start=(adjacent?offset(g)*align:0)+(direct?amount(token)*step*r:0);
    function cell(poly,index,hit){
      const active=!!(direct||adjacent&&hit),slot=index===null?84+faces.indexOf(g):base+index;
      const pts=poly.map(([a,b])=>local(g,[a*Math.cos(start)+b*Math.sin(start),b*Math.cos(start)-a*Math.sin(start)]));
      let result=spin(pts,adjacent&&hit);
      if(adjacent&&release){
        const target=hit?face(map(dest,n)):g;
        result=result.map(v=>rotate(v,vec[target],offset(target)*release));
      }
      plate(slot,result,index===null?g:faces[Math.floor((p[slot]-24)/10)],active);
    }
    const inner=seq(5).map(i=>ray((i+.5)*step,valley));
    cell(inner,null,false);
    for(let i=0;i<5;i++){
      const a=i*step;
      cell([ray(a,1),inner[i],inner[(i+4)%5]],i,i===k);
      cell([...contour(a,a+step,1,16),inner[i]],5+i,i===k||i===(k+4)%5);
    }
  }
  // Cover the internal mechanism during a layer turn. Split the core
  // in the actual plane of the aligned chord.
  const cuts=[-.91,Math.cos(step)*.91,.91],frame=basis(f);
  for(const half of [0,1]){
    const liftCore=(u,v,h)=>add(mul(normal,h),add(mul(frame.x,u),mul(frame.y,v)));
    const lo=cuts[half],hi=cuts[half+1];
    const outline=[[-.91,-.91],[.91,-.91],[.91,.91],[-.91,.91]];
    function core(ps){put(90+half,spin(ps,layer&&half),null,!!(layer&&half));}
    const low=outline.map(([u,v])=>liftCore(u,v,lo)),high=outline.map(([u,v])=>liftCore(u,v,hi));
    core(low);core(high);
    for(let i=0;i<4;i++){const j=(i+1)%4;core([low[i],low[j],high[j],high[i]]);}
  }
}
export function scene(s,t=null,r=0){
  const out=[],counters=[];
  const put=(slot,points,ink,moving)=>{
    const part=counters[slot]??0;
    counters[slot]=part+1;
    out.push({points,slot,sticker:ink?slot*32+part:undefined,color:ink?palette[ink]:'#94A9C3',interior:!ink,moving});
  };
  (s.id===box?cuboid:ringKind(s.id)?rings:pentacle)(s,t,r,put);
  return out;
}
const ringKind=id=>id===sq||id===star;
