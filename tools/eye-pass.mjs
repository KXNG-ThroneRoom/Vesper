// r7-polish: a glider flying through the eye's patrol, shot in a sequence from the chase camera.
//   node tools/eye-pass.mjs <out-prefix> <json spec>
// spec: {clock, from:[x,y,z], yaw, pitch?, warm:frames, shots:n, every:frames, keys?:[..]}
// Writes <out-prefix>-NN.jpg and prints, per shot, the clock, the glider, the eye's place and how far
// the glider sits from the beam's axis in cone half-angles (< 1 means inside the cone).
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {build} from 'esbuild'
import {resolve,dirname} from 'node:path'
const [prefix='after/r7-polish-eye',specJson='{}']=process.argv.slice(2)
const spec=JSON.parse(specJson)
mkdirSync(dirname(prefix),{recursive:true})
const hooks=`
window.__start=(s)=>{
 tick=()=>{}
 u.clock.value=s.clock;updateWind(u,u.clock.value)
 if(!flying)toggleFlight()
 const ok=pilot.launchFrom(s.from,s.yaw??0,s.pitch??0)
 auto=null;guide=null;idle=-1e9
 return ok
}
window.__step=(n,keyList)=>{
 keys.clear();for(const k of keyList??[])keys.add(k)
 for(let i=0;i<n;i++){u.clock.value+=1/60;updateWind(u,u.clock.value);fly(1/60);idle=-1e9;globalThis.vesperEyeStep?.()}
 heavens.position.copy(camera.position);express.position.x=u.nose.value=((u.clock.value*expressSpeed+299)%routeLength)-260
 film.render(scene,camera)
 const E=globalThis.vesperEye,g=bird.root.position
 const L=[31,109,-366.8],d=[g.x-L[0],g.y-L[1],g.z-L[2]],dl=Math.hypot(...d)
 const ax=[Math.sin(E.yaw)*Math.cos(E.pitch),Math.sin(E.pitch),Math.cos(E.yaw)*Math.cos(E.pitch)]
 const off=Math.acos(Math.min(1,(d[0]*ax[0]+d[1]*ax[1]+d[2]*ax[2])/dl))
 return {t:+u.clock.value.toFixed(2),glider:[g.x,g.y,g.z].map(v=>Math.round(v)),place:E.place,mode:E.mode,lock:E.lock,near:E.near,halfAngles:+(off/.056).toFixed(2),dist:Math.round(dl)}
}`
const js=(await build({stdin:{contents:readFileSync('src/main.js','utf8')+hooks,resolveDir:resolve('src')},bundle:true,write:false,minify:true,target:'es2020'})).outputFiles[0].text
const page=prefix+'-_page.html'
writeFileSync(page,readFileSync('src/page.html','utf8').replace('/*house*/',()=>readFileSync('src/house.css','utf8')).replace('/*program*/',()=>js.replaceAll('</script','<\\/script')))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--ignore-gpu-blocklist']})
try{
 const p=await browser.newPage({viewport:{width:1280,height:720}})
 p.on('pageerror',e=>console.error('pageerror',e.message))
 await p.goto(pathToFileURL(resolve(page)).href)
 await p.waitForSelector('canvas[data-ready]',{timeout:90000})
 await p.addStyleTag({content:'nav,#help,#atlas,#course,#lift{display:none!important}'})
 await p.evaluate(()=>{tick=()=>{}});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 console.log('launch',await p.evaluate(s=>window.__start(s),spec))
 console.log('warm',JSON.stringify(await p.evaluate(([n,k])=>window.__step(n,k),[spec.warm??60,spec.keys])))
 for(let i=0;i<(spec.shots??12);i++){
  const r=await p.evaluate(([n,k])=>window.__step(n,k),[spec.every??15,spec.keys])
  await p.screenshot({path:`${prefix}-${String(i).padStart(2,'0')}.jpg`,quality:86})
  console.log(i,JSON.stringify(r))
 }
}finally{await browser.close()}
