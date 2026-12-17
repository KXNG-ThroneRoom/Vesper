// r7-train: does the district loop keep clear of every authored flight path?
//   node tools/rail-clear.mjs
// The railway volume is approximated along the loop: lateral ±HW, from 8 m under the rail to 14 m
// over it (deck, parapets, lamps and the train's envelope), plus pier columns down to the floor
// where railway.js reports them. Checks auto-fly legs (radius 4, lift legs 4.5), the guided
// circuit and approach (the old straight is not re-checked: it is unchanged), atlas places and stops, and walk areas. Prints the nearest approaches.
import {LOOP} from '../src/railway-path.js'
import {autoGraph} from '../src/auto-fly.js'
import {mergePlaces} from '../src/atlas.js'
import {stops} from '../src/stops.js'
import {AREAS} from '../src/walk.js'
import {nightFlight} from '../src/night-flight.js'
const HW=7.5,BELOW=8,ABOVE=14
let piers=[]
try{const R=await import('../src/railway.js');piers=R.PIERS??[]}catch{}
// sample the loop every metre into a coarse hash for quick nearest queries
const C=16,hash=new Map(),pts=[]
for(let s=0;s<LOOP.length;s+=1){if(LOOP.onOldDeck(s))continue;const q=LOOP.at(s);pts.push([q[0],q[1],q[2],q[3],q[4]])}
pts.forEach((p,i)=>{const k=Math.floor(p[0]/C)+','+Math.floor(p[2]/C);if(!hash.has(k))hash.set(k,[]);hash.get(k).push(i)})
// distance from point to the railway volume (0 inside)
function dist(x,y,z){
 let best=Infinity
 const ci=Math.floor(x/C),cj=Math.floor(z/C)
 for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){const l=hash.get((ci+a)+','+(cj+b));if(!l)continue
  for(const i of l){const p=pts[i],dx=x-p[0],dz=z-p[2]
   const lat=Math.abs(-dx*p[4]+dz*p[3]),lon=Math.abs(dx*p[3]+dz*p[4])
   if(lon>.6)continue
   const ex=Math.max(0,lat-HW),ey=Math.max(0,p[1]-BELOW-y,y-p[1]-ABOVE)
   best=Math.min(best,Math.hypot(ex,ey))}}
 for(const [px,pz,r,y0,y1] of piers){const e=Math.max(0,Math.hypot(x-px,z-pz)-r),ey=Math.max(0,y0-y,y-y1);best=Math.min(best,Math.hypot(e,ey))}
 return best
}
const report=[]
function seg(name,a,b,r){
 const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]))+1;let m=Infinity,at=null
 for(let k=0;k<=n;k++){const f=k/n,x=a[0]+(b[0]-a[0])*f,y=a[1]+(b[1]-a[1])*f,z=a[2]+(b[2]-a[2])*f,d=dist(x,y,z);if(d<m){m=d;at=[x,y,z]}}
 report.push({name,m,margin:m-r,at})
}
const N=autoGraph.nodes
for(const n of N)for(const j of n.links){const o=N[j];if(o.i>n.i)seg(`auto ${n.i}-${o.i}`,n.p,o.p,Math.abs(o.p[1]-n.p[1])>.75*Math.hypot(o.p[0]-n.p[0],o.p[2]-n.p[2])?4.5:4)}
const guide=nightFlight();let prev=null
for(let i=0;i<3000;i++){const p=guide(.1).point.toArray();if(prev)seg('circuit',prev,p,3);prev=p}
for(const p of mergePlaces(stops))seg('place '+(p.id??p.name),p.point,p.point,2.4)
for(const A of AREAS){const [x0,x1,z0,z1]=A.box,y=A.deck??A.start[1];for(const [a,b] of[[[x0,y,z0],[x1,y,z0]],[[x1,y,z0],[x1,y,z1]],[[x1,y,z1],[x0,y,z1]],[[x0,y,z1],[x0,y,z0]]])seg('walk '+A.id,a,b,2)}
report.sort((a,b)=>a.margin-b.margin)
const bad=report.filter(r=>r.margin<1)
console.log('nearest approaches:')
const seen=new Set(),firsts=report.filter(r=>{const k=r.name.split(' ')[0];if(seen.has(k))return false;seen.add(k);return true})
for(const r of firsts)console.log(` ${r.name.padEnd(22)} margin ${r.margin.toFixed(1)} m at ${r.at.map(v=>v.toFixed(0)).join(',')}`)
console.log(bad.length?`BLOCKED: ${bad.length} paths within 1 m of the railway`:'clear: every authored path keeps at least 1 m beyond its radius')
process.exit(bad.length?1:0)
