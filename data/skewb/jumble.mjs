// The adjacent-petal fold described by Tim Lund, followed by its inverse:
// https://cubingfreunde.wordpress.com/2025/08/27/clover-cube/
// This isolated drill never inserts a partial turn into the half-turn solver.
import {axis,scene,slots} from './engine.mjs';

const angle=Math.acos(-1/3);
const fold=[['L',-angle],['R',angle],['L',angle],['R',-angle]];
const steps=[...fold,...fold.slice().reverse().map(([name,value])=>[name,-value])];
const bodyColor='#222837';
// The 12 chords along each quarter-circle depart from the true arc by
// 1-cos(pi/48) ≈ 0.00214. Contract each petal inlay towards its own local
// anchor by 0.9% to clear the neighbouring edge. The shell stays full size.
const inlayInset=.009;
const dot=([a,b,c],[d,e,f])=>a*d+b*e+c*f;
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
function rotation(u,value){
  const c=Math.cos(value),s=Math.sin(value);
  return v=>{
    const w=cross(u,v),t=(1-c)*dot(v,u);
    return v.map((x,i)=>x*c+s*w[i]+u[i]*t);
  };
}
const key=v=>v.map(x=>Math.round(x*1e7)).join(',');
function closeSeams(faces){
  const edges=new Map();
  for(const f of faces){
    const ps=f.points;
    for(let i=0;i<ps.length;i++){
      const u=ps[i],v=ps[(i+1)%ps.length];
      const k=[key(u),key(v)].sort().join(';');
      if(edges.has(k))edges.delete(k);
      else edges.set(k,{...f,sticker:-1,interior:true,points:[[0,0,0],v,u],color:bodyColor});
    }
  }
  return [...faces,...edges.values()];
}

export function jumble(state,progress=0){
  const {id}=state;
  if(id!=='CLOVER')throw new Error('Для этого упражнения нужен Clover Cube');
  let faces=scene(state);
  if(progress<=0||progress>=1)return faces;
  // Petal pins point midway between the two adjacent edge axes. Recompute
  // the four engaged petals after each partial turn, not from home labels.
  const parts=slots(id), pins=parts.map(p=>p.kind==='edge'?p.piece:p.piece.map((x,i)=>x+p.normal[i]));
  const centers=parts.map(p=>p.piece.map((v,i)=>p.normal[i]||v*.4));
  const position=steps.length*progress;
  for(let i=0;i<steps.length&&i<position;i++){
    const [label,value]=steps[i],u=axis(id,label);
    const rotate=rotation(u,value*Math.min(1,position-i));
    const moving=pins.map((v,j)=>dot(v,u)/Math.hypot(...v)>(parts[j].kind==='edge'?.99:Math.SQRT1_2));
    for(let j=0;j<pins.length;j++)if(moving[j]){
      pins[j]=rotate(pins[j]);
      centers[j]=rotate(centers[j]);
    }
    faces=faces.map(f=>moving[f.slot]?{...f,moving:true,points:f.points.map(rotate)}:{...f,moving:false});
  }
  // Construct the backing first so that the clearance never opens a hole
  // and a coloured panel keeps the same dimensions throughout each turn.
  return closeSeams(faces).flatMap(f=>{
    if(f.sticker<0||parts[f.slot].kind!=='petal')return [f];
    const center=centers[f.slot];
    const points=f.points.map(v=>v.map((x,j)=>x+(center[j]-x)*inlayInset));
    return [{...f,sticker:-1,interior:true,color:bodyColor},{...f,points}];
  });
}
