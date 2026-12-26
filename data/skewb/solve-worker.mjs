import {calculate} from './solve.mjs';

self.onmessage=({data:{state,mode}})=>{
  try {self.postMessage({result:calculate(state,mode)});}
  catch(error){self.postMessage({error:error.message||'Не удалось проверить позицию.'});}
};
