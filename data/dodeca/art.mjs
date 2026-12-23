import {createPolyPuzzle,applyPolyAlg} from '../puzzles/poly-core.mjs';
import {POLY_PALETTE} from '../puzzles/poly-renderer.mjs';

// Match the renderer's orbit-only perspective, including the distance to the
// plane of each pentagon. A near-parallel face can actually lie on the back.
export const home={theta:.84,phi:1.12,distance:7.45};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function projection(puzzle,camera=home){
  const {theta,phi,distance}=camera;
  const eye=[Math.sin(phi)*Math.sin(theta),Math.cos(phi),Math.sin(phi)*Math.cos(theta)];
  const right=[Math.cos(theta),0,-Math.sin(theta)],up=cross(eye,right);
  const scale=1.8/Math.hypot(...puzzle.hull[0].vertices[0]);
  const focal=1/(2*Math.tan(35*Math.PI/360));
  function project(v){
    const ratio=focal*scale/(distance-dot(eye,v)*scale);
    return [dot(right,v)*ratio,-dot(up,v)*ratio];
  }
  return {project,eye,visible:f=>dot(f.normal,eye)>scale/distance+1e-6};
}

// To inspect a named face, rotate only its view geometry and the display
// move axes. The original state, algorithm and physical face IDs never change.
export function faceView(puzzle,id){
  const face=puzzle.hull.find(f=>f.id===id);
  if(!face)return puzzle;
  const {eye}=projection(puzzle);
  const n=face.normal,axis=cross(n,eye),cos=dot(eye,n);
  const rot=v=>{
    const d=dot(axis,v)/(1+cos),side=cross(axis,v);
    return v.map((x,i)=>x*cos+side[i]+axis[i]*d);
  };
  const transform=f=>{
    const vertices=f.vertices.map(rot);
    return {...f,center:rot(f.center),normal:rot(f.normal),vertices,polygon:vertices};
  };
  return {...puzzle,hull:puzzle.hull.map(transform),facelets:puzzle.facelets.map(transform),
    axes:puzzle.axes.map(a=>({...a,normal:rot(a.normal),vector:rot(a.vector)})),
    moveInfo(move){const info=puzzle.moveInfo(move);return {...info,axis:rot(info.axis)};}};
}

const classes=new WeakMap();
function classify(p){
  if(classes.has(p))return classes.get(p);
  // A sticker belongs to as many outer bands as the piece has visible sides.
  const sides=p.facelets.map(f=>p.axes.filter(a=>dot(f.center,a.normal)>a.thresholds[0]).map(a=>a.id));
  classes.set(p,sides);
  return sides;
}
export function maskState(p,state,focus){
  if(!focus||focus==='all')return state;
  const indices=typeof focus==='string'?null:new Set(focus);
  const faces=!indices&&/^[A-L](?:[ ,]+[A-L])*$/.test(focus)?new Set(focus.split(/[ ,]+/)):null;
  const kind={corners:3,edges:2,centers:1}[focus];
  const sides=kind||faces||focus==='star'?classify(p):null;
  if(!sides&&!indices&&focus!=='changed')return state;
  const mask=new Uint32Array(state.length).fill(255);
  let count=0;
  for(const f of p.facelets){
    const i=f.index;
    if(f.hidden){mask[i]=state[i];continue;}
    const highlight=indices?indices.has(i):faces?sides[i].some(x=>faces.has(x)):
      kind?sides[i].length===kind:focus==='star'?sides[i].length<3&&sides[i].includes('A'):state[i]!==f.color;
    if(highlight){mask[i]=state[i];count++;}
  }
  return count?mask:state;
}

const templates=new WeakMap(),icons=new Map();
const color=n=>POLY_PALETTE[n]||'#747e8a';
function template(p,camera){
  if(camera===home&&templates.has(p))return templates.get(p);
  const {project,visible}=projection(p,camera);
  // Compact integer paths keep the largest cards small. Join equal-colour
  // stickers in one path, so even a 20×20 has only a handful of DOM nodes.
  const encode=v=>project(v).map(x=>Math.round(x*1000)).join(' ');
  const path=f=>'M'+f.vertices.map(encode).join('L')+'Z';
  const base=p.hull.filter(visible).map(path).join('');
  const tiles=p.facelets.filter(f=>!f.hidden&&visible(f)).map(f=>[f.index,path(f)]);
  const result={base,tiles};
  if(camera===home)templates.set(p,result);
  return result;
}
export function renderArt(p,state,camera=home,compact=true){
  const {base,tiles}=template(p,camera),groups=new Map();
  for(const [i,d] of tiles){
    const fill=color(state[i]);
    groups.set(fill,(groups.get(fill)||'')+d);
  }
  const span=compact?830:1000,stroke=compact?Math.max(1.3,25/p.order):Math.max(1,14/p.order);
  const polygons=[...groups].map(([fill,d])=>`<path fill="${fill}" d="${d}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="${-span/2} ${-span/2} ${span} ${span}" stroke-linejoin="round" style="stroke:#141922;stroke-width:${stroke.toFixed(2)}" stroke="#141922" stroke-width="${stroke.toFixed(2)}"><path fill="#141922" d="${base}"/>${polygons}</svg>`;
}
export function art(size,setup='',focus='all',top=false){
  const key=typeof setup==='string'&&typeof focus==='string'&&setup.length<=220?JSON.stringify([size,setup,focus,top]):null;
  if(key&&icons.has(key))return icons.get(key);
  const p=createPolyPuzzle('dodecahedron',size);
  const state=ArrayBuffer.isView(setup)?setup:applyPolyAlg(p.solvedState(),p,setup);
  const svg=renderArt(top?faceView(p,"A"):p,maskState(p,state,focus));
  if(key){
    if(icons.size>=20)icons.delete(icons.keys().next().value);
    icons.set(key,svg);
  }
  return svg;
}
