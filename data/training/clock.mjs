import {puzzleAdapter} from '../puzzles/model.mjs';
import {generate,checkSequence,defaultLength,facesOf,title,kinds,modes,readTimer,read,selectSession,specOf,same,uid,TIMER_KEY,SCRAMBLE_KEY} from './clock-core.mjs';
import {preview} from './clock-player.mjs';
import {setupTimer} from './clock-timer.mjs';

const buttons={normal:'Обычный',state:'Случайное состояние',custom:'Настроить',case:'По ситуации',stage:'По этапу',bulk:'Пакет',own:'Свой скрамбл'};
const rand=s=>s[Math.floor(Math.random()*s.length)];
const button=(id,label,primary=false)=>`<button type="button" class="${primary?'tc-main':''}" data-cmd="${id}">${label}</button>`;
const allowed=(mode,{kind,size})=>Object.hasOwn(buttons,mode)&&(mode!=='state'||kind==='cube'&&size<=3);

export async function mount(host,ctx){
  const {signal,esc,toast,go,params={}}=ctx;
  const timer=ctx.id==='timer',win=host.ownerDocument.defaultView;
  const storage=win.localStorage,random=read(storage,SCRAMBLE_KEY);
  const state=timer?readTimer(storage):random;
  let spec=specOf({kind:params.kind||state.kind||'cube',size:params.size??state.size??3});
  const supplied=typeof params.scramble==='string'?params.scramble.replaceAll('_',' ').trim():'';
  // The small-cube guides use yellow U, blue F. Scrambles always start at white U, green F.
  const initial=supplied&&spec.kind==='cube'&&spec.size<=3&&params.crossColor===0?'x2 '+supplied:supplied;
  let mode=timer?'normal':initial?'own':params.generator||state.generator||'normal';
  if(!allowed(mode,spec))mode='normal';
  if(timer){
    if(Object.hasOwn(modes,params.split))state.split=params.split;
    if(params.sessionId&&state.sessions.some(s=>s.id===params.sessionId&&same(s,spec)))state.activeId=params.sessionId;
    selectSession(state,spec,typeof params.sessionName==='string'?params.sessionName:null);
  }
  let family=params.family||state.family,pick=params.pick||state.pick;
  let choices=[],player,controls,job=0,edit=0,adapter=null,active=null,text='',moves=[],batch=[],warned=false;
  const savedLength=Number(params.length??state.length);
  let length=Number.isInteger(savedLength)&&savedLength>0&&savedLength<=1000?savedLength:defaultLength(spec);
  let history=(Array.isArray(random.history)?random.history:[]).filter(r=>r&&typeof r.text==='string'&&same(specOf(r),r)).slice(0,100);
  const root=host.ownerDocument.createElement('section');
  root.className='tc '+(timer?'tc-timer':'tc-scrambler');
  host.replaceChildren(root);
  const $=s=>root.querySelector(s),field=key=>$(`[data-field="${key}"]`);
  const options=(rows,value)=>rows.map(([k,label])=>`<option value="${esc(String(k))}" ${k===value?'selected':''}>${esc(label)}</option>`).join('');
  const select=(key,label)=>`<label><span>${label}</span><select data-field="${key}"></select></label>`;
  root.innerHTML=`<div class="tc-toolbar tc-box tc-row">${select('kind','Головоломка')}${select('size','Размер')}
    ${timer?'<label class="tc-session"></label><label class="tc-split"></label>':select('mode','Генерация')}
    ${timer?'':button('generate','Сгенерировать',true)}</div>
    ${timer?'<details class="tc-timer-options tc-box"></details>':'<div class="tc-parameters tc-box"></div>'}
    <div class="tc-layout"><div class="tc-primary">
      ${timer?'<section class="tc-box tc-clock"></section>':''}
      <section class="tc-source tc-box">
        <div class="tc-between"><h3 data-caption>Скрамбл</h3><div class="tc-row">${timer?button('generate','Новый'):''}${button('copy','Копировать')}</div></div>
        <div data-message role="status"></div><div class="tc-visual"></div>
        <div class="tc-dest tc-row"></div>
      </section>
    </div>
    <aside class="tc-box ${timer?'tc-log':'tc-recent'}"></aside></div>`;
  const box=$('.tc-visual'),caption=$('[data-caption]'),message=$('[data-message]');
  const command=id=>$(`[data-cmd="${id}"]`);
  function persist(key,data){
    try{storage.setItem(key,JSON.stringify(data));}
    catch{
      if(!warned)toast('Не удалось записать данные. Проверьте свободное место перед закрытием.');
      warned=true;
    }
  }
  function save(){
    const settings=timer?{...spec,split:state.split,sessionId:state.activeId}:{...spec,generator:mode,family,pick,length};
    if(timer)persist(TIMER_KEY,state);
    else{Object.assign(random,settings,{length,history});persist(SCRAMBLE_KEY,random);}
    ctx.remember?.(settings);
  }
  function selectors(){
    field('kind').innerHTML=options(Object.entries({...kinds,skewb:'Скьюбы',mods:'Модификации 3×3',other:'Другие головоломки'}),spec.kind);
    field('size').innerHTML=options(Array.from({length:spec.kind==='cube'?49:19},(_,i)=>[i+2,`${i+2}×${i+2}`]),spec.size);
    if(!timer)field('mode').innerHTML=options(Object.entries(buttons).filter(([id])=>allowed(id,spec)),mode);
  }
  function showHistory(){
    if(timer)return;
    const items=(rows,scope)=>rows.map((entry,i)=>`<button type="button" class="tc-history-item" data-${scope}="${i}">
      <span>${esc(entry.label||title(entry))} · ${entry.count??entry.text.split(' ').length} ход.</span>
      <code>${esc(entry.text)}</code></button>`).join('');
    $('.tc-recent').innerHTML=`${batch.length?`<div class="tc-between"><h3>Пакет · ${batch.length}</h3>${button('copy-all','Скопировать всё')}</div>
      <div class="tc-history">${items(batch,'batch')}</div>`:''}
      <div class="tc-between tc-log-header"><h3>История</h3><span>${history.length}</span></div>
      <div class="tc-history">${items(history,'history')||'<span class="tc-note">Здесь сохраняются последние 100 скрамблов.</span>'}</div>`;
  }
  function record(label){
    const row={...spec,text,count:moves.length,label,id:uid(),at:Date.now(),generator:mode};
    history=[row,...history.filter(r=>!same(r,row)||r.text!==text)].slice(0,100);
    save();showHistory();
  }
  function reset(){
    job++;player?.dispose();player=null;text='';moves=[];box.replaceChildren();active=null;
    $('.tc-dest').replaceChildren();command('copy').disabled=true;
    caption.textContent='Скрамбл';message.textContent='';
    command('generate').disabled=false;
  }
  const note=label=>{message.textContent=label;};
  function show(adapter,seq,label){
    text=seq.text;moves=seq.moves;active=adapter.spec;
    command('copy').disabled=false;
    caption.textContent=label||`${title(spec)} · ходов ${moves.length}`;
    note('');player=preview(box,adapter,moves,{signal,esc,toast,compact:timer});
    $('.tc-dest').innerHTML=button(timer?'scramble':'timer',timer?'В генератор':'В таймер',true)
      +button('solver','Решатель')+button('virtual-puzzles','Виртуальная модель')
      +(spec.kind==='cube'&&spec.size===3?button('blind-3x3','Блайнд'):'');
  }
  async function getAdapter(){
    if(!adapter||!same(adapter.spec,spec))adapter=await puzzleAdapter(spec);
    return adapter;
  }
  function readSetup(){
    if(mode==='own')return field('input').value;
    const item=choices.find(c=>c.id===pick)||rand(choices);
    if(!item)throw Error('Для этой группы ещё нет учебных положений.');
    return {text:(item.crossColor===0?'x2 ':'')+item.setup,label:item.label};
  }
  function getRecipe(ad){
    const o={...spec,adapter:ad};
    if(timer)return {...o,randomState:!!state.randomState&&spec.kind==='cube'&&spec.size<=3};
    if(mode==='state')return {...o,randomState:true};
    if(field('length'))length=+field('length').value;
    o.length=length;
    if(mode==='custom'){
      const collect=key=>[...root.querySelectorAll(`[data-group="${key}"]:checked`)].map(el=>el.value);
      o.faces=collect('face').join('');
      o.powers=collect('power').map(Number);
      o.inner=!!field('inner')?.checked;o.wide=!!field('wide')?.checked;
      random.custom={...spec,faces:o.faces,powers:o.powers,inner:o.inner,wide:o.wide};
    }
    return o;
  }
  async function next(input=null,remember=true){
    reset();
    const token=job;
    command('generate').disabled=true;
    note('Готовим позицию…');
    try{
      const ad=await getAdapter();
      if(token!==job||signal.aborted)return;
      let raw=input,label='';
      if(raw===null&&['case','stage','own'].includes(mode)){
        const setup=readSetup();
        if(typeof setup==='string')raw=setup;else{raw=setup.text;label=setup.label;}
      }
      if(raw===null){
        const recipe=getRecipe(ad);
        if(mode==='bulk'){
          const count=Number(field('quantity').value);
          if(!Number.isInteger(count)||count<2||count>100)throw Error('Укажите от 2 до 100 скрамблов.');
          const buf=[];
          for(let i=0;i<count;i++){
            const seq=checkSequence(ad,await generate(recipe));
            buf.push({...spec,text:seq.text,count:seq.moves.length,label:`№ ${i+1} · ${title(spec)}`});
          }
          if(token!==job||signal.aborted)return;
          batch=buf;raw=batch[0].text;label=batch[0].label;random.quantity=count;
        }else raw=await generate(recipe);
      }
      if(token!==job||signal.aborted)return;
      show(ad,checkSequence(ad,raw),label);
      if(!timer&&remember)record(label);
      else if(!timer)showHistory();
    }catch(error){
      if(token!==job||signal.aborted)return;
      note(error.message||'Не удалось построить скрамбл. Попробуйте обычный режим.');
      if(timer&&state.randomState){state.randomState=false;save();controls?.changed();toast('Случайное состояние недоступно. Включены обычные скрамблы.');return next();}
    }finally{
      if(token===job&&!signal.aborted)command('generate').disabled=false;
    }
  }
  async function parameters(run=true,source=''){
    const revision=++edit;
    reset();batch=[];showHistory();
    const paramsBox=$('.tc-parameters');
    command('generate').textContent=mode==='own'?'Проверить':mode==='case'?'Смоделировать':'Сгенерировать';
    const number=`<label><span>Ходов</span><input type="number" inputmode="numeric" min="1" max="1000" data-field="length" value="${length}"></label>`;
    if(mode==='own'){
      if(!source)source=history.find(r=>same(r,spec)&&r.generator==='own')?.text||'';
      paramsBox.innerHTML=`<label><span>Ходы из исходного положения</span><textarea spellcheck="false" autocapitalize="off" maxlength="10000" rows="2" data-field="input" placeholder="${spec.kind==='dodecahedron'?"A B C2 B'":spec.kind==='cube'?"R U2 R' F":"U R' B u"}">${esc(source)}</textarea></label>`;
      if(!source)return;
    }else if(mode==='case'||mode==='stage'){
      choices=[];
      paramsBox.innerHTML=`<div class="tc-row">${select('family',mode==='stage'?'Этап':'Группа')}${mode==='case'?select('pick','Ситуация'):''}</div><div class="tc-note" data-guide></div>`;
      command('generate').disabled=true;
      note('Загружаем учебные позиции…');
      try{
        const {families,trainingSet,stageGroups}=await import('./pool.mjs');
        if(signal.aborted||revision!==edit)return;
        const groups=families(spec.kind,spec.size).filter(g=>mode==='stage'||!stageGroups.includes(g.id));
        if(!groups.some(g=>g.id===family))family=mode==='stage'&&groups.some(g=>g.id==='CROSS')?'CROSS':groups[0].id;
        field('family').innerHTML=options(groups.map(g=>[g.id,g.label]),family);
        const rows=await trainingSet({...spec,family});
        if(signal.aborted||revision!==edit)return;
        if(!rows.length)throw Error('У этой группы пока нет примеров.');
        choices=rows;
        if(mode==='case'){
          if(!rows.some(row=>row.id===pick))pick=rows[0].id;
          field('pick').innerHTML=options(rows.map(row=>[row.id,row.label]),pick);
        }else pick=null;
        $('[data-guide]').textContent=(spec.kind==='cube'&&spec.size<=3?'Первый ход x2 переводит куб в хват урока. ':'')+(mode==='stage'?'Каждый запуск выбирает учебное положение для этого этапа.':'Шаги воспроизводят положение из урока.');
        save();
      }catch(err){
        if(!signal.aborted&&revision===edit){note(err.message);command('generate').disabled=false;}return;
      }
    }else if(mode==='custom'){
      const c=same(random.custom||{},spec)?random.custom:{};
      const check=(key,label,yes)=>`<label class="tc-check"><input type="checkbox" data-field="${key}" ${yes?'checked':''}>${label}</label>`;
      const group=(key,values,selected)=>values.map(([k,v])=>`<label class="tc-token"><input type="checkbox" data-group="${key}" value="${k}" ${selected.includes(k)?'checked':''}><span>${v}</span></label>`).join('');
      const powers=spec.kind==='cube'?[1,-1,2]:spec.kind==='pyramid'?[1,-1]:[1,-1,2,-2];
      const multi=spec.size>=4||(spec.kind==='pyramid'&&spec.size===3);
      paramsBox.innerHTML=`<div class="tc-row">${number}<div><span>Допустимые грани</span>
      <div class="tc-row">${group('face',[...(spec.kind==='cube'?'URFDLB':facesOf(spec))].map(f=>[f,f]),typeof c.faces==='string'?c.faces:facesOf(spec))}</div></div>
      <div><span>Повороты</span><div class="tc-row">${group('power',powers.map(p=>[p,({'1':'↻','-1':'↺','2':'×2','-2':"×2′"})[p]]),Array.isArray(c.powers)?c.powers:powers)}</div></div>
      ${multi?check('wide','Широкие',c.wide!==false)+check('inner','Внутренние',!!c.inner):''}</div>`;
    }else if(mode==='bulk'){
      paramsBox.innerHTML=`<div class="tc-row">${number}<label><span>Скрамблов в пакете</span><input type="number" min="2" max="100" data-field="quantity" value="${Math.max(2,Math.min(100,+random.quantity||5))}"></label></div>`;
    }else if(mode==='state'){
      paramsBox.innerHTML='<span class="tc-note">Локальный генератор случайных состояний cubing.js. Длина определяется автоматически.</span>';
    }else paramsBox.innerHTML=`<div class="tc-row">${number}<p class="tc-note">Случайные ходы без повторения оси подряд. Длина от 1 до 1000 ходов.</p></div>`;
    if(run)await next();
  }
  function switchSpec(chosen,sessionChanged=false){
    spec=specOf(chosen);
    if(!allowed(mode,spec))mode='normal';
    length=defaultLength(spec);
    if(timer&&!sessionChanged){selectSession(state,spec);controls.changed();}
    selectors();save();if(timer)next();else parameters();
  }
  async function fromHistory(row){
    if(!row)return;
    spec=specOf(row);mode='own';length=defaultLength(spec);
    selectors();await parameters(true,row.text);
  }
  const onChange=e=>{
    const f=e.target.dataset.field;
    if(f==='kind'&&['skewb','mods','other'].includes(e.target.value))return go(ctx.id,{kind:e.target.value});
    if(f==='kind')switchSpec({kind:e.target.value,size:Math.min(spec.size,e.target.value==='cube'?50:20)});
    if(f==='size')switchSpec({kind:spec.kind,size:+e.target.value});
    if(f==='mode'){mode=e.target.value;family=null;pick=null;save();parameters(true,mode==='own'?text:'');}
    if(f==='family'){family=e.target.value;pick=null;parameters();}
    if(f==='pick'){pick=e.target.value;save();next();}
  };
  root.addEventListener('change',onChange,{signal});
  root.addEventListener('input',e=>{
    if(timer)return;
    if(e.target.matches('[data-group],textarea,[data-field=length],[data-field=quantity],[data-field=wide],[data-field=inner]')){
      reset();batch=[];showHistory();note(mode==='own'?'Нажмите «Проверить».':'Параметры изменены. Нажмите «Сгенерировать».');
    }
  },{signal});
  function displayed(){
    const n=player?.position??moves.length;
    return n===moves.length?text:moves.slice(0,n).map(m=>m.token).join(' ');
  }
  root.addEventListener('click',e=>{
    const bt=e.target.closest('button');
    if(!bt)return;
    if(bt.hasAttribute('data-history'))return fromHistory(history[+bt.dataset.history]);
    if(bt.hasAttribute('data-batch')){
      const row=batch[+bt.dataset.batch];return next(row.text,true);
    }
    const cmd=bt.dataset.cmd;if(!cmd)return;
    if(cmd==='copy-all')return ctx.copyText(batch.map(r=>r.text).join('\n'),'Пакет скопирован');
    if(cmd==='generate')return next();
    if(!active)return;
    if(cmd==='copy')return ctx.copyText(text,'Скрамбл скопирован');
    player?.pause();
    let scramble=displayed();
    if(!scramble)return toast('Выберите ход или вернитесь к концу скрамбла.');
    if(active.kind==='cube'&&active.size===2&&cmd==='solver'){
      scramble='x2 '+scramble;
      if(scramble.length>480||player.position>=100)return toast('Для решателя 2×2 оставьте до 99 ходов и 477 символов. Один ход нужен для начального хвата.');
    }
    if(cmd==='blind-3x3'&&player.position>250)return toast('Для блайнда выберите скрамбл до 250 ходов.');
    go(cmd,{...active,scramble});
  },{signal});
  selectors();
  if(timer){
    controls=setupTimer(root,ctx,state,{
      save,onSpec:()=>switchSpec(state,true),ready:()=>!!active,pause:()=>player?.pause(),text:displayed,
      next:()=>next(),repeat:s=>next(s)
    });
    save();await next(initial||null);
  }else await parameters(true,initial);
}
