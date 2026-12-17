// r5-roads: clearance report. For every road: where its deck envelope runs into existing solids
// (world rebuilt without the roads), and its closest approach to the guided circuit, the
// auto-fly graph (nodes and legs), and atlas places / stops.
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {createWorld} from '../src/collision.js'
import {nightFlight} from '../src/night-flight.js'
import {autoGraph} from '../src/auto-fly.js'
import {mergePlaces} from '../src/atlas.js'
import {stops} from '../src/stops.js'
import {ROADS,roadPath} from '../src/roads.js'
const scene=new T.Scene()
architecture(scene,{clock:{value:0}})
{const k=scene.children.indexOf(scene.getObjectByName('roads-deck'));scene.children.slice(k).forEach(o=>scene.remove(o))}
const world=createWorld(scene)
const guide=nightFlight(),circ=[];for(let i=0;i<110*20;i++)circ.push(guide(.05).point.toArray())
const nodes=autoGraph.nodes.map(n=>({p:n.p,clr:n.clr}))
const legs=[];autoGraph.nodes.forEach(n=>n.links.forEach(j=>{const o=autoGraph.nodes[j%1000];if(o&&o.i>n.i)legs.push([n.p,o.p])}))
const legPts=[];for(const [a,b] of legs){const l=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]),m=Math.ceil(l/2);for(let k=0;k<=m;k++)legPts.push([a[0]+(b[0]-a[0])*k/m,a[1]+(b[1]-a[1])*k/m,a[2]+(b[2]-a[2])*k/m,legs.indexOf?0:0])}
const places=mergePlaces(stops).map(p=>({id:p.id,p:p.point}))
const LANE=3.3,WALK=1.25,PARA=.4
const V=a=>new T.Vector3(...a)
for(const road of ROADS){
 const {P,L}=roadPath(road),E=road.lanes*LANE+.35+WALK+PARA
 // distance from point x to the deck envelope (lateral within E, vertical -12 (arch)..+10 (lamps, gantries))
 const env=(x)=>{let best=1e9,at=0;for(let i=0;i<P.length;i+=2){const q=P[i],dx=x[0]-q.p[0],dz=x[2]-q.p[2]
   const along=dx*q.t[0]+dz*q.t[2];const ex=(i===0&&along<0)||(i>=P.length-2&&along>0)?Math.abs(along):Math.abs(along)>1.2?1e9:0;if(ex>1e8)continue
   const lat=Math.abs(dx*q.r[0]+dz*q.r[2])-E,dy=x[1]-q.p[1],vy=dy>10?dy-10:dy<-6?-6-dy:0
   const d=Math.hypot(Math.max(0,lat),vy,ex);if(d<best){best=d;at=q.s}}return [best,at]}
 const worst=(list,f)=>{let b=[1e9];for(const x of list){const r=f(x);if(r[0]<b[0])b=[...r,x]}return b}
 const c=worst(circ,x=>env(x))
 const nd=worst(nodes,n=>{const [d,s]=env(n.p);return[d-Math.min(n.clr,14)*.5,s]})
 const lg=worst(legPts,x=>env(x))
 const cross=new Set();legs.forEach(([a,b],li)=>{const l=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]),m=Math.ceil(l/2);for(let k=0;k<=m;k++){const x=[a[0]+(b[0]-a[0])*k/m,a[1]+(b[1]-a[1])*k/m,a[2]+(b[2]-a[2])*k/m];if(env(x)[0]<4.5){cross.add(li);break}}})
 const pl=worst(places,x=>env(x.p))
 // solids along the deck: sweep spheres along both edges and the crown at deck-1..+5
 const hits=[]
 for(const o of[-E+1.2,0,E-1.2])for(const h of[3.5,-0.4]){
  for(let i=4;i<P.length-5;i+=1){const a=P[i],b=P[i+1]
   const A=V([a.p[0]+a.r[0]*o,a.p[1]+h,a.p[2]+a.r[2]*o]),B=V([b.p[0]+b.r[0]*o,b.p[1]+h,b.p[2]+b.r[2]*o])
   if(world.cast(A,B,1.3))hits.push([Math.round(a.s),o.toFixed(0),h])}}
 const sp=new Set(hits.map(h=>h[0]))
 console.log(`${road.id}: length ${L.toFixed(0)} m, deck ±${E.toFixed(1)}`)
 console.log(`  circuit ${c[0].toFixed(1)} m (s ${c[1]?.toFixed(0)} at ${c[2]?.map(Math.round)})`)
 console.log(`  auto node margin ${nd[0].toFixed(1)} m (s ${nd[1]?.toFixed(0)} node ${nd[2]?.p})`)
 console.log(`  auto legs ${lg[0].toFixed(1)} m (s ${lg[1]?.toFixed(0)} at ${lg[2]?.slice(0,3).map(Math.round)})`)
 console.log(`  legs within 4.5 m: ${cross.size} of ${legs.length}`)
 console.log(`  places ${pl[0].toFixed(1)} m (${pl[2]?.id})`)
 console.log(`  solid hits at s: ${[...sp].sort((a,b)=>a-b).join(' ')||'none'}`)
}
