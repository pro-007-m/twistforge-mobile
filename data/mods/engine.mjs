// X right, Y up, Z front. Each physical piece carries a proper rotation from
// its home frame. Indices 0..23 are exact signed permutations; no drift.
export const ids=['MIRROR','AXIS','PYRAMORPHIX','SUDOKU','GHOST','CUB_3X3X2','PENROSE','TW_CUBE','WINDMILL','BRICK','FISHER','PRISMA','CYLINDER','GEAR'];
export const domino='CUB_3X3X2',faces='URFDLB';
export const vec={U:[0,1,0],R:[1,0,0],F:[0,0,1],D:[0,-1,0],L:[-1,0,0],B:[0,0,-1]};
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
export const add=(a,b)=>a.map((x,i)=>x+b[i]),mul=(a,n)=>a.map(x=>x*n);
export const unit=a=>mul(a,1/Math.hypot(...a));
export function rotate(v,a,t){
  const c=Math.cos(t),s=Math.sin(t);
  return add(add(mul(v,c),mul(cross(a,v),s)),mul(a,dot(a,v)*(1-c)));
}
export const basis=[];
for(const u of [vec.R,vec.U,vec.F,vec.L,vec.D,vec.B])for(const v of Object.values(vec))
  if(!dot(u,v))basis.push([u,v,cross(u,v)]);
export const map=(k,[x,y,z])=>{
  const [a,b,c]=basis[k%24];return [a[0]*x+b[0]*y+c[0]*z,a[1]*x+b[1]*y+c[1]*z,a[2]*x+b[2]*y+c[2]*z];
};
const index=matrix=>basis.findIndex(m=>m.every((x,i)=>dot(x,matrix[i])>.9999));
export const compose=basis.map((_,k)=>basis.map(m=>index(m.map(v=>map(k,v)))));
export const undo=compose.map(row=>row.indexOf(0));
export const turn=(f,n)=>index(basis[0].map(v=>rotate(v,vec[f],-Math.PI*n/2)));
export const face=v=>[...faces].find(f=>dot(v,vec[f])===1);
const home=[];
for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++)if(x||y||z)home.push([x,y,z]);
const flat=home.filter(h=>h[1]);
export const slots=id=>id===domino?flat:home;
export function solved(id){
  if(!ids.includes(id))throw Error('Выберите модификацию.');
  return {id,p:slots(id).map(()=>0)};
}
const keys=Object.fromEntries(ids.map(id=>[id,[...faces].flatMap(f=>id==='GEAR'?[f,f+"'"]:id===domino&&!('UD'.includes(f))?[f+'2']:[f,f+"'",f+'2'])]));
export const moves=id=>keys[id];
export function parse(id,input){
  const s=(Array.isArray(input)?input.join(' '):String(input??'')).trim().replace(/[’′`]/g,"'").toUpperCase();
  if(!s)return [];
  if(s.length>3200)throw Error('Слишком длинная запись.');
  return s.split(/\s+/).map(t=>{
    if(!keys[id]?.includes(t))throw Error('Недопустимый ход «'+t.slice(0,15)+'». '+(id===domino?'Боковые грани поворачиваются на 180°: R2, F2, L2, B2.':id==='GEAR'?'Одна буква означает 180°. Для полного оборота повторите её.':'Разделяйте ходы пробелами. Пример: R U2 F\'.'));
    return t;
  });
}
export const invert=t=>t.endsWith('2')?t:t.endsWith("'")?t[0]:t+"'";
export const inverse=(id,ts)=>parse(id,ts).reverse().map(invert);
export const axis=(id,t)=>vec[t[0]];
export const movesSlot=(id,t,i)=>i>=0&&dot(slots(id)[i],vec[t[0]])>0;
const names={R:'правая',L:'левая',F:'передняя',B:'задняя',U:'верхняя',D:'нижняя'};
export const describe=(id,t)=>names[t[0]]+' грань · '+(t.endsWith('2')?'180°':(id==='GEAR'?'180°':'90°')+(t.endsWith("'")?' против часовой':' по часовой'));
export function scramble(id,n=id==='GEAR'?12:id===domino?15:20){
  const out=[];while(out.length<n){
    const t=keys[id][Math.floor(Math.random()*keys[id].length)];
    if(t[0]!==out.at(-1)?.[0])out.push(t);
  }return out;
}
// Gear Cube: outer 180 degrees, equator 90, four edge gears 60.
// https://www.cs.brandeis.edu/~storer/JimPuzzles/RUBIK/GearCube/GearCube.pdf
export function angles(id,t,xyz){
  const layer=dot(vec[t[0]],xyz),sign=t.endsWith("'")?-1:1;
  if(id!=='GEAR')return [layer===1?(t.endsWith('2')?2:sign):0,0];
  return [sign*(layer+1),layer===0&&dot(xyz,xyz)===2?sign:0];
}
const tables=new Map();
export function transition(id,t){
  const key=(id==='GEAR'?'G':id===domino?'D':'C')+t;
  if(!tables.has(key)){
    const row=slots(id).map(h=>Uint8Array.from({length:id==='GEAR'?144:24},(_,code)=>{
      const [n,spin]=angles(id,t,map(code,h));
      return compose[turn(t[0],n)][code%24]+24*((Math.floor(code/24)+spin+6)%6);
    }));tables.set(key,row);
  }
  return tables.get(key);
}
export function move(state,t){
  const {id,p}=state,table=transition(id,t);
  return {id,p:p.map((k,i)=>table[i][k])};
}
export function apply(state,ts){
  for(const t of parse(state.id,ts))state=move(state,t);
  return state;
}
// Distinguish centre rotations only where a visible motif or cut requires it.
export function period(id,h){
  if(dot(h,h)!==1)return 4;
  if(['MIRROR','PRISMA',domino,'PENROSE'].includes(id))return 1;
  if(['FISHER','TW_CUBE','CYLINDER','WINDMILL','BRICK'].includes(id)&&h[1])return 1;
  if(id==='CYLINDER')return 2;
  return 4;
}
// Visual symmetries in a fixed grip. A flat single-colour edge may be
// flipped, or an entire ring may rotate, without changing the solved shell.
const penrose={U:0,F:0,R:1,B:1,D:2,L:2};
export function equivalent(id,h,k){
  if(k===0)return true;
  const type=dot(h,h),at=map(k,h),home=dot(h,at)===type;
  if(type===1){
    if(!home)return false;
    const n=period(id,h);return n===1||n===2&&compose[k][k]===0;
  }
  if(id==='CYLINDER')return h[1]?map(k,vec.U)[1]===1:Math.abs(map(k,vec.U)[1])===1;
  if(id==='FISHER'||id==='PRISMA')return home&&type===2&&!h[1];
  if(id==='PYRAMORPHIX'){
    if(type===3)return home&&h[0]*h[1]*h[2]===1;
    const n=h.map((x,j)=>x||h[(j+1)%3]*h[(j+2)%3]);
    return dot(n,map(k,n))===3;
  }
  if(id==='PENROSE'&&type===2){
    return [...faces].every(f=>dot(vec[f],h)!==1||penrose[face(map(k,vec[f]))]===penrose[f]);
  }
  return false;
}
export function isSolved({id,p}){
  const ref=id==='GEAR'?undo[p[0]%24]:0;
  return slots(id).every((h,i)=>{
    const code=p[i],k=compose[ref][code%24];
    if(id==='GEAR'&&dot(h,h)===2){
      const spin=Math.floor(code/24);
      if(!spin)return k===0;
      return spin===3&&dot(map(k,h),h)===2&&k!==0;
    }
    if(id==='GEAR')return !k||dot(h,h)===1&&dot(map(k,h),h)===1;
    return equivalent(id,h,k);
  });
}
export function facelets({id,p}){
  if(id===domino||id==='GEAR')throw Error('У этой модели особые ходы.');
  const out=Array(54);
  for(const [i,h] of slots(id).entries())for(const f of faces)if(dot(vec[f],h)===1){
    const k=p[i],q=map(k,h),dst=face(map(k,vec[f])),n=faces.indexOf(dst);
    const u=[q[0],-q[2],q[0],q[0],q[2],-q[0]][n],v=[q[2],-q[1],-q[1],-q[2],-q[1],-q[1]][n];
    out[n*9+4+3*v+u]=f;
  }
  return out.join('');
}
