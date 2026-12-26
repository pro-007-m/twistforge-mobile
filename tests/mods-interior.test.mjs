import test from 'node:test';
import assert from 'node:assert/strict';
import * as standard from '../data/mods/engine.mjs';
import {scene} from '../data/mods/geometry.mjs';
import * as skewb from '../data/skewb/engine.mjs';
import {raster,homeView} from '../data/skewb/render.mjs';
import {cutPalette,cutTone,interiorMaterial} from '../data/solver/interior.mjs';
import * as THREE from '../data/solver/vendor/three.module.js';

test('Shading stays on opaque cut surfaces and leaves picking, ink and sticker colours intact',()=>{
  for(const id of [...standard.ids,...skewb.ids]){
    const engine=standard.ids.includes(id)?standard:skewb;
    const state=engine.solved(id),view=homeView(id);
    let count=0;
    for(const move of engine.moves(id).slice(0,7)){
      const faces=(engine.scene||scene)(state,move,.47);
      assert.ok(faces.every(f=>!f.interior||f.sticker===-1));
      const actual=raster(faces,84,view),plain=raster(faces.map(f=>({...f,interior:false})),84,view);
      assert.deepEqual(actual.slots,plain.slots);
      assert.deepEqual(actual.zbuf,plain.zbuf);
      for(let j=0;j<actual.pix.length;j+=4){
        const p=actual.pix;
        if(p[j]===plain.pix[j]&&p[j+1]===plain.pix[j+1]&&p[j+2]===plain.pix[j+2])continue;
        assert.equal(p[j+3],255,id);
        assert.ok(p[j+1]>55&&p[j+2]>p[j+1]&&p[j+1]>p[j],id);
        assert.ok(plain.pix[j]<50,id+' changed ink or colour');
        count++;
      }
    }
    assert.ok(count>0,id);
  }
});
test('Cut faces retain contrast, regardless of polygon winding and image controls',()=>{
  const front=[[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
  assert.equal(cutTone(front),cutTone(front.slice().reverse()));
  assert.notEqual(cutTone(front),cutTone(front.map(([x,y,z])=>[x,y,z+y])));
  for(const brightness of [70,130]){
    const lut=cutPalette({contrast:150,brightness,saturation:0});
    assert.ok(lut[0]>75&&lut[765]-lut[0]>80);
    assert.equal(lut[0],lut[2]);
  }
  const mat=interiorMaterial(THREE),shader={...THREE.ShaderLib.basic,uniforms:{}};
  mat.onBeforeCompile(shader);
  assert.match(shader.vertexShader,/tfCutNormal=normalize/);
  assert.match(shader.fragmentShader,/diffuseColor.rgb=mix\(tfCutDark/);
  assert.equal(mat.transparent,false);
  mat.dispose();
});
