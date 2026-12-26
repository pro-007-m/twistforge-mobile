import {read} from '../blind/memo.mjs';

export const alphabetKey='rg2.desktop.alphabet.v1';
export const schemes={maxim:'Максима Чечнева',anton:'Антона',custom:'Моя азбука'};
export const limits=[0,5,10,15,30];
const kinds={edges:'edge',corners:'corner',both:'all'};
const clean=s=>String(s??'').trim().normalize('NFC').toUpperCase();

export function checkAlphabet(values,azbuka){
  if(!Array.isArray(values)||values.length!==54)return {error:'В азбуке должно быть шесть граней.'};
  const custom=values.map((text,i)=>i%9===4?'-':clean(text));
  for(const [key,name] of [['mainEdge','Рёбра'],['mainCorner','Углы']]){
    const seen=new Set();
    for(const index of Object.values(azbuka[key])){
      const v=custom[index];
      if(!v||v==='-'||[...v].length>2||/[\s\p{C}]/u.test(v))return {error:name+'. Для каждой наклейки введите один или два знака.',index};
      if(seen.has(v))return {error:name+'. Обозначение «'+v+'» уже занято. Каждой наклейке нужна своя буква.',index};
      seen.add(v);
    }
  }
  return {custom};
}

export function alphabetProfile(win,azbuka,params={}){
  const saved=read(win,alphabetKey),defaults=azbuka.alphabets.maxim;
  const raw=Array.isArray(saved.custom)&&saved.custom.length===54?saved.custom.map(x=>String(x??'')):defaults.slice();
  const checked=checkAlphabet(raw,azbuka);
  const desired=params.scheme??saved.scheme;
  const scheme=Object.hasOwn(schemes,desired)&&!(desired==='custom'&&checked.error)?desired:'maxim';
  const time=Number(params.limit??saved.limit);
  return {scheme,custom:checked.custom||raw,kind:kinds[saved.type]||'all',limit:limits.includes(time)?time:0,
    invalid:desired==='custom'&&!!checked.error};
}

export const exercises={
  map:'Карта наклеек',recognize:'Цвета → буква',locate:'Буква → наклейка',buffer:'Из буфера',speed:'За минуту',
  pair:'Пара → слово',word:'Слово → пара',single:'Одна буква',sequence:'Цепочка букв',order:'Порядок образов',
  chain:'Чтение цепочки',recall:'Проверка по памяти',virtual:'Виртуальная сборка',physical:'Свой куб',drill:'Установки и возвраты'
};
export const memoryModes=['pair','word','single','sequence','order'];
export function blindEvent(event,params={}){
  const mode=event.exercise==='recall'&&!event.mode?'order':event.exercise;
  const kind=event.kind==='edge'?'Рёбра':event.kind==='corner'?'Углы':'';
  const label=event.letter?kind+' · '+event.letter:(exercises[mode]||'Блайнд 3×3');
  const detail=[event.scheme?schemes[event.scheme]:'',event.letter?exercises[mode]:'',event.timeout?'Время истекло':'',
    event.assisted?'С подсказкой':'',event.right!=null?event.right+' из '+(event.right+event.missed):''].filter(Boolean).join(' · ');
  return {...event,mode,label,detail,params:{...params,mode,exerciseLabel:exercises[mode],...(event.scheme?{scheme:event.scheme}:{}),
    ...(event.kind?{kind:event.kind}:{}),...(event.target!=null?{target:event.target}:{})}};
}
