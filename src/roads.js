// Vesper — r7-roads: the motor network over the lower city (Claude, 2026-12-17; r5 base).
//
// The network itself (roads, bores, lanes, routes, the timetable) lives in roads-net.js. This
// module draws it in three draw calls and carves the bores out of the towers:
//   1. roads(draw)  — decks, tunnels, portals, the Foundry Spiral and its mast, the Well Junction
//      and its signals, the customs post: one painted batch (assemble), added in architecture.js
//      before collision is gathered, so it is solid. Its material gets the ROADS define (asphalt,
//      tiles and concrete in paint.js) and is never carved.
//   2. cars         — one instanced mesh (sedans, cabs, motor coaches, delivery vans; each instance
//      keeps only its own model's triangles), placed every frame from the route tables on the GPU.
//   3. lights       — one additive instanced quad: road, tunnel and portal lamps and their wet
//      streaks, junction signals, and every car's head, tail, brake, marker and indicator lamps.
// carveTowers(scene,u) cuts the bores out of every painted building material (a discard inside
// the bore boxes); collision.js ignores tower hits inside the same boxes (voids).
// No per-frame CPU work: cars are a phase on their route; position = table(fract(phase+clock/T)).
import * as T from 'three'
import {paint} from './paint.js'
import {busGLSL} from './bus.js'
import {ink} from './life.js'
import {voids} from './collision.js'
import {ROADS,BORES,BAYS,SIGNAL,SPUR_EDGE,HOOD,LANE,WALK,PARA,CURB,DECK,roadPath,network,edgeOf} from './roads-net.js'
export {ROADS,ROADS_PLAN,BORES,tunnelAt,carsAt,roadPath} from './roads-net.js'

// Collision voids: the clear interior of every bore (collision.js ignores tower hits there).
if(!voids.roads){
 voids.roads=true
 for(const b of BORES)voids.push({c:b.c,dir:b.dir,hl:b.hl,hw:b.hw,slope:b.slope,lo:b.lo,hi:b.hi})
}

// Point on the road at sample i, lateral offset o (+ right), height h above the deck.
function at(P,i,o,h){const q=P[i];return[q.p[0]+q.r[0]*o,q.p[1]+h,q.p[2]+q.r[2]*o]}
const lerp3=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k]

// Palette: asphalt, concrete, cream tile, bronze, enamel, lamp colours.
const C={road:0x15171b,road2:0x121418,edge:0x1a1c20,line:0xc9bb92,amber:0xc99a45,white:0xb9b6aa,curb:0x3a3c40,walk:0x23252b,
 para:0x34373e,cap:0x8a6a3a,fascia:0x1d2029,band:0x6e4e2a,soffit:0x15171e,girder:0x191b23,rail:0x5c6066,post:0x2a2c31,
 ink:0x050608,iron:0x1b1d22,brass:0xa97947,lamp:0xffd492,glow:0xffc98a,sodium:0xffb256,sign:0xf0c27a,signInk:0x1d1a17,
 enamel:0x1f3d36,garnet:0x5a1a20,stone:0x262a35,stone2:0x30343f,tile:0x9c9480,dado:0x2f3a36,vault:0x2b2d31,rib:0x3b3e45,
 fan:0x2e3136,sos:0x1d6b45,booth:0x3a3227,canopy:0x23262d}
// pane codes read by paint.js (ROADS): asphalt lane, asphalt edge, tile wall, concrete
const ASPH=.25,ASPT=.22,EDGE=.27,TILE=.3,CONC=.33,CONT=.39,GRATE=.36

export const LAMPS=[]   // static lamps [x,y,z, radius, colour, power, reflect height, rx, rz, half width, lateral]
export const SIGNALS=[] // signal heads [x,y,z, facing x, facing z, stage]
export function roads({quad}){
 LAMPS.length=0;SIGNALS.length=0
 // Quad with an outward normal n (flips the winding when needed).
 function Q(a,b,c,d,col,n,win){
  const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]]
  const x=u[1]*v[2]-u[2]*v[1],y=u[2]*v[0]-u[0]*v[2],z=u[0]*v[1]-u[1]*v[0]
  if(Math.hypot(x,y,z)<1e-7)return
  if(n&&x*n[0]+y*n[1]+z*n[2]<0)quad(b,a,d,c,col,win);else quad(a,b,c,d,col,win)
 }
 // A box from quads, axis frame (f forward, r right, up), centre c, half sizes.
 function block(c,f,r,hx,hy,hz,col,top=col,win){
  const P=(a,b,d)=>[c[0]+f[0]*a+r[0]*d,c[1]+b,c[2]+f[2]*a+r[2]*d]
  for(const s of[-1,1]){
   Q(P(s*hx,-hy,-hz),P(s*hx,-hy,hz),P(s*hx,hy,hz),P(s*hx,hy,-hz),col,[f[0]*s,0,f[2]*s],win)
   Q(P(-hx,-hy,s*hz),P(hx,-hy,s*hz),P(hx,hy,s*hz),P(-hx,hy,s*hz),col,[r[0]*s,0,r[2]*s],win)
  }
  Q(P(-hx,hy,-hz),P(hx,hy,-hz),P(hx,hy,hz),P(-hx,hy,hz),top,[0,1,0])
  Q(P(-hx,-hy,-hz),P(hx,-hy,-hz),P(hx,-hy,hz),P(-hx,-hy,hz),col,[0,-1,0])
 }
 // An n-sided prism between two points (fans, posts, the mast).
 function prism(a,b,r,col,n=8,capCol=col){
  const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],l=Math.hypot(...d),f=d.map(v=>v/l)
  const up=Math.abs(f[1])>.9?[1,0,0]:[0,1,0]
  let u=[f[1]*up[2]-f[2]*up[1],f[2]*up[0]-f[0]*up[2],f[0]*up[1]-f[1]*up[0]];const ul=Math.hypot(...u);u=u.map(v=>v/ul)
  const w=[f[1]*u[2]-f[2]*u[1],f[2]*u[0]-f[0]*u[2],f[0]*u[1]-f[1]*u[0]]
  const ring=(p,k)=>{const t=k/n*Math.PI*2,c=Math.cos(t)*r,s=Math.sin(t)*r;return[p[0]+u[0]*c+w[0]*s,p[1]+u[1]*c+w[1]*s,p[2]+u[2]*c+w[2]*s]}
  for(let k=0;k<n;k++){const t=(k+.5)/n*Math.PI*2,nn=[u[0]*Math.cos(t)+w[0]*Math.sin(t),u[1]*Math.cos(t)+w[1]*Math.sin(t),u[2]*Math.cos(t)+w[2]*Math.sin(t)]
   Q(ring(a,k),ring(a,k+1),ring(b,k+1),ring(b,k),col,nn)}
  for(let k=1;k<n-1;k+=1){Q(ring(b,0),ring(b,k),ring(b,k+1),ring(b,k+1),capCol,f);Q(ring(a,0),ring(a,k),ring(a,k+1),ring(a,k+1),capCol,f.map(v=>-v))}
 }
 const up=[0,1,0]
 for(const road of ROADS){
  const R=roadPath(road),{P,n,L}=R
  const inBore=i=>R.bores.some(([a,b])=>i>=a&&i<=b)
  const inFar=i=>Object.values(R.far).some(([a,b])=>i>=a&&i<=b)
  const covered=i=>inBore(i)||inFar(i)
  // Junction mouth on Meridian: where the Spur's deck meets the south edge.
  let mouth=null
  if(road.junction){const i=R.at(...road.junction.at);mouth=[i-12,i+12]}
  const inMouth=i=>mouth&&i>=mouth[0]&&i<=mouth[1]
  // The Spur's first metres lie on Meridian's carriageway: start its deck at Meridian's edge.
  const startAt=road.id==='spur'?SPUR_EDGE:0
  const ribbon=(i,j,o0,o1,h,col,win,nrm=up)=>Q(at(P,i,o0,h),at(P,j,o0,h),at(P,j,o1,h),at(P,i,o1,h),col,nrm,win)
  // a ribbon with per-end offsets (for widening decks)
  const ribbon2=(i,j,a0,a1,b0,b1,h,col,win,nrm=up)=>Q(at(P,i,a0,h),at(P,j,b0,h),at(P,j,b1,h),at(P,i,a1,h),col,nrm,win)
  const wall=(i,j,oi,oj,h0,h1,col,side,win)=>Q(at(P,i,oi,h0),at(P,j,oj,h0),at(P,j,oj,h1),at(P,i,oi,h1),col,[P[i].r[0]*side,0,P[i].r[2]*side],win)
  // Segment cuts: 4 m on straight, even stretches, 2 m on curves, tapers and at every change
  // (bore and mouth ends), so the batch stays light without faceting the curves.
  const must=new Set([...R.bores.flat(),...Object.values(R.far).flat(),...(mouth??[])])
  const cuts=[startAt]
  for(let i=startAt;i<n;){
   const a=P[i],b=P[Math.min(n,i+4)]
   const even=a.t[0]*b.t[0]+a.t[2]*b.t[2]>.9995&&Math.abs(a.hl-b.hl)+Math.abs(a.hr-b.hr)<.01&&Math.abs(a.t[1]-b.t[1])<.002
   let j=Math.min(n,i+(even?4:2))
   for(let k=i+1;k<j;k++)if(must.has(k)){j=k;break}
   cuts.push(j);i=j
  }
  for(let ci=0;ci<cuts.length-1;ci++){
   const i=cuts[ci],j=cuts[ci+1],qi=P[i],qj=P[j],step=j-i
   const lanes=Math.min(qi.lanes,qj.lanes),lanesMax=Math.max(qi.lanes,qj.lanes)
   const bore=covered(i)&&covered(j),far=inFar(i)&&inFar(j)
   // carriageway: one quad per lane (pane.y runs across the lane, for the wheel tracks)
   for(let k=0;k<lanesMax;k++)for(const s of[-1,1]){
    const a0=s*k*LANE,a1=s*(k+1)*LANE
    if(k<lanes)ribbon(i,j,a0,a1,0,k%2?C.road2:C.road,bore?ASPT:ASPH)
    else{ // a lane that ends: fill to the (tapering) edge
     const wi=(s<0?qi.hl:qi.hr)-.35,wj=(s<0?qj.hl:qj.hr)-.35
     ribbon2(i,j,a0,s*Math.max(k*LANE,wi),a0,s*Math.max(k*LANE,wj),0,C.road2,bore?ASPT:ASPH)
    }
   }
   // the edge strips out to the kerb (and the aux lane where the deck is widened)
   for(const s of[-1,1]){
    const wi=s<0?qi.hl:qi.hr,wj=s<0?qj.hl:qj.hr,c0=lanesMax*LANE
    if(wi>c0+.01||wj>c0+.01)ribbon2(i,j,s*c0,s*Math.max(c0,wi),s*c0,s*Math.max(c0,wj),0,C.edge,wi-c0>1||wj-c0>1?ASPH:EDGE)
   }
   // painted lines: double centre line, lane dashes, edge lines, the aux lane's dashed edge
   for(const o of[-.24,.12])ribbon(i,j,o,o+.12,.02,C.line,bore?CONT:0)
   for(const s of[-1,1]){
    const wi=(s<0?qi.hl:qi.hr)-.3,wj=(s<0?qj.hl:qj.hr)-.3,c0=lanesMax*LANE
    ribbon2(i,j,s*wi,s*(wi+.12),s*wj,s*(wj+.12),.02,bore?C.white:C.amber,bore?CONT:0)
   }
   // expansion joints every 36 m: a dark band and a steel finger plate
   if(!bore&&Math.round(qi.s)%36<step){
    ribbon2(i,i,-qi.hl,qi.hr,-qi.hl,qi.hr,.015,C.ink,0)
    Q(at(P,i,-qi.hl,.016),at(P,i,qi.hr,.016),at(P,Math.min(n,i+1),qi.hr,.016),at(P,Math.min(n,i+1),-qi.hl,.016),C.rail,up,CONC)
   }
   for(const s of[-1,1]){
    const wi=s<0?qi.hl:qi.hr,wj=s<0?qj.hl:qj.hr,E=s<0?[wi+WALK+PARA,wj+WALK+PARA]:[wi+WALK+PARA,wj+WALK+PARA]
    const open=!(s>0&&inMouth(i))
    // kerb and drains
    wall(i,j,s*wi,s*wj,0,CURB,C.curb,-s,CONC)
    if(Math.round(qi.s)%12<step&&!bore){const g=at(P,i,s*(wi-.5),.025),f=qi.t,r=qi.r
     Q([g[0]-f[0]*.45-r[0]*.25,g[1],g[2]-f[2]*.45-r[2]*.25],[g[0]+f[0]*.45-r[0]*.25,g[1],g[2]+f[2]*.45-r[2]*.25],
      [g[0]+f[0]*.45+r[0]*.25,g[1],g[2]+f[2]*.45+r[2]*.25],[g[0]-f[0]*.45+r[0]*.25,g[1],g[2]-f[2]*.45+r[2]*.25],C.iron,up,GRATE)}
    if(bore){
     // tunnel safety walk, raised; the lining is drawn per bore below
     ribbon2(i,j,s*wi,s*(wi+WALK),s*wj,s*(wj+WALK),CURB+.12,C.walk,CONT)
     continue
    }
    if(!open)continue
    // footway, the parapet (concrete, bronze cap), a steel guard rail on the road side
    ribbon2(i,j,s*wi,s*(wi+WALK),s*wj,s*(wj+WALK),CURB,C.walk,CONC)
    wall(i,j,s*(wi+WALK),s*(wj+WALK),CURB,1.15,C.para,-s,CONC)
    ribbon2(i,j,s*(wi+WALK),s*E[0],s*(wj+WALK),s*E[1],1.15,C.cap,0)
    wall(i,j,s*E[0],s*E[1],-DECK,1.15,C.fascia,s)
    wall(i,j,s*(wi+.08),s*(wj+.08),.62,.92,C.rail,-s,CONC)
    wall(i,j,s*(E[0]+.03),s*(E[1]+.03),-.55,-.38,C.band,s)
    wall(i,j,s*(E[0]+.04),s*(E[1]+.04),.95,1.03,C.glow,s)
    if(Math.round(qi.s)%8<step){const f=qi.t,r=qi.r,b=at(P,i,s*(wi+.04),0)  // a guard-rail post: two faces
     const p=(a,d,h)=>[b[0]+f[0]*a+r[0]*d*s,b[1]+h,b[2]+f[2]*a+r[2]*d*s]
     Q(p(-.07,-.07,CURB),p(.07,-.07,CURB),p(.07,-.07,.88),p(-.07,-.07,.88),C.post,r.map(v=>-v*s))
     Q(p(-.07,-.07,CURB),p(-.07,.07,CURB),p(-.07,.07,.88),p(-.07,-.07,.88),C.post,f.map(v=>-v))}
   }
   if(!bore){
    ribbon2(i,j,-(qi.hl+WALK+PARA),qi.hr+WALK+PARA,-(qj.hl+WALK+PARA),qj.hr+WALK+PARA,-DECK,C.soffit,0,[0,-1,0])
    const g=Math.min(qi.hl,qi.hr)*.62
    for(const s of[-1,1])wall(i,j,s*g,s*g,-DECK-1.9,-DECK,C.girder,s)
    ribbon(i,j,-g,g,-DECK-1.9,C.soffit,0,[0,-1,0])
   }
   void far
  }
  // Lane dashes (3 m in every 9 m) and the aux lane's dashed edge.
  for(let i=startAt;i<n-3;i+=9){
   const q=P[i],j=i+3,bore=covered(i)
   if(q.lanes>1&&P[j].lanes>1)for(const o of[-LANE,LANE])ribbon(i,j,o-.07,o+.07,.02,C.white,bore?CONT:0)
   const c0=q.lanes*LANE
   if(R.aux&&q.hr-.3>c0+1&&P[j].hr-.3>c0+1)ribbon(i,j,c0-.07,c0+.07,.02,C.white,0)
  }
  // Lamp standards every 27 m on the open road (paired), with pools on the road and soffit lamps.
  for(let s=10;s<L-6;s+=27){
   const i=Math.round(s/L*n);if(covered(i)||covered(Math.min(n,i+8))||covered(Math.max(0,i-8)))continue
   const q=P[i],f=[q.t[0],0,q.t[2]],fl=Math.hypot(f[0],f[2])||1;f[0]/=fl;f[2]/=fl
   for(const sd of[-1,1]){
    if(sd>0&&inMouth(i))continue
    const w=(sd<0?q.hl:q.hr)+WALK+PARA*.5
    const base=at(P,i,sd*w,1.15),r=q.r.map(v=>v*sd)
    block([base[0],base[1]+.35,base[2]],f,r,.32,.35,.32,C.stone2,C.cap)
    block([base[0],base[1]+3.4,base[2]],f,r,.09,2.8,.09,C.iron)
    const arm=at(P,i,sd*(w-1.2),7.4)
    block([(base[0]+arm[0])/2,arm[1]+.12,(base[2]+arm[2])/2],f,r,.06,.06,.62,C.iron)
    block([arm[0],arm[1]-.25,arm[2]],f,r,.24,.36,.24,C.lamp)
    block([arm[0],arm[1]+.17,arm[2]],f,r,.32,.07,.32,C.brass)
    LAMPS.push([arm[0],arm[1]-.25,arm[2],2.4,C.glow,1,arm[1]-.25-q.p[1],q.r[0],q.r[2],Math.max(q.hl,q.hr),sd*(w-1.2)])
    const sl=at(P,i,sd*(w-1.5),-DECK-.15)
    LAMPS.push([sl[0],sl[1],sl[2],1.5,C.glow,.5,0])
   }
  }
  // Overhead sign gantries: lit enamel boards on a steel truss, facing both ways.
  const gantries=road.id==='meridian'?[.28,.58]:road.id==='undercroft'?[.75,.86]:road.id==='belfry'?[.3,.55]:[.6]
  for(const g of gantries){
   const i=Math.round(g*n);if(covered(i)||inMouth(i))continue
   const q=P[i],f=[q.t[0],0,q.t[2]],fl=Math.hypot(f[0],f[2])||1;f[0]/=fl;f[2]/=fl
   const w=Math.max(q.hl,q.hr)+WALK+PARA*.5
   for(const sd of[-1,1]){const b=at(P,i,sd*w,1.15);block([b[0],b[1]+3.7,b[2]],f,q.r,.24,3.7,.24,C.iron)}
   const c=at(P,i,0,8.4)
   block(c,f,q.r,.34,.34,w,C.iron,C.brass)
   const half=Math.max(q.hl,q.hr)
   for(const [o,wd] of[[-half*.5,half*.42],[half*.5,half*.42]]){
    for(const fs of[-1,1]){
     const bc=at(P,i,o,9.8),ff=f.map(v=>v*fs),R=q.r
     block(bc,f,R,.3,1.15,wd+.12,C.enamel,C.brass)
     const off=k=>[bc[0]+ff[0]*(.31+k),bc[1],bc[2]+ff[2]*(.31+k)]
     const S=(a,b,h0,h1,col,k=0,win=0)=>{const o2=off(k);Q([o2[0]+R[0]*a,h0+o2[1],o2[2]+R[2]*a],[o2[0]+R[0]*b,h0+o2[1],o2[2]+R[2]*b],[o2[0]+R[0]*b,h1+o2[1],o2[2]+R[2]*b],[o2[0]+R[0]*a,h1+o2[1],o2[2]+R[2]*a],col,ff,win)}
     S(-wd,wd,-1.05,1.05,C.sign)
     // the destination in blocky capitals: a word of 4-7 letters, a smaller line, an arrow
     const word=4+((i*7+(o>0?3:0)+(fs>0?1:0))%4),lw=(wd*1.5)/word
     for(let k=0;k<word;k++){const x0=-wd+.35+k*lw,h=k%3===1?.62:.7
      S(x0,x0+lw*.62,.12,.12+h*.55,C.signInk,.02);S(x0,x0+lw*.16,.12,.12+h*.8,C.signInk,.025)}
     S(-wd+.35,-wd+.35+wd*.7,-.55,-.35,C.signInk,.02)
     S(wd*.45,wd*.75,-.8,-.15,C.garnet,.02);S(wd*.32,wd*.88,-.35,-.15,C.garnet,.025)
    }
    LAMPS.push([...at(P,i,o,9.8+1.7),1.7,C.glow,.5,0])
   }
  }
  // Deck arches and raking brackets (r5).
  for(const [pa,pb] of road.arch??[]){
   const ia=R.at(...pa),ib=R.at(...pb),s0=P[Math.min(ia,ib)].s,s1=P[Math.max(ia,ib)].s
   const span=s1-s0,depth=Math.min(16,span*.13),m=Math.ceil(span/3),E=edgeOf(road,1)+(road.lanes>1?LANE:0)
   const y=s=>{const k=(s-s0)/span;return -DECK-.3-depth*4*k*(1-k)}
   for(const sd of[-1,1]){
    const o=sd*(E-.6)
    for(let k=0;k<m;k++){
     const a=s0+k*span/m,b=s0+(k+1)*span/m,ja=Math.round(a/L*n),jb=Math.round(b/L*n)
     if(covered(ja)||covered(jb))continue
     const A0=at(P,ja,o-.45,y(a)),B0=at(P,jb,o-.45,y(b)),A1=at(P,ja,o+.45,y(a)),B1=at(P,jb,o+.45,y(b)),h=1.1
     Q(A0,B0,[B0[0],B0[1]-h,B0[2]],[A0[0],A0[1]-h,A0[2]],C.girder,P[ja].r.map(v=>-v))
     Q(A1,B1,[B1[0],B1[1]-h,B1[2]],[A1[0],A1[1]-h,A1[2]],C.girder,P[ja].r)
     Q([A0[0],A0[1]-h,A0[2]],[B0[0],B0[1]-h,B0[2]],[B1[0],B1[1]-h,B1[2]],[A1[0],A1[1]-h,A1[2]],C.soffit,[0,-1,0])
     if(k%2===0&&y(a)<-DECK-1.2){const top=at(P,ja,o,-DECK),bot=at(P,ja,o,y(a)),q=P[ja],f=[q.t[0],0,q.t[2]]
      block([top[0],(top[1]+bot[1])/2,top[2]],f,q.r,.18,(top[1]-bot[1])/2,.3,C.girder)}
    }
   }
  }
  for(const [pa,pb,sd] of road.brackets??[]){
   const ia=R.at(...pa),ib=R.at(...pb)
   for(let i=Math.min(ia,ib);i<=Math.max(ia,ib);i+=12){
    const q=P[i],f=[q.t[0],0,q.t[2]],E=Math.max(q.hl,q.hr)+WALK+PARA
    const top=at(P,i,sd*(E-.4),-DECK),foot=at(P,i,sd*(E+7.5),-DECK-9),len=Math.hypot(foot[0]-top[0],foot[1]-top[1],foot[2]-top[2])
    const d=[(foot[0]-top[0])/len,(foot[1]-top[1])/len,(foot[2]-top[2])/len],w=.28
    const p=(o,k)=>[top[0]+d[0]*len*k+f[0]*w*o,top[1]+d[1]*len*k,top[2]+d[2]*len*k+f[2]*w*o]
    Q(p(-1,0),p(1,0),p(1,1),p(-1,1),C.girder,[q.r[0]*-sd,.6,q.r[2]*-sd])
    Q(p(-1,0),p(1,0),p(1,1),p(-1,1),C.girder,[q.r[0]*sd,-.6,q.r[2]*sd])
    block(at(P,i,sd*(E+3.6),-DECK-.4),f,q.r,.25,.4,3.6,C.girder)
   }
  }
  // ── Tunnels: lining, ribs, lamps, fans, signs, bays, and a portal at each mouth.
  const tunnels=[...R.bores.map(b=>[...b,false]),...Object.entries(R.far).map(([e,b])=>[...b,e])]
  for(const [i0,i1,farEnd] of tunnels){
   const lanesT=Math.max(P[i0].lanes,P[i1].lanes),bw=farEnd?null:BORES.find(b=>b.road===road&&b.i0===i0)
   const sec=lanesT>1?{w:10.6,wall:7.6,crown:12.2}:{w:7.3,wall:7.2,crown:11.2}
   const W=sec.w,HW=sec.wall,CR=sec.crown
   // vault: from (W, HW) to (0, CR), 7 facets
   const vault=[];for(let k=0;k<=7;k++){const a=k/7*Math.PI/2;vault.push([W*Math.cos(a),HW+(CR-HW)*Math.sin(a)])}
   const a0=farEnd==='a'?i0:i0,b0=farEnd==='b'?i1:i1
   const step=4
   for(let i=a0;i<b0;i+=step){
    const j=Math.min(b0,i+step)
    for(const s of[-1,1]){
     // walls: a dark dado, cream tile above, the lamp cove at the top
     wall(i,j,s*W,s*W,0,1.3,C.dado,-s,TILE)
     wall(i,j,s*W,s*W,1.3,HW-.7,C.tile,-s,TILE)
     wall(i,j,s*W,s*W,HW-.7,HW,C.rib,-s,CONT)
     // vault facets
     for(let k=0;k<7;k++){const [x0,y0]=vault[k],[x1,y1]=vault[k+1]
      Q(at(P,i,s*x0,y0),at(P,j,s*x0,y0),at(P,j,s*x1,y1),at(P,i,s*x1,y1),C.vault,[-P[i].r[0]*s*(y1-y0),-(x1-x0),-P[i].r[2]*s*(y1-y0)],CONT)}
    }
    // ribs every 12 m: a band around the section, proud of the lining
    if(Math.round(P[i].s)%12<step){
     const ii=i,jj=Math.min(b0,i+1)
     for(const s of[-1,1]){
      wall(ii,jj,s*(W-.3),s*(W-.3),0,HW,C.rib,-s,CONT)
      for(let k=0;k<7;k++){const [x0,y0]=vault[k],[x1,y1]=vault[k+1],g=.3
       Q(at(P,ii,s*(x0-g*Math.cos(k/7*Math.PI/2)),y0-g*Math.sin(k/7*Math.PI/2)),at(P,jj,s*(x0-g*Math.cos(k/7*Math.PI/2)),y0-g*Math.sin(k/7*Math.PI/2)),
        at(P,jj,s*(x1-g*Math.cos((k+1)/7*Math.PI/2)),y1-g*Math.sin((k+1)/7*Math.PI/2)),at(P,ii,s*(x1-g*Math.cos((k+1)/7*Math.PI/2)),y1-g*Math.sin((k+1)/7*Math.PI/2)),C.rib,[0,-1,0],CONT)}
     }
    }
   }
   // lamp rows: sodium luminaires in the cove on both walls, every 6 m
   for(let i=a0+2;i<b0-1;i+=6){
    const q=P[i],f=[q.t[0],0,q.t[2]]
    for(const s of[-1,1]){
     const c=at(P,i,s*(W-.35),HW-.35)
     block(c,f,q.r,1.1,.14,.2,C.lamp,C.rib)
     LAMPS.push([c[0],c[1]-.1,c[2],1.4,C.sodium,.85,c[1]-.1-q.p[1],q.r[0],q.r[2],W-.2,s*(W-.35)])
    }
   }
   if(farEnd){
    // the closed end: a dark wall where the far tunnel turns away out of sight
    const e=farEnd==='a'?i0:i1
    for(const s of[-1,1])Q(at(P,e,0,0),at(P,e,s*W,0),at(P,e,s*W,CR),at(P,e,0,CR),C.ink,P[e].t.map(v=>v*(farEnd==='a'?1:-1)))
   }
   // jet fans in pairs every 45 m, hung in the vault above the 9 m envelope
   if(!farEnd)for(let i=i0+16;i<i1-10;i+=45){
    const q=P[i],f=[q.t[0],q.t[1],q.t[2]]
    for(const s of[-1,1]){
     const c=at(P,i,s*3.2,CR-1.3),a=[c[0]-f[0]*2.1,c[1]-f[1]*2.1,c[2]-f[2]*2.1],b=[c[0]+f[0]*2.1,c[1]+f[1]*2.1,c[2]+f[2]*2.1]
     prism(a,b,.62,C.fan,10,C.ink)
     block([c[0],c[1]+.85,c[2]],[f[0],0,f[2]],q.r,.12,.3,.12,C.iron)
    }
   }
   // lane-control signals (lit green arrows) every 60 m and SOS niches with a lamp
   if(!farEnd)for(let i=i0+8;i<i1-4;i+=30){
    const q=P[i],f=[q.t[0],0,q.t[2]],k=Math.round((i-i0)/30)
    if(k%2===0){
     for(const o of[-LANE/2-.18,LANE/2+.18]){const c=at(P,i,o,10.1);block(c,f,q.r,.08,.42,.42,C.ink)
      LAMPS.push([c[0]+f[0]*.1,c[1],c[2]+f[2]*.1,.38,0x4dff8a,.65,0]);LAMPS.push([c[0]-f[0]*.1,c[1],c[2]-f[2]*.1,.38,0x4dff8a,.65,0])}
    }else{
     const s=k%4===1?1:-1,c=at(P,i,s*(W-.05),2.4)
     block(c,f,q.r,.7,1.1,.12,C.ink)
     const sg=at(P,i,s*(W-.1),3.9);block(sg,f,q.r,.55,.28,.05,C.sos);LAMPS.push([sg[0],sg[1],sg[2],.7,0x3fe08a,.5,0])
     LAMPS.push([c[0],c[1]+.4,c[2],.45,0xff9a3a,.7,0])
    }
   }
   // portals at the open mouths
   const mouths=farEnd==='a'?[[i1,1]]:farEnd==='b'?[[i0,0]]:[[i0,0],[i1,1]]
   for(const [im,endIn] of mouths)portal(P,im,endIn,W,CR,road,bw)
  }
  // The T3 interchange bays: a recess in the wall with a lit sign and a dark ramp going down.
  for(const [r,i,dir] of BAYS)if(r===road){
   const q=P[i],f=[q.t[0]*dir,0,q.t[2]*dir],s=dir,W=7.3,rr=q.r.map(v=>v*s)
   const c=at(P,i,s*(W+2.2),4)
   block(c,f,rr,7,4.2,.15,C.ink)
   const sg=at(P,i,s*(W-.1),7.6);block(sg,f,rr,3.2,.45,.08,C.sign,C.sign,true)
   block([sg[0]+rr[0]*-.05,sg[1],sg[2]+rr[2]*-.05],f,rr,2.4,.12,.08,C.signInk)
   LAMPS.push([sg[0]-rr[0]*.3,sg[1]+.7,sg[2]-rr[2]*.3,1.2,C.lamp,.7,0])
  }
 }
 // ── Portal: a stepped Deco surround proud of the tower face, a hood over the mouth (the light
 // baffle), a lit name board, chevrons and flanking lamps. endIn 0: the road enters the bore at
 // sample i going forward; 1: it leaves.
 function portal(P,i,endIn,W,CR,road,b){
  const q=P[i],t=endIn?[q.t[0],0,q.t[2]]:[-q.t[0],0,-q.t[2]],tl=Math.hypot(t[0],t[2]);t[0]/=tl;t[2]/=tl
  // out: from the face out along the road
  const out=t,r=[-out[2],0,out[0]],c=q.p
  const F=(o,h,d)=>[c[0]+r[0]*o+out[0]*d,c[1]+h,c[2]+r[2]*o+out[2]*d]
  const face=(o0,o1,h0,h1,d,col,win)=>Q(F(o0,h0,d),F(o1,h0,d),F(o1,h1,d),F(o0,h1,d),col,out,win)
  const side=(o,h0,h1,d0,d1,col,s)=>Q(F(o,h0,d0),F(o,h0,d1),F(o,h1,d1),F(o,h1,d0),col,r.map(v=>v*s),CONC)
  const vault=[];for(let k=0;k<=7;k++){const a=k/7*Math.PI/2;vault.push([W*Math.cos(a),W>8?7.6:7.2,CR])}
  // the hood: the lining continues 4.5 m out of the face, with a heavy lip
  const HW=W>8?7.6:7.2,D=HOOD
  for(const s of[-1,1]){
   side(s*W,-DECK,HW,0,D,C.rib,-s)
   side(s*(W+.9),-DECK-.6,HW+.6,-.2,D,C.stone,s)
   Q(F(s*W,-DECK,D),F(s*(W+.9),-DECK-.6,D),F(s*(W+.9),HW+.6,D),F(s*W,HW,D),C.stone2,out,CONC)
   for(let k=0;k<7;k++){const a0=k/7*Math.PI/2,a1=(k+1)/7*Math.PI/2
    const p0=[W*Math.cos(a0),HW+(CR-HW)*Math.sin(a0)],p1=[W*Math.cos(a1),HW+(CR-HW)*Math.sin(a1)]
    const g0=[(W+.9)*Math.cos(a0),HW+.6+(CR+.9-HW-.6)*Math.sin(a0)],g1=[(W+.9)*Math.cos(a1),HW+.6+(CR+.9-HW-.6)*Math.sin(a1)]
    Q(F(s*p0[0],p0[1],0),F(s*p1[0],p1[1],0),F(s*p1[0],p1[1],D),F(s*p0[0],p0[1],D),C.vault,[0,-1,0],CONC)
    Q(F(s*g0[0],g0[1],-.2),F(s*g1[0],g1[1],-.2),F(s*g1[0],g1[1],D),F(s*g0[0],g0[1],D),C.stone,[0,1,0],CONC)
    Q(F(s*p0[0],p0[1],D),F(s*p1[0],p1[1],D),F(s*g1[0],g1[1],D),F(s*g0[0],g0[1],D),C.stone2,out,CONC)
   }
   // louvres in the hood soffit (light baffle)
   for(let d=.6;d<D;d+=.7)Q(F(s*(W-.2),HW+.1,d),F(s*(W-.2),HW+.1,d+.18),F(0,CR-.15,d+.18),F(0,CR-.15,d),C.iron,[0,-1,0])
  }
  // the stepped surround on the face: three arched rings of voussoirs, each stepping proud of
  // the last, on jambs; a keystone; Deco pylons either side carrying the lamps
  const arch=(w,h)=>{const o=[];for(let k=0;k<=9;k++){const a=k/9*Math.PI/2;o.push([w*Math.cos(a),HW+(h-HW)*Math.sin(a)])}return o}
  for(const [k,col] of[[0,C.stone],[1,C.stone2],[2,C.stone]]){
   const wi=W+.9+k*1.1,wo=wi+1.1,hi=CR+.9+k*1.1,ho=hi+1.1,d=.25+k*.3
   const A=arch(wi,hi),B=arch(wo,ho)
   for(const sd of[-1,1]){
    for(let m=0;m<9;m++){
     Q(F(sd*A[m][0],A[m][1],d),F(sd*B[m][0],B[m][1],d),F(sd*B[m+1][0],B[m+1][1],d),F(sd*A[m+1][0],A[m+1][1],d),m%2?col:C.stone2,out,CONC)
     Q(F(sd*B[m][0],B[m][1],d-.3),F(sd*B[m+1][0],B[m+1][1],d-.3),F(sd*B[m+1][0],B[m+1][1],d),F(sd*B[m][0],B[m][1],d),col,[sd*(B[m][0]-B[m+1][0])*0+r[0]*sd*Math.cos(m/9*Math.PI/2),Math.sin((m+.5)/9*Math.PI/2),r[2]*sd*Math.cos(m/9*Math.PI/2)])
    }
    face(sd*wi,sd*wo,-DECK-1,HW,d,col,CONC)
    side(sd*wo,-DECK-1,HW,d-.3,d,col,sd)
   }
  }
  // keystone and the panel over the arch
  face(-1.1,1.1,CR+3.5,CR+5.4,1.25,C.brass)
  face(-W-4.2,W+4.2,CR+5.4,CR+6.6,.45,C.stone2,CONC)
  // pylons
  for(const sd of[-1,1]){
   const x0=sd*(W+4.3),x1=sd*(W+6.6)
   face(Math.min(x0,x1),Math.max(x0,x1),-DECK-1,CR+7.8,.75,C.stone,CONC)
   side(x1,-DECK-1,CR+7.8,-.2,.75,C.stone,sd);side(x0,HW+2,CR+7.8,-.2,.75,C.stone,-sd)
   face(Math.min(x0,x1)+.35,Math.max(x0,x1)-.35,CR+5,CR+7.4,.8,C.brass)
   face(Math.min(x0,x1)+.6,Math.max(x0,x1)-.6,CR+5.3,CR+7.1,.82,C.stone2)
  }
  // lit name board on the hood lip, bronze chevrons and flanking lamps
  const nb=F(0,CR+2.2,D+.35)
  face(-W*.62,W*.62,CR+1.75,CR+2.75,D+.3,C.sign,true)
  // the tunnel's name in blocky capitals
  const word=5+(Math.round(Math.abs(c[0]*3+c[2]))%4),lw=W*1.1/word
  for(let k=0;k<word;k++){const x0=-W*.55+k*lw;face(x0+lw*.15,x0+lw*.85,CR+1.95,CR+2.55,D+.32,C.signInk)}
  LAMPS.push([nb[0],nb[1]+.9,nb[2],1.8,C.glow,.6,0])
  for(const sd of[-1,1]){
   const lp=F(sd*(W+5.45),5.2,1.25)
   face(sd*(W+5.45)-.35,sd*(W+5.45)+.35,4.5,5.9,1.15,C.lamp)
   LAMPS.push([lp[0],lp[1],lp[2],2.2,C.glow,.95,0])
  }
  void b;void road
 }

 // ── The Foundry Spiral's mast and arms: a fluted drum from the floor up the core, with a radial
 // cantilever under every lap every 30°, and a crown lamp.
 const U=ROADS.find(r=>r.spiral),S=U.spiral
 {
  // The drum hangs from the top lap and stops under the lowest one in a stepped bronze finial,
  // so the floor below stays the stockyard's (r7-labour: coal heap, jib and belts).
  const c=[S.c[0],0,S.c[1]],bot=S.bottom-9,topY=S.top+4
  prism([c[0],bot,c[2]],[c[0],topY,c[2]],6.5,C.stone,16,C.cap)
  for(let y=bot+8;y<topY;y+=24)prism([c[0],y,c[2]],[c[0],y+1.2,c[2]],7.1,C.brass,16)
  prism([c[0],bot-2.2,c[2]],[c[0],bot,c[2]],4.6,C.brass,16,C.brass)
  prism([c[0],bot-4.6,c[2]],[c[0],bot-2.2,c[2]],2.4,C.stone2,12,C.brass)
  prism([c[0],bot-6.5,c[2]],[c[0],bot-4.6,c[2]],.8,C.brass,8,C.lamp)
  LAMPS.push([c[0],bot-6.8,c[2],1.6,C.glow,.8,0])
  const R=roadPath(U)
  for(let i=0;i<R.n;i+=3){
   const q=R.P[i],dx=q.p[0]-c[0],dz=q.p[2]-c[2],rr=Math.hypot(dx,dz)
   if(Math.abs(rr-S.r)>2||q.p[1]>S.top-1||q.p[1]<S.bottom+1)continue
   const ang=Math.atan2(dz,dx),k=Math.round(ang/(Math.PI/6))
   if(Math.abs(ang-k*Math.PI/6)>.03)continue
   const ux=dx/rr,uz=dz/rr,y=q.p[1]-DECK-.8
   const a=[c[0]+ux*6.5,y-3,c[2]+uz*6.5],b=[c[0]+ux*(S.r-2),y,c[2]+uz*(S.r-2)]
   block([(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2],[ux,0,uz],[-uz,0,ux],(S.r-8.5)/2,1.1,.45,C.girder)
  }
  const cl=[c[0],topY+3,c[2]]
  prism([c[0],topY,c[2]],[c[0],topY+2.5,c[2]],2.2,C.brass,12,C.lamp)
  LAMPS.push([cl[0],cl[1],cl[2],3.2,C.glow,1,0])
 }

 // ── The Well Junction's signals: a pole at each corner of the mouth with a head facing each
 // approach (Meridian eastbound and westbound, the Spur), and stop lines.
 {
  const M=ROADS[0],R=roadPath(M),i=R.at(...M.junction.at),q=R.P[i],f=[q.t[0],0,q.t[2]]
  const head=(p,face,stage)=>{
   const fl=Math.hypot(face[0],face[2]),fx=face[0]/fl,fz=face[2]/fl,rr=[-fz,0,fx]
   block([p[0],p[1]-4.2,p[2]],[fx,0,fz],rr,.09,4.2,.09,C.iron)
   block(p,[fx,0,fz],rr,.22,.75,.22,C.ink)
   SIGNALS.push([p[0]+fx*.24,p[1],p[2]+fz*.24,fx,fz,stage])
  }
  const S0=at(R.P,i-14,q.hr+.6,5.4),S1=at(R.P,i+14,q.hr+.6,5.4),N0=at(R.P,i+12,-(q.hl+.6),5.4)
  head(S0,[-f[0],0,-f[2]],'A')     // eastbound traffic sees this one, west of the mouth
  head(N0,[f[0],0,f[2]],'A')       // westbound
  head(S1,[q.r[0],0,q.r[2]],'B')   // the Spur's traffic (coming north)
  head([N0[0]+f[0]*3,N0[1],N0[2]+f[2]*3],[f[0],0,f[2]],'L')   // westbound left-turn arrow
  // stop lines across Meridian's lanes and the Spur
  const line=(ii,o0,o1)=>Q(at(R.P,ii,o0,.025),at(R.P,ii+1,o0,.025),at(R.P,ii+1,o1,.025),at(R.P,ii,o1,.025),C.white,up,0)
  line(i-15,.2,q.hr-.3);line(i+14,-(q.hl-.3),-.2)
  const SP=roadPath(ROADS[3]),e=SPUR_EDGE+5;Q(at(SP.P,e,-3.4,.025),at(SP.P,e+1,-3.4,.025),at(SP.P,e+1,-.2,.025),at(SP.P,e,-.2,.025),C.white,up,0)
 }

 // ── Customs post on the West Alley: a canopy over the road on Deco piers, a booth on each lane
 // line, a lit board, and barrier arms (raised).
 {
  const M=ROADS[0],R=roadPath(M)
  for(const p of M.customs){
   const i=R.at(...p),q=R.P[i],f=[q.t[0],0,q.t[2]],w=Math.max(q.hl,q.hr)+WALK+PARA
   for(const o of[-LANE*2-.2,-LANE,0,LANE,LANE*2+.2]){
    const b=at(R.P,i,o,1.45)
    block(b,f,q.r,2.4,1.3,o===0?.6:.42,C.booth,C.cap,o===0?false:true)
    block([b[0],b[1]+1.45,b[2]],f,q.r,2.6,.12,o===0?.7:.55,C.brass)
    if(o!==0)LAMPS.push([b[0],b[1]+1.9,b[2],.6,0xffb050,.8,0])
   }
   for(const sd of[-1,1]){const b=at(R.P,i,sd*(w-.2),3.8);block(b,f,q.r,.6,3.8,.6,C.stone2,C.cap)}
   const cn=at(R.P,i,0,7.9)
   block(cn,f,q.r,4,.45,w+.4,C.canopy,C.cap)
   for(let k=-3;k<=3;k++){const l=at(R.P,i,k*2.6,7.35);LAMPS.push([l[0],l[1],l[2],1.1,0xfff0d0,.75,7.35,q.r[0],q.r[2],q.hl,k*2.6])
    block(l,f,q.r,.5,.06,.5,C.lamp)}
   const bd=at(R.P,i,0,9)
   for(const fs of[-1,1]){const off=[bd[0]+f[0]*fs*4.05,bd[1],bd[2]+f[2]*fs*4.05];block(off,f,q.r,.04,.55,w*.55,C.sign,C.sign,true)
    for(let k=0;k<8;k++){const o2=-w*.45+k*w*.12;const pp=[off[0]+f[0]*fs*.03+q.r[0]*o2,off[1],off[2]+f[2]*fs*.03+q.r[2]*o2];block(pp,f,q.r,.02,.3,w*.04,C.signInk)}}
  }
 }
}

// ── Cars ─────────────────────────────────────────────────────────────────────────────────────
// Local frame: +x forward, +y up, +z right; the car stands on y=0.
// kind: 0 sedan/cab body, 1 cab-only, 2 coach, 3 van, 4 every car. role: 0 fixed tint, 1 body
// paint, 2 body paint darkened (fenders, skirts). hub: wheel centre and radius (w>0) for spinning.
const SEDAN=0,CAB=1,COACH=2,VAN=3
function carGeometry(){
 const pos=[],tint=[],pane=[],role=[],kind=[],hub=[]
 const rgb=c=>[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255]
 let K=0,H=[0,0,0,0]
 function quad(a,b,c,d,col,rl=0,win=0){
  const id=win===true?1+Math.abs(Math.sin(a[0]*4.79+a[1]*1.57+a[2]*.31)):+win||0
  for(const v of[a,b,c,a,c,d]){pos.push(...v);tint.push(...rgb(col));role.push(rl);kind.push(K);hub.push(...H)}
  pane.push(0,0,id,1,0,id,1,1,id,0,0,id,1,1,id,0,1,id)
 }
 const mirror=p=>[p[0],p[1],-p[2]]
 function box(x,y,z,w,h,d,col,rl=0,win=0){
  const X=[x-w/2,x+w/2],Y=[y-h/2,y+h/2],Z=[z-d/2,z+d/2]
  quad([X[1],Y[0],Z[0]],[X[1],Y[0],Z[1]],[X[1],Y[1],Z[1]],[X[1],Y[1],Z[0]],col,rl,win)
  quad([X[0],Y[0],Z[1]],[X[0],Y[0],Z[0]],[X[0],Y[1],Z[0]],[X[0],Y[1],Z[1]],col,rl,win)
  quad([X[0],Y[1],Z[0]],[X[1],Y[1],Z[0]],[X[1],Y[1],Z[1]],[X[0],Y[1],Z[1]],col,rl)
  quad([X[0],Y[0],Z[1]],[X[1],Y[0],Z[1]],[X[1],Y[0],Z[0]],[X[0],Y[0],Z[0]],col,rl)
  quad([X[0],Y[0],Z[1]],[X[1],Y[0],Z[1]],[X[1],Y[1],Z[1]],[X[0],Y[1],Z[1]],col,rl,win)
  quad([X[1],Y[0],Z[0]],[X[0],Y[0],Z[0]],[X[0],Y[1],Z[0]],[X[1],Y[1],Z[0]],col,rl,win)
 }
 // a wheel: tyre disc, a lighter rim ring and two spokes so its turning reads
 function wheel(x,z,r=.36){
  const s=Math.sign(z),n=10;H=[x,r,z,r]
  for(let i=0;i<n;i++){const a=i/n*Math.PI*2,b=(i+1)/n*Math.PI*2
   const p=(t,k)=>[x+r*k*Math.cos(t),r+r*k*Math.sin(t),z+s*.01*(1-k)]
   quad([x,r,z],p(a,1),p(b,1),p(b,1),0x07080a)
   quad(p(a,.62),p(a,.78),p(b,.78),p(b,.62),0x55534d)
   if(i===0||i===5)quad([x,r,z+s*.015],p(a,.62),p(a+.25,.62),p(a+.25,.62),0x8a877d)}
  H=[0,0,0,0]
 }
 // ── streamline sedan: the life.js body stations, four facets a side
 K=0
 const BODY=[[-2.32,.47,.6,.3,0,0],[-2.12,.38,.8,.58,0,0],[-1.7,.33,.96,.75,1.03,.45],[-1.05,.3,1.02,.81,1.41,.58],
  [-.35,.3,1.01,.83,1.55,.64],[.3,.3,.99,.82,1.52,.62],[.8,.3,.98,.78,1.0,.6],[1.45,.32,.95,.62,0,0],[1.98,.36,.88,.47,0,0],[2.2,.4,.82,.38,0,0],[2.33,.46,.72,.26,0,0]]
 const sec=st=>{const[x,yb,be,hw,yr,hr]=st,top=yr?yr:be+.07,ht=yr?hr:hw*.5
  return[[x,yb,hw*.86],[x,(yb+be)/2+.03,hw],[x,be,hw*.97],[x,top,ht],[x,top+(yr?.045:.03),0]]}
 const GLASS=0x2a3442,TRIM=0x9a927c
 for(let i=0;i<BODY.length-1;i++){
  const a=sec(BODY[i]),b=sec(BODY[i+1]),glazed=BODY[i][4]>0&&BODY[i+1][4]>0,screen=glazed&&(i===5||i===2)
  for(const m of[false,true]){
   const A=m?a.map(mirror):a,B=m?b.map(mirror):b,q=(p,r,s,t,c,rl)=>m?quad(r,p,t,s,c,rl):quad(p,r,s,t,c,rl)
   q(A[0],B[0],B[1],A[1],0,2);q(A[1],B[1],B[2],A[2],0,1)
   q(A[2],B[2],B[3],A[3],glazed?GLASS:0,glazed?0:1)
   q(A[3],B[3],B[4],A[4],screen?GLASS:0,screen?0:1)
   if(i>0&&i<BODY.length-2)q([A[2][0],A[2][1]-.03,A[2][2]+(m?-.012:.012)],[B[2][0],B[2][1]-.03,B[2][2]+(m?-.012:.012)],[B[2][0],B[2][1]+.012,B[2][2]+(m?-.012:.012)],[A[2][0],A[2][1]+.012,A[2][2]+(m?-.012:.012)],TRIM)
  }
 }
 {const t=sec(BODY[0]),h=sec(BODY[BODY.length-1])
  for(let k=0;k<4;k++){quad(t[k],mirror(t[k]),mirror(t[k+1]),t[k+1],0,2);quad(mirror(h[k]),h[k],h[k+1],mirror(h[k+1]),0x0d0e11)}}
 for(let k=-2;k<=2;k++)quad([2.36,.45,k*.09-.025],[2.36,.45,k*.09+.025],[2.25,.9,k*.08+.02],[2.25,.9,k*.08-.02],TRIM)
 box(2.45,.42,0,.08,.12,1.5,TRIM);box(-2.4,.42,0,.08,.12,1.45,TRIM)
 for(const z of[-.56,.56]){box(1.92,.82,z,.36,.22,.22,0,1);box(2.08,.82,z,.04,.2,.2,0xfff1c9);box(-2.24,.72,z*.95,.06,.12,.16,0xff2a1a)}
 for(const [wx,len] of[[1.42,1.3],[-1.4,1.45]])for(const s of[-1,1]){
  const z0=.62*s,z1=.93*s,pk=.74
  const pts=[-1,-.6,-.2,.2,.6,1].map(u=>[wx+u*len/2,.3+(pk-.3)*Math.sqrt(Math.max(0,1-u*u*.95))])
  for(let k=0;k<pts.length-1;k++){const[a0,a1]=pts[k],[b0,b1]=pts[k+1]
   const q=(p,r,ss,t,c,rl)=>s>0?quad(p,r,ss,t,c,rl):quad(r,p,t,ss,c,rl)
   q([a0,a1,z0],[b0,b1,z0],[b0,b1,z1],[a0,a1,z1],0,2)
   q([a0,a1,z1],[b0,b1,z1],[b0,Math.max(.2,b1-.32),z1],[a0,Math.max(.2,a1-.32),z1],0,2)}
  wheel(wx,s*.95)
 }
 box(.05,.29,0,1.6,.06,1.74,0,2)
 // ── cab extras: chequer band and roof lamp
 K=1
 for(let k=0;k<14;k++){const x0=-1.55+k*.2,x1=x0+.2,c=k%2?0xc9bf9e:0x0b0c10
  for(const s of[-1,1]){const z=s*.835;quad(s>0?[x0,.84,z]:[x1,.84,z],s>0?[x1,.84,z]:[x0,.84,z],s>0?[x1,.93,z]:[x0,.93,z],s>0?[x0,.93,z]:[x1,.93,z],c)}}
 box(-.25,1.66,0,.3,.14,.46,0xffc468);box(-.25,1.585,0,.36,.04,.52,0x0b0c10)
 // ── motor coach: a long streamlined body with a band of lit windows
 K=2
 {const Lh=5.2,W=1.25,Hb=3.05
  for(const s of[-1,1]){
   const q=(a,b,c,d,col,rl,win)=>s>0?quad(a,b,c,d,col,rl,win):quad(b,a,d,c,col,rl,win)
   const z=s*W
   q([-Lh,.35,z],[Lh-.6,.35,z],[Lh-.6,1.25,z],[-Lh,1.25,z],0,2)
   q([-Lh,1.25,z],[Lh-.6,1.25,z],[Lh-.6,1.42,z],[-Lh,1.42,z],TRIM)
   for(let k=0;k<8;k++){const x0=-Lh+.4+k*1.15,x1=x0+.95
    q([x0,1.5,z],[x1,1.5,z],[x1,2.45,z],[x0,2.45,z],0xe8b46a,0,true)
    q([x0-.2,1.42,z],[x0,1.42,z],[x0,2.55,z],[x0-.2,2.55,z],0,1)}
   q([Lh-.95,1.42,z],[Lh-.6,1.42,z],[Lh-.6,2.55,z],[Lh-.95,2.55,z],0,1)
   q([-Lh,2.55,z],[Lh-.6,2.55,z],[Lh-.8,Hb-.15,z*.92],[-Lh+.3,Hb-.15,z*.92],0,1)
   q([-Lh,1.42,z],[-Lh+.4,1.42,z],[-Lh+.4,2.55,z],[-Lh,2.55,z],0,1)
  }
  quad([-Lh+.3,Hb-.15,W*.92],[Lh-.8,Hb-.15,W*.92],[Lh-.8,Hb-.15,-W*.92],[-Lh+.3,Hb-.15,-W*.92],0,1)
  quad([Lh-.6,.35,-W],[Lh-.6,.35,W],[Lh+.1,1.2,W*.9],[Lh+.1,1.2,-W*.9],0,1)
  quad([Lh+.1,1.2,-W*.9],[Lh+.1,1.2,W*.9],[Lh-.35,2.6,W*.9],[Lh-.35,2.6,-W*.9],GLASS)
  quad([Lh-.35,2.6,-W*.9],[Lh-.35,2.6,W*.9],[Lh-.8,Hb-.15,W*.92],[Lh-.8,Hb-.15,-W*.92],0,1)
  for(const s of[-1,1]){const z=s*W,q=(a,b,c,d,col)=>s>0?quad(a,b,c,d,col):quad(b,a,d,c,col)
   q([Lh-.6,.35,z],[Lh+.1,1.2,z*.9],[Lh-.35,2.6,z*.9],[Lh-.6,2.55,z],0x0d0e11)}
  quad([-Lh,.35,W],[-Lh,.35,-W],[-Lh,2.55,-W],[-Lh,2.55,W],0,1)
  quad([-Lh,2.55,W],[-Lh,2.55,-W],[-Lh+.3,Hb-.15,-W*.92],[-Lh+.3,Hb-.15,W*.92],0,1)
  box(Lh-.2,2.75,0,.08,.28,1.5,0xffd492)
  box(-Lh-.02,.8,0,.04,.14,2.1,0xff2a1a)
  for(const z of[-.95,.95])box(Lh+.05,.75,z,.06,.18,.26,0xfff1c9)
  for(const x of[-3.2,3.3])for(const s of[-1,1])wheel(x,s*(W+.03),.48)
 }
 // ── delivery van: bonnet and cab, tall box body with a sign band
 K=3
 {const W=1.05
  box(2.55,.85,0,1.3,.75,1.7,0,1)
  box(2.95,.8,0,.08,.55,1.2,TRIM)
  box(1.55,1.35,0,.95,1.75,2.0,0,1)
  box(1.99,1.75,0,.04,.6,1.7,GLASS)
  for(const s of[-1,1])box(1.6,1.75,s*1.005,.6,.55,.02,GLASS)
  box(-1.15,1.75,0,4.3,2.6,2.2,0x3e382c)
  for(const s of[-1,1]){box(-1.15,2.05,s*1.105,3.6,.7,.02,0x4a1418);box(-1.15,2.05,s*1.12,2.6,.22,.02,0xa8823f)}
  box(-1.15,.5,0,4.3,.3,2.0,0,2)
  for(const z of[-.7,.7]){box(3.2,.9,z,.05,.2,.2,0xfff1c9);box(-3.31,.75,z,.04,.14,.16,0xff2a1a)}
  for(const x of[2.3,-2.4])for(const s of[-1,1])wheel(x,s*(W+.03),.42)
 }
 // ── every car: the headlamps' wash on the wet road ahead
 K=4
 quad([2.6,.04,-.7],[2.6,.04,.7],[12,.04,2.6],[12,.04,-2.6],0xffd9a0,0,-1.9)
 const g=new T.InstancedBufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.computeVertexNormals()
 g.setAttribute('tint',new T.Float32BufferAttribute(tint,3))
 g.setAttribute('paneId',new T.Float32BufferAttribute(pane,3))
 g.setAttribute('carRole',new T.Float32BufferAttribute(role,1))
 g.setAttribute('carKind',new T.Float32BufferAttribute(kind,1))
 g.setAttribute('carHub',new T.Float32BufferAttribute(hub,4))
 return g
}
// Lamps carried by each model: [x,y,z, radius, colour, intensity, streak m, reflect height, kind]
// kind: 0 head, 1 tail (brightens when braking), 2 marker, 3 indicator left, 4 indicator right
const CAR_LAMPS=[
 [[2.12,.82,-.56,.95,0xffe8bc,1.1,.7,.82,0],[2.12,.82,.56,.95,0xffe8bc,1.1,.7,0,0],[-2.46,.72,-.53,.5,0xff3020,1,1.6,.72,1],[-2.46,.72,.53,.5,0xff3020,1,1.6,0,1],
  [2.2,.62,-.72,.32,0xffa020,1,0,0,3],[2.2,.62,.72,.32,0xffa020,1,0,0,4],[-2.4,.62,-.66,.32,0xffa020,1,0,0,3],[-2.4,.62,.66,.32,0xffa020,1,0,0,4]],
 [[2.12,.82,-.56,.95,0xffe8bc,1.1,.7,.82,0],[2.12,.82,.56,.95,0xffe8bc,1.1,.7,0,0],[-2.46,.72,-.53,.5,0xff3020,1,1.6,.72,1],[-2.46,.72,.53,.5,0xff3020,1,1.6,0,1],[-.25,1.68,0,.55,0xffb860,.8,0,0,2],
  [2.2,.62,-.72,.32,0xffa020,1,0,0,3],[2.2,.62,.72,.32,0xffa020,1,0,0,4],[-2.4,.62,-.66,.32,0xffa020,1,0,0,3],[-2.4,.62,.66,.32,0xffa020,1,0,0,4]],
 [[5.35,.75,-.95,1.05,0xffe8bc,1.15,.8,.75,0],[5.35,.75,.95,1.05,0xffe8bc,1.15,.8,0,0],[-5.32,.8,-.9,.55,0xff3020,1,1.8,.8,1],[-5.32,.8,.9,.55,0xff3020,1,1.8,0,1],
  [4.6,3.0,-1.1,.32,0xffb050,.8,0,0,2],[4.6,3.0,1.1,.32,0xffb050,.8,0,0,2],[-5.1,3.0,0,.32,0xff4020,.8,0,0,2],
  [5.3,.5,-1.15,.36,0xffa020,1,0,0,3],[5.3,.5,1.15,.36,0xffa020,1,0,0,4],[-5.3,1.2,-1.15,.36,0xffa020,1,0,0,3],[-5.3,1.2,1.15,.36,0xffa020,1,0,0,4]],
 [[3.25,.9,-.7,.95,0xffe8bc,1.1,.7,.9,0],[3.25,.9,.7,.95,0xffe8bc,1.1,.7,0,0],[-3.42,.75,-.7,.5,0xff3020,1,1.6,.75,1],[-3.42,.75,.7,.5,0xff3020,1,1.6,0,1],
  [2.0,2.3,-.95,.3,0xffb050,.7,0,0,2],[2.0,2.3,.95,.3,0xffb050,.7,0,0,2],
  [3.2,.6,-.95,.32,0xffa020,1,0,0,3],[3.2,.6,.95,.32,0xffa020,1,0,0,4],[-3.4,.6,-.98,.32,0xffa020,1,0,0,3],[-3.4,.6,.98,.32,0xffa020,1,0,0,4]]
]
const BODY_PAINT={
 [SEDAN]:[0x121317,0x141c2c,0x2e1016,0x1b2a24,0x2a2a2e,0x3a2a1e,0x0f1014,0x26303c,0x4a4236,0x1d1d24],
 [CAB]:[0x561412,0x12332b,0x664512,0x561412,0x664512],
 [COACH]:[0x5a1a20,0x1f3d36,0x2a3346],
 [VAN]:[0x2a3a2e,0x3a1a1c,0x1d2433,0x40382a]
}

// ── Route tables: one row per route; columns are equal steps of route time over its period T.
// table A: position + visible; table B: distance travelled (wheels), indicator (-1 left, +1
// right), braking (0..1), speed.
const SAMPLES=4096
function routeTables(routes){
 const A=new Float32Array(SAMPLES*routes.length*4),B=new Float32Array(SAMPLES*routes.length*4)
 routes.forEach((r,row)=>{
  const N=r.TM.length
  // distance and indicator along the timeline
  const dist=new Float64Array(N),ind=new Float32Array(N)
  for(let i=1;i<N;i++)dist[i]=dist[i-1]+(r.V[i]&&r.V[i-1]?Math.hypot(r.X[i]-r.X[i-1],r.Y[i]-r.Y[i-1],r.Z[i]-r.Z[i-1]):0)
  // indicators: from 4 s before a non-lane piece (turn, lane change, bay) until its end
  for(let i=1;i<N;i++){
   const tr=r.TR[i];if(tr<0)continue
   const t=network().tracks[tr];if(t.kind==='lane')continue
   // which way it turns: the sign of the heading change over the connector
   const a=Math.max(0,i-1),dx=r.X[i]-r.X[a],dz=r.Z[i]-r.Z[a]
   const j=Math.min(N-1,i+6),ex=r.X[j]-r.X[i],ez=r.Z[j]-r.Z[i]
   const turn=dx*ez-dz*ex
   void turn
  }
  // per connector: one sign from its whole sweep
  let i=0
  while(i<N){
   const tr=r.TR[i],t=tr>=0?network().tracks[tr]:null
   if(!t||t.kind==='lane'){i++;continue}
   let j=i;while(j<N&&r.TR[j]===tr)j++
   const d0=[r.X[Math.min(i+1,j-1)]-r.X[i],r.Z[Math.min(i+1,j-1)]-r.Z[i]],d1=[r.X[j-1]-r.X[Math.max(i,j-2)],r.Z[j-1]-r.Z[Math.max(i,j-2)]]
   // lateral shift for lane changes (no heading change): compare the end offset with the start heading
   const ox=r.X[j-1]-r.X[i],oz=r.Z[j-1]-r.Z[i],h0=Math.hypot(...d0)||1
   const cross=(d0[0]*oz-d0[1]*ox)/h0,side=cross>0?1:-1   // +z right of +x heading: x·z' - z·x' > 0 → right
   void d1
   const tStart=r.TM[i]-4
   for(let k=i;k>=0&&r.TM[k]>=tStart;k--)ind[k]=side
   for(let k=i;k<j;k++)ind[k]=side
   i=j
  }
  // sample by time
  let k=0
  for(let s=0;s<SAMPLES;s++){
   const t=s/SAMPLES*r.T
   while(k<N-2&&r.TM[k+1]<=t)k++
   let a=k,b=k+1,f
   if(t>=r.TM[N-1]){a=N-1;b=0;f=0}   // the pad: hidden at the last point
   else f=Math.min(1,Math.max(0,(t-r.TM[a])/((r.TM[b]-r.TM[a])||1)))
   const vis=(t>=r.TM[N-1])?0:Math.min(r.V[a],r.V[b])
   const o=(row*SAMPLES+s)*4
   A[o]=r.X[a]+(r.X[b]-r.X[a])*f;A[o+1]=r.Y[a]+(r.Y[b]-r.Y[a])*f;A[o+2]=r.Z[a]+(r.Z[b]-r.Z[a])*f;A[o+3]=vis
   const sp=r.SP[a]+(r.SP[b]-r.SP[a])*f
   // braking: speed falling ahead
   const ah=Math.min(N-1,a+3),dv=(r.SP[ah]-r.SP[a])/Math.max(.1,r.TM[ah]-r.TM[a])
   B[o]=(dist[a]+(dist[b]-dist[a])*f)%4096;B[o+1]=ind[a];B[o+2]=Math.min(1,Math.max(0,-dv-.25)/.9);B[o+3]=sp
  }
 })
 const mk=d=>{const t=new T.DataTexture(d,SAMPLES,routes.length,T.RGBAFormat,T.FloatType);t.minFilter=t.magFilter=T.NearestFilter;t.generateMipmaps=false;t.needsUpdate=true;return t}
 return [mk(A),mk(B)]
}

// GLSL shared by the cars and the lights: a point and a heading on a route at clock t.
const laneGLSL=`
uniform sampler2D roadTable,roadInfo;
uniform float clock;
vec4 roadAt(float row,float ph){
 float u=fract(ph)*${SAMPLES}.,i=floor(u);
 vec4 a=texelFetch(roadTable,ivec2(int(i),int(row)),0);
 vec4 b=texelFetch(roadTable,ivec2(int(mod(i+1.,${SAMPLES}.)),int(row)),0);
 vec4 r=mix(a,b,u-i);r.w=min(a.w,b.w);return r;
}
vec4 roadInfoAt(float row,float ph){
 float u=fract(ph)*${SAMPLES}.,i=floor(u);
 vec4 a=texelFetch(roadInfo,ivec2(int(i),int(row)),0);
 vec4 b=texelFetch(roadInfo,ivec2(int(mod(i+1.,${SAMPLES}.)),int(row)),0);
 vec4 r=mix(a,b,u-i);r.x=b.x<a.x?a.x:r.x;r.y=a.y;return r;
}
// frame: centre (w: visible), forward, up, right
void roadFrame(vec4 lane,out vec4 c,out vec3 f,out vec3 up,out vec3 rt){
 float ph=fract(lane.y+clock*lane.z);
 c=roadAt(lane.x,ph);
 float dp=max(1.5/${SAMPLES}.,.4*lane.z);
 vec3 d=roadAt(lane.x,ph+dp).xyz-roadAt(lane.x,ph-dp).xyz;
 f=length(d)>1e-3?normalize(d):vec3(1.,0.,0.);
 rt=normalize(cross(f,vec3(0.,1.,0.)));
 up=cross(rt,f);
}`

export function roadTraffic(scene,u){
 const {routes,cars:fleet}=network()
 const [table,info]=routeTables(routes)
 // Object.create, not a copy: the light grids join u after the roads are built (r6-light).
 const uni=Object.create(u);uni.roadTable={value:table};uni.roadInfo={value:info};uni.roadSignal={value:SIGNAL.C}
 if(!uni.clock)uni.clock={value:0}
 const group=new T.Group();group.name='roads-traffic'
 let seed=4417
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const cars=fleet.map(c=>{const r=routes[c.route],p=BODY_PAINT[c.type];return{row:c.route,phase:-c.t0/r.T,rate:1/r.T,type:c.type,body:p[Math.floor(rnd()*p.length)]}})
 // ── cars: one instanced mesh
 const geo=carGeometry()
 const laneA=new Float32Array(cars.length*4),bodyA=new Float32Array(cars.length*3)
 cars.forEach((c,i)=>{laneA.set([c.row,c.phase,c.rate,c.type],i*4);bodyA.set([(c.body>>16&255)/255,(c.body>>8&255)/255,(c.body&255)/255],i*3)})
 geo.setAttribute('carLane',new T.InstancedBufferAttribute(laneA,4))
 geo.setAttribute('carBody',new T.InstancedBufferAttribute(bodyA,3))
 geo.instanceCount=cars.length
 const mat=paint(uni,false,'BUILDING')
 const anchor='vec4 pos=modelMatrix*vec4(assetP,1.);'
 if(mat.vertexShader.includes(anchor)){
  mat.vertexShader=mat.vertexShader
   .replace('void main(){',laneGLSL+`
 attribute vec4 carLane,carHub;attribute vec3 carBody;attribute float carRole,carKind;
 void main(){
   vec4 carC;vec3 carF,carU,carR;roadFrame(carLane,carC,carF,carU,carR);
   mat3 carM=mat3(carF,carU,carR);
   float carT=carLane.w;
   float carShow=carKind>3.5?1.:carKind<.5?step(carT,1.5):1.-step(.5,abs(carKind-carT));
   carShow*=step(.5,carC.w);
   vec3 carP=position;vec3 carN=normal;
   if(carHub.w>0.){
    // spin the wheel about its axle by the distance travelled
    float ang=-roadInfoAt(carLane.x,fract(carLane.y+clock*carLane.z)).x/carHub.w;
    vec2 d=carP.xy-carHub.xy;float cs=cos(ang),sn=sin(ang);
    carP.xy=carHub.xy+vec2(d.x*cs-d.y*sn,d.x*sn+d.y*cs);
    carN.xy=vec2(carN.x*cs-carN.y*sn,carN.x*sn+carN.y*cs);
   }`)
   .replace('hue=tint;','hue=carRole>.5?carBody*(carRole>1.5?.6:1.):tint;')
   .replace('assetP=position;','assetP=carP;')
   .replace(anchor,`vec4 pos=vec4(carC.xyz+carM*assetP,1.);`)
   .replace('worldN=mat3(modelMatrix)*normal;','worldN=carM*carN;')
   .replace(/gl_Position=projectionMatrix\*viewMatrix\*pos;\s*}$/,'gl_Position=projectionMatrix*viewMatrix*pos;\n   if(carShow<.5)gl_Position=vec4(0.,0.,2.,1.);\n }')
 }
 const body=new T.Mesh(geo,mat);body.frustumCulled=false;body.name='roads-cars'
 group.add(body)
 ink(group)
 // ── lights: one additive instanced quad for every lamp, moving or not
 const src=[],off=[],col=[],ext=[]
 const push=(s,o,c,e)=>{src.push(...s);off.push(...o);col.push(...c);ext.push(...e)}
 const rgb=c=>[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255]
 // lampSrc: x row (-1 static, -2 signal), y phase, z rate, w deck half width / car;
 // lampForm: x streak, y reflection, z reflect height, w lateral / lamp kind
 for(const [x,y,z,r,c,i,h,rx=0,rz=0,E=0,lat=0] of LAMPS){
  push([-1,0,0,0],[x,y,z,r],[...rgb(c),i],[0,0,0,0])
  if(h>0)push([-1,rx,rz,E],[x,y-h,z,r*.75],[...rgb(c),i*.85],[0,1,h,lat])
 }
 // signals: three lamps a head (red top, amber, green), state from the clock
 for(const [x,y,z,fx,fz,stage] of SIGNALS){
  const st=stage==='A'?0:stage==='B'?1:2
  for(let k=0;k<3;k++)push([-2,fx,fz,st],[x,y+.45-k*.45,z,.3],[...rgb([0xff2a1a,0xffb020,0x40ff90][k]),1.3],[k,0,0,0])
 }
 for(const c of cars){
  for(const [x,y,z,r,cc,i,streak,refl,kind] of CAR_LAMPS[c.type]){
   push([c.row,c.phase,c.rate,1],[x,y,z,r],[...rgb(cc),i],[streak,0,kind,0])
   if(refl>0)push([c.row,c.phase,c.rate,1],[x,4.6,0,r*1.1],[...rgb(cc),i*.8],[0,1,refl,z])
  }
 }
 const lg=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
 lg.setAttribute('lampSrc',new T.InstancedBufferAttribute(new Float32Array(src),4))
 lg.setAttribute('lampAt',new T.InstancedBufferAttribute(new Float32Array(off),4))
 lg.setAttribute('lampTint',new T.InstancedBufferAttribute(new Float32Array(col),4))
 lg.setAttribute('lampForm',new T.InstancedBufferAttribute(new Float32Array(ext),4))
 lg.instanceCount=src.length/4
 const A=SIGNAL.A,B=SIGNAL.B
 const lights=new T.Mesh(lg,new T.ShaderMaterial({uniforms:uni,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:laneGLSL+`
 uniform float roadSignal;
 attribute vec4 lampSrc,lampAt,lampTint,lampForm;
 varying vec2 q;varying vec4 tint;varying vec3 wp;varying float refl;
 // signal state: 0 red, 1 amber, 2 green for stage 0 (Meridian), 1 (Spur), 2 (left arrow)
 float sigState(float st){
  float t=mod(clock,roadSignal);
  vec2 g=st<.5?vec2(${A[0]}.,${A[1]}.):vec2(${B[0]}.,${B[1]}.);
  if(t>=g.x&&t<g.y)return 2.;
  if(t>=g.y&&t<g.y+3.)return 1.;
  return 0.;
 }
 void main(){
  vec3 c=lampAt.xyz,f=vec3(1.,0.,0.),up=vec3(0.,1.,0.),side=vec3(lampSrc.y,0.,lampSrc.z);float vis=1.,deck=lampSrc.w;
  q=position.xy;tint=lampTint;refl=lampForm.y;
  if(lampSrc.x<-1.5){
   // a signal lamp: lit only in its state, a dim lens otherwise; faces its approach
   float on=step(abs(sigState(lampSrc.w)-(2.-lampForm.x)),.5);
   tint.a*=mix(.06,1.,on);
   f=vec3(lampSrc.y,0.,lampSrc.z);
   vec3 toEye=normalize(cameraPosition-c);tint.a*=smoothstep(-.2,.5,dot(toEye,f));
   side=vec3(0.);
  }else if(lampSrc.x>-.5){
   vec4 cc;vec3 rt;roadFrame(lampSrc,cc,f,up,rt);vis=cc.w;side=rt;
   vec4 inf=roadInfoAt(lampSrc.x,fract(lampSrc.y+clock*lampSrc.z));
   float kind=lampForm.z;
   if(refl<.5){
    if(kind>.5&&kind<1.5)tint.a*=1.+1.6*inf.z;                       // brake lamps
    if(kind>2.5){                                                    // indicators
     float want=kind<3.5?-1.:1.;
     tint.a*=step(.5,inf.y*want)*step(.5,fract(clock*1.6+lampSrc.y*7.));
    }
   }
   if(refl>.5){deck=lampAt.y;c=cc.xyz+f*lampAt.x+rt*lampAt.z;}else c=cc.xyz+f*lampAt.x+up*lampAt.y+rt*lampAt.z;
  }
  if(refl>.5){
   vec3 foot=c+vec3(0.,.05,0.);
   vec3 toEye=cameraPosition-foot;float flat_=max(length(toEye.xz),.5);
   vec2 h=toEye.xz/flat_;float rise=toEye.y/flat_;
   float len=min(lampForm.z*mix(4.5,1.5,clamp(rise*1.4,0.,1.)),14.);
   float lr=dot(vec3(h.x,0.,h.y),side),room=lr>.001?(deck-.6-lampForm.w)/lr:lr<-.001?(-deck+.6-lampForm.w)/lr:1e3;
   len=min(len,max(room,0.));
   vec3 along=vec3(h.x,0.,h.y),across=vec3(-h.y,0.,h.x);
   vec3 p=foot+along*(q.y*.5+.5)*len+across*q.x*lampAt.w*.55;
   wp=p;
   tint.a*=smoothstep(-.05,.25,rise)*(1.-.7*smoothstep(.6,2.5,rise));
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }else{
   vec4 v=viewMatrix*vec4(c,1.);
   float r=lampAt.w,depth=-v.z;
   // never smaller than ~1.5 px, so a lamp still reads from the roofs
   float px=depth*3./(projectionMatrix[1][1]*360.);
   float re=max(r,px);tint.a*=mix(1.,r/re,.4);
   vec2 dir=(mat3(viewMatrix)*f).xy;float dl=length(dir);
   vec2 a=dl>1e-3?dir/dl:vec2(1.,0.),b=vec2(-a.y,a.x);
   float stretch=lampForm.x*dl*.5*(1.+depth/110.);
   v.xy+=a*q.x*(re+stretch)+b*q.y*re;v.z+=r*.15;
   wp=c;
   tint.a*=exp(-max(0.,depth-320.)*.0018);
   gl_Position=projectionMatrix*v;
  }
  if(vis<.5||tint.a<.002)gl_Position=vec4(0.,0.,2.,1.);
 }`,
  fragmentShader:busGLSL+`varying vec2 q;varying vec4 tint;varying vec3 wp;varying float refl;
 void main(){
  float a;
  if(refl>.5){
   float along=q.y*.5+.5;
   float rip=.62+.38*sin(along*31.+wp.x*1.7+wp.z*1.3);
   a=1.7*pow(max(0.,1.-abs(q.x)),2.)*pow(1.-along,1.2)*rip;
  }else{float f=max(0.,1.-length(q));a=f*f*(.4+.6*f);}
  vec4 air=busAir(wp,distance(wp,cameraPosition));
  gl_FragColor=vec4(busLamp(tint.rgb),tint.a*a*(1.-air.a));
 }`}))
 lights.frustumCulled=false;lights.name='roads-lights'
 group.add(lights)
 scene.add(group)
 return {group,cars:cars.length,routes:routes.length,length:ROADS.reduce((s,r)=>s+roadPath(r).L,0)}
}

// ── Carve the bores out of the towers: every painted material (paint.js) except the roads' own
// discards fragments inside a bore box. Only materials whose meshes come near a bore are patched.
const NV=BORES.length
const carveGLSL=`
uniform vec4 roadVoid[${NV*3}];
uniform vec3 roadVoidLo,roadVoidHi;
bool roadCarved(vec3 p){
 if(any(lessThan(p,roadVoidLo))||any(greaterThan(p,roadVoidHi)))return false;
 for(int i=0;i<${NV};i++){
  vec4 a=roadVoid[i*3],b=roadVoid[i*3+1],e=roadVoid[i*3+2];
  vec3 d=p-a.xyz;float s=d.x*b.x+d.z*b.y,l=d.z*b.x-d.x*b.y,y=d.y-a.w*s;
  if(abs(s)<b.z&&abs(l)<b.w&&y>e.x&&y<e.y)return true;
 }
 return false;
}
`
export function carveTowers(scene,u){
 const V=[],lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9]
 for(const b of BORES){
  V.push(new T.Vector4(b.c[0],b.c[1],b.c[2],b.slope),new T.Vector4(b.dir[0],b.dir[1],b.hl,b.hw),new T.Vector4(b.lo,b.hi,0,0))
  const ex=Math.abs(b.dir[0])*b.hl+Math.abs(b.dir[1])*b.hw,ez=Math.abs(b.dir[1])*b.hl+Math.abs(b.dir[0])*b.hw
  const ys=[b.c[1]+b.lo-Math.abs(b.slope)*b.hl,b.c[1]+b.hi+Math.abs(b.slope)*b.hl]
  lo[0]=Math.min(lo[0],b.c[0]-ex);hi[0]=Math.max(hi[0],b.c[0]+ex)
  lo[1]=Math.min(lo[1],ys[0]);hi[1]=Math.max(hi[1],ys[1])
  lo[2]=Math.min(lo[2],b.c[2]-ez);hi[2]=Math.max(hi[2],b.c[2]+ez)
 }
 const U={roadVoid:{value:V},roadVoidLo:{value:new T.Vector3(...lo)},roadVoidHi:{value:new T.Vector3(...hi)}}
 Object.assign(u,U)
 const box=new T.Box3(),boreBoxes=BORES.map(b=>{const ex=Math.abs(b.dir[0])*b.hl+Math.abs(b.dir[1])*b.hw,ez=Math.abs(b.dir[1])*b.hl+Math.abs(b.dir[0])*b.hw
  return new T.Box3(new T.Vector3(b.c[0]-ex,b.c[1]+b.lo-Math.abs(b.slope)*b.hl,b.c[2]-ez),new T.Vector3(b.c[0]+ex,b.c[1]+b.hi+Math.abs(b.slope)*b.hl,b.c[2]+ez))})
 scene.updateMatrixWorld(true)
 let n=0
 scene.traverse(o=>{
  if(!o.isMesh||o.userData.roads)return
  const m=o.material;if(!m?.isShaderMaterial||m.userData.roadCarve||m.defines?.ROADS)return
  const fs=String(m.fragmentShader);if(!fs.includes('#define BUS_PAINT')||!fs.includes('void main(){'))return
  if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
  if(o.isInstancedMesh){if(!o.boundingBox)o.computeBoundingBox();box.copy(o.boundingBox).applyMatrix4(o.matrixWorld)}
  else box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)
  if(!boreBoxes.some(b=>b.intersectsBox(box)))return
  m.fragmentShader=fs.replace('#define BUS_PAINT 1\n','#define BUS_PAINT 1\n'+carveGLSL).replace('void main(){','void main(){\n  #ifndef CUT_BY_DEPTH\n  if(roadCarved(world))discard;\n  #endif') // CUT_BY_DEPTH: src/depth-pass.js
  for(const k in U)if(m.uniforms&&!(k in m.uniforms))m.uniforms[k]=U[k]
  m.userData.roadCarve=true;m.needsUpdate=true;n++
 })
 return n
}
