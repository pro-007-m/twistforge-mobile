import {diagram} from '../lessons/oll.mjs';
import {diagram as diagram2} from '../pocket/player.mjs';
import {diagram as pyramid} from '../pyramid/art.mjs';
import {renderArt as dodeca,faceView} from '../dodeca/art.mjs';
import {cubeArt,colors,masked} from '../large/art.mjs';
import {startState} from './cases-data.mjs';
import {maskFor} from '../pocket/engine.mjs';
import {EDGE_FACELETS} from '../solver/core.mjs';
import {pairPattern} from '../lessons/f2l.mjs';

export function focused(c,state){
  if(c.kind!=='cube')return state;
  if(c.size===2)return masked(2,state,maskFor(state,c.record.goal));
  if(c.exercise)return masked(c.size,state,c.exercise.mask);
  if(c.family==='F2L'){
    const tiles=pairPattern(state).tiles;
    return Uint8Array.from(state,(v,i)=>tiles[i]!==-1||i%9===4?v:6);
  }
  if(c.family==='CROSS'){
    const active=new Set(EDGE_FACELETS.filter(edge=>edge.some(i=>state[i]===0)).flat());
    return Uint8Array.from(state,(v,i)=>i%9===4||active.has(i)?v:6);
  }
  return state;
}
function frontView(n,s,count,offset=2){
  const cell=92/n,w=count===1?98:198,slant=count===1?0:16;
  const face=(offset,transform)=>'<g transform="'+transform+'">'+Array.from({length:n*n},(_,i)=>
    `<rect x="${i%n*cell+cell*.035}" y="${Math.floor(i/n)*cell+cell*.035}" width="${cell*.93}" height="${cell*.93}" rx="${cell*.1}" fill="${colors[s[offset*n*n+i]]}" />`
  ).join('')+'</g>';
  return `<svg viewBox="0 0 ${w} ${104+slant}" role="img" aria-label="Наклейки куба"><g stroke="#19212d" stroke-width="${cell*.045}">${face(offset,'matrix(1 '+(slant/92)+' 0 1 4 5)')}${count===1?'':face(1,'matrix(1 '+(-slant/92)+' 0 1 98 '+(5+slant)+')')}</g></svg>`;
}
export function picture(c,adapter,state=startState(c,adapter),view='diagram',rotation='',dim=true){
  if(c.kind==='pyramid')return pyramid(adapter.puzzle,state);
  if(c.kind==='dodecahedron')return dodeca(view==='top'?faceView(adapter.puzzle,'A'):adapter.puzzle,state);
  const s=dim?focused(c,state):state;
  if(view==='one'||view==='two')return frontView(c.size,s,view==='one'?1:2);
  if(view==='top')return frontView(c.size,s,1,0);
  if(view==='diagram'){
    const angle={'':0,y:90,y2:180,"y'":270}[rotation]??0;
    if(c.size===2)return diagram2(s,{lower:true,alt:'Наклейки верхнего слоя'});
    if(c.pattern)return `<div class="tf-case-flat" style="transform:rotate(${angle}deg)">${diagram(c.pattern)}</div>`;
  }
  return cubeArt(c.size,s,'all','Расположение деталей');
}
export async function makeView(host,c,adapter,{signal,onMove,virtual,dim,toast}){
  let renderer=null,state,controller,stopped=false;
  const destroy=()=>{stopped=true;controller?.abort();renderer?.dispose();renderer=null};
  signal.addEventListener('abort',destroy,{once:true});
  if(!signal.aborted){
    try{
      const {createRenderer}=c.kind==='cube'?await import('../puzzles/renderer.mjs'):await import('../puzzles/poly-renderer.mjs');
      if(!stopped&&!signal.aborted){
        const keyboardMap=adapter.puzzle?Object.fromEntries(adapter.puzzle.axes.map(a=>['Key'+a.id,a.id])):undefined;
        renderer=createRenderer(host,{size:c.size,puzzle:adapter.puzzle,orbitOnly:!virtual,
          mobile:!!globalThis.RG2Platform||!!globalThis.matchMedia?.('(pointer:coarse)').matches,
          getMoveOptions:()=>({width:c.kind==='pyramid'&&c.size>2?2:1,depth:1}),keyboardMap,
          onMove:move=>{if(virtual)onMove?.(adapter.format(move))}});
      }
    }catch{host.replaceChildren();toast?.('Показана схема. Для проверки можно ввести ходы.')}
  }
  function show(s,mask=dim){
    if(stopped)return;
    state=s;
    if(renderer)renderer.setState(mask?focused(c,state):state);
    else host.innerHTML=picture(c,adapter,s,'three','',mask);
  }
  async function animate(moves,changed,millis=270){
    controller?.abort();
    const ac=controller=new AbortController();
    try{
      for(const move of moves){
        if(ac.signal.aborted||stopped)return;
        if(renderer)await renderer.playMove(move,{signal:ac.signal,duration:millis});
        else await new Promise(resolve=>setTimeout(resolve,millis));
        if(ac.signal.aborted||stopped)return;
        show(adapter.apply(state,move),false);changed?.(move);
      }
    }catch(error){if(!ac.signal.aborted&&!stopped)throw error}
  }
  return {show,animate,stop(){controller?.abort()},home(){renderer?.resetCamera()},focus(){renderer?.canvas?.focus({preventScroll:true})},get state(){return state}};
}
