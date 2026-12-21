import * as T from 'three'
import {windAt} from './wind.js'
import {standardDepth} from './reverse-z.js'

// r6-rain: where the rain can reach.
//
// One orthographic top-down render of the static city at boot writes the height of the highest
// surface over every 0.9 m of the district into a 1024² RG8 texture (2 MB, 16-bit height,
// 1.8 cm steps from y -345 to 860). That one map answers every rain question on the GPU,
// statelessly and without per-drop CPU work:
//  - a drop is still falling while nothing lies above it on its slanted path (rainReach marches
//    a few taps up the wind's slant: everything under a top surface is solid to the map, so a
//    thin bridge deck still shelters the whole column beneath it);
//  - splashes sit on the top surface where the rain reaches it;
//  - eaves are steps in the map: water drips from the high side to the low one;
//  - wet ground ripples only where the rain lands; arcades, bridges and awnings stay dry.
// Multi-layer streets are correct by construction: a lane under a deck is under its top surface.
// Moving things (train, cabs, cars, blimp, gondolas, lift cages, the glider) are left out.

export const RAIN_MAP={x0:-460,x1:460,z0:-860,z1:80,y0:-345,y1:860,w:1024,h:1024}
const {x0,x1,z0,z1,y0,y1,w:W,h:H}=RAIN_MAP
const DY=(y1-y0)/65535
const LAYER=30

// Shared uniform objects. Materials made before the bake (paint, lens) hold these same objects,
// so the baked texture and the per-frame state reach every one of them.
const blank=new T.DataTexture(new Uint8Array(2),1,1,T.RGFormat,T.UnsignedByteType)
blank.needsUpdate=true
export const rainU={
 rainMap:{value:blank},
 rainLean:{value:new T.Vector3()},  // xz: metres sideways per metre fallen (toward the wind); z: rain weight 0..1
 rainEye:{value:new T.Vector3()},   // camera velocity, m/s (smoothed; zero after a cut)
 rainDrift:{value:new T.Vector2()}, // integral of lean over time: the rain field's sideways travel per (m/s of fall)
 rainTime:{value:0},                // a copy of the scene clock for passes without the scene uniforms (lens)
 rainAir:{value:1},                 // r7-polish: the Rain switch, eased: 1 falling, 0 off (streaks, curtains, splashes, spray)
 rainSnow:{value:0},                // snow: the share of drops that fall as flakes (0 rain .. 1 snow; each drop turns at its own moment)
 rainCover:{value:0}                // snow: how much snow lies on open ground and roofs, 0..1 (settles slowly, melts slowly)
}                                   //   (rainLean.z is the ground's weight: it dries out more slowly)
const f=v=>v.toFixed(6)
// GLSL. Uses texelFetch (exact nearest; the map is encoded and never filtered).
//   float rainTop(vec2 xz)                 world y of the highest static surface, -1e4 outside the map
//   float rainReach(vec3 p,vec2 lean,float s0)  1 if rain falling along the slant reaches p, else 0
//      s0: where the march starts above p (0 for a drop in the air, ~.4 for a point on a surface)
//   float rainEdge(vec2 xz)                range of heights in the 3x3 texels around xz (0 on flat ground)
export const rainGLSL=`
 uniform highp sampler2D rainMap;
 uniform vec3 rainLean,rainEye;
 uniform vec2 rainDrift;
 uniform float rainAir,rainSnow,rainCover;
 float rainTop(vec2 xz){
  vec2 uv=(xz-vec2(${f(x0)},${f(z0)}))*vec2(${f(1/(x1-x0))},${f(1/(z1-z0))});
  if(min(uv.x,uv.y)<0.||max(uv.x,uv.y)>=1.)return -1e4;
  vec2 e=floor(texelFetch(rainMap,ivec2(uv*vec2(${W}.,${H}.)),0).rg*255.+.5);
  return ${f(y0)}+(e.x*256.+e.y)*${DY.toFixed(8)};
 }
 float rainReach(vec3 p,vec2 lean,float s0){
  const float S[7]=float[7](0.,1.,2.5,5.,10.,20.,42.);
  for(int i=0;i<7;i++){
   float s=s0+S[i];
   if(rainTop(p.xz-lean*s)>p.y+s+.05)return 0.;
  }
  return 1.;
 }
 // Cheaper: three taps, for wide fragment work (wet ground) where a soft edge is fine.
 float rainReach3(vec3 p,vec2 lean){
  float r=step(rainTop(p.xz-lean*.5),p.y+.6);
  r*=step(rainTop(p.xz-lean*4.),p.y+4.1);
  r*=step(rainTop(p.xz-lean*22.),p.y+22.1);
  return r;
 }
`

let heights=null // Uint16Array W*H, CPU copy of the map (after the async read-back)
export let rainReady=Promise.resolve()
// Highest static surface at (x,z), or -Infinity outside the map / before the bake.
export function rainTopAt(x,z){
 if(!heights)return -Infinity
 const i=Math.floor((x-x0)/(x1-x0)*W),j=Math.floor((z-z0)/(z1-z0)*H)
 if(i<0||j<0||i>=W||j>=H)return -Infinity
 return y0+heights[j*W+i]*DY
}
// CPU mirror of rainReach: does rain falling with `lean` ([x,z] per metre) reach (x,y,z)?
export function rainReachAt(x,y,z,lean=[0,0],s0=0){
 for(const s of [0,1,2.5,5,10,20,42]){
  const t=s0+s
  if(rainTopAt(x-lean[0]*t,z-lean[1]*t)>y+t+.05)return false
 }
 return true
}
// Is the point under open sky? Uses the current shared wind at that point.
export function rainShelter(x,y,z,t=0){
 const [wx,,wz]=windAt(x,y,z,t),m=Math.hypot(wx,wz),k=m>1e-6?Math.min(m*.62,.5)/m:0
 return !rainReachAt(x,y,z,[wx*k,wz*k])
}

// What goes into the map: static, opaque, depth-writing surfaces drawn from their own positions.
function solid(o,skip){
 if(!o.isMesh||skip.has(o))return false
 const m=o.material
 if(!m||Array.isArray(m)||m.transparent||m.depthWrite===false||m.visible===false)return false
 if(o.geometry?.isInstancedBufferGeometry&&!o.isInstancedMesh)return false // GPU-placed (lamps, cars, rain)
 if(o.onBeforeRender!==T.Object3D.prototype.onBeforeRender&&o.name!=='eye')return false // moved every frame (the eye's hook only sets uniforms)
 if(o.isInstancedMesh&&o.count===0)return false
 for(let q=o;q;q=q.parent){
  if(q.visible===false||skip.has(q))return false
  if(/traffic|blimp|gondola|swing|folk|people/.test(q.name))return false
 }
 return true
}

// The bake. One render of the static city from above with a trivial height shader, read back once.
// Returns the milliseconds spent on the main thread (the read-back finishes asynchronously).
export function bakeRain(scene,renderer,exclude=[],reveal=[]){
 const t0=performance.now()
 // Groups hidden at boot but shown in flight (the south city) belong in the map: show them for the bake.
 const shown=reveal.filter(o=>o&&!o.visible);for(const o of shown)o.visible=true
 const skip=new Set(exclude.filter(Boolean))
 const target=new T.WebGLRenderTarget(W,H,{depthBuffer:true,stencilBuffer:false})
 target.texture.generateMipmaps=false
 target.texture.minFilter=target.texture.magFilter=T.NearestFilter
 const mat=new T.ShaderMaterial({side:T.DoubleSide,
  vertexShader:`varying float h;
  void main(){
   vec4 p=vec4(position,1.);
   #ifdef USE_INSTANCING
    p=instanceMatrix*p;
   #endif
   vec4 w=modelMatrix*p;
   h=(w.y-(${f(y0)}))/${f(y1-y0)};
   vec2 uv=(w.xz-vec2(${f(x0)},${f(z0)}))/vec2(${f(x1-x0)},${f(z1-z0)});
   gl_Position=vec4(uv*2.-1.,1.-2.*h,1.);
  }`,
  fragmentShader:`varying float h;
  void main(){
   float v=floor(clamp(h,0.,1.)*65535.+.5);
   gl_FragColor=vec4(floor(v/256.)/255.,mod(v,256.)/255.,0.,1.);
  }`})
 // Culling camera: a symmetric box around the map (the shader places vertices itself).
 const eye=new T.OrthographicCamera(-(x1-x0)/2-8,(x1-x0)/2+8,(z1-z0)/2+8,-(z1-z0)/2-8,0,y1-y0+40)
 eye.position.set((x0+x1)/2,y1+20,(z0+z1)/2);eye.up.set(0,0,-1);eye.lookAt((x0+x1)/2,y0,(z0+z1)/2)
 eye.updateMatrixWorld();eye.layers.set(LAYER)
 scene.updateMatrixWorld(true)
 const marked=[]
 scene.traverse(o=>{if(solid(o,skip)){o.layers.enable(LAYER);marked.push(o)}})
 const prevTarget=renderer.getRenderTarget(),prevOverride=scene.overrideMaterial,prevBg=scene.background
 const clear=new T.Color(),alpha=renderer.getClearAlpha();renderer.getClearColor(clear)
 scene.overrideMaterial=mat;scene.background=null
 // The shader places its own clip depth, -1..1 with the highest surface nearest.
 standardDepth(renderer,()=>{
  renderer.setRenderTarget(target);renderer.setClearColor(0x000000,0);renderer.clear()
  renderer.render(scene,eye)
 })
 const t1=performance.now()
 renderer.setRenderTarget(prevTarget);renderer.setClearColor(clear,alpha)
 scene.overrideMaterial=prevOverride;scene.background=prevBg
 for(const o of marked)o.layers.disable(LAYER)
 for(const o of shown)o.visible=false
 mat.dispose()
 // Frame 0 already reads the render target itself (RGBA8, same encoding in .rg). The read-back
 // runs asynchronously (no GPU stall at boot); then the map shrinks to RG8 and the target with
 // its depth buffer is freed (8 MB transient, 2 MB settled).
 rainU.rainMap.value=target.texture
 const px=new Uint8Array(W*H*4)
 const finish=()=>{
  heights=new Uint16Array(W*H)
  const rg=new Uint8Array(W*H*2)
  for(let i=0,n=W*H;i<n;i++){rg[2*i]=px[4*i];rg[2*i+1]=px[4*i+1];heights[i]=px[4*i]<<8|px[4*i+1]}
  const tex=new T.DataTexture(rg,W,H,T.RGFormat,T.UnsignedByteType)
  tex.minFilter=tex.magFilter=T.NearestFilter;tex.generateMipmaps=false;tex.needsUpdate=true
  rainU.rainMap.value=tex
  target.dispose()
  if(typeof document!=='undefined')document.documentElement.dataset.rainMap='ready'
 }
 const sync=()=>{renderer.readRenderTargetPixels(target,0,0,W,H,px);finish()}
 rainReady=renderer.readRenderTargetPixelsAsync
  ?renderer.readRenderTargetPixelsAsync(target,0,0,W,H,px).then(finish,sync)
  :Promise.resolve().then(sync)
 const ms=performance.now()-t0
 if(typeof document!=='undefined')document.documentElement.dataset.rainBake=ms.toFixed(1)+' ms (draw '+(t1-t0).toFixed(1)+') '+marked.length+' meshes'
 return ms
}

// Per-frame shared state from the camera and the wind. Call once per rendered frame with the
// scene clock (seconds). Camera velocity drives streak motion blur; a cut (teleport, pose) zeroes it.
const last={t:null,p:new T.Vector3()},v=new T.Vector3(),here=new T.Vector3()
export function updateRain(camera,t,weight=1){
 const p=camera.getWorldPosition(here)
 const dt=last.t===null?0:t-last.t
 const eye=rainU.rainEye.value
 if(dt>1e-4&&dt<.5){
  v.subVectors(p,last.p).divideScalar(dt)
  if(v.length()>160)eye.set(0,0,0)
  else eye.lerp(v,1-Math.exp(-dt*12))
 }else if(dt!==0)eye.set(0,0,0)
 last.t=t;last.p.copy(p)
 const [wx,,wz]=windAt(p.x,p.y,p.z,t),m=Math.hypot(wx,wz),k=m>1e-6?Math.min(m*.62,.5)/m:0
 const L=rainU.rainLean.value
 L.set(wx*k,wz*k,weight)
 if(dt>0&&dt<.5){
  const d=rainU.rainDrift.value
  d.x+=L.x*dt;d.y+=L.y*dt
 }
 rainU.rainTime.value=t
}
export {solid as rainSolid} // debug and tools: the filter the bake uses
if(typeof globalThis!=='undefined')globalThis.vesperRain=rainU // inspection tools (tools/rain-fly.mjs)
