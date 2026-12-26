import {plan} from './solve.mjs';
self.onmessage=async({data:{start,mode}})=>{
  try{self.postMessage({result:await plan(start,mode)});}
  catch(e){self.postMessage({error:e.message});}
};
