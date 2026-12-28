// Meet in the middle on exact sticker arrays. This runs only inside the constructor
// worker. Two layers from each side keep the working set bounded on mobile.
import {applyMove,normalizeMove,solvedState,formatAlg,invertAlg} from '../puzzles/core.mjs';

function alphabet(n){
  const moves=[];
  for(const axis of ['x','y','z']){
    const ranges=new Set(['0:'+(n-1)]);
    for(let i=0;i<n;i++)ranges.add(i+':'+i);
    for(let w=2;w<=n/2;w++){
      ranges.add('0:'+(w-1));ranges.add((n-w)+':'+(n-1));
    }
    if(n>=4)ranges.add('1:'+(n-2));
    for(const range of ranges){
      const [lo,hi]=range.split(':').map(Number);
      const layers=Array.from({length:hi-lo+1},(_,i)=>lo+i);
      for(const turns of [-1,1,2])moves.push(normalizeMove({axis,layers,turns},n));
    }
  }
  return moves;
}

const key=s=>String.fromCharCode(...s);
function* paths(s,n,moves,depth){
  for(const a of moves){
    const first=applyMove(s,n,a);
    if(depth===1){yield [first,[a]];continue;}
    for(const b of moves){
      // A repeated layer cancels or combines into a single turn.
      if(a.axis===b.axis&&a.layers[0]===b.layers[0]&&a.layers.length===b.layers.length)continue;
      yield [applyMove(first,n,b),[a,b]];
    }
  }
}

function search(state,n){
  const moves=alphabet(n),goal=key(state),start=solvedState(n);
  const known=new Map();
  for(const d of [1,2])for(const [next,path] of paths(start,n,moves,d)){
    const k=key(next);
    if(k===goal)return path;
    if(!known.has(k))known.set(k,path);
  }
  for(const d of [1,2])for(const [next,path] of paths(state,n,moves,d)){
    const prefix=known.get(key(next));
    if(prefix)return prefix.concat(invertAlg(path,n));
  }
  return null;
}

export function shortFormula(target,n){
  if(n<=7){
    const found=search(target,n);
    return found?formatAlg(found,n):null;
  }
  // Sample an equivalent 5×5 only if all cells in each inner band match.
  // Moves on its middle slice expand to the full central band. The caller
  // verifies the lifted moves on every sticker of the original size.
  const compact=new Uint32Array(150).fill(6);
  const slot=i=>i<2?i:i>=n-2?i-n+5:2;
  for(let i=0;i<target.length;i++){
    const p=Math.floor(i/(n*n))*25+slot(Math.floor(i/n)%n)*5+slot(i%n);
    if(compact[p]!==6&&compact[p]!==target[i])return null;
    compact[p]=target[i];
  }
  const found=search(compact,5);
  if(!found)return null;
  return formatAlg(found.map(({axis,turns,layers})=>({
    axis,turns,layers:layers.flatMap(i=>i<2?[i]:i>2?[i+n-5]:Array.from({length:n-4},(_,j)=>j+2))
  })),n);
}
