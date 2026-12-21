// WebGL errors, console warnings, unbound uniforms and never-uploaded textures (r8 audit, item 3).
//   node tools/audit/gl.mjs [out=after/audit/gl] [views=tools/audit/views.json]
// Every draw/upload call is followed by gl.getError() (init-script wrapper in page.mjs). After boot the
// page renders every view, lets the live loop run a few seconds in flight (so onBeforeCompile-patched
// materials compile), then compares each linked program's active uniforms with the uniforms its
// ShaderMaterials bind (a declared-but-unbound sampler silently reads texture unit 0).
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {open} from './page.mjs'
const [out='after/audit/gl',viewsFile='tools/audit/views.json']=process.argv.slice(2)
const views=JSON.parse(readFileSync(viewsFile,'utf8'))
mkdirSync(out,{recursive:true})
const A=await open({out,glcheck:true})
const res={}
try{
 const p=A.page
 await p.addScriptTag({content:readFileSync('tools/audit/inpage.js','utf8')})
 res.bootErrors=await p.evaluate(()=>window.__glErrors.slice())
 // live flight for a few seconds: the glider, its rain, the paint patches all compile
 await p.keyboard.press('Space');await p.waitForTimeout(4000)
 await p.keyboard.down('a');await p.waitForTimeout(1500);await p.keyboard.up('a')
 try{await p.waitForFunction(()=>window.vesperLight?.done,null,{timeout:200000,polling:1000})}catch{}
 res.flightErrors=await p.evaluate(()=>window.__glErrors.slice())
 for(const v of views)await p.evaluate(v=>window.pose({...v,clock:40}),v)
 // toggle rain and snow on, render again (their materials compile only when shown)
 await p.evaluate(()=>{document.getElementById('rain')?.click()});await p.waitForTimeout(300)
 for(const v of views.slice(0,4))await p.evaluate(v=>window.pose({...v,clock:41}),v)
 res.errors=await p.evaluate(()=>window.__glErrors.slice())
 res.calls=await p.evaluate(()=>window.__glCalls)
 res.shaders=await p.evaluate(()=>window.__audit.shaderAudit())
 res.uploads=await p.evaluate(()=>{
  const {T,scene,renderer}=window.__A,seen=new Map()
  scene.traverse(o=>{for(const m of [].concat(o.material||[])){
   const add=(t,k)=>{if(!t?.isTexture)return;const e=seen.get(t)||{keys:new Set(),meshes:new Set()};e.keys.add(k);if(e.meshes.size<3)e.meshes.add(window.__audit.describe(o).path);seen.set(t,e)}
   for(const k in m)add(m[k],k);for(const k in (m.uniforms||{})){const v=m.uniforms[k]?.value;add(v,k);if(Array.isArray(v))v.forEach(x=>add(x,k))}}})
  const never=[],stale=[]
  for(const [t,e] of seen){const pr=renderer.properties.get(t)
   const info={tex:t.name||t.constructor.name,size:[t.image?.width,t.image?.height,t.image?.depth].filter(Boolean).join('x'),keys:[...e.keys],meshes:[...e.meshes],version:t.version}
   if(t.isRenderTargetTexture)continue
   if(!pr.__webglTexture&&!pr.__webglInit)never.push(info)
   else if(pr.__version!==undefined&&pr.__version!==t.version)stale.push({...info,uploaded:pr.__version})}
  return {textures:seen.size,never,stale}
 })
 res.log=A.log
}finally{await A.close()}
writeFileSync(`${out}/gl.json`,JSON.stringify(res,null,1))
console.log('gl errors',res.errors.length,JSON.stringify(res.errors.slice(0,5)))
console.log('programs',res.shaders.programs,'with unbound uniforms',res.shaders.problems.length,JSON.stringify(res.shaders.problems.slice(0,8),null,0))
console.log('textures',res.uploads.textures,'never uploaded',res.uploads.never.length,JSON.stringify(res.uploads.never.slice(0,8)),'stale',res.uploads.stale.length)
console.log('console',res.log.length,JSON.stringify(res.log.slice(0,15)))
