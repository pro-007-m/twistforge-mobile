// Camera, unfolded editor and 3D model use the same physical sticker indices.
// Hold U above the front face (opposite B). Tilt U away for the last view.
// The underside then has the same L,R edge at the top and B at the bottom.
export const palette = ['#1565E8','#F52A32','#00C853','#FFE600'];
export const colors = ['Синий','Красный','Зелёный','Жёлтый'];
export const unknown = 255;
export const scanOrder = [3,1,2,0];
export const faceNames = ['Основание','Правая','Левая','Передняя'];
export const grips = ['L и R сверху, B внизу','U сверху, R слева, B справа','U сверху, B слева, L справа','U сверху, L слева, R справа'];
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cache = new WeakMap();

// Barycentric projection avoids relying on the polygon generation order.
export function layout(puzzle) {
  if (cache.has(puzzle)) return cache.get(puzzle);
  const corners = [['B','L','R'],['U','R','B'],['U','B','L'],['U','L','R']];
  const axes = Object.fromEntries(puzzle.axes.map(a=>[a.id,a.normal]));
  const faces = corners.map(([tip,left,right],face) => {
    const project = v => {
      const t=(1+dot(v,axes[tip]))/4, x=.5+(dot(v,axes[right])-dot(v,axes[left]))/8;
      return [x,face === 0 ? t : 1-t];
    };
    return puzzle.facelets.filter(f=>f.faceIndex===face).map(f=>({
      index:f.index, points:f.vertices.map(project), center:project(f.center)
    })).sort((a,b)=>Math.round((a.center[1]-b.center[1])*10000)||a.center[0]-b.center[0]);
  });
  cache.set(puzzle,faces);
  return faces;
}

export function triangle(cells, state, {live=false, interactive=true, label='Грань'}={}) {
  const tiles = cells.map(({points,index},i) => {
    const xy=points.map(([x,y])=>`${+(400*x).toFixed(4)},${+(346.41*y).toFixed(4)}`).join(' ');
    const attr=interactive?`role="button" tabindex="0" data-pyr-cell="${index}" aria-label="${label} · ${i+1} · ${colors[state[index]]||'пусто'}"`:'';
    const fill=live?'transparent':palette[state[index]]||'#848e9c';
    return `<polygon points="${xy}" ${attr} fill="${fill}" />`;
  }).join('');
  return `<svg class="py-triangle" viewBox="0 0 400 346.41" aria-label="${label}" role="${interactive?'group':'img'}">${tiles}</svg>`;
}

export function rotateTriangle(cells,state) {
  const out=state.slice(),h=Math.sqrt(3)/2;
  for (const {index,center:[x,y]} of cells) {
    const cx=x-.5,cy=(y-cells.reduce((a,t)=>a+t.center[1],0)/cells.length)*h;
    const dx=-.5*cx-h*cy,dy=h*cx-.5*cy;
    const dest=cells.find(c=>Math.abs(c.center[0]-(dx+.5))<1e-5 && Math.abs(c.center[1]-(y+(dy-cy)/h))<1e-5);
    out[dest.index]=state[index];
  }
  return out;
}

export function paintOptions(selected,state=null,size=3) {
  const counts=palette.map(()=>0);
  if(state)for(const v of state)if(v!==unknown)counts[v]++;
  return [...palette.keys(),unknown].map((i)=>{
    const count=state&&i!==unknown?` <small class="${counts[i]>size*size?'py-error':''}">${counts[i]}/${size*size}</small>`:'';
    return `<button type="button" data-pyr-color="${i}" aria-pressed="${i===selected}"><i style="--pyr-color:${palette[i]||'#848e9c'}"></i>${colors[i]||'Ластик'}${count}</button>`;
  }).join('');
}

export function validateCounts(puzzle,state) {
  if(state?.length!==puzzle.faceletCount)return {valid:false,message:'Размер раскраски не совпадает с размером пирамидки.'};
  const counts=[0,0,0,0], n=puzzle.order**2;
  let missing=0;
  for (const c of state) {
    if(c===unknown)missing++;
    else if(!Number.isInteger(c)||c<0||c>3)return {valid:false,message:'В раскраске есть неизвестный цвет.'};
    else counts[c]++;
  }
  const extra=counts.findIndex(c=>c>n);
  if(extra>=0)return {valid:false,message:`${colors[extra]} · ${counts[extra]} из ${n}. Исправьте лишние наклейки.`};
  if(missing)return {valid:false,message:`Заполните оставшиеся наклейки · ${missing}`};
  return {valid:true,message:'Все наклейки заполнены.'};
}
