// Audit harness (r8): builds an inspection page from src/main.js and opens it in headless Chrome.
// Read-only on game code: hooks are appended to main.js's module scope at bundle time, and
// optional instrumentation (boot timing) is applied to architecture.js by an esbuild plugin.
//
//   import {open} from './page.mjs'
//   const A=await open({out:'after/audit/x', timing:true, glcheck:false})
//   ... await A.page.evaluate(...) ...   // window.__A exposes scene, renderer, camera, world, film, u ...
//   await A.close()
//
// Hooks: window.pose(view) (as tools/shot.mjs, but the page loop is frozen at once so the first pose
// applies), window.__A = {T, scene, renderer, camera, world, film, u, south, bird, light, express, heavens, pilot, quality}.
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {build} from 'esbuild'
import {resolve,join} from 'node:path'

const hooks=`
let __frozen=false
window.__A={T,scene,renderer,camera,world,film,u,south,bird,light,express,heavens,pilot,quality,get flying(){return flying}}
// The frame already queued still runs once with the old tick (and resets the camera); the promise
// resolves after it, so await window.__freeze() before posing.
window.__freeze=()=>{if(!__frozen){__frozen=true;tick=()=>{}}return new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))}
window.pose=(v)=>{
 window.__freeze()
 flying=false;walking=false;bird.root.visible=false;south.visible=true
 if(v.clock!=null)u.clock.value=v.clock
 updateWind(u,u.clock.value)
 camera.position.fromArray(v.eye);camera.zoom=1;camera.fov=v.fov??59;camera.aspect=v.aspect??camera.aspect
 camera.up.set(0,1,0)
 if(v.up)camera.up.fromArray(v.up)
 camera.lookAt(new T.Vector3(...v.at));camera.updateProjectionMatrix();camera.updateMatrixWorld()
 heavens.position.copy(camera.position)
 u.sightline.value=0
 if(!v.noRender)film.render(scene,camera)
 return camera.position.toArray()
}`

// Boot timing: mark the clock before every top-level statement of architecture().
export function timingPlugin(){
 return {name:'arch-timing',setup(b){
  b.onLoad({filter:/src[\\/]architecture\.js$/},args=>{
   const lines=readFileSync(args.path,'utf8').split('\n')
   let inside=false
   const out=lines.map((l,i)=>{
    if(/^export function architecture\(/.test(l)){inside=true;return l}
    if(inside&&/^\}/.test(l)){inside=false;return '  __AT('+(i+1)+');'+l}
    if(inside&&/^  [^\s}/]/.test(l))return '  __AT('+(i+1)+','+JSON.stringify(l.trim().slice(0,90))+');'+l.slice(2)
    return l
   })
   const head='const __AT=(l,s)=>{(globalThis.__archT||(globalThis.__archT=[])).push([l,s||"",performance.now()])};\n'
   return {contents:head+out.join('\n'),loader:'js',resolveDir:resolve('src')}
  })
 }}
}

export async function bundlePage(out,{timing=false}={}){
 mkdirSync(out,{recursive:true})
 const code=readFileSync('src/main.js','utf8')+hooks
 const js=(await build({stdin:{contents:code,resolveDir:resolve('src')},bundle:true,write:false,minify:true,target:'es2020',
  plugins:timing?[timingPlugin()]:[]})).outputFiles[0].text
 const page=join(out,'_audit.html')
 writeFileSync(page,readFileSync('src/page.html','utf8').replace('/*house*/',()=>readFileSync('src/house.css','utf8')).replace('/*program*/',()=>js.replaceAll('</script','<\\/script')))
 return page
}

// WebGL error sampling: wrap the calls most likely to fail and check gl.getError() after each.
const glcheckScript=()=>{
 const seen=window.__glErrors=[],counts=window.__glCalls={}
 const names=['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced','texImage2D','texImage3D','texSubImage2D','texSubImage3D',
  'texStorage2D','texStorage3D','copyTexSubImage2D','bufferData','bufferSubData','framebufferTexture2D','framebufferTextureLayer','renderbufferStorageMultisample',
  'blitFramebuffer','readPixels','useProgram','uniform1i','uniform1f','uniform3fv','uniformMatrix4fv','compressedTexImage2D','generateMipmap','vertexAttribPointer']
 for(const C of [window.WebGL2RenderingContext,window.WebGLRenderingContext]){if(!C)continue
  for(const n of names){const f=C.prototype[n];if(!f)continue
   C.prototype[n]=function(...a){const r=f.apply(this,a);counts[n]=(counts[n]||0)+1
    const e=this.getError();if(e&&seen.length<200)seen.push({call:n,error:e,frame:window.__frameNo||0,stack:(new Error().stack||'').split('\n').slice(2,5).join(' | ')});return r}}
 }
 const raf=window.requestAnimationFrame;window.requestAnimationFrame=cb=>raf(t=>{window.__frameNo=(window.__frameNo||0)+1;cb(t)})
}

export async function open({out='after/audit/page',timing=false,glcheck=false,viewport={width:1280,height:720},initScript=null,args=[]}={}){
 const page=await bundlePage(out,{timing})
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--ignore-gpu-blocklist','--enable-precise-memory-info',...args]})
 const log=[]
 try{
  const p=await browser.newPage({viewport})
  p.on('pageerror',e=>log.push({type:'pageerror',text:e.message}))
  p.on('console',m=>{const t=m.type();if(t==='error'||t==='warning'||t==='warn')log.push({type:t,text:m.text().slice(0,400)})})
  if(glcheck)await p.addInitScript(glcheckScript)
  if(initScript)await p.addInitScript(initScript)
  const t0=Date.now()
  await p.goto(pathToFileURL(resolve(page)).href)
  await p.waitForSelector('canvas[data-ready]',{timeout:120000})
  const readyMs=Date.now()-t0
  await p.addStyleTag({content:'nav,#help,#atlas,#course,#lift{display:none!important}'})
  return {browser,page:p,log,readyMs,close:()=>browser.close()}
 }catch(e){await browser.close();throw e}
}
