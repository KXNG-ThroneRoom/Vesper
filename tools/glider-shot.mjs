// r6-glider: close-up renders of the flying glider (light, motion, rain on the body).
// Like tools/shot.mjs, but after a scripted flight the camera can be placed in the glider's own
// frame, and a shot can be a sequence (a strip of frames while it keeps flying).
//
//   node tools/glider-shot.mjs <out-dir> <views.json> [--http]
//
// views.json: [{name, clock?, fly:{from:[x,y,z], yaw, pitch?, keys:[{key,frames}...]},
//               cam?:{off:[x,y,z], at:[x,y,z]},   // glider-local (−Z forward, +Y up); default chase
//               cam?:{eye:[x,y,z], at:[x,y,z]}    // world eye, watching a glider-local point
//               seq?:{count, every, keys?}}]       // `count` more shots, `every` frames apart
// --http serves the repo so the baked light volumes and the hero glider.glb load (file:// keeps
// the CPU light bake and the procedural tubes).
// In page: window.gliderInfo() reports the glider's light/wet state; window.lampsNear(p, r).
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,mkdirSync,unlinkSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {build} from 'esbuild'
import {resolve,join} from 'node:path'
import {startServer} from '../serve.mjs'

const args=process.argv.slice(2),http=args.includes('--http')
const [out='after/glider',viewsFile]=args.filter(a=>!a.startsWith('--'))
if(!viewsFile){console.error('usage: node tools/glider-shot.mjs <out-dir> <views.json> [--http]');process.exit(2)}
const views=JSON.parse(readFileSync(viewsFile,'utf8'))
mkdirSync(out,{recursive:true})

const hooks=`
let __frozen=false
const __step=(n)=>{for(let i=0;i<n;i++){u.clock.value+=1/60;updateWind(u,u.clock.value);fly(1/60);idle=-1e9}}
const __shoot=(cam)=>{
 bird.root.updateMatrixWorld(true)
 if(cam){
  if(cam.eye)camera.position.fromArray(cam.eye);else camera.position.copy(bird.root.localToWorld(new T.Vector3(...cam.off)))
  camera.up.set(0,1,0);camera.lookAt(bird.root.localToWorld(new T.Vector3(...(cam.at??[0,0,0]))))
  camera.fov=cam.fov??50;camera.zoom=1;camera.updateProjectionMatrix()
 }
 heavens.position.copy(camera.position)
 express.position.x=u.nose.value=((u.clock.value*expressSpeed+299)%routeLength)-260
 film.render(scene,camera)
 return window.gliderInfo()
}
window.freeze=()=>{if(!__frozen){__frozen=true;tick=()=>{}}}
window.gliderInfo=()=>({pos:bird.root.position.toArray().map(v=>+v.toFixed(1)),speed:+pilot.speed.toFixed(1),...(bird.debug?.()??{})})
window.lampsNear=(p,r)=>bird.lampsNear?.(p,r)??[]
window.probe=(x,y,z)=>bird.probe?.(x,y,z)
window.gliderShot=(v,k)=>{
 globalThis.__gliderLight=v.light===false?0:1
 if(!__frozen){__frozen=true;tick=()=>{}}
 if(k===0){
  if(v.clock!=null)u.clock.value=v.clock
  if(!flying)toggleFlight()
  if(paused)toggleFlight()
  if(v.fly.from)pilot.launchFrom(v.fly.from,v.fly.yaw??0,v.fly.pitch??0)
  auto=null;guide=null;idle=-1e9
  for(const s of v.fly.keys??[{frames:60}]){keys.clear();for(const q of [].concat(s.key??[]))keys.add(q);__step(s.frames)}
 }else{
  keys.clear();for(const q of [].concat(v.seq.keys??[]))keys.add(q)
  __step(v.seq.every??6)
 }
 return __shoot(v.cam)
}`
const code=readFileSync('src/main.js','utf8')+hooks
const js=(await build({stdin:{contents:code,resolveDir:resolve('src')},bundle:true,write:false,minify:true,target:'es2020'})).outputFiles[0].text
const pageName=http?'.glider-shot.html':join(out,'_glider.html')
writeFileSync(pageName,readFileSync('src/page.html','utf8').replace('/*house*/',()=>readFileSync('src/house.css','utf8')).replace('/*program*/',()=>js.replaceAll('</script','<\\/script')))

const srv=http?await startServer(process.cwd(),0):null
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']})
const errors=[]
try{
 const p=await browser.newPage({viewport:{width:1280,height:720}})
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
 await p.goto(http?srv.url+'/'+pageName:pathToFileURL(resolve(pageName)).href)
 await p.waitForSelector('canvas[data-ready]',{timeout:90000})
 if(http){
  await p.waitForFunction(()=>document.documentElement.dataset.spill==='baked',null,{timeout:60000}).catch(()=>console.warn('spill not baked'))
  await p.waitForTimeout(2500)
 }
 await p.addStyleTag({content:'nav,#help,#atlas,#course,#lift,#hint{display:none!important}'})
 await p.evaluate(()=>window.freeze());await p.waitForTimeout(200)
 for(const v of views){
  const n=1+(v.seq?.count??0)
  for(let k=0;k<n;k++){
   const info=await p.evaluate(([v,k])=>window.gliderShot(v,k),[v,k]).catch(e=>{console.error(v.name,k,e.message.split("\n")[0]);return null})
   const name=n>1?v.name+'-'+k:v.name
   await p.screenshot({path:join(out,name+'.jpg'),quality:88})
   console.log(name,JSON.stringify(info))
   if(v.lamps&&info)console.log('  lamps',JSON.stringify(await p.evaluate(([q,r])=>window.lampsNear(q,r).sort((a,b)=>Math.hypot(a.p[0]-q[0],a.p[1]-q[1],a.p[2]-q[2])-Math.hypot(b.p[0]-q[0],b.p[1]-q[1],b.p[2]-q[2])).slice(0,12),[info.pos,v.lamps])))
  }
 }
}finally{await browser.close();if(srv){await srv.close();try{unlinkSync(pageName)}catch{}}}
if(errors.length){console.error('page errors:',errors);process.exit(1)}
