// Slots remain in the observer's frame (right, up, front). No turn history.
import {vec,faces,map,turn,dot,cross,mul,face} from '../mods/engine.mjs';
export const ids=['SQUARE','SQ_STAR','CUBOID_2X2X3','PENTACLE'];
export const [sq,star,box,pent]=ids,ring=id=>id===sq||id===star;
export const mod=(a,n)=>(a%n+n)%n,seq=n=>Array.from({length:n},(_,i)=>i);
export const unitCount=id=>id===sq?12:6;
const fNames=['верх','право','перед','низ','лево','зад'];
export const basis=f=>{
  const n=vec[f],y=f==='U'?vec.B:f==='D'?vec.F:vec.U;
  return {x:cross(y,n),y,n};
};
export const slots=[];
for(const y of [1,-1,0])for(const [x,z] of [[1,1],[-1,1],[-1,-1],[1,-1]]){
  const pos=[x,y,z];
  for(const f of faces)if(dot(pos,vec[f])===1)slots.push({pos,f});
}
export const cap=(f,n)=>{
  const {x,y}=basis(f);
  return mod(Math.round(Math.atan2(dot(x,n),dot(y,n))*5/(2*Math.PI)),5);
};
const ord=t=>t.endsWith("'")?-1:t.endsWith('2')?2:1;
export const amount=t=>t.endsWith("2'")?-2:ord(t);
export const disk=t=>/^[urfdlb]/.test(t);
const mainMoves=[...faces].flatMap(f=>[f,f+"'",f+'2']);
const diskMoves=[...faces.toLowerCase()].flatMap(f=>[f,f+"'",f+'2',f+"2'"]);
const boxMoves=['U',"U'",'U2','D',"D'",'D2','R2','F2','L2','B2','E',"E'",'E2'];
export const moves=id=>id===pent?[...mainMoves,...diskMoves.filter(t=>t.length===1||t[1]==="'")]:id===box?boxMoves:['(1,0)','(-1,0)','(0,1)','(0,-1)','/',...(id===sq?['(3,0)','(-3,0)','(0,3)','(0,-3)']:['(3,0)','(0,3)'])];
export const pair=t=>t.slice(1,-1).split(',').map(Number);
export const format=(a,b)=>'('+a+','+b+')';
export function parse(id,raw){
  if(Array.isArray(raw))raw=raw.join(' ');
  let s=String(raw??'').replace(/[’′]/g,"'").replace(/−/g,'-').trim();
  const out=[],n=unitCount(id);
  while(s){
    const hit=ring(id)?s.match(/^(?:\/|\(\s*([+-]?\d+)\s*,\s*([+-]?\d+)\s*\))/):s.match(/^[URFDLBEurfdlb](?:2'?|')?/);
    if(!hit)throw Error('Не удалось прочитать ход '+(out.length+1)+' около «'+s.slice(0,12)+'». '+(ring(id)?'Пример записи (1,0) /':'Проверьте обозначения.'));
    let t=hit[0];
    if(ring(id)&&t!=='/'){
      const a=+hit[1],b=+hit[2];
      if([a,b].some(v=>Math.abs(v)>n/2))throw Error('Предел поворота слоя ±'+n/2+'.');
      t=format(a,b);
    }else if(!ring(id)){
      if(!disk(t))t=t.replace(/2'$/,'2');
      if(!(id===pent?[...mainMoves,...diskMoves]:boxMoves).includes(t))throw Error('Недопустимый ход «'+t+'». '+(id===box?'Боковые грани поворачиваются только на 180°.':'Проверьте обозначение диска.'));
    }
    out.push(t);s=s.slice(hit[0].length).trimStart();
  }
  return out;
}
export function inverse(id,raw){
  return parse(id,raw).reverse().map(t=>t==='/'?t:ring(id)?format(...pair(t).map(x=>-x)):t.endsWith("'")?t.slice(0,-1):t.endsWith('2')&&!disk(t)?t:t+"'");
}
export function solved(id){
  if(!ids.includes(id))throw Error('Неизвестная модель.');
  const p=seq(id===sq?26:id===star?14:id===box?32:84);
  if(id===sq)for(let i=2;i<24;i+=3)p[i]=i-1;
  return {id,p};
}
export function obstruction({id,p}){
  if(id!==sq)return '';
  for(const b of [0,12])for(const j of [0,6])if(p[b+j]===p[b+mod(j-1,12)])return b?'нижнего':'верхнего';
  return '';
}
export function legal(s,t){return t!=='/'||!obstruction(s);}
const tables=new Map();
export function permutation(id,t){
  const key=id+':'+t;
  if(tables.has(key))return tables.get(key);
  const a=seq(solved(id).p.length);
  if(ring(id)){
    const n=unitCount(id);
    if(t==='/'){
      for(let j=0;j<n/2;j++){
        const k=n+n/2-1-j;a[k]=j;a[j]=k;
      }
      a[2*n]=2*n+1;a[2*n+1]=2*n;
    }else{
      const [u,d]=pair(t);
      for(let j=0;j<n;j++){a[j]=mod(j-u,n);a[j+n]=n+mod(j+d,n);}
    }
  }else if(disk(t)){
    const base=24+faces.indexOf(t[0].toUpperCase())*10;
    for(const s of [base,base+5])for(let i=0;i<5;i++)a[s+i]=s+mod(i+amount(t),5);
  }else{
    const f=t[0],slice=f==='E',axis=vec[slice?'D':f],k=turn(slice?'D':f,amount(t));
    slots.slice(0,id===box?32:24).forEach(({pos,f},i)=>{
      if(dot(pos,axis)!==(slice?0:1))return;
      const to=map(k,pos),nf=face(map(k,vec[f]));
      a[i]=slots.findIndex(s=>s.f===nf&&s.pos.every((v,j)=>v===to[j]));
    });
    if(id===pent)for(const side of faces)if(!dot(vec[side],axis)){
      const dest=face(map(k,vec[side]));
      for(const delta of [0,1,-1]){
        const index=g=>24+faces.indexOf(g)*10+(delta?5:0)+mod(cap(g,axis)+(delta<0?-1:0),5);
        a[index(side)]=index(dest);
      }
    }
  }
  tables.set(key,a);return a;
}
export function apply(state,raw){
  const {id}=state,ts=typeof raw==='string'?parse(id,raw):raw;
  let p=state.p;
  for(let i=0;i<ts.length;i++){
    const t=ts[i],blocked=t==='/'&&obstruction({id,p});
    if(blocked)throw Error('Ход '+(i+1)+' (/). Разрез пересекает угол '+blocked+' слоя. Поверните этот слой до свободной границы.');
    const a=permutation(id,t),q=Array(p.length);
    for(let j=0;j<p.length;j++)q[a[j]]=p[j];
    p=q;
  }
  return {...state,p};
}
export function isSolved({id,p,mono}){
  if(id===pent)return p.every((v,i)=>i<24?v===i:Math.floor((v-24)/10)===Math.floor((i-24)/10));
  if(id===star&&mono)return p[12]===12&&p.slice(0,6).every((v,i)=>v<6&&v+6===p[i+6]);
  if(id===star)return p[12]===12&&p.slice(0,12).every((v,i)=>v===6*Math.floor(i/6)+mod(i+p[0],6));
  if(id===box)return [...faces].every(f=>{
    const same=slots.flatMap((s,i)=>s.f===f?[slots[p[i]].f]:[]);
    return same.every(c=>c===same[0]);
  });
  const home=solved(id).p;
  return p.every((v,i)=>v===home[i]);
}
export function describe(id,t){
  if(t==='/')return 'Правая половина на 180° вокруг горизонтальной оси';
  if(ring(id))return pair(t).map((v,i)=>!v?'':(i?'Низ':'Верх')+' на '+Math.abs(v)*360/unitCount(id)+'° '+(v>0?'по':'против')+' часовой стрелки').filter(Boolean).join(', ')||'Без поворота';
  const n=amount(t);
  return (t[0]==='E'?'Средний слой со стороны D':(disk(t)?'Диск · ':'Грань · ')+fNames[faces.indexOf(t[0].toUpperCase())])+' на '+Math.abs(n)*(disk(t)?72:90)+'° '+(n>0?'по':'против')+' часовой стрелки';
}
export const axis=(id,t)=>ring(id)?t==='/'?id===sq?[Math.cos(Math.PI/12),0,Math.sin(Math.PI/12)]:vec.R:pair(t)[0]?vec.U:vec.D:vec[t[0]==='E'?'D':t[0].toUpperCase()];
export const movesSlot=(id,t,i)=>ring(id)&&i>=2*unitCount(id)?t==='/'&&i===2*unitCount(id):id===pent&&i>=84?i<90&&disk(t)&&i===84+faces.indexOf(t[0].toUpperCase()):permutation(id,t)[i]!==i;
export const gestureMoves=id=>ring(id)?['(1,0)','(0,1)','/']:moves(id);
export const reverseToken=(id,t)=>inverse(id,[t])[0];
export const keyboard=(id,k,e)=>ring(id)?(e.code==='Slash'||e.code==='NumpadDivide'||e.key==='/')?'/':['U','D'].includes(k)?format(...['U','D'].map(f=>k===f?(e.shiftKey?3:1)*(e.ctrlKey?-1:1):0)):null:null;
export function scramble(id,length=id===sq?11:id===star?8:id===box?16:22,rand=Math.random){
  const pick=a=>a[Math.floor(rand()*a.length)];
  let s=solved(id),out=[];
  for(let i=0;i<length;i++){
    if(ring(id)){
      const n=unitCount(id),choices=[];
      for(let a=1-n/2;a<=n/2;a++)for(let b=1-n/2;b<=n/2;b++){
        if(!a&&!b)continue;
        const t=format(a,b);
        if(legal(apply(s,[t]),'/'))choices.push(t);
      }
      const t=pick(choices);out.push(t,'/');s=apply(s,[t,'/']);
    }else{
      const options=id===pent?(i%2?diskMoves:mainMoves):boxMoves;
      const t=pick(options.filter(t=>t[0]!==out.at(-1)?.[0]));out.push(t);s=apply(s,[t]);
    }
  }
  if(isSolved(s))out.push(ring(id)?'(1,0)':'U');
  return out;
}
