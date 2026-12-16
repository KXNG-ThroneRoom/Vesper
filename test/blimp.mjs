// Blimp checks (2026-12-15). Run with node test/blimp.mjs.
// The loop keeps the whole airship (hull, fins, gondola, plus a margin) clear of every tower,
// stays within 250-380 m, the hull is solid to a glider, and the sign schedule is well formed.
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {blimpPose,blimpPosition,LAP,MESSAGES,CYCLE,messageAt,fallbackBeat,HULL,dailyIndex,leadFor,arcAt} from '../src/blimp.js'

const u={clock:{value:0}}
const scene=new T.Scene()
const {world}=architecture(scene,u)
const MARGIN=+(process.env.MARGIN||30)
let worst=Infinity,where=null,lo=Infinity,hi=-Infinity
const pose={p:new T.Vector3(),q:new T.Quaternion()},a=new T.Vector3(),b=new T.Vector3()
const still=world.still // the static city alone, without the airship's own collider
for(let t=0;t<LAP;t+=1){
 blimpPose(t,pose);lo=Math.min(lo,pose.p.y);hi=Math.max(hi,pose.p.y)
 // Spheres along the axis, each the local hull radius plus the margin; fins and gondola too.
 // Axis spheres, then the car with its nacelles and props (centre y -18, 12 m) and the nose mooring line.
 for(const [x,y,rr] of [...Array.from({length:15},(_,i)=>[-60+i*8,0,null]),[6,-18,12],[50,-11,6]]){
  const R=HULL.radius,r=x>=0?R*Math.pow(Math.max(0,1-Math.pow(x/HULL.nose,2.4)),1/2.4):R*Math.sqrt(Math.max(0,1-(x/HULL.tail)**2))
  const rad=(rr??Math.max(r,x<-40?19:4))+MARGIN
  a.set(x,y,0).applyQuaternion(pose.q).add(pose.p)
  for(let m=MARGIN;m>=0;m-=5){
   const h=still(a,b.copy(a).add(new T.Vector3(0,.01,0)),rad-MARGIN+m)
   if(h){const gap=m;if(gap<worst){worst=gap;where=[t,x,pose.p.toArray().map(Math.round)]}}else break
  }
  if(worst<=0)break
 }
}
u.clock.value=0
console.log(`blimp altitude ${lo.toFixed(0)}-${hi.toFixed(0)} m; ${worst===Infinity?'clear of all geometry by >'+MARGIN+' m':'closest approach <'+worst+' m at '+JSON.stringify(where)}`)
assert.ok(lo>=250&&hi<=380,'Altitude band 250-380 m')
assert.ok(worst===Infinity,'Blimp must keep '+MARGIN+' m from every tower')
// Solid: a glider heading straight at the hull from the side is stopped at its skin.
for(const t of[0,37,90,150]){
 u.clock.value=t;blimpPose(t,pose)
 const side=new T.Vector3(0,0,1).applyQuaternion(pose.q)
 const from=pose.p.clone().addScaledVector(side,60),to=pose.p.clone().addScaledVector(side,-60)
 const h=world.cast(from,to,2.4)
 assert.ok(h,'Hull must be solid at t='+t)
 const stop=from.clone().lerp(to,h.t).distanceTo(pose.p)
 assert.ok(stop>HULL.radius&&stop<HULL.radius+5,'Contact at the skin, got '+stop.toFixed(1))
 assert.ok(h.normal.dot(side)>.9,'Normal points out of the flank')
 // A glider caught just inside the skin (the airship drifted onto it) may always leave outward.
 assert.ok(!world.cast(pose.p.clone().addScaledVector(side,13),from,2.4),'Exit allowed')
 assert.ok(blimpPosition().distanceTo(pose.p)<.01,'blimpPosition tracks the pose')
}
// Messages: every line fits the 15-character sign; the schedule cycles in order.
for(const m of MESSAGES)for(const l of m)assert.ok(l.length<=12&&/^[A-Z .']+$/.test(l),'Bad line '+l)
let last=-1,seen=new Set()
for(let b=0;b<CYCLE;b+=.25){const m=messageAt(b);assert.ok(m.index>=last);last=m.index;seen.add(m.index)}
assert.equal(seen.size,MESSAGES.length)
for(const b of[3,700.4,5000.9]){const m=messageAt(b);assert.ok(m.start<=b&&b-m.start<CYCLE,'Message start must be in this cycle at beat '+b)}
for(let t=0;t<600;t+=.1)assert.ok(fallbackBeat(t+.1)>fallbackBeat(t),'Fallback beat always advances')
// The session opener is chosen by calendar day: same all day, different the next day.
const d0=new Date(2026,11,15,1),d1=new Date(2026,11,15,23),d2=new Date(2026,11,16,9)
assert.equal(dailyIndex(d0),dailyIndex(d1),'Same opener all day')
assert.notEqual(dailyIndex(d1),dailyIndex(d2),'A new opener tomorrow')
const week=new Set(Array.from({length:7},(_,i)=>dailyIndex(new Date(2026,11,15+i))));assert.equal(week.size,7,'Seven different openers in a week')
for(let i=0;i<MESSAGES.length;i++){assert.equal(messageAt(leadFor(i)+.1).index,i);assert.ok(Number.isInteger(leadFor(i)),'Messages start on whole beats')}
for(let t=0;t<LAP;t+=.5)assert.ok(arcAt(t+.5)>arcAt(t)||arcAt(t+.5)<.01,'The airship always moves forward')
console.log(`${MESSAGES.length} messages, one cycle ${CYCLE} beats (~${(CYCLE*1.13/60).toFixed(1)} min); hull solid; position export ok.`)
