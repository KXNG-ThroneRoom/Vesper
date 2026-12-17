// r7-train: the District Loop, an elevated railway that closes the old straight viaduct into a ring
// round the whole district (alignment in railway-path.js, timetable and articulation in
// railway-train.js).
//
// What is built here, in the old viaduct's Deco language but on a narrower single-track deck:
//   - viaduct deck, parapets with brass rails and lamp standards, ballast, sleepers and canted rails
//   - tall stepped piers down to whatever roof or street stands below (feet baked by
//     tools/rail-piers.mjs into railway-piers.js), with haunched girders and pier sconces
//   - the Retort Bridge: a gilt through-truss over the refinery on the north leg
//   - two lit tunnel portals where the line bores through the West Tower
//   - two stations: Ironside on the east edge and Long Street · Shift Halt over the Undercity's
//     tram halt, with a lattice lift down to the halt and a stair to the Belfry causeway walk
//   - home signals before each station, and tapered junctions onto the old deck's two ends
//
// Three draw calls (oriented boxes, painted quads, halos), added before the bake, the shadow capture
// and collision, so the deck, piers and portals are solid and the lamps light the city. The tunnel
// is painted on the West Tower's faces only: the tower's collision is unchanged (notes/r7-train.md).
import * as T from 'three'
import {paint,halo} from './paint.js'
import {LOOP,STATIONS,TUNNEL} from './railway-path.js'
import {UNITS,unitOf,trainAt,placeUnits,TRAIN_LENGTH} from './railway-train.js'
import {PIER_FOOT} from './railway-piers.js'

const L=LOOP.length
const GOLD=0xb88c3c,GOLDB=0xe2b65a,GOLDD=0x6b5224,BRONZE=0x2c231a,COOL=0x4f6a96,WARM=0x9a6428
const lerp=(a,b,t)=>a+(b-a)*t,clamp=(v,a,b)=>v<a?a:v>b?b:v
function mix(c1,c2,t){t=clamp(t,0,1)
 return (Math.round(lerp(c1>>16&255,c2>>16&255,t))<<16)|(Math.round(lerp(c1>>8&255,c2>>8&255,t))<<8)|Math.round(lerp(c1&255,c2&255,t))}
const rnd=n=>{const s=Math.sin(n*127.1+311.7)*43758.5453;return s-Math.floor(s)}

// ── where things go (pure; the pier tool and the clearance tool read these) ────────────────────
const OLD_E=240,OLD_W=L-240                       // the old straight carries s in [OLD_W, L) ∪ [0, OLD_E]
const isOld=s=>{const w=LOOP.wrap(s);return w<=OLD_E||w>=OLD_W}
const inTunnel=(s,pad=0)=>{const w=LOOP.wrap(s);return w>TUNNEL.from-pad&&w<TUNNEL.to+pad}
export const BRIDGE={id:'retort',from:LOOP.sOf(334,-438),to:LOOP.sOf(212,-437)}   // north leg, over the refinery
BRIDGE.panels=10
const inBridge=(s,pad=0)=>{const w=LOOP.wrap(s);return w>BRIDGE.from-pad&&w<BRIDGE.to+pad}
const stationAt=s=>{const w=LOOP.wrap(s);return STATIONS.find(st=>w>=st.from&&w<=st.to)}
// Pier sites every 44 m off the old deck, none inside the tunnel or under the truss span; the
// truss stands on two great piers at its ends.
// Keep-outs where a pier may not land: the Shift Halt's glass roof, the Belfry causeway walk, and
// the open sky column at x -200 that the dive check (test/dive.mjs) falls down to the floor.
const KEEP_OUT=[[-33,8,-448,-410],[38,54,-470,-385],[-210,-190,-460,-400]]
const blocked=s=>{const q=LOOP.at(s);return KEEP_OUT.some(([x0,x1,z0,z1])=>q[0]>x0&&q[0]<x1&&q[2]>z0&&q[2]<z1)}
export const PIER_SITES=[]
for(let s=OLD_E+14;s<OLD_W-10;s+=44){
 if(inTunnel(s,10)||inBridge(s,20))continue
 let t=s;for(let d=2;blocked(t)&&d<=40;d+=2)t=blocked(s+d)?s-d:s+d
 if(!blocked(t))PIER_SITES.push(t)
}
PIER_SITES.push(BRIDGE.from-3,BRIDGE.to+3)
PIER_SITES.sort((a,b)=>a-b)
// Feet: the first solid under each site (baked); a site with no bake reaches the floor.
const footOf=s=>PIER_FOOT[Math.round(s)]??-322
// [x, z, radius, y0, y1] columns for tools/rail-clear.mjs
export const PIERS=PIER_SITES.map(s=>{const q=LOOP.at(s);const f=footOf(s);return [q[0],q[2],5,f,q[1]-6]}).filter(p=>p[4]-p[3]>10)
// The Long Street lift: a lattice shaft from the platform's west end down to the Shift Halt.
export const HALT_LIFT={x:-28,z:-428,y0:-322.6}
PIERS.push([HALT_LIFT.x,HALT_LIFT.z,2.3,HALT_LIFT.y0,-24])   // the lift shaft, for the clearance tool

// ── builder: oriented boxes, quads and lights, each tagged with its s for the shader ───────────
function kit(){
 const box=[],boxRail=[],col=[],pos=[],tint=[],qRail=[],lights=[]
 const q=new Float64Array(9)
 // frame at s: P (rail centre), F forward (with grade), R right (horizontal), U up; optional roll
 function frame(s,roll=0,pitch=true){
  LOOP.at(s,q)
  const g=pitch?q[7]:0,fl=Math.hypot(1,g)
  const F=[q[3]/fl,g/fl,q[4]/fl],R=[-q[4],0,q[3]]
  let U=[R[1]*F[2]-R[2]*F[1],R[2]*F[0]-R[0]*F[2],R[0]*F[1]-R[1]*F[0]]
  let Rr=R
  if(roll){const c=Math.cos(roll),sn=Math.sin(roll);const U2=U.map((u,i)=>u*c+R[i]*sn);Rr=R.map((r,i)=>r*c-U[i]*sn);U=U2}
  return {P:[q[0],q[1],q[2]],F,R:Rr,U,k:q[8],y:q[1],bank:q[6],dx:q[3],dz:q[4]}
 }
 // box centred at s, lateral lat (right +), from h0 to h1 above the rail top, length len, width w
 function obox(s,lat,h0,h1,len,w,c,opt={}){
  const f=frame(s,opt.roll??0,opt.pitch??true)
  const le=len*(1+f.k*lat)+(opt.overlap??.02)
  const hc=(h0+h1)/2
  const C=[0,1,2].map(i=>f.P[i]+f.R[i]*lat+f.U[i]*hc)
  if(opt.dy)C[1]+=opt.dy
  push([f.F,f.U,f.R],[le,h1-h0,w],C,c,s,f)
 }
 function push(axes,size,C,c,s,f){
  const [X,Y,Z]=axes
  box.push(X[0]*size[0],X[1]*size[0],X[2]*size[0],Y[0]*size[1],Y[1]*size[1],Y[2]*size[1],Z[0]*size[2],Z[1]*size[2],Z[2]*size[2],C[0],C[1],C[2])
  col.push(c)
  boxRail.push(s,f?f.y:C[1],f?f.dx:1,f?f.dz:0)
 }
 // free box: centre C, axes (unit X, Y, Z) and size; s tags it for the shader's lamp pools
 function free(C,X,Y,Z,size,c,s){LOOP.at(s,q);push([X,Y,Z],size,C,c,s,{y:q[1],dx:q[3],dz:q[4]})}
 // beam from A to B, w wide (across, along `side`), d deep (up)
 function beam(A,B,w,d,c,s,side){
  const X=[B[0]-A[0],B[1]-A[1],B[2]-A[2]],l=Math.hypot(...X);X[0]/=l;X[1]/=l;X[2]/=l
  let Z=side;const dz=Z[0]*X[0]+Z[1]*X[1]+Z[2]*X[2];Z=[Z[0]-X[0]*dz,Z[1]-X[1]*dz,Z[2]-X[2]*dz];const zl=Math.hypot(...Z);Z=Z.map(v=>v/zl)
  const Y=[Z[1]*X[2]-Z[2]*X[1],Z[2]*X[0]-Z[0]*X[2],Z[0]*X[1]-Z[1]*X[0]]
  free([(A[0]+B[0])/2,(A[1]+B[1])/2,(A[2]+B[2])/2],X,Y,Z,[l,d,w],c,s)
 }
 // point at s, lateral lat, height h above the rail top (no roll)
 function pt(s,lat,h){LOOP.at(s,q);return [q[0]-q[4]*lat,q[1]+h,q[2]+q[3]*lat,s,q[1]]}
 function quad(a,b,c2,d,color){
  for(const v of[a,b,c2,a,c2,d]){pos.push(v[0],v[1],v[2]);tint.push((color>>16&255)/255,(color>>8&255)/255,(color&255)/255);qRail.push(v[3]??0,v[4]??v[1],0,0)}
 }
 // vertical quad along the track at lateral lat between s0 and s1, from h0 to h1
 const side=(s0,s1,lat,h0,h1,c)=>quad(pt(s0,lat,h0),pt(s1,lat,h0),pt(s1,lat,h1),pt(s0,lat,h1),c)
 const flat=(s0,s1,l0,l1,h,c)=>quad(pt(s0,l0,h),pt(s1,l0,h),pt(s1,l1,h),pt(s0,l1,h),c)
 const glow=(x,y,z,r,c,i=1)=>lights.push(x,y,z,r,c,i)
 return {box,boxRail,col,pos,tint,qRail,lights,frame,obox,free,beam,pt,quad,side,flat,glow}
}

// ── the model ──────────────────────────────────────────────────────────────────────────────────
function model(K){
 const {obox,side,flat,glow,pt,quad,beam,free,frame}=K
 const lampAt=s=>{const m=((LOOP.wrap(s)-24)%48+48)%48;return Math.min(m,48-m)}
 // deck: 4 m bays on curves and changes, 8 m on the long straights (fewer boxes to build and collide)
 const plain=x=>Math.abs(LOOP.at(x)[8])<1/900&&!inTunnel(x,1)
 const same=(a,b)=>stationAt(a)===stationAt(b)&&inBridge(a)===inBridge(b)
 for(let s0=OLD_E,SEG=4;s0<OLD_W;s0+=SEG){
  SEG=s0>OLD_E+12&&s0+8<OLD_W-12&&plain(s0)&&plain(s0+4)&&plain(s0+8)&&same(s0,s0+8)?8:4
  const s=s0+SEG/2
  if(inTunnel(s,-1))continue
  const st=stationAt(s),ps=st?.side??0
  const taper=Math.min(1,Math.max(0,1-(s0-OLD_E)/12),Math.max(0,1-(OLD_W-s0-SEG)/12))  // widen onto the old deck
  const hw=6.2+5.2*taper*taper
  // girder, slab lip, gold string course and soffit flange
  obox(s,0,-6,-1.2,SEG,hw*2,0x12141b)
  obox(s,0,-2.6,-1.3,SEG,hw*2+.6,0x1b1e29)
  obox(s,0,-3.0,-2.7,SEG,hw*2+.3,GOLDD)
  obox(s,0,-6,-5.4,SEG,hw*2+.15,0x1a1d27)
  for(const sd of[-1,1]){
   obox(s,sd*(hw+.34),-1.55,-1.35,SEG,.07,0x5a78a8)                          // cool reveal under the lip
   if(!inBridge(s))for(let x=s0+1.5;x<s0+SEG;x+=4)obox(x,sd*(hw+.12),-4.15,-3.05,1.6,.5,0x171a23)  // dentils
  }
  if(ps){obox(s,ps*7.7,-4.2,-1.2,SEG,3.2,0x141720);obox(s,ps*9.3,-4.4,-3.9,SEG,.3,GOLDD)}  // platform girder
  // track bed, walkways, curbs
  obox(s,0,-1.2,-.72,SEG,6.8,0x1a191b)
  for(const sd of[-1,1]){
   obox(s,sd*3.65,-1.2,-.4,SEG,.5,0x2b2d36)
   if(sd!==ps){
    obox(s,sd*4.55,-1.2,-.6,SEG,1.3,0x1f2128)
    obox(s,sd*4.6,-.65,-.55,SEG,.18,0x7a5c28)
    // parapet plinth and coping, top rail; plain over the truss (its chords are the parapet)
    if(!inBridge(s)){
     obox(s,sd*5.9,-1.2,.6,SEG,1.4,0x191c25)
     obox(s,sd*5.9,.6,.72,SEG,1.6,0x2a2e3a)
     obox(s,sd*5.95,.9,1.1,SEG,.3,BRONZE)
     obox(s,sd*5.95,3.15,3.45,SEG,.5,0x4a3a22)
     obox(s,sd*5.95,3.45,3.5,SEG,.2,0x9a7a3a)
    }
   }
  }
  // canted rails, check rails and sleepers
  {const roll=-frame(s).bank,d=lampAt(s),t=Math.exp(-d*d/90*(SEG/4))
   for(const sd of[-1,1]){
    obox(s,sd*1.75,-.5,-.06,SEG,.3,0x23262e,{roll})
    obox(s,sd*1.75,-.06,0,SEG,.2,mix(0x8698b4,0xf0c078,t),{roll})
    obox(s,sd*1.2,-.5,-.16,SEG,.18,0x33261f,{roll})
   }
  }
  for(let r0=s0;r0<s0+SEG;r0+=4){const rs=r0+2,roll=-frame(rs).bank
   for(let k=0;k<2;k++){const x=r0+.6+k*2;obox(x,0,-.72,-.5,.8,5,rnd(x)>.86?0x33261d:0x2b2019,{roll})}
   // inlays on the walkways
   for(const sd of[-1,1])if(sd!==ps&&!inBridge(rs)){
    const cm=r0+2
    quad(pt(cm-1.2,sd*4.2,-.56),pt(cm,sd*5.0,-.56),pt(cm+1.2,sd*4.2,-.56),pt(cm,sd*3.95,-.56),0x2f2c29)
   }
  }
 }
 // parapet posts, balusters, lamps (every 8 m; a lamp every 48 m as on the old deck)
 for(let s=OLD_E+8;s<OLD_W-4;s+=8){
  if(inTunnel(s,4))continue
  const st=stationAt(s)
  for(const sd of[-1,1]){
   if(st&&sd===st.side)continue
   if(inBridge(s,2))continue
   const isLamp=lampAt(s)<.01
   obox(s,sd*5.95,.6,3.6,1.4,1.4,0x1d202a,{pitch:false})
   obox(s,sd*5.95,3.6,3.9,1.8,1.8,0x2a2e3a,{pitch:false})
   if(isLamp)lamp(s,sd)
   else obox(s,sd*5.95,3.9,4.3,.7,.7,GOLD,{pitch:false})
   for(const o of[1.6,3.2,4.8,6.4])if(!inTunnel(s+o,2))side(s+o-.07,s+o+.07,sd*5.95,1.1,3.15,0x2e2619)
   const cm=s+4
   quad(pt(cm-.75,sd*5.97,2.12),pt(cm,sd*5.97,3.1),pt(cm+.75,sd*5.97,2.12),pt(cm,sd*5.97,1.14),0x7a5c28)
  }
 }
 function lamp(s,sd){
  const lat=sd*5.95,o={pitch:false}
  obox(s,lat,3.9,4.7,.9,.9,0x33281b,o);obox(s,lat,4.7,4.84,1.12,1.12,GOLD,o)
  obox(s,lat,4.84,10.2,.34,.34,0x2a2119,o);obox(s,lat,7.4,7.55,.5,.5,GOLDD,o)
  obox(s,lat,10.2,10.57,1,1,GOLD,o);obox(s,lat,10.57,12.1,.8,.8,0xffd58a,o)
  obox(s,lat,12.1,12.3,1.24,1.24,0x33281b,o);obox(s,lat,12.3,12.7,.6,.6,GOLDD,o);obox(s,lat,12.7,13.5,.12,.12,GOLD,o)
  const p=pt(s,lat,11.3);glow(p[0],p[1],p[2],4.5,0xffb65c,.55)
  for(const [a,b,c] of[[-7,7,0x33261a],[-4,4,0x4f3a1e]])quad(pt(s+a,sd*5.2,-.5),pt(s+b,sd*5.2,-.5),pt(s+b*.5,sd*3.95,-.5),pt(s+a*.5,sd*3.95,-.5),c)
 }
 // ── piers ──
 for(const s of PIER_SITES){
  const f=frame(s,0,false),top=f.y,foot=footOf(s)
  if(top-6-foot<10)continue
  const big=Math.abs(s-BRIDGE.from+3)<1||Math.abs(s-BRIDGE.to-3)<1,K=big?1.35:1
  const P=(h)=>f.y+h, rel=y=>y-top
  // cap (hammerhead) and haunches
  obox(s,0,-9,-6,5.4*K,15.4,0x1b1e29,{pitch:false})
  obox(s,0,-6.2,-5.8,5.8*K,15.8,GOLD,{pitch:false})
  obox(s,0,-11,-9,4.2*K,12.4,0x151821,{pitch:false})
  for(const sd of[-1,1]){
   const a=pt(s-9,sd*6.22,-6),b=pt(s+9,sd*6.22,-6),c=pt(s+2.6,sd*6.22,-10),d=pt(s-2.6,sd*6.22,-10)
   quad(a,d,c,b,0x10121a)
   quad(pt(s-8,sd*6.26,-6.1),pt(s-2.6,sd*6.26,-9.6),pt(s-2.6,sd*6.26,-9.3),pt(s-8,sd*6.26,-5.85),GOLDD)
   quad(pt(s+8,sd*6.26,-6.1),pt(s+2.6,sd*6.26,-9.6),pt(s+2.6,sd*6.26,-9.3),pt(s+8,sd*6.26,-5.85),GOLDD)
  }
  // stepped shaft: tiers widen at -150 and -250 as on the old viaduct's piers
  const tiers=[[-11,-150,1.6,2.9,0x0e1016],[-150,-250,1.95,3.4,0x0b0d12],[-250,-340,2.3,3.9,0x090a0f]]
  tiers.forEach(([y0,y1,ha,hc,c],ti)=>{
   const a=Math.min(top+y0,top-11),b=Math.max(y1,foot)
   if(a-b<.5)return
   const ha2=ha*K,hc2=hc*K
   obox(s,0,rel(b),rel(a),ha2*2,hc2*2,c,{pitch:false})
   for(const sd of[-1,1])obox(s,sd*(hc2+.06),rel(b),rel(a),.3,.12,mix(sd>0?WARM:COOL,c,ti*.3),{pitch:false})
   if(ti>0&&a>b+3){obox(s,0,rel(a)-.2,rel(a)+2.4,ha2*2+1.2,hc2*2+1.2,mix(c,0x2a2e3a,.5),{pitch:false});obox(s,0,rel(a)+2.4,rel(a)+2.8,ha2*2+1.6,hc2*2+1.6,ti===1?GOLDD:0x3d3018,{pitch:false})}
  })
  obox(s,0,rel(foot),rel(foot)+2.6,5.6*K,9.2*K,0x16181f,{pitch:false})
  // gold flutes and a sconce on both faces, under the cap
  for(const sd of[-1,1]){
   for(const fo of[-.9,0,.9])obox(s+fo*K,sd*(2.9*K+.08),-40,-12,.22,.1,fo?0x9a7632:GOLD,{pitch:false})
   const yS=-17,o={pitch:false},la=sd*(2.9*K+.25)
   obox(s,la,yS-2.4,yS+2.6,2.4,.4,0x2a2016,o);obox(s,la+sd*.35,yS-1.4,yS+1.6,1.6,.5,0xffcf7a,o)
   obox(s,la+sd*.3,yS+1.6,yS+1.9,2.2,.7,GOLD,o)
   const p=pt(s,la+sd*1.6,yS);glow(p[0],p[1],p[2],10,0xffa446,.42)
  }
 }
 // ── the Retort Bridge: a gilt Warren through-truss with verticals, portals at both ends ──
 {
  const {from,to,panels}=BRIDGE,H=13.6,dS=(to-from)/panels
  const up=s=>{const f=frame(s,0,false);return [0,1,0]}
  for(const sd of[-1,1]){
   const lat=sd*6.7
   for(let i=0;i<panels;i++){
    const a=from+i*dS,b=a+dS,m=(a+b)/2
    const A0=pt(a,lat,0),B0=pt(b,lat,0),A1=pt(a,lat,H),B1=pt(b,lat,H),M1=pt(m,lat,H)
    beam(A0,B0,.9,1.4,0x1a1712,m,[0,1,0])                      // bottom chord (on the deck edge)
    beam(A1,B1,1,1.1,0x221d16,m,[0,1,0])                       // top chord
    beam(pt(a,lat,1.4),pt(b,lat,1.4),.2,.25,GOLDD,m,[0,1,0])     // gilt rail
    beam(pt(a,lat,H-.4),pt(b,lat,H-.4),.2,.18,GOLD,m,[0,1,0])
    // diagonals: up from each end to the panel's mid top, and a vertical at each panel point
    beam(A0,M1,.7,.8,0x1d1914,m,[-(B0[2]-A0[2]),0,B0[0]-A0[0]])
    beam(B0,M1,.7,.8,0x1d1914,m,[-(B0[2]-A0[2]),0,B0[0]-A0[0]])
    beam(A0,A1,.6,.7,0x201b15,a,[-(B0[2]-A0[2]),0,B0[0]-A0[0]])
    for(const g of[.33,.66])beam(pt(lerp(a,m,g),lat,.2),pt(lerp(a,m,g),lat,(H-.6)*g+.4),.12,.12,GOLDD,m,[1,0,0])
   }
   const E=pt(to,lat,0),E1=pt(to,lat,H);beam(E,E1,.6,.7,0x201b15,to,[1,0,0])
  }
  // top lateral bracing and Deco portals at both ends
  for(let i=0;i<=panels;i++){const s=from+i*dS,m=s+dS/2
   beam(pt(s,-6.7,H),pt(s,6.7,H),.6,.6,0x221d16,s,[0,1,0])
   if(i<panels){beam(pt(s,-6.7,H),pt(s+dS,6.7,H),.25,.25,0x1a1712,m,[0,1,0]);beam(pt(s,6.7,H),pt(s+dS,-6.7,H),.25,.25,0x1a1712,m,[0,1,0])}}
  for(const [s,dir] of[[from,1],[to,-1]]){
   const o={pitch:false}
   obox(s,0,H-1.2,H+1.4,1.2,14.8,0x1c1f2a,o);obox(s,0,H+1.4,H+1.8,1.5,15.2,GOLD,o)
   for(const sd of[-1,1]){obox(s,sd*6.7,0,H+3.2,1.5,1.5,0x1c1f2a,o);obox(s,sd*6.7,H+3.2,H+3.6,1.8,1.8,GOLD,o)
    const p=pt(s-dir*.9,sd*6.7,H+1.7);glow(p[0],p[1],p[2],5,0xffb65c,.5);obox(s-dir*.8,sd*6.7,H,H+3,.5,.9,0xffd58a,o)}
   // sunburst plaque over the portal
   const c=pt(s-dir*.62,0,H+.2),F=frame(s,0,false)
   for(let k=0;k<9;k++){const ang=Math.PI*(k+.5)/9,r=(k%2?3.2:4.4)
    const tip=[c[0]+F.R[0]*Math.cos(ang)*r,c[1]+Math.sin(ang)*r,c[2]+F.R[2]*Math.cos(ang)*r]
    const w=[F.R[0]*.18,0,F.R[2]*.18]
    quad([c[0]-w[0],c[1],c[2]-w[2],s,F.y],[c[0]+w[0],c[1],c[2]+w[2],s,F.y],[tip[0],tip[1],tip[2],s,F.y],[tip[0],tip[1],tip[2],s,F.y],k%2?GOLD:GOLDB)}
  }
 }
 // ── tunnel portals on the West Tower ──
 for(const [s,face,out] of[[TUNNEL.from,TUNNEL.north,-1],[TUNNEL.to,TUNNEL.south,1]]){
  const f=frame(s,0,false),x=f.P[0],y=f.y,z=face+out*.06
  const bx=(x0,x1,y0,y1,z0,z1,c)=>free([(x0+x1)/2,(y0+y1)/2,(z0+z1)/2],[1,0,0],[0,1,0],[0,0,1],[Math.abs(x1-x0),Math.abs(y1-y0),Math.abs(z1-z0)],c,s)
  const W=5.2,Hs=7.6,Hc=Hs+W                        // opening half width, springing, crown
  // the bore: dark mouth, a cooler inner ring and the ballast running in
  const zq=face+out*1.0                              // proud of the facade's own relief
  const P=(px,py,zz=zq)=>[px,py,zz,s,y]
  quad(P(x-W,y-1.2),P(x+W,y-1.2),P(x+W,y+Hs),P(x-W,y+Hs),0x040405)
  for(let i=0;i<12;i++){const a0=Math.PI*i/12,a1=Math.PI*(i+1)/12
   quad(P(x,y+Hs),P(x+W*Math.cos(a0),y+Hs+W*Math.sin(a0)),P(x+W*Math.cos(a1),y+Hs+W*Math.sin(a1)),P(x,y+Hs),0x040405)
   const r0=W,r1=W+.9,zr=face+out*1.06
   quad(P(x+r0*Math.cos(a0),y+Hs+r0*Math.sin(a0),zr),P(x+r1*Math.cos(a0),y+Hs+r1*Math.sin(a0),zr),P(x+r1*Math.cos(a1),y+Hs+r1*Math.sin(a1),zr),P(x+r0*Math.cos(a1),y+Hs+r0*Math.sin(a1),zr),i%2?0x1b1e29:0x22263a)
   const r2=W+.9,r3=W+1.25
   quad(P(x+r2*Math.cos(a0),y+Hs+r2*Math.sin(a0),zr+out*.05),P(x+r3*Math.cos(a0),y+Hs+r3*Math.sin(a0),zr+out*.05),P(x+r3*Math.cos(a1),y+Hs+r3*Math.sin(a1),zr+out*.05),P(x+r2*Math.cos(a0),y+Hs+r2*Math.sin(a0),zr+out*.05),GOLD)
  }
  // pilasters, stepped attic and keystone
  for(const sd of[-1,1]){
   const xa=x+sd*(W+1.25),xb=x+sd*(W+3.4)
   bx(xa,xb,y-6,y+Hc+1,face,face+out*1.4,0x161922)
   bx(xa+sd*.3,xb-sd*.3,y-6,y+Hc+1,face+out*1.4,face+out*1.55,0x1d2030)
   for(const fx of[.35,.5,.65]){const xx=lerp(xa,xb,fx);bx(xx-.09,xx+.09,y,y+Hs+1,face+out*1.55,face+out*1.65,fx===.5?GOLD:0x9a7632)}
   bx(xa-sd*.2,xb+sd*.2,y+Hc+1,y+Hc+1.5,face,face+out*1.8,GOLD)
   // lantern on each pilaster
   const lx=(xa+xb)/2;bx(lx-.55,lx+.55,y+3.2,y+5.4,face+out*1.65,face+out*2.4,0xffd58a);bx(lx-.75,lx+.75,y+5.4,y+5.7,face+out*1.6,face+out*2.6,GOLD)
   glow(lx,y+4.3,face+out*3,6,0xffb65c,.6)
  }
  bx(x-W-3.4,x+W+3.4,y+Hc+1.5,y+Hc+3.6,face,face+out*1.2,0x1a1d28)
  bx(x-W-2.4,x+W+2.4,y+Hc+3.6,y+Hc+4.0,face,face+out*1.35,GOLDD)
  bx(x-1.2,x+1.2,y+Hs+W-.4,y+Hc+3.2,face,face+out*1.9,0x252936)
  bx(x-.35,x+.35,y+Hs+W,y+Hc+2.8,face+out*1.9,face+out*2.05,GOLDB)
  // a lit name band over the arch
  bx(x-4.2,x+4.2,y+Hc+1.9,y+Hc+3.1,face+out*1.2,face+out*1.32,0xf0c27a)
  glow(x,y+Hc+2.5,face+out*2.2,7,0xffc070,.35)
 }
 // ── stations ──
 for(const st of STATIONS){
  const ps=st.side,a=st.from,b=st.to,mid=(a+b)/2
  const SEG=4
  for(let s0=a;s0<b;s0+=SEG){const s=s0+SEG/2
   obox(s,ps*6.18,-1.2,1.05,SEG,5.25,0x2a2724)                          // platform slab
   obox(s,ps*3.75,.95,1.12,SEG,.4,0xd8c9a0)                             // coping
   obox(s,ps*9.0,1.05,2.2,SEG,.4,0x22252e)                              // back wall
   obox(s,ps*9.0,2.2,2.32,SEG,.55,GOLDD)
   obox(s,ps*8.0,10.8,11.3,SEG,6.4,0x1a1c24)                            // canopy roof
   obox(s,ps*4.75,10.55,10.85,SEG,.3,GOLD)                              // gilt fascia
   obox(s,ps*5.0,10.62,10.72,SEG,.25,0xffd58a)                          // lit strip
   flat(s0,s0+SEG,ps*4.15,ps*4.35,1.13,0xb8922e)                       // safety line
   flat(s0,s0+SEG,ps*4.6,ps*8.7,1.12,(s0/SEG)%2?0x3a3631:0x34302c)      // paving
  }
  let n=0
  for(let s=a+4;s<b-2;s+=9,n++){
   const o={pitch:false}
   obox(s,ps*7.8,1.05,10.8,.5,.5,0x1d1a16,o);obox(s,ps*7.8,1.05,1.6,.9,.9,GOLDD,o);obox(s,ps*7.8,9.9,10.3,.8,.8,GOLD,o)
   obox(s,ps*6.3,10.2,10.8,.3,3.6,0x1d1a16,o)                                         // bracket
   obox(s,ps*6.2,9.1,9.7,.6,.6,0xffe2a8,o)
   const p=pt(s,ps*6.2,9.2);glow(p[0],p[1],p[2],5.5,0xffc878,.5)
   if(n%3===1){obox(s,ps*7.8,6.8,8.2,3.4,.18,0x14161c,o);obox(s,ps*7.68,7.2,7.8,2.8,.1,0xf0c27a,o);obox(s,ps*7.8,8.2,8.32,3.6,.3,GOLD,o)}  // name boards
   if(n%2===0){obox(s+4.5,ps*8.2,1.05,1.55,2.4,.7,0x3a2216,o);obox(s+4.5,ps*8.5,1.55,2.3,2.4,.15,0x3a2216,o)}   // benches
   if(n%3===0)for(let k=0;k<2;k++)figure(s+2+k*1.1+rnd(s+k)*2,ps*(5.6+rnd(s*3+k)*2.2),rnd(s*7+k))
  }
  // clock hanging at mid-platform
  {const o={pitch:false};obox(mid,ps*5.6,8.6,10.8,.12,.12,GOLD,o);obox(mid,ps*5.6,7.4,8.6,1.4,.4,0x1a1712,o);obox(mid,ps*5.6,7.55,8.45,1.1,.45,0xf2e6c4,o)}
  // home signal 70 m before the platform, on the far side
  signal(a-70,-ps)
 }
 function figure(s,lat,r){
  const coat=[0x3a4a66,0x6a2a2a,0x4a4436,0x2f3d33,0x5a4a6a,0x2a2a30][Math.floor(r*6)],o={pitch:false}
  obox(s,lat,1.05,2.0,.6,.5,coat,o);obox(s,lat,2.0,2.45,.36,.36,0xb98558,o)
  if(r>.4){obox(s,lat,2.43,2.5,.52,.52,0x15120f,o);obox(s,lat,2.5,2.68,.34,.34,0x15120f,o)}
 }
 function signal(s,sd){
  const lat=sd*5.95,o={pitch:false}
  obox(s,lat,3.9,4.5,.9,.9,BRONZE,o);obox(s,lat,4.5,15.5,.32,.32,0x24272f,o);obox(s,lat,15.5,15.7,.6,.6,0x33281b,o)
  obox(s,lat-sd*.1,12.4,14.6,1.1,.5,0x15161b,o)
  obox(s,lat-sd*.4,13.7,14.3,.5,.12,0x5affc0,o);obox(s,lat-sd*.4,12.7,13.3,.5,.12,0x4a1010,o)
  const p=pt(s,lat-sd*.7,14);glow(p[0],p[1],p[2],1.6,0x54ffb0,.6)
  const f=frame(s,0,false),A=pt(s,lat,14.6)
  beam(A,[A[0]+f.F[0]*3.2,A[1]+1.6,A[2]+f.F[2]*3.2,s,A[4]],.5,.25,0xa82a22,s,f.R)
 }
 // ── Long Street: the lift down to the Shift Halt, and the stair to the Belfry causeway ──
 {
  const {x,z,y0}=HALT_LIFT,st=STATIONS[1],y1=LOOP.at(st.to)[1]+11
  const yTop=y1,ref=st.to-40
  const bx=(x0,x1,ya,yb,z0,z1,c)=>free([(x0+x1)/2,(ya+yb)/2,(z0+z1)/2],[1,0,0],[0,1,0],[0,0,1],[Math.abs(x1-x0),Math.abs(yb-ya),Math.abs(z1-z0)],c,ref)
  const h=1.6
  for(const [dx,dz] of[[-h,-h],[h,-h],[-h,h],[h,h]])bx(x+dx-.12,x+dx+.12,y0,yTop,z+dz-.12,z+dz+.12,0x2a2420)
  for(let y=y0+6;y<yTop;y+=6){
   bx(x-h,x+h,y,y+.14,z-h-.06,z-h+.06,0x3a3028);bx(x-h,x+h,y,y+.14,z+h-.06,z+h+.06,0x3a3028)
   bx(x-h-.06,x-h+.06,y,y+.14,z-h,z+h,0x3a3028);bx(x+h-.06,x+h+.06,y,y+.14,z-h,z+h,0x3a3028)
   // cross braces as thin quads on each face
   for(const [ax,az,bx2,bz] of[[-h,-h,h,-h],[-h,h,h,h]]){quad([x+ax,y,z+az,ref,y],[x+ax,y+.4,z+az,ref,y],[x+bx2,y+6,z+bz,ref,y],[x+bx2,y+5.6,z+bz,ref,y],0x2a2420)}
  }
  // head-frame with the sheave and a red lamp, the cage parked at the platform, a lit landing
  bx(x-2.2,x+2.2,yTop,yTop+.6,z-2.2,z+2.2,0x1c1f2a);bx(x-.15,x+.15,yTop+.6,yTop+3.4,z-.15,z+.15,GOLD)
  glow(x,yTop+3.6,z,2.2,0xff3a2a,.8)
  const yp=LOOP.at(st.to-60)[1]+1.05
  bx(x-1.3,x+1.3,yp,yp+2.6,z-1.3,z+1.3,0x3a2a1a);bx(x-1.1,x+1.1,yp+.6,yp+2.3,z-1.32,z+1.32,0xf0c27a)
  glow(x,yp+1.6,z,4,0xffc070,.45)
  bx(x-1.4,x+1.4,y0,y0+2.8,z-1.4,z+1.4,0x3a2a1a);bx(x-1.2,x+1.2,y0+.6,y0+2.5,z-1.42,z+1.42,0xf0c27a)    // cage at the foot
  glow(x,y0+1.8,z,4,0xffc070,.5)
  // bridge from the platform's back wall to the shaft
  const pb=pt(LOOP.sOf(x,z),-9.2,1.05)
  bx(Math.min(pb[0],x)-1.2,Math.max(pb[0],x)+1.2,pb[1]-.4,pb[1],Math.min(pb[2],z)-1.2,Math.max(pb[2],z)+1.2,0x2a2724)
 }
 {
  // stair from the platform's back down to the causeway walk at x 46 (walk top y -44)
  const x0=43.4,x1=45.4,za=-423.6,zb=-410,ya=LOOP.at(LOOP.sOf(46,-434))[1]+1.05,yb=-44
  const ref=LOOP.sOf(46,-434),n=Math.round((ya-yb)/.3)
  for(let i=0;i<n;i++){const f=i/n,zz=lerp(za,zb,f),yy=lerp(ya,yb,f)
   free([(x0+x1)/2,yy-.15,zz+.25],[1,0,0],[0,1,0],[0,0,1],[x1-x0,.3,.5],i%2?0x2a2724:0x24211e,ref)}
  for(const xx of[x0-.15,x1+.15]){
   const A=[xx,ya+1.1,za,ref,ya],B=[xx,yb+1.1,zb,ref,yb]
   quad([xx,ya-.8,za,ref,ya],[xx,yb-.8,zb,ref,yb],B,A,0x1d1f27)
   quad([xx,ya+1.05,za,ref,ya],[xx,yb+1.05,zb,ref,yb],[xx,yb+1.2,zb,ref,yb],[xx,ya+1.2,za,ref,ya],GOLD)}
  const p=[44.4,yb+3.2,zb-.5];glow(p[0],p[1],p[2],4,0xffc070,.45)
 }
 // ── the two junctions with the old straight: its parapet ends meet the new one ──
 for(const [s,dir] of[[OLD_E,1],[OLD_W,-1]]){
  for(const sd of[-1,1]){
   const A=pt(s,sd*9.8,-1.2),B=pt(s+dir*12,sd*5.95,-1.2),A1=pt(s,sd*9.8,3.5),B1=pt(s+dir*12,sd*5.95,3.5)
   quad(A,B,B1,A1,0x191c25)
   quad(pt(s,sd*9.8,3.45),pt(s+dir*12,sd*5.95,3.45),pt(s+dir*12,sd*5.95,3.6),pt(s,sd*9.8,3.6),0x9a7a3a)
  }
 }
}

// ── materials: the old viaduct's RAIL paint, with its two track-frame lookups re-pointed ───────
// paint.js's RAIL lamp pools read the old straight's frame (rr = onTrack(world)); here they read
// each surface's own distance along the line and rail height (vRail). lighting.js's headlight read
// the old frame and the old nose; here it reads the engine's own frame (u.railEngine), so the beam
// follows the train all the way round.
function loopPaint(u,boxes){
 const m=paint(u,boxes,'RAIL')
 m.onBeforeCompile=sh=>{
  const swap=(src,a,b)=>{if(!src.includes(a))console.warn('railway: shader patch missed',a.slice(0,40));return src.replace(a,b)}
  let v=swap(sh.vertexShader,'world=pos.xyz;',
   boxes?'world=pos.xyz;vRail=vec2(rail.x+dot(world.xz-mid.xz,rail.zw),rail.y);':'world=pos.xyz;vRail=rail.xy;')
  // these boxes are turned to the track: carry their face normals round with them
  if(boxes){v=swap(v,'assetN=normal;','assetN=normalize(mat3(instanceMatrix)*normal);');v=swap(v,'worldN=mat3(modelMatrix)*normal;','worldN=mat3(modelMatrix)*assetN;')}
  sh.vertexShader='attribute vec4 rail;\nvarying vec2 vRail;\n'+v
  let f='varying vec2 vRail;\nuniform mat4 railEngine;\n'+sh.fragmentShader
  f=swap(f,'vec3 rr=onTrack(world);','vec3 rr=vec3(vRail.x,world.y-vRail.y,0.);')
  f=swap(f,'vec3 r=onTrack(p);','vec3 r=(railEngine*vec4(p,1.)).xyz;')
  f=swap(f,'float along=track.x-nose;','float along=track.x;')
  sh.fragmentShader=f
 }
 m.customProgramCacheKey=()=>'r7-loop-rail'+(boxes?'-boxes':'')
 return m
}

// The old straight gets the same two materials (with its own s and rail height per box and vertex),
// so old and new decks share one program pair: no extra shader compiles at boot, and the headlight
// follows the train onto the straight from the engine's own frame.
function retrofit(track,u){
 const dx=Math.cos(track.rotation.y),dz=-Math.sin(track.rotation.y),y=track.position.y
 track.traverse(o=>{
  if(!o.isMesh||!o.material?.defines?.RAIL)return
  if(o.isInstancedMesh){
   const r=new Float32Array(o.count*4),mm=new T.Matrix4()
   for(let i=0;i<o.count;i++){o.getMatrixAt(i,mm);r.set([mm.elements[12],y,dx,dz],i*4)}
   o.geometry.setAttribute('rail',new T.InstancedBufferAttribute(r,4));o.material=loopPaint(u,true)
  }else{
   const p=o.geometry.getAttribute('position'),r=new Float32Array(p.count*4)
   for(let i=0;i<p.count;i++)r.set([p.getX(i),y,0,0],i*4)
   o.geometry.setAttribute('rail',new T.BufferAttribute(r,4));o.material=loopPaint(u,false)
  }
 })
}

export function railway(scene,u,track){
 if(globalThis.__railBake)return null                // tools/rail-piers.mjs surveys the city without it
 const t0=(globalThis.performance??Date).now()
 u.railEngine??={value:new T.Matrix4().makeTranslation(0,-1e5,0)}
 if(track)retrofit(track,u)
 const K=kit();model(K)
 const group=new T.Group();group.name='railway'
 const n=K.col.length,mesh=new T.InstancedMesh(new T.BoxGeometry(),loopPaint(u,true),n)
 const m=new T.Matrix4(),c=new T.Color()
 for(let i=0;i<n;i++){
  const b=K.box.slice(i*12,i*12+12)
  m.set(b[0],b[3],b[6],b[9], b[1],b[4],b[7],b[10], b[2],b[5],b[8],b[11], 0,0,0,1)
  mesh.setMatrixAt(i,m);c.setHex(K.col[i]);mesh.setColorAt(i,c)
 }
 mesh.geometry.setAttribute('rail',new T.InstancedBufferAttribute(new Float32Array(K.boxRail),4))
 mesh.computeBoundingSphere()
 group.add(mesh)
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(K.pos,3))
 g.computeVertexNormals()
 g.setAttribute('tint',new T.Float32BufferAttribute(K.tint,3))
 g.setAttribute('rail',new T.Float32BufferAttribute(K.qRail,4))
 group.add(new T.Mesh(g,loopPaint(u,false)))
 const lg=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2)),centers=[],tints=[]
 for(let i=0;i<K.lights.length;i+=6){const [x,y,z,r,col,k]=K.lights.slice(i,i+6);centers.push(x,y,z,r);tints.push((col>>16&255)/255,(col>>8&255)/255,(col&255)/255,k)}
 lg.instanceCount=centers.length/4
 lg.setAttribute('centerRadius',new T.InstancedBufferAttribute(new Float32Array(centers),4))
 lg.setAttribute('radiance',new T.InstancedBufferAttribute(new Float32Array(tints),4))
 const lights=new T.Mesh(lg,halo(u));lights.frustumCulled=false
 group.add(lights)
 scene.add(group)
 group.userData.stats={boxes:n,triangles:K.pos.length/9,lights:centers.length/4,ms:(globalThis.performance??Date).now()-t0}
 return group
}

// ── the express: articulated cars, driven by the timetable every frame ─────────────────────────
// Each vertex of the train batch is tagged with its unit (by its x in the straight layout); the
// vertex shaders replace modelMatrix with that unit's matrix, so one batch (3 draw calls, as
// before) bends round the curves. The units' matrices are uniforms, refreshed in
// scene.onBeforeRender from the clock, which also refreshes the engine frame for the loop's
// headlight, u.nose for the old straight's headlight, and the steam plume's emission history.
export const trainState={s:0,v:0,x:0,y:0,z:0,dx:1,dz:0,near:[0,0,0],hidden:0}
export function articulate(express,u){
 u.railCars??={value:new Float32Array(16*UNITS.length)}
 u.railEngine??={value:new T.Matrix4()}
 express.traverse(o=>{
  if(!o.isMesh)return
  o.frustumCulled=false
  const geo=o.geometry,inst=o.isInstancedMesh,halo=!!geo.getAttribute('centerRadius')
  let car
  if(inst){car=new Float32Array(o.count);const mm=new T.Matrix4();for(let i=0;i<o.count;i++){o.getMatrixAt(i,mm);car[i]=unitOf(mm.elements[12])}
   geo.setAttribute('car',new T.InstancedBufferAttribute(car,1))}
  else if(halo){const cr=geo.getAttribute('centerRadius');car=new Float32Array(cr.count);for(let i=0;i<cr.count;i++)car[i]=unitOf(cr.getX(i))
   geo.setAttribute('car',new T.InstancedBufferAttribute(car,1))}
  else{const p=geo.getAttribute('position');car=new Float32Array(p.count)
   for(let i=0;i<p.count;i+=3){const x=(p.getX(i)+p.getX(i+1)+p.getX(i+2))/3,k=unitOf(x);car[i]=car[i+1]=car[i+2]=k}
   geo.setAttribute('car',new T.BufferAttribute(car,1))}
  const mat=o.material
  mat.onBeforeCompile=sh=>{
   sh.vertexShader=`uniform mat4 railCars[${UNITS.length}];\nattribute float car;\nmat4 carMat;\n#define modelMatrix carMat\n#define modelViewMatrix (viewMatrix*carMat)\n`+
    sh.vertexShader.replace(/void main\(\)\s*\{/,m=>m+`carMat=railCars[int(car+.5)];`)
  }
  mat.customProgramCacheKey=()=>'r7-articulated'+(halo?'-halo':inst?'-boxes':'-quads')
 })
}
// Pose the train for scene time t. Returns trainState.
const ts={s:0,v:0},eng=new T.Matrix4()
let lastU=null
export function poseTrain(u,t){
 lastU=u
 trainAt(t,ts)
 const M=u.railCars.value
 placeUnits(ts.s,M,trainState)
 trainState.s=ts.s;trainState.v=ts.v
 // the engine's frame for the loop's headlight: origin at the nose, x ahead, y up, z right
 eng.fromArray(M,0)
 u.railEngine.value.copy(eng).invert()
 // the old straight's own headlight reads its local x; off the straight, park it far away
 const d=LOOP.delta(ts.s,0)
 if(u.nose)u.nose.value=Math.abs(d)<560?d:1e4
 // tunnel: how much of the train is inside the West Tower
 const sn=LOOP.wrap(ts.s),inside=Math.max(0,Math.min(sn,TUNNEL.to)-Math.max(sn-TRAIN_LENGTH,TUNNEL.from))
 trainState.hidden=inside/(TUNNEL.to-TUNNEL.from)
 return trainState
}
// nearest point of the train's centre line (its 12 body chords) to a listener position
export function trainNear(p,u0){
 const M=(u0??lastU)?.railCars?.value;if(!M)return trainState.near
 let bd=Infinity
 for(let k=0;k<UNITS.length;k++){const o=k*16,[b1,b0]=UNITS[k]
  for(const x of[b1+3,(b1+b0)/2,b0-3]){const X=M[o]*x+M[o+12],Y=M[o+1]*x+M[o+13]+3,Z=M[o+2]*x+M[o+14]
   const d=(X-p.x)**2+(Y-p.y)**2+(Z-p.z)**2;if(d<bd){bd=d;trainState.near[0]=X;trainState.near[1]=Y;trainState.near[2]=Z}}}
 return trainState.near
}
