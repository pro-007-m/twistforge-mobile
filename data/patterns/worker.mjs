import {buildFormula} from './engine.mjs';
self.onmessage=async({data:{target,n}})=>{
  try{self.postMessage({formula:await buildFormula(target,n)});}
  catch(error){self.postMessage({error:error.message});}
};
