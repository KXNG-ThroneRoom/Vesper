// r6-rain: frame sequences of the rain from a camera gliding in a straight line at a fixed speed
// (a stand-in for the chase cam that makes the streak motion blur repeatable).
//   node tools/rain-fly.mjs <out-dir> <speed m/s> [frames=6] [from x,y,z] [toward x,y,z] [clock]
// Writes <out-dir>/v<speed>-<i>.jpg and a 3x2 contact sheet is left to the caller.
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {build} from 'esbuild'
import {resolve,join} from 'node:path'
const [out='after/r6-rain-fly',sp='26',fr='6',from='40,60,-60',toward='-20,20,-300',clk='40']=process.argv.slice(2)
const speed=+sp,frames=+fr,A=from.split(',').map(Number),B=toward.split(',').map(Number),clock=+clk
mkdirSync(out,{recursive:true})
const hooks=`
window.glide=(A,B,speed,i,clock)=>{
 tick=()=>{};flying=false;walking=false;bird.root.visible=false;south.visible=true
 const d=new T.Vector3(B[0]-A[0],B[1]-A[1],B[2]-A[2]).normalize()
 for(let k=0;k<(i===0?30:16);k++){
  const n=i===0?k-30:i*16+k-15 // a few frames before each shot: other loops may render between shots
  u.clock.value=clock+n/60;updateWind(u,u.clock.value)
  camera.position.set(A[0],A[1],A[2]).addScaledVector(d,speed*n/60)
  camera.lookAt(camera.position.clone().add(d));camera.updateProjectionMatrix()
  heavens.position.copy(camera.position)
  film.render(scene,camera)
 }
 return [camera.position.toArray().map(v=>+v.toFixed(1)),globalThis.vesperRain.rainEye.value.toArray().map(v=>+v.toFixed(1))]
}`
const js=(await build({stdin:{contents:readFileSync('src/main.js','utf8')+hooks,resolveDir:resolve('src')},bundle:true,write:false,minify:true,target:'es2020'})).outputFiles[0].text
const page=join(out,'_fly.html')
writeFileSync(page,readFileSync('src/page.html','utf8').replace('/*house*/',()=>readFileSync('src/house.css','utf8')).replace('/*program*/',()=>js.replaceAll('</script','<\\/script')))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--ignore-gpu-blocklist']})
try{
 const p=await browser.newPage({viewport:{width:1280,height:720}})
 p.on('pageerror',e=>console.error('pageerror',e.message))
 await p.goto(pathToFileURL(resolve(page)).href)
 await p.waitForSelector('canvas[data-ready]',{timeout:90000})
 await p.addStyleTag({content:'nav,#help,#atlas,#course,#lift{display:none!important}'})
 for(let i=0;i<frames;i++){
  const at=await p.evaluate(([A,B,s,i,c])=>window.glide(A,B,s,i,c),[A,B,speed,i,clock])
  await p.screenshot({path:join(out,`v${speed}-${i}.jpg`),quality:88})
  console.log('start',at)
 }
}finally{await browser.close()}
