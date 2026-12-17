// r5-cloth probe: find tower faces along the guided circuit that a forward-looking glider sees
// for a while at 40-170 m, flat and open enough for a W x L banner. Prints ranked candidates as
// {from, dir, top, wall, n, seen, near}. node tools/cloth-sites.mjs W L [min spacing]
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {circuit,arrival} from '../src/district.js'
const [BW=8,BL=36,SP=60]=process.argv.slice(2).map(Number)
const {world}=architecture(new T.Scene(),{})
const A=new T.Vector3(),B=new T.Vector3()
const cast=(p,q,r=.04)=>{A.fromArray(p);B.fromArray(q);return world.cast(A,B,r)}
const add=(a,b,k=1)=>a.map((v,i)=>v+b[i]*k),len=a=>Math.hypot(...a),unit=a=>{const l=len(a)||1;return a.map(v=>v/l)}
const loop=new T.CatmullRomCurve3(circuit.map(p=>new T.Vector3(...p)),true)
const N=300,P=[],D=[]
for(let i=0;i<N;i++){P.push(loop.getPointAt(i/N).toArray());D.push(loop.getTangentAt(i/N).toArray())}
// terrace view counts as heavily watched
const eyes=P.map((p,i)=>({p,d:D[i],w:1}));eyes.push({p:[0,2,-4],d:unit([0,.03,-1]),w:25})
function wall(from,dir,max=140){
 const to=add(from,dir,max),h=cast(from,to)
 if(!h||Math.abs(h.normal.y)>.2)return null
 const p=add(from,dir,max*h.t),n=unit([h.normal.x,0,h.normal.z])
 return {p,n,d:max*h.t}
}
function flat(c,n,E){
 for(const e of [-BW/2,-BW/4,0,BW/4,BW/2])for(const f of [0,.2,.4,.6,.8,1]){
  const q=add(add(c,E,e),[0,-f*BL,0]),from=add(q,n,4),h=cast(from,add(q,n,-2))
  if(!h||Math.abs(h.t*6-4)>.5)return false
 }
 // open air 2.5 m in front of the whole cloth
 for(const e of [-BW/2,0,BW/2]){const q=add(add(c,E,e),n,2.5);if(cast(q,add(q,[0,-BL,0]),.3))return false}
 return true
}
const cands=[]
for(let i=0;i<N;i+=3){
 const p=P[i],d=D[i],side=unit([-d[2],0,d[0]])
 for(const s of [1,-1])for(const dy of [-20,0,20,40]){
  for(const yaw of [0,.5,-.5]){
   const dir=unit([side[0]*s*Math.cos(yaw)+d[0]*Math.sin(yaw),0,side[2]*s*Math.cos(yaw)+d[2]*Math.sin(yaw)])
   const from=[p[0],p[1]+dy,p[2]]
   if(cast(p,from,.5))continue
   const w=wall(from,dir)
   if(!w||w.d<25)continue
   const E=unit([-w.n[2],0,w.n[0]]),top=w.p[1]+BL*.35
   const c=[w.p[0],top,w.p[2]]
   if(!flat(c,w.n,E))continue
   const mid=add(add(c,w.n,1.5),[0,-BL/2,0])
   let seen=0,near=1e9
   for(const e of eyes){
    const v=add(mid,e.p,-1),dd=len(v);if(dd<35||dd>180)continue
    const u=v.map(x=>x/dd);if(u[0]*e.d[0]+u[1]*e.d[1]+u[2]*e.d[2]<.72)continue   // within ~44° of the heading
    if(-(u[0]*w.n[0]+u[2]*w.n[2])<.3)continue
    if(cast(e.p,mid,.2))continue
    seen+=e.w*(dd<120?1:.6);near=Math.min(near,dd)
   }
   if(seen>=4)cands.push({from:from.map(Math.round),dir:dir.map(v=>+v.toFixed(2)),top:Math.round(top),wall:w.p.map(Math.round),n:w.n.map(v=>+v.toFixed(2)),seen:+seen.toFixed(1),near:Math.round(near)})
  }
 }
}
cands.sort((a,b)=>b.seen-a.seen)
const pick=[]
for(const c of cands){if(pick.some(q=>len(add(q.wall,c.wall,-1))<SP))continue;pick.push(c)}
for(const c of pick.slice(0,30))console.log(JSON.stringify(c))
