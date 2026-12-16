import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {readFileSync,writeFileSync} from 'node:fs'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {lookSource,inspect,inspectWick,inspectFolk,inspectClouds,inspectLinks,inspectBlimp} from "./inspect-views.mjs"
const base='./'
const main=readFileSync(base+'src/main.js','utf8')+lookSource+`
window.approach=id=>{
 reset(); const stop=mergePlaces(stops).find(s=>s.id===id)
 toggleFlight();coursePath.set(stop,bird.root.position.toArray())
 if(!coursePath.start(bird.root.position,pilot))throw Error(id)
 auto=coursePath
 let count=0
 while(auto&&count++<4500)fly(1/30)
 const t=u.clock.value=43
 heavens.position.copy(camera.position)
 film.render(scene,camera)
 return [id,...bird.root.position.toArray().map(Math.round),paused]
}
window.ride=()=>{
 guide=nightFlight();toggleFlight()
 let t=0
 window.shot=target=>{
  while(t<target-.00001){
   const dt=Math.min(1/60,target-t);t+=dt;fly(dt)
  }
  if(!guide)throw Error('lost route '+t)
  heavens.position.copy(camera.position);u.clock.value=t
  express.position.x=u.nose.value=((t*expressSpeed+299)%routeLength)-260
  film.render(scene,camera)
  return bird.root.position.toArray().map(Math.round)
 }
}
// Auto fly motion (2026-12-15): launch from the terrace and wander, stepping real frames.
window.wander=()=>{
 reset();autoRide()
 let t=0
 // r3-auto (2026-12-15): the clock runs while stepping, so the blimp flies its lap as in play.
 window.autoMove=()=>auto&&auto.state?auto.state.move:null
 window.autoShot=target=>{
  while(t<target-.00001){const dt=Math.min(1/60,target-t);t+=dt;u.clock.value=t;fly(dt)}
  if(!auto)throw Error('auto fly dropped at '+t)
  heavens.position.copy(camera.position);u.clock.value=t
  express.position.x=u.nose.value=((t*expressSpeed+299)%routeLength)-260
  film.render(scene,camera)
  return bird.root.position.toArray().map(Math.round).concat([+pilot.bank.toFixed(2)])
 }
}`
const bundle=await build({stdin:{contents:main,resolveDir:resolve(base+'src')},bundle:true,write:false,minify:true})
const path='inspect.html'
writeFileSync(path,readFileSync(base+'src/page.html','utf8').replace('/*house*/',()=>readFileSync(base+'src/house.css','utf8')).replace('/*program*/',()=>bundle.outputFiles[0].text.replaceAll('</script','<\\/script')))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']})
try{
 const page=await browser.newPage({viewport:{width:880,height:550}})
 page.on('pageerror',e=>console.log(e.message));page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))})
 await page.addInitScript(()=>{window.requestAnimationFrame=fn=>{window.frame=fn;return 1}})
 await page.goto(pathToFileURL(path).href);await page.addStyleTag({content:'nav,#help{visibility:hidden}'})
 await page.evaluate(()=>frame(100))

 const tag=process.argv[2]||'orig'
 for(const id of (process.argv.slice(3).length?process.argv.slice(3):['ground','washing-lane','wick-yard','belfry-loop','buttress-yard','pump-court','glasshouse-row'])){
   console.log(await page.evaluate(id=>approach(id),id))
   await page.screenshot({path:'after/'+tag+'-'+id+'.jpg',quality:88})
 }
}finally{await browser.close()}
