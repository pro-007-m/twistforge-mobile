import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {layout,home,slots,record,summary,remember,timerKey,write,format} from '../data/training/store.mjs';
import {pack,unpack,apply} from '../data/training/transfer.mjs';
import validator from '../data/mobile-storage.js';
import {trainingSet} from '../data/training/pool.mjs';
import {puzzleAdapter} from '../data/puzzles/model.mjs';
import {study,startState} from '../data/training/cases-data.mjs';
import {applyAlg,SOLVED} from '../data/solver/core.mjs';
class Store extends Map {
  get length(){return this.size;}
  key(i){return [...this.keys()][i];}
  getItem(k){return this.get(k)??null;}
  setItem(k,v){this.set(k,String(v));}
  removeItem(k){this.delete(k);}
}
function clean(){const s=new Store();Object.defineProperty(globalThis,'localStorage',{configurable:true,value:s});return s;}
test('Pinned tiles keep all tools. Resume retains filters, not stale scramble or route',()=>{
  clean();
  layout({order:['alphabet','alphabet','bad'],pinned:['unknown','timer','timer']});
  remember('recognition',{kind:'cube',family:'OLL',size:3,only:['OLL-10'],scramble:'R',id:'test'});
  remember('progress',{});
  assert.equal(home().order.length,slots.length);
  assert.equal(home().order[0],'alphabet');
  assert.deepEqual(home().pinned,['timer']);
  assert.equal(home().last,'recognition');
  assert.deepEqual(home().options.recognition,{kind:'cube',family:'OLL',size:3,only:['OLL-10']});
});
test('Overview is the only progress entry, including previously pinned layouts',()=>{
  clean();
  layout({order:['progress','alphabet','timer'],pinned:['progress','timer'],last:'progress'});
  const saved=home();
  assert.equal(saved.order.length,9);
  assert.ok(!saved.order.includes('progress'));
  assert.deepEqual(saved.order.slice(0,2),['alphabet','timer']);
  assert.deepEqual(saved.pinned,['timer']);
  assert.equal(saved.last,null);
});
test('Attempts, slow answers and timer sessions stay distinct. Edited penalties are live',()=>{
  clean();
  const event={label:'Sune',ms:200,correct:true,params:{family:'OLL',size:3}};
  for(let i=0;i<10;i++)record('recognition',{...event,ms:i<5?200:300});
  record('alphabet',{label:'К',correct:false,ms:410});
  record('execution',{label:'C',ms:1420});
  write(timerKey,{sessions:[{name:'Test',results:[{ms:7000,penalty:'+2'},{ms:100,penalty:'DNF'}]}]});
  const stats=summary();
  assert.equal(stats.timed[0].ms,9000);assert.equal(stats.timed[1].dnf,true);
  assert.equal(stats.tries,12);assert.equal(stats.judged,11);assert.equal(stats.hits,10);
  assert.match(stats.topics.find(t=>t.last.label==='Sune').reason,/50/);
  assert.equal(stats.topics[0].last.label,'К');
  write(timerKey,{sessions:[]});assert.equal(summary().timed.length,0);
  assert.equal(format(59999),'1:00.00');
});
test('Transfer rejects malformed logs, preserves local settings, rolls back a failed write',()=>{
  const from=clean();record('recognition',{label:'Aa',correct:true,ms:999});
  write('rg2.favorites',['exercise:x']);write('rg2.updates',{ignored:true});
  const text=pack(from,validator),entries=unpack(text,validator);
  assert.ok(entries.every(([key])=>key!=='rg2.updates'));
  const forged=JSON.parse(text);forged.data['twistforge.training.journal.v1']='[{"id":"alphabet"}]';
  assert.throws(()=>unpack(JSON.stringify(forged),validator));
  const dest=new Store([['rg2.theme','atelier'],['rg2.favorites','["old"]']]);
  const before=[...dest];let count=0;
  dest.setItem=function(k,v){if(++count===2)throw Error('quota');this.set(k,v);};
  assert.throws(()=>apply(dest,entries));assert.deepEqual([...dest],before);
  apply(dest,entries);assert.equal(dest.get('rg2.theme'),'atelier');
  assert.equal(dest.get('rg2.favorites'),'["exercise:x"]');
  assert.deepEqual([...unpack(pack(dest,validator),validator)],entries);
});
test('Guide records and the chosen pyramid algorithm survive a device transfer',async()=>{
  globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(await readFile(url,'utf8'))});
  const from=clean();
  for(const [kind,size,family] of [['cube',2,'CLL'],['cube',3,'PLL'],['cube',4,'edges'],['cube',8,'edges'],['pyramid',3,'L4E'],['dodecahedron',3,'METHOD']]){
    const c=(await trainingSet({kind,size,family}))[0],adapter=await puzzleAdapter({kind,size});
    const book=study(c,adapter,from),n=book.options.length-1;
    book.update(n,743);book.update(n);
    const dest=new Store();apply(dest,unpack(pack(from,validator),validator));
    const restored=study(c,adapter,dest);
    assert.equal(restored.preferred,n,c.id);assert.deepEqual(restored.options[n].times,[743]);
    if(size===3&&kind==='cube')assert.deepEqual([...startState(c,adapter,'')],[...applyAlg(SOLVED,'x2 '+c.setup)]);
  }
});
