// Vesper — r5-roads: the motor roads over the lower city (Claude, 2026-12-17).
//
// Four elevated roads cross the canyons below the guided circuit, at three heights, each running
// tower to tower and vanishing into a lit Deco portal in the tower face at both ends:
//   Meridian Way   y -150  four lanes, east-west from the Hotel's east face, along the canyon under
//                          the Crescent, to the east tower (E2). The long one.
//   Belfry Cut     y -106 → -116  two lanes, a ramp north-south across the well between the hotel
//                          and the Belfry tower, crossing over Meridian Way.
//   Undercroft     y -226  two lanes, east-west along the hotel's north face, low in the well,
//                          under both of the others.
//   Market Spur    y -140  two lanes, out of the tower east of the Switchback Market, past the
//                          market railing, east along the canyon to the tower under the Crescent.
//
// Three draw calls:
//   1. roads(draw)  — the decks: one painted batch through batch.js assemble(), added in
//      architecture.js before collision is gathered, so decks, parapets and portals are solid.
//   2. cars         — one instanced mesh (sedans, cabs, motor coaches, delivery vans in one
//      geometry; each instance keeps only its own model's triangles). Painted with the city
//      paint, then inked like the street cabs in life.js.
//   3. lights       — one additive instanced quad: road lamps, their streaks on the wet road,
//      portal lamps, car head and tail lamps and their wet-road streaks.
// Cars move on the GPU only: each lane loop is a row of a float texture that maps time to a
// point on the road (slow at portals and bends, so cars bunch and string out like traffic).
// A car is a phase on its loop; position = table(fract(phase + clock / period)). Cars on one
// loop share the one time-to-place map, so they keep their order and spacing and can never
// overlap. No per-frame CPU work at all. Cars are not solid (added after createWorld).
import * as T from 'three'
import {paint} from './paint.js'
import {busGLSL} from './bus.js'
import {ink} from './life.js'

// ── The roads. pts: centreline control points (first and last sit on the tower face, the
// second and second-last set the approach square to it). lanes: per direction.
// v: cruising speed m/s. arch: [s0,s1] spans (metres along the road) carried on a deck arch.
// brackets: [s0,s1,side] stretches hung off a tower face on raking struts (side ±1 = right/left).
export const ROADS=[
 {id:'meridian',name:'Meridian Way',lanes:2,v:15,
  pts:[[-15,-150,-302],[5,-150,-302],[45,-150,-288],[78,-150,-252],[112,-150,-235],[150,-150,-234],[185,-150,-240],
   [212,-150,-250],[221,-150,-268],[222,-150,-281.1]],
  arch:[[2,110]],brackets:[[130,215,1]]},
 {id:'belfry',name:'Belfry Cut',lanes:1,v:12,
  pts:[[31,-106,-363.5],[31,-106.4,-350],[30,-111,-300],[29,-115.6,-249],[29,-116,-235.2]],
  arch:[[1,127]]},
 {id:'undercroft',name:'Undercroft',lanes:1,v:12,
  pts:[[-100,-226,-462.5],[-100,-226,-448],[-96,-226,-410],[-80,-226,-372],[-50,-226,-350],
   [0,-226,-344],[50,-226,-342],[77.2,-226,-342]],
  arch:[[90,240]]},
 {id:'spur',name:'Market Spur',lanes:1,v:11,
  pts:[[22,-140,-185],[22,-140,-176],[29,-140,-150],[35,-140,-118],[35,-140,-104.2]],
  arch:[[1,80]]}
]

// Lane geometry (metres).
const LANE=3.3,WALK=1.25,PARA=.4,CURB=.18,DECK=1.7
const half=r=>r.lanes*LANE+.35          // carriageway half width
const edge=r=>half(r)+WALK+PARA         // deck half width

// ── Centreline: centripetal Catmull-Rom, resampled every metre. Each sample: p, unit tangent t,
// horizontal right vector r (right-hand traffic keeps to +r), arc length s.
const cache=new Map()
export function roadPath(road){
 if(cache.has(road))return cache.get(road)
 const curve=new T.CatmullRomCurve3(road.pts.map(p=>new T.Vector3(...p)),false,'centripetal')
 const L=curve.getLength(),n=Math.max(2,Math.ceil(L)),P=[]
 for(let i=0;i<=n;i++){
  const u=i/n,p=curve.getPointAt(u),t=curve.getTangentAt(u)
  const h=Math.hypot(t.x,t.z)||1
  P.push({p:[p.x,p.y,p.z],t:[t.x,t.y,t.z],r:[-t.z/h,0,t.x/h],s:u*L})
 }
 const out={P,L}
 cache.set(road,out)
 return out
}
// Plan polylines for tools (tools/roads-survey.mjs overlays them on its slices).
export const ROADS_PLAN=ROADS.map(r=>roadPath(r).P.filter((_,i)=>i%4===0).map(q=>q.p))

// Point on the road at sample i, lateral offset o (+ right), height h above the deck.
function at(P,i,o,h){const q=P[i];return[q.p[0]+q.r[0]*o,q.p[1]+h,q.p[2]+q.r[2]*o]}
const lerp3=(a,b,k)=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k]

// Palette: wet asphalt, honed stone, bronze, cream paint, and the one lamp colour.
const C={road:0x0c0e12,wet:0x11141a,line:0xb9a77c,amber:0xc99a45,curb:0x2a2d36,walk:0x1a1c22,
 para:0x2b2f3a,cap:0x8a6a3a,fascia:0x1d2029,band:0x6e4e2a,soffit:0x15171e,girder:0x191b23,
 ink:0x07080b,iron:0x1b1d22,brass:0xa97947,lamp:0xffd492,glow:0xffc98a,sign:0xf0c27a,signInk:0x1d1a17,
 enamel:0x1f3d36,garnet:0x5a1a20,stone:0x262a35,stone2:0x30343f}

// ── Static decks (solid). Quads only, so the batch is one painted mesh; lamps are drawn by
// the lights pass. Portals are built against the tower face at each end.
export const LAMPS=[]   // static light sources [x,y,z, radius, colour, intensity, reflect height]
export function roads({quad}){
 LAMPS.length=0
 // Quad with an outward normal n (flips the winding when needed).
 function Q(a,b,c,d,col,n,win){
  const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]]
  const x=u[1]*v[2]-u[2]*v[1],y=u[2]*v[0]-u[0]*v[2],z=u[0]*v[1]-u[1]*v[0]
  if(Math.hypot(x,y,z)<1e-7)return
  if(n&&x*n[0]+y*n[1]+z*n[2]<0)quad(b,a,d,c,col,win);else quad(a,b,c,d,col,win)
 }
 // A box from quads, axis frame (f forward, r right, up), centre c, half sizes.
 function block(c,f,r,hx,hy,hz,col,top=col){
  const up=[0,1,0],P=(a,b,d)=>[c[0]+f[0]*a+r[0]*d,c[1]+b,c[2]+f[2]*a+r[2]*d]
  const v=[-1,1]
  for(const s of v){
   Q(P(s*hx,-hy,-hz),P(s*hx,-hy,hz),P(s*hx,hy,hz),P(s*hx,hy,-hz),col,[f[0]*s,0,f[2]*s])
   Q(P(-hx,-hy,s*hz),P(hx,-hy,s*hz),P(hx,hy,s*hz),P(-hx,hy,s*hz),col,[r[0]*s,0,r[2]*s])
  }
  Q(P(-hx,hy,-hz),P(hx,hy,-hz),P(hx,hy,hz),P(-hx,hy,hz),top,up)
  Q(P(-hx,-hy,-hz),P(hx,-hy,-hz),P(hx,-hy,hz),P(-hx,-hy,hz),col,[0,-1,0])
 }
 for(const road of ROADS){
  const {P,L}=roadPath(road),n=P.length-1,H=half(road),E=edge(road)
  const step=2,last=n
  const strips=[]
  for(let i=0;i<last;i+=step)strips.push([i,Math.min(last,i+step)])
  const up=[0,1,0]
  // Strip between lateral offsets o0..o1 at height h (a ribbon along the road).
  const ribbon=(i,j,o0,o1,h,col,nrm=up,win)=>Q(at(P,i,o0,h),at(P,j,o0,h),at(P,j,o1,h),at(P,i,o1,h),col,nrm,win)
  const wall=(i,j,o,h0,h1,col,side,win)=>Q(at(P,i,o,h0),at(P,j,o,h0),at(P,j,o,h1),at(P,i,o,h1),col,[P[i].r[0]*side,0,P[i].r[2]*side],win)
  for(const [i,j] of strips){
   // carriageway, a little wetter in the wheel tracks
   for(let k=-road.lanes;k<road.lanes;k++){
    const a=k*LANE+(k<0?-.35:.35)*(k<0?0:0)
    ribbon(i,j,k*LANE,k*LANE+LANE*.5,0,k%2?C.road:C.wet)
    ribbon(i,j,k*LANE+LANE*.5,(k+1)*LANE,0,k%2?C.wet:C.road)
   }
   ribbon(i,j,-H,-road.lanes*LANE,0,C.road);ribbon(i,j,road.lanes*LANE,H,0,C.road)
   // painted lines: double cream centre line, dashed lane lines, edge lines
   for(const o of[-.22,.1])ribbon(i,j,o,o+.12,.012,C.line)
   if(road.lanes>1&&(i/step)%4<2)for(const o of[-LANE,LANE])ribbon(i,j,o-.06,o+.06,.012,C.line)
   for(const s of[-1,1])ribbon(i,j,s*(H-.35),s*(H-.23),.012,C.amber)
   for(const s of[-1,1]){
    // kerb, footway, parapet (inner face, cap, outer face down to the fascia), soffit
    wall(i,j,s*H,0,CURB,C.curb,-s)
    ribbon(i,j,s*H,s*(H+WALK),CURB,C.walk)
    wall(i,j,s*(H+WALK),CURB,1.2,C.para,-s)
    ribbon(i,j,s*(H+WALK),s*(H+WALK+PARA),1.2,C.cap)
    wall(i,j,s*E,-DECK,1.2,C.fascia,s)
    // a bronze band and a warm lamp line along the fascia: the road reads as a line of light
    wall(i,j,s*(E+.03),-.55,-.38,C.band,s)
    wall(i,j,s*(E+.04),.95,1.03,C.glow,s)
   }
   ribbon(i,j,-E,E,-DECK,C.soffit,[0,-1,0])
   // central box girder under the deck: stepped soffit
   const g=H*.62
   for(const s of[-1,1])wall(i,j,s*g,-DECK-1.9,-DECK,C.girder,s)
   ribbon(i,j,-g,g,-DECK-1.9,C.soffit,[0,-1,0])
  }
  // Pilasters on the fascia every 9 m, lamp standards every 27 m (paired, both parapets).
  for(let s=6;s<L-6;s+=9){
   const i=Math.round(s/L*n),q=P[i],f=[q.t[0],0,q.t[2]],fl=Math.hypot(f[0],f[2])||1;f[0]/=fl;f[2]/=fl
   for(const sd of[-1,1]){
    const c=at(P,i,sd*(E+.16),-.5),r=q.r.map(v=>v*sd)
    block(c,f,r,.32,1.9,.16,C.stone2,C.cap)
   }
   if(Math.round(s/9)%3===0){
    for(const sd of[-1,1]){
     const base=at(P,i,sd*(H+WALK+PARA*.5),1.2)
     const r=q.r.map(v=>v*sd)
     block([base[0],base[1]+.35,base[2]],f,r,.32,.35,.32,C.stone2,C.cap)
     block([base[0],base[1]+3.4,base[2]],f,r,.09,2.8,.09,C.iron)
     // the arm reaches over the road to a stepped lantern
     const arm=at(P,i,sd*(H+WALK+PARA*.5-1.1),7.4)
     block([(base[0]+arm[0])/2,arm[1]+.12,(base[2]+arm[2])/2],f,r,.06,.06,.62,C.iron)
     block([arm[0],arm[1]-.25,arm[2]],f,r,.24,.36,.24,C.lamp)
     block([arm[0],arm[1]+.17,arm[2]],f,r,.32,.07,.32,C.brass)
     block([arm[0],arm[1]+.32,arm[2]],f,r,.15,.09,.15,C.brass)
     LAMPS.push([arm[0],arm[1]-.25,arm[2],2.4,C.glow,1,arm[1]-.25-q.p[1],q.r[0],q.r[2],E,sd*(H+WALK+PARA*.5-1.1)])
     // the lamp's pool on the wet road
     const pc=at(P,i,sd*(H-1.6),.02)
     Q([pc[0]-2.6*f[0]-2.4*q.r[0],pc[1],pc[2]-2.6*f[2]-2.4*q.r[2]],[pc[0]+2.6*f[0]-2.4*q.r[0],pc[1],pc[2]+2.6*f[2]-2.4*q.r[2]],
      [pc[0]+2.6*f[0]+2.4*q.r[0],pc[1],pc[2]+2.6*f[2]+2.4*q.r[2]],[pc[0]-2.6*f[0]+2.4*q.r[0],pc[1],pc[2]-2.6*f[2]+2.4*q.r[2]],0xffd9a0,up,-1.4)
     // a soffit lamp under the deck lights the arch and the air below
     const sl=at(P,i,sd*(E-1.2),-DECK-.15)
     LAMPS.push([sl[0],sl[1],sl[2],1.5,C.glow,.55,0])
    }
   }
  }
  // Overhead sign gantries: two per long road, one on short ones.
  const gantries=L>250?[.33,.7]:[.5]
  for(const g of gantries){
   const i=Math.round(g*n),q=P[i],f=[q.t[0],0,q.t[2]],fl=Math.hypot(f[0],f[2])||1;f[0]/=fl;f[2]/=fl
   for(const sd of[-1,1]){const b=at(P,i,sd*(H+WALK+PARA*.5),1.2);block([b[0],b[1]+3.6,b[2]],f,q.r,.22,3.6,.22,C.iron)}
   const c=at(P,i,0,8.2)
   block(c,f,q.r,.3,.32,E-.2,C.iron,C.brass)
   // lit enamel boards facing both ways, with dark "lettering" bars
   for(const [o,w] of[[-H*.5,H*.42],[H*.5,H*.42]]){
    for(const fs of[-1,1]){
     const bc=at(P,i,o,9.6),ff=f.map(v=>v*fs),off=[bc[0]+ff[0]*.36,bc[1],bc[2]+ff[2]*.36]
     const R=q.r
     const S=(a,b,h0,h1,col)=>Q([off[0]+R[0]*a,h0+off[1],off[2]+R[2]*a],[off[0]+R[0]*b,h0+off[1],off[2]+R[2]*b],[off[0]+R[0]*b,h1+off[1],off[2]+R[2]*b],[off[0]+R[0]*a,h1+off[1],off[2]+R[2]*a],col,ff)
     block([bc[0],bc[1],bc[2]],f,R,.3,1.15,w+.12,C.enamel,C.brass)
     S(-w,w,-1.05,1.05,C.sign)
     const off2=[off[0]+ff[0]*.02,off[1],off[2]+ff[2]*.02]
     const S2=(a,b,h0,h1,col)=>Q([off2[0]+R[0]*a,h0+off2[1],off2[2]+R[2]*a],[off2[0]+R[0]*b,h0+off2[1],off2[2]+R[2]*b],[off2[0]+R[0]*b,h1+off2[1],off2[2]+R[2]*b],[off2[0]+R[0]*a,h1+off2[1],off2[2]+R[2]*a],col,ff)
     S2(-w+.3,w-.3,.25,.6,C.signInk);S2(-w+.3,-w*.1,-.45,-.15,C.signInk);S2(w*.3,w-.3,-.45,-.15,C.signInk)
     // arrow chevron
     S2(w*.02,w*.2,-.75,-.1,C.garnet)
    }
    LAMPS.push([...at(P,i,o,9.6+1.6),1.6,C.glow,.5,0])
   }
  }
  // Deck arches: two ribs under the fascias, spandrel posts up to the deck.
  for(const [s0,s1] of road.arch??[]){
   const span=s1-s0,depth=Math.min(18,span*.13),m=Math.ceil(span/3)
   const y=(s)=>{const k=(s-s0)/span;return -DECK-.3-depth*4*k*(1-k)}
   for(const sd of[-1,1]){
    const o=sd*(E-.6)
    for(let k=0;k<m;k++){
     const a=s0+k*span/m,b=s0+(k+1)*span/m,ia=Math.round(a/L*n),ib=Math.round(b/L*n)
     const A0=at(P,ia,o-.45,y(a)),B0=at(P,ib,o-.45,y(b)),A1=at(P,ia,o+.45,y(a)),B1=at(P,ib,o+.45,y(b))
     const h=1.1
     Q(A0,B0,[B0[0],B0[1]-h,B0[2]],[A0[0],A0[1]-h,A0[2]],C.girder,P[ia].r.map(v=>-v))
     Q(A1,B1,[B1[0],B1[1]-h,B1[2]],[A1[0],A1[1]-h,A1[2]],C.girder,P[ia].r)
     Q([A0[0],A0[1]-h,A0[2]],[B0[0],B0[1]-h,B0[2]],[B1[0],B1[1]-h,B1[2]],[A1[0],A1[1]-h,A1[2]],C.soffit,[0,-1,0])
     Q(A0,B0,B1,A1,C.girder,up)
     if(k%2===0&&y(a)<-DECK-1.2){
      const top=at(P,ia,o,-DECK),bot=at(P,ia,o,y(a)),q=P[ia],f=[q.t[0],0,q.t[2]]
      block([top[0],(top[1]+bot[1])/2,top[2]],f,q.r,.18,(top[1]-bot[1])/2,.3,C.girder)
     }
    }
   }
  }
  // Raking brackets off the tower face beside the road (side -1: the left, +1: the right).
  for(const [s0,s1,sd] of road.brackets??[]){
   for(let s=s0;s<=s1;s+=12){
    const i=Math.round(s/L*n),q=P[i],f=[q.t[0],0,q.t[2]]
    const top=at(P,i,sd*(E-.4),-DECK),foot=at(P,i,sd*(E+7.5),-DECK-9)
    const mid=lerp3(top,foot,.5),len=Math.hypot(foot[0]-top[0],foot[1]-top[1],foot[2]-top[2])
    // strut as a slim prism of four quads along top→foot
    const d=[(foot[0]-top[0])/len,(foot[1]-top[1])/len,(foot[2]-top[2])/len],w=.28
    const fx=[f[0]*w,f[1]*w,f[2]*w]
    const nrm=[d[1]*0-d[2]*0,0,0]
    const p=(o,k)=>[top[0]+d[0]*len*k+fx[0]*o,top[1]+d[1]*len*k,top[2]+d[2]*len*k+fx[2]*o]
    Q(p(-1,0),p(1,0),p(1,1),p(-1,1),C.girder,[q.r[0]*-sd,.6,q.r[2]*-sd])
    Q(p(-1,0),p(1,0),p(1,1),p(-1,1),C.girder,[q.r[0]*sd,-.6,q.r[2]*sd])
    void mid;void nrm
    // a tie beam from the deck edge to the wall
    block(at(P,i,sd*(E+3.6),-DECK-.4),f,q.r,.25,.4,3.6,C.girder)
   }
  }
  // Portals: the road enters each tower through a stepped Deco mouth.
  for(const end of[0,1]){
   const i=end?n:0,q=P[i],f=end?[q.t[0],0,q.t[2]]:[-q.t[0],0,-q.t[2]]
   const fl=Math.hypot(f[0],f[2]);f[0]/=fl;f[2]/=fl
   const r=[-f[2],0,f[0]],c=q.p,out=[-f[0],0,-f[2]]   // out: away from the wall, back along the road
   const W=E+.6,Hh=7.2
   const F=(o,h,d)=>[c[0]+r[0]*o+out[0]*d,c[1]+h,c[2]+r[2]*o+out[2]*d]
   const face=(o0,o1,h0,h1,d,col,win)=>Q(F(o0,h0,d),F(o1,h0,d),F(o1,h1,d),F(o0,h1,d),col,out,win)
   // the dark mouth
   face(-W+.2,W-.2,-.05,Hh,.08,C.ink)
   // three receding frames
   for(const [k,col] of[[0,C.stone],[1,C.stone2],[2,C.stone]]){
    const g=.9+k*.9,d=.25+k*.35,top=Hh+g*.9
    face(-W-g,-W+.2-k*.0,-DECK-1,top,d,col)
    face(W-.2,W+g,-DECK-1,top,d,col)
    face(-W-g,W+g,Hh+(k?g*.6:0),top,d,col)
    // reveals
    Q(F(-W-g,-DECK-1,d),F(-W-g,top,d),F(-W-g,top,d-.35),F(-W-g,-DECK-1,d-.35),col,r.map(v=>-v))
    Q(F(W+g,-DECK-1,d),F(W+g,top,d),F(W+g,top,d-.35),F(W+g,-DECK-1,d-.35),col,r)
   }
   // lit lintel band and name board, bronze chevrons either side
   face(-W*.7,W*.7,Hh+1.5,Hh+2.6,1.35,C.sign)
   face(-W*.62,W*.62,Hh+1.8,Hh+2.25,1.37,C.signInk)
   for(const sd of[-1,1]){
    for(let k=0;k<3;k++)face(sd*(W+.4+k*.55),sd*(W+.75+k*.55),Hh-1-k*.9,Hh+3.4-k*.9,1.32,C.brass)
    const lp=F(sd*(W+2.9),4.2,1.2)
    LAMPS.push([lp[0],lp[1],lp[2],2.2,C.glow,.95,0])
    face(sd*(W+2.6)-.3,sd*(W+2.6)+.3,3.6,4.8,1.3,C.lamp)
   }
   // a wash of light out of the mouth onto the road
   const pc=F(0,.03,6)
   Q(F(-W+1,.03,.3),F(W-1,.03,.3),F(W-2.5,.03,14),F(-W+2.5,.03,14),0xffd9a0,up,-1.7)
   void pc
   LAMPS.push([...F(0,Hh*.55,2.5),4.5,C.glow,.5,0])
  }
 }
}

// ── Cars ─────────────────────────────────────────────────────────────────────────────────────
// Local frame: +x forward, +y up, +z right; the car stands on y=0.
// kind: 0 sedan/cab body, 1 cab-only, 2 coach, 3 van, 4 every car. role: 0 fixed tint, 1 body
// paint, 2 body paint darkened (fenders, skirts).
const SEDAN=0,CAB=1,COACH=2,VAN=3
const LENGTH=[4.8,4.8,10.4,6.6]
function carGeometry(){
 const pos=[],tint=[],pane=[],role=[],kind=[]
 const rgb=c=>[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255]
 let K=0
 function quad(a,b,c,d,col,rl=0,win=0){
  const id=win===true?1+Math.abs(Math.sin(a[0]*4.79+a[1]*1.57+a[2]*.31)):+win||0
  for(const v of[a,b,c,a,c,d]){pos.push(...v);tint.push(...rgb(col));role.push(rl);kind.push(K)}
  pane.push(0,0,id,1,0,id,1,1,id,0,0,id,1,1,id,0,1,id)
 }
 // closed prism between two outlines (front/back faces skipped): lofted sides
 const mirror=p=>[p[0],p[1],-p[2]]
 // a box in local space
 function box(x,y,z,w,h,d,col,rl=0,win=0){
  const X=[x-w/2,x+w/2],Y=[y-h/2,y+h/2],Z=[z-d/2,z+d/2]
  quad([X[1],Y[0],Z[0]],[X[1],Y[0],Z[1]],[X[1],Y[1],Z[1]],[X[1],Y[1],Z[0]],col,rl,win)
  quad([X[0],Y[0],Z[1]],[X[0],Y[0],Z[0]],[X[0],Y[1],Z[0]],[X[0],Y[1],Z[1]],col,rl,win)
  quad([X[0],Y[1],Z[0]],[X[1],Y[1],Z[0]],[X[1],Y[1],Z[1]],[X[0],Y[1],Z[1]],col,rl)
  quad([X[0],Y[0],Z[1]],[X[1],Y[0],Z[1]],[X[1],Y[0],Z[0]],[X[0],Y[0],Z[0]],col,rl)
  quad([X[0],Y[0],Z[1]],[X[1],Y[0],Z[1]],[X[1],Y[1],Z[1]],[X[0],Y[1],Z[1]],col,rl,win)
  quad([X[1],Y[0],Z[0]],[X[0],Y[0],Z[0]],[X[0],Y[1],Z[0]],[X[1],Y[1],Z[0]],col,rl,win)
 }
 function wheel(x,z,r=.36){
  const s=Math.sign(z),n=7
  for(let i=0;i<n;i++){const a=i/n*Math.PI*2,b=(i+1)/n*Math.PI*2
   const p=t=>[x+r*Math.cos(t),r+r*Math.sin(t),z]
   quad([x,r,z],p(a),p(b),p(b),0x07080a)
   const hub=t=>[x+r*.42*Math.cos(t),r+r*.42*Math.sin(t),z+s*.01]
   if(i%2===0)quad([x,r,z+s*.01],hub(a),hub(b),hub(b),0x6f6d66)}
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
 // grille, bumpers, lamps, fenders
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
  wheel(wx,s*.94)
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
  // body: lower skirt (dark body), window band, roof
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
  // rounded nose: raked screen over a sloped front
  quad([Lh-.6,.35,-W],[Lh-.6,.35,W],[Lh+.1,1.2,W*.9],[Lh+.1,1.2,-W*.9],0,1)
  quad([Lh+.1,1.2,-W*.9],[Lh+.1,1.2,W*.9],[Lh-.35,2.6,W*.9],[Lh-.35,2.6,-W*.9],GLASS)
  quad([Lh-.35,2.6,-W*.9],[Lh-.35,2.6,W*.9],[Lh-.8,Hb-.15,W*.92],[Lh-.8,Hb-.15,-W*.92],0,1)
  for(const s of[-1,1]){const z=s*W,q=(a,b,c,d,col)=>s>0?quad(a,b,c,d,col):quad(b,a,d,c,col)
   q([Lh-.6,.35,z],[Lh+.1,1.2,z*.9],[Lh-.35,2.6,z*.9],[Lh-.6,2.55,z],0x0d0e11)}
  quad([-Lh,.35,W],[-Lh,.35,-W],[-Lh,2.55,-W],[-Lh,2.55,W],0,1)
  quad([-Lh,2.55,W],[-Lh,2.55,-W],[-Lh+.3,Hb-.15,-W*.92],[-Lh+.3,Hb-.15,W*.92],0,1)
  box(Lh-.2,2.75,0,.08,.28,1.5,0xffd492)   // lit destination board
  box(-Lh-.02,.8,0,.04,.14,2.1,0xff2a1a)
  for(const z of[-.95,.95])box(Lh+.05,.75,z,.06,.18,.26,0xfff1c9)
  for(const x of[-3.2,3.3])for(const s of[-1,1])wheel(x,s*(W+.02),.48)
 }
 // ── delivery van: bonnet and cab, tall box body with a sign band
 K=3
 {const W=1.05
  box(2.55,.85,0,1.3,.75,1.7,0,1)         // bonnet
  box(2.95,.8,0,.08,.55,1.2,TRIM)         // grille
  box(1.55,1.35,0,.95,1.75,2.0,0,1)       // cab
  box(1.99,1.75,0,.04,.6,1.7,GLASS)       // screen
  for(const s of[-1,1])box(1.6,1.75,s*1.005,.6,.55,.02,GLASS)
  box(-1.15,1.75,0,4.3,2.6,2.2,0x3e382c)  // painted box body
  for(const s of[-1,1]){box(-1.15,2.05,s*1.105,3.6,.7,.02,0x4a1418);box(-1.15,2.05,s*1.12,2.6,.22,.02,0xa8823f)}
  box(-1.15,.5,0,4.3,.3,2.0,0,2)
  for(const z of[-.7,.7]){box(3.2,.9,z,.05,.2,.2,0xfff1c9);box(-3.31,.75,z,.04,.14,.16,0xff2a1a)}
  for(const x of[2.3,-2.4])for(const s of[-1,1])wheel(x,s*(W+.02),.42)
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
 return g
}
// Lamps carried by each model: [x,y,z, radius, colour, intensity, streak m, reflect height]
const CAR_LAMPS=[
 [[2.12,.82,-.56,.95,0xffe8bc,1.1,.7,.82],[2.12,.82,.56,.95,0xffe8bc,1.1,.7,0],[-2.46,.72,-.53,.5,0xff3020,1,1.6,.72],[-2.46,.72,.53,.5,0xff3020,1,1.6,0]],
 [[2.12,.82,-.56,.95,0xffe8bc,1.1,.7,.82],[2.12,.82,.56,.95,0xffe8bc,1.1,.7,0],[-2.46,.72,-.53,.5,0xff3020,1,1.6,.72],[-2.46,.72,.53,.5,0xff3020,1,1.6,0],[-.25,1.68,0,.55,0xffb860,.8,0,0]],
 [[5.35,.75,-.95,1.05,0xffe8bc,1.15,.8,.75],[5.35,.75,.95,1.05,0xffe8bc,1.15,.8,0],[-5.32,.8,-.9,.55,0xff3020,1,1.8,.8],[-5.32,.8,.9,.55,0xff3020,1,1.8,0],
  [4.6,3.0,-1.1,.32,0xffb050,.8,0,0],[4.6,3.0,1.1,.32,0xffb050,.8,0,0],[-5.1,3.0,0,.32,0xff4020,.8,0,0]],
 [[3.25,.9,-.7,.95,0xffe8bc,1.1,.7,.9],[3.25,.9,.7,.95,0xffe8bc,1.1,.7,0],[-3.42,.75,-.7,.5,0xff3020,1,1.6,.75],[-3.42,.75,.7,.5,0xff3020,1,1.6,0],
  [2.0,2.3,-.95,.3,0xffb050,.7,0,0],[2.0,2.3,.95,.3,0xffb050,.7,0,0]]
]
const BODY_PAINT={
 [SEDAN]:[0x121317,0x141c2c,0x2e1016,0x1b2a24,0x2a2a2e,0x3a2a1e,0x0f1014,0x26303c],
 [CAB]:[0x561412,0x12332b,0x664512,0x561412,0x664512],
 [COACH]:[0x5a1a20,0x1f3d36,0x2a3346],
 [VAN]:[0x2a3a2e,0x3a1a1c,0x1d2433]
}

// ── Lane loops. Each road direction is a lane; a lane and its opposite share one loop that
// runs out along one side, turns (hidden) inside the far tower, comes back along the other,
// and turns again inside the first. Rows of the table texture are loops; columns are equal
// steps of time.
const SAMPLES=2048,INSIDE=16
function laneLoops(){
 const loops=[]
 for(const road of ROADS){
  const {P,L}=roadPath(road),n=P.length-1
  for(let k=0;k<road.lanes;k++){
   const o=(k+.5)*LANE+.18        // lane centre from the crown
   const line=(dir)=>{
    const pts=[]
    const idx=dir>0?[...Array(n+1).keys()]:[...Array(n+1).keys()].reverse()
    for(const i of idx){const q=P[i],s=dir>0?1:-1;pts.push([q.p[0]+q.r[0]*o*s,q.p[1],q.p[2]+q.r[2]*o*s])}
    // run on inside the tower, then stop
    const a=pts[pts.length-2],b=pts[pts.length-1],d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],l=Math.hypot(...d)
    const inner=[b[0]+d[0]/l*INSIDE,b[1],b[2]+d[2]/l*INSIDE]
    // and before: begin inside the tower behind the start
    const c=pts[0],e=pts[1],g=[c[0]-e[0],c[1]-e[1],c[2]-e[2]],gl=Math.hypot(...g)
    const outer=[c[0]+g[0]/gl*INSIDE,c[1],c[2]+g[2]/gl*INSIDE]
    return [outer,...pts,inner]
   }
   const fwd=line(1),back=line(-1)
   // points with visibility (the turnarounds are hidden)
   const pts=[...fwd.map(p=>[...p,1]),...back.map(p=>[...p,1])]
   // mark the joins hidden: segments from fwd end to back start and back end to fwd start
   loops.push({road,lane:k,o,E:edge(road),pts,fwdN:fwd.length,v:road.v*(road.lanes>1?(k===road.lanes-1?.85:1.08):1),slow:[0,fwd.length-1,fwd.length,pts.length-1]})
  }
 }
 // Arc length, a speed for every point, and the time to reach it.
 for(const lp of loops){
  const p=lp.pts,N=p.length,s=new Float64Array(N+1),v=new Float64Array(N+1)
  for(let i=1;i<=N;i++){const a=p[i-1],b=p[i%N];s[i]=s[i-1]+Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])}
  const portal=[s[1],s[lp.fwdN-2],s[lp.fwdN+1],s[N-2]]   // the four tower faces along the loop
  for(let i=0;i<=N;i++){
   const hidden=(i>=lp.fwdN-1&&i<=lp.fwdN)||i>=N-1||i===0
   if(hidden){v[i]=lp.v*1.6;continue}
   let sp=lp.v
   for(const ps of portal)sp=Math.min(sp,7.5+Math.abs(s[i]-ps)*.22)
   // bends: keep lateral acceleration under ~2.4 m/s²
   const a=p[(i-2+N)%N],b=p[i%N],c=p[(i+2)%N]
   const ab=[b[0]-a[0],b[2]-a[2]],bc=[c[0]-b[0],c[2]-b[2]],la=Math.hypot(...ab),lb=Math.hypot(...bc)
   if(la>.1&&lb>.1){const cr=Math.abs(ab[0]*bc[1]-ab[1]*bc[0])/(la*lb),turn=Math.asin(Math.min(1,cr)),R=(la+lb)/2/Math.max(turn,1e-4)
    sp=Math.min(sp,Math.sqrt(2.4*R))}
   v[i]=Math.max(5,sp)
  }
  // smooth the speed so no car brakes in a single step
  for(let pass=0;pass<40;pass++)for(let i=1;i<N;i++)v[i]=Math.min(v[i],(v[i-1]+v[i]+v[i+1])/3+.4)
  const time=new Float64Array(N+1)
  for(let i=1;i<=N;i++)time[i]=time[i-1]+(s[i]-s[i-1])*2/(v[i-1]+v[i%N])
  lp.s=s;lp.v=v;lp.time=time;lp.T=time[N];lp.vMin=Math.min(...Array.from(v).filter((x,i)=>i>0&&i<N))
  lp.visible=i=>!((i>=lp.fwdN-1&&i<=lp.fwdN-1)||i===N-1)
 }
 return loops
}
function laneTable(loops){
 const data=new Float32Array(SAMPLES*loops.length*4)
 loops.forEach((lp,row)=>{
  const p=lp.pts,N=p.length
  let i=0
  for(let j=0;j<SAMPLES;j++){
   const t=j/SAMPLES*lp.T
   while(i<N-1&&lp.time[i+1]<t)i++
   const k=(t-lp.time[i])/((lp.time[i+1]-lp.time[i])||1),a=p[i],b=p[(i+1)%N]
   // a turnaround (the join from a lane's end to the opposite lane's start) is hidden
   const hidden=(i===lp.fwdN-1)||(i===N-1)
   data.set([a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k,hidden?0:1],(row*SAMPLES+j)*4)
  }
 })
 const tex=new T.DataTexture(data,SAMPLES,loops.length,T.RGBAFormat,T.FloatType)
 tex.minFilter=tex.magFilter=T.NearestFilter;tex.generateMipmaps=false;tex.needsUpdate=true
 return tex
}
// Cars on a loop: time slots with a headway long enough that, at the loop's slowest point, the
// next car is still a car length plus a gap behind. Buses and vans keep to the kerb lane.
function fleet(loops){
 let seed=51177
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const cars=[]
 loops.forEach((lp,row)=>{
  let t=rnd()*4,prev=4.8
  const kerb=lp.lane===lp.road.lanes-1,wide=lp.road.lanes>1
  while(true){
   const r=rnd()
   const type=kerb&&r<(wide?.12:.08)?COACH:kerb&&r<(wide?.24:.16)?VAN:r<.42?CAB:SEDAN
   const len=LENGTH[type],gap=2.2+rnd()*1.5
   const hMin=(prev/2+len/2+gap)/lp.vMin
   // platoons: mostly close behind, sometimes a long gap
   t+=hMin*(rnd()<.2?2.6+rnd()*5:1+rnd()*1.4)
   if(t>lp.T-(len/2+4.8/2+3)/lp.vMin)break
   const paints=BODY_PAINT[type],body=paints[Math.floor(rnd()*paints.length)]
   cars.push({row,phase:t/lp.T,rate:1/lp.T,type,body,o:lp.o,E:lp.E})
   prev=len
  }
 })
 return cars
}

// GLSL shared by the cars and the lights: a point and a heading on a lane loop at clock t.
const laneGLSL=`
uniform sampler2D roadTable;
uniform float clock;
vec4 roadAt(float row,float ph){
 float u=fract(ph)*${SAMPLES}.,i=floor(u);
 vec4 a=texelFetch(roadTable,ivec2(int(i),int(row)),0);
 vec4 b=texelFetch(roadTable,ivec2(int(mod(i+1.,${SAMPLES}.)),int(row)),0);
 vec4 r=mix(a,b,u-i);r.w=min(a.w,b.w);return r;
}
// frame: centre (w: visible), forward, up, right
void roadFrame(vec4 lane,out vec4 c,out vec3 f,out vec3 up,out vec3 rt){
 float ph=fract(lane.y+clock*lane.z);
 c=roadAt(lane.x,ph);
 vec3 d=roadAt(lane.x,ph+2.5/${SAMPLES}.).xyz-roadAt(lane.x,ph-2.5/${SAMPLES}.).xyz;
 f=length(d)>1e-4?normalize(d):vec3(1.,0.,0.);
 rt=normalize(cross(f,vec3(0.,1.,0.)));
 up=cross(rt,f);
}`

export function roadTraffic(scene,u){
 const loops=laneLoops(),table=laneTable(loops),cars=fleet(loops)
 const uni=Object.create(u);uni.roadTable={value:table} // live view of u: the light grids are added to u after the roads are built (r6-light)
 if(!uni.clock)uni.clock={value:0}
 const group=new T.Group();group.name='roads-traffic'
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
 attribute vec4 carLane;attribute vec3 carBody;attribute float carRole,carKind;
 void main(){
   vec4 carC;vec3 carF,carU,carR;roadFrame(carLane,carC,carF,carU,carR);
   mat3 carM=mat3(carF,carU,carR);
   float carT=carLane.w;
   float carShow=carKind>3.5?1.:carKind<.5?step(carT,1.5):1.-step(.5,abs(carKind-carT));
   carShow*=step(.5,carC.w);`)
   .replace('hue=tint;','hue=carRole>.5?carBody*(carRole>1.5?.6:1.):tint;')
   .replace(anchor,`vec4 pos=vec4(carC.xyz+carM*assetP,1.);`)
   .replace('worldN=mat3(modelMatrix)*normal;','worldN=carM*normal;')
   .replace(/gl_Position=projectionMatrix\*viewMatrix\*pos;\s*}$/,'gl_Position=projectionMatrix*viewMatrix*pos;\n   if(carShow<.5)gl_Position=vec4(0.,0.,2.,1.);\n }')
 }
 const body=new T.Mesh(geo,mat);body.frustumCulled=false;body.name='roads-cars'
 group.add(body)
 ink(group)
 // ── lights: one additive instanced quad for every lamp, moving or not
 const src=[],off=[],col=[],ext=[]
 const push=(s,o,c,e)=>{src.push(...s);off.push(...o);col.push(...c);ext.push(...e)}
 const rgb=c=>[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255]
 for(const [x,y,z,r,c,i,h,rx=0,rz=0,E=0,lat=0] of LAMPS){
  push([-1,0,0,0],[x,y,z,r],[...rgb(c),i],[0,0,0,0])
  if(h>0)push([-1,rx,rz,E],[x,y-h,z,r*.75],[...rgb(c),i*.85],[0,1,h,lat])
 }
 for(const c of cars){
  for(const [x,y,z,r,cc,i,streak,refl] of CAR_LAMPS[c.type]){
   push([c.row,c.phase,c.rate,1],[x,y,z,r],[...rgb(cc),i],[streak,0,0,0])
   // one streak on the wet road for each pair (on the lamp's own side the pair reads as one)
   if(refl>0)push([c.row,c.phase,c.rate,1],[x,c.E,0,r*1.1],[...rgb(cc),i*.8],[0,1,refl,c.o+z])
  }
 }
 const lg=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
 lg.setAttribute('lampSrc',new T.InstancedBufferAttribute(new Float32Array(src),4))
 lg.setAttribute('lampAt',new T.InstancedBufferAttribute(new Float32Array(off),4))
 lg.setAttribute('lampTint',new T.InstancedBufferAttribute(new Float32Array(col),4))
 lg.setAttribute('lampForm',new T.InstancedBufferAttribute(new Float32Array(ext),4))
 lg.instanceCount=src.length/4
 const lights=new T.Mesh(lg,new T.ShaderMaterial({uniforms:uni,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:laneGLSL+`
 attribute vec4 lampSrc,lampAt,lampTint,lampForm;
 varying vec2 q;varying vec4 tint;varying vec3 wp;varying float refl;
 void main(){
  vec3 c=lampAt.xyz,f=vec3(1.,0.,0.),up=vec3(0.,1.,0.),side=vec3(lampSrc.y,0.,lampSrc.z);float vis=1.,deck=lampSrc.w;
  if(lampSrc.x>-.5){vec4 cc;vec3 rt;roadFrame(lampSrc,cc,f,up,rt);vis=cc.w;side=rt;
   if(lampForm.y>.5){deck=lampAt.y;c=cc.xyz+f*lampAt.x+rt*lampAt.z;}else c=cc.xyz+f*lampAt.x+up*lampAt.y+rt*lampAt.z;}
  q=position.xy;tint=lampTint;refl=lampForm.y;
  if(refl>.5){
   // a streak on the wet road: from under the lamp toward the eye, longer at a grazing look
   vec3 foot=c+vec3(0.,.05,0.);
   vec3 toEye=cameraPosition-foot;float flat_=max(length(toEye.xz),.5);
   vec2 h=toEye.xz/flat_;float rise=toEye.y/flat_;
   float len=min(lampForm.z*mix(4.5,1.5,clamp(rise*1.4,0.,1.)),14.);
   // keep the streak on the deck: stop where it would cross the parapet line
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
  if(vis<.5)gl_Position=vec4(0.,0.,2.,1.);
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
 return {group,cars:cars.length,loops:loops.length,length:ROADS.reduce((s,r)=>s+roadPath(r).L,0)}
}
