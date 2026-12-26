// A solved round trip alone would also pass for the wrong move or a mirrored
// diagram. Check which *physical pieces and sticker directions* are present
// before each lesson and at the checkpoints mentioned by the instructions.
import test from 'node:test';
import assert from 'node:assert/strict';
import {lessons} from '../data/skewb/lessons.mjs';
import {apply,solved,slots,parse,isSolved,ids} from '../data/skewb/engine.mjs';

const counts = {SKEWB:10,TW_SKEWB:5,IVY:3,REDI:4,CLOVER:5,CONTAINER:5};
const address = v => v.map((s,i) => s ? 'RLUDFB'[2*i+Number(s<0)] : '').join('');
const record = id => lessons[id.slice(0,id.lastIndexOf('-'))].find(x => x.id===id);
function position(key,step=0){
  const item=record(key), id=key.slice(0,key.lastIndexOf('-'));
  const start=apply(solved(id),item.setup);
  return apply(start,parse(id,item.alg).slice(0,step==='pause'?item.pause:step));
}
function sticker(state,place){
  const list=slots(state.id);
  const [a,b=a]=place.split('.');
  const index=list.findIndex(s=>address(s.piece)===a && address(s.normal)===b);
  assert.notEqual(index,-1,place);
  return list[state.p[index]];
}
function directions(key,expected,step){
  const s=position(key,step);
  for(const [place,n] of Object.entries(expected)){
    assert.equal(address(sticker(s,place).normal),n,key+' '+place);
  }
}
function changed(key,kind,step){
  const s=position(key,step),list=slots(s.id);
  return [...new Set(list.flatMap((slot,i)=>slot.kind===kind && s.p[i]!==i ?
    [address(slot.piece)+(slot.kind==='petal'?'.'+address(slot.normal):'')]:[]))].sort().join(' ');
}

for(const id of ids) test(id+' · unique cases, exact starts, usable pauses and complete solutions',()=>{
  const seen=new Set(), items=lessons[id];
  assert.equal(items.length,counts[id]);
  for(let n=0;n<items.length;n++)assert.ok(record(id+'-'+n));
  for(const item of items){
    const s=position(item.id), moves=parse(id,item.alg);
    assert.ok(!seen.has(String(s.p))&&!isSolved(s),item.id);
    seen.add(String(s.p));
    assert.deepEqual(apply(s,moves),solved(id),item.id);
    assert.ok(item.steps.length>=3&&['title','level','goal','grip','check','tip'].every(k=>item[k]?.trim()),item.id);
    if(item.pause!=null){
      assert.ok(item.pause>0&&item.pause<moves.length);
      assert.ok(!isSolved(position(item.id,'pause')),item.id);
    }
  }
});

test('Skewb · first layer, handedness, diagonals and exact centre cycles',()=>{
  directions('SKEWB-0',{'RUB.B':'D'});
  directions('SKEWB-6',{'RUF.F':'D'});
  directions('SKEWB-6',{'RUF.R':'D'},'pause');
  directions('SKEWB-1',{'RUF.R':'U','RUB.R':'U'});
  directions('SKEWB-7',{'RUF.F':'U','LUB.L':'U','LUF.U':'U','RUB.U':'U'});
  directions('SKEWB-2',{U:'F',F:'B',B:'U'});
  directions('SKEWB-2',{F:'F'},'pause');
  directions('SKEWB-8',{R:'F',F:'B',B:'R'});
  directions('SKEWB-3',{'LUF.L':'U','LUB.L':'U'});
  directions('SKEWB-4',{L:'R',R:'L',U:'F',F:'U'});
  assert.equal(changed('SKEWB-4','corner'),'');
  assert.equal(changed('SKEWB-4','center','pause'),'');
  directions('SKEWB-9',{'LUF.L':'U','RUB.B':'U'});
  for(const key of ['SKEWB-7','SKEWB-5']){
    directions(key,{'LUB.B':'U','RUB.B':'U'},'pause');
    assert.equal(changed(key,'corner','pause'),'LUB LUF RUB RUF');
  }
});

test('Twisty and Container · centres in place versus turned, then four corner twists',()=>{
  for(const id of ['TW_SKEWB','CONTAINER']){
    const top=position(id+'-0');
    assert.equal(address(sticker(top,'D').piece),'D');
    if(id==='CONTAINER')assert.equal(address(sticker(top,'L').piece),'U');
    const insertion=position(id+'-1');
    assert.equal(address(sticker(insertion,id==='CONTAINER'?'RUF.F':'LUF.F').piece),id==='CONTAINER'?'LDF':'RDF');
    directions(id+'-2',{U:'F',F:'U',L:'R',R:'L'});
    assert.equal(changed(id+'-4','center'),'');
    assert.equal(changed(id+'-4','corner'),'LUB LUF RUB RUF');
    for(const state of [position(id+'-3'),position(id+'-4','pause')]){
      const list=slots(id);
      list.forEach((s,i)=>{
        if(s.kind!=='center'||s.normal[1])return;
        const t=list[state.p[i]];
        assert.deepEqual(t.normal,s.normal);
        const align=t.tangent.reduce((sum,v,j)=>sum+v*s.tangent[j],0);
        assert.equal(align,s.normal[2]===-1?1:-1);
      });
    }
  }
});

test('Ivy · opposing pivots, centre cycle and temporary green leaf',()=>{
  directions('IVY-0',{'LUF.L':'U','RUB.B':'U'});
  directions('IVY-1',{F:'U',U:'R',R:'F'});
  directions('IVY-2',{U:'B',R:'U',B:'R',F:'F'});
  directions('IVY-2',{U:'F',B:'B'},'pause');
  assert.equal(changed('IVY-1','corner'),'');
  assert.equal(changed('IVY-2','corner'),'');
});

test('Redi · the two three-edge cycles and their intermediate targets',()=>{
  directions('REDI-0',{'RUF.F':'U','LUF.F':'U'});
  assert.equal(changed('REDI-1','edge'),'LF RF UF');
  assert.equal(changed('REDI-2','edge'),'LF RU UF');
  assert.equal(changed('REDI-3','edge'),'RF RU UF');
  for(const key of ['REDI-1','REDI-2']){
    assert.equal(address(sticker(position(key),'LF.F').piece),'UF');
    assert.equal(changed(key,'corner'),'');
  }
  assert.equal(changed('REDI-3','edge','pause'),'LF RU UF');
});

test('Clover · edge orientation, independent leaf orbits and remote setup',()=>{
  assert.equal(changed('CLOVER-0','edge'),'UF');
  assert.equal(changed('CLOVER-1','edge'),'RU UF');
  assert.equal(changed('CLOVER-2','petal'),'LUF.F RUB.R RUF.U');
  directions('CLOVER-2',{'LUF.F':'U','RUF.U':'R','RUB.R':'F'});
  directions('CLOVER-4',{'LDF.L':'U'});
  directions('CLOVER-4',{'LUF.F':'U'},'pause');
  assert.equal(changed('CLOVER-3','petal','pause'),'LUB.U LUF.L RUB.B');
  directions('CLOVER-3',{'LUB.U':'B'},'pause');
  for(const key of ['CLOVER-2','CLOVER-3','CLOVER-4'])assert.equal(changed(key,'edge'),'');
});

test('Compressed transitions have exactly the same permutations as full hand sequences',()=>{
  for(const [key,alg] of [
    ['SKEWB-9',"F' A F A' A' U A U'"],
    ['IVY-2',"L' R' L R' L' R' L"],
    ['REDI-3',"L' R L R L' R L"]
  ]){
    const s=position(key);
    assert.deepEqual(apply(s,alg),solved(s.id));
  }
});
