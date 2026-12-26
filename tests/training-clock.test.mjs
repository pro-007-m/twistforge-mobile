import test from 'node:test';
import assert from 'node:assert/strict';
import {generate,defaultLength,checkSequence,readTimer,selectSession,summary,resultText,rolling,parseTime,time,inspectPenalty,splitParts} from '../data/training/clock-core.mjs';
import {puzzleAdapter} from '../data/puzzles/model.mjs';

function rng(seed=12){let s=seed;return ()=>((s=(1664525*s+1013904223)>>>0)/4294967296);}
test('Recorded times and original sessions survive conversion and subsequent loads',()=>{
  let raw={size:3,activeId:'a',sessions:[{id:'a',name:'Practice',results:[2,3,2,4].map((puzzle,i)=>({id:String(i),puzzle,ms:1000+100*i,penalty:i?'+2':'',at:i*1000,scramble:'R U'}))}]};
  const store={getItem:()=>JSON.stringify(raw)};
  const state=readTimer(store);raw=state;
  assert.equal(state.sessions.length,3);assert.equal(state.sessions[0].size,3);
  assert.deepEqual(state.sessions[1].results.map(r=>r.id),['0','2']);
  assert.equal(state.sessions[1].results[0].scramble,'R U');
  assert.equal(state.sessions[0].results[0].penalty,'+2');
  assert.deepEqual(readTimer(store),state);
  const added=selectSession(state,{kind:'pyramid',size:3});
  assert.equal(added.results.length,0);assert.equal(state.sessions.length,4);
  assert.equal(selectSession(state,{kind:'cube',size:2}).results.length,2);
  assert.equal(state.sessions.length,4);
});
test('Manual input, exact inspection boundaries and stage splits',()=>{
  assert.equal(parseTime('1:02,31'),62310);assert.equal(time(62310),'1:02.310');
  for(const sample of ['1:60.00','-1','0','15.4428','a','00:00'])assert.throws(()=>parseTime(sample));
  assert.deepEqual([14999,15000,15001,17000,17001].map(inspectPenalty),['','','+2','+2','DNF']);
  assert.deepEqual(splitParts('blind',[4095],10000),[{label:'Запоминание',ms:4095},{label:'Исполнение',ms:5905}]);
  assert.deepEqual(splitParts('cfop',[500,9000,11000],12123).map(p=>p.ms),[500,8500,2000,1123]);
  assert.deepEqual(splitParts('cfop',[500],2000),[]);
  assert.equal(resultText({ms:970,penalty:'+2'}),'2.970+');
});
test('Rolling Mo3, Ao5 to Ao1000, best windows, DNF and PB history',()=>{
  const results=[1000,1200,1100,900,1300,1400].map((ms,i)=>({ms,penalty:i===5?'DNF':'',at:10}));
  const full=summary(results);
  assert.equal(full.best,900);assert.equal(full.records.length,2);
  assert.equal(full.windows[3].last,Infinity);assert.equal(full.windows[5].best,1100);
  assert.equal(full.windows[5].last,1200);assert.equal(full.windows[12].last,null);
  assert.equal(rolling([1,2,Infinity,Infinity,5],5).last,Infinity);
  const rnd=rng(),values=Array.from({length:1045},()=>rnd()<.055?Infinity:Math.round(1000*rnd()));
  for(const n of [3,5,12,50,100,1000]){
    const cut=n===3?0:Math.ceil(.05*n);
    const ref=values.slice(n-1).map((_,i)=>values.slice(i,i+n).sort((a,b)=>a-b).slice(cut,n-cut).reduce((s,v)=>s+v,0)/(n-2*cut));
    assert.deepEqual(rolling(values,n),{best:Math.min(...ref),last:ref.at(-1)});
  }
});
test('All 87 supported sizes generate parseable moves, no consecutive repeated axis',async()=>{
  for(const kind of ['cube','pyramid','dodecahedron']){
    for(let size=2;size<=(kind==='cube'?50:20);size++){
      const spec={kind,size},ad=await puzzleAdapter(spec);
      const text=await generate({...spec,length:8,adapter:ad,rng:rng(size),wide:true,inner:true});
      const {moves}=checkSequence(ad,text);
      assert.equal(moves.length,8);
      for(let i=1;i<moves.length;i++)assert.notEqual(moves[i].axis,moves[i-1].axis);
      if(size<5||size===20||size===50){
        const scrambled=moves.reduce(ad.apply,ad.solved());
        const initial=moves.reverse().map(ad.inverse).reduce(ad.apply,scrambled);
        assert.deepEqual(initial,ad.solved());
      }
      assert(defaultLength(spec)>0);
    }
  }
});
test('User constraints prevent invalid or impossible sequences',async()=>{
  const ad=await puzzleAdapter({kind:'cube',size:3});
  assert.throws(()=>checkSequence(ad,'R U A'));
  assert.throws(()=>checkSequence(ad,'  '));
  assert.throws(()=>checkSequence(ad,'R '.repeat(1001)));
  assert.equal(checkSequence(ad,"(R U')2").text,"R U' R U'");
  assert.match(await generate({kind:'cube',size:3,faces:'RU',powers:[-1],length:24}),/^(?:[RU]' ){23}[RU]'$/);
  for(const options of [{length:0},{length:1001},{powers:[]},{faces:'RL'},{randomState:true,size:6}])await assert.rejects(generate(options));
});
test('Offline random-state scrambles for 2x2 and 3x3 replay on the real puzzle model',async()=>{
  for(const size of [2,3]){
    const spec={kind:'cube',size},ad=await puzzleAdapter(spec);
    const moves=checkSequence(ad,await generate({...spec,randomState:true})).moves;
    assert.equal(ad.isSolved(moves.reduce(ad.apply,ad.solved())),false);
  }
});
