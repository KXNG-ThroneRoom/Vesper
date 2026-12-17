// r6-eye follow-up: (1) re-check every board in src/billboard.js SITES against the current city (the wall
// still carries it, nothing solid within 6 m in front, clearances); (2) find very large walls seen squarely
// from the guided circuit that the eye can also light; (3) find walls facing Accord Square.
//   node tools/eye-sites2.mjs
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {arrival,circuit} from '../src/district.js'
import {autoGraph} from '../src/auto-fly.js'
import {stops} from '../src/stops.js'
import {cabinPoses} from '../src/gondolas.js'
import {ROADS_PLAN} from '../src/roads.js'
import {SITES} from '../src/billboard.js'
import {EYE} from '../src/eye.js'
const scene=new T.Scene()
const {world}=architecture(scene,{})
const V=a=>new T.Vector3(...a),A=new T.Vector3(),B=new T.Vector3(),up=new T.Vector3(0,1,0)
function march(o,d,max,step=40){for(let s=0;s<max;s+=step){A.copy(o).addScaledVector(d,s);B.copy(o).addScaledVector(d,Math.min(max,s+step));const h=world.cast(A,B,.01);if(h)return {t:s+h.t*Math.min(step,max-s),n:h.normal}}return null}
const polys=[],loop=new T.CatmullRomCurve3(circuit.map(V),true),entry=new T.CatmullRomCurve3(arrival.map(V))
polys.push(loop.getSpacedPoints(600),entry.getSpacedPoints(60))
for(const n of autoGraph.nodes)for(const j of n.links)polys.push([V(n.p),V(autoGraph.nodes[j].p)])
for(const r of ROADS_PLAN)polys.push(r.map(V))
const rope=[];for(let t=0;t<400;t+=2)for(const c of cabinPoses(t))rope.push(V(c.p))
const segD=(a,b,p)=>{const ab=B.copy(b).sub(a),l=ab.lengthSq();const t=l?Math.max(0,Math.min(1,A.copy(p).sub(a).dot(ab)/l)):0;return A.copy(a).addScaledVector(ab,t).distanceTo(p)}
function clearance(p){let m=1e9;for(const P of polys)for(let i=0;i+1<P.length;i++)m=Math.min(m,segD(P[i],P[i+1],p))
 for(const a of rope)m=Math.min(m,a.distanceTo(p));for(const s of stops)m=Math.min(m,V(s.point).distanceTo(p));return m}
function fits(P,n,W,H,tol=.6){
 const t=new T.Vector3(n.z,0,-n.x);let worst=0
 for(const [u,w] of[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5],[0,0],[-.5,0],[.5,0],[0,.5],[0,-.5]]){
  const o=P.clone().addScaledVector(t,u*W).addScaledVector(up,w*H).addScaledVector(n,4)
  const h=march(o,n.clone().negate(),8,8);if(!h)return -1;worst=Math.max(worst,Math.abs(h.t-4))}
 if(worst>tol)return -worst
 if(march(P.clone().addScaledVector(n,.5),n,6,6))return -9
 return worst
}
const C=V([EYE.x,EYE.y,EYE.z])
const eyeSees=P=>{const d=P.clone().sub(C),L=d.length();d.normalize();const o=C.clone().addScaledVector(d,4.6);const h=march(o,d,L+3);return h&&Math.abs(h.t-(L-4.6))<3}
// how well the guided circuit sees a board: samples (of 600) within 260 m, in the line of flight
// (within 35 degrees), seeing the face at least half square-on, with a clear line of sight
function seen(P,n,W){const pts=loop.getSpacedPoints(600);let k=0,best=1e9
 for(let i=0;i<600;i++){const a=pts[i],f=pts[(i+1)%600].clone().sub(a).normalize(),d=P.clone().sub(a),L=d.length();d.normalize()
  if(L>260||f.dot(d)<Math.cos(.61)||-d.dot(n)<.5)continue
  const h=march(a,d,L-1.5);if(h)continue;k++;best=Math.min(best,L)}
 return {k,best:Math.round(best),px:Math.round(W/(best*2*Math.tan(.5))*1080)}}
// stops that see the face square-on (at least half) with a clear line, within 220 m
function stopsSee(P,n){const out=[];for(const st of stops){const a=V(st.point),d=P.clone().sub(a),L=d.length();d.normalize()
 if(L<220&&-d.dot(n)>.5&&!march(a,d,L-1.5))out.push(st.id+'@'+Math.round(L))}return out}
const only=process.argv[2]
if(only==='probe'){
 for(const s of JSON.parse(process.argv[3])){const P=V(s.p),n=V([s.n[0],0,s.n[1]]),H=s.W/(403/164)
  console.log(JSON.stringify(s.p),'fit',fits(P,n,s.W,H,.8).toFixed(2),'clr',clearance(P.clone().addScaledVector(n,1)).toFixed(0),'eye',eyeSees(P.clone().addScaledVector(n,1)),JSON.stringify(seen(P,n,s.W)),'stops',stopsSee(P,n).join(' '))}
 process.exit(0)}
console.log('== existing boards')
SITES.forEach((s,i)=>{const n=V([s.n[0],0,s.n[1]]),H=s.W/(403/164);const f=fits(V(s.p),n,s.W,H);const c=clearance(V(s.p).addScaledVector(n,1))
 console.log(i,s.kind,s.text.join(' '),'fit',f.toFixed(2),'clr',c.toFixed(0),JSON.stringify(seen(V(s.p),n,s.W)),f<0||c<10?'  <-- BAD':'')})
// candidates from views
function scan(views,dmin,dmax,W,label,needEye){
 const out=[]
 for(const v of views){
  const dirs=[];for(let k=0;k<36;k++){const a=k/36*Math.PI*2;for(const el of v.els)dirs.push(new T.Vector3(Math.cos(a),el,Math.sin(a)).normalize())}
  for(const d of dirs){const h=march(v.p,d,dmax+20);if(!h||h.t<dmin||h.t>dmax)continue
   const n=h.n.clone();if(Math.abs(n.y)>.1||-d.dot(n)<.7)continue
   const P=v.p.clone().addScaledVector(d,h.t)
   const Hh=W/(403/164);const f=fits(P,n,W,Hh,.8);if(f<0)continue
   const clr=clearance(P.clone().addScaledVector(n,1));if(clr<12)continue
   const toEye=C.clone().sub(P).normalize();const facingEye=n.dot(toEye)
   const lit=needEye?(facingEye>.25&&eyeSees(P.clone().addScaledVector(n,1))):false
   if(needEye&&!lit)continue
   out.push({p:P.toArray().map(x=>+x.toFixed(2)),n:[+n.x.toFixed(3),+n.z.toFixed(3)],W,dist:Math.round(h.t),clr:Math.round(clr),facingEye:+facingEye.toFixed(2),from:v.p.toArray().map(Math.round),label})}
 }
 const pick=[];out.sort((a,b)=>b.facingEye-a.facingEye)
 for(const s of out)if(pick.every(q=>Math.hypot(q.p[0]-s.p[0],q.p[1]-s.p[1],q.p[2]-s.p[2])>40))pick.push(s)
 return pick
}
const circ=loop.getSpacedPoints(70).map(p=>({p,els:[-.15,0,.12,.25]}))
console.log('== big walls on the circuit the eye can light')
for(const s of scan(circ,60,220,30,'big',true).slice(0,14))console.log(JSON.stringify(s))
const sq=[[287,95,-479],[258,112,-489],[270,85,-460],[300,90,-500]].map(p=>({p:V(p),els:[0,.15,.3,.45]}))
console.log('== walls facing Accord Square')
for(const s of scan(sq,40,180,16,'accord',false).slice(0,14))console.log(JSON.stringify(s))
