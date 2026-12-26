// Training exercises come from the same setups as the lesson players.
import {preparation,lessonPlans,recognition} from '../lessons/oll.mjs';
import {startingViews} from '../lessons/personal.mjs';
import {applyAlg, SOLVED, invertAlg, isCross, solvedSlots} from '../solver/core.mjs';
import {generateScramble} from '../puzzles/scramble.mjs';
import {puzzleAdapter,normalizeSpec} from '../puzzles/model.mjs';
const mainGrip='Жёлтый сверху, синий спереди, красный справа.';
const bigGrip='Белый сверху, зелёный спереди, красный справа.';
const cache=new Map();
async function load(path){
  if(!cache.has(path))cache.set(path,fetch(new URL('../'+path+'.json',import.meta.url)).then(r=>{
    if(!r.ok)throw Error('Не удалось открыть упражнения.');
    return r.json();
  }).catch(e=>{cache.delete(path);throw e;}));
  return cache.get(path);
}
const groups={
  small:{OLL:'OLL',PLL:'PLL',ORTEGA:'Ortega · OLL',PBL:'Ortega · PBL',CLL:'CLL',EG1:'EG-1',EG2:'EG-2'},
  normal:{PLL:'PLL',OLL:'OLL',F2L:'F2L',COLL:'COLL',CROSS:'Крест',PLUS:'Крест + 1 пара',FOUR:'Все пары F2L',SLOT:'Последняя пара + OLL',LL:'Последний слой'},
  large:{centers:'Центры',edges:'Рёбра',parity:'Последние рёбра и паритет',yau:'Яу',hoya:'Hoya'},
  tetra:{L4E:'L4E',L3E:'L3E',KEYHOLE:'Keyhole · финиш',INSERT:'Вставки'},
  mini:{TIPS:'Кончики'},
  master:{WINGS:'Крылья',CENTERS:'Центры',TRIPLES:'Тройки рёбер'},
  poly:{METHOD:'Сборка по этапам',SPEED:'Ускорения',BASIC:'Начальные приёмы'}
};
export function families(kind='cube',size=3){
  size=Number(size);
  const family=kind==='pyramid'?(size===2?groups.mini:size===3?groups.tetra:size===4?groups.master:{WINGS:'Крылья',CENTERS:'Центры'}):
    kind==='dodecahedron'?groups.poly:size===2?groups.small:size===3?groups.normal:groups.large;
  return Object.entries(family).map(([id,label])=>({id,label}));
}
const joined=(...parts)=>parts.filter(Boolean).join(' ');
const reverse=s=>invertAlg(s).join(' ');
export const stageGroups=['CROSS','PLUS','FOUR','SLOT','LL'];
async function stages(family,count){
  const out=[], {searchCross}=family==='CROSS'?await import('../solver/search.mjs'):{};
  const home=applyAlg(SOLVED,'x2');
  const triggers=["R U R'","L' U' L","R' U2 R","L U L'"];
  const olls=await load('lessons/oll'),plls=await load('lessons/pll');
  for(let i=0;i<count;i++){
    const oll=olls[(Math.floor(Math.random()*olls.length)+i)%olls.length];
    const pll=plls[Math.floor(Math.random()*plls.length)];
    let setup,formula,minimum,lessonId,hint,label;
    if(family==='CROSS'){
      label='Крест';lessonId='CROSS-0';
      do{
        setup=generateScramble(3,{length:20,inner:false,wide:false}).map(m=>m.token).join(' ');
        const {candidates}=searchCross(applyAlg(home,setup),{maxCandidates:1,extraDepth:0});
        minimum=candidates[0]?.optimalHTM;formula=candidates[0]?.moves.join(' ');
      }while(!formula||!minimum);
      hint='Совместите белые рёбра с боковыми центрами. Для сравнения с минимумом используйте только внешние грани.';
    }else if(family==='PLUS'){
      label='Крест + одна пара';lessonId='CROSS-1';
      const cross=generateScramble(3,{length:6,inner:false,wide:false}).map(m=>m.token).join(' ');
      setup=joined(...triggers,cross);
      if(isCross(applyAlg(home,setup)))setup+=' F';
      formula=reverse(setup);hint='Вставьте любую пару и сохраните белый крест.';
    }else if(family==='FOUR'){
      label='Четыре пары F2L';lessonId='F2L-CASE-1';
      // Each trigger disturbs just one occupied slot.
      const k=Math.floor(Math.random()*4);
      setup=triggers.slice(k).concat(triggers.slice(0,k)).map(t=>t.replace(/U[2']?/,['U','U2',"U'"][Math.floor(Math.random()*3)])).join(' ');
      formula=reverse(setup);hint='Соберите все четыре пары. Белый крест уже готов.';
    }else if(family==='SLOT'){
      label='Последняя пара и OLL';lessonId=oll.id;
      setup=joined(preparation(oll).moves.join(' '),triggers[i%4]);
      formula=joined(reverse(triggers[i%4]),oll.choices[0].formula);
      hint='Вставьте последнюю пару. Разверните жёлтые наклейки наверх.';
    }else {
      label='Последний слой';lessonId=oll.id;
      const moves=oll.choices[0].formula;
      formula=joined(moves,pll.choices[0].formula);setup=reverse(formula);
      hint='Закончите OLL и PLL. Учитывайте финальный доворот U.';
    }
    out.push({id:family+'-'+i, label:label+' · '+(i+1),setup,lessonId,minimum,hint,options:[{alg:formula,label:minimum?'Кратчайший':'Пример'}]});
  }
  return out;
}
async function normal(family){
  const src=await load('lessons/'+family.toLowerCase());
  return src.map(raw=>{
    const lesson={...raw,family}, prep=preparation(lesson), plans=lessonPlans(lesson,prep);
    const pattern=family==='OLL'?lesson.pattern:startingViews(prep)[0].pattern;
    const label=raw.code??family+' '+raw.number, id=raw.id??'F2L-CASE-'+raw.number;
    return {id,label,lessonId:id,lesson,pattern,setup:prep.moves.join(' '),hint:recognition({...lesson,pattern}),
      options:plans.map(plan=>({alg:plan.moves.join(' '),label:plan.title,role:plan.key}))};
  });
}
async function pocket(family){
  const advanced=['CLL','EG1','EG2'].includes(family);
  const prefix=({OLL:'P2_LBL_OLL',PLL:'P2_LBL_PLL',ORTEGA:'P2_ORT_OLL',PBL:'P2_PBL'})[family];
  const src=await load('pocket/'+(advanced?'advanced':'basics'));
  return src.filter(r=>advanced?r.group===family:r.id.startsWith(prefix+'-')).map(record=>{
    const options=record.algorithms.map((alg,index)=>({alg,index,label:['Быстрый','Удобный','Баланс'][index]||'Вариант '+(index+1)}));
    if(record.basic&&!record.algorithms.includes(record.basic))options.push({alg:record.basic,index:4,label:'Базовый'});
    return {id:record.id,lessonId:record.id,label:record.title,setup:record.setup,record,hint:record.hint,options};
  });
}
async function large(size,family){
  const kit=size===4?await import('../four/cases.mjs'):size===5?await import('../five/cases.mjs'):(await import('../nxn/cases.mjs')).makeCases(size);
  return kit.lessons.filter(r=>r.group===family).flatMap(r=>r.cases.map((exercise,k)=>{
    const label=r.cases.length>1?r.title+' · '+exercise.title:r.title;
    return {id:r.id+'-'+k,lessonId:r.id,index:k,label,hint:exercise.recognize||r.summary,setup:kit.caseSetup(exercise),exercise,checkCase:kit.checkCase,
      options:exercise.algorithms.map((alg,i)=>({alg,label:['Быстрый','Удобный','Баланс'][i]||'Вариант '+(i+1)}))};
  }));
}
async function pyramid(size,family){
  const {puzzle:p}=await puzzleAdapter({kind:'pyramid',size});
  const {cards,ranked}=await import('../pyramid/cases.mjs');
  const topics={TIPS:['PY_MINI-0','PY_MINI-1'],INSERT:['PYRAMINX-2'],L3E:['PYRAMINX-3'],KEYHOLE:['KEYHOLE-4'],
    L4E:Array.from({length:35},(_,i)=>'PY_L4E-'+i),TRIPLES:['PYRAMINX_4X4-2'],WINGS:[size===4?'PYRAMINX_4X4-4':'PY_BIG-1'],CENTERS:[size===4?'PYRAMINX_4X4-6':'PY_BIG-2']};
  const {phases}=await load('catalog');
  const entries=new Map(phases.filter(t=>topics[family].some(id=>id.startsWith(t.id+'-'))).flatMap(t=>t.items.map(i=>[i.id,i])));
  return topics[family].flatMap(id=>cards(p,entries.get(id)).map((card,index)=>({
    id:id+'-'+index,lessonId:id,index,label:card.title,setup:card.setup,hint:card.hint||entries.get(id).summary,card,
    options:ranked(p,card).map(({alg,label})=>({alg,label})),
  })));
}
async function dodeca(size,family){
  const {lessonsFor}=await import('../dodeca/lessons.mjs');
  const {puzzle}=await puzzleAdapter({kind:'dodecahedron',size});
  const {formatPolyAlg}=await import('../puzzles/poly-core.mjs');
  return lessonsFor(size).filter(r=>({METHOD:'method',BASIC:'basics',SPEED:'speed'})[family]===r.group).map(r=>({
    id:r.id,lessonId:r.id,label:r.title,grip:r.grip,hint:r.summary,setup:r.setup,
    options:[{alg:r.alg,label:'Основной'},...r.variants].map(o=>({...o,alg:formatPolyAlg(o.alg,puzzle)}))
  }));
}
export async function trainingSet({kind='cube',size=3,family,count=8}={}){
  ({kind,size}=normalizeSpec({kind,size}));
  const groups=families(kind,size);
  family=family??groups[0].id;
  if(!groups.some(g=>g.id===family))throw Error('Для этой головоломки выберите другой раздел.');
  const rows=kind==='pyramid'?await pyramid(size,family):kind==='dodecahedron'?await dodeca(size,family):size===2?await pocket(family):
    size>=4?await large(size,family):stageGroups.includes(family)?await stages(family,Math.max(1,Math.min(50,count))):await normal(family);
  const grip=kind==='pyramid'?'Вершина U сверху. Совместите цвета с моделью.':size>3?bigGrip:mainGrip;
  return rows.map(row=>({kind,size,family,grip,crossColor:kind==='cube'&&size<4?0:3,...row}));
}
