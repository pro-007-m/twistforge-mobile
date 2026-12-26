import {mountLetters} from '../blind/letters.mjs';
import {mountChallenge} from '../blind/challenge.mjs';
import {solveBlind} from '../blind/core.mjs';
import {CHECHNEV_LETTERS} from '../blind/words.mjs';
import {read,readCourseOverrides,COURSE,DICT,SINGLE,mnemonic,blocks,makeStory,checkWord,narrator} from '../blind/memo.mjs';
import {blindEvent,exercises,memoryModes} from './blind-profile.mjs';

const guideIds={map:11,recognize:12,locate:21,buffer:3,speed:34,pair:27,word:27,single:28,sequence:29,order:37,
  recall:33,chain:10,drill:4,virtual:38,physical:32};
const challengeModes=['recall','chain','drill','virtual','physical'];
const time=ms=>(Math.max(0,Number(ms)||0)/1000).toFixed(2)+' с';

export async function mount(host,ctx){
  const doc=host.ownerDocument,win=doc.defaultView;
  const {signal,go,openItem,toast,esc,trainerData}=ctx;
  const azbuka=trainerData.azbuka;
  const alphabet=ctx.id==='alphabet';
  const params=ctx.params||{};
  const course=read(win,COURSE);
  const settings={order:course.settings?.order==='corners'?'corners':'edges',stories:course.settings?.stories===true,voice:course.settings?.voice===true};
  const pairs=read(win,DICT),singles=read(win,SINGLE);
  const overrides=readCourseOverrides(win,azbuka);
  const word=code=>mnemonic(code,pairs,singles);
  const images=result=>blocks(result,settings.order,word);
  const story=r=>settings.stories?makeStory(Array.isArray(r)?r:images(r)):'';
  const solve=(raw,options={})=>solveBlind(raw,azbuka,{...options,overrides});
  const save=(key,value)=>{
    try{win.localStorage.setItem(key,JSON.stringify(value));return true;}
    catch{toast?.('Не удалось сохранить данные на устройстве.');return false;}
  };
  const button=(name,label,active)=>`<button type="button" class="bt-btn" data-bt="${name}" ${active==null?'':'aria-pressed="'+active+'"'}>${label}</button>`;
  const root=doc.createElement('section');
  root.className='bt-work';
  host.replaceChildren(root);
  let current={...params},controller,stopVoice;
  const $=s=>root.querySelector(s);
  function openSolver(scramble){
    go('blind-3x3',scramble?{scramble}:{});
  }
  function remember(options){
    current={...options,exerciseLabel:exercises[options.mode]};
    ctx.remember?.(current);
  }
  function complete(event){
    if(signal.aborted||controller.signal.aborted)return;
    const item=blindEvent(event,current);
    const id=item.mode==='recognize'&&item.kind==='corner'?21:guideIds[item.mode];
    if(id==null)return;
    ctx.record?.(item);
    // Keep the guide's history in sync without marking a lesson as read.
    const latest=read(win,COURSE);
    const log=Array.isArray(latest.log)?latest.log.slice(-299):[];
    log.push({...event,id,at:Date.now()});
    save(COURSE,{...latest,log});
    const result=$('.bt-last');
    result.hidden=false;
    result.textContent=[item.label,event.right!=null?event.right+' из '+(event.right+event.missed):event.correct?'Верно':'Повторить',
      ...(event.memoMs>0&&event.executionMs>0?['Память '+time(event.memoMs),'Ответ '+time(event.executionMs)]:[time(event.ms)]),
      ...(event.assisted?['С подсказкой']:[])].join(' · ');
  }
  function panel(mode){
    controller?.abort();
    controller=new win.AbortController();
    const local=controller.signal;
    const isMemory=memoryModes.includes(mode);
    const audio=narrator(win,settings,toast,local);
    stopVoice=audio.stopSpeech;
    root.classList.remove('bt-active');
    root.innerHTML=`<div class="bt-top">
       <div class="bt-switch">
       ${alphabet?button('blind','Память и сборка'):button('memory','Образы и слова',isMemory)+button('challenge','Сборка по памяти',!isMemory)+button('alphabet','Азбука')}
       </div>
       <div class="bt-actions">${button('solver','Открыть решатель')}${button('guide','К уроку')}</div>
      </div>
      ${alphabet?'':`<div class="bt-options">
        ${isMemory?'':`<label>Сначала <select data-pref="order"><option value="edges">Рёбра</option><option value="corners" ${settings.order==='corners'?'selected':''}>Углы</option></select></label>`}
        <label><input type="checkbox" data-pref="stories" ${settings.stories?'checked':''}> Генерация историй</label>
        <label><input type="checkbox" data-pref="voice" ${settings.voice?'checked':''}> Озвучка</label>
        ${button('dictionary','Мой словарь')}
      </div>
      <form class="bt-dict" hidden>
        <label>Буква или пара<input name="code" maxlength="2" autocomplete="off" value="КР" required></label>
        <label>Образ<input name="word" maxlength="48" autocomplete="off" required></label>
        <button class="bt-btn" type="submit">Сохранить</button>${button('reset','Вернуть исходное')}
        <output role="status"></output>
      </form>`}
      <div class="bt-stage"></div>
      <p class="bt-last" hidden></p>`;
    const stage=$('.bt-stage');
    const config={signal:local,azbuka,settings,overrides,letters:CHECHNEV_LETTERS,word,images,story,solve,toast,complete,openSolver,
      ...audio,remember,params:current,training:true,createRenderer:ctx.createRenderer,
      startMode:mode==='order'?'recall':mode,startKind:current.kind,mode,initialScramble:typeof current.scramble==='string'?current.scramble:'',
      setActive:value=>{
        root.classList.toggle('bt-active',value);
        const editor=$('.bt-dict');if(value&&editor)editor.hidden=true;
        $('.bt-last').hidden=true;
      }};
    if(alphabet||isMemory)mountLetters(stage,config,alphabet?'alphabet':'memory');
    else mountChallenge(stage,config);
  }
  const code=()=>$('[name="code"]').value.trim().normalize('NFC').toUpperCase();
  function lookup(){
    $('[name="word"]').value=word(code())||'';
    $('.bt-dict output').textContent='';
  }
  function saveWord(reset){
    const value=code(),msg=$('.bt-dict output');
    if(!value||![...value].every(c=>CHECHNEV_LETTERS.includes(c))){msg.textContent='Выберите букву или пару из азбуки Чечнева.';return;}
    const checked=checkWord(value,$('[name="word"]').value);
    if(!reset&&!checked.valid){msg.textContent=checked.error;return;}
    const list=value.length===1?singles:pairs,updated={...list};
    if(reset)delete updated[value];else updated[value]=checked.word;
    if(save(value.length===1?SINGLE:DICT,updated)){
      if(reset)delete list[value];else list[value]=checked.word;
      lookup();msg.textContent='Сохранено · '+word(value);
    }
  }
  root.addEventListener('submit',event=>{
    if(!event.target.matches('.bt-dict'))return;
    event.preventDefault();saveWord(false);
  },{signal});
  root.addEventListener('input',event=>{if(event.target.name==='code')lookup();},{signal});
  root.addEventListener('change',event=>{
    const key=event.target.dataset.pref;
    if(!['order','stories','voice'].includes(key))return;
    settings[key]=key==='order'?event.target.value:event.target.checked;
    save(COURSE,{...read(win,COURSE),settings});
    if(key==='voice'&&!settings.voice)stopVoice();
  },{signal});
  root.addEventListener('click',event=>{
    const control=event.target.closest('[data-bt]');
    if(!control)return;
    const action=control.dataset.bt;
    if(action==='guide')openItem('BLIND-'+(current.mode==='recognize'&&current.kind==='corner'?21:guideIds[current.mode]??11));
    if(action==='solver')openSolver($('[name="raw"]')?.value?.trim());
    if(action==='alphabet')go('alphabet',{mode:'recognize'});
    if(action==='blind')go('blind-practice',{mode:'pair'});
    if(action==='dictionary'){
      const form=$('.bt-dict');form.hidden=!form.hidden;
      if(!form.hidden){lookup();$('[name="code"]').focus();}
    }
    if(action==='reset')saveWord(true);
    if(action==='memory'&&!memoryModes.includes(current.mode)){
      current={};panel('pair');
    }
    if(action==='challenge'&&!challengeModes.includes(current.mode)){
      current={};panel('recall');
    }
  },{signal});
  signal.addEventListener('abort',()=>controller?.abort(),{once:true});
  if(signal.aborted)return;
  const mode=alphabet?params.mode||'recognize':memoryModes.includes(params.mode)||challengeModes.includes(params.mode)?params.mode:'recall';
  panel(mode);
}
