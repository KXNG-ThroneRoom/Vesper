// Appended inside src/main.js's module scope by tools/render/lab.mjs (so it sees renderer, film,
// scene, camera, u, bird, south, express, heavens, light). Not shipped. Exposes window.lab.
import {labEffects} from '../tools/render/lab-effects.js'
let __labFrozen=false
const __gl=renderer.getContext(),__tq=__gl.getExtension('EXT_disjoint_timer_query_webgl2')
let __timing=null
const __render=renderer.render.bind(renderer)
const __label=rt=>!rt?'finish':rt===film.frame?'scene':rt.__lab||(rt.width<=Math.ceil(film.frame.width/16)+1?'scatter':rt.width<=Math.ceil(film.frame.width/4)+1?'highlight':'rt'+rt.width)
renderer.render=(s,c)=>{
 if(!__timing||!__tq)return __render(s,c)
 const q=__gl.createQuery();__gl.beginQuery(__tq.TIME_ELAPSED_EXT,q)
 __render(s,c)
 __gl.endQuery(__tq.TIME_ELAPSED_EXT);__timing.push({label:__label(renderer.getRenderTarget()),q})
}
const __fx=labEffects(renderer,film,u,camera,scene)
const __on=new Set()
// near variant: the 32 lamps that matter most to what the eye sees (front of the camera, close, strong).
const __lamps=light.lamps,__fwd=new T.Vector3()
globalThis.labNearGain=globalThis.labNearGain??14
function __pickLamps(){
 if(!u.labLampP)return
 camera.getWorldDirection(__fwd);const E=camera.position,cand=[]
 for(let i=0;i<__lamps.length;i+=9){
  const dx=__lamps[i]-E.x,dy=__lamps[i+1]-E.y,dz=__lamps[i+2]-E.z,d2=dx*dx+dy*dy+dz*dz
  if(d2>220*220)continue
  const d=Math.sqrt(d2),ahead=(dx*__fwd.x+dy*__fwd.y+dz*__fwd.z)/Math.max(d,1e-3)
  const R=Math.min(40,8+3*__lamps[i+3])
  if(ahead<-.2&&d>R)continue
  cand.push([__lamps[i+7]*Math.min(1,__lamps[i+3]/2+.3)/(1+d2/400),i,R])
 }
 cand.sort((a,b)=>b[0]-a[0])
 const P=u.labLampP.value,C=u.labLampC.value,g=globalThis.labNearGain
 // designed lights (e.g. floodlights at a portico) take the first slots: [x,y,z,R,r,g,b,power]
 const extra=globalThis.labExtra??[]
 extra.forEach((e,k)=>{P[k].set(e[0],e[1],e[2],e[3]);C[k].set(e[4]*e[7]*g,e[5]*e[7]*g,e[6]*e[7]*g,1)})
 for(let k=extra.length;k<32;k++){const c=cand[k-extra.length];if(!c){P[k].set(0,-1e5,0,1);C[k].set(0,0,0,0);continue}
  const i=c[1],pw=__lamps[i+7]*g*Math.min(1,__lamps[i+3]/2+.3)
  P[k].set(__lamps[i],__lamps[i+1],__lamps[i+2],c[2]);C[k].set(__lamps[i+4]*pw,__lamps[i+5]*pw,__lamps[i+6]*pw,0)}
}
function __frame(){
 __pickLamps()
 heavens.position.copy(camera.position)
 express.position.x=u.nose.value=((u.clock.value*expressSpeed+299)%routeLength)-260
 film.render(scene,camera)
 for(const k of __on)for(let r=0;r<(globalThis.labRepeat??1);r++)__fx[k]?.render()
}
// Family of a drawable: what kind of surface it is, for the luminance census.
function __family(o){
 const m=[].concat(o.material)[0];if(!m)return null
 if(m.transparent||m.blending===T.AdditiveBlending||m.depthWrite===false)return null // halos, beams, rain, sky: not surfaces
 let civic=false;for(let a=o;a;a=a.parent)if(/^civic/.test(a.name||''))civic=true
 const d=m.defines||{}
 const kind=d.IVORY?'ivory':d.AVENUE?'towers':d.RAIL?'rail':d.ENGINE?'train':d.TERRACE?'terrace':d.CLOTH?'cloth':d.BUILDING?(d.ROADS?'roads':'building'):'other'
 return civic?'civic-'+kind:kind
}
const __FAM=['sky']
const __maskMat=new Map()
function __maskMaterial(id){
 if(!__maskMat.has(id))__maskMat.set(id,new T.ShaderMaterial({side:T.DoubleSide,
  vertexShader:'#include <common>\nvoid main(){\n#include <begin_vertex>\n#include <project_vertex>\n}',
  fragmentShader:`void main(){gl_FragColor=vec4(${(id/255).toFixed(6)},0.,0.,1.);}`}))
 return __maskMat.get(id)
}
function __read(){
 const w=__gl.drawingBufferWidth,h=__gl.drawingBufferHeight,px=new Uint8Array(w*h*4)
 __gl.readPixels(0,0,w,h,__gl.RGBA,__gl.UNSIGNED_BYTE,px)
 return {w,h,px}
}
// Draw the scene straight to the canvas with each surface replaced by its family id (sky = 0).
function __maskPass(){
 const swaps=[]
 scene.traverse(o=>{
  if(!o.isMesh&&!o.isPoints&&!o.isLine)return
  const f=__family(o)
  if(f===null){if(o.visible){swaps.push([o,'v']);o.visible=false}return}
  let id=__FAM.indexOf(f);if(id<0){__FAM.push(f);id=__FAM.length-1}
  swaps.push([o,o.material]);o.material=__maskMaterial(id)
 })
 const bg=scene.background;scene.background=new T.Color(0,0,0)
 renderer.setRenderTarget(null);__render(scene,camera)
 const r=__read()
 scene.background=bg
 for(const [o,m] of swaps){if(m==='v')o.visible=true;else o.material=m}
 const ids=new Uint8Array(r.w*r.h);for(let i=0;i<ids.length;i++)ids[i]=r.px[i*4]
 return {w:r.w,h:r.h,ids}
}
// Draw the scene straight to the canvas with paint() materials writing their base colour (tone).
function __albedoPass(){
 const changed=[]
 scene.traverse(o=>{for(const m of [].concat(o.material||[])){if(m.isShaderMaterial&&m.fragmentShader.includes('LAB_ALBEDO')&&!m.defines?.LAB_ALBEDO){m.defines={...m.defines,LAB_ALBEDO:1};m.needsUpdate=true;changed.push(m)}}})
 const hidden=[];scene.traverse(o=>{if((o.isMesh||o.isPoints)&&__family(o)===null&&o.visible){hidden.push(o);o.visible=false}})
 renderer.setRenderTarget(null);__render(scene,camera)
 const r=__read()
 hidden.forEach(o=>o.visible=true)
 for(const m of changed){const d={...m.defines};delete d.LAB_ALBEDO;m.defines=d;m.needsUpdate=true}
 return r
}
// sRGB-encoded byte -> linear
const __lin=new Float32Array(256).map((_,i)=>{const c=i/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4})
function __lum(px,i){return .2126*__lin[px[i]]+.7152*__lin[px[i+1]]+.0722*__lin[px[i+2]]}
function __luma(px,i){return (.2126*px[i]+.7152*px[i+1]+.0722*px[i+2])/255}
window.lab={
 THREE:T,
 pose(v){
  if(!__labFrozen){__labFrozen=true;tick=()=>{}}
  flying=false;walking=false;bird.root.visible=false;south.visible=true
  if(v.clock!=null)u.clock.value=v.clock
  updateWind(u,u.clock.value)
  camera.position.fromArray(v.eye);camera.zoom=1;camera.fov=v.fov??59
  camera.lookAt(new T.Vector3(...v.at));camera.updateProjectionMatrix()
  __frame()
  return camera.position.toArray()
 },
 frame:__frame,
 effects:Object.keys(__fx),
 enable(list){__on.clear();for(const k of list)if(__fx[k])__on.add(k);else throw new Error('no effect '+k)},
 set(k,v){globalThis[k]=v},
 rain(mode){setWeather(mode,true)},
 noRain(){let n=0;scene.traverse(o=>{if(o.material?.uniforms?.rainDrift&&o.material.blending===T.AdditiveBlending){o.visible=false;n++}});return n},
 info(){renderer.info.autoReset=false;renderer.info.reset();renderer.setRenderTarget(film.frame);__render(scene,camera);renderer.setRenderTarget(null);renderer.info.autoReset=true;const i=renderer.info;return {calls:i.render.calls,triangles:i.render.triangles,programs:i.programs?.length,geometries:i.memory.geometries,textures:i.memory.textures,frame:[film.frame.width,film.frame.height,film.frame.samples,film.frame.texture.type]}},
 // Luminance census of the last frame by surface family. Must be called right after a frame (same task).
 census(){
  __frame()
  const img=__read()
  const mask=__maskPass()
  const alb=__albedoPass()
  __frame()
  const n=img.w*img.h,acc={}
  const hist=new Uint32Array(64)
  let clip=0
  for(let i=0;i<n;i++){
   const f=__FAM[mask.ids[i]]||'?',a=acc[f]??={px:0,lum:0,luma:0,alb:0,albLuma:0,hi:0,lums:[]}
   const L=__lum(img.px,i*4),Y=__luma(img.px,i*4)
   a.px++;a.lum+=L;a.luma+=Y;if(Y>.85)a.hi++
   if((i&7)===0)a.lums.push(Y)
   a.alb+=__lum(alb.px,i*4);a.albLuma+=__luma(alb.px,i*4)
   hist[Math.min(63,Y*64|0)]++
   if(Math.max(img.px[i*4],img.px[i*4+1],img.px[i*4+2])>=254)clip++
  }
  const out={}
  for(const [f,a] of Object.entries(acc)){
   a.lums.sort((x,y)=>x-y)
   const q=p=>a.lums[Math.min(a.lums.length-1,Math.floor(p*a.lums.length))]??0
   out[f]={share:+(a.px/n).toFixed(4),luma:+(a.luma/a.px).toFixed(4),lum:+(a.lum/a.px).toFixed(5),p50:+q(.5).toFixed(3),p95:+q(.95).toFixed(3),
    hi:+(a.hi/a.px).toFixed(4),albLuma:+(a.albLuma/a.px).toFixed(4),gain:+((a.luma/a.px)/Math.max(1e-4,a.albLuma/a.px)).toFixed(3),albLin:+(a.alb/a.px).toFixed(4),gainLin:+((a.lum/a.px)/Math.max(1e-5,a.alb/a.px)).toFixed(3)}
  }
  let tot=0;for(let i=0;i<n;i++)tot+=__luma(img.px,i*4)
  return {w:img.w,h:img.h,meanLuma:+(tot/n).toFixed(4),clip:+(clip/n).toFixed(5),families:out,hist:[...hist]}
 },
 // Rendered frame minus a second one (e.g. rain on vs off): fills window.__labA/B and returns stats.
 grab(){__frame();const r=__read();return r},
 // GPU time per pass, median over n frames (EXT_disjoint_timer_query_webgl2), plus CPU submit time.
 async time(n=40){
  if(!__tq)return {error:'no timer query'}
  const frames=[],cpu=[]
  for(let k=0;k<n+6;k++){
   __timing=[];const t0=performance.now();__frame();const t1=performance.now();if(k>=6){frames.push(__timing);cpu.push(t1-t0)};__timing=null
   await new Promise(r=>requestAnimationFrame(r))
  }
  for(let k=0;k<60;k++){await new Promise(r=>requestAnimationFrame(r));if(frames.every(f=>f.every(e=>__gl.getQueryParameter(e.q,__gl.QUERY_RESULT_AVAILABLE))))break}
  const disjoint=__gl.getParameter(__tq.GPU_DISJOINT_EXT)
  const per={},totals=[]
  for(const f of frames){
   let tot=0;const sums={}
   for(const e of f){const ns=__gl.getQueryParameter(e.q,__gl.QUERY_RESULT);__gl.deleteQuery(e.q);sums[e.label]=(sums[e.label]||0)+ns/1e6;tot+=ns/1e6}
   for(const [k,v] of Object.entries(sums))(per[k]??=[]).push(v)
   totals.push(tot)
  }
  const med=a=>{a=[...a].sort((x,y)=>x-y);return +a[a.length>>1].toFixed(3)}
  const out={disjoint,gpuTotal:med(totals),cpuSubmit:med(cpu)}
  for(const [k,v] of Object.entries(per))out[k]=med(v)
  return out
 },
 // Wall-clock ms per frame, GPU-synchronised by a 1-pixel read-back after n back-to-back frames.
 // mode 'full' = the game's frame + enabled lab effects; 'scene' = only the geometry pass into the frame target.
 wall(n=20,mode='full'){
  const px=mode==='scene'&&film.frame.texture.type===T.HalfFloatType?new Uint16Array(4):new Uint8Array(4),one=()=>{if(mode==='scene'){renderer.setRenderTarget(film.frame);__render(scene,camera);renderer.setRenderTarget(null)}else __frame()}
  const sync=()=>{if(mode==='scene')renderer.readRenderTargetPixels(film.frame,0,0,1,1,px);else __gl.readPixels(0,0,1,1,__gl.RGBA,__gl.UNSIGNED_BYTE,px)}
  one();sync();one();sync()
  const runs=[]
  for(let r=0;r<3;r++){const t0=performance.now();for(let i=0;i<n;i++)one();sync();runs.push((performance.now()-t0)/n)}
  runs.sort((a,b)=>a-b);return +runs[1].toFixed(3)
 },
 // Isolated cost of one lab effect: the game's frame is drawn once, then only the effect n times.
 fxWall(name,n=40){
  const px=new Uint8Array(4),sync=()=>__gl.readPixels(0,0,1,1,__gl.RGBA,__gl.UNSIGNED_BYTE,px)
  __frame();sync();const fx=__fx[name];fx.render();sync()
  const runs=[]
  for(let r=0;r<5;r++){const t0=performance.now();for(let i=0;i<n;i++)fx.render();sync();runs.push((performance.now()-t0)/n)}
  runs.sort((a,b)=>a-b);return +runs[2].toFixed(3)
 },
 // Scene data for the WebGPU prototype (proto/webgpu-clustered): lamps (9 floats) and solid boxes (15 floats), base64.
 dump(){const b=a=>{const u8=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);let s='';for(let i=0;i<u8.length;i+=32768)s+=String.fromCharCode.apply(null,u8.subarray(i,i+32768));return btoa(s)}
  const o=light.occluders();return {lamps:b(new Float32Array(light.lamps)),boxes:b(new Float32Array(o.boxes))}},
 // The rain's own light (streaks, curtains, impacts): frame with them minus frame without.
 // uniformity: coefficient of variation of the added light over a 16x9 grid of screen blocks
 // (low = an even veil over the screen; high = rain shows where the light is).
 // dark: share of the added light that lands on pixels that are dark without rain (luma < .06).
 rainDiff(){
  const meshes=[];scene.traverse(o=>{const m=o.material;if(m&&m.blending===T.AdditiveBlending&&o.visible&&String(m.vertexShader+m.fragmentShader).includes('rainTop('))meshes.push(o)}) // streaks, curtains, impacts (not lamp halos, which share the uniforms)
  __frame();const A=__read();meshes.forEach(o=>o.visible=false);__frame();const B=__read();meshes.forEach(o=>o.visible=true)
  const n=A.w*A.h,blocks=new Float64Array(16*9);let tot=0,dark=0,darkPx=0
  for(let i=0;i<n;i++){const d=Math.max(0,__luma(A.px,i*4)-__luma(B.px,i*4)),b=__luma(B.px,i*4);tot+=d;if(b<.06){dark+=d;darkPx++}
   const x=(i%A.w)*16/A.w|0,y=((i/A.w)|0)*9/A.h|0;blocks[y*16+x]+=d}
  let m=0;for(const v of blocks)m+=v;m/=blocks.length;let vr=0;for(const v of blocks)vr+=(v-m)**2;vr/=blocks.length
  return {meshes:meshes.length,added:+(tot/n).toFixed(5),cv:+(Math.sqrt(vr)/Math.max(m,1e-9)).toFixed(3),darkShare:+(dark/Math.max(tot,1e-9)).toFixed(3),darkPx:+(darkPx/n).toFixed(3)}
 },
 probeFx(name){__frame();const t=__fx[name].target;if(!t)return null;const n=t.width*t.height,b=new Uint16Array(n*4);renderer.readRenderTargetPixels(t,0,0,t.width,t.height,b)
  const h=x=>{const e=(x>>10)&31,m=x&1023,sg=x>>15?-1:1;return e===31?(m?NaN:sg*Infinity):e?sg*2**(e-15)*(1+m/1024):sg*2**-14*(m/1024)}
  let nan=0,mx=[0,0,0,0],sum=[0,0,0,0];for(let i=0;i<n*4;i++){const v=h(b[i]);if(!isFinite(v)){nan++;continue}mx[i&3]=Math.max(mx[i&3],v);sum[i&3]+=v}
  return {w:t.width,h:t.height,nan,max:mx.map(v=>+v.toFixed(4)),mean:sum.map(v=>+(v/n).toFixed(4))}},
 lamps(){return Array.from(light.lamps)},
 occluders(){const o=light.occluders();return {boxes:o.boxes?.length,faces:o.faces?.length,sample:o.boxes?.[0]}},
}
