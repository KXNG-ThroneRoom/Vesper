// In-page audit library (r8). Injected into the audit page after boot (tools/audit/page.mjs).
// window.__audit:
//   idPass(camera,S)   renders object IDs + linear depth with every material's own vertex shader and
//                      discards (only the output colour is replaced), returns {ids:Uint32Array, dist:Float32Array}
//   probe(eye,{S,step,R,faces}) six cube faces from eye: visible depth vs world.cast distance per ray
//   entries            id -> description of the mesh that drew it
//   shaderAudit()      active uniforms per program vs the material's bound uniforms
(()=>{
const {T,scene,renderer,camera,world,u}=window.__A
const entries=[null] // id 0 = nothing
const meshId=new Map()
function describe(o){
 const path=[];let p=o
 while(p&&p!==scene){path.unshift((p.name||p.type)+(p.parent===scene?'#'+scene.children.indexOf(p):''));p=p.parent}
 const m=Array.isArray(o.material)?o.material[0]:o.material
 const defs=Object.keys(m?.defines||{}).filter(k=>!/^(BUS_PAINT|PANES)$/.test(k)).join(',')
 return {path:path.join('/'),geom:o.geometry?.type,inst:o.isInstancedMesh?o.count:(o.geometry?.instanceCount??0),defs,mat:m?.type,name:m?.name||''}
}
const declare='uniform vec3 auditId;\n'
function patchFrag(src,glsl3){
 const out=glsl3?(src.match(/out\s+(?:highp\s+|mediump\s+|lowp\s+)?vec4\s+(\w+)\s*;/)||[])[1]:'gl_FragColor'
 if(!out)return null
 const set=`${out}=vec4(auditId,1.);`
 let s=src.replace(/return\s*;/g,`{${set}return;}`)
 const end=s.lastIndexOf('}')
 s=s.slice(0,end)+set+'\n'+s.slice(end)
 // after any precision line (raw shaders) or at the top
 const pm=s.match(/^\s*precision[^\n]*\n/m)
 if(pm){const i=s.indexOf(pm[0])+pm[0].length;s=s.slice(0,i)+declare+s.slice(i)}else s=declare+s
 return s
}
const idMats=new WeakMap(),broken=new Set()
function idMaterial(o,m,id){
 const key=m
 let byMesh=idMats.get(o);if(!byMesh){byMesh=new Map();idMats.set(o,byMesh)}
 if(byMesh.has(key))return byMesh.get(key)
 const col=new T.Vector3((id&255)/255,((id>>8)&255)/255,((id>>16)&255)/255)
 let n
 if(m.isShaderMaterial){
  const uni={};for(const k in m.uniforms)uni[k]=m.uniforms[k];uni.auditId={value:col}
  const frag=patchFrag(m.fragmentShader,m.glslVersion===T.GLSL3)
  if(!frag){broken.add(entries[id].path);byMesh.set(key,null);return null}
  const C=m.isRawShaderMaterial?T.RawShaderMaterial:T.ShaderMaterial
  n=new C({uniforms:uni,vertexShader:m.vertexShader,fragmentShader:frag,defines:{...(m.defines||{})},side:m.side,glslVersion:m.glslVersion})
  n.extensions={...(m.extensions||{})}
  const obc=m.onBeforeCompile
  if(obc&&obc!==T.Material.prototype.onBeforeCompile){
   n.onBeforeCompile=function(sh,r){obc.call(m,sh,r);sh.uniforms.auditId=uni.auditId
    // the original patch rewrote main; make sure the id write is still last
    const f=patchFrag(sh.fragmentShader.replace(declare,'').replace(/\{gl_FragColor=vec4\(auditId,1\.\);return;\}/g,'return;').replace(/gl_FragColor=vec4\(auditId,1\.\);\n\}/,'}'),false);if(f)sh.fragmentShader=f}
   n.customProgramCacheKey=()=>'audit|'+(m.customProgramCacheKey?.()||'')
  }
 }else{
  // built-in material: one program per mesh, the id baked in as a constant
  n=m.clone()
  const c3=`const vec3 auditId=vec3(${col.x.toFixed(6)},${col.y.toFixed(6)},${col.z.toFixed(6)});\n`
  n.onBeforeCompile=sh=>{const f=patchFrag(sh.fragmentShader,false);if(f)sh.fragmentShader=f.replace(declare,c3)}
  n.customProgramCacheKey=()=>'audit-builtin-'+id
 }
 n.blending=T.NoBlending;n.transparent=false;n.depthWrite=true;n.depthTest=m.depthTest;n.colorWrite=true
 n.toneMapped=false;n.fog=false
 byMesh.set(key,n)
 return n
}
function swapIn(){
 const saved=[]
 scene.traverse(o=>{
  if(!o.material||!(o.isMesh||o.isPoints||o.isLine||o.isSprite))return
  const mats=Array.isArray(o.material)?o.material:[o.material]
  const drop=m=>!m.depthWrite||m.visible===false||m.blending===T.AdditiveBlending
  if(mats.every(drop)){saved.push([o,'visible',o.visible]);o.visible=false;return}
  let id=meshId.get(o)
  if(id==null){id=entries.length;entries.push(describe(o));meshId.set(o,id)}
  const repl=mats.map(m=>drop(m)?null:idMaterial(o,m,id))
  if(repl.every(r=>!r)){saved.push([o,'visible',o.visible]);o.visible=false;return}
  const hide=new T.MeshBasicMaterial({visible:false})
  saved.push([o,'material',o.material])
  o.material=Array.isArray(o.material)?repl.map(r=>r||hide):repl[0]
 })
 return ()=>{for(let i=saved.length-1;i>=0;i--){const [o,k,v]=saved[i];o[k]=v}}
}
let tgt=null,lin=null,linMat=null,quad=null,qcam=null,S0=''
function targets(W,H){
 if(W+'x'+H===S0)return
 tgt?.dispose();lin?.dispose()
 tgt=new T.WebGLRenderTarget(W,H,{type:T.UnsignedByteType,minFilter:T.NearestFilter,magFilter:T.NearestFilter,samples:0})
 tgt.depthTexture=new T.DepthTexture(W,H,T.FloatType)
 lin=new T.WebGLRenderTarget(W,H,{type:T.FloatType,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:false})
 linMat=new T.ShaderMaterial({uniforms:{dt:{value:tgt.depthTexture},near:{value:.24},far:{value:4600}},
  vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:'uniform sampler2D dt;uniform float near,far;varying vec2 v;void main(){float d=texture2D(dt,v).x;float z=d>=1.?-1.:(near*far)/(far-(far-near)*d);gl_FragColor=vec4(z,0.,0.,1.);}'})
 quad=new T.Mesh(new T.PlaneGeometry(2,2),linMat);qcam=new T.OrthographicCamera(-1,1,1,-1,0,1)
 S0=W+'x'+H
}
function idPass(cam,S,H=S){
 const W=S;targets(W,H)
 const restore=swapIn()
 const prevBg=scene.background,prevClear=renderer.getClearColor(new T.Color()),prevA=renderer.getClearAlpha()
 try{
  renderer.setClearColor(0,0)
  const at=renderer.toneMapping;renderer.toneMapping=T.NoToneMapping
  renderer.setRenderTarget(tgt);renderer.clear();renderer.render(scene,cam)
  linMat.uniforms.near.value=cam.near;linMat.uniforms.far.value=cam.far
  renderer.setRenderTarget(lin);renderer.render(quad,qcam)
  renderer.setRenderTarget(null);renderer.toneMapping=at
  const c=new Uint8Array(W*H*4),d=new Float32Array(W*H*4)
  renderer.readRenderTargetPixels(tgt,0,0,W,H,c)
  renderer.readRenderTargetPixels(lin,0,0,W,H,d)
  const ids=new Uint32Array(W*H),dist=new Float32Array(W*H)
  for(let i=0;i<W*H;i++){ids[i]=c[i*4]|(c[i*4+1]<<8)|(c[i*4+2]<<16);dist[i]=d[i*4]}
  return {ids,viewZ:dist}
 }finally{
  restore();renderer.setClearColor(prevClear,prevA);scene.background=prevBg
 }
}
const FACES=[[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,-1,0],[0,1,0]]
const pc=new T.PerspectiveCamera(90,1,.24,4600)
const A=new T.Vector3(),B=new T.Vector3(),D=new T.Vector3()
// The finished frame (film: scene + lens) at S x S from cam, read back as RGBA8.
// skyOnly: everything but the sky dome hidden, i.e. what the eye would see if no surface were there.
const {film,heavens}=window.__A
let lookS=0
function look(cam,S,skyOnly=false){
 const gl=renderer.getContext()
 if(lookS!==S){renderer.setPixelRatio(1);renderer.setSize(S,S,false);film.resize(S,S,0);lookS=S}
 const saved=[]
 scene.traverse(o=>{if(!o.material||!o.visible)return
  const ms=[].concat(o.material)
  const glow=ms.every(m=>!m.depthWrite||m.blending===T.AdditiveBlending)
  if(o===heavens||heavens.children?.includes?.(o))return
  if(skyOnly||glow){if(o.parent===heavens)return;saved.push(o);o.visible=false}})
 try{
  film.render(scene,cam)
  const px=new Uint8Array(S*S*4);gl.readPixels(0,0,S,S,gl.RGBA,gl.UNSIGNED_BYTE,px)
  return px
 }finally{for(const o of saved)o.visible=true}
}
// world.cast over a long ray queries a huge bounding box; march it in short segments instead.
const P0=new T.Vector3(),P1=new T.Vector3()
function castRay(o,d,len,seg=24){
 for(let s=0;s<len;s+=seg){
  const e=Math.min(len,s+seg);P0.copy(d).multiplyScalar(s).add(o);P1.copy(d).multiplyScalar(e).add(o)
  const h=world.cast(P0,P1,.05);if(h)return {dist:s+h.t*(e-s),normal:h.normal}
 }
 return null
}
const lum=(p,k)=>(.2126*p[k*4]+.7152*p[k*4+1]+.0722*p[k*4+2])/255
// One probe: for every sampled ray, the visible distance (first opaque, depth-writing fragment)
// against the collision distance (world.cast with a 5 cm sphere). Returns counts and mismatches.
// Where both agree (a drawn solid), it also measures how far the drawn surface stands out from the
// bare sky/fog behind it in the finished frame: Weber contrast |L - Lsky| / (Lsky + .01).
function probe(eye,{S=192,step=2,R=300,faces=6,minGap=1.5,rel=.03,colour=true}={}){
 const out={eye,rays:0,agree:0,bothFar:0,ghost:0,phantom:0,ghosts:[],phantoms:[],unknownId:0,bands:{},faint:[]}
 pc.position.fromArray(eye)
 for(let f=0;f<faces;f++){
  const dir=FACES[f]
  pc.up.set(0,1,0);if(Math.abs(dir[1])>.5)pc.up.set(0,0,-1)
  pc.lookAt(eye[0]+dir[0],eye[1]+dir[1],eye[2]+dir[2]);pc.updateMatrixWorld();pc.updateProjectionMatrix()
  const {ids,viewZ}=idPass(pc,S)
  const full=colour?look(pc,S):null,bare=colour?look(pc,S,true):null
  for(let j=step>>1;j<S;j+=step)for(let i=step>>1;i<S;i+=step){
   const k=j*S+i,nx=(i+.5)/S*2-1,ny=(j+.5)/S*2-1
   D.set(nx,ny,-1).applyQuaternion(pc.quaternion);const len=D.length();D.divideScalar(len)
   const vz=viewZ[k],dv=vz<0?Infinity:vz*len
   A.fromArray(eye)
   const h=castRay(A,D,Math.min(R,dv+Math.max(minGap,rel*dv)+1)),dc=h?h.dist:Infinity
   out.rays++
   if(ids[k]>=entries.length)out.unknownId++
   if(dv>R&&dc>R){out.bothFar++;continue}
   const tol=Math.max(minGap,rel*Math.min(dv,dc))
   if(Math.abs(dv-dc)<=tol){out.agree++
    if(colour){
     const y=eye[1]+D.y*dc,band=Math.floor(y/20)*20,L=lum(full,k),L0=lum(bare,k)
     const dmax=Math.max(Math.abs(full[k*4]-bare[k*4]),Math.abs(full[k*4+1]-bare[k*4+1]),Math.abs(full[k*4+2]-bare[k*4+2]))
     const w=Math.abs(L-L0)/(L0+.01),faint=w<.1&&dmax<=4
     const b=out.bands[band]||(out.bands[band]={n:0,faint:0,w:[]});b.n++;if(faint)b.faint++;if(b.w.length<400&&((i+j)&7)===0)b.w.push(+w.toFixed(3))
     if(faint&&dc<120){const p=D.clone().multiplyScalar(dc).add(A);out.faint.push([+p.x.toFixed(1),+p.y.toFixed(1),+p.z.toFixed(1),+dc.toFixed(1),ids[k]])}
    }
    continue}
   if(dc<dv){out.ghost++;const p=D.clone().multiplyScalar(dc).add(A);out.ghosts.push([+p.x.toFixed(1),+p.y.toFixed(1),+p.z.toFixed(1),+dc.toFixed(1),dv===Infinity?-1:+dv.toFixed(1),ids[k],h.normal.y>.7?1:h.normal.y<-.7?-1:0])}
   else{out.phantom++;const p=D.clone().multiplyScalar(dv).add(A);out.phantoms.push([+p.x.toFixed(1),+p.y.toFixed(1),+p.z.toFixed(1),+dv.toFixed(1),dc===Infinity?-1:+dc.toFixed(1),ids[k]])}
  }
 }
 return out
}
// Save one probe face as a side-by-side PNG source: full frame, bare sky, ID false colour (RGBA8 arrays).
function faceImages(eye,f,S=256){
 const dir=FACES[f];pc.position.fromArray(eye)
 pc.up.set(0,1,0);if(Math.abs(dir[1])>.5)pc.up.set(0,0,-1)
 pc.lookAt(eye[0]+dir[0],eye[1]+dir[1],eye[2]+dir[2]);pc.updateMatrixWorld();pc.updateProjectionMatrix()
 const {ids,viewZ}=idPass(pc,S)
 return {full:[...look(pc,S)],bare:[...look(pc,S,true)],ids:[...ids],viewZ:[...viewZ]}
}
// Free air: no collision box (city, Undercity proxies) within r of p, and no contact for a sphere
// of radius r nudged 1 cm (world.cast cannot see a centre already deep inside a box).
let occBoxes=null
function freeAt(p,r=4){
 if(!occBoxes)occBoxes=window.__A.light.occluders().boxes
 const b=occBoxes
 for(let i=0;i<b.length;i+=15){
  const dx=p[0]-b[i],dy=p[1]-b[i+1],dz=p[2]-b[i+2];let inside=true
  for(let k=0;k<3&&inside;k++){if(Math.abs(dx*b[i+3+k*3]+dy*b[i+4+k*3]+dz*b[i+5+k*3])>b[i+12+k]+r)inside=false}
  if(inside)return false
 }
 A.fromArray(p);B.set(p[0],p[1]+.01,p[2]);return !world.cast(A,B,r)
}

// Shader audit: compare each linked program's active uniforms with what its materials bind.
function shaderAudit(){
 const gl=renderer.getContext(),res=[]
 const builtins=new Set(['modelMatrix','modelViewMatrix','projectionMatrix','viewMatrix','normalMatrix','cameraPosition','isOrthographic','logDepthBufFC','boneTexture','toneMappingExposure','bindMatrix','bindMatrixInverse','morphTargetBaseInfluence','morphTargetInfluences','morphTargetsTexture','morphTargetsTextureSize','cameraNear','cameraFar'])
 const seen=new Map()
 scene.traverse(o=>{const ms=[].concat(o.material||[]);for(const m of ms){const p=renderer.properties.get(m);const prog=p.currentProgram;if(!prog)continue
  const key=prog.id;let e=seen.get(key);if(!e){e={prog,mats:new Set(),meshes:[]};seen.set(key,e)}e.mats.add(m);if(e.meshes.length<4)e.meshes.push(describe(o).path)}})
 for(const {prog,mats,meshes} of seen.values()){
  const program=prog.program,n=gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS),act=[]
  for(let i=0;i<n;i++){const a=gl.getActiveUniform(program,i);act.push({name:a.name.replace(/\[0\]$/,''),type:a.type})}
  for(const m of mats){
   const p=renderer.properties.get(m),bound=p.uniforms||m.uniforms||{}
   const missing=[],nulls=[]
   for(const a of act){
    const base=a.name.split(/[.[]/)[0]
    if(builtins.has(base)||base==='auditId')continue
    if(!m.isShaderMaterial)continue // three binds built-in material uniforms itself
    const v=bound[base]
    if(v===undefined)missing.push(base+(a.type===gl.SAMPLER_2D||a.type===gl.SAMPLER_3D||a.type===gl.SAMPLER_2D_ARRAY?' (sampler)':''))
    else if(v.value==null)nulls.push(base)
   }
   if(missing.length||nulls.length)res.push({program:prog.name||prog.cacheKey?.slice(0,40),id:prog.id,material:m.type+(m.name?':'+m.name:''),defines:Object.keys(m.defines||{}).join(','),missing:[...new Set(missing)],nulls:[...new Set(nulls)],meshes})
  }
 }
 return {programs:seen.size,problems:res}
}
window.__audit={entries,castRay,idPass,probe,look,faceImages,freeAt,shaderAudit,describe,broken}
})()
