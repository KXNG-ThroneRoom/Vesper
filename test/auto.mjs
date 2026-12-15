// Auto fly long-flight check. Run with node test/auto.mjs (technical director, 2026-12-15).
// Several long seeded flights at 10, 30 and 60 fps: numeric stability, district bounds,
// progress and variety, camera, wall contact, CPU budget, and jump-free entry and takeover.
import {strict as assert} from 'node:assert'
import {writeFileSync,mkdirSync} from 'node:fs'
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {createPilot} from '../src/pilot.js'
import {nightFlight} from '../src/night-flight.js'
import {autoFly} from '../src/auto-fly.js'

const scene=new T.Scene()
const {world}=architecture(scene,{})
let casts=0
const counted={cast:(a,b,r)=>{casts++;return world.cast(a,b,r)}}
const report=[],fails=[]
const finite=(...v)=>v.every(Number.isFinite)
const BOX={x:[-300,300],y:[-300,200],z:[-620,60]} // the district, well inside the pilot's soft bounds

function flight({fps,aspect,seed,seconds,entry}){
 const camera=new T.PerspectiveCamera(60,aspect,.24,4600),bird=new T.Group()
 const pilot=createPilot(camera,bird,counted),dt=1/fps
 let auto
 const prev=new T.Vector3()
 // Entry: from the terrace, after a manual glide, or during night flight.
 if(entry==='manual')for(let i=0;i<4*fps;i++)pilot.update(dt,{turn:.3,climb:-.1})
 if(entry==='night'){const g=nightFlight();for(let i=0;i<20*fps;i++)pilot.follow(dt,g(dt))}
 prev.copy(bird.position)
 auto=autoFly(counted,{seed,fresh:entry==='terrace'})
 pilot.update(dt,auto.steer(dt,bird.position,pilot.yaw,pilot.pitch))
 const entryJump=bird.position.distanceTo(prev)
 assert.ok(entryJump<60*dt+1,`entry jump ${entryJump.toFixed(2)} m (${entry})`)

 const cells=new Set(),targets=new Set(),window=[]
 let contact=0,closeCam=0,minCam=Infinity,maxBankRate=0,lastBank=pilot.bank,ms=0
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity]
 casts=0
 const N=seconds*fps
 for(let i=0;i<N;i++){
  prev.copy(bird.position)
  const t0=performance.now()
  pilot.update(dt,auto.steer(dt,bird.position,pilot.yaw,pilot.pitch))
  ms+=performance.now()-t0
  const p=bird.position,where=`${(i/fps).toFixed(1)}s at ${p.toArray().map(Math.round)} seed ${seed} ${fps}fps`
  assert.ok(finite(p.x,p.y,p.z,pilot.yaw,pilot.pitch,pilot.bank,pilot.speed,camera.position.x,camera.position.y,camera.position.z),'NaN at '+where)
  assert.ok(p.x>BOX.x[0]&&p.x<BOX.x[1]&&p.y>BOX.y[0]&&p.y<BOX.y[1]&&p.z>BOX.z[0]&&p.z<BOX.z[1],'Left the district at '+where+' target '+auto.state.target+' escapes '+auto.state.escapes+' speed '+pilot.speed.toFixed(1)+' pitch '+pilot.pitch.toFixed(2)+' path '+window.map(w=>w.toArray().map(Math.round).join(' ')).join(' | '))
  ;['x','y','z'].forEach((k,j)=>{lo[j]=Math.min(lo[j],p[k]);hi[j]=Math.max(hi[j],p[k])})
  const moved=p.distanceTo(prev)
  if(moved<.6*pilot.speed*dt)contact++
  const cam=camera.position.distanceTo(p)
  minCam=Math.min(minCam,cam);if(cam<3)closeCam++
  maxBankRate=Math.max(maxBankRate,Math.abs(pilot.bank-lastBank)/dt);lastBank=pilot.bank
  cells.add([p.x,p.y,p.z].map(v=>Math.floor(v/40)).join())
  if(auto.state.target)targets.add(auto.state.target.join())
  if(i%fps===0){
   window.push(p.clone());if(window.length>21)window.shift()
   if(window.length===21)assert.ok(Math.max(...window.map(w=>w.distanceTo(window[0])))>40,'Stuck for 20 s at '+where+' target '+auto.state.target+' escapes '+auto.state.escapes+' speed '+pilot.speed.toFixed(1)+' yaw '+pilot.yaw.toFixed(2)+' path '+window.map(w=>w.toArray().map(Math.round).join(' ')).join(' | '))
  }
 }
 const r={seed,fps,entry,seconds,entryJump:+entryJump.toFixed(2),cells:cells.size,targets:targets.size,legs:auto.state.legs,escapes:auto.state.escapes||0,
  contactPct:+(100*contact/N).toFixed(2),closeCamPct:+(100*closeCam/N).toFixed(2),minCam:+minCam.toFixed(2),
  maxBankRate:+maxBankRate.toFixed(2),castsPerFrame:+(casts/N).toFixed(2),msPerFrame:+(ms/N).toFixed(3),
  extent:lo.map((v,j)=>[Math.round(v),Math.round(hi[j])])}
 // Takeover: the player's first input continues from the current pose.
 const before=bird.position.clone()
 pilot.update(dt,{turn:-.6,climb:.3})
 r.takeoverJump=+bird.position.distanceTo(before).toFixed(2)
 report.push(r);console.log(JSON.stringify(r))
 const check=(ok,msg)=>{if(!ok)fails.push(msg)}
 check(r.takeoverJump<6,'Jump on manual takeover')
 check(r.cells>=25,`Too little exploration (${r.cells} cells) seed ${seed}`)
 check(r.targets>=8,`Too few destinations (${r.targets}) seed ${seed}`)
 check(r.contactPct<3,`Too much wall contact ${r.contactPct}% seed ${seed}`)
 check(r.closeCamPct<3,`Camera crowded ${r.closeCamPct}% seed ${seed}`)
 check(r.castsPerFrame<12,'Collision budget exceeded')
}

flight({fps:60,aspect:1.6,seed:1,seconds:600,entry:'terrace'})
flight({fps:30,aspect:.5,seed:7,seconds:600,entry:'manual'})
flight({fps:10,aspect:1.6,seed:42,seconds:600,entry:'night'})
flight({fps:60,aspect:.5,seed:2026,seconds:420,entry:'terrace'})
mkdirSync('after',{recursive:true})
writeFileSync('after/auto-test.json',JSON.stringify({fails,report},null,1))
assert.deepEqual(fails,[])
console.log('Auto fly: long flights stay in the district, keep exploring, and hand over without jumps.')
