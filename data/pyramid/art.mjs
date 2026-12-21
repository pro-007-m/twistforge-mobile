import {createPolyPuzzle,applyPolyAlg} from '../puzzles/poly-core.mjs';

export const palette=['#1565E8','#F52A32','#00C853','#FFE600'];
export const shade='#858e9f';
export const names=['синий','красный','зелёный','жёлтый'];
export function maskState(p,state,mask){
  if(!mask||mask==='all')return Uint8Array.from(state);
  const seen=typeof mask==='function'?null:new Set(mask);
  return Uint8Array.from(state,(v,i)=>(seen?seen.has(i):mask(p.facelets[i],i,state))?v:255);
}
export const puzzleFor=n=>createPolyPuzzle('pyramid',n);
const dot=(a,b)=>a.reduce((r,x,i)=>r+x*b[i],0);
const pt=([x,y])=>x.toFixed(2)+','+y.toFixed(2);
const vertex=[[100,10],[4,176.277],[196,176.277]];
const corners=[[3,1,2],[0,2,3],[0,3,1],[0,1,2]];
export function faceXY(p,f,v){
  const weights=corners[f].map(a=>(dot(p.axes[a].normal,v)+1)/4);
  const xy=[0,1].map(k=>weights.reduce((s,w,i)=>s+w*vertex[i][k],0));
  if(f===0)xy[1]=186.277-xy[1];
  return xy;
}
function tile(f,xy,fill,dark=false,weight=1){
  const center=xy(f.center),verts=f.vertices.map(v=>xy(v).map((u,i)=>u*.946+center[i]*.054));
  return `<polygon data-facelet="${f.index}" stroke="${dark?'#121b2c':'#283345'}" stroke-linejoin="round" stroke-width="${weight}" fill="${fill}" points="${verts.map(pt).join(' ')}"/>`;
}
// The four turns all use the same physical triangular stickers as the player.
export function faceArt(p,s,face=3,focus=-1){
  return `<svg viewBox="0 0 200 187" aria-hidden="true">${p.facelets.filter(f=>f.faceIndex===face).map(f=>tile(f,v=>faceXY(p,face,v),palette[s[f.index]]||shade,true,2.4/p.order)).join('')}${focus<0?'':`<circle cx="${faceXY(p,face,p.facelets[focus].center)[0]}" cy="${faceXY(p,face,p.facelets[focus].center)[1]}" r="${33/p.order}" fill="#101620" stroke="white" stroke-width="2"/>`}</svg>`;
}
export function diagram(p,s){
  return `<div class="py-faces">${[3,1,2,0].map((f,i)=>`<div>${faceArt(p,s,f)}<span>${['Спереди','Справа','Слева','Снизу'][i]}</span></div>`).join('')}</div>`;
}
export function cover(n,state,mode=''){
  const p=puzzleFor(n),s=state||p.solvedState();
  const view=[.61,.50,.61],right=[.707,0,-.707],up=[-.354,.862,-.354];
  const project=v=>[dot(v,right),-dot(v,up)];
  const verts=p.axes.map(a=>project(a.normal.map(x=>3*x)));
  const limits=[0,1].map(i=>[Math.min(...verts.map(v=>v[i])),Math.max(...verts.map(v=>v[i]))]);
  const scale=172/Math.max(...limits.map(([a,b])=>b-a));
  function xy(v){return project(v).map((x,i)=>98+(x-(limits[i][0]+limits[i][1])/2)*scale);}
  const faces=p.hull.filter(h=>dot(view,h.normal)>.001);
  return `<svg class="py-art" viewBox="0 0 196 196" aria-hidden="true">${faces.map(face=>{
    const f=face.index;
    return `<g><polygon fill="#162233" stroke="#162233" stroke-width="2.4" stroke-linejoin="round" points="${face.vertices.map(x=>pt(xy(x))).join(' ')}"/>${p.facelets.filter(t=>t.faceIndex===f).map(t=>tile(t,xy,palette[s[t.index]]||shade,false,2/n)).join('')}<polygon points="${face.vertices.map(x=>pt(xy(x))).join(' ')}" fill="${f===3?'#fff':'#10203e'}" opacity="${f===3?'.07':'.18'}"/></g>`;
  }).join('')}${mode==='turn'?'<path d="M37 82 Q11 95 25 113 L31 102 M25 113 L13 111" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>':''}</svg>`;
}
export function moved(p,alg){
  const ids=Uint32Array.from(p.facelets,f=>f.index);
  return new Set([...applyPolyAlg(ids,p,alg)].flatMap((a,i)=>i===a?[]:[i]));
}
export function family(p,i){
  const value=p.axes.map(a=>p.layerFor(a.id,i)).sort((a,b)=>a-b);
  if(value[0]===0)return 'Кончики';
  if(value[1]===p.order-1)return 'Осевые детали';
  if(value[2]===p.order-1)return value[0]===value[1]?'Середины рёбер':'Крылья';
  return 'Центры граней';
}
