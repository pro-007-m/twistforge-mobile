import {cutPalette,cutTone} from '../solver/interior.mjs';
import {jumble} from './jumble.mjs';
import {imageColor,normalizeImageSettings} from '../solver/image-settings.mjs';
import * as standard from './engine.mjs';

// Orthographic camera shared by the small cards and the interactive player.
// Rasterising by depth avoids draw-order errors on the two shape modifications.
export const homeView=id=>({yaw:({PYRAMORPHIX:-.87,BRICK:1.04,WINDMILL:1.12,FISHER:1.33,GHOST:1.04})[id]??.64,
  pitch:id==='SQ_STAR'?.79:id==='PYRAMORPHIX'?.58:id==='GHOST'?.61:.48,zoom:1});
function frame({yaw,pitch}) {
  const c=Math.cos(yaw),s=Math.sin(yaw),p=Math.cos(pitch),q=Math.sin(pitch);
  return ([x,y,z])=>[x*c-z*s,q*(x*s+z*c)-p*y,q*y+p*(x*s+z*c)];
}
export function raster(faces,n,view=homeView(),settings,fit=false,focus=null) {
  const project=frame(view),image=normalizeImageSettings(settings);
  const cuts=cutPalette(image);
  const projected=faces.map(f=>({...f,points:f.points.map(project)}));
  let extent=0;
  if(fit)for(const f of projected)for(const [x,y] of f.points)extent=Math.max(extent,Math.abs(x),Math.abs(y));
  const scale=n*(view.zoom||1)/(fit?Math.max(.01,2.2*extent):3.87);
  const half=n/2, zbuf=new Float32Array(n*n).fill(-Infinity), slots=new Int16Array(n*n).fill(-1);
  const owner=new Int16Array(n*n).fill(-2), pix=new Uint8ClampedArray(n*n*4),palette=new Map();
  for(const f of projected) {
    if(!f.points.length)continue;
    // Negative IDs -3 and below are solid cuts, distinct from background (-2)
    // and ink (-1, Sudoku digits and orientation marks).
    const id=f.interior?-3-f.slot:f.sticker??-1, tint=focus!==null&&id>=0&&!f.moving?'#929CAA':f.color;
    if(!palette.has(tint))palette.set(tint,imageColor(tint,image).map(x=>Math.round(x*255)));
    const [r,g,b]=palette.get(tint);
    const tone=f.interior?cutTone(f.points):0;
    let lo=n,hi=0;
    const pts=f.points.map(([x,y,z])=>{
      x=x*scale+half-.5;y=y*scale+half-.5;
      lo=Math.min(lo,y);hi=Math.max(hi,y);return [x,y,z];
    });
    // Even/odd spans also cover the concave petals. Keep coloured stickers
    // above their backing plates if a sample lies exactly on a cut.
    for(let y=Math.max(0,Math.ceil(lo));y<Math.min(n,hi);y++){
      const scan=[];
      for(let i=0,j=pts.length-1;i<pts.length;j=i++){
        const a=pts[j],b=pts[i];
        if((a[1]<=y)===(b[1]<=y))continue;
        const t=(y-a[1])/(b[1]-a[1]);
        scan.push([a[0]+t*(b[0]-a[0]),a[2]+t*(b[2]-a[2])]);
      }
      scan.sort((a,b)=>a[0]-b[0]);
      for(let k=1;k<scan.length;k+=2){
        const [x0,z0]=scan[k-1],[x1,z1]=scan[k], slope=(z1-z0)/(x1-x0);
        for(let x=Math.max(0,Math.ceil(x0));x<Math.min(n,x1);x++){
          const idx=y*n+x,z=z0+(x-x0)*slope+(id>=0?1e-5:0);
          if(z<zbuf[idx])continue;
          zbuf[idx]=z;owner[idx]=id;slots[idx]=f.slot??-1;
          const i=idx*4;
          if(f.interior){
            // A recess gets darker near the mechanism, brighter at the lip.
            const u=(x+.5-half)/scale,v=(y+.5-half)/scale;
            const recess=Math.min(1,(u*u+v*v+z*z)*.55);
            const c=3*Math.max(0,Math.min(255,Math.round(255*(tone-.18+.32*recess-.08*v))));
            pix[i]=cuts[c];pix[i+1]=cuts[c+1];pix[i+2]=cuts[c+2];
          }else{pix[i]=r;pix[i+1]=g;pix[i+2]=b;}
          pix[i+3]=255;
        }
      }
    }
  }
  // Stroke only physical sticker boundaries, never the facets of a curved surface.
  const w=Math.max(1,Math.round(n*.0037));
  for(let i=0;i<owner.length;i++){
    const v=owner[i];
    if(v<=-3){
      // Soft two-tone rim on the physical part only, never on a triangle seam.
      const up=owner[i-w*n]!==v,left=owner[i-w]!==v;
      if(up||left||owner[i+w*n]!==v||owner[i+w]!==v){
        const j=i*4,delta=up||left?24:-23;
        pix[j]+=delta;pix[j+1]+=delta;pix[j+2]+=delta;
      }
      continue;
    }
    if(v<0)continue;
    if(v!==owner[i-w]||v!==owner[i+w]||v!==owner[i-w*n]||v!==owner[i+w*n]){
      const j=i*4;
      pix[j]=24;pix[j+1]=32;pix[j+2]=48;
    }
  }
  return {pix,slots,zbuf,scale,n};
}
export function gesture(state,view,buffer,x,y,dx,dy,model=standard){
  const {axis,moves,movesSlot}=model;
  const {n,scale,slots,zbuf}=buffer,idx=Math.floor(y*n)*n+Math.floor(x*n),slot=slots[idx];
  if(slot<0||!Number.isFinite(zbuf[idx]))return;
  const project=frame(view),u=(x-.5)*n/scale,v=(y-.5)*n/scale,w=zbuf[idx];
  let best=-Infinity,choice;
  for(const t of (model.gestureMoves||moves)(state.id)){
    if(t.endsWith("'")||t.endsWith("2")&&moves(state.id).includes(t[0]))continue;
    const [a,b,c]=project(axis(state.id,t));
    if(!movesSlot(state.id,t,slot))continue;
    // The projected frame has Y down. Positive cross products in this frame
    // follow a clockwise turn as seen from outside the puzzle.
    const vx=b*w-c*v,vy=c*u-a*w,d=vx*dx+vy*dy;
    const score=Math.abs(d)/Math.max(.16,Math.hypot(vx,vy))/Math.hypot(dx,dy)+.23*(u*a+v*b+w*c);
    if(score>best){best=score;choice=d>=0||state.id==='CLOVER'||t.endsWith('2')?t:model.reverseToken?model.reverseToken(state.id,t):t+"'";}
  }
  return choice;
}
export function stage(canvas,{model,signal,settings,onMove,canMove,toast}) {
  let mechanism=false,special=null,view=homeView(),buffer,drag,current,turn,progress=0,highlight=null;
  const g=canvas.getContext('2d');
  function draw(state=current,token=turn,fraction=progress){
    if(!current&&state)view=homeView(state.id);
    current=state;turn=token;progress=fraction;
    if(!current||signal.aborted||!canvas.clientWidth)return;
    const n=Math.min(fraction>0&&fraction<1||drag?440:780,Math.round(canvas.clientWidth*Math.max(1.4,devicePixelRatio||1)));
    if(n!==canvas.width){canvas.width=n;canvas.height=n;}
    const projectModel=mechanism?model.frameScene:(model||standard).scene;
    buffer=raster(special!==null?jumble(current,special):projectModel(current,token||highlight,token?fraction:0),n,view,settings,false,token?null:highlight);
    g.putImageData(new ImageData(buffer.pix,n,n),0,0);
  }
  const obs=new ResizeObserver(()=>draw());obs.observe(canvas);
  signal.addEventListener('abort',()=>obs.disconnect(),{once:true});
  canvas.addEventListener('pointerdown',e=>{
    if(drag||!buffer)return;
    const box=canvas.getBoundingClientRect(),x=(e.clientX-box.left)/box.width,y=(e.clientY-box.top)/box.height;
    const slot=buffer.slots[Math.floor(y*buffer.n)*buffer.n+Math.floor(x*buffer.n)];
    drag={id:e.pointerId,x,y,x0:e.clientX,y0:e.clientY,...view,move:slot>=0&&e.button===0&&!e.shiftKey&&canMove()};
    canvas.setPointerCapture(e.pointerId);
  },{signal});
  canvas.addEventListener('contextmenu',e=>e.preventDefault(),{signal});
  canvas.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId||drag.move)return;
    view.yaw=drag.yaw-(e.clientX-drag.x0)*.011;
    view.pitch=Math.max(-1.56,Math.min(1.56,drag.pitch+(e.clientY-drag.y0)*.011));
    draw();
  },{signal});
  canvas.addEventListener('pointerup',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const d=drag;drag=null;
    const dx=e.clientX-d.x0,dy=e.clientY-d.y0;
    if(d.move&&Math.hypot(dx,dy)>9&&canMove()){
      const token=gesture(current,view,buffer,d.x,d.y,dx,dy,model);
      if(token)onMove(token);else toast('Начните движение с цветной детали.');
    }else draw();
  },{signal});
  canvas.addEventListener('lostpointercapture',()=>{drag=null;},{signal});
  return {draw,mechanism(active){mechanism=active;draw();},jumble(progress){special=progress;if(progress===0)view.pitch=.7;draw();},reset(){view=homeView(current?.id);draw();},zoom(f){view.zoom=Math.min(1.65,Math.max(.68,view.zoom*f));draw();},
    highlight(t){highlight=t;draw();}};
}
