// The standard Pyraminx core is an even permutation of six edges, with
// even flip parity, and four independent ternary axial orientations.
// The free tips are handled separately. All axes and movement signs are
// obtained from poly-core so the solver never needs its own face layout.
export const labels=['U','L','R','B'], turns=labels.flatMap(x=>[x,x+"'"]);
export const powers=[1,3,9,27];
export const trit=(c,a)=>Math.floor(c/powers[a])%3;
export const slot=(packed,i)=>(packed>>>(4*i))&15;
export const bits=Array.from({length:64},(_,i)=>i.toString(2).split('1').length-1);
export const edgeCount=11520, stateCount=edgeCount*81;
const axes=[0,1,2,3], steps=[0,1,2,3,4,5,6,7];
function ensure(ok,message){if(!ok)throw new Error(message);}
function geometry(p){
  const tips=axes.map(()=>[]),centers=axes.map(()=>[]),edges=[];
  for(const a of axes)for(const b of axes)if(a<b)edges.push({axes:[a,b],indices:[],faces:[]});
  for(const f of p.facelets){
    const layers=labels.map(l=>p.layerFor(l,f.index));
    const a=layers.indexOf(0), pair=axes.filter(x=>layers[x]===1);
    if(a>=0)tips[a].push(f.index);
    else if(pair.length===1)centers[pair[0]].push(f.index);
    else edges.find(e=>e.axes.every(x=>pair.includes(x))).indices.push(f.index);
  }
  const top=axes.map(a=>edges.reduce((mask,e,i)=>mask+(e.axes.includes(a)?1<<i:0),0));
  const bottom=top.map(mask=>63^mask);
  const pieceOf=[];
  edges.forEach(({indices,faces},i)=>indices.forEach((f,j)=>{
    pieceOf[f]=i*2+j;
    faces.push(p.facelets[f].faceIndex);
  }));
  const actionFor=t=>{
    const permutation=p.getPermutation(t);
    return edges.map(e=>pieceOf[permutation[e.indices[0]]]);
  };
  const action=turns.map(actionFor),rotation=pack(actionFor('Uv'));
  const axial=(indices,a)=>{
    const dest=p.getPermutation(labels[a]);
    return [indices[0],dest[indices[0]],dest[dest[indices[0]]]];
  };
  return {tips:tips.map(axial),centers:centers.map(axial),edges,action,rotation,top,bottom};
}
const pack=action=>action.reduce((p,k,i)=>p|(k<<(4*i)),0);
const identity=0xa86420; // low to high nibbles: 2 * home slot + flip.
export function compose(left,right){
  let out=0;
  for(let i=0;i<6;i++){
    const source=slot(right,i);
    out|=(slot(left,source>>1)^(source&1))<<(4*i);
  }
  return out;
}
function transitions(g){
  const packs=new Uint32Array(edgeCount),rank=new Map([[identity,0]]),fixed=new Uint8Array(edgeCount),flipped=new Uint8Array(edgeCount);
  const actions=g.action.map(pack);
  const edges=new Uint16Array(edgeCount*8),centers=new Uint8Array(81*8);
  packs[0]=identity;
  for(let i=0;i<rank.size;i++){
    const packed=packs[i];
    for(let j=0;j<6;j++){
      const target=slot(packed,j);
      if(target===2*j)fixed[i]|=1<<j;
      if(target===2*j+1)flipped[i]|=1<<j;
    }
    for(const m of steps){
      const next=compose(packed,actions[m]);
      let n=rank.get(next);
      if(n===undefined){n=rank.size;rank.set(next,n);packs[n]=next;}
      edges[i*8+m]=n;
    }
  }
  ensure(rank.size===edgeCount,'Не удалось построить таблицу рёбер.');
  for(let i=0;i<81;i++)for(const m of steps){
    const axis=m>>1,old=trit(i,axis);
    centers[i*8+m]=i+(((old+1+(m&1))%3)-old)*powers[axis];
  }
  function next(id,m){const c=id%81;return edges[(id-c)/81*8+m]*81+centers[c*8+m];}
  return {packs,rank,fixed,flipped,edges,centers,next};
}
let cached;
export function tables(p){
  ensure(p?.kind==='pyramid'&&p.order===3,'Требуется классическая пирамидка 3×3.');
  if(!cached){
    const g=geometry(p);
    cached={g,...transitions(g)};
  }
  return cached;
}
export function distances(t){
  if(t.dist)return t.dist;
  const dist=new Uint8Array(stateCount).fill(255),queue=new Int32Array(stateCount);
  dist[0]=0;
  let length=1;
  for(let head=0;head<length;head++){
    const id=queue[head],d=dist[id]+1;
    const c=id%81,e=(id-c)/81*8;
    for(let m=0;m<8;m++){
      const n=t.edges[e+m]*81+t.centers[c*8+m];
      if(dist[n]===255){queue[length++]=n;dist[n]=d;}
    }
  }
  ensure(length===stateCount,'Не удалось построить таблицу решений.');
  t.dist=dist;
  return dist;
}
export function decode(p,state){
  const t=tables(p),{tips,centers,edges}=t.g;
  const counts=[0,0,0,0];
  ensure(state?.length===36,'Раскрасьте все 36 наклеек.');
  for(const x of state){
    ensure(Number.isInteger(x)&&x>=0&&x<4,'Раскрасьте все 36 наклеек.');
    counts[x]++;
  }
  ensure(counts.every(n=>n===9),'Проверьте раскраску. У каждого цвета должно быть девять наклеек.');
  const colors=centers.map((group,a)=>{
    const used=new Set(group.map(i=>state[i]));
    ensure(used.size===3,'У центра '+labels[a]+' должны быть три разных цвета.');
    return axes.find(x=>!used.has(x));
  });
  const goal=Uint32Array.from(p.facelets,f=>colors[f.faceIndex]);
  ensure(new Set(colors).size===4&&p.isSolved(goal),'Цвета осевых элементов не образуют допустимую схему. Проверьте ориентацию граней.');
  function orientation(group,title){
    const delta=axes.slice(0,3).find(shift=>group.every((f,i)=>state[f]===goal[group[(i+shift)%3]]));
    ensure(delta!==undefined,'Неверный порядок цветов. Проверьте '+title+'.');
    return delta;
  }
  let c=0;
  const tipMoves=[];
  for(const a of axes){
    const digit=orientation(centers[a],'осевой элемент '+labels[a]);
    const diff=(digit-orientation(tips[a],'кончик '+labels[a])+3)%3;
    if(diff)tipMoves.push(labels[a].toLowerCase()+(diff===2?"'":""));
    c+=digit*powers[a];
  }
  let packed=0,seen=0,flip=0;
  for(let i=0;i<6;i++){
    const [f0,f1]=edges[i].indices;
    const source=edges.findIndex(({indices:[a,b]})=>(goal[a]===state[f0]&&goal[b]===state[f1])||(goal[a]===state[f1]&&goal[b]===state[f0]));
    ensure(source>=0,'На каждом ребре должно быть два разных цвета.');
    ensure(!(seen&(1<<source)),'Два ребра имеют одинаковую пару цветов. Проверьте ребро '+edges[i].axes.map(a=>labels[a]).join('')+'.');
    seen|=1<<source;
    const rev=+(goal[edges[source].indices[0]]!==state[f0]);
    flip^=rev;
    packed|=(source*2+rev)<<(4*i);
  }
  ensure(!flip,'Перевёрнуто нечётное число рёбер. Сверьте обе наклейки каждого ребра.');
  const edge=t.rank.get(packed);
  ensure(edge!==undefined,'Два ребра поменяны местами. Такая перестановка невозможна без разборки.');
  return {id:edge*81+c,tipMoves,colors,goal};
}
