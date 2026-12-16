import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {build} from 'esbuild'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
const code=readFileSync('src/main.js','utf8')+`
window.trace=(steps=0)=>{
 for(let i=0;i<steps;i++)if(flying&&!paused)fly(1/60)
 if(steps){heavens.position.copy(camera.position);film.render(scene,camera)}
 return {flying,paused,auto:!!auto,manual:!guide&&!auto,x:bird.root.position.x,y:bird.root.position.y,z:bird.root.position.z,pitch:pilot.pitch,speed:pilot.speed,eye:camera.position.toArray()}
}`
const js=(await build({stdin:{contents:code,resolveDir:resolve('src')},bundle:true,write:false,minify:true})).outputFiles[0].text
writeFileSync('after/flight-test.html',readFileSync('src/page.html','utf8').replace('/*house*/',()=>readFileSync('src/house.css','utf8')).replace('/*program*/',()=>js.replaceAll('</script','<\\/script')))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu']})
try{
 const p=await browser.newPage({viewport:{width:960,height:600}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,90))})
 await p.goto(pathToFileURL('after/flight-test.html').href)
 await p.waitForSelector('canvas[data-ready]')
 const key=p.keyboard
 const stage=async (name,steps)=>{
   const a=await p.evaluate(n=>window.trace(n),steps)
   await p.screenshot({path:'after/'+name+'.jpg',quality:90})
   assert.ok(a.eye.every(Number.isFinite)&&a.flying&&a.manual&&!a.paused,name)
   console.log(name,Math.round(a.speed),Math.round(a.y),a.pitch.toFixed(2))
   return a
 }
 await key.press('Space')
 const trim=await stage('glide',15)
 await key.down('s')
 const dive=await stage('plunge',96)
 await key.up('s')
 await key.down('w')
 const pull=await stage('pull',101)
 await key.up('w')
 await stage('coast',45)
 assert.ok(dive.speed>trim.speed && dive.pitch<trim.pitch && pull.pitch>dive.pitch)
 await key.press('r')
 await key.press('f')
 await p.waitForTimeout(500)
 await key.down('w');await p.waitForTimeout(780);await key.up('w')
 await p.screenshot({path:'after/walk-move.jpg',quality:90})
 await key.press('Space')
 await stage('takeoff',12)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
