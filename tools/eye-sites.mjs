// r6-eye: find billboard sites. Walls seen square-on from the guided circuit, the arrival, the
// terrace and the stops; each site must carry a whole board (four corner rays land on one plane)
// and be clear of the route, auto-fly legs, stops, gondola ropes and roads.
//   node tools/eye-sites.mjs > /tmp/sites.json
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {arrival,circuit} from '../src/district.js'
import {autoGraph} from '../src/auto-fly.js'
import {stops} from '../src/stops.js'
import {cabinPoses} from '../src/gondolas.js'
import {ROADS_PLAN} from '../src/roads.js'
const scene=new T.Scene()
const {world}=architecture(scene,{})
const V=(a)=>new T.Vector3(...a)
const A=new T.Vector3(),B=new T.Vector3()
function march(o,d,max,step=40){for(let s=0;s<max;s+=step){A.copy(o).addScaledVector(d,s);B.copy(o).addScaledVector(d,Math.min(max,s+step));const h=world.cast(A,B,.01);if(h)return {t:s+h.t*Math.min(step,max-s),n:h.normal}}return null}
// keep-out polylines
const polys=[]
const loop=new T.CatmullRomCurve3(circuit.map(V),true),entry=new T.CatmullRomCurve3(arrival.map(V))
polys.push(loop.getSpacedPoints(600),entry.getSpacedPoints(60))
for(const n of autoGraph.nodes)for(const j of n.links)polys.push([V(n.p),V(autoGraph.nodes[j].p)])
for(const r of ROADS_PLAN)polys.push(r.map(V))
const rope=[];for(let t=0;t<400;t+=1)for(const c of cabinPoses(t))rope.push(V(c.p));const ropes=rope.map(p=>[p,p])
const segD=(a,b,p)=>{const ab=B.copy(b).sub(a),l=ab.lengthSq();const t=l?Math.max(0,Math.min(1,A.copy(p).sub(a).dot(ab)/l)):0;return A.copy(a).addScaledVector(ab,t).distanceTo(p)}
function clearance(p){let m=1e9;for(const P of polys)for(let i=0;i+1<P.length;i++)m=Math.min(m,segD(P[i],P[i+1],p))
 for(const [a] of ropes)m=Math.min(m,a.distanceTo(p));for(const s of stops)m=Math.min(m,V(s.point).distanceTo(p));return m}
// viewpoints
const views=[]
const pts=loop.getSpacedPoints(160);for(let i=0;i<pts.length;i++){const p=pts[i],q=pts[(i+1)%pts.length];views.push({p,f:q.clone().sub(p).setY(0).normalize(),src:'circuit'})}
for(const p of entry.getSpacedPoints(10))views.push({p,f:new T.Vector3(0,0,-1),src:'arrival'})
views.push({p:V([0,1.6,0]),f:new T.Vector3(0,0,-1),src:'terrace',wide:1})
for(const s of stops){views.push({p:V(s.point),f:null,src:'stop:'+s.id})}
const cands=[]
const up=new T.Vector3(0,1,0)
for(const v of views){
 const dirs=[]
 if(v.f){const r=new T.Vector3().crossVectors(v.f,up).normalize()
  for(const a of v.wide?[-.7,-.45,-.25,0,.25,.45,.7]:[-.6,-.3,0,.3,.6])for(const s of[-1,1])dirs.push(r.clone().multiplyScalar(s).applyAxisAngle(up,a*s))
  if(v.wide)for(const a of[-.5,-.25,0,.25,.5])dirs.push(v.f.clone().applyAxisAngle(up,a))
 }else for(let k=0;k<12;k++)dirs.push(new T.Vector3(Math.cos(k*Math.PI/6),0,Math.sin(k*Math.PI/6)))
 for(const d0 of dirs)for(const el of v.wide?[.03,.08,.14,.2]:[-.15,0,.15,.3]){
  const d=d0.clone();d.y=el;d.normalize()
  const h=march(v.p,d,v.wide?420:140);if(!h)continue
  if(h.t<(v.wide?120:28))continue
  const n=h.n.clone();if(Math.abs(n.y)>.1)continue
  if(-d.dot(n)<.75)continue
  const P=v.p.clone().addScaledVector(d,h.t)
  cands.push({P,n,dist:h.t,src:v.src,from:v.p})
 }
}
// fit: a board W x H centred at P on the wall plane; corners must hit the same plane within .6 m
function fits(c,W,H){
 const n=c.n,t=new T.Vector3(-n.z,0,n.x)
 for(const [u,w] of[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5],[0,0],[-.5,0],[.5,0]]){
  const o=c.P.clone().addScaledVector(t,u*W).addScaledVector(up,w*H).addScaledVector(n,4)
  const h=march(o,n.clone().negate(),8,8);if(!h||Math.abs(h.t-4)>.6)return false
 }
 // nothing solid in front for 6 m
 const o=c.P.clone().addScaledVector(n,.5);if(march(o,n,6,6))return false
 return true
}
const out=[]
for(const c of cands){
 const band=c.P.y<-150?'floor':c.P.y<100?'mid':'upper'
 const W=c.dist>200?28:c.dist>90?18:c.dist>50?13:9,H=W*.45
 if(!fits(c,W,H))continue
 const clr=clearance(c.P.clone().addScaledVector(c.n,1))
 if(clr<10)continue
 out.push({p:c.P.toArray().map(x=>+x.toFixed(2)),n:[+c.n.x.toFixed(3),+c.n.z.toFixed(3)],W,H:+H.toFixed(2),dist:+c.dist.toFixed(0),clr:+clr.toFixed(0),src:c.src,band})
}
// spread: greedy, sites at least 45 m apart, prefer close-ish views
out.sort((a,b)=>Math.abs(a.dist-60)-Math.abs(b.dist-60))
const pick=[]
for(const s of out){if(pick.every(q=>Math.hypot(q.p[0]-s.p[0],q.p[1]-s.p[1],q.p[2]-s.p[2])>45))pick.push(s)}
console.error('candidates',cands.length,'fit',out.length,'picked',pick.length)
console.log(JSON.stringify(pick,null,0).replaceAll('},{','},\n{'))
