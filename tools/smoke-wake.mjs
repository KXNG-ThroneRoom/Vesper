// r5-smoke: fly straight through a plume and photograph the wake.
//   node tools/smoke-wake.mjs <out-dir> <script.json>
// script.json: {from:[x,y,z], yaw, pitch?, clock?, steps:[{frames, key?, shots:[{name, eye?:[x,y,z]|'chase', at?:[x,y,z], ahead?:m, back?:m, fov?}]}]}
//   eye 'chase' (default) keeps the pilot's chase camera; `ahead` puts the eye that many metres in front
//   of the glider looking back at it; eye/at pose a fixed camera. The flight state is restored after each shot.
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {build} from 'esbuild'
import {resolve,join} from 'node:path'
const [out,file]=process.argv.slice(2)
const spec=JSON.parse(readFileSync(file,'utf8'))
mkdirSync(out,{recursive:true})
const hooks=`
tick=()=>{}
window.wakeStart=(f)=>{
 if(f.clock!=null)u.clock.value=f.clock
 updateWind(u,u.clock.value)
 if(!flying)toggleFlight()
 pilot.launchFrom(f.from,f.yaw??0,f.pitch??0)
 auto=null;guide=null;idle=-1e9
 return [bird.root.position.x,bird.root.position.y,bird.root.position.z]
}
window.wakeStep=(n,key)=>{
 keys.clear();for(const k of [].concat(key??[]))keys.add(k)
 for(let i=0;i<n;i++){u.clock.value+=1/60;updateWind(u,u.clock.value);fly(1/60);idle=-1e9}
 keys.clear()
 return {x:bird.root.position.x,y:bird.root.position.y,z:bird.root.position.z,speed:pilot.speed,clock:u.clock.value}
}
window.wakeShot=(s)=>{
 const p0=camera.position.clone(),q0=camera.quaternion.clone(),f0=camera.fov
 const b=bird.root.position
 if(s.ahead!=null){
  const v=u.wakeV.value[0],sp=Math.max(v.w,1e-3),d=new T.Vector3(v.x/sp,v.y/sp,v.z/sp)
  camera.position.copy(b).addScaledVector(d,s.ahead).add(new T.Vector3(0,s.lift??3,0))
  camera.lookAt(new T.Vector3().copy(b).addScaledVector(d,-(s.back??20)))
 }else if(s.eye){camera.position.fromArray(s.eye);camera.lookAt(new T.Vector3(...s.at))}
 if(s.fov)camera.fov=s.fov
 camera.updateProjectionMatrix()
 heavens.position.copy(camera.position)
 express.position.x=u.nose.value=((u.clock.value*expressSpeed+299)%routeLength)-260
 film.render(scene,camera)
 const info=renderer.info.render.calls
 camera.position.copy(p0);camera.quaternion.copy(q0);camera.fov=f0;camera.updateProjectionMatrix()
 return info
}`
const code=readFileSync('src/main.js','utf8')+hooks
const js=(await build({stdin:{contents:code,resolveDir:resolve('src')},bundle:true,write:false,minify:true,target:'es2020'})).outputFiles[0].text
const page=join(out,'_wake.html')
writeFileSync(page,readFileSync('src/page.html','utf8').replace('/*house*/',()=>readFileSync('src/house.css','utf8')).replace('/*program*/',()=>js.replaceAll('</script','<\\/script')))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']})
const errors=[]
try{
 const p=await browser.newPage({viewport:{width:1280,height:720}})
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))})
 await p.goto(pathToFileURL(resolve(page)).href)
 await p.waitForSelector('canvas[data-ready]',{timeout:60000})
 await p.addStyleTag({content:'nav,#help,#atlas,#course,#lift{display:none!important}'})
 console.log('start',JSON.stringify(await p.evaluate(f=>window.wakeStart(f),spec)))
 for(const st of spec.steps){
  const r=await p.evaluate(([n,k])=>window.wakeStep(n,k),[st.frames,st.key])
  console.log('step',JSON.stringify(r))
  for(const s of st.shots??[]){
   const calls=await p.evaluate(s=>window.wakeShot(s),s)
   await p.screenshot({path:join(out,s.name+'.jpg'),quality:88})
   console.log(' shot',s.name,'calls',calls)
  }
 }
}finally{await browser.close()}
if(errors.length){console.error('page errors:',errors);process.exit(1)}
