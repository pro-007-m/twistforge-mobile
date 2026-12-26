import {applyAlg, SOLVED, isCross, isF2L, isOLL, isSolved, solvedSlots, restoreFrameSequence} from '../solver/core.mjs';
import {isCOLL} from '../lessons/coll.mjs';
import {preparation} from '../lessons/oll.mjs';
import {startingViews,checkPersonal,planKey} from '../lessons/personal.mjs';
import {storageKey} from '../lessons/practice.mjs';
import {checkGoal,checkPersonal as pocketPersonal,normalize} from '../pocket/engine.mjs';
import {invertAlg,formatAlg} from '../puzzles/core.mjs';
import {fits} from '../pyramid/cases.mjs';
import {checkFormula} from '../dodeca/state.mjs';

export const join=(...parts)=>parts.filter(Boolean).join(' ');
const ref=applyAlg(SOLVED,'x2');
const choiceID=o=>[o.grip||'',o.alg].join('|');
const pocketID=o=>JSON.stringify([o.grip||'',normalize(o.alg)]);
const choiceKey=c=>c.size===4?'four':c.size===5?'five':'nxn.'+c.size;
const object=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
const times=a=>Array.isArray(a)?a.filter(t=>Number.isFinite(t)&&t>0&&t<3600000):[];
const lessonKey=c=>c.kind==='dodecahedron'?'rg2.dodeca.v1':c.kind==='pyramid'?'twistforge.py.v1.'+c.size+'.'+c.lessonId+'.'+c.index:
  c.lesson?storageKey(c.lesson.number,c.family):c.record?'rg2.pocket.personal.v1.'+c.id:c.exercise?'twistforge.'+choiceKey(c)+'.study.'+c.id:null;

// Keep the course's exact formula / grip key. Never count a virtual run as a physical measurement.
export function study(c,adapter,store){
  const key=lessonKey(c);
  const read=()=>{
    if(!key)return {};
    const alt=c.lesson&&c.family==='OLL'?'twistforge.oll.v1.'+c.lesson.number:null;
    return object(JSON.parse(store.getItem(key)??(alt&&store.getItem(alt))??'{}'));
  };
  let data={},error=false;
  try{data=read()}catch{error=true}
  const options=c.options.map(o=>({...o}));
  const dd=c.size+'.'+c.id,pyPref='twistforge.training.pick.'+key;
  let preferred=c.family==='OLL'&&c.lesson?1:0;
  try{
    if(c.lesson&&data.personal){
      const p=checkPersonal(startingViews(preparation(c.lesson)),data.personal.raw,data.personal.rotation).plan;
      if(p)options.push({label:'Личный',alg:p.moves.join(' '),grip:p.source.rotation,id:planKey(p)});
    }else if(c.record&&data.mine){
      const p=pocketPersonal(c.record,data.mine.formula,data.mine.grip);
      options.push({label:'Личный',alg:p.formula,grip:p.grip,index:3});
    }else if(c.exercise&&data.personal){
      const {grip='',alg}=data.personal;
      if(c.checkCase(c.exercise,c.setup,join(grip,alg,formatAlg(invertAlg(grip,c.size),c.size))))
        options.push({label:'Личный',alg,grip});
    }else if(c.card&&data.custom&&fits(adapter.puzzle,c.card,data.custom.alg,data.custom.grip)){
      options.unshift({...data.custom,label:'Личный'});
    }else if(c.kind==='dodecahedron'&&data['own.'+dd]){
      const alg=checkFormula(c.size,c.setup,data['own.'+dd]);
      if(!options.find(o=>o.alg===alg))options.push({label:'Личный',alg});
    }
  }catch{/* Stale personal formula. The original course will offer correction. */}
  for(const [i,o] of options.entries()){
    if(c.lesson||c.record){
      o.id=o.id??(c.lesson?o.alg:pocketID(o));
      if(c.lesson?o.id===data.preferred:o.index===data.preferred)preferred=i;
      o.times=times(object(data.results)[o.id]?.times);
    }else if(c.kind==='dodecahedron'){
      o.id=o.alg;
      if(data['pick.'+dd]===o.alg)preferred=i;
      o.times=times(data['time.'+dd+'.'+o.alg]);
    }else{
      o.id=choiceID(o);
      if(c.exercise&&data.choice===i)preferred=i;
      if(c.card)try{if(JSON.parse(store.getItem(pyPref))?.choice===o.id)preferred=i}catch{}
      o.times=times(object(data.times)[o.id]);
    }
  }
  function update(i,ms){
    if(!key)return;
    const o=options[i],fresh=read(),choose=ms===undefined;
    if(!choose&&!(ms>=1&&ms<3600000))throw Error('Проверьте длительность замера.');
    let next;
    if(c.lesson||c.record){
      if(choose)fresh.preferred=c.lesson?o.id:o.index;
      fresh.results=object(fresh.results);
      if(!choose){
        const result=fresh.results[o.id]??={note:'',rating:0};
        next=result.times=[...times(result.times),ms];
      }
    }else if(c.kind==='dodecahedron'){
      const id='time.'+dd+'.'+o.id;
      if(choose)fresh['pick.'+dd]=o.id;
      else next=fresh[id]=[...times(fresh[id]),ms].slice(-50);
    }else{
      if(choose){
        if(c.card){store.setItem(pyPref,JSON.stringify({choice:o.id}));return;}
        fresh.choice=i;
      }else{
        fresh.times=object(fresh.times);
        next=fresh.times[o.id]=[...times(fresh.times[o.id]),ms].slice(-100);
      }
    }
    store.setItem(key,JSON.stringify(fresh));
    if(next)o.times=next;
  }
  return {options,preferred,update,linked:Boolean(key),error};
}

export function startState(c,adapter,grip=''){
  return adapter.parse(join(c.crossColor===0?'x2':'',c.setup,grip)).reduce(adapter.apply,adapter.solved());
}
export function check(c,adapter,raw,grip=''){
  const moves=adapter.parse(raw);
  if(!moves.length||moves.length>500)throw Error('Введите от 1 до 500 ходов.');
  const alg=moves.map(adapter.format).join(' ');
  let ok=false;
  if(c.kind==='pyramid'){
    ok=fits(adapter.puzzle,c.card,alg,grip);
  }else if(c.exercise){
    ok=c.checkCase(c.exercise,c.setup,join(grip,alg,formatAlg(invertAlg(grip,c.size),c.size)));
  }else{
    const end=moves.reduce(adapter.apply,startState(c,adapter,grip));
    if(c.kind==='dodecahedron')ok=adapter.isSolved(end);
    else if(c.size===2)ok=checkGoal(end,c.record.goal);
    else{
      const state=applyAlg(end,restoreFrameSequence(end,ref));
      ok=({CROSS:isCross,PLUS:s=>isCross(s)&&solvedSlots(s).length>0,FOUR:isF2L,F2L:isF2L,
        OLL:isOLL,SLOT:isOLL,COLL:isCOLL,PLL:isSolved,LL:isSolved})[c.family](state);
    }
  }
  const htm=moves.filter(m=>m.layers?.length!==c.size).length;
  return {ok,alg,htm,comparable:!!c.minimum&&/^[URFDLB2' ]+$/.test(alg)};
}

export function weightedPick(pool,history,last,now=Date.now(),random=Math.random){
  const stats=new Map();
  for(const h of history){
    const id=h.caseId||h.detail;
    if(!id)continue;
    const t=stats.get(id)||{n:0,wrong:0,ms:0,last:0};
    t.n++;t.wrong+=h.correct===false?1:0;t.ms+=Number(h.ms)||0;t.last=Number(h.at)||0;
    stats.set(id,t);
  }
  const list=pool.length===1?pool:pool.filter(c=>c.id!==last);
  const weights=list.map(c=>{
    const t=stats.get(c.id);
    return !t?3:1+5*t.wrong/t.n+Math.min(2,t.ms/t.n/5000)+Math.min(2,Math.max(0,now-t.last)/86400000/7);
  });
  let n=random()*weights.reduce((a,b)=>a+b,0);
  return list.find((_,i)=>(n-=weights[i])<0)||list[0];
}
