// r7-sky — the Overhead: a suspended monorail through the east cluster, and the shared transit
// draw that also flies the limousines of src/skycar.js (Claude, round 7).
//
// A lit thread at 118–132 m: a riveted box girder carried on bracket arms off the tower faces, on
// lattice masts where no face is near (four of them on the west edge of Accord Square), and on
// bowstring trusses across the two long free spans. Two-car trains hang beneath it, swing out on
// the curves and forward as they brake, slow into three halts (Accord, Pinnacle, Solace), dwell
// and leave. Route and time tables: src/monorail-route.js. Supports: src/monorail-anchors.js
// (baked by tools/sky-anchors.mjs).
//
// Entry points (src/architecture.js, marked // r7-sky):
//   skyrail(draw)        girder, trusses, arms, masts, halts and the limousine landing stages: one
//                        draw function for add(), before the light bake and collision (solid, lit).
//   skyTransit(scene,u)  every moving car and limousine in one mesh, and all their lamps plus the
//                        rail's lamp thread in one instanced mesh: 2 draw calls, not solid.
// Motion is GPU-only: per loop a float texture holds time→arc (and the fore-aft swing) and
// arc→place (and the side swing or the bank); the vertex shaders pose every vertex from the clock.
import * as T from 'three'
import {busGLSL} from './bus.js'
import {buildRoute,swing,arcAt,pointAt,CAR,CARS,TRAINS,RAIL,HALTS} from './monorail-route.js'
import {SUPPORTS} from './monorail-anchors.js'
import {kit,K,add,sub,unit,cross,UP} from './monorail-kit.js'
import {stages as limoStages,limoLoops,limoFleet,limoModel,limoTints,LIMO_SENTINEL,LIMO_LAMPS} from './skycar.js'
import {limoPositions,limoRoutes} from './skycar-route.js'

const ROUTE=buildRoute()
// For tools/sky-band.mjs: the rail's plan (every 4th sample).
export const RAIL_PLAN=[ROUTE.pts.filter((_,i)=>i%4===0)]
const frameAt=i=>{const n=ROUTE.n,a=ROUTE.pts[(i-2+n)%n],b=ROUTE.pts[(i+2)%n];const f=unit([b[0]-a[0],0,b[2]-a[2]]);return{p:ROUTE.pts[i%n],f,r:[-f[2],0,f[0]]}}
const idxAt=s=>((Math.round(((s%ROUTE.L)+ROUTE.L)%ROUTE.L/ROUTE.L*ROUTE.n))%ROUTE.n)
const TOP=RAIL.h/2

// ── static: the girder, its spans, supports and halts ────────────────────────────────────────
export function skyrail(draw){
 const Kt=kit(draw),{face,obox,beam,fbox,glow,figure}=Kt
 const R=ROUTE,n=R.n,hw=RAIL.w/2
 // 1. The girder: a box with a slot along its belly for the bogies. Segments follow the samples,
 //    longer on the straights (long faces are what the collision keeps).
 {
  const cuts=[0]
  for(let i=1;i<n;i++){const last=cuts[cuts.length-1],curved=R.curv[i]!==0||R.curv[last]!==0
   if(R.S[i]-R.S[last]>=(curved?2.4:6))cuts.push(i)}
  cuts.push(n)
  const sec=i=>{const {p,f,r}=frameAt(i%n);return{p,f,r,c:(b,c)=>[p[0]+r[0]*b,p[1]+c,p[2]+r[2]*b]}}
  for(let k=0;k+1<cuts.length;k++){
   const A=sec(cuts[k]),B=sec(cuts[k+1]),mid=[(A.p[0]+B.p[0])/2,(A.p[1]+B.p[1])/2,(A.p[2]+B.p[2])/2]
   // top (lead), sides (iron, a bronze cap strip), the two belly flanges either side of the slot
   face(A.c(-hw,TOP),B.c(-hw,TOP),B.c(hw,TOP),A.c(hw,TOP),K.iron,false,mid)
   for(const s of[-1,1]){
    face(A.c(s*hw,-TOP),B.c(s*hw,-TOP),B.c(s*hw,TOP-.22),A.c(s*hw,TOP-.22),K.iron2,false,mid)
    face(A.c(s*(hw+.04),TOP-.22),B.c(s*(hw+.04),TOP-.22),B.c(s*(hw+.04),TOP+.02),A.c(s*(hw+.04),TOP+.02),K.bronze,false,add(mid,[A.r[0]*-s,0,A.r[2]*-s]))
    face(A.c(s*hw,-TOP),B.c(s*hw,-TOP),B.c(s*.24,-TOP),A.c(s*.24,-TOP),K.iron,false,add(mid,[0,1,0]))
   }
  }
 }
 // 2. Supports, in arc order; long free spans get a bowstring truss over the girder.
 const sup=[...SUPPORTS].sort((a,b)=>a.s-b.s)
 const halts=R.halts.map(h=>({s0:h.s-CARS*(CAR.len+CAR.gap)-12,s1:h.s+6}))
 const inHalt=s=>halts.some(h=>{const d=((s-h.s0)%R.L+R.L)%R.L;return d<=h.s1-h.s0})
 for(let k=0;k<sup.length;k++){
  const a=sup[k],b=sup[(k+1)%sup.length]
  let span=b.s-a.s;if(span<=0)span+=R.L
  if(span<34||inHalt(a.s+span/2))continue
  truss(a.s,span)
 }
 function truss(s0,span){
  const panels=Math.max(4,Math.round(span/3.6)),D=Math.min(7,Math.max(3,span/13))
  const at=(u,side,h)=>{const {p,r}=frameAt(idxAt(s0+span*u));return[p[0]+r[0]*side*(hw-.12),p[1]+TOP+h,p[2]+r[2]*side*(hw-.12)]}
  const rise=u=>D*(.3+.7*Math.sin(Math.PI*u))
  for(const side of[-1,1])for(let j=0;j<panels;j++){
   const u0=j/panels,u1=(j+1)/panels
   beam(at(u0,side,rise(u0)),at(u1,side,rise(u1)),.34,.34,K.iron2)        // the bow (top chord)
   beam(at(u1,side,0),at(u1,side,rise(u1)),.18,.18,K.iron)                 // post
   beam(at(j%2?u0:u1,side,0),at(j%2?u1:u0,side,rise(j%2?u1:u0)),.14,.14,K.bronze) // diagonal
  }
  // cross ties over the girder, so the two bows read as one span
  for(let j=1;j<panels;j+=2){const u=j/panels;beam(at(u,-1,rise(u)),at(u,1,rise(u)),.16,.16,K.iron)}
 }
 for(const o of sup){
  const i=idxAt(o.s),{p,f,r}=frameAt(i),ya=p[1]+TOP+.5
  if(o.kind==='arm'){
   const F=[o.face[0],ya,o.face[2]],d=unit([p[0]-F[0],0,p[2]-F[2]]),L=Math.hypot(p[0]-F[0],p[2]-F[2])
   const tip=add([p[0],ya,p[2]],d,1.3)
   beam(add(F,d,-.4),tip,.75,.9,K.iron2)                                     // the arm, buried in the face
   beam(add([p[0],ya,p[2]],d,-.9),add([p[0],ya-.55,p[2]],d,-.9),.5,.5,K.iron) // hanger plates either side of
   beam(add([p[0],ya,p[2]],d,.9),add([p[0],ya-.55,p[2]],d,.9),.5,.5,K.iron)   // the girder
   if(L>14){
    // a truss arm: a bottom chord rising to the tip, posts and diagonals, and a stay from above
    const dep=Math.min(5,L*.16),bot=u=>add(add(F,d,L*u),UP,-dep*(1-u)-.9)
    beam(add(bot(0),d,-.4),bot(1),.45,.45,K.iron)
    const m=Math.max(3,Math.round(L/3.2))
    for(let j=1;j<m;j++){const u=j/m,top=add(F,d,L*u);beam(bot(u),top,.16,.16,K.iron);beam(bot((j-1)/m),top,.13,.13,K.bronze)}
    beam(add(F,UP,L*.34),add(tip,d,-1.6),.12,.12,K.brass)
   }else{
    beam(add(F,UP,-L*.55-1),add(add(F,d,L*.6),UP,-.3),.42,.42,K.iron)     // raking strut
   }
   // stepped Deco plate where the arm meets the stone
   for(let j=0;j<3;j++)obox(add(F,UP,-.3-j*.25),[d[0]*(.2+j*.12),0,d[2]*(.2+j*.12)],[0,1.3-j*.35,0],[-d[2]*(1.3-j*.3),0,d[0]*(1.3-j*.3)],j===1?K.gilt:K.iron2)
   // a lamp on the tip, under the arm (also in the moving lamp pass, so it holds from far)
   obox(add(tip,UP,-.75),[.17,0,0],[0,.17,0],[0,0,.17],K.lamp,100.6)
  }else{
   // lattice mast on the roof below, beside the rail, with an arm over it
   const B=o.face,top=ya+.9,h=top-B[1],d=unit([p[0]-B[0],0,p[2]-B[2]]),s=[-d[2],0,d[0]]
   const w0=Math.min(1.9,.8+h*.011),w1=.7
   const corner=(y,a,b)=>{const w=w0+(w1-w0)*(y-B[1])/h;return add(add([B[0],y,B[2]],d,a*w),s,b*w)}
   for(const [a,b] of[[-1,-1],[1,-1],[1,1],[-1,1]])beam(corner(B[1],a,b),corner(top,a,b),.3,.3,K.iron2)
   const bays=Math.max(2,Math.round(h/6.5)),fc=[[-1,-1,1,-1],[1,-1,1,1],[1,1,-1,1],[-1,1,-1,-1]]
   for(let j=0;j<bays;j++){const y0=B[1]+h*j/bays,y1=B[1]+h*(j+1)/bays
    for(const [a0,b0,a1,b1] of fc){beam(corner(y1,a0,b0),corner(y1,a1,b1),.16,.16,K.iron);beam(corner(j%2?y0:y1,a0,b0),corner(j%2?y1:y0,a1,b1),.11,.11,K.bronze)}}
   obox([B[0],B[1]+.6,B[2]],[d[0]*(w0+.7),0,d[2]*(w0+.7)],[0,.6,0],[s[0]*(w0+.7),0,s[2]*(w0+.7)],K.ivory2) // footing
   const tip=add([p[0],ya,p[2]],d,1.3)
   beam(add([B[0],ya,B[2]],d,-1),tip,.7,.9,K.iron2)
   beam(add([B[0],ya-4,B[2]],d,.9),add([B[0],ya-.2,B[2]],d,Math.hypot(p[0]-B[0],p[2]-B[2])*.6),.3,.3,K.iron)
   for(const e of[-.9,.9])beam(add([p[0],ya,p[2]],d,e),add([p[0],ya-.55,p[2]],d,e),.5,.5,K.iron)
   // a lantern cap and a red air-lamp on the top of every mast
   obox([B[0],top+.5,B[2]],[.5,0,0],[0,.5,0],[0,0,.5],K.gilt);obox([B[0],top+1.15,B[2]],[.16,0,0],[0,.16,0],[0,0,.16],K.red,100.8)
   obox(add(tip,UP,-.75),[.17,0,0],[0,.17,0],[0,0,.17],K.lamp,100.6)
  }
 }
 // 3. The halts: a platform cantilevered off the tower face, a canopy over it that also carries
 //    the girder, lamps, a lit clock, doors into the tower and people waiting.
 for(const h of R.halts){
  const i=idxAt(h.s),{p,f,r}=frameAt(i)
  const yr=p[1],deck=h.deck,side=h.side
  const out=[r[0]*side,0,r[2]*side] // from the rail toward the platform
  const ax=h.face.axis,faceAt=h.face.at,o1=out[ax] // across-axis; o1 points from the rail toward the face
  // the platform runs along f from h.from to h.to (in the axis the rail runs along)
  const along=Math.abs(f[0])>.5?0:2
  const a0=h.from,a1=h.to,mid=(a0+a1)/2,half=(a1-a0)/2
  const edge=p[ax]+o1*(CAR.width/2+.3),back=faceAt+o1*(h.bury??.3)
  const lo=Math.min(edge,back),hi=Math.max(edge,back),cm=(lo+hi)/2,ch=(hi-lo)/2
  const C=(a,o,y)=>{const q=[0,y,0];q[along]=a;q[ax]=o;return q}
  const boxA=(a,o,y,ha,ho,hy,col,lit)=>{const c=C(a,o,y),U=[0,0,0],V=[0,hy,0],W=[0,0,0];U[along]=ha;W[ax]=ho;obox(c,U,V,W,col,lit)}
  // deck, gilt fascia, slate step under it, stepped corbels back to the face
  boxA(mid,cm,deck-.4,half,ch,.4,K.ivory2)
  boxA(mid,edge-o1*.05,deck-.32,half,.07,.34,K.gilt)
  boxA(mid,cm,deck-1.15,half-.6,ch-.5,.35,K.slate)
  for(let a=a0+2;a<=a1-1.9;a+=6.5)for(let j=0;j<3;j++){
   const reach=(hi-lo)*(.85-j*.24),o=back-o1*reach/2
   boxA(a,o,deck-1.6-j*1.2,.5-j*.08,reach/2,.6,j%2?K.slate:K.ivory2)}
  // end balustrades with gilt coping, a brass rail along the edge beyond the train
  for(const e of[a0+.15,a1-.15]){boxA(e,cm,deck+.5,.14,ch,.5,K.ivory2);boxA(e,cm,deck+1.04,.2,ch+.05,.05,K.gilt)}
  // the canopy: from the face out past the rail; it carries the girder on two hanger frames
  const yc=yr+TOP+1.3,cOut=p[ax]-o1*2.2
  const clo=Math.min(cOut,back),chi=Math.max(cOut,back)
  boxA(mid,(clo+chi)/2,yc,half+.8,(chi-clo)/2,.28,K.lead)
  boxA(mid,cOut-o1*.1,yc-.15,half+.85,.12,.55,K.ivory2)
  boxA(mid,cOut-o1*.2,yc+.2,half+.9,.06,.06,K.gilt)
  boxA(mid,(clo+chi)/2,yc+.45,half-1.5,(chi-clo)/2-1.2,.16,K.iron2)
  boxA(mid,(clo+chi)/2,yc+.7,half-4,(chi-clo)/2-2.6,.1,K.gilt)
  // the lit soffit over the platform
  {const y=yc-.3,c0=C(a0-.6,back,y),c1=C(a1+.6,back,y),c2=C(a1+.6,edge,y),c3=C(a0-.6,edge,y)
   face(c0,c1,c2,c3,0x6a4a30,100.16,[c0[0]*.5+c2[0]*.5,y+1,c0[2]*.5+c2[2]*.5])}
  for(const a of[mid-half*.66,mid+half*.66,mid]){
   // hanger frames from the canopy down to the girder top
   for(const e of[-.95,.95])boxA(a,p[ax]+o1*e,(yr+TOP+yc)/2,.18,.18,(yc-yr-TOP)/2,K.iron)
  }
  // columns at the back, slim and fluted, gilt capitals
  for(let a=a0+3;a<=a1-2.9;a+=(a1-a0-6)/3){const o=faceAt-o1*.9
   boxA(a,o,deck+.25,.4,.4,.25,K.slate);boxA(a,o,(deck+yc)/2,.24,.24,(yc-deck)/2-.3,K.ivory2);boxA(a,o,yc-.45,.38,.38,.15,K.gilt)}
  // doors and lit windows in the face, a lit clock between them
  for(const [a,w,ht,lit] of[[mid-half*.45,1.4,3.2,true],[mid+half*.45,1.4,3.2,true],[mid-half*.8,.8,1.8,true],[mid+half*.8,.8,1.8,true]]){
   const y0=lit&&ht>2?deck:deck+1.2,c=C(a,faceAt-o1*.04,y0+ht/2)
   const U=[0,0,0],V=[0,ht/2,0],Wv=[0,0,0];U[along]=w;Wv[ax]=.02
   const q=(s,t)=>add(add(c,U,s),V,t)
   face(q(-1,-1),q(1,-1),q(1,1),q(-1,1),K.champ,true,add(c,out,1))
   boxA(a,faceAt-o1*.06,y0+ht+.18,w+.25,.08,.16,K.gilt)
  }
  {const c=C(mid,faceAt-o1*.05,deck+3.6),N=12
   for(let k=0;k<N;k++){const t0=k/N*6.2832,t1=(k+1)/N*6.2832,U=[0,0,0];U[along]=1
    const pt=(t,rr)=>add(add(c,U,Math.cos(t)*rr),UP,Math.sin(t)*rr)
    face(pt(t0,0),pt(t1,0),pt(t1,.85),pt(t0,.85),0xe8d8b0,100.4,add(c,out,1))
    face(pt(t0,.85),pt(t1,.85),pt(t1,1.05),pt(t0,1.05),K.gilt,false,add(c,out,1))}}
  // a lit enamel board under the canopy edge, facing the rail
  boxA(mid,edge+o1*.25,yc-1.0,4.2,.05,.45,K.wine)
  {const c=C(mid,edge+o1*.19,yc-1.0),U=[0,0,0];U[along]=3.8;const q=(s,t)=>add(add(c,U,s),UP,t*.32)
   face(q(-1,-1),q(1,-1),q(1,1),q(-1,1),0xe8c890,100.35,add(c,out,1))}
  // pendant lamps under the canopy (these light the bake), moon lamps on the end balustrades
  for(const a of[mid-half*.55,mid,mid+half*.55]){const q=C(a,(edge+back)/2,yc-1.25)
   obox(q,[.22,0,0],[0,.22,0],[0,0,.22],K.lamp,100.7);glow(q,5.2,K.warm,.62)}
  for(const e of[a0+.4,a1-.4]){const q=C(e,edge+o1*.5,deck+2.2);obox(q,[.18,0,0],[0,.18,0],[0,0,.18],0xe4ecff,100.6);glow(q,3.6,K.moon,.4)}
  // people waiting, facing the rail: clerks, a porter, a woman with a parcel
  let seed=h.name.length*7919+17
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const coats=[0x1a1c22,0x2b2624,0x3a2c26,0x1c2430,0x4a3a2c]
  const fwd=[0,0,0];fwd[ax]=-o1
  for(let k=0;k<6;k++){
   const a=a0+3+(a1-a0-6)*(k+.2+rnd()*.6)/6,o=edge+o1*(1.2+rnd()*Math.max(.5,ch*2-3.5))
   const q=C(a,o,deck),turn=(rnd()-.5)*.9,ff=[fwd[0]*Math.cos(turn)-fwd[2]*Math.sin(turn),0,fwd[0]*Math.sin(turn)+fwd[2]*Math.cos(turn)]
   figure(q,ff,[-ff[2],0,ff[0]],k===2?'case':k===4&&h.name!=='Accord'?'gown':'coat',coats[k%5])
  }

 }
 // 4. The limousines' landing stages (src/skycar.js).
 limoStages(Kt)
}

// ── the moving draw: geometry ────────────────────────────────────────────────────────────────
function collector(){
 const P=[],N=[],I=[],C=[]
 const vert=(p,n,info,t)=>{P.push(p[0],p[1],p[2]);N.push(n[0],n[1],n[2]);I.push(info[0],info[1],info[2],info[3]);C.push(t[0],t[1],t[2])}
 return {P,N,I,C,vert}
}
const rgb=c=>[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255]
const lin=c=>rgb(c).map(v=>Math.pow(v,2.2))

// A builder of oriented geometry in a vehicle's frame (x forward, y up, z right).
export function shaper(G,veh){
 function tri(a,b,c,part,tint,out,ns){
  let n=cross(sub(b,a),sub(c,a));const l=Math.hypot(...n)||1;n=[n[0]/l,n[1]/l,n[2]/l]
  if(out&&n[0]*out[0]+n[1]*out[1]+n[2]*out[2]<0){[b,c]=[c,b];if(ns)ns=[ns[0],ns[2],ns[1]];n=[-n[0],-n[1],-n[2]]}
  const info=[1,veh,part,0];[a,b,c].forEach((p,k)=>G.vert(p,ns?ns[k]:n,info,tint))
 }
 const quad=(a,b,c,d,part,tint,out,ns)=>{tri(a,b,c,part,tint,out,ns&&[ns[0],ns[1],ns[2]]);tri(a,c,d,part,tint,out,ns&&[ns[0],ns[2],ns[3]])}
 function box(c,hx,hy,hz,part,tint,rotY=0){
  const cs=Math.cos(rotY),sn=Math.sin(rotY),P=(x,y,z)=>[c[0]+x*cs-z*sn,c[1]+y,c[2]+x*sn+z*cs]
  for(const [ax,s] of[[0,1],[0,-1],[1,1],[1,-1],[2,1],[2,-1]]){
   const q=(u,v)=>{const p=[0,0,0];p[ax]=s;p[(ax+1)%3]=u;p[(ax+2)%3]=v;return P(p[0]*hx,p[1]*hy,p[2]*hz)}
   quad(q(-1,-1),q(1,-1),q(1,1),q(-1,1),part,tint,sub(q(0,0),c))}
 }
 function beam(p0,p1,w,part,tint){
  const d=sub(p1,p0),f=unit(d),l=Math.hypot(...d)
  let s=cross(f,[0,1,0]);if(Math.hypot(...s)<1e-3)s=cross(f,[1,0,0]);s=unit(s);const v=cross(s,f),c=add(p0,d,.5)
  const P=(a,b,e)=>add(add(add(c,f,a*l/2),s,b*w/2),v,e*w/2)
  const faces=[[[1,-1,-1],[1,1,-1],[1,1,1],[1,-1,1]],[[-1,-1,-1],[-1,1,-1],[-1,1,1],[-1,-1,1]],
   [[-1,1,-1],[1,1,-1],[1,1,1],[-1,1,1]],[[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1]],
   [[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1]]]
  for(const q of faces){const pts=q.map(([a,b,e])=>P(a,b,e)),m=pts.reduce((o,p)=>add(o,p,.25),[0,0,0]);quad(...pts,part,tint,sub(m,c))}
 }
 // A lofted skin: rings[k] = array of points (same count), smooth normals from the ring centres.
 function loft(rings,partOf,tintOf,closed=true){
  const m=rings[0].length
  const ctr=rings.map(R=>R.reduce((o,p)=>add(o,p,1/m),[0,0,0]))
  for(let k=0;k+1<rings.length;k++)for(let j=0;j<(closed?m:m-1);j++){
   const j1=(j+1)%m,a=rings[k][j],b=rings[k][j1],c=rings[k+1][j1],d=rings[k+1][j]
   const nr=(p,C)=>unit(sub(p,C)),na=nr(a,ctr[k]),nb=nr(b,ctr[k]),nc=nr(c,ctr[k+1]),nd=nr(d,ctr[k+1])
   const part=partOf(k,j),tint=tintOf(k,j),out=add(add(na,nb),add(nc,nd))
   quad(a,b,c,d,part,tint,out,[na,nb,nc,nd])
  }
 }
 // A cap fan closing a ring toward a point.
 function cap(ring,tipP,part,tint){
  const m=ring.length,ctr=ring.reduce((o,p)=>add(o,p,1/m),[0,0,0]),out=unit(sub(tipP,ctr))
  for(let j=0;j<m;j++){const a=ring[j],b=ring[(j+1)%m];tri(a,b,tipP,part,tint,out,[unit(add(sub(a,ctr),out)),unit(add(sub(b,ctr),out)),out])}
 }
 return {tri,quad,box,beam,loft,cap}
}

// Parts (shader): 0 lacquer, 1 brass, 2 roof, 3 lit window band, 4 head-lamp glass, 5 tail glass,
// 6 limo cabin glass, 7 turbine glow, 8 the rail's lamp line (static), 9 rubber and running gear,
// 10 cream lacquer, 11 chrome, 12 tyre (white wall).
const BODY=[.115,.2,.18],CREAM=lin(0xb9a582)
// One suspended car: a streamlined body hung on two pylons from bogies in the girder.
function railCar(G,veh,lead,tail,livery){
 const S=shaper(G,veh)
 const half=CAR.len/2,W=CAR.width/2,yTop=-CAR.hang,yBot=-CAR.hang-CAR.body,yc=(yTop+yBot)/2,hh=CAR.body/2
 const lac=livery===1?lin(0x3a1418).map(v=>v*1.4):BODY.map(v=>v*1.0)
 // the cross-section: a superellipse, 24 points; band edges sit exactly on ring rows
 const M=24,prof=[]
 for(let j=0;j<M;j++){const t=j/M*Math.PI*2,c=Math.cos(t),s=Math.sin(t),e=2/3.4
  prof.push([Math.sign(c)*Math.pow(Math.abs(c),e)*W,Math.sign(s)*Math.pow(Math.abs(s),e)*hh])}
 // stations along the car; the ends taper to a rounded nose
 const xs=[];for(const x of[-half,-half+.12,-half+.4,-half+.8,-half+1.3,-half+1.9])xs.push(x)
 for(let x=-half+2.6;x<half-2.55;x+=1.1)xs.push(x)
 for(const x of[half-1.9,half-1.3,half-.8,half-.4,half-.12,half])xs.push(x)
 xs.sort((a,b)=>a-b)
 const taper=x=>{const e=Math.abs(x)-(half-2.2);return e<=0?1:Math.max(.06,Math.sqrt(Math.max(0,1-(e/2.2)**2)))}
 const rings=xs.map(x=>{const k=taper(x),dy=(1-k)*.35;return prof.map(([z,y])=>[x,yc+y*k*(.92+.08*k)-dy,z*k])})
 const band=j=>{const y=prof[j][1]+prof[(j+1)%M][1];return y/2} // the ring row's height in the profile
 const partOf=(k,j)=>{const y=band(j);return y>hh*.72?2:y>hh*.5?10:y>-hh*.25?3:y>-hh*.38?1:y>-hh*.86?0:9}
 const tintOf=(k,j)=>{const p=partOf(k,j);return p===2?[.05,.045,.04]:p===10?CREAM:p===1?lin(0xa8854c):p===9?[.03,.03,.035]:p===3?[1,1,1]:lac}
 S.loft(rings,partOf,tintOf)
 S.cap(rings[0],[-half-.02,yc-.35,0],9,[.03,.03,.035]);S.cap(rings[rings.length-1],[half+.02,yc-.35,0],9,[.03,.03,.035])
 // the two hanger pylons into the girder slot, with a brass collar at the roof
 for(const x of[-3.1,3.1]){
  S.box([x,(yTop-RAIL.h/2+.1)/2+.05,0],.9,(-RAIL.h/2+.1-yTop)/2+.12,.13,9,[.04,.04,.045])
  S.box([x,yTop+.08,0],1.05,.1,.32,1,lin(0x7d5f2c))
  S.box([x,-.35,0],1.6,.45,.22,9,[.03,.03,.035]) // bogie, mostly hidden in the girder
 }
 // a roof crest of brass between the pylons and the doors' brass handrails
 S.box([0,yTop+.06,0],2.0,.06,.09,1,lin(0xa8854c))
 for(const s of[-1,1])for(const x of[-2.1,2.1])S.box([x,yc-.4,s*(W+.01)],.04,.55,.02,1,lin(0xa8854c))
 // gangway bellows where the cars meet
 if(!lead)S.box([half+.45,yc-.1,0],.5,.95,.75,9,[.02,.02,.025])
 // lamps: a round head lamp in the lead nose, two red tail lamps on the last car
 if(lead){S.box([half-.02,yc-.55,0],.06,.16,.16,4,[1,1,1]);S.box([half-.22,yc-.95,0],.05,.06,.5,1,lin(0xa8854c))}
 if(tail)for(const s of[-1,1])S.box([-half+.05,yc-.7,s*.42],.05,.08,.08,5,[1,1,1])
}

// The rail's lamp line: a thin glowing strip along each lower edge of the girder (static, world).
function lampLine(G){
 const R=ROUTE,n=R.n,hw=RAIL.w/2+.03
 for(const s of[-1,1]){
  let prev=null
  for(let i=0;i<=n;i+=4){
   const {p,r}=frameAt(i%n),a=[p[0]+r[0]*s*hw,p[1]-TOP+.28,p[2]+r[2]*s*hw],b=[a[0],a[1]-.09,a[2]],nr=[r[0]*s,0,r[2]*s],sv=R.S[Math.min(i,n)]
   if(prev){
    const info=[0,-1,8,0],t1=[prev.s,0,0],t2=[sv,0,0]
    G.vert(prev.a,nr,info,t1);G.vert(prev.b,nr,info,t1);G.vert(b,nr,info,t2)
    G.vert(prev.a,nr,info,t1);G.vert(b,nr,info,t2);G.vert(a,nr,info,t2)
   }
   prev={a,b,s:sv}
  }
 }
}

// ── tables ───────────────────────────────────────────────────────────────────────────────────
const TW=4096
// The Overhead as a table loop: time row (s/L, pitch), arc row (x, y, z, roll).
let SWING=null
function railLoop(){
 const R=ROUTE,sw=SWING??=swing(R),q=[0,0,0]
 return {P:R.P,L:R.L,kind:0,
  time:u=>{const t=u*R.P,s=arcAt(R,t),k=Math.min(sw.pitchT.length-1,Math.floor(t/sw.dt));return[s/R.L,sw.pitchT[k],0,0]},
  arc:u=>{const s=u*R.L;pointAt(R,s,q);let lo=0,hi=R.n;while(hi-lo>1){const m=(lo+hi)>>1;if(R.S[m]<=s)lo=m;else hi=m}return[q[0],q[1],q[2],sw.rollS[lo]]}}
}
function tableTexture(loops){
 const data=new Float32Array(TW*loops.length*2*4)
 loops.forEach((lp,k)=>{for(let j=0;j<TW;j++){data.set(lp.time(j/TW),((2*k)*TW+j)*4);data.set(lp.arc(j/TW),((2*k+1)*TW+j)*4)}})
 const tex=new T.DataTexture(data,TW,loops.length*2,T.RGBAFormat,T.FloatType)
 tex.minFilter=tex.magFilter=T.NearestFilter;tex.generateMipmaps=false;tex.needsUpdate=true
 return tex
}

// Pose GLSL shared by both draws. skyVeh[v] = (loop, phase, back metres, kind); skyLoop[l] = (P, L, 0, 0).
function poseGLSL(NV,NL){return `
uniform sampler2D skyTab;uniform float clock;uniform vec4 skyVeh[${NV}],skyLoop[${NL}];
vec4 skyRow(float row,float u){
 float x=fract(u)*${TW}.,i=floor(x);
 vec4 a=texelFetch(skyTab,ivec2(int(i),int(row)),0),b=texelFetch(skyTab,ivec2(int(mod(i+1.,${TW}.)),int(row)),0);
 return mix(a,b,x-i);
}
vec4 skyTime(float row,float u){
 float x=fract(u)*${TW}.,i=floor(x);
 vec4 a=texelFetch(skyTab,ivec2(int(i),int(row)),0),b=texelFetch(skyTab,ivec2(int(mod(i+1.,${TW}.)),int(row)),0);
 if(b.x<a.x-.5)b.x+=1.;
 return mix(a,b,x-i);
}
// The vehicle's pivot o (on the rail, or the craft's centre), heading frame f/rt, and its swing.
void skyPose(float v,out vec3 o,out vec3 f,out vec3 rt,out float roll,out float pitch,out float kind,out vec4 extra){
 vec4 V=skyVeh[int(v+.5)];vec4 Lp=skyLoop[int(V.x+.5)];
 vec4 tr=skyTime(2.*V.x,V.y+clock/Lp.x);
 float u=tr.x-V.z/Lp.y,du=1.6/Lp.y;
 vec4 a=skyRow(2.*V.x+1.,u);
 vec3 d=skyRow(2.*V.x+1.,u+du).xyz-skyRow(2.*V.x+1.,u-du).xyz;
 o=a.xyz;kind=V.w;extra=tr;
 vec2 h=d.xz;float hl=length(h);h=hl>1e-4?h/hl:vec2(1.,0.);
 f=vec3(h.x,0.,h.y);rt=vec3(-h.y,0.,h.x);
 float grade=atan(d.y,max(hl,1e-4));
 roll=a.w;pitch=tr.y+(kind<.5?grade:clamp(grade*.7,-.12,.12));
 // a craft floats: a slow bob and a breath of roll, stilled once it settles on its wheels
 if(kind>.5){float run=smoothstep(0.,1.,tr.z);o.y+=(.16*sin(clock*1.1+v*2.3)+.07*sin(clock*2.7+v*5.1))*run;roll+=.018*sin(clock*.9+v*1.7)*run;}
}
vec3 skySwing(vec3 p,float roll,float pitch){
 float cr=cos(roll),sr=sin(roll);p=vec3(p.x,p.y*cr-p.z*sr,p.y*sr+p.z*cr);
 float cp=cos(pitch),sp=sin(pitch);return vec3(p.x*cp-p.y*sp,p.x*sp+p.y*cp,p.z);
}
vec3 skyFrame(vec3 p,vec3 f,vec3 rt){return f*p.x+vec3(0.,p.y,0.)+rt*p.z;}
`}

function transitMaterial(uni,NV,NL){
 return new T.ShaderMaterial({uniforms:uni,side:T.DoubleSide,
 vertexShader:`attribute vec4 skyInfo;attribute vec3 tint;
 ${poseGLSL(NV,NL)}
 varying vec3 vW,vN,vL,vT;varying vec4 vI;varying float vRun;
 void main(){
  vec3 p=position,n=normal;vL=p;vI=skyInfo;vT=tint;vRun=0.;
  if(skyInfo.x>.5){
   vec3 o,f,rt;float roll,pitch,kind;vec4 ex;skyPose(skyInfo.y,o,f,rt,roll,pitch,kind,ex);
   p=o+skyFrame(skySwing(p,roll,pitch),f,rt);n=skyFrame(skySwing(n,roll,pitch),f,rt);
   vRun=ex.z;vI.w=kind;
  }
  vW=p;vN=n;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
 }`,
 fragmentShader:`uniform vec3 moon;uniform float clock;
 varying vec3 vW,vN,vL,vT;varying vec4 vI;varying float vRun;
 ${busGLSL}
 float h1(float x){return fract(sin(x*127.1)*43758.5);}
 void main(){
  float part=vI.z;
  vec3 N=normalize(vN),V=normalize(cameraPosition-vW);
  if(dot(N,V)<0.)N=-N;
  float nv=max(0.,dot(N,V));
  vec3 base=vT,emit=vec3(0.);float shine=1.;
  if(part<.5||(part>9.5&&part<10.5)){
   // lacquer: a deep coat with the sky in it; on the rail cars, two brass speed lines
   shine=1.8;
   if(vI.x>.5&&vI.w<.5&&part<.5){
    float y=vL.y-(${(-CAR.hang-CAR.body).toFixed(2)});
    float l=0.;for(int k=0;k<2;k++){float yy=.62+float(k)*.16;l=max(l,1.-smoothstep(.02,.02+fwidth(y)*1.5,abs(y-yy)));}
    base=mix(base,vec3(.42,.28,.1),l*step(abs(vL.x),${(CAR.len/2-1.4).toFixed(2)}));
   }
  }else if(part<1.5){shine=3.;
  }else if(part<2.5){
   float rb=1.-smoothstep(.015,.035,abs(fract(vL.x/.55)-.5)*.55);if(vI.w<.5)base=mix(base,vec3(.3,.2,.08),rb*.5);shine=1.2;
  }else if(part<3.5){
   // the lit window band: a warm saloon, mullions, a sash, passengers seated and standing
   float x=vL.x,y=vL.y-(${(-CAR.hang-CAR.body*.5).toFixed(2)});
   float bay=floor(x/1.1+.5),fx=x/1.1+.5-bay;
   float frame=max(1.-smoothstep(.035,.06,abs(fx-.5)*1.1-.5+.06),1.-smoothstep(.03,.05,abs(y-.42)));
   frame=max(frame,1.-smoothstep(.0,.05,.55-abs(y-.0)));
   float sd=sign(vL.z),r1=h1(bay*3.1+sd*7.+vI.y*13.),r2=h1(bay*5.7+sd*3.+vI.y*29.);
   float head=0.,body=0.;
   for(int k=0;k<2;k++){float hx=.25+.5*float(k)+.12*(r1-.5),on=step(.42,fract(r2*float(k+3)*1.7));
    float stand=step(.8,fract(r1*float(k+2)*2.3));float hy=stand>.5?.36:.05;
    head=max(head,on*(1.-smoothstep(.1,.13,length(vec2((fx-hx)*1.1,(y-hy)*1.0)))));
    body=max(body,on*(1.-smoothstep(.15,.19,abs(fx-hx)*1.1))*step(y,hy-.08));}
   float lamp=.85+.15*sin(bay*2.1+clock*.0);
   emit=vec3(1.,.72,.42)*(1.05+.25*smoothstep(-.6,.4,y))*lamp;
   emit*=1.-.88*max(head,body*.92);
   emit=mix(emit,vec3(.03,.025,.02),frame*.95);
   // glass catches the sky at a glancing look
   vec3 R=reflect(-V,N);emit+=vec3(.55,.13,.07)*pow(1.-nv,3.)*.5*smoothstep(-.2,.5,R.y);
   base=vec3(0.);
  }else if(part<4.5){emit=vec3(2.2,2.0,1.6);base=vec3(0.);
  }else if(part<5.5){emit=vec3(2.,.2,.12);base=vec3(0.);
  }else if(part<6.5){
   // a limousine's glass: warm reading lamps inside, a chauffeur in his cap and passengers against them
   float x=vL.x,y=vL.y,fig=0.;
   for(int k=0;k<3;k++){float x0=k==0?.22:k==1?-.75:-1.18,on=k==0?1.:step(.3,h1(vI.y*7.+float(k)*3.1));
    float head=1.-smoothstep(.085,.11,length(vec2(x-x0,(y-.44)*1.05)));
    float cap=k==0?(1.-smoothstep(.1,.125,abs(x-x0)))*smoothstep(.5,.51,y)*(1.-smoothstep(.55,.56,y)):0.;
    float body=1.-smoothstep(.15,.19,length(vec2((x-x0)*.9,max(0.,y-.25)*1.6)));
    fig=max(fig,on*max(max(head,cap),body));}
   float pillar=max(max(1.-smoothstep(.035,.05,abs(x+.32)),smoothstep(-1.5,-1.54,x)),1.-smoothstep(.03,.045,abs(x-.7)));
   float frame=max(1.-smoothstep(.015,.03,y-.26),1.-smoothstep(.015,.03,.62-y));
   vec3 lamp=vec3(1.,.6,.3)*(x>.55?.05:x>-.32?.12:.22)*(.45+.55*smoothstep(.28,.62,y));
   emit=lamp*(1.-.92*fig);
   vec3 R=reflect(-V,N);emit+=vec3(.55,.14,.07)*pow(1.-nv,2.)*.6*smoothstep(-.2,.6,R.y)+vec3(.5,.5,.55)*pow(max(0.,dot(R,moon)),40.)*.5;
   emit=mix(emit,vec3(.015),pillar);
   base=mix(vec3(0.),vec3(.6,.58,.55),frame*(1.-pillar));emit*=1.-frame;
   if(frame>.5){shine=.9;}
  }else if(part<7.5){
   float pulse=.85+.15*sin(clock*7.+vI.y*3.);
   emit=vec3(1.,.62,.3)*1.6*pulse*(.55+.45*vRun);base=vec3(0.);
  }else if(part<8.5){
   // the lamp line: a warm thread with a brighter bead under every lamp
   float s=vT.x,bead=exp(-pow((fract(s/6.)-.5)*6.,2.)*1.4);
   emit=vec3(1.,.66,.34)*(.55+1.5*bead);base=vec3(0.);
  }else if(part<9.5){shine=.4;
  }else if(part<11.5){shine=4.;
  }else{
   // tyres with white walls (the road wheels and the spare in the wing)
   vec2 ctr=vL.x>1.35?vec2(1.95,-.51):vL.x>0.?vec2(.75,-.18):vec2(-1.75,-.51);
   float r=length(vL.xy-ctr);shine=.5;
   base=mix(base,vec3(.6,.58,.54),smoothstep(.25,.27,r)*(1.-smoothstep(.34,.36,r))*step(.5,abs(vL.z)));
  }
  vec3 c;
  // a gentle three-light rig (the bus relights it to the city's key): red sky above, amber below, moon
  c=base*(.3+vec3(1.5,.55,.48)*max(0.,N.y)+vec3(1.05,.68,.4)*max(0.,-N.y)*.8+vec3(.8,.86,1.1)*max(0.,dot(N,moon))*.7);
  vec3 R=reflect(-V,N);
  c+=vec3(.6,.55,.6)*pow(max(0.,dot(R,moon)),30.)*.14*shine;
  c+=vec3(.62,.15,.08)*pow(max(0.,R.y),5.)*.06*shine;
  c+=vec3(.32,.08,.05)*pow(1.-nv,4.)*.45*max(.2,N.y+.5)*min(shine,2.);
  if(part>.5&&part<1.5||part>10.5&&part<11.5)c+=base*vec3(1.,.66,.36)*pow(max(0.,dot(R,normalize(vec3(.2,-1.,.1)))),6.)*.6;
  c+=emit;
  gl_FragColor=vec4(bus(c,vW,N),1.);
 }`})
}

// The lamps: every car's and limousine's lights, and the rail's lamp thread (static).
function lampMaterial(uni,NV,NL){
 return new T.ShaderMaterial({uniforms:uni,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 vertexShader:`attribute vec4 lampAt,lampTint,lampVeh;uniform float skyPx;
 ${poseGLSL(NV,NL)}
 varying vec2 q;varying vec4 k;varying vec3 wc;
 void main(){
  vec3 c=lampAt.xyz;vec3 fw=vec3(1.,0.,0.);
  if(lampVeh.x>-.5){vec3 o,f,rt;float roll,pitch,kind;vec4 ex;skyPose(lampVeh.x,o,f,rt,roll,pitch,kind,ex);
   c=o+skyFrame(skySwing(c,roll,pitch),f,rt);fw=f;}
  wc=c;
  vec4 v=viewMatrix*vec4(c,1.);
  float pr=lampAt.w*projectionMatrix[1][1]*skyPx*.5/max(.1,-v.z);
  float kk=max(1.,lampVeh.z/max(pr,1e-3));
  q=position.xy;
  // head lamps point forward: brighter seen from ahead
  float face=lampVeh.w>.5?mix(.25,1.6,smoothstep(-.3,.8,dot(normalize(cameraPosition-c),fw))):1.;
  v.xy+=q*lampAt.w*kk;v.z+=lampAt.w*.3;
  k=lampTint;k.a*=pow(1./kk,.45)*face;
  k.a*=1.-.96*smoothstep(455.,495.,cameraPosition.y)*(1.-smoothstep(440.,486.,c.y));
  gl_Position=projectionMatrix*v;
 }`,
 fragmentShader:`varying vec2 q;varying vec4 k;varying vec3 wc;
 ${busGLSL}
 void main(){float f=max(0.,1.-length(q));
  float air=busAir(wc,distance(wc,cameraPosition)).a;
  gl_FragColor=vec4(busLamp(k.rgb),k.a*f*f*(.35+.65*f)*(1.-air));}`})
}

// Static lamps the moving draw also shows (with a minimum size, so the rail reads as a thread).
function railLamps(){
 const out=[],R=ROUTE
 for(let s=3;s<R.L;s+=6){const {p}=frameAt(idxAt(s));out.push([p[0],p[1]-TOP-.25,p[2],.55,1,.7,.4,.5])}
 for(const o of SUPPORTS){const i=idxAt(o.s),{p}=frameAt(i),ya=p[1]+TOP+.5
  const F=o.kind==='arm'?[o.face[0],ya,o.face[2]]:[o.face[0],ya,o.face[2]],d=unit([p[0]-F[0],0,p[2]-F[2]]),tip=add([p[0],ya-.75,p[2]],d,1.3)
  out.push([tip[0],tip[1],tip[2],1.3,1,.78,.5,.75])
  if(o.kind==='mast')out.push([o.face[0],ya+2.05,o.face[2],1.1,1,.25,.12,.85])}
 return out
}

export function skyTransit(scene,u){
 clockRef=u.clock
 const loops=[railLoop(),...limoLoops()]
 const fleet=[]
 // rail cars: TRAINS trains of CARS cars, evenly spaced in time; liveries alternate by train
 for(let t=0;t<TRAINS;t++)for(let c=0;c<CARS;c++)fleet.push({loop:0,phase:t/TRAINS,back:c*(CAR.len+CAR.gap),kind:0,lead:c===0,tail:c===CARS-1,livery:t%2})
 for(const v of limoFleet())fleet.push({...v,loop:v.loop+1,kind:1})
 const NV=fleet.length,NL=loops.length
 const G=collector()
 // Each distinct model is built once and copied per vehicle (vehicle index and, for the
 // limousines, livery swapped in the copy): boot time, not looks.
 const made=new Map()
 fleet.forEach((v,i)=>{
  const key=v.kind===0?`rail${+v.lead}${+v.tail}${v.livery}`:'limo'
  let g=made.get(key)
  if(!g){g=collector();if(v.kind===0)railCar(g,0,v.lead,v.tail,v.livery);else limoModel(g,0,{...v,tints:LIMO_SENTINEL},shaper);made.set(key,g)}
  const tints=v.kind===1?limoTints(v.livery):null
  for(let k=0,n=g.P.length/3;k<n;k++){
   G.P.push(g.P[3*k],g.P[3*k+1],g.P[3*k+2]);G.N.push(g.N[3*k],g.N[3*k+1],g.N[3*k+2])
   G.I.push(g.I[4*k],i,g.I[4*k+2],g.I[4*k+3])
   const c0=g.C[3*k]
   if(tints&&c0<0){const t=tints[Math.round(-c0*10)];G.C.push(t[0],t[1],t[2])}else G.C.push(c0,g.C[3*k+1],g.C[3*k+2])
  }
 })
 lampLine(G)
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(G.P,3))
 geo.setAttribute('normal',new T.Float32BufferAttribute(G.N,3))
 geo.setAttribute('skyInfo',new T.Float32BufferAttribute(G.I,4))
 geo.setAttribute('tint',new T.Float32BufferAttribute(G.C,3))
 const uni={clock:u.clock||{value:0},moon:u.moon||{value:new T.Vector3(-.75,1,.42).normalize()},skyPx:{value:720},
  skyTab:{value:tableTexture(loops)},
  skyVeh:{value:fleet.map(v=>new T.Vector4(v.loop,v.phase,v.back||0,v.kind))},
  skyLoop:{value:loops.map(l=>new T.Vector4(l.P,l.L,l.kind,0))}}
 const mesh=new T.Mesh(geo,transitMaterial(uni,NV,NL));mesh.frustumCulled=false;mesh.name='sky-transit'
 // lamps
 const at=[],tint=[],veh=[]
 const push=(a,t,v)=>{at.push(...a);tint.push(...t);veh.push(...v)}
 const yc=-CAR.hang-CAR.body/2
 fleet.forEach((v,i)=>{
  if(v.kind===0){
   push([0,yc,0,4.2],[1,.7,.42,.22],[i,0,1.8,0])                       // the saloon's glow
   push([0,yc-CAR.body/2-.25,0,1.1],[1,.62,.3,.5],[i,0,1.6,0])          // keel lamp
   if(v.lead)push([CAR.len/2+.1,yc-.55,0,1.5],[1,.9,.72,1.1],[i,0,2.4,1]) // head lamp
   if(v.tail)for(const s of[-1,1])push([-CAR.len/2-.05,yc-.7,s*.42,.55],[1,.16,.08,.9],[i,0,1.7,0])
  }else for(const L of LIMO_LAMPS)push([L[0],L[1],L[2],L[3]],[L[4],L[5],L[6],L[7]],[i,0,L[8],L[9]])
 })
 for(const L of railLamps())push([L[0],L[1],L[2],L[3]],[L[4],L[5],L[6],L[7]],[-1,0,1.7,0])
 const lg=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
 lg.instanceCount=at.length/4
 lg.setAttribute('lampAt',new T.InstancedBufferAttribute(new Float32Array(at),4))
 lg.setAttribute('lampTint',new T.InstancedBufferAttribute(new Float32Array(tint),4))
 lg.setAttribute('lampVeh',new T.InstancedBufferAttribute(new Float32Array(veh),4))
 const glow=new T.Mesh(lg,lampMaterial(uni,NV,NL));glow.frustumCulled=false;glow.name='sky-lamps'
 const size=new T.Vector2()
 glow.onBeforeRender=renderer=>{const target=renderer?.getRenderTarget?.();uni.skyPx.value=target?target.height:renderer.getDrawingBufferSize(size).y}
 scene.add(mesh,glow)
 return {mesh,glow,vehicles:NV,loops:NL}
}

// For the sound and the tests: where every rail car and limousine is at clock t.
export function skyVehicles(t){
 const out=[],q=[0,0,0]
 for(let k=0;k<TRAINS;k++)for(let c=0;c<CARS;c++){const s=arcAt(ROUTE,t+k/TRAINS*ROUTE.P)-c*(CAR.len+CAR.gap);pointAt(ROUTE,s,q);out.push({kind:'rail',p:[q[0],q[1]-CAR.hang-CAR.body/2,q[2]],s})}
 for(const v of limoPositions(t))out.push({kind:'limo',lane:v.lane,p:v.p,s:v.s})
 return out
}
// Sound (src/score.js): the nearest rail car and the nearest limousine to a listener, with
// their speeds, on the clock skyTransit was given. null until the transit is built.
let clockRef=null
const speedOf=(R,t)=>{let d=arcAt(R,t+.25)-arcAt(R,t);if(d<0)d+=R.L;return d/.25}
export function skyNear(x,y,z){
 if(!clockRef)return null
 const t=clockRef.value,q=[0,0,0],D=(p)=>Math.hypot(p[0]-x,p[1]-y,p[2]-z)
 let rail=null,limo=null
 for(let k=0;k<TRAINS;k++){const tt=t+k/TRAINS*ROUTE.P,s0=arcAt(ROUTE,tt)
  for(let c=0;c<CARS;c++){pointAt(ROUTE,s0-c*(CAR.len+CAR.gap),q);const p=[q[0],q[1]-CAR.hang-CAR.body/2,q[2]],d=D(p)
   if(!rail||d<rail.d)rail={d,p,v:speedOf(ROUTE,tt)}}}
 for(const l of limoRoutes())for(let j=0;j<l.count;j++){const tt=t+j/l.count*l.P,p=l.at(arcAt(l.R,tt)),d=D(p)
  if(!limo||d<limo.d)limo={d,p,v:speedOf(l.R,tt)}}
 return {rail,limo}
}
export {ROUTE,HALTS}
