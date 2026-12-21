// r6-under: clearance audit of the Undercity's collision proxies against the flight network.
// node tools/under-clear.mjs  — lists every proxy box that comes within the margin of an auto-fly
// node (6 m), an auto-fly leg (4.5 m), a spiral column (its ring, over its height), the guided
// circuit (8 m) or a walk area. Exit code 1 if any conflict.
import * as T from 'three'
import {readFileSync} from 'node:fs'
import {undercity} from '../src/undercity.js'
import {autoGraph} from '../src/auto-fly.js'
import {circuit,arrival} from '../src/district.js'
import {AREAS} from '../src/walk.js'
const COLUMNS=JSON.parse(readFileSync(new URL('../src/auto-fly.js',import.meta.url),'utf8').match(/const COLUMNS=(\[\[.*?\]\])/)[1])
const u={clock:{value:0},wind:{value:new T.Vector3()}}
// r8: collision is built from the drawn Undercity; the proxies remain as lattice hulls and light occluders.
const own={cast:()=>null},{solids}=undercity(new T.Scene(),u,own)
// distance from point p to an axis-aligned box [x,y,z,w,h,d]
const boxD=(p,b)=>Math.hypot(Math.max(0,Math.abs(p[0]-b[0])-b[3]/2),Math.max(0,Math.abs(p[1]-b[1])-b[4]/2),Math.max(0,Math.abs(p[2]-b[2])-b[5]/2))
// segment-box distance by dense sampling (legs are short relative to 0.5 m steps)
const segD=(a,c,b)=>{const L=Math.hypot(c[0]-a[0],c[1]-a[1],c[2]-a[2]),n=Math.max(2,Math.ceil(L/.5));let m=1e9
  for(let i=0;i<=n;i++){const t=i/n;m=Math.min(m,boxD([a[0]+(c[0]-a[0])*t,a[1]+(c[1]-a[1])*t,a[2]+(c[2]-a[2])*t],b))}return m}
const lo=b=>[b[0]-b[3]/2,b[1]-b[4]/2,b[2]-b[5]/2],hi=b=>[b[0]+b[3]/2,b[1]+b[4]/2,b[2]+b[5]/2]
const bad=[],near={node:1e9,leg:1e9,circuit:1e9,column:1e9}
const N=autoGraph.nodes
for(const b of solids){
  const l=lo(b),h=hi(b)
  for(const n of N){const d=boxD(n.p,b);near.node=Math.min(near.node,d);if(d<6)bad.push(['node',n.i,n.p,d.toFixed(2),b])}
  for(const U of N)for(const j of U.links){if(j<U.i&&N[j].links.includes(U.i))continue
    const a=U.p,c=N[j].p
    if(Math.min(a[1],c[1])-5>h[1]||Math.max(a[1],c[1])+5<l[1])continue
    if(Math.min(a[0],c[0])-5>h[0]||Math.max(a[0],c[0])+5<l[0]||Math.min(a[2],c[2])-5>h[2]||Math.max(a[2],c[2])+5<l[2])continue
    const d=segD(a,c,b);near.leg=Math.min(near.leg,d);if(d<4.5)bad.push(['leg',U.i+'-'+j,[a,c],d.toFixed(2),b])}
  for(const [x,z,r,y0,y1] of COLUMNS){if(h[1]<y0||l[1]>y1)continue
    const dx=Math.max(0,Math.abs(x-b[0])-b[3]/2),dz=Math.max(0,Math.abs(z-b[2])-b[5]/2)
    near.column=Math.min(near.column,Math.hypot(dx,dz)-r);if(Math.hypot(dx,dz)<r+3)bad.push(['column',[x,z,r,y0],null,Math.hypot(dx,dz).toFixed(2),b])}
  const path=[...arrival,...circuit,circuit[0]]
  for(let i=0;i+1<path.length;i++){const d=segD(path[i],path[i+1],b);near.circuit=Math.min(near.circuit,d);if(d<8)bad.push(['circuit',i,[path[i],path[i+1]],d.toFixed(2),b])}
  for(const A of AREAS){const [x0,x1,z0,z1]=A.box,m=4
    if(h[0]<x0-m||l[0]>x1+m||h[2]<z0-m||l[2]>z1+m)continue
    bad.push(['walk',A.id,null,'-',b])}
}
// r8: the drawn collision world itself, swept at the same margins (spheres of the margin's radius).
{const V=p=>new T.Vector3(...p),c=(a,b,r)=>own.undercity(V(a),V(b),r)
 for(const n of N){if(c(n.p,[n.p[0],n.p[1]+.01,n.p[2]],6))bad.push(['node (drawn)',n.i,n.p,'<6',[]])}
 for(const U of N)for(const j of U.links){if(j<U.i&&N[j].links.includes(U.i))continue;if(c(U.p,N[j].p,4.5))bad.push(['leg (drawn)',U.i+'-'+j,null,'<4.5',[]])}
 const path=[...arrival,...circuit,circuit[0]]
 for(let i=0;i+1<path.length;i++)if(c(path[i],path[i+1],8))bad.push(['circuit (drawn)',i,null,'<8',[]])}
console.log('proxies',solids.length,'auto nodes',N.length,'columns',COLUMNS.length,'circuit legs',arrival.length+circuit.length)
for(const r of bad)console.log(r[0],JSON.stringify(r[1]),'d',r[3],'box',JSON.stringify(r[4].map(v=>+v.toFixed(1))))
console.log('nearest (m): '+Object.entries(near).map(([k,v])=>k+' '+(v>1e8?'(none within 5 m of a box bound)':v.toFixed(1))).join(', '))
console.log(bad.length?`${bad.length} conflicts`:'clear')
process.exit(bad.length?1:0)
