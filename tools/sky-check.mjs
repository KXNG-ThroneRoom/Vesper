// r7-sky: clearance report for the Overhead (monorail) and the limousine lanes.
// The world is rebuilt without this round's sky parts (the 'sky-rail' group is removed before the
// collision is gathered), then:
//   - the rail girder and a swinging car's body are swept along the whole loop against the city;
//   - each limo lane is swept with the craft's radius;
//   - closest approach to the guided circuit, atlas places, auto-fly nodes (minus their clearance),
//     auto legs that pass near, auto helix columns, gondola ropes, the blimp path and the roads.
//   node tools/sky-check.mjs
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {createWorld} from '../src/collision.js'
import {nightFlight} from '../src/night-flight.js'
import {autoGraph} from '../src/auto-fly.js'
import {mergePlaces} from '../src/atlas.js'
import {stops} from '../src/stops.js'
import {LINES} from '../src/gondolas.js'
import {PATH} from '../src/blimp.js'
import {ROADS_PLAN} from '../src/roads.js'
import {buildRoute,CAR,RAIL} from '../src/monorail-route.js'
import {SUPPORTS} from '../src/monorail-anchors.js'
import {limoRoutes,LIMO} from '../src/skycar-route.js'
import {readFileSync} from 'node:fs'

const scene=new T.Scene()
architecture(scene,{clock:{value:0}})
{const g=scene.getObjectByName('sky-rail');if(g)g.parent.remove(g)}
const world=createWorld(scene)
const V=a=>new T.Vector3(...a)
const guide=nightFlight(),circ=[];for(let i=0;i<110*20;i++)circ.push(guide(.05).point.toArray())
const nodes=autoGraph.nodes.map(n=>({p:n.p,clr:n.clr}))
const legs=[];autoGraph.nodes.forEach(n=>n.links.forEach(j=>{const o=autoGraph.nodes[j%1000];if(o&&o.i>n.i)legs.push([n.p,o.p])}))
const places=mergePlaces(stops).map(p=>({id:p.id,p:p.point}))
const COLUMNS=JSON.parse(readFileSync(new URL('../src/auto-fly.js',import.meta.url),'utf8').match(/const COLUMNS=(\[\[.*?\]\])/)[1])
const ropes=[];for(const L of LINES){const P=[L.a.M,...L.via,L.b.M].map(p=>[p[0],p[1]+6.45,p[2]]);for(let i=0;i+1<P.length;i++)ropes.push([P[i],P[i+1]])}
const blimp=[];for(let i=0;i<PATH.length;i++)blimp.push([PATH[i],PATH[(i+1)%PATH.length]])
const roads=[];for(const r of ROADS_PLAN)for(let i=0;i+1<r.length;i++)roads.push([r[i],r[i+1]])
const segDist=(p,[a,b])=>{const ab=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],ap=[p[0]-a[0],p[1]-a[1],p[2]-a[2]],l=ab[0]**2+ab[1]**2+ab[2]**2
 const t=l?Math.max(0,Math.min(1,(ap[0]*ab[0]+ap[1]*ab[1]+ap[2]*ab[2])/l)):0;return Math.hypot(ap[0]-ab[0]*t,ap[1]-ab[1]*t,ap[2]-ab[2]*t)}
const colDist=(p)=>{let b=1e9;for(const [x,z,r,y0,y1] of COLUMNS){const dy=p[1]<y0?y0-p[1]:p[1]>y1?p[1]-y1:0;const dr=Math.abs(Math.hypot(p[0]-x,p[2]-z)-r);b=Math.min(b,Math.hypot(dy,dr))}return b}
const f1=v=>v.toFixed(1)
function report(name,samples,hitsList){
 // samples: [{p, s}] points along the thing; the closest approaches
 const worst=(list,f)=>{let b=[1e9];for(const x of list){const r=f(x);if(r[0]<b[0])b=r}return b}
 const near=(arr,fd)=>worst(samples,q=>{let d=1e9,w=null;for(const a of arr){const e=fd(q.p,a);if(e<d){d=e;w=a}}return[d,q.s,w]})
 const c=near(circ,(p,a)=>Math.hypot(p[0]-a[0],p[1]-a[1],p[2]-a[2]))
 const nd=worst(samples,q=>{let d=1e9,w;for(const n of nodes){const e=Math.hypot(q.p[0]-n.p[0],q.p[1]-n.p[1],q.p[2]-n.p[2])-Math.min(n.clr,14)*.5;if(e<d){d=e;w=n.p}}return[d,q.s,w]})
 const lg=near(legs,segDist)
 const close=new Set();legs.forEach((l,i)=>{for(const q of samples)if(segDist(q.p,l)<6){close.add(i);break}})
 const pl=near(places,(p,a)=>Math.hypot(p[0]-a.p[0],p[1]-a.p[1],p[2]-a.p[2]))
 const co=worst(samples,q=>[colDist(q.p),q.s])
 const rp=near(ropes,segDist),bl=near(blimp,segDist),rd=near(roads,segDist)
 console.log(`${name}:`)
 console.log(`  circuit ${f1(c[0])} m (s ${c[1]?.toFixed(0)})   places ${f1(pl[0])} m (${pl[2]?.id})`)
 console.log(`  auto nodes margin ${f1(nd[0])} m (node ${nd[2]})   legs ${f1(lg[0])} m   legs within 6 m: ${close.size} of ${legs.length}`)
 console.log(`  helix columns ${f1(co[0])} m (s ${co[1]?.toFixed(0)})   gondola ropes ${f1(rp[0])} m   blimp path ${f1(bl[0])} m   roads ${f1(rd[0])} m`)
 console.log(`  solid hits: ${hitsList.length?hitsList.join(' '):'none'}`)
}

// ── the Overhead ─────────────────────────────────────────────────────────────────────────────
{
 const R=buildRoute(),samples=[],hits=[]
 const step=2
 for(let s=0;s<R.L;s+=step){
  const i=Math.min(R.n-1,Math.round(s/R.L*R.n)),p=R.pts[i],q=R.pts[(i+4)%R.n]
  samples.push({p,s})
  // girder, and the car body swung 0.25 rad either side
  const f=[q[0]-p[0],q[2]-p[2]],fl=Math.hypot(...f)||1,r=[-f[1]/fl,f[0]/fl]
  const yc=p[1]-CAR.hang-CAR.body/2-.3
  const P2=R.pts[(i+Math.round(step/R.L*R.n))%R.n]
  const tests=[[[p[0],p[1],p[2]],[P2[0],P2[1],P2[2]],RAIL.w/2+.4,'rail']]
  for(const sw of[-1,0,1]){const lat=Math.sin(.25*sw)*(CAR.hang+CAR.body/2)
   tests.push([[p[0]+r[0]*lat,yc,p[2]+r[1]*lat],[P2[0]+r[0]*lat,P2[1]-CAR.hang-CAR.body/2-.3,P2[2]+r[1]*lat],CAR.width/2+.5,'car'])}
  for(const [a,b,rad,what] of tests)if(world.cast(V(a),V(b),rad)){hits.push(`${what}@${Math.round(s)}(${a.map(Math.round)})`);break}
 }
 report(`Overhead (${R.L.toFixed(0)} m, lap ${R.P.toFixed(0)} s)`,samples,hits)
 // supports: their bounding boxes against the circuit and nodes
 const sp=[];for(const s of SUPPORTS)for(const p of s.pts||[])sp.push({p,s:s.s})
 if(sp.length)report(`Overhead supports (${SUPPORTS.length})`,sp,[])
}
// ── the limousines ───────────────────────────────────────────────────────────────────────────
for(const lane of limoRoutes()){
 const samples=[],hits=[]
 for(let s=0;s<lane.L;s+=3){const p=lane.at(s),q=lane.at(s+3);samples.push({p,s})
  // on the approach to a stage the craft skims the terrace: test its body (centre +0.4, radius 1.3)
  const near=lane.R.halts.some(h=>{let d=Math.abs(s-h.s);d=Math.min(d,lane.L-d);return d<32})
  const r=near?1.3:LIMO.radius,lift=near?.4:0
  const h=world.cast(V([p[0],p[1]+lift,p[2]]),V([q[0],q[1]+lift,q[2]]),r);if(h)hits.push(`${Math.round(s)}(${p.map(Math.round)})`)}
 report(`Limo lane ${lane.name} (${lane.L.toFixed(0)} m, lap ${lane.P.toFixed(0)} s)`,samples,hits)
}
