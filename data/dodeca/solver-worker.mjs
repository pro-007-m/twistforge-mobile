import {solveRequest} from './solver-engine.mjs';

self.onmessage=async({data:{request,id}})=>{
  try{
    const progress=message=>self.postMessage({id,progress:message});
    for await(const value of solveRequest(request,progress))self.postMessage({id,value});
    self.postMessage({id,complete:true});
  }catch(error){self.postMessage({id,error:error.message||'Не удалось проверить позицию.'});}
};
