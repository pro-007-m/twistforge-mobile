import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import {speedPanel} from '../data/acceleration.mjs';
import {turnSpeed} from '../data/notation/speed.mjs';
import {sceneFor} from '../data/notation/view.mjs';
import {order, lessons} from '../data/blind/syllabus.mjs';
import {blindSpeed} from '../data/blind/speed.mjs';

const read = f => readFileSync(new URL('../data/'+f,import.meta.url),'utf8');

test('disclosure has a native keyboard target and protects user-supplied moves',()=>{
  const text = '<svg onload="bad()"> R & U′';
  const d=JSDOM.fragment(speedPanel(text,'Связка','Готово'));
  assert.ok(d.querySelector('details.tf-speed:not([open]) > summary'));
  assert.equal(d.querySelector('summary').textContent,'Разбор и ускорение');
  assert.equal(d.querySelector('dd').textContent,text);
  assert.equal(d.querySelectorAll('svg').length,0);
  assert.deepEqual([...d.querySelectorAll('dt')].map(e=>e.textContent),['Как выполнить','Как ускорить','Проверка']);
});
test('all blind lessons have their own practice, speed cue and check',()=>{
  assert.equal(order.length,39);
  assert.deepEqual(Object.keys(blindSpeed),Object.keys(lessons));
  for (const id of order) {
    assert.equal(blindSpeed[id].length,3);
    for(const text of blindSpeed[id])assert.ok(text.length>20 && !lessons[id].includes(text),id);
  }
  assert.equal(new Set(order.map(id=>blindSpeed[id][1])).size,39);
  assert.match(blindSpeed[19][1],/экватор/);
});
test('every notation preview matches its scene, direction and inverse',()=>{
  const groups=JSON.parse(read('trainer-data.json')).notation;
  let count=0;
  for(const g of groups)for(const {move} of g.items){
    const scene=sceneFor(g.id,move),lines=turnSpeed(g.id,move,scene);
    assert.ok(lines.every(x=>typeof x==='string' && x.length>10 && !/undefined|NaN/.test(x)),g.id+' '+move);
    assert.equal(lines[0],scene.description.replace(/\s*·\s*/g,' — ').replace(/\.?$/,'.'));
    if(scene.token==='2R')assert.match(lines[1],/внутренний слой/);
    if(scene.token==='Rw')assert.match(lines[1],/два слоя/);
    if(move==='(3,3)')assert.match(lines[2],/\(-3, -3\)/);
    count++;
  }
  assert.equal(count,212);
});
test('overview keeps all six links and shows a different drill per stage',()=>{
  const w=new JSDOM('',{runScripts:'outside-only'}).window;
  try {
    w.TwistForgeArt={target:()=>''};
    for (const f of ['cfop-guide.js','cfop.js']) w.eval(read('lessons/'+f));
    w.document.body.innerHTML=w.TwistForgeCourse.render({esc:t=>t,icon:()=>'',favorites:new Set()});
    const rows=[...w.document.querySelectorAll('.cfop-stage')];
    assert.equal(rows.length,6);
    assert.equal(new Set(rows.map(row=>row.querySelector('details.tf-speed dl > div:last-child dd').textContent)).size,6);
    for(const row of rows)assert.ok(row.querySelector('[data-open-item]') && row.querySelector('.cfop-check'));
  } finally {w.close();}
});
