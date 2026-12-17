// r5-gondola checks. Run with node test/gondola.mjs.
// Stations are solid; ropes and every cabin, over a whole cycle, stay clear of the static city;
// cabins move, pause at stations and sway within a gentle range; the blimp's air is untouched.
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {LINES,cabinPoses} from '../src/gondolas.js'
import {blimpPose,LAP} from '../src/blimp.js'

const scene=new T.Scene()
const {world}=architecture(scene,{})
const V=a=>new T.Vector3(...a)

// 1. Each station deck stops a glider dropping onto it.
for(const line of LINES)for(const S of[line.a,line.b]){
  const c=[S.B[0]+S.f[0]*12,S.y,S.B[2]+S.f[2]*12]
  const h=world.cast(V([c[0],c[1]+30,c[2]]),V([c[0],c[1]-30,c[2]]),2.4)
  assert.ok(h,`${line.name} station (canopy or deck) must be solid`)
  const y=c[1]+30-60*h.t
  assert.ok(y>S.y+.2&&y<S.y+17,`${line.name} contact on the stage, got y ${y.toFixed(1)} vs deck ${S.y.toFixed(1)}`)
}

// 2. Ropes: every span bay is clear of the static city (stations and hanger excepted at the ends).
const lengths=[]
for(const line of LINES){const lp=line.loop
  let span=0
  for(let i=0;i<lp.n;i++){const j=(i+1)%lp.n
    if(lp.zone[i]>=0||lp.zone[j]>=0)continue
    span+=lp.S[j]-lp.S[i]
    if(i%2)continue
    const near=k=>{for(let d=-8;d<=8;d++)if(lp.zone[(k+d+lp.n)%lp.n]>=0)return true;return false}
    if(near(i))continue
    const h=world.cast(V(lp.pts[i]),V(lp.pts[(i+2)%lp.n]),.25)
    assert.ok(!h,`${line.name} rope touches the city at ${lp.pts[i].map(Math.round)}`)
  }
  lengths.push([line.name,Math.round(span/2),Math.round(lp.length),Math.round(lp.P),line.cabins])
}

// 3. Cabins: over the longest cycle, body, roof and both ends stay clear; they move and pause.
const P=Math.max(...LINES.map(l=>l.loop.P))
let worst=Infinity,where=null,maxPitch=0,maxRoll=0,paused=0,samples=0
const prev=[]
for(let t=0;t<P;t+=.5){
  const poses=cabinPoses(t)
  poses.forEach((c,i)=>{
    const [dx,dz]=c.d
    // The swing moves the car; test the swung centre as the vertex shader places it (roll, then pitch).
    const L=4.6,lx=L*Math.cos(c.roll)*Math.sin(c.pitch),ly=-L*Math.cos(c.roll)*Math.cos(c.pitch),lz=-L*Math.sin(c.roll)
    const centre=[c.p[0]+dx*lx-dz*lz,c.p[1]+ly,c.p[2]+dz*lx+dx*lz]
    const probes=[[centre,1.35],[[c.p[0],c.p[1]-2.9,c.p[2]],.8],[[centre[0]+dx*1.6,centre[1],centre[2]+dz*1.6],1.3],[[centre[0]-dx*1.6,centre[1],centre[2]-dz*1.6],1.3]]
    for(const [q,r] of probes){
      for(let m=1.5;m>=0;m-=.5){
        if(world.cast(V(q),V([q[0],q[1]+.01,q[2]]),r+m)){if(m<worst){worst=m;where=[c.line.name,t,q.map(Math.round)]}}else break
      }
    }
    maxPitch=Math.max(maxPitch,Math.abs(c.pitch));maxRoll=Math.max(maxRoll,Math.abs(c.roll))
    if(prev[i]&&Math.hypot(c.p[0]-prev[i][0],c.p[1]-prev[i][1],c.p[2]-prev[i][2])<.01)paused++
    samples++;prev[i]=c.p
  })
}
assert.ok(worst>0,`a cabin touches the city: ${JSON.stringify(where)}`)
assert.ok(maxPitch<.2&&maxRoll<.16,`sway too wild: pitch ${maxPitch.toFixed(3)}, roll ${maxRoll.toFixed(3)}`)
assert.ok(paused>0,'cabins pause at stations')
// Moving: in 3 s every cabin on a span travels ~15 m.
{const a=cabinPoses(40),b=cabinPoses(43)
  const moved=a.map((c,i)=>Math.hypot(c.p[0]-b[i].p[0],c.p[1]-b[i].p[1],c.p[2]-b[i].p[2]))
  assert.ok(moved.filter(m=>m>5).length>=4,'cabins on the ropes move ~15 m in 3 s: '+moved.map(m=>m.toFixed(1)))}

// 4. The blimp keeps 60 m from every cabin and rope sample.
let blimpGap=Infinity
const pose={p:new T.Vector3(),q:new T.Quaternion()}
for(let t=0;t<LAP;t+=2){blimpPose(t,pose)
  for(const line of LINES){const lp=line.loop;for(let i=0;i<lp.n;i+=8)blimpGap=Math.min(blimpGap,pose.p.distanceTo(V(lp.pts[i])))}}
assert.ok(blimpGap>60,'the blimp passes '+blimpGap.toFixed(0)+' m from a rope')

console.log('lines [name, span m (one way), loop m, cycle s, cabins]:',JSON.stringify(lengths))
console.log(`cabins ${LINES.reduce((n,l)=>n+l.cabins,0)}; clear of the city by >= ${worst===Infinity?'1.5+':worst} m beyond each probe; max pitch ${maxPitch.toFixed(3)} rad, roll ${maxRoll.toFixed(3)} rad; paused samples ${paused}/${samples}; blimp >= ${blimpGap.toFixed(0)} m from the ropes`)
console.log('gondola checks passed')
