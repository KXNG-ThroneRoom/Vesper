import * as T from 'three'
import {depthType,depthSpan,reverseCamera} from './reverse-z.js'

// The city in its own glass (visual-fidelity, Dec 2026).
//
// Dark panes, bronze, iron and wet stone used to mirror one made-up gradient (stone.js gloom()).
// Here the real city is captured once, from a lattice of points in open air, and gloom() looks its
// ray up in the nearest capture: lit crowns, red sky, banners and dark towers where they really are.
//
// One texture, one unit. Every capture is a 128 px octahedral tile in a single 1024² RGBA8 atlas
// (about 5.6 MB with mipmaps). Cube maps would cost a unit each and WebGL2 has no cube arrays; the
// busiest building material already binds 10 of 16 units. Each tile has an 8 px border that repeats
// the fold of the octahedron, so filtering stays clean down to mip 3 (the calmest lobe used here).
//   rgb  the painted city as seen from the tile's point (before the lens), bright parts weighted up
//   a    distance to what was seen, D/(D+80), used to correct the parallax
//
// The capture starts when the lamp bake is done, draws one 96 px cube face at most every other
// frame, nearest points first, and fades each finished tile in. Until then, and after a lost
// context, gloom() is the old gradient. Reflections are off while capturing (no feedback), and
// everything that moves is left out: a frozen train in a window would be worse than none.
const TILE=128,PAD=8,ACROSS=8,FACE=96,SIZE=TILE*ACROSS
// Lattice: 4 x 4 in plan, 4 levels (floor, canyon, roofs, crowns).
const XS=[-300,-100,100,300],YS=[-292,-150,30,215],ZS=[-660,-460,-260,-60]
const COUNT=XS.length*YS.length*ZS.length
// The plaza floor (y 75) lies between two levels: its cell looks from above the paving, so the wet
// stone finds the lit colonnades and not the podium underneath.
const SET={"3,2,1":[287,94,-470]}
const FADE=1.6 // seconds

const blank=new T.DataTexture(new Uint8Array(4),1,1);blank.needsUpdate=true
export const reflectU={
 reflAtlas:{value:blank},
 reflProbe:{value:Array.from({length:COUNT},()=>new T.Vector4(0,0,0,0))}, // xyz, readiness 0..1
 reflOn:{value:0}
}
const f=v=>'('+Number(v).toFixed(5)+')'
export const reflectGLSL=`
 uniform sampler2D reflAtlas;
 uniform vec4 reflProbe[${COUNT}];
 uniform float reflOn;
 vec3 reflP=vec3(0.);   // the fragment, set at the top of main()
 float reflK=1.;        // how much of the city this surface shows
 float reflLod=2.;      // breadth of the lobe: 1 polished glass .. 3 rough bronze
 vec4 reflTap(int i,vec3 d,float lod){
  d/=abs(d.x)+abs(d.y)+abs(d.z);
  vec2 o=d.y>=0.?d.xz:(1.-abs(d.zx))*vec2(d.x>=0.?1.:-1.,d.z>=0.?1.:-1.);
  vec2 tile=vec2(float(i%${ACROSS}),float(i/${ACROSS}));
  return textureLod(reflAtlas,(tile*${f(TILE)}+${f(PAD)}+(o*.5+.5)*${f(TILE-2*PAD)})/${f(SIZE)},lod);
 }
 // Where the ray from p meets what the capture saw: guess, read the distance there, correct once.
 vec4 reflFrom(int i,vec3 p,vec3 r,float lod){
  vec4 pr=reflProbe[i];
  if(pr.w<=0.)return vec4(0.);
  vec3 q=p-pr.xyz;
  float a=min(reflTap(i,normalize(q+r*70.),3.).a,.985),D=80.*a/(1.-a);
  float b=dot(q,r),c=dot(q,q)-D*D;
  float t=max(sqrt(max(b*b-c,0.))-b,12.);
  return vec4(reflTap(i,normalize(q+r*t),lod).rgb*2.,1.)*pr.w;
 }
 int reflIndex(ivec3 c){return c.y*${XS.length*ZS.length}+c.z*${XS.length}+c.x;}
 // rgb premultiplied by a = how ready the captures here are.
 vec4 cityMirror(vec3 p,vec3 r,float lod){
  vec3 g=vec3((p.x-${f(XS[0])})/${f(XS[1]-XS[0])},
   p.y<${f(YS[1])}?(p.y-${f(YS[0])})/${f(YS[1]-YS[0])}:p.y<${f(YS[2])}?1.+(p.y-${f(YS[1])})/${f(YS[2]-YS[1])}:2.+(p.y-${f(YS[2])})/${f(YS[3]-YS[2])},
   (p.z-${f(ZS[0])})/${f(ZS[1]-ZS[0])});
  vec3 hi=vec3(${XS.length-1}.,${YS.length-1}.,${ZS.length-1}.);
  g=clamp(g,vec3(0.),hi);
  vec3 base=floor(g+.5),e=g-base,ae=abs(e);
  // One capture over most of a cell; near its nearest side, the two either side of it.
  vec3 ax=ae.x>=ae.y&&ae.x>=ae.z?vec3(1.,0.,0.):ae.y>=ae.z?vec3(0.,1.,0.):vec3(0.,0.,1.);
  float k=.5*smoothstep(.22,.5,dot(ae,ax));
  vec4 c=reflFrom(reflIndex(ivec3(base)),p,r,lod);
  if(k>.004){
   vec3 other=clamp(base+ax*sign(dot(e,ax)),vec3(0.),hi);
   c=mix(c,reflFrom(reflIndex(ivec3(other)),p,r,lod),k);
  }
  return c;
 }
`

// Things that move, or are only light in the air.
const MOVING=/traffic|life-|-life|blimp|smoke|sky-transit|sky-lamps|folk|eye|swing|bake|steam/
const DIRS=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],UPS=[[0,1,0],[0,1,0],[0,0,1],[0,0,-1],[0,1,0],[0,1,0]]

/**
 * createReflection({renderer,draw,still,world,sky,south,spot,samples,focus,ready})
 *  draw     (scene, camera, pass?) the lens's depth and colour passes (src/depth-pass.js)
 *  still    the scene's top-level objects as the architecture left them (movers are filtered here)
 *  samples  () => MSAA samples of the main buffer, so no new GPU pipelines are built mid-flight
 *  ready    () => true once the light bake is done
 * step(now) once per frame, after the main render. Returns true while it needs more frames.
 */
export function createReflection({renderer,draw,still,world,sky,south,spot,samples=()=>0,focus,ready=()=>true}){
 const state={done:false,tiles:0,total:COUNT,ms:0,worst:0}
 if(typeof window!=='undefined')window.vesperReflect=state
 // Test hook: window.vesperReflectMode='off' keeps the gradient (before/after renders).
 if(typeof window!=='undefined'&&window.vesperReflectMode==='off'){state.done=state.off=true;return {step:()=>false,restart(){},state}}
 const fast=typeof window!=='undefined'&&window.vesperReflectMode==='fast' // test hook: no pacing
 const cast=still.filter(o=>o===sky||!MOVING.test(o.name)&&(o.isGroup||o.name)&&(o.visible||o===south))
 // A plain camera: the statues' level of detail follows the last PerspectiveCamera (src/ornament.js).
 const eye=new T.Camera(),near=.6,far=4600
 reverseCamera(renderer,eye)
 {const square=new T.PerspectiveCamera(90,1,near,far);reverseCamera(renderer,square);eye.projectionMatrix.copy(square.projectionMatrix)}
 eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
 let atlas=null,face=null,quad=null,queue=null,job=null,skip=0,fades=[],last=0
 const flat=new T.Camera()
 function open(){
  atlas=new T.WebGLRenderTarget(SIZE,SIZE,{depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter})
  atlas.texture.name='city-reflections'
  face=new T.WebGLRenderTarget(FACE,FACE,{samples:samples()})
  face.depthTexture=new T.DepthTexture(FACE,FACE,depthType(renderer)) // as the main buffer, so its pipelines are reused
  quad??=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({depthTest:false,depthWrite:false,
   uniforms:{shot:{value:null},depth:{value:null},look:{value:new T.Matrix4()},clip:{value:new T.Vector2(near,far)}},
   vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
   // Each texel of the tile (and its border, folded over the edge) finds its direction, then its face.
   fragmentShader:`varying vec2 st;uniform sampler2D shot;uniform highp sampler2D depth;uniform mat4 look;uniform vec2 clip;
   void main(){
    vec2 o=((st*${f(TILE)}-${f(PAD)})/${f(TILE-2*PAD)})*2.-1.;
    if(abs(o.x)>1.)o=vec2(sign(o.x)*2.-o.x,-o.y);
    if(abs(o.y)>1.)o=vec2(-o.x,sign(o.y)*2.-o.y);
    vec3 d=vec3(o.x,1.-abs(o.x)-abs(o.y),o.y);
    if(d.y<0.)d.xz=(1.-abs(d.zx))*vec2(d.x>=0.?1.:-1.,d.z>=0.?1.:-1.);
    d=normalize(d);
    vec3 v=(look*vec4(d,0.)).xyz;
    if(v.z>=0.||max(abs(v.x),abs(v.y))>-v.z*1.0001)discard;
    vec2 uv=.5+.5*v.xy/-v.z;
    float z=texture2D(depth,uv).r;
    float D=clip.x/mix(${depthSpan(renderer,'clip')},z)/-v.z;
    // Lamps and lit rooms keep the weight that an 8-bit frame clipped, so they survive the blur.
    vec3 c=texture2D(shot,uv).rgb;
    gl_FragColor=vec4(c*(.5+.5*dot(c,vec3(.25,.62,.13))),D/(D+80.));
   }`}))
  quad.frustumCulled=false
  quad.material.uniforms.shot.value=face.texture;quad.material.uniforms.depth.value=face.depthTexture
  reflectU.reflAtlas.value=atlas.texture
 }
 function restart(){
  for(const p of reflectU.reflProbe.value)p.set(0,0,0,0)
  reflectU.reflOn.value=0
  atlas?.dispose();face?.dispose();atlas=face=null
  queue=null;job=null;fades=[];queued=building=0;primed=false;round++
  state.done=false;state.tiles=0;state.total=COUNT
 }
 // Open air near the lattice point: the candidate with the widest view, staying near the middle.
 const a=new T.Vector3(),b=new T.Vector3()
 function place(q){
  const [x,y,z]=q.c
  for(const stop=Math.min(22,(q.k??=0)+2);q.k<stop;q.k++){
   const k=q.k
   const an=k*2.39996,ra=k?18+62*Math.sqrt(k/22):0
   a.set(x+Math.cos(an)*ra,y+(k%3-1)*(k?14:0),z+Math.sin(an)*ra)
   let sum=0,min=1e9
   for(let j=0;j<10;j++){
    const t=j*Math.PI/4
    if(j<8)b.set(a.x+Math.cos(t)*150,a.y,a.z+Math.sin(t)*150);else b.set(a.x,a.y+(j===8?150:-150),a.z)
    const h=world.cast(a,b,1),d=(h?h.t:1)*150
    sum+=Math.sqrt(d);min=Math.min(min,d)
    if(min<2.5)break
   }
   if(min<2.5)continue
   const score=sum+3*Math.sqrt(Math.min(min,25))-ra*.12
   if(score>(q.best??-1)){q.best=score;q.at=a.toArray()}
  }
  return q.k===22
 }
 // The first look at the whole city would link every shader and upload every mesh the player has
 // not faced yet (the south district's above all) in one frame. So, one group a frame: start the
 // shader builds, wait for the driver to finish them off the main thread, then draw each group once,
 // unculled. The lens's passes supply the materials, so this is exactly what shoot() draws.
 let queued=0,building=0,primed=false,round=0
 function prime(){
  if(queued===cast.length&&building)return false
  const o=cast[queued%cast.length],compile=queued++<cast.length
  const scene=still[0].parent,kept=renderer.getRenderTarget(),was=o.visible,mine=round,loose=[]
  try{
   o.visible=true;renderer.setRenderTarget(face)
   if(compile)draw(o,eye,(s,c)=>{building++;renderer.compileAsync(s,c,scene).finally(()=>{if(mine===round)building--})})
   else{
    o.traverse(c=>{if(c.frustumCulled){c.frustumCulled=false;loose.push(c)}})
    draw(o,eye)
   }
  }finally{
   for(const c of loose)c.frustumCulled=true
   o.visible=was;renderer.setRenderTarget(kept)
  }
  return queued===2*cast.length
 }
 function shoot(j){
  const kept=renderer.getRenderTarget(),spotC=spot?.value.clone(),clearDepth=renderer.autoClearDepth
  const scene=still[0].parent,shown=scene.children.map(c=>c.visible)
  const skyAt=sky.position.clone()
  try{
   for(const c of scene.children)c.visible=false
   for(const c of cast)c.visible=true
   if(spot)spot.value.set(0,0,0,spotC.w) // the searchlight sweeps; it is not part of the still city
   reflectU.reflOn.value=0
   eye.position.fromArray(j.at);sky.position.copy(eye.position);sky.updateMatrixWorld(true)
   eye.up.fromArray(UPS[j.face]);eye.lookAt(j.at[0]+DIRS[j.face][0],j.at[1]+DIRS[j.face][1],j.at[2]+DIRS[j.face][2])
   eye.updateMatrixWorld(true)
   renderer.autoClearDepth=true
   renderer.setRenderTarget(face);draw(scene,eye) // the lens's own depth and colour passes: the same programs, nothing new to compile
   quad.material.uniforms.look.value.copy(eye.matrixWorldInverse).setPosition(0,0,0)
   const x=j.i%ACROSS*TILE,y=(j.i/ACROSS|0)*TILE
   atlas.viewport.set(x,y,TILE,TILE);atlas.scissor.set(x,y,TILE,TILE);atlas.scissorTest=true
   const clear=renderer.autoClear;renderer.autoClear=false
   renderer.setRenderTarget(atlas);renderer.render(quad,flat)
   renderer.autoClear=clear
  }finally{
   scene.children.forEach((c,i)=>{c.visible=shown[i]})
   if(spot)spot.value.copy(spotC)
   sky.position.copy(skyAt);sky.updateMatrixWorld(true)
   reflectU.reflOn.value=state.tiles?1:0
   renderer.autoClearDepth=clearDepth
   renderer.setRenderTarget(kept)
  }
 }
 function step(now){
  const dt=Math.min(.1,Math.max(0,(now-last)/1000));last=now
  let changed=false
  for(const p of fades){p.w=Math.min(1,p.w+dt/FADE);changed=true}
  if(changed)fades=fades.filter(p=>p.w<1)
  if(state.done)return changed
  if(queue&&!queue.length&&!job){
   if(!fades.length){state.done=true;face.dispose();face=null}
   return true
  }
  if(!ready())return changed
  const t0=performance.now()
  do advance();while(fast&&queue&&(queue.length||job)&&performance.now()-t0<40)
  const ms=performance.now()-t0;state.ms+=ms;state.worst=Math.max(state.worst,ms)
  return true // reduced motion draws only on request: keep asking until the city is in
 }
 function advance(){
  if(!queue){
   open();queue=[]
   YS.forEach((y,j)=>ZS.forEach((z,k)=>XS.forEach((x,i)=>queue.push({i:j*XS.length*ZS.length+k*XS.length+i,c:SET[[i,j,k]]??[x,y,z]}))))
  }else if(!primed){primed=prime()
  }else if(!job){
   const p=focus()
   let n=0,d=1e9
   queue.forEach((q,i)=>{const e=Math.hypot(q.c[0]-p.x,q.c[1]-p.y,q.c[2]-p.z);if(e<d){d=e;n=i}})
   job={...queue.splice(n,1)[0],face:0}
  }else if(job.k!==22){
   if(place(job)&&!job.at){job=null;state.total--} // a cell with no open air keeps the gradient
  }else if(fast||++skip%2){
   shoot(job)
   if(++job.face===6){
    const p=reflectU.reflProbe.value[job.i];p.set(...job.at,.001);fades.push(p)
    state.tiles++;reflectU.reflOn.value=1;job=null
   }
  }
 }
 return {step,restart,state,atlas:()=>atlas}
}
