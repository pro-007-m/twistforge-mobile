// Matte blue-grey plastic, separate from both the puzzle palette and selection
// colours. Only the closed backs and cuts use this material. No scene lights.
export const CUT_BASE='#94A9C3';
const clamp=x=>Math.max(0,Math.min(1,x));
const tonal=(x,y,z)=>.43-.26*x+.31*y+.16*z;

// Projected coordinates have Y down and positive depth towards the viewer.
// Newell's normal also works for clipped polygons with collinear first points.
export function cutTone(points){
  let x=0,y=0,z=0;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const a=points[j],b=points[i];
    x+=a[1]*b[2]-a[2]*b[1];
    y+=a[2]*b[0]-a[0]*b[2];
    z+=a[0]*b[1]-a[1]*b[0];
  }
  const s=(z<0?-1:1)/(Math.hypot(x,y,z)||1);
  return tonal(x*s,-y*s,z*s);
}

// A small LUT keeps three channel conversions out of the scan-line loop.
// Keep the darkest recess readable even with high user contrast.
export function cutPalette(image={}){
  const brightness=1+((image.brightness??100)-100)*.003;
  const contrast=1+((image.contrast??100)-100)*.004;
  const chroma=(image.saturation??100)/100;
  const data=new Uint8ClampedArray(256*3);
  for(let i=0;i<256;i++){
    const t=clamp(.5+(i/255-.5)*contrast),l=(97+99*t)*brightness;
    data[3*i]=l-18*chroma;
    data[3*i+1]=l;
    data[3*i+2]=l+(28-7*t)*chroma;
  }
  return data;
}

// Interpolate in camera space so an animated piece changes shading continuously.
// Hull caps, cubie bodies and instanced fill bars all share this shader.
export function interiorMaterial(THREE){
  const material=new THREE.MeshBasicMaterial({color:CUT_BASE});
  const dark={value:new THREE.Color()},light={value:new THREE.Color()};
  material.onBeforeCompile=shader=>{
    shader.uniforms.tfCutDark=dark;
    shader.uniforms.tfCutLight=light;
    shader.vertexShader='varying vec3 tfCutNormal;\nvarying vec2 tfCutXY;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec3 cutN=normal;
      #ifdef USE_INSTANCING
        mat3 im=mat3(instanceMatrix);
        cutN=im*(cutN/vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2])));
      #endif
      tfCutNormal=normalize(normalMatrix*cutN);
      tfCutXY=gl_Position.xy/max(gl_Position.w,0.0001);
    `);
    shader.fragmentShader='varying vec3 tfCutNormal;\nvarying vec2 tfCutXY;\nuniform vec3 tfCutDark;\nuniform vec3 tfCutLight;\n'+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 nCut=normalize(tfCutNormal);
      float tCut=.43+dot(nCut,vec3(-.26,.31,.16));
      tCut+=.20*min(length(tfCutXY),1.0)+.10*tfCutXY.y-.11;
      tCut=clamp(tCut,0.,1.);
      diffuseColor.rgb=mix(tfCutDark,tfCutLight,tCut*(.63+.37*tCut));
    `);
  };
  material.userData.setCutAppearance=image=>{
    const lut=cutPalette(image);
    dark.value.setRGB(lut[0]/255,lut[1]/255,lut[2]/255,THREE.SRGBColorSpace);
    light.value.setRGB(lut[765]/255,lut[766]/255,lut[767]/255,THREE.SRGBColorSpace);
  };
  material.userData.setCutAppearance();
  return material;
}
