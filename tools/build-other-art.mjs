// Generate catalogue previews directly from the positions used by the lessons.
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {deflateSync,crc32} from 'node:zlib';
import {scene} from '../data/other/geometry.mjs';
import {solved,ids,apply} from '../data/other/engine.mjs';
import {raster,homeView} from '../data/skewb/render.mjs';
import {lessons} from '../data/other/lessons.mjs';
import {initial} from '../data/other/course.mjs';
import assert from 'node:assert/strict';
const dir=new URL('../data/other/art/',import.meta.url);
if(!process.argv.includes('--check'))mkdirSync(dir,{recursive:true});
const uint=i=>{const b=Buffer.alloc(4);b.writeUInt32BE(i);return b;};
function chunk(type,bytes) {
  const block=Buffer.concat([Buffer.from(type),bytes]);
  return Buffer.concat([uint(bytes.length),block,uint(crc32(block))]);
}
function png(state,n){
  const k=3,N=n*k,{pix}=raster(scene(state),N,homeView(state.id),undefined,true);
  const bytes=Buffer.alloc(n*(n*4+1));
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    let r=0,g=0,b=0,a=0;
    for(let i=0;i<k;i++)for(let j=0;j<k;j++){
      const p=((y*k+i)*N+x*k+j)*4;
      if(pix[p+3]){a++;r+=pix[p];g+=pix[p+1];b+=pix[p+2];}
    }
    const p=(n*4+1)*y+1+x*4;
    if(a){bytes[p]=r/a;bytes[p+1]=g/a;bytes[p+2]=b/a;bytes[p+3]=Math.round(255*a/k/k);}
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([uint(n),uint(n),Buffer.from([8,6,0,0,0])])),
    chunk('IDAT',deflateSync(bytes,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
let count=0;
function make(name,state,n){
  const f=new URL(name+'.png',dir),image=png(state,n);
  if(process.argv.includes('--check'))assert.ok(image.equals(readFileSync(f)),name);
  else writeFileSync(f,image);
  count++;
}
for(const id of ids){
  make(id,solved(id),384);
  for(const l of lessons[id])make(l.id,{...apply(solved(id),initial(id,l)),mono:l.id==="SQ_STAR-4"},224);
}
console.log(count,'Other puzzle previews');
