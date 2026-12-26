import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {ids,apply,solved,isSolved,inverse,scene,movesSlot} from '../data/skewb/engine.mjs';
import {lessons} from '../data/skewb/lessons.mjs';
import {mount,options,initial} from '../data/skewb/course.mjs';
import {gesture,raster,homeView} from '../data/skewb/render.mjs';
import {addSkewbTime,summary} from '../data/training/store.mjs';

const catalog=JSON.parse(readFileSync(new URL('../data/catalog.json',import.meta.url)));
const getPhase=id=>catalog.phases.find(p=>p.id===id);
const dom=new JSDOM('<div id="course"></div>',{url:'https://twistforge.local/'});
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:dom.window.localStorage});
const host=dom.window.document.getElementById('course');
function render(id){
  const events=[],c=new dom.window.AbortController();
  const ctx={route:{type:'phase',id},phase:getPhase(id),signal:c.signal,esc:String,icon:()=>'',favorites:new Set(),
    navigate:r=>events.push(r),openItem:key=>events.push(key),go:(mode,p)=>events.push({mode,...p})};
  mount(host,ctx);
  return {events,dispose:()=>c.abort()};
}

test('All six tiles open the matching guide, favourites keep their old IDs',()=>{
  const {events,dispose}=render('MAIN_SKEWB');
  const cards=[...host.querySelectorAll('article')];
  assert.equal(cards.length,6);
  for(const [i,id] of ids.entries()){
    const btn=cards[i].querySelector('[data-sk-open]');
    assert.equal(cards[i].querySelector('[data-favorite]').dataset.favorite,'MAIN_SKEWB-'+i);
    assert.equal(getPhase('MAIN_SKEWB').items[i].target_phase,id);
    assert.equal(btn.querySelector('img').getAttribute('src'),'skewb/art/'+id+'.png');
    btn.click();assert.deepEqual(events.pop(),{type:'phase',id});
  }
  dispose();
});
for(const id of ids){
  test(id+' · cards follow teaching order, exact preimages, personal formulas and quiz answers',()=>{
    const {events,dispose}=render(id);
    const cards=[...host.querySelectorAll('[data-lessons] article')];
    assert.equal(cards.length,lessons[id].length);
    for(const [i,l] of lessons[id].entries()){
      const card=cards[i],button=card.querySelector('[data-sk-item]');
      assert.equal(button.dataset.skItem,l.id);
      assert.equal(button.querySelector('img').getAttribute('src'),'skewb/art/'+l.id+'.png');
      assert.equal(button.querySelector('strong').textContent,l.title);
      assert.equal(getPhase(id).items.find(a=>a.id===l.id).title,l.title);
      button.click();assert.equal(events.pop(),l.id);
      const opts=options(id,l);
      assert.deepEqual(opts.validate(l.alg),opts.alg);
      assert.deepEqual(opts.start,apply(solved(id),initial(id,l)));
      assert.ok(isSolved(opts.result));
      assert.throws(()=>opts.validate(''));
      assert.throws(()=>opts.validate('X9'));
      assert.equal(lessons[id].filter(x=>isSolved(apply(opts.start,x.alg))).length,1);
    }
    host.querySelector('[data-sk-to=solver]').click();
    assert.equal(events.at(-1).sk,id);
    dispose();
  });
  test(id+' · opposite swipes target the same axis and undo each other',()=>{
    const state=solved(id),view=homeView(),n=139;
    const frame=raster(scene(state),n,view);
    let count=0;
    for(let i=11;i<n;i+=11)for(let j=11;j<n;j+=11){
      const slot=frame.slots[i+j*n];if(slot<0)continue;
      const swipe=sign=>gesture(state,view,frame,(i+.5)/n,(j+.5)/n,16*sign,9*sign);
      const a=swipe(1),b=swipe(-1);
      if(!a)continue;
      assert.ok(movesSlot(id,a,slot));
      assert.equal(b,inverse(id,[a])[0]);
      assert.deepEqual(apply(state,[a,b]),state);
      count++;
    }
    assert.ok(count>=20);
  });
}
test('A physical time appears once in progress and does not inflate recognition scores',()=>{
  localStorage.clear();
  const before=summary();
  addSkewbTime('IVY','Ivy Cube',4112);
  const after=summary();
  assert.equal(after.timed.length,before.timed.length+1);
  assert.equal(after.timed.at(-1).session,'Ivy Cube');
  assert.equal(after.time-before.time,4112);
  assert.equal(before.tries,after.tries);
});
