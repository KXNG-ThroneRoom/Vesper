// r7-sky: bake the Overhead's supports into src/monorail-anchors.js.
// Every ~SPAN metres along the rail (and at the ends of each curve) a support is needed. If a tower
// face stands within REACH metres of the rail, roughly square to it and at girder height, the
// support is a bracket arm off that face. Otherwise a slender mast stands on the roof below,
// offset to the side (the car hangs under the girder, so nothing can stand beneath it), with an
// arm over the rail. The world is built without this round's sky parts. Halts carry the rail on
// their own canopies, so no support is placed along a platform.
//   node tools/sky-anchors.mjs
import * as T from 'three'
import {writeFileSync} from 'node:fs'
import {architecture} from '../src/architecture.js'
import {createWorld} from '../src/collision.js'
import {buildRoute,RAIL,CAR} from '../src/monorail-route.js'

const SPAN=24,REACH=40,MAST=130
// Accord Square's carriageway (ring r 22..30 round the fountain) is kept clear of masts.
const KEEP=[{c:[287,-479],r0:0,r1:33},{c:[258,-489],r0:0,r1:15}]
const kept=(x,z)=>KEEP.some(k=>{const d=Math.hypot(x-k.c[0],z-k.c[1]);return d>k.r0&&d<k.r1})
const scene=new T.Scene()
architecture(scene,{clock:{value:0}})
{const g=scene.getObjectByName('sky-rail');if(g)g.parent.remove(g)}
const world=createWorld(scene)
const V=a=>new T.Vector3(...a)
const R=buildRoute()
const frameAt=s=>{
 const i=((Math.round(s/R.L*R.n))%R.n+R.n)%R.n,p=R.pts[i],a=R.pts[(i-3+R.n)%R.n],b=R.pts[(i+3)%R.n]
 const f=[b[0]-a[0],b[2]-a[2]],l=Math.hypot(...f);return{i,p,f:[f[0]/l,f[1]/l],r:[-f[1]/l,f[0]/l]}}
// where supports go: curve ends and mids, then straights split evenly
const marks=[]
{let inCurve=false,start=0
 for(let i=0;i<=R.n;i++){const c=R.curv[i%R.n]!==0
  if(c&&!inCurve){start=R.S[i];marks.push(R.S[i])}
  if(!c&&inCurve){marks.push(R.S[i]);if(R.S[i]-start>16)marks.push((start+R.S[i])/2)}
  inCurve=c}}
marks.sort((a,b)=>a-b)
const sites=[]
for(let k=0;k<marks.length;k++){
 const a=marks[k],b=k+1<marks.length?marks[k+1]:marks[0]+R.L,gap=b-a
 sites.push(a)
 const m=Math.round(gap/SPAN)
 for(let j=1;j<m;j++)sites.push(a+gap*j/m)
}
const onPlatform=s=>R.halts.some(h=>{const d=((s-h.s)%R.L+R.L)%R.L;return d>R.L-40||d<8})
const out=[]
for(const s0 of sites){
 const s=((s0%R.L)+R.L)%R.L
 if(onPlatform(s))continue
 const {p,f,r}=frameAt(s)
 const top=p[1]+RAIL.h/2+1.4
 // 1. a face within reach, roughly square to the rail
 let best=null
 for(const side of[-1,1])for(let a=-.9;a<=.9001;a+=.15){
  const c=Math.cos(a),sn=Math.sin(a),d=[(r[0]*c-f[0]*sn*side)*side,(r[1]*c-f[1]*sn*side)*side]
  for(const y of[top,top+3]){
   const A=V([p[0]+d[0]*1.2,y,p[2]+d[1]*1.2]),B=V([p[0]+d[0]*REACH,y,p[2]+d[1]*REACH])
   const h=world.cast(A,B,.25)
   if(h&&Math.abs(h.normal.y)<.2){const L=1.2+(REACH-1.2)*h.t
    // the face must also stand below the arm (a ledge or a lamp is not a wall)
    const lo=world.cast(V([p[0]+d[0]*(L-1),top-6,p[2]+d[1]*(L-1)]),V([p[0]+d[0]*(L+1.5),top-6,p[2]+d[1]*(L+1.5)]),.25)
    if(lo&&(!best||L<best.L))best={L,d,y,n:[h.normal.x,h.normal.z]}}
  }
 }
 if(best){
  const F=[p[0]+best.d[0]*(best.L+.4),best.y,p[2]+best.d[1]*(best.L+.4)]
  out.push({s:+s.toFixed(1),kind:'arm',p:p.map(v=>+v.toFixed(2)),face:F.map(v=>+v.toFixed(2)),n:best.n.map(v=>+v.toFixed(2))})
  continue
 }
 // 2. a mast on the roof below, beside the rail
 let mast=null
 for(const off of[5,7.5,10,13])for(const side of[-1,1]){
  const x=p[0]+r[0]*off*side,z=p[2]+r[1]*off*side
  const g=world.cast(V([x,top+2,z]),V([x,-330,z]),.9)
  if(!g||kept(x,z))continue
  const yb=top+2-(top+2+330)*g.t
  if(top-yb>MAST)continue
  // the arm to the rail must be clear too
  if(world.cast(V([x,top,z]),V([p[0],top,p[2]]),.4))continue
  const h=top-yb
  if(!mast||h<mast.h-8)mast={h,foot:[x,yb,z],side}
 }
 if(mast){out.push({s:+s.toFixed(1),kind:'mast',p:p.map(v=>+v.toFixed(2)),face:mast.foot.map(v=>+v.toFixed(2)),n:[0,0]});continue}
 console.log('no support at s',s.toFixed(0),p.map(Math.round),'(the span is carried by a truss)')
}
// sample points for clearance checks: along each arm or mast
for(const o of out){const pts=[],A=o.kind==='arm'?o.face:[o.face[0],o.p[1]+RAIL.h/2+1.4,o.face[2]],B=[o.p[0],o.p[1]+RAIL.h/2+1.4,o.p[2]]
 for(let k=0;k<=4;k++)pts.push(A.map((v,j)=>+(v+(B[j]-v)*k/4).toFixed(1)))
 if(o.kind==='mast')for(let y=o.face[1];y<B[1];y+=12)pts.push([o.face[0],+y.toFixed(1),o.face[2]])
 o.pts=pts}
const arms=out.filter(o=>o.kind==='arm').length
writeFileSync(new URL('../src/monorail-anchors.js',import.meta.url),
`// r7-sky — the Overhead's supports, baked by tools/sky-anchors.mjs from the route in
// src/monorail-route.js and the city's collision (do not edit by hand; re-run the tool).
// kind 'arm': a bracket off a tower face (face = point on the face at arm height, n = face normal).
// kind 'mast': a mast on the roof below (face = its foot). p = the rail centre it carries.
// pts: sample points for clearance checks.
export const SUPPORTS=${JSON.stringify(out)}
`)
console.log(`supports: ${out.length} (${arms} arms, ${out.length-arms} masts); tallest mast ${Math.max(0,...out.filter(o=>o.kind==='mast').map(o=>o.p[1]-o.face[1])).toFixed(0)} m`)
