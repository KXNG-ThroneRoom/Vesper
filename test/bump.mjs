// The courier bumps into the Undercity's people, horses, carts and fires (feat/bump). node test/bump.mjs
// For each kind: walk the courier at one for 4 s with src/bump.js hooked into foot.js, and again
// without it. With it, he must never sink more than a few centimetres into the shape, never pass
// through a wall, never leave his footing, and still be free to walk away afterwards.
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {createFoot} from '../src/foot.js'
import {createBump} from '../src/bump.js'

const scene=new T.Scene()
const {world}=architecture(scene,{})
scene.updateMatrixWorld(true)
let clock=1000
const bump=createBump(scene,()=>clock)
const G=-325,RC=.3
const v3=(x,y,z)=>new T.Vector3(x,y,z)
// distance from p to a shape's edge (negative: inside)
function gap(p,s){
  if(s.box){const qx=Math.max(s.x-s.hx,Math.min(p.x,s.x+s.hx)),qz=Math.max(s.z-s.hz,Math.min(p.z,s.z+s.hz));return Math.hypot(p.x-qx,p.z-qz)-RC-(qx===p.x&&qz===p.z?Math.min(s.hx-Math.abs(p.x-s.x),s.hz-Math.abs(p.z-s.z)):0)}
  const ex=s.bx-s.ax,ez=s.bz-s.az,ll=ex*ex+ez*ez,k=ll>1e-8?Math.max(0,Math.min(1,((p.x-s.ax)*ex+(p.z-s.az)*ez)/ll)):0
  return Math.hypot(p.x-s.ax-ex*k,p.z-s.az-ez*k)-s.r-RC
}
const centre=s=>s.box?[s.x,s.z]:[(s.ax+s.bx)/2,(s.az+s.bz)/2]
const nearestOf=(p,kinds)=>{let b=null,bd=1e9;for(const s of bump.near(p,clock))if(kinds.includes(s.kind)){const d=gap(p,s);if(d<bd){bd=d;b=s}}return[b,bd]}
// a clear start r metres from (x,z) on the floor with a straight walk to it
function startNear(x,z,r){
  const foot=createFoot(world)
  for(let k=0;k<16;k++){const a=k/16*6.2832,sx=x+Math.cos(a)*r,sz=z+Math.sin(a)*r
    const g=foot.groundAt(sx,G+.5,sz,1,1);if(!g||Math.abs(g.y-G)>.3)continue
    if(world.cast(v3(sx,G+1,sz),v3(x,G+1,z),.32))continue
    let crowd=false;for(const s of bump.near(v3(sx,G,sz),clock))if(gap(v3(sx,G,sz),s)<.3)crowd=true
    if(!crowd)return[sx,sz]}
  return null
}
// Walk at a target for `sec` seconds, steering at it every frame. Returns a log.
function walkAt(kinds,find,{sec=4,hook=true,run=false}={}){
  const tgt=find();if(!tgt)return null
  const [tx,tz]=centre(tgt),st=startNear(tx,tz,3.2);if(!st)return null
  const foot=createFoot(world);if(hook)foot.obstacles(bump.resolve)
  const aim=()=>{const [b]=nearestOf(foot.feet,kinds),c=b?centre(b):[tx,tz];return Math.atan2(-(c[0]-foot.feet.x),-(c[1]-foot.feet.z))}
  foot.enter(v3(st[0],G,st[1]),0,{camYaw:Math.atan2(-(tx-st[0]),-(tz-st[1]))})
  const log=[],look={dx:0,dy:0};let worst=1e9,tunnel=0,prev=foot.feet.clone()
  for(let i=0;i<sec*60;i++){
    clock+=1/60
    look.dx=foot.camYaw-aim()
    foot.update(1/60,{forward:1,run,look},()=>false)
    const [b,d]=nearestOf(foot.feet,kinds);if(b)worst=Math.min(worst,d)
    const c=foot.feet.clone().setY(foot.feet.y+1)
    if(world.cast(prev.clone().setY(prev.y+1),c,.05))tunnel++
    prev=foot.feet.clone()
    if(i%30===0)log.push(`t=${(i/60).toFixed(1)} feet=${foot.feet.toArray().map(v=>v.toFixed(2)).join(',')} ${b?b.kind:'-'} gap=${d.toFixed(2)}`)
  }
  // then turn round and walk away: never held fast
  const from=foot.feet.clone()
  for(let i=0;i<90;i++){clock+=1/60;look.dx=foot.camYaw-(aim()+Math.PI);foot.update(1/60,{forward:1,look},()=>false)}
  return {kind:tgt.kind,at:[tx.toFixed(1),tz.toFixed(1)],start:st.map(v=>v.toFixed(1)),worst,tunnel,state:foot.state,y:foot.feet.y,away:foot.feet.distanceTo(from),log}
}
// candidates by kind, scanned over the floor
function firstOf(kinds,filter=()=>true){
  for(let x=-330;x<300;x+=6)for(let z=-610;z<-330;z+=6){const p=v3(x,G,z)
    for(const s of bump.near(p,clock))if(kinds.includes(s.kind)&&Math.abs(s.y0-G)<.2&&filter(s)){
      const [cx,cz]=centre(s);if(startNear(cx,cz,3.2))return s}}
  return null
}
const cases=[
  ['a person standing at a brazier',['person'],()=>firstOf(['person'])],
  ['a walker in the street',['walker'],()=>firstOf(['walker'])],
  ['a brazier fire',['fire'],()=>firstOf(['fire'])],
  ['a parked handcart',['cart'],()=>firstOf(['cart'],s=>s.box)],
  ['a horse dray',['dray','coal'],()=>firstOf(['dray','coal'],s=>s.r<.5&&s.r>.4)],
  ['a porter\'s handcart on its beat',['cart'],()=>firstOf(['cart'],s=>!s.box)],
]
let fails=0
for(const [name,kinds,find] of cases){
  const t0=clock
  const on=walkAt(kinds,find);clock=t0
  const off=walkAt(kinds,find,{hook:false});clock=t0+30
  if(!on){console.log('SKIP',name,'(none found)');continue}
  console.log(`\n${name}: ${on.kind} at ${on.at}, start ${on.start}`)
  console.log(' with bump   :',`deepest ${on.worst.toFixed(2)} m, tunnels ${on.tunnel}, ends ${on.state} y ${on.y.toFixed(2)}, walks away ${on.away.toFixed(1)} m`)
  console.log(' without bump:',`deepest ${off.worst.toFixed(2)} m`)
  for(const l of on.log)console.log('   ',l)
  const moving=['walker','dray','coal','cart'].includes(on.kind)&&!kinds.includes('person')
  if(on.worst<(moving?-.25:-.06)||on.tunnel||on.state!=='ground'||Math.abs(on.y-G)>.6||on.away<1){fails++;console.log(' FAIL')}
}
// Stand in the road on Long Street and let a dray come on: it shoulders him aside; he never ends in
// a wall, off the floor, or deep inside it.
{const foot=createFoot(world);foot.obstacles(bump.resolve)
 const p=v3(-110,G,-427.5);foot.enter(p,0);let worst=1e9,met=0,t1=clock
 for(let i=0;i<60*60;i++){clock+=1/60;foot.update(1/60,{},()=>false)
  const [b,d]=nearestOf(foot.feet,['dray','coal','cart','rickshaw','moto']);if(b&&d<.5){met++;worst=Math.min(worst,d)}}
 const inWall=!!world.cast(v3(foot.feet.x,G+1,foot.feet.z),v3(foot.feet.x+.01,G+1,foot.feet.z),.25)
 console.log(`\nstanding in Long Street for 60 s: ${met} frames touching traffic, deepest ${worst.toFixed(2)} m, moved ${foot.feet.distanceTo(p).toFixed(1)} m, ends ${foot.state} y ${foot.feet.y.toFixed(2)}, in a wall: ${inWall}`)
 if(worst<-.3||inWall||foot.state!=='ground')fails++
 clock=t1+60}
// cost: a query where the floor is busiest
const p=v3(-58,G,-372);let t0=performance.now(),n=20000
const vel=v3(0,0,0);for(let i=0;i<n;i++){clock+=1/60;bump.resolve(p,vel,1/60,'ground')}
const us=(performance.now()-t0)/n*1000
p.set(-120,G,-538.4);t0=performance.now();for(let i=0;i<n;i++){clock+=1/60;bump.resolve(p,vel,1/60,'ground')}
const us2=(performance.now()-t0)/n*1000
p.set(0,100,0);t0=performance.now();for(let i=0;i<n;i++)bump.resolve(p,vel,1/60,'ground')
const us3=(performance.now()-t0)/n*1000
console.log(`\nshapes ${bump.count}; resolve ${us.toFixed(1)} us at Rag Fair, ${us2.toFixed(1)} us in the Back Lane traffic, ${us3.toFixed(2)} us up in the city`)
assert.equal(fails,0,'the courier passed into something')
console.log('bump ok')
