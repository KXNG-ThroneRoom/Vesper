// blimp.glb: the marquee airship's solid skin, in src/blimp.js's ship frame (+X nose, +Y up,
// +Z starboard, metres). The envelope keeps the exact radius() profile so the sign bulbs, the
// collision ellipsoids and the hull shader's sign backing still sit on it. New: stepped Deco tail
// fins with brass step caps, a stepped keel under a streamlined gondola, lathed searchlight drums.
// Role (COLOR_0.r*15) = the hull shader's `part`: 0 envelope, 1 gondola, 2 dark metal, 3 fins,
// 4 brass, 5/6 port/starboard propeller (spun in the vertex shader about the hubs), 7 ribs and
// cowl rings, 8 rope and cable.
import * as T from 'three'
import {Part,R,ringX,slabGeo,boxGeo} from './lib.mjs'
import {HULL,radius,GONDOLA,NAC,LAMPS} from '../../src/blimp.js'

const V=(x,y,z)=>new T.Vector3(x,y,z)
function gprof(x){const s=Math.abs(x)/GONDOLA.len,p=x>0?2.4:1.5;return GONDOLA.r*Math.pow(Math.max(0,1-Math.pow(Math.min(1,s),p)),1/p)}
function nprof(x){const s=x>0?x/NAC.len:-x/NAC.tail;return NAC.r*Math.pow(Math.max(0,1-Math.pow(Math.min(1,s),x>0?2.2:1.7)),1/(x>0?2.2:1.7))}

export function blimpParts(){
 const p=new Part('hull',34)
 // A body of revolution about an axis parallel to X, rings denser toward the tips.
 function revolve(x0,x1,n,rf,seg,ox,oy,oz,sy,sz,id){
  const rings=[]
  for(let i=0;i<=n;i++){const u=i/n,x=x0+(x1-x0)*(.5-.5*Math.cos(Math.PI*u)),r=Math.max(rf(x),.004)
   rings.push(ringX(ox+x,r*sy,r*sz,seg,oy,oz))}
  p.sweep(rings,R(id),{ref:m=>[m[0],oy,oz]})
 }
 // A bevelled plate from a planar outline: pts in (u,v), mapped by the basis (o, U, Vv); thickness along U×V.
 function plate(pts,o,U,Vv,w,id,bevel=.08){
  const g=slabGeo(pts,w,Math.min(bevel,w*.3),4),N=new T.Vector3().crossVectors(U,Vv).normalize()
  p.geo(g,R(id),new T.Matrix4().makeBasis(U,Vv,N).setPosition(o))
 }
 function rod(a,b,r,id){
  const d=b.clone().sub(a),g=new T.CylinderGeometry(r,r,d.length(),6,1,true)
  g.translate(0,d.length()/2,0)
  p.geo(g,R(id),new T.Matrix4().compose(a,new T.Quaternion().setFromUnitVectors(V(0,1,0),d.normalize()),V(1,1,1)))
 }
 const line=(pts,r,id)=>{for(let i=1;i<pts.length;i++)rod(pts[i-1],pts[i],r,id)}

 // Envelope with its brass mooring cap and the ring at the cap's rim.
 revolve(-HULL.tail,HULL.nose,72,radius,56,0,0,0,1,1,0)
 revolve(HULL.nose-1.3,HULL.nose+.06,6,x=>radius(Math.min(x,HULL.nose))+.05,24,0,0,0,1,1,4)
 revolve(HULL.nose-1.45,HULL.nose-1.25,2,x=>radius(x)+.12,24,0,0,0,1,1,7)

 // Gondola: a streamlined car, wider than tall, ribbed with raised hoops that frame the windows.
 const g=GONDOLA
 revolve(-g.len,g.len,30,gprof,28,g.x,g.y,0,1,1.18,1)
 for(let k=-5;k<=5;k++){const c=k*2.05;revolve(c-.1,c+.1,2,x=>gprof(x)+.06,24,g.x,g.y,0,1,1.18,7)}
 // A stepped Deco keel under the car's tail: three tiers, each capped in brass.
 const Z=V(0,0,1),X=V(1,0,0),Y=V(0,1,0),K=(x,y)=>[x-g.x,y-g.y]
 plate([K(g.x-5.6,g.y-2.5),K(g.x-9.6,g.y-1.8),K(g.x-11.9,g.y-4.3),K(g.x-10.6,g.y-4.3),K(g.x-10.6,g.y-3.75),K(g.x-9.1,g.y-3.75),K(g.x-9.1,g.y-3.2),K(g.x-7.6,g.y-3.2),K(g.x-7.6,g.y-2.75)],V(g.x,g.y,0),X,Y,.36,3)
 for(const [x0,x1,y] of[[-10.6,-11.9,-4.3],[-9.1,-10.6,-3.75],[-7.6,-9.1,-3.2]])p.geo(boxGeo(Math.abs(x1-x0)+.15,.16,.5,.04),R(4),new T.Matrix4().setPosition(g.x+(x0+x1)/2,g.y+y,0))
 // Suspension cables from the car's shoulders up into the envelope.
 for(const s of[-1,1])for(const x of[-8,-3,2,7]){
  const r=gprof(x)*1.18
  rod(V(g.x+x,g.y+gprof(x)*.6,s*r*.8),V(g.x+x*1.15,g.y+5.2,s*(r+2.4)),.06,8)
 }
 // Engine nacelles on outriggers: cowl rings, brass spinners, tail finlets, exhaust stubs and
 // three-bladed tractor propellers (parts 5 and 6, spun by the hull shader about NAC's hubs).
 for(const s of[-1,1]){
  const n=NAC,z=s*n.z
  revolve(-n.tail,n.len,18,nprof,18,n.x,n.y,z,1,1,2)
  for(const c of[2.1,.7,-.7,-2.1])revolve(c-.07,c+.07,2,x=>nprof(x)+.05,18,n.x,n.y,z,1,1,7)
  revolve(n.len-.15,n.hub+.75,6,x=>.5*Math.sqrt(Math.max(0,1-Math.pow((x-n.len+.15)/(n.hub+.9-n.len),2))),12,n.x,n.y,z,1,1,4)
  for(const [a,span] of[[Math.PI/2,1.3],[s*-.35,1.1]]){
   const cy=Math.sin(a),cz=Math.cos(a)*s,o=(x,r)=>[x,r]
   plate([o(-1.8,nprof(-1.8)-.1),o(-3.6,nprof(-3.6)),o(-4.3,nprof(-3.6)+span),o(-2.9,nprof(-2.9)+span)],V(n.x,n.y,z),X,V(0,cy,cz),.14,3,.03)
  }
  for(const x of[-.6,.3,1.2])rod(V(n.x+x,n.y-.35,z+s*.95),V(n.x+x-.9,n.y-.55,z+s*1.35),.09,2)
  rod(V(n.x+1.2,n.y,z-s*.9),V(g.x-1,g.y+.6,s*gprof(-3.5)*1.1),.16,2)
  rod(V(n.x-1.6,n.y,z-s*.9),V(g.x-5,g.y+.2,s*gprof(-7.5)*1.1),.16,2)
  rod(V(n.x,n.y+.9,z-s*.3),V(n.x-1.5,n.y+5.4,z-s*2.6),.13,2)
  for(let b=0;b<3;b++){
   const an=b/3*Math.PI*2,d=V(0,Math.cos(an),Math.sin(an)),q=V(0,-Math.sin(an),Math.cos(an))
   plate([[.4,-.24],[n.prop,-.12],[n.prop+.05,.1],[.4,.27]],V(n.x+n.hub,n.y,z),d,q,.09,s<0?5:6,.02)
  }
 }
 // Searchlight drums under the car: a lathed barrel with a brass bezel and cooling fins.
 for(const [x,z] of LAMPS){
  const cx=g.x+x,cy=g.y-g.r*.95-.5
  const drum=[[.55,.05],[.5,.5],[.0,.62],[-.45,.6],[-.62,.45]]
  const rings=drum.map(([h,r])=>Array.from({length:17},(_,j)=>{const a=j/16*Math.PI*2;return[cx+r*Math.cos(a),cy+h,z+r*Math.sin(a)]}))
  p.sweep(rings,R(2),{ref:m=>[cx,m[1],z]})
  const bez=[[-.45,.66],[-.66,.5]].map(([h,r])=>Array.from({length:17},(_,j)=>{const a=j/16*Math.PI*2;return[cx+r*Math.cos(a),cy+h,z+r*Math.sin(a)]}))
  p.sweep(bez,R(4),{ref:m=>[cx,m[1],z]})
  for(let k=0;k<4;k++){const a=k*Math.PI/2+.4
   p.geo(boxGeo(.08,.55,.28,.02),R(2),new T.Matrix4().makeRotationY(-a).setPosition(cx+.62*Math.cos(a),cy+.15,z+.62*Math.sin(a)))}
 }
 // Mooring: the nose line hangs from the cone and streams back; two handling lines from the car's bow.
 line(Array.from({length:9},(_,i)=>{const f=i/8;return V(HULL.nose-.9-3.2*f*f,-1.2+(-13.5)*f,.4*Math.sin(f*3))}),.11,8)
 for(const s of[-1,1])line(Array.from({length:5},(_,i)=>{const f=i/4;return V(g.x+g.len-1.2-1.8*f*f,g.y-1.5-5.5*f,s*(1.3+.5*f))}),.06,8)
 // Tail fins in a cross: a swept leading edge, then a ziggurat of three steps down the top edge,
 // each step capped in brass, so the silhouette reads as Deco from the Terrace.
 for(let k=0;k<4;k++){
  const a=k*Math.PI/2,cy=Math.sin(a),cz=Math.cos(a),U=V(0,cy,cz)
  const span=k===3?12.5:11,hD=radius(-47)+span*.92,hC=radius(-53)+span
  const steps=[[-47,hD],[-50.6,hD],[-50.6,hD-(hD-hC)*.45],[-54.4,hD-(hD-hC)*.45],[-54.4,hD-(hD-hC)*.9],[-58.5,hD-(hD-hC)*.9]]
  plate([[-34,radius(-34)-.4],...steps,[-58.5,hC-1.2],[-53,radius(-53)-.4]],V(0,0,0),X,U,.7,3,.14)
  for(let i=0;i<steps.length;i+=2){const [x0,h]=steps[i],x1=steps[i+1][0]
   p.geo(boxGeo(Math.abs(x1-x0)+.5,.5,.95,.08),R(4),new T.Matrix4().makeBasis(X,U,new T.Vector3().crossVectors(X,U)).setPosition(V((x0+x1)/2,0,0).addScaledVector(U,h+.12)))}
 }
 return [p]
}
