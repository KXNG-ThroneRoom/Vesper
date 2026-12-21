// node test/wall.mjs — r5-flight: air brake, wall cling and push-off, at 10, 30 and 60 fps.
// Finds broad open walls in the real district collision, flies head-on into them, and checks:
// he clings (speed 0, body outside geometry, no NaN), each push-off key leaves in the expected
// direction with clear air and no re-strike, a key held through the strike is latched, E climbs,
// glancing hits still slide, Auto-style input never clings (and kicks him clear when it takes
// over), the brake slows to the hover-glide and recovers smoothly, and the camera never snaps.
// Writes after/wall-report.json (wall sites and numbers, also used for the render scripts).
import {strict as assert} from 'node:assert'
import {writeFileSync,mkdirSync} from 'node:fs'
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {createPilot,BRAKE,CLING} from '../src/pilot.js'
import {createGlider} from '../src/glider.js'

const scene=new T.Scene()
const {world}=architecture(scene,{})
const R=2.4,V=(...a)=>new T.Vector3(...a)
const report={walls:[],runs:{}}
const finite=(...v)=>v.every(Number.isFinite)
const max=(a,k)=>Math.max(...a.map(e=>e[k])),min=(a,k)=>Math.min(...a.map(e=>e[k]))

// A broad, flat, vertical wall 34-50 m ahead of an open start point, with clear air both ways
// along it at the strike point and room to kick back, so every push-off has a true answer.
function findWalls(){
 const out=[]
 for(const y of [40,-30,110,190,-90])for(let x=-260;x<=300;x+=26)for(let z=-60;z>=-640;z-=26)for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2]){
  if(out.length>=3)return out
  if(out.some(w=>Math.hypot(w.start[0]-x,w.start[2]-z)<120))continue
  const p=V(x,y,z),d=V(-Math.sin(yaw),0,-Math.cos(yaw))
  const h=world.cast(p,p.clone().addScaledVector(d,70),R)
  if(!h)continue
  const dist=h.t*70,n=h.normal
  if(dist<34||dist>50||Math.abs(n.y)>.05||-n.dot(d)<.98)continue
  const across=V(-d.z,0,d.x)
  let ok=true
  for(const [s,u] of [[-8,0],[8,0],[0,5],[0,-5],[-8,5],[8,-5]]){
   const q=p.clone().addScaledVector(across,s);q.y+=u
   const k=world.cast(q,q.clone().addScaledVector(d,70),R)
   if(!k||Math.abs(k.t*70-dist)>1.5||k.normal.dot(n)<.99){ok=false;break}
  }
  if(!ok)continue
  for(const D of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]])if(world.cast(p,p.clone().add(V(...D)),R)){ok=false;break}
  if(!ok)continue
  const at=p.clone().addScaledVector(d,dist-.1),nn=V(n.x,0,n.z).normalize(),yf=Math.atan2(nn.x,nn.z)
  const t=V(Math.cos(yf),0,-Math.sin(yf))
  const lane=v=>!world.cast(at,at.clone().addScaledVector(v.normalize(),30),R)
  if(!lane(t.clone().multiplyScalar(.87).addScaledVector(nn,.5))||!lane(t.clone().multiplyScalar(-.87).addScaledVector(nn,.5))||
     !lane(nn.clone())||!lane(nn.clone().add(V(0,1.4,0))))continue
  out.push({start:[x,y,z],yaw,dist:+dist.toFixed(1),normal:nn.toArray().map(v=>+v.toFixed(3)),strike:at.toArray().map(v=>+v.toFixed(1))})
 }
 return out
}
const walls=findWalls()
assert.ok(walls.length>=2,'Found only '+walls.length+' broad open walls')
report.walls=walls

function rig(fps,start,yaw,pitch=0){
 const camera=new T.PerspectiveCamera(60,1.6,.24,4600),glider=createGlider()
 const pilot=createPilot(camera,glider.root,world)
 assert.equal(pilot.launchFrom(start,yaw,pitch),true,'launchFrom refused '+start)
 const dt=1/fps,log=[];let t=0
 const prev=V(),lastOff=V().subVectors(camera.position,glider.root.position),off=V()
 function run(seconds,input,stop){
  for(let i=0;i<Math.round(seconds*fps);i++){
   prev.copy(pilot.position)
   const v0=pilot.speed
   pilot.update(dt,typeof input==='function'?input(t):input)
   t+=dt;glider.animate(t,pilot.speed,pilot.bank,pilot.pitch)
   const p=pilot.position,r=glider.root.position
   assert.ok(finite(p.x,p.y,p.z,r.x,r.y,r.z,pilot.speed,pilot.yaw,pilot.pitch,camera.position.x,camera.position.y,camera.position.z),'NaN at '+t.toFixed(2))
   assert.equal(world.cast(prev,p,R*.6),null,`Passed through geometry at ${t.toFixed(2)}s`)
   off.subVectors(camera.position,r)
   const swing=off.distanceTo(lastOff)/dt;lastOff.copy(off)
   log.push({t,y:p.y,v:pilot.speed,cl:pilot.clinging,swing,accel:(pilot.speed-v0)/dt,cam:camera.position.distanceTo(r),ab:pilot.airbrake})
   if(stop&&stop())break
  }
 }
 return {pilot,glider,camera,run,log,now:()=>t}
}
const strike=(fps,w,input={})=>{
 const s=rig(fps,w.start,w.yaw)
 s.run(6,input,()=>s.pilot.clinging)
 assert.ok(s.pilot.clinging,`No cling on a head-on strike at ${w.start} (${fps} fps)`)
 return s
}

for(const fps of [10,30,60]){
 const out=report.runs[fps]={walls:[]}
 for(const w of walls){
  const r={},n=V(...w.normal),yf=Math.atan2(n.x,n.z),right=V(Math.cos(yf),0,-Math.sin(yf))
  // Strike and hold, hands off.
  let s=strike(fps,w)
  const hitV=s.log.at(-2).v,c0=s.pilot.position.clone(),t0=s.now()
  s.run(1.6,{})
  assert.ok(s.pilot.clinging,'Fell off the wall while holding')
  assert.equal(s.pilot.speed,0,'Still moving along the path on the wall')
  const p=s.pilot.position,b=s.glider.root.position
  assert.equal(world.cast(p,p.clone().addScaledVector(n,.01),R*.95),null,'Body sphere inside geometry on the wall')
  const face=world.cast(b,b.clone().addScaledVector(n,-3),.05),gap=face?face.t*3:Infinity
  assert.ok(gap>.25&&gap<1.2,'Body not pressed to the wall: '+gap)
  assert.equal(world.cast(b,b.clone().addScaledVector(n,.01),.25),null,'Visible body inside the wall')
  const drop=c0.y-p.y
  assert.ok(drop>=0&&drop<3,'Slip on the wall '+drop)
  const hold=s.log.filter(e=>e.t>t0)
  r.strike={speed:+hitV.toFixed(1),drop:+drop.toFixed(2),gap:+gap.toFixed(2),camMin:+min(hold,'cam').toFixed(2),swing:+max(hold,'swing').toFixed(1)}
  assert.ok(r.strike.camMin>4,'Camera crowds him on the wall')
  assert.ok(r.strike.swing<30,'Camera snaps onto the wall view '+r.strike.swing)
  // Each push-off key: a short press, then hands off.
  r.push={}
  for(const [kind,input,check] of [
   ['left',{turn:-1},d=>d.dot(right)<-6&&d.dot(n)>3],
   ['right',{turn:1},d=>d.dot(right)>6&&d.dot(n)>3],
   ['back',{climb:-1},d=>d.dot(n)>18&&Math.abs(d.dot(right))<.5*d.dot(n)],
   ['up',{climb:1},d=>d.dot(n)>5&&d.y>6],
  ]){
   s=strike(fps,w);s.run(.5,{})
   const from=s.pilot.position.clone(),clings=s.pilot.clings,tp=s.now()
   s.run(.2,input);s.run(1.1,{})
   const d=s.pilot.position.clone().sub(from),after=s.log.filter(e=>e.t>tp)
   assert.ok(!s.pilot.clinging&&s.pilot.clings===clings,`${kind}: still on or back on the wall`)
   assert.equal(s.pilot.pushed?.kind,kind,'Push-off kind')
   assert.ok(s.pilot.pushed.clear,`${kind}: push-off direction not clear`)
   assert.ok(check(d),`${kind}: moved ${d.toArray().map(v=>v.toFixed(1))} (n ${n.toArray()}, right ${right.toArray().map(v=>v.toFixed(2))})`)
   const vend=s.pilot.speed
   assert.ok(max(after,'v')>=CLING.PUSH-1,`${kind}: no burst`)
   assert.ok(vend>18,`${kind}: speed died after the push (${vend}): a re-strike?`)
   assert.ok(max(after,'swing')<40&&min(after,'cam')>4,`${kind}: camera whips or crowds after the push`)
   r.push[kind]={d:d.toArray().map(v=>+v.toFixed(1)),out:+d.dot(n).toFixed(1),side:+d.dot(right).toFixed(1),vEnd:+vend.toFixed(1),swing:+max(after,'swing').toFixed(1)}
  }
  // Shift on the push gives the bigger burst.
  s=strike(fps,w);s.run(.5,{});s.run(.1,{turn:1,boost:true})
  assert.ok(s.pilot.pushed.kind==='right'&&s.pilot.speed>CLING.PUSH+6,'Boosted push-off')
  // A key held through the strike is latched: it does not fire at once, but fires once held long.
  {
   // W held gently all the way in (a slight climb), then firmly on the wall.
   const q=strike(fps,w,{climb:.35})
   q.run(.4,{climb:1});assert.ok(q.pilot.clinging,'A key held through the strike fired at once')
   q.run(1,{climb:1});assert.ok(!q.pilot.clinging&&q.pilot.pushed.kind==='up','A long-held key never fired')
   const q2=strike(fps,w,{climb:.35})
   q2.run(.2,{climb:.35});q2.run(.2,{});q2.run(.1,{climb:-1})
   assert.ok(!q2.pilot.clinging&&q2.pilot.pushed.kind==='back','Release and press again did not push off')
  }
  // E climbs along the face.
  s=strike(fps,w);s.run(.4,{});const y0=s.pilot.position.y;s.run(1,{vertical:1})
  r.climb=+(s.pilot.position.y-y0).toFixed(2)
  assert.ok(r.climb>2,'E does not climb the wall')
  // Glancing: ~65° off the normal still slides or veers, and keeps flying.
  r.glance=[]
  for(const off of [1.15,-1.15]){
   const g=rig(fps,w.start,w.yaw+off)
   g.run(5,{turn:-Math.sign(off)*.35})
   assert.equal(g.pilot.clings,0,'A glancing pass clung')
   assert.ok(g.pilot.speed>15,'Glancing pass stalled '+g.pilot.speed)
   r.glance.push(+g.pilot.speed.toFixed(1))
  }
  // A shallow (~25°) run, steered into the wall, really scrapes it: it slides along and flies on.
  {
   const at=V(...w.strike),lane=world.cast(at.clone().addScaledVector(n,.5),at.clone().addScaledVector(n,.5).addScaledVector(right,70),R)
   const t=right.clone().multiplyScalar(lane?-1:1),d=t.clone().multiplyScalar(25).addScaledVector(n,-12).normalize()
   const from=at.clone().addScaledVector(n,2).addScaledVector(d,-10)
   let best=null
   for(const turn of [-.6,.6]){
    const g=rig(fps,from.toArray(),Math.atan2(-d.x,-d.z));g.pilot.assist=0 // the assist would keep him off the wall; this is about the contact itself
    let touched=false
    g.run(3,t=>({turn:touched||t>.35?0:turn}),()=>{const h=world.cast(g.pilot.position,g.pilot.position.clone().addScaledVector(n,-(R+.3)),.01);if(h&&h.t*(R+.3)<R+.1)touched=true})
    g.run(1.5,{})
    if(touched&&!g.pilot.clings){best=g;break}
    if(touched)best=g
   }
   assert.ok(best,'The shallow run never touched the wall')
   assert.equal(best.pilot.clings,0,'A shallow scrape clung')
   assert.ok(best.pilot.speed>15,'A shallow scrape stalled '+best.pilot.speed)
   r.scrape=+best.pilot.speed.toFixed(1)
  }
  // Auto-style input (pace) flies straight at it and never clings.
  const a=rig(fps,w.start,w.yaw);a.run(5,{pace:22})
  assert.equal(a.pilot.clings,0,'Auto input clung')
  // Auto taking over a clinging glider kicks him clear first.
  s=strike(fps,w);s.run(.6,{})
  const on=s.pilot.position.clone();s.run(1.2,{pace:16})
  assert.ok(!s.pilot.clinging&&s.pilot.position.clone().sub(on).dot(n)>4,'Auto did not take him off the wall')
  out.walls.push(r)
 }
 // Air brake from boost in open sky, then release.
 {
  let sky=null
  search: for(const y of [520,480,440])for(let x=-200;x<=200;x+=40)for(let z=-140;z>=-600;z-=40){
   const p=V(x,y,z);if(!world.cast(p,V(x,y-40,z-300),8)){sky=[x,y,z];break search}
  }
  assert.ok(sky,'No open sky for the brake test')
  const s=rig(fps,sky,0)
  s.run(5,{boost:true})
  const v0=s.pilot.speed,tb=s.now()
  s.run(4,{brake:true})
  const br=s.log.filter(e=>e.t>tb)
  const reach=br.find(e=>e.v<=BRAKE.SPEED+1.5)
  assert.ok(reach,'Brake never reached the slow glide; ended '+s.pilot.speed)
  const sinks=br.slice(1).map((e,i)=>(e.y-br[i].y)*fps)
  const tr=s.now();s.run(10,{})
  const rel=s.log.filter(e=>e.t>tr),back=rel.find(e=>e.v>24)
  const B=out.brake={site:sky,from:+v0.toFixed(1),slowAfter:+(reach.t-tb).toFixed(2),slow:+br.at(-1).v.toFixed(2),
   sinkMax:+(-Math.min(...sinks)).toFixed(2),decelMax:+(-min(br,'accel')).toFixed(1),firstFrame:+br[0].accel.toFixed(1),
   recoverAfter:back?+(back.t-tr).toFixed(2):null,accelMax:+max(rel,'accel').toFixed(2),airbrake:+max(br,'ab').toFixed(2),
   swing:+max(s.log.slice(2),'swing').toFixed(1)}
  assert.ok(v0>45,'Boost did not build speed '+v0)
  assert.ok(B.slowAfter<3,'Brake too slow: '+B.slowAfter)
  assert.ok(B.sinkMax<BRAKE.SINK+1,'Sinks like a stone while braking '+B.sinkMax)
  assert.ok(B.recoverAfter!==null&&B.recoverAfter<9,'Slow to recover after the brake')
  assert.ok(B.accelMax<12,'Release jolts: '+B.accelMax)
  assert.ok(B.airbrake>.95,'Air brake never fully open')
  assert.ok(B.firstFrame>-40,'Brake bites in one frame '+B.firstFrame)
  assert.ok(B.swing<30,'Camera snaps while braking '+B.swing)
 }
}
mkdirSync(new URL('../after',import.meta.url),{recursive:true})
writeFileSync(new URL('../after/wall-report.json',import.meta.url),JSON.stringify(report,null,1))
console.log(JSON.stringify(report))
console.log('Wall: cling, push-off left/right/back/up, latch, climb, glance, auto and brake pass at 10, 30 and 60 fps.')
