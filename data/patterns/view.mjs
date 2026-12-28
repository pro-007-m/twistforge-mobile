import {createPuzzleRenderer,PALETTE} from '../puzzles/renderer.mjs';

export const colorNames=['Белый','Красный','Зелёный','Жёлтый','Оранжевый','Синий'];
export const faces=['Верх','Справа','Спереди','Низ','Слева','Сзади'];
export const dimensions=n=>n+'×'+n;
export const turns=k=>k+' '+(k%10===1&&k%100!==11?'ход':k%10>=2&&k%10<=4&&!(k%100>=12&&k%100<=14)?'хода':'ходов');
export const makeModel=(container,n)=>createPuzzleRenderer(container,{size:n,orbitOnly:true});
export function sizeMenu(n){
  return '<label class="pt-size">Куб <select aria-label="Размер куба">'+Array.from({length:49},(_,i)=>
    '<option value="'+(i+2)+'" '+(n===i+2?'selected':'')+'>'+dimensions(i+2)+'</option>').join('')+'</select></label>';
}
function sticker(ctx,c,x,y,side,gap,r,gloss){
  ctx.fillStyle=PALETTE[c];
  if(r&&ctx.roundRect){
    ctx.beginPath();ctx.roundRect(x+gap,y+gap,side-gap*2,side-gap*2,r);ctx.fill();
    if(gloss){ctx.fillStyle=gloss;ctx.fill();}
  }else ctx.fillRect(x+gap,y+gap,side-2*gap,side-2*gap);
}
// Use the same URFDLB row/column order as the simulator, including the rear and lower faces.
export function thumbnail(canvas,state,n){
  const res=n>12?480:320;
  canvas.width=canvas.height=res;
  const ctx=canvas.getContext('2d');
  ctx.scale(res/128,res/128);
  const corners=[[0,64,5,55,29,-55,29],[2,9,34,55,29,0,60],[1,64,63,55,-29,0,60]];
  for(const [f,x,y,ax,ay,bx,by] of corners){
    ctx.save();ctx.transform(ax/n,ay/n,bx/n,by/n,x,y);
    ctx.fillStyle='#19273c';ctx.fillRect(-.005,-.005,n+.01,n+.01);
    const light=ctx.createLinearGradient(0,0,.4,n);
    light.addColorStop(0,f===0?'#ffffff66':'#ffffff21');
    light.addColorStop(1,f===0?'#ffffff12':f===2?'#051a4230':'#051a4256');
    for(let i=0;i<n*n;i++)sticker(ctx,state[f*n*n+i],i%n,Math.floor(i/n),1,n<14?.03:.01,n<14?.13:0,light);
    ctx.restore();
  }
}
function drawFace(canvas,state,n,f){
  const side=Math.max(canvas.closest('.pt-pan')?28:8,Math.ceil(260/n)),w=n*side;
  if(canvas.width!==w||canvas.height!==w)canvas.width=canvas.height=w;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#1c293b';ctx.fillRect(0,0,w,w);
  for(let i=0;i<n*n;i++)sticker(ctx,state[f*n*n+i],(i%n)*side,Math.floor(i/n)*side,side,Math.max(.5,side*.032),side*.085);
}
export function net(host,n,paint){
  let current;
  host.innerHTML=faces.map((label,f)=>`<figure data-side="${f}"><figcaption>${'URFDLB'[f]}</figcaption><canvas aria-label="${label}" title="${label}"></canvas></figure>`).join('');
  const nodes=[...host.querySelectorAll('canvas')];
  function bind(canvas,side){
    if(!paint)return;
    canvas.addEventListener('click',event=>{
      const rect=canvas.getBoundingClientRect();
      const cell=v=>Math.min(n-1,Math.max(0,Math.floor(v*n)));
      paint(side()*n*n+cell((event.clientY-rect.top)/rect.height)*n+cell((event.clientX-rect.left)/rect.width));
    });
  }
  nodes.forEach((canvas,f)=>bind(canvas,()=>f));
  const zoom=host.parentElement.querySelector('.pt-zoom');
  const select=zoom?.querySelector('select'),large=zoom?.querySelector('canvas');
  function focus(){if(zoom)drawFace(large,current,n,Number(select.value));}
  if(zoom){
    bind(large,()=>Number(select.value));select.onchange=focus;
    zoom.ontoggle=()=>{if(zoom.open)focus();};
    nodes.forEach((canvas,f)=>canvas.previousElementSibling.onclick=()=>{select.value=String(f);zoom.open=true;focus();});
  }
  return state=>{
    current=state;
    nodes.forEach((canvas,f)=>drawFace(canvas,state,n,f));
    if(zoom?.open)focus();
  };
}
export function zoomPanel(n){
  return `<details class="pt-zoom" ${n>=9?'open':''}><summary>Увеличить грань</summary>
    <select aria-label="Грань крупным планом">${faces.map((name,i)=>`<option value="${i}">${'URFDLB'[i]} · ${name}</option>`).join('')}</select>
    <div class="pt-pan"><canvas aria-label="Крупный план" style="min-width:${n*24}px"></canvas></div></details>`;
}
export function modelArea(host,n,signal,paint){
  const box=host.querySelector('.pt-scene');
  const flat=net(host.querySelector('.pt-net'),n,paint);
  let model;
  try{
    model=makeModel(box,n);
    signal.addEventListener('abort',()=>model.dispose(),{once:true});
    host.querySelector('[data-camera]').onclick=()=>model.resetCamera();
    if(paint){
      let start=null;
      const canvas=model.canvas;
      canvas.addEventListener('pointerdown',e=>{start=e.isPrimary?[e.clientX,e.clientY]:null;});
      canvas.addEventListener('pointerup',e=>{
        if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])<6){
          const hit=model.hitTest(e);if(hit)paint(hit.index);
        }
        start=null;
      });
    }
  }catch{
    box.innerHTML='<canvas aria-label="Вид спереди"></canvas>';
    host.querySelector('[data-camera]').hidden=true;
    host.querySelector('.pt-tip').textContent='3D недоступно. Используйте развёртку.';
  }
  return {
    show(state){if(model)model.setState(state);else thumbnail(box.firstChild,state,n);flat(state);},
    animate(move,options){return model?model.playMove(move,options):new Promise(resolve=>setTimeout(resolve,options.duration));}
  };
}
