import {StableFace} from '../solver/scan-colors.mjs';
import {palette,colors,unknown,faceNames,grips,scanOrder,triangle,layout,rotateTriangle,paintOptions,validateCounts} from './solver-geometry.mjs';

const ratio=Math.sqrt(3)/2;
const width=216,height=Math.round(ratio*width);
const median=values=>values.sort((a,b)=>a-b)[values.length>>1];
const gap=(a,b)=>Math.abs((a-b+540)%360-180);
const hues=[218,0,131,56];
function sampleRGB(r,g,b){
  const value=Math.max(r,g,b),delta=value-Math.min(r,g,b);
  let hue=0;
  if(delta)hue=value===r?(g-b)/delta:value===g?(b-r)/delta+2:(r-g)/delta+4;
  return {hue:(hue*60+360)%360,saturation:delta/(value||1),value};
}
export function identify(sample){
  if(sample.value<38||sample.saturation<.22)return unknown;
  const distances=hues.map(h=>gap(h,sample.hue)),smallest=Math.min(...distances);
  return smallest>52?unknown:distances.indexOf(smallest);
}

// Sample a small ring inside each sticker. A stationary, blank wall cannot
// trigger auto-capture: there must also be actual seams within the triangle.
export function readTriangle(rgba,cells,w=width,h=height){
  const pixel=(x,y,k=0)=>rgba[(Math.round(y)*w+Math.round(x))*4+k];
  let seams=0,clean=true;
  const samples=cells.map(({center:[cx,cy],points})=>{
    const channels=[[],[],[]],x=cx*w,y=cy*h;
    for(let i=0;i<24;i++){
      const a=i*Math.PI/12,r=w*(i%2?.041:.025);
      for(let k=0;k<3;k++)channels[k].push(pixel(x+Math.cos(a)*r,y+Math.sin(a)*r,k));
    }
    const sample=sampleRGB(...channels.map(median));
    if(identify(sample)===unknown||channels.some(c=>c[19]-c[4]>60))clean=false;
    for(let i=0;i<3;i++){
      const a=points[i],b=points[(i+1)%3];
      const px=(a[0]+b[0])/2*w,py=(a[1]+b[1])/2*h;
      if(px<4||px>w-5||py<4||py>h-5)continue;
      let strength=0;
      for(let j=-5;j<=5;j++){
        const dx=(px-x)*.05,dy=(py-y)*.05;
        for(let k=0;k<3;k++){
          const first=pixel(px+(j-2)*dx,py+(j-2)*dy,k);
          const last=pixel(px+(j+2)*dx,py+(j+2)*dy,k);
          strength=Math.max(strength,Math.abs(first-last));
        }
      }
      if(strength>28)seams++;
    }
    return sample;
  });
  return {samples,ready:clean&&seams>=6};
}

const guide={
  3:['◎','Запомните исходный хват. Направьте к камере любую грань вершиной U вверх.'],
  1:['←','Сохраняя U наверху, поверните пирамидку влево на 120°. Покажите правую грань.'],
  2:['←','Ещё 120° влево вокруг U. Покажите последнюю боковую грань.'],
  0:['↑','Вернитесь к первой грани. Наклоните U от камеры, чтобы увидеть основание. Дальняя вершина B окажется внизу.']
};
const retake=['Наклоните U от камеры, покажите основание вершиной B вниз.','Поверните влево на 120°, сохраняя U наверху.','Поверните вправо на 120°, сохраняя U наверху.','Покажите первую грань, U наверху.'];
const errors={NotAllowedError:'Нет доступа к камере. Проверьте разрешение в настройках устройства.',NotFoundError:'Доступных камер нет.',NotReadableError:'Камера занята другим приложением.'};
const stop=stream=>stream?.getTracks?.().forEach(t=>t.stop());
const textFor=face=>face===0?'Основание':faceNames[face]+' грань';
const blank=p=>new Uint32Array(p.faceletCount).fill(unknown);

export function openPyramidCamera(puzzle,{signal,onApply,onClose,check}){
  if(puzzle.order!==3)throw new RangeError('Сканирование доступно для пирамидки 3×3.');
  const faces=layout(puzzle),dialog=document.createElement('dialog');
  dialog.className='cube-scan py-camera';
  dialog.setAttribute('aria-labelledby','py-camera-title');
  dialog.innerHTML=`<header><h2 id="py-camera-title">Сканирование · Pyraminx</h2><button data-pyr-scan="close" class="scan-close" aria-label="Закрыть">×</button></header>
   <div class="py-camera-progress"></div>
   <section class="scan-live">
    <div class="scan-view"><video playsinline muted autoplay></video><div class="py-guide-grid"></div><div class="scan-notice" hidden></div></div>
    <div class="scan-instructions">
     <h3 class="scan-heading"></h3><div class="scan-grip"></div>
     <div class="scan-motion" role="status"></div>
     <p>Совместите весь треугольник с рамкой. Поворачивайте только головоломку целиком.</p>
     <progress max="6" value="0" aria-label="Фиксация грани"></progress>
     <p class="scan-feedback" aria-live="polite"></p>
     <div class="scan-actions">
      <button data-pyr-scan="capture" class="scan-primary" disabled>Снять вручную</button>
      <button data-pyr-scan="retry" hidden>Включить камеру</button>
      <button data-pyr-scan="switch" hidden>Сменить камеру</button>
      <button data-pyr-scan="back" hidden>Назад</button>
      <button data-pyr-scan="paint">В раскраску</button>
     </div>
     <small>Кадры обрабатываются на устройстве. После закрытия окна остаётся только принятая раскраска.</small>
    </div>
   </section>
   <section class="py-camera-review" hidden>
    <p class="py-camera-report" role="status"></p>
    <div class="py-colors"></div>
    <div class="py-net"></div>
    <p>Исправьте цвета нажатием на наклейки или переснимите нужную грань.</p>
    <div class="scan-actions">
     <button data-pyr-scan="paint">В раскраску</button>
     <button data-pyr-scan="solve" class="scan-primary">Найти решение</button>
    </div>
   </section>`;
  document.body.append(dialog);
  const el=q=>dialog.querySelector(q),button=id=>el(`[data-pyr-scan="${id}"]`);
  const video=el('video'),canvas=document.createElement('canvas');
  canvas.width=width; canvas.height=height;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const stable=new StableFace(),events=new AbortController();
  const flags={signal:events.signal};
  video.muted=true;
  let index=0,selected=0,data=blank(puzzle),retaking=false,review=false,disposed=false,cameraId,devices=[],timer,token=0;
  let lastTime=-1,last=null,lastPattern='',nextAt=0;
  function release(){
    token++;
    clearInterval(timer); stop(video.srcObject); video.srcObject=null;
    ctx?.clearRect(0,0,width,height);
    last=null; lastTime=-1;stable.reset();
    el('progress').value=0;
    button('capture').disabled=true;
    button('switch').hidden=true;
  }
  function finish(state,solve=false){
    if(disposed)return;
    disposed=true;events.abort();release();
    if(dialog.open)dialog.close();
    dialog.remove();onClose?.();
    if(state)onApply(state.slice(),solve);
  }
  function prompt(){
    review=false;last=null;stable.reset();el('progress').value=0;button('capture').disabled=true;
    el('.scan-live').hidden=false;el('.py-camera-review').hidden=true;
    const face=scanOrder[index],[arrow,direction]=guide[face];
    el('.py-camera-progress').textContent=retaking?'Повторный снимок':`Грань ${index+1} из 4`;
    el('.scan-heading').textContent=textFor(face);
    el('.scan-grip').textContent=grips[face];
    const hint=retaking?'Верните исходный хват. '+retake[face]:direction;
    el('.scan-motion').innerHTML=`<span aria-hidden="true">${arrow}</span><b>${hint}</b>`;
    el('.py-guide-grid').innerHTML=triangle(faces[face],data,{live:true,interactive:false});
    button('back').hidden=!retaking&&!index;
    el('.scan-feedback').textContent='Удерживайте рамку неподвижно.';
  }
  function report(){
    const verdict=validateCounts(puzzle,data);
    const status=verdict.valid?check(data):verdict;
    el('.py-camera-report').textContent=status.valid?'Позиция проверена. Можно решить пирамидку.':status.message;
    el('.py-camera-report').classList.toggle('py-error',!status.valid);
    button('solve').disabled=!status.valid;
    el('.py-colors').innerHTML=paintOptions(selected,data,3);
  }
  function showReview(){
    release();retaking=false;review=true;
    el('.scan-live').hidden=true;el('.py-camera-review').hidden=false;
    el('.py-camera-progress').textContent='Проверка четырёх граней';
    el('.py-net').innerHTML=scanOrder.map(f=>`<div><b>${faceNames[f]}</b>${triangle(faces[f],data,{label:faceNames[f]})}
      <div class="py-row"><button data-pyr-rotate="${f}" aria-label="Повернуть грань на 120 градусов">↻</button>
      <button data-pyr-retake="${f}">Переснять</button></div></div>`).join('');
    report();
  }
  function capture(samples){
    if(!samples||review||disposed)return;
    const values=samples.map(identify);
    faces[scanOrder[index]].forEach(({index:i},j)=>{data[i]=values[j];});
    lastPattern=values.join(',');
    if(retaking||index===3)return showReview();
    nextAt=performance.now()+1300;
    index++;prompt();
  }
  function read(){
    if(!video.videoWidth||!video.videoHeight||video.readyState<2||video.currentTime===lastTime||disposed||review)return;
    lastTime=video.currentTime;
    const w=video.videoWidth,h=video.videoHeight;
    const sw=Math.min(w,h)*.86,sh=sw*ratio;
    ctx.drawImage(video,(w-sw)/2,(h-sh)/2,sw,sh,0,0,width,height);
    const face=scanOrder[index],frame=readTriangle(ctx.getImageData(0,0,width,height).data,faces[face]);
    const values=frame.samples.map(identify);
    el('.py-guide-grid').querySelectorAll('polygon').forEach((tile,i)=>tile.style.fill=palette[values[i]]||'transparent');
    if(performance.now()<nextAt)return;
    last=frame.samples;
    button('capture').disabled=false;
    const repeated=lastPattern===values.join(',');
    const frameResult=stable.feed({...frame,face,ready:frame.ready&&!repeated},face);
    el('progress').value=stable.frames.length;
    const feedback=repeated?'Поверните пирамидку к следующей грани.':frame.ready?'Цвета распознаны. Не двигайтесь.':'Совместите границы наклеек с линиями сетки.';
    if(el('.scan-feedback').textContent!==feedback)el('.scan-feedback').textContent=feedback;
    if(frameResult)capture(frameResult);
  }
  function unavailable(message){
    release();el('.scan-notice').hidden=false;
    el('.scan-notice').textContent=message;
    el('.scan-feedback').textContent='Попробуйте ещё раз или продолжите вручную.';
    button('retry').hidden=false;
  }
  async function start(){
    release();
    const id=token;
    el('.scan-notice').hidden=false;el('.scan-notice').textContent='Включаю камеру…';
    button('retry').hidden=true;
    const media=navigator.mediaDevices;
    if(!media?.getUserMedia||!ctx)return unavailable('Камера недоступна на этом устройстве.');
    try{
      const source=cameraId?{deviceId:{exact:cameraId}}:{facingMode:{ideal:'environment'}};
      const stream=await media.getUserMedia({video:{...source,width:{ideal:1280},height:{ideal:720}},audio:false});
      if(disposed||id!==token||document.hidden){stop(stream);return;}
      video.srcObject=stream;await video.play();
      if(disposed||id!==token)return;
      const track=stream.getVideoTracks()[0];
      track.addEventListener('ended',()=>{if(token===id)unavailable('Камера отключена.');},flags);
      el('.scan-notice').hidden=true;
      timer=setInterval(()=>{try{read();}catch{unavailable('Не удалось прочитать изображение.');}},115);
      cameraId=track.getSettings?.().deviceId;
      devices=(await media.enumerateDevices?.().catch(()=>[])||[]).filter(d=>d.kind==='videoinput');
      if(token===id)button('switch').hidden=devices.length<2;
    } catch (e) {
      if(disposed||id!==token)return;
      cameraId=undefined;
      unavailable(errors[e.name]||'Не удалось включить камеру.');
    }
  }
  function click(e){
    const t=e.target.closest('button, [data-pyr-cell]')?.dataset;
    if(!t)return;
    if(t.pyrColor!=null){selected=+t.pyrColor;report();}
    else if(t.pyrCell!=null){
      data[+t.pyrCell]=selected;
      e.target.setAttribute('fill',palette[selected]||'#848e9c');
      e.target.setAttribute('aria-label',e.target.getAttribute('aria-label').replace(/[^·]+$/, ' '+(colors[selected]||'пусто')));
      report();
    }
    else if(t.pyrRotate!=null){data=rotateTriangle(faces[+t.pyrRotate],data);showReview();}
    else if(t.pyrRetake!=null){retaking=true;index=scanOrder.indexOf(+t.pyrRetake);lastPattern='';prompt();start();}
    else switch(t.pyrScan){
      case 'solve':return finish(data,true);
      case 'close':return finish();
      case 'paint':return finish(data);
      case 'retry':return start();
      case 'back':if(retaking)return showReview();if(index){lastPattern='';index--;prompt();}break;
      case 'capture':return capture(last);
      case 'switch':cameraId=devices[(devices.findIndex(d=>d.deviceId===cameraId)+1)%devices.length]?.deviceId;return start();
    }
  }
  const close=()=>finish();
  dialog.addEventListener('click',click,flags);
  dialog.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.target.matches('[data-pyr-cell]')&&['Enter',' '].includes(e.key)){e.preventDefault();click(e);}
  },flags);
  dialog.addEventListener('close',close,flags);
  const suspend=()=>{if(!review&&!disposed)unavailable('Сканирование приостановлено.');};
  window.addEventListener('rg2:pause',suspend,flags);
  window.addEventListener('pagehide',close,flags);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();},flags);
  signal?.addEventListener('abort',close,flags);
  if(signal?.aborted)close();
  else {dialog.showModal();prompt();start();}
  return close;
}
