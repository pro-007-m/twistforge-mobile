import {planPyramid} from './solver-model.mjs';

self.onmessage=async({data})=>{
  try{
    let last='';
    const plan=await planPyramid(data,message=>{
      if(message!==last){last=message;self.postMessage({message});}
    });
    self.postMessage({plan});
  }catch(e){self.postMessage({error:e.message||'Не удалось рассчитать решение.'});}
};
