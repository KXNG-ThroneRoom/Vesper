// Temporal anti-aliasing, off against on, over the same scripted motion at a fixed 60 Hz.
//   node tools/temporal-ab.mjs <out-dir> <case,case|all> [width height]
// Every case drives the real pilot, courier or camera, renders each frame in every mode from the
// same state, and reports, per mode:
//   crawl  pixels (per frame, per million) whose green jumps by more than 24 levels once the last
//          frame has been moved to this frame's camera by depth, over fixed surfaces only
//   shake  mean absolute reprojected difference, in levels
//   sharp  mean gradient of the frame, in levels (lower means softer)
//   error  RMS distance, in levels, of the last frame from the truth
//   lit    brightness of the truth's lit pixels (windows, gilt) as shown, 1 = kept
//   shift  offset from the truth in pixels: a biased reprojection shows here
// The truth is the same instant rendered 36 times over a grid of sub-pixel offsets and averaged.
// Frames listed in 'keep' are written as PNG, for looking at. MODES picks the lenses: off, off2x
// (2x MSAA, today's look), on, on2x, or on:<tune x/y/z/w>/<firm x/y> to try other settings.
// DEPTH=standard runs the usual 24-bit depth instead of the reversed one (src/reverse-z.js).
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdirSync,unlinkSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {startServer} from '../serve.mjs'
const [out='after/temporal',which='all',W='1920',H='1080']=process.argv.slice(2)
mkdirSync(out,{recursive:true})
const CASES={
 opening:{eye:[0,1,-3],at:[0,1,-300],move:[.05,.01,-.05],n:32,keep:[31]},
 skyline:{eye:[70,80,-170],at:[-18,72,-223],move:[-.1,.02,-.1],n:32,keep:[31]},
 chase:{eye:[60,40,-120],at:[0,20,-260],move:[-.08,0,-.25],n:32,keep:[31]},
 street:{eye:[-150,-322,-428],at:[0,-320,-428],move:[.08,0,0],n:32,keep:[31]},
 cars:{eye:[-195,-142,-304],at:[-151,-146,-302],move:[.02,0,0],clock:40,n:32,keep:[30,31]},
 rain:{eye:[1,-321,-24],at:[1,-315,-200],move:[0,0,-.1],rain:1,n:40,keep:[38,39]},
 still:{eye:[0,1,-3],at:[0,0,-300],move:[0,0,0],n:40,keep:[38,39]},
 train:{train:1,n:40,keep:[38,39]},
 cloth:{eye:[14,34,-150],at:[-30,20,-215],move:[-.05,0,-.05],n:32,keep:[30,31]},
 glide:{fly:{from:[60,40,-120],yaw:.35},keys:['a'],n:80,keep:[78,79]},
 dive:{fly:{from:[0,200,-30],yaw:0,pitch:-.6},keys:['s'],n:80,keep:[78,79]},
 cut:{eye:[0,1,-3],at:[0,0,-300],move:[0,0,-.1],cutAt:20,cutTo:[70,80,-170],n:23,keep:[19,20,21,22]},
}
const hooks=`
let __on=false
window.__taa={
 // Stop the page's own loop, which also stops its quality ladder, and hold one size for every case.
 halt(w,h){tick=()=>{};renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix()},
 start(c,modes){
  tick=()=>{};__on=true;this.c=c;this.modes=modes;this.i=0
  u.clock.value=c.clock??30;updateWind(u,u.clock.value)
  weatherSet(c.rain?'rain':'off',true);for(let i=0;i<8;i++)weatherStep()
  flying=walking=false;south.visible=true;bird.root.visible=walker.root.visible=false
  if(c.fly){flying=false;toggleFlight();pilot.launchFrom(c.fly.from,c.fly.yaw??0,c.fly.pitch??0);auto=null;guide=null;keys.clear();for(const k of c.keys||[])keys.add(k)}
  else{camera.zoom=1;camera.fov=59;camera.position.fromArray(c.eye||[0,0,0]);if(c.at)camera.lookAt(...c.at);camera.updateProjectionMatrix()}
  soft=null
  // One lens each, so every mode has its own history of the same frames.
  this.films??={}
  for(const m of modes)if(!this.films[m]){const f=lens(renderer);f.temporal.enabled=m.startsWith('on');f.temporal.watch(scene,[bird.root,walker.root,express]);f.temporal.hero=film.temporal.hero
   this.films[m]=f}
  for(const m of modes){this.films[m].resize(canvas.width,canvas.height,m.endsWith('2x')?2:0);this.films[m].temporal.reset();const t=m.split(':')[1];if(t){const v=t.split('/').map(Number);this.films[m].temporal.tune.fromArray(v);this.films[m].temporal.firm.fromArray(v,4)}}
 },
 step(){
  const c=this.c,i=this.i++
  u.clock.value+=1/60;updateWind(u,u.clock.value);weatherStep()
  if(c.fly){fly(1/60);idle=-1e9}
  else if(c.train){poseTrain(u,u.clock.value);const s=trainState;camera.position.set(s.x+14,s.y+7,s.z+16);if(!this.eye){this.eye=camera.position.clone();this.eye.y+=2}camera.position.copy(this.eye);camera.lookAt(s.x,s.y,s.z);camera.updateProjectionMatrix()}
  else{if(i===c.cutAt){camera.position.fromArray(c.cutTo)}camera.position.add(new T.Vector3(...c.move))}
  camera.updateMatrixWorld();heavens.position.copy(camera.position);poseTrain(u,u.clock.value)
 },
 draw(m){this.films[m].render(scene,camera)},
}
// Reprojected frame-to-frame difference, measured on the finished picture with the unjittered depth.
{
 const gl=()=>renderer.getContext()
 const RT=(type=T.UnsignedByteType)=>new T.WebGLRenderTarget(1,1,{depthBuffer:false,type,minFilter:T.LinearFilter,magFilter:T.LinearFilter})
 const depthRT=new T.WebGLRenderTarget(1,1);depthRT.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType)
 const cam=new T.Camera(),plane=new T.PlaneGeometry(2,2)
 const uni={now:{value:null},was:{value:null},depth:{value:null},mask:{value:null},back:{value:new T.Matrix4()},size:{value:new T.Vector2()},jump:{value:24/255}}
 const mesh=new T.Mesh(plane,new T.ShaderMaterial({uniforms:uni,depthTest:false,depthWrite:false,blending:T.NoBlending,
  vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:\`varying vec2 st;uniform sampler2D now,was,mask;uniform highp sampler2D depth;uniform mat4 back;uniform vec2 size;uniform float jump;
  void main(){
   vec4 p=back*vec4(st*2.-1.,texture2D(depth,st).r\${renderer.state.buffers.depth.getReversed()?'':'*2.-1.'},1.);vec2 q=.5+.5*p.xy/p.w;
   vec4 a=texture2D(now,st);bool inside=min(min(q.x,q.y),min(1.-q.x,1.-q.y))>.002&&texture2D(mask,st).a>.98;
   // the nearest match in a small cross forgives resampling, not a line that vanished
   float best=9.,mean=0.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){float d=abs(a.g-texture2D(was,q+vec2(float(i),float(j))*.5/size).g);best=min(best,d);}
   vec2 e=1./size;float g=length(vec2(texture2D(now,st+vec2(e.x,0.)).g-a.g,texture2D(now,st+vec2(0.,e.y)).g-a.g));
   gl_FragColor=vec4(inside&&best>jump?1.:0.,inside?best:0.,g,inside?1.:0.);}\`}))
 const outRT=RT(T.FloatType),shots={},vp=new T.Matrix4(),prev=new T.Matrix4()
 let first=true
 __taa.depth=()=>{ // the frame's own depth, unjittered, from the plain lens
  const w=canvas.width,h=canvas.height;uni.size.value.set(w,h)
  const f=__taa.films.off;uni.depth.value=f.frame.depthTexture;uni.mask.value=f.frame.texture
  prev.copy(vp);vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  uni.back.value.copy(vp).invert().premultiply(prev)
 }
 __taa.score=m=>{
  const w=canvas.width,h=canvas.height;let s=shots[m]
  if(!s)s=shots[m]={a:new T.FramebufferTexture(w,h),b:new T.FramebufferTexture(w,h),n:0,crawl:0,shake:0,sharp:0,frames:0}
  for(const k of ['a','b']){s[k].minFilter=s[k].magFilter=T.LinearFilter}
  [s.a,s.b]=[s.b,s.a];renderer.setRenderTarget(null);renderer.copyFramebufferToTexture(s.a)
  if(s.n++<16)return
  outRT.setSize(w,h);uni.now.value=s.a;uni.was.value=s.b
  renderer.setRenderTarget(outRT);renderer.render(mesh,cam)
  const px=new Float32Array(w*h*4);renderer.readRenderTargetPixels(outRT,0,0,w,h,px);renderer.setRenderTarget(null)
  let c=0,d=0,g=0,k=0;for(let i=0;i<px.length;i+=4){c+=px[i];d+=px[i+1];g+=px[i+2];k+=px[i+3]}
  s.crawl+=c/k*1e6;s.shake+=d/k*255;s.sharp+=g/(w*h)*255;s.frames++
 }
 const grab=()=>{const g=gl(),w=canvas.width,h=canvas.height,px=new Uint8Array(w*h*4);renderer.setRenderTarget(null);g.readPixels(0,0,w,h,g.RGBA,g.UNSIGNED_BYTE,px);return px}
 const last={}
 __taa.keep=m=>{last[m]=grab()}
 __taa.truth=()=>{
  const w=canvas.width,h=canvas.height,sum=new Float32Array(w*h*4),N=6
  for(let i=0;i<N;i++)for(let j=0;j<N;j++){camera.setViewOffset(w,h,(i+.5)/N-.5,(j+.5)/N-.5,w,h);__taa.films.off.render(scene,camera);const p=grab();for(let k=0;k<p.length;k++)sum[k]+=p[k]}
  camera.clearViewOffset();for(let k=0;k<sum.length;k++)sum[k]/=N*N
  const sharp=p=>{let t=0;for(let y=0;y<h-1;y++)for(let x=0;x<w-1;x++){const k=(y*w+x)*4+1;t+=Math.hypot(p[k+4]-p[k],p[k+w*4]-p[k])}return +(t/(w*h)).toFixed(3)}
  const r={truth:{sharp:sharp(sum)}}
  for(const m in last){let e=0;for(let k=0;k<sum.length;k+=4)for(let c=0;c<3;c++)e+=(last[m][k+c]-sum[k+c])**2;let gain=0,lit=0;for(let k=1;k<sum.length;k+=4)if(sum[k]>90){lit+=sum[k];gain+=last[m][k]}
   let xx=0,yy=0,dx=0,dy=0;for(let y=1;y<h-1;y+=2)for(let x=1;x<w-1;x+=2){const k=(y*w+x)*4+1,gx=(sum[k+4]-sum[k-4])/2,gy=(sum[k+w*4]-sum[k-w*4])/2;if(Math.abs(gx)+Math.abs(gy)>40)continue;const d=last[m][k]-sum[k];xx+=gx*gx;yy+=gy*gy;dx+=d*gx;dy+=d*gy}
   r[m]={error:+Math.sqrt(e/(w*h*3)).toFixed(3),lit:+(gain/lit).toFixed(3),shift:[-dx/xx,-dy/yy].map(v=>+v.toFixed(3))};delete last[m]}
  const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d'),im=x.createImageData(w,h);for(let y=0;y<h;y++)for(let i=0;i<w*4;i++)im.data[(h-1-y)*w*4+i]=sum[y*w*4+i]+.5;x.putImageData(im,0,0)
  return [r,c.toDataURL('image/png')]
 }
 __taa.report=()=>{const r={};for(const m in shots){const s=shots[m],f=s.frames||1;r[m]={crawl:Math.round(s.crawl/f),shake:+(s.shake/f).toFixed(3),sharp:+(s.sharp/f).toFixed(3)};s.a.dispose();s.b.dispose();delete shots[m]};return r}
}`
const js=(await build({stdin:{contents:readFileSync('src/main.js','utf8')+hooks,resolveDir:resolve('src')},bundle:true,write:false,minify:true,target:'es2020'})).outputFiles[0].text
const name='.temporal-'+process.pid+'.html'
writeFileSync(name,readFileSync('src/page.html','utf8').replace('/*house*/',()=>readFileSync('src/house.css','utf8')).replace('/*program*/',()=>js.replaceAll('</script','<\\/script')))
const srv=await startServer(process.cwd(),0)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--ignore-gpu-blocklist']})
const modes=(process.env.MODES||'off,off2x,on').split(',')
try{
 const p=await browser.newPage({viewport:{width:+W,height:+H}})
 p.on('pageerror',e=>console.log('PAGE',e.message));p.on('console',m=>{if(m.type()==='error')console.log('ERR',m.text().slice(0,600))})
 await p.goto(srv.url+'/'+name+(process.env.DEPTH?'?depth='+process.env.DEPTH:''),{timeout:90000,waitUntil:'commit'});await p.waitForSelector('canvas[data-ready]',{timeout:90000})
 await p.waitForFunction(()=>window.vesperLight?.done,null,{timeout:120000}).catch(()=>{});await p.waitForTimeout(2500)
 await p.addStyleTag({content:'body>*:not(canvas){display:none!important}'})
 await p.evaluate(([w,h])=>{__taa.halt(w,h);return new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))},[+W,+H]) // the page's own last frame
 for(const k of which==='all'?Object.keys(CASES):which.split(',')){
  const c=CASES[k]
  const shots=await p.evaluate(([c,modes])=>{
   __taa.eye=null;__taa.start(c,modes);const shots=[]
   for(let i=0;i<c.n;i++){
    __taa.step()
    for(const m of modes){__taa.draw(m);if(m==='off')__taa.depth();if(!c.cutAt)__taa.score(m);if(i===c.n-1)__taa.keep(m);if(c.keep.includes(i))shots.push([m,i,document.querySelector('canvas').toDataURL('image/png')])}
   }
   return shots
  },[c,modes])
  for(const [m,i,url] of shots)writeFileSync(join(out,`${k}-${i}-${m.replace(/[:\/]/g,'_')}.png`),Buffer.from(url.split(',')[1],'base64'))
  const [truth,url]=await p.evaluate(()=>__taa.truth());writeFileSync(join(out,`${k}-truth.png`),Buffer.from(url.split(',')[1],'base64'))
  const rep=await p.evaluate(()=>__taa.report());for(const m in truth)rep[m]={...rep[m],...truth[m]}
  console.log(k,JSON.stringify(rep))
 }
}finally{unlinkSync(name);await Promise.race([browser.close(),new Promise(r=>setTimeout(r,4000))])}
process.exit(0)
