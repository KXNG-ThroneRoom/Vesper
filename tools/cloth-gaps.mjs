// r5-cloth probe: streets for festoons in the mid and lower levels. Grid-searches open air for two
// facing walls 8-28 m apart (axis-aligned), keeps those 14-110 m from the guided circuit and in sight
// of it, and prints well-spaced {at, axis, span, route}. node tools/cloth-gaps.mjs [ymin ymax]
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {circuit} from '../src/district.js'
const [y0=-160,y1=10]=process.argv.slice(2).map(Number)
const {world}=architecture(new T.Scene(),{})
const A=new T.Vector3(),B=new T.Vector3()
const cast=(p,q,r=.04)=>{A.fromArray(p);B.fromArray(q);return world.cast(A,B,r)}
const loop=new T.CatmullRomCurve3(circuit.map(p=>new T.Vector3(...p)),true)
const R=loop.getSpacedPoints(400).map(v=>v.toArray())
const out=[]
for(let y=y0;y<=y1;y+=6)for(let x=-160;x<=200;x+=6)for(let z=-420;z<=10;z+=6){
 const q=[x,y,z]
 let best=1e9,near=null
 for(const r of R){const d=Math.hypot(r[0]-x,r[1]-y,r[2]-z);if(d<best){best=d;near=r}}
 if(best<14||best>110)continue
 for(const ax of [[1,0,0],[0,0,1]]){
  const a=cast(q,[x-ax[0]*16,y,z-ax[2]*16]),b=cast(q,[x+ax[0]*16,y,z+ax[2]*16])
  if(!a||!b||Math.abs(a.normal.y)>.2||Math.abs(b.normal.y)>.2)continue
  if(Math.abs(a.normal.x*ax[0]+a.normal.z*ax[2])<.95||Math.abs(b.normal.x*ax[0]+b.normal.z*ax[2])<.95)continue
  const span=(a.t+b.t)*16
  if(span<8||span>28)continue
  // centre it and require it to be in sight of the route point nearest
  const c=[x+ax[0]*(b.t-a.t)*8,y,z+ax[2]*(b.t-a.t)*8]
  if(cast(near,c,.3))continue
  out.push({at:c.map(v=>Math.round(v)),axis:ax,span:+span.toFixed(1),route:Math.round(best)})
 }
}
const pick=[]
out.sort((a,b)=>a.route-b.route)
for(const o of out){if(pick.some(p=>Math.hypot(p.at[0]-o.at[0],(p.at[1]-o.at[1])*2,p.at[2]-o.at[2])<22))continue;pick.push(o)}
for(const p of pick.slice(0,60))console.log(JSON.stringify(p))
