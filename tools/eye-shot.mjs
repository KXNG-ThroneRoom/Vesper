// r6-eye: tools/shot.mjs plus the eye's state after each view (globalThis.vesperEye), and the eye's
// brain stepped every simulated frame in flight scripts (as it is in the game, where every frame renders).
// Builds a test page from src/main.js with two hooks appended inside main's scope, then
// renders posed views or live flight to JPEGs.
//
//   node tools/shot.mjs <out-dir> <views.json>
//
// views.json: [{name, eye:[x,y,z], at:[x,y,z], clock?:seconds, fov?:deg}]
//   or        [{name, fly:{from:[x,y,z], yaw, pitch?, keys:[{key,frames}...]}, clock?}]
// Posed views stop the page's own loop and draw one frame. Flight views launch the pilot
// from `from` (via pilot.launchFrom) and simulate the key script at 60 fps, shooting at the end.
//
// In page (for your own scripts): window.pose(view) / window.flyScript(spec) / window.trace(n).
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {build} from 'esbuild'
import {resolve,join} from 'node:path'

const [out='after/shots',viewsFile]=process.argv.slice(2)
if(!viewsFile){console.error('usage: node tools/shot.mjs <out-dir> <views.json>');process.exit(2)}
const views=JSON.parse(readFileSync(viewsFile,'utf8'))
mkdirSync(out,{recursive:true})

const hooks=`
let __frozen=false
window.pose=(v)=>{
 if(!__frozen){__frozen=true;tick=()=>{}}
 flying=false;walking=false;bird.root.visible=false;south.visible=true
 if(v.clock!=null)u.clock.value=v.clock
 updateWind(u,u.clock.value)
 camera.position.fromArray(v.eye);camera.zoom=1;camera.fov=v.fov??59
 camera.lookAt(new T.Vector3(...v.at));camera.updateProjectionMatrix()
 heavens.position.copy(camera.position)
 express.position.x=u.nose.value=((u.clock.value*expressSpeed+299)%routeLength)-260
 film.render(scene,camera)
 return camera.position.toArray()
}
window.trace=(steps=0)=>{
 for(let i=0;i<steps;i++){u.clock.value+=1/60;updateWind(u,u.clock.value);if(flying&&!paused)fly(1/60)}
 if(steps){heavens.position.copy(camera.position);express.position.x=u.nose.value=((u.clock.value*expressSpeed+299)%routeLength)-260;film.render(scene,camera)}
 return {flying,paused,x:bird.root.position.x,y:bird.root.position.y,z:bird.root.position.z,yaw:pilot.yaw,pitch:pilot.pitch,speed:pilot.speed,eye:camera.position.toArray()}
}
window.flyScript=(f)=>{
 if(!__frozen){__frozen=true;tick=()=>{}}
 if(!flying)toggleFlight()
 if(f.from)pilot.launchFrom(f.from,f.yaw??0,f.pitch??0)
 auto=null;guide=null;idle=-1e9
 const res=[]
 for(const s of f.keys??[{frames:60}]){
  keys.clear();for(const k of [].concat(s.key??[]))keys.add(k)
  for(let i=0;i<s.frames;i++){u.clock.value+=1/60;updateWind(u,u.clock.value);fly(1/60);idle=-1e9;globalThis.vesperEyeStep?.()}
  res.push(window.trace(0))
 }
 keys.clear();window.trace(1)
 return res
}`
const code=readFileSync('src/main.js','utf8')+hooks
const js=(await build({stdin:{contents:code,resolveDir:resolve('src')},bundle:true,write:false,minify:true,target:'es2020'})).outputFiles[0].text
const page=join(out,'_shot.html')
writeFileSync(page,readFileSync('src/page.html','utf8').replace('/*house*/',()=>readFileSync('src/house.css','utf8')).replace('/*program*/',()=>js.replaceAll('</script','<\\/script')))

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']})
const errors=[]
try{
 const p=await browser.newPage({viewport:{width:1280,height:720}})
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
 await p.goto(pathToFileURL(resolve(page)).href)
 await p.waitForSelector('canvas[data-ready]',{timeout:60000})
 await p.addStyleTag({content:'nav,#help,#atlas,#course,#lift{display:none!important}'})
 for(const v of views){
  let info
  if(v.fly){
   if(v.clock!=null)await p.evaluate(c=>{window.trace(0)},v.clock)
   info=await p.evaluate(f=>window.flyScript(f),v.fly)
  }else info=await p.evaluate(v=>window.pose(v),v)
  await p.screenshot({path:join(out,v.name+'.jpg'),quality:88})
  console.log(v.name,JSON.stringify(info),JSON.stringify(await p.evaluate(()=>globalThis.vesperEye)),v.boot?JSON.stringify(await p.evaluate(()=>globalThis.vesperEyeBoot)):'')
 }
}finally{await browser.close()}
if(errors.length){console.error('page errors:',errors);process.exit(1)}
