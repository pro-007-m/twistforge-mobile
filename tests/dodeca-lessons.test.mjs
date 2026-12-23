import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lessonsFor} from '../data/dodeca/lessons.mjs';
import {createPolyPuzzle,applyPolyAlg,formatPolyAlg,invertPolyAlg} from '../data/puzzles/poly-core.mjs';

function exercise(size,id){
  const puzzle=createPolyPuzzle('dodeca',size);
  const lesson=lessonsFor(size).find(item=>item.id===id);
  assert.ok(lesson,id);
  const initial=applyPolyAlg(puzzle.solvedState(),puzzle,lesson.setup);
  const name=f=>puzzle.axes.filter(axis=>axis.normal.reduce((v,n,i)=>v+n*f.center[i],0)>axis.thresholds[0]).map(axis=>axis.id).join('');
  const visible=puzzle.facelets.filter(f=>!f.black);
  const changed=visible.filter(f=>initial[f.index]!==f.color);
  const broken=width=>[...new Set(changed.map(name).filter(code=>code.length===width))].sort();
  const top=(width,state=initial)=>visible.filter(f=>f.face==='A' && name(f).length===width && state[f.index]===0).map(name).sort();
  const colors=slot=>visible.filter(f=>name(f)===slot).map(f=>String.fromCharCode(65+initial[f.index])).join('');
  return {puzzle,lesson,initial,name,visible,changed,broken,top,colors};
}

test('Dodecahedron course IDs, fields and distinct positions from size 2 to 20',()=>{
  let exercises=0,paths=0;
  for(const size of [1,21,3.5,null,'3'])assert.throws(()=>lessonsFor(size),RangeError);
  for(let n=2;n<=20;n++){
    const p=createPolyPuzzle('dodeca',n),solved=p.solvedState(),lessons=lessonsFor(n);
    const states=new Set(),ids=new Set();
    assert.deepEqual([...new Set(lessons.map(l=>l.group))],['basics','method','speed']);
    for(const l of lessons){
      const ctx=n+' '+l.id;
      assert.ok(!ids.has(l.id),ctx);ids.add(l.id);
      assert.match(l.id,/^(?:DODECA_[A-Z]+|MEGAMINX)-\d+$/);
      assert.ok(l.steps.length>=3,ctx);
      for(const field of [l.title,l.summary,l.goal,...l.steps,l.check,l.tip,l.drill,l.grip])assert.ok(typeof field==='string'&&field.trim(),ctx);
      assert.equal(l.setup,formatPolyAlg(invertPolyAlg(l.alg,p),p),ctx);
      const initial=applyPolyAlg(solved,p,l.setup);
      assert.notDeepEqual(initial,solved,ctx);
      const key=initial.join(',');
      assert.ok(!states.has(key),ctx);states.add(key);
      if(l.drillRange){
        const [start,end]=l.drillRange;
        assert.ok(start>=1&&start<=end&&end<=p.parseAlg(l.alg).length,ctx);
      }
      const formulas=new Set();
      for(const {alg} of [l,...l.variants]){
        assert.equal(formatPolyAlg(alg,p),alg,ctx);
        assert.ok(!formulas.has(alg),ctx+' duplicate solution');formulas.add(alg);
        assert.deepEqual(applyPolyAlg(initial,p,alg),solved,ctx+' '+alg);
        paths++;
      }
      exercises++;
    }
    if(n===3)for(let id=0;id<5;id++)assert.ok(ids.has('MEGAMINX-'+id));
  }
  assert.equal(exercises,212);assert.equal(paths,388);
});

test('Megaminx learning positions preserve the earlier layers and show the advertised upper ring',()=>{
  const ex=id=>exercise(3,id);
  const star=ex('DODECA_STAR-0');
  assert.deepEqual(star.broken(2).filter(s=>s.includes('L')),['IL']);
  const pair=ex('MEGAMINX-0');
  assert.deepEqual(pair.broken(3).filter(s=>s.includes('L')),['IJL']);
  assert.deepEqual(pair.broken(2).filter(s=>/[G-K][G-L]/.test(s)),['IJ']);
  // Sticker order here is the slot's alphabetical face order, not a sorted set of colors.
  assert.equal(pair.colors('DI'),'IJ');
  assert.equal(pair.colors('CDI'),'LIJ');
  const diamond=ex('MEGAMINX-1');
  assert.ok(diamond.broken(3).includes('DIJ'));
  assert.ok(['DI','DJ'].every(s=>diamond.broken(2).includes(s)));
  assert.ok(diamond.changed.every(f=>!diamond.name(f).includes('L')));
  const slot=ex('MEGAMINX-2');
  assert.deepEqual(slot.broken(3).filter(s=>!s.includes('A')),['CDI']);
  assert.deepEqual(slot.broken(2).filter(s=>!s.includes('A')),['CD']);
  assert.equal(slot.colors('AC'),'CD');
  assert.equal(slot.colors('ABC'),'CID');
  for(const id of ['MEGAMINX-3','DODECA_LL-0','MEGAMINX-4','DODECA_LL-1','DODECA_SPEED-0','DODECA_SPEED-1','DODECA_SPEED-2']){
    const c=ex(id);assert.ok(c.changed.every(f=>c.name(f).includes('A')),id);
  }
  const oll=ex('MEGAMINX-3');
  assert.deepEqual(oll.top(2),['AB','AD','AF']);
  const edge=ex('DODECA_SPEED-0');
  assert.deepEqual(edge.top(2),['AF']);
  const half=applyPolyAlg(edge.initial,edge.puzzle,edge.puzzle.parseAlg(edge.lesson.alg).slice(0,7));
  assert.deepEqual(edge.top(2,half),oll.top(2));
  assert.deepEqual(ex('DODECA_LL-0').top(3),['ABC','ABF']);
  assert.deepEqual(ex('MEGAMINX-4').broken(2),['AB','AD','AF']);
  assert.deepEqual(ex('DODECA_SPEED-1').broken(2),['AB','AE','AF']);
  assert.deepEqual(ex('DODECA_LL-1').broken(2),[]);
  assert.deepEqual(ex('DODECA_LL-1').broken(3),['ABF','ADE','AEF']);
});

test('Kilominx bottom, belt, orientation and permutation exercises use corners only',()=>{
  const ex=i=>exercise(2,'DODECA_KILO-'+i);
  assert.deepEqual(ex(1).broken(3).filter(s=>s.includes('L')),['IJL']);
  assert.deepEqual(ex(2).broken(3).filter(s=>!s.includes('A')),['CDI']);
  assert.deepEqual(ex(3).broken(3),['ACD','ADE']);
  assert.equal(ex(4).top(3).length,5);
});

test('Large sizes target colored centers, wing orbits and whole grouped edges',()=>{
  for(const [size,key] of [[4,'MASTER'],[5,'GIGA'],[6,'EVEN'],[7,'ODD'],[19,'ODD'],[20,'EVEN']]){
    const ex=i=>exercise(size,'DODECA_'+key+'-'+i);
    for(const i of [0,1]){
      const x=ex(i);
      assert.equal(x.changed.length,6);
      assert.ok(x.changed.every(f=>x.name(f).length===1));
    }
    for(const i of [2,3]){
      const x=ex(i);
      assert.equal(x.changed.length,5);
      assert.deepEqual(x.broken(2),['AD','CI','HI']);
      assert.ok(x.changed.every(f=>x.name(f).length===2));
    }
    const last=ex(4);
    assert.ok(last.puzzle.parseAlg(last.lesson.alg).every(move=>move.layers.length===1&&move.layers[0]===0));
  }
});
