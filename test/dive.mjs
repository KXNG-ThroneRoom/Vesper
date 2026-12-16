// node test/dive.mjs — manual glide, dive, release, swoop, ground safety, camera, launchFrom.
// Runs the real district collision at 10, 30 and 60 fps. Writes after/dive-report.json.
import {strict as assert} from 'node:assert'
import {writeFileSync} from 'node:fs'
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {createPilot,DIVE,BOUNDS} from '../src/pilot.js'
import {createGlider} from '../src/glider.js'
import {district} from '../src/district.js'

const scene=new T.Scene()
const {world}=architecture(scene,{})
const R=2.4, FLOOR=BOUNDS[1][0]
const report={site:null,runs:{}}

// An open column of sky: launch is accepted and a long dive path is clear.
let site=null
search: for(const y of [560,520])for(let x=-200;x<=200;x+=40)for(let z=-140;z>=-640;z-=40){
 const p=new T.Vector3(x,y,z)
 if(world.cast(p,new T.Vector3(x,y-420,z-200),8))continue
 if(world.cast(p,new T.Vector3(x,y+120,z-260),8))continue
 site=[x,y,z];break search
}
assert.ok(site,'No open sky column found for the dive test')
report.site=site

function rig(fps){
 const camera=new T.PerspectiveCamera(60,1.6,.24,4600),glider=createGlider()
 const pilot=createPilot(camera,glider.root,world)
 assert.equal(pilot.launchFrom(site,0,0),true,'launchFrom refused an open sky point')
 const dt=1/fps,log=[];let t=0
 const off=new T.Vector3(),lastOff=new T.Vector3().subVectors(camera.position,glider.root.position)
 let lastFov=camera.fov
 const prev=new T.Vector3()
 function run(seconds,input,stop){
  for(let i=0;i<Math.round(seconds*fps);i++){
   prev.copy(glider.root.position)
   const v0=pilot.speed
   pilot.update(dt,typeof input==='function'?input():input)
   t+=dt;glider.animate(t,pilot.speed,pilot.bank,pilot.pitch)
   const p=glider.root.position
   // Never through anything: the straight sweep between frames is clear at most of the body.
   assert.equal(world.cast(prev,p,R*.6),null,`Passed through geometry at ${t.toFixed(2)}s ${p.toArray().map(Math.round)}`)
   assert.ok(p.y>FLOOR+R-.2,'Below the floor at '+t.toFixed(2))
   // Camera: no jumps, gentle lens.
   off.subVectors(camera.position,p)
   const swing=off.distanceTo(lastOff)/dt,lens=Math.abs(camera.fov-lastFov)/dt
   lastOff.copy(off);lastFov=camera.fov
   const accel=(pilot.speed-v0)/dt
   log.push({t:+t.toFixed(3),y:p.y,v:pilot.speed,pitch:pilot.pitch,dive:pilot.dive,tuck:glider.tuck(),swing,lens,accel,arm:off.length(),fov:camera.fov})
   if(stop&&stop())break
  }
 }
 return {pilot,glider,camera,run,log,now:()=>t}
}
const at=(log,from,to=Infinity)=>log.filter(r=>r.t>=from&&r.t<to)
const max=(rs,k)=>Math.max(...rs.map(r=>r[k])),min=(rs,k)=>Math.min(...rs.map(r=>r[k]))

for(const fps of [10,30,60]){
 const out=report.runs[fps]={}
 // A. Calm trim: from a 21 m/s step-off, hands off, it settles at cruise without sinking away.
 let s=rig(fps)
 s.run(16,{})
 const trim=at(s.log,11)
 out.trim={speed:+s.pilot.speed.toFixed(2),pitch:+s.pilot.pitch.toFixed(3),drift5s:+(trim.at(-1).y-trim[0].y).toFixed(2)}
 assert.ok(Math.abs(s.pilot.speed-26)<1.5,`Trim speed ${s.pilot.speed}`)
 assert.ok(Math.abs(s.pilot.pitch)<.03,'Trim pitch')
 assert.ok(Math.abs(out.trim.drift5s)<3,'Trim drifts vertically')

 // B. Dive: hold S. C. Release: no runaway drop.
 const d0=s.now(),y0=s.glider.root.position.y
 s.run(7,{climb:-1})
 const dive=at(s.log,d0)
 out.dive={peak:+max(dive,'v').toFixed(1),pitch:+min(dive,'pitch').toFixed(3),tuck:+max(dive,'tuck').toFixed(2),
  drop:+(y0-s.glider.root.position.y).toFixed(1),maxAccel:+max(dive,'accel').toFixed(2),
  speedAt:[1,2,3,4,5,6,7].map(k=>+s.log.find(r=>r.t>=d0+k-1e-6).v.toFixed(1))}
 assert.ok(out.dive.peak>=58&&out.dive.peak<=DIVE.MAX+1,`Dive peak ${out.dive.peak}`)
 assert.ok(out.dive.pitch<-1.05,'Dive not steep')
 assert.ok(max(dive,'dive')>.9&&out.dive.tuck>.85,'Wing never tucked')
 assert.ok(out.dive.maxAccel<=DIVE.G+.5,'Dive gains faster than gravity')
 assert.ok(dive[3].v-dive[0].v<2,'Dive starts with a jolt')
 const r0=s.now()
 s.run(8,{})
 const rel=at(s.log,r0)
 const level=rel.find(r=>r.pitch>-.2)
 out.release={levelAfter:+(level.t-r0).toFixed(2),speedEnd:+s.pilot.speed.toFixed(1),tuckEnd:+s.pilot.dive.toFixed(3),
  sinkEnd:+((rel.at(-1).y-rel.at(-Math.round(fps)).y)).toFixed(2)}
 assert.ok(out.release.levelAfter<3,'Slow to recover from the dive')
 assert.ok(out.release.speedEnd<42,'Speed runs away after release')
 assert.ok(out.release.tuckEnd<.05,'Tuck stays after release')
 assert.ok(out.release.sinkEnd>-5,'Still dropping after release')
 const tail=at(s.log,r0+4)
 assert.ok(tail.every((r,i)=>!i||r.v<=tail[i-1].v+1e-6),'Speed not bleeding steadily after release')

 // D. Swoop: dive, then W trades speed for real height.
 s=rig(fps)
 s.run(7,{climb:-1})
 const sw0=s.now(),h0=s.glider.root.position.y,v0=s.pilot.speed
 s.run(9,{climb:1},()=>s.pilot.speed<30)
 const sw=at(s.log,sw0),gain=max(sw,'y')-h0,v1=sw.find(r=>r.y===max(sw,'y')).v
 const ratio=DIVE.G*gain/(.5*(v0*v0-v1*v1))
 out.swoop={from:+v0.toFixed(1),atTop:+v1.toFixed(1),gain:+gain.toFixed(1),energyReturned:+ratio.toFixed(2),pitchMax:+max(sw,'pitch').toFixed(2)}
 assert.ok(gain>=50,`Swoop gains only ${gain} m`)
 assert.ok(ratio>.3&&ratio<1,'Swoop energy trade out of range '+ratio)

 // E. Ground: hold the dive all the way down; the wing must flare, never pierce.
 s=rig(fps)
 s.run(45,{climb:-1},()=>s.glider.root.position.y<FLOOR+40&&s.pilot.pitch>-.1)
 const g=s.log
 out.ground={lowest:+min(g,'y').toFixed(1),speedAtLowest:+g.find(r=>r.y===min(g,'y')).v.toFixed(1),seconds:+s.now().toFixed(1)}

 // Camera through the full ground dive and flare.
 const cams=g
 out.camera={maxSwing:+max(cams.slice(2),'swing').toFixed(1),maxLens:+max(cams.slice(2),'lens').toFixed(1),armMin:+min(cams,'arm').toFixed(2),armMax:+max(cams,'arm').toFixed(2),fovMax:+max(cams,'fov').toFixed(1)}
 assert.ok(out.camera.maxLens<14,'Lens changes too fast')
 assert.ok(out.camera.armMax<13,'Camera trails too far')
}
// Camera swing in the open-air dive (separately, no ground contact).
{
 const s=rig(60);s.run(3,{});s.run(7,{climb:-1});s.run(4,{climb:1});s.run(6,{})
 const c=s.log.slice(2)
 report.camera60={maxSwing:+max(c,'swing').toFixed(1),maxLens:+max(c,'lens').toFixed(1),arm:[+min(c,'arm').toFixed(2),+max(c,'arm').toFixed(2)],fovMax:+max(c,'fov').toFixed(1)}
 assert.ok(report.camera60.maxSwing<30,'Camera swings abruptly in open air')
}

// F. Auto fly and courses are untouched: `pace` marks non-manual input.
{
 const s=rig(30);s.run(5,{climb:-1,pace:16})
 assert.equal(s.pilot.manual,false);assert.ok(max(s.log,'dive')===0&&min(s.log,'pitch')>=-.9-1e-6,'Auto input dove')
 report.auto={dive:0,pitchMin:+min(s.log,'pitch').toFixed(3)}
}

// G. launchFrom declines cleanly.
{
 const camera=new T.PerspectiveCamera(60,1.6,.24,4600),bird=new T.Group(),pilot=createPilot(camera,bird,world)
 pilot.update(1/30,{turn:.3})
 const snap=()=>JSON.stringify([bird.position.toArray(),bird.rotation.toArray(),pilot.speed,pilot.yaw,pilot.pitch,pilot.bank,camera.position.toArray()])
 const before=snap()
 let solid=null
 for(let x=-300;x<=300&&!solid;x+=7)for(let z=-60;z>=-700&&!solid;z-=7){
  const p=new T.Vector3(x,-60,z);if(world.cast(p,new T.Vector3(x+1,-60,z),.1))solid=[x,-60,z]
 }
 assert.ok(solid,'No solid point found')
 const bad=[[0,-500,-100],[0,900,-100],[NaN,0,0],null,[1,2],solid]
 const res=bad.map(p=>pilot.launchFrom(p,0,0))
 res[6]=pilot.launchFrom(site,'north')
 assert.deepEqual(res.slice(0,5),[false,false,false,false,false])
 assert.equal(res[5],false,'Launched inside a solid');assert.equal(res[6],false,'Accepted a non-numeric yaw')
 assert.equal(snap(),before,'A refused launch changed state')
 assert.equal(pilot.launchFrom(site,1.2,.1),true)
 assert.ok(bird.position.distanceTo(new T.Vector3(...site))<1e-6&&Math.abs(pilot.yaw-1.2)<1e-9&&Math.abs(pilot.pitch-.1)<1e-9)
 pilot.launch();assert.ok(bird.position.distanceTo(new T.Vector3(...district.launch))<1e-6,'launch() changed')
 report.launchFrom={declined:['below floor','above ceiling','NaN','null','short array','inside solid '+solid,'non-numeric yaw'],accepted:site}
}
writeFileSync(new URL('../after/dive-report.json',import.meta.url),JSON.stringify(report,null,1))
console.log(JSON.stringify(report))
console.log('Dive: trim, dive, release, swoop, ground flare, camera and launchFrom pass at 10, 30 and 60 fps.')

// Motion frames in the real page (local Chrome, offline): after/dive-*.jpg and after/dive-sheet.jpg.
// Skip with --no-render.
if(!process.argv.includes('--no-render')){
 const {chromium}=await import('playwright-core')
 const {build}=await import('esbuild')
 const {readFileSync}=await import('node:fs')
 const {pathToFileURL}=await import('node:url')
 const {resolve}=await import('node:path')
 const root=new URL('..',import.meta.url).pathname
 const probe=`
window.diveRig=(at,yaw)=>{
 guide=nightFlight();toggleFlight();guide=null;auto=null
 if(!pilot.launchFrom(at,yaw,0))throw Error('launchFrom refused '+at)
 let t=0
 window.diveTo=(target,input)=>{
  while(t<target-1e-5){const dt=Math.min(1/60,target-t);t+=dt;u.clock.value=t;pilot.update(dt,input);bird.animate(t,pilot.speed,pilot.bank,pilot.pitch)}
  heavens.position.copy(camera.position)
  film.render(scene,camera)
  return {t:+t.toFixed(2),y:+bird.root.position.y.toFixed(0),v:+pilot.speed.toFixed(1),pitch:+(pilot.pitch*57.3).toFixed(0),tuck:+pilot.dive.toFixed(2),fov:+camera.fov.toFixed(1)}
 }
}`
 const bundle=await build({stdin:{contents:readFileSync(root+'src/main.js','utf8')+probe,resolveDir:resolve(root+'src')},bundle:true,write:false,minify:true})
 const html=root+'dive-inspect.html'
 writeFileSync(html,readFileSync(root+'src/page.html','utf8').replace('/*house*/',()=>readFileSync(root+'src/house.css','utf8')).replace('/*program*/',()=>bundle.outputFiles[0].text.replaceAll('</script','<\\/script')))
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']})
 const shots=[]
 try{
  const page=await browser.newPage({viewport:{width:880,height:550}})
  const errors=[];page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{window.requestAnimationFrame=fn=>{window.frame=fn;return 1}})
  await page.goto(pathToFileURL(html).href);await page.addStyleTag({content:'nav,#help,#course,#lift{visibility:hidden}'})
  await page.evaluate(()=>frame(100))
  // Below the cloud deck, looking north over the city: trim, dive, swoop, release.
  const at=process.env.DIVE_AT?JSON.parse(process.env.DIVE_AT):[-40,330,-60]
  await page.evaluate(([a,y])=>diveRig(a,y),[at,0])
  const plan=[[1.5,{},'trim'],[3,{},'trim'],[4,{climb:-1},'dive'],[5,{climb:-1},'dive'],[6.5,{climb:-1},'dive'],[8,{climb:-1},'dive'],
   [9,{climb:1},'swoop'],[10,{climb:1},'swoop'],[11.5,{climb:1},'swoop'],[13,{},'release'],[15,{},'release'],[18,{},'release']]
  for(const [t,input,phase] of plan){
   const s=await page.evaluate(([t,i])=>diveTo(t,i),[t,input])
   const name=`dive-${String(Math.round(t*10)).padStart(3,'0')}-${phase}.jpg`
   await page.screenshot({path:root+'after/'+name,quality:90})
   shots.push({name,phase,...s});console.log(name,JSON.stringify(s))
  }
  if(errors.length)throw Error('Page errors: '+errors.join(' | '))
  const cells=shots.map(s=>`<figure><img src="${s.name}"><figcaption>${s.phase} · ${s.t}s · ${s.v} m/s · y ${s.y} · pitch ${s.pitch}° · tuck ${s.tuck} · fov ${s.fov}</figcaption></figure>`).join('')
  writeFileSync(root+'after/dive-sheet.html',`<style>body{margin:0;background:#0b0a10;color:#e8dcc0;font:12px Georgia,serif;display:grid;grid-template-columns:repeat(4,440px);gap:6px;padding:6px}figure{margin:0}img{width:440px;display:block}figcaption{padding:3px 2px}</style>${cells}`)
  const sheet=await browser.newPage({viewport:{width:1790,height:900}})
  await sheet.goto(pathToFileURL(root+'after/dive-sheet.html').href)
  await sheet.screenshot({path:root+'after/dive-sheet.jpg',quality:88,fullPage:true})
 }finally{await browser.close()}
 console.log('Rendered',shots.length,'dive frames and after/dive-sheet.jpg')
}
