// Read directly from the lesson players. Never keep a second copy of the formulas.
const words=xs=>xs.flat(Infinity).filter(x=>typeof x==='string').join(' ');
function lesson(item){
  return {
    hint:words([item.goal,item.steps,item.look,item.how,item.check,item.grip,item.tip,item.drill,item.level]),
    algorithms:[item.alg,item.moves?.join(' '),...(item.variants||[]).map(v=>v.alg??v)].filter(Boolean),
    setup:item.setup
  };
}
export async function expand(entries,extended){
  const courses=['first','skewb','other','mods'].map(async name=>{
    const {lessons}=await import('../'+name+'/lessons.mjs');
    for(const item of Object.values(lessons).flat())extended.set(item.id,lesson(item));
  });
  courses.push((async()=>{
    const {lessons}=await import('../blind/syllabus.mjs');
    for(const [key,details] of Object.entries(lessons))extended.set('BLIND-'+key,{hint:words(details)});
    const {guide}=await import('../pocket/syllabus.mjs');
    for(const [key,details] of Object.entries(guide)){
      if(!extended.has(key))extended.set(key,{hint:words(details)});
    }
  })());
  courses.push((async()=>{
    const {lessonsFor}=await import('../dodeca/lessons.mjs');
    for(const n of [3,2,4,5,6,7])for(const item of lessonsFor(n)){
      if(!extended.has(item.id))extended.set(item.id,lesson(item));
      if(n!==3)extended.set('dd:'+n+':'+item.id,lesson(item));
    }
  })());
  courses.push((async()=>{
    const {createPolyPuzzle}=await import('../puzzles/poly-core.mjs');
    const {cards}=await import('../pyramid/cases.mjs');
    for(const {item} of entries){
      if(!item.pyramid||item.kind!=='article'||!item.topic||!item.pyrSize||['inspect','map'].includes(item.topic))continue;
      const examples=cards(createPolyPuzzle('pyramid',item.pyrSize),item);
      extended.set(item.id,{hint:words(examples.map(c=>[c.title,c.hint])),setups:examples.map(c=>c.setup),algorithms:examples.flatMap(c=>c.variants)});
    }
  })());
  await Promise.all(courses);
}
