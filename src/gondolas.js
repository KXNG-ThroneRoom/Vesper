// r5-gondola — luxury sky gondolas over the Upper Reach (Claude, 2026-12-17).
// Three aerial lines thread the rich needles east of the Terrace, 290–410 m up:
//   Meridian   Halcyon north setback (308) → hanger off Tower 266's roof → Ostrander south ledge (289)
//   Pinnacle   Solace east ledge (350) → the Pinnacle's south setback (400), a steep climb
//   Exchange   the Pinnacle's north setback (400) → the Exchange's south ledge (312), a long descent
// Each line is a loop: cabins ride out on the right-hand rope, slow into the far station, swing
// round its brass bullwheel past the door, pause, and leave on the other rope (detachable grips).
// Two entry points:
//   stations(draw)   Deco landing stages, the Tower 266 hanger and their lamps. A draw function for
//                    architecture's add(), called before collision is captured, so it is solid.
//   gondolas(scene,u) ropes, cabins and passengers (one mesh) and the cabins' lights (one mesh),
//                    added after collision, so nothing that moves is solid.
// Motion is cheap: ten cabins are posed on the CPU each frame from the shared `clock` (a baked
// time table per loop, a pendulum filter on the cabin's own acceleration, the shared wind from
// src/wind.js); the vertex shader places every vertex from two uniform vectors per cabin.
import * as T from 'three'
import {assemble} from './batch.js'
import {busGLSL} from './bus.js'
import {windAt,windGust} from './wind.js'
import {HALCYON,SOLACE} from './sky.js'
import {GILT} from './gold.js' // the one city gold

// Tier footprints of a needle, mirrored from heights.js hall(): [lo,hi,width,depth] per tier.
function tiers(width,depth,roof,index){
  const k=index%3===0?[.44,.71,.91]:index%3===1?[.64,.83,.95]:[.33,.57,.82]
  const l=[-360,...k.map(h=>roof*h),roof]
  return [0,1,2,3].map(i=>[l[i],l[i+1],width*[1,.8,.57,.36][i],depth*(1-i*.14)])
}
const T266={x:266,z:-224,t:tiers(50,53,306,3)}
const OSTRANDER={x:194,z:-481,t:tiers(37,63,452,1)}
const PINNACLE={x:384,z:-226,t:tiers(63,58,564,6)}
const EXCHANGE={x:276,z:-575,t:tiers(107,43,488,4)}

// ── dimensions (metres) ──────────────────────────────────────────────────────────────────────
const H=3.6          // half the gap between the two ropes of a line
const RAIL=6.45      // rope height above a station deck
const L=20           // station deck: back wall to mouth
const WD=7.6         // station deck half-width
const WHEEL=H+2.6    // bullwheel centre, from the back wall
const CAB={len:2.8,wid:1.45,top:-2.85,eave:-3.25,lintel:-3.55,sill:-5.0,floor:-6.0,keel:-6.3}
const V_ROPE=4.5,V_SLOW=1.3,RAMP=12.5,DWELL=6 // m/s on the rope, m/s round the wheel, ramp (m), pause (s)
const SAG=.028       // rope sag as a share of the span

// ── small vector kit (arrays) ────────────────────────────────────────────────────────────────
const add=(a,b,s=1)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s]
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const len=a=>Math.hypot(a[0],a[1],a[2]),unit=a=>{const l=len(a)||1;return[a[0]/l,a[1]/l,a[2]/l]}
const flat=a=>unit([a[0],0,a[2]])
const UP=[0,1,0]
const right=f=>[-f[2],0,f[0]] // right-hand side, facing along f

// ── the stations ─────────────────────────────────────────────────────────────────────────────
// A station frame: back-centre B on the deck top, outward axis f toward the line, right r.
// wall: 'back' (deck juts from a tower face) or 'left' (deck runs along a face on its left).
// P0 is a point on the tower face at deck level, n the face's outward normal.
function frame(P0,n,toward,wall){
  const f=flat(sub(toward,P0)),r=right(f)
  let B
  if(wall==='back'){
    // Bury the back edge so both back corners sit inside the tower.
    B=add(P0,n,-WD*Math.abs(dot(r,n))-.3)
  }else{
    // The left edge runs along the face; its back corner just inside it.
    B=add(P0,r,WD*Math.abs(dot(r,n))-.5)
  }
  const M=add(B,f,L)
  const W=add(add(B,f,WHEEL),UP,RAIL)
  return {P0,n,f,r,B,M,W,wall,rope:B[1]+RAIL,y:B[1]}
}
// Tower faces and deck levels (see the tier tables above and src/sky.js).
const HAL=[246,HALCYON.t[2][1],HALCYON.z-HALCYON.t[3][3]/2]          // Halcyon north, 308
const OST=[199,OSTRANDER.t[0][1],OSTRANDER.z+OSTRANDER.t[1][3]/2]    // Ostrander south, 289
const SOL=[SOLACE.x+SOLACE.t[3][2]/2,SOLACE.t[2][1],-47.6]           // Solace east, 350
const PIN_S=[382,PINNACLE.t[1][1],PINNACLE.z+PINNACLE.t[2][3]/2]     // Pinnacle south, 400
const PIN_N=[378,PINNACLE.t[1][1],PINNACLE.z-PINNACLE.t[2][3]/2]     // Pinnacle north, 400
const EXC=[308,EXCHANGE.t[0][1],EXCHANGE.z+EXCHANGE.t[1][3]/2]       // Exchange south, 312
// The Meridian's hanger: a truss cantilevered off Tower 266's roof (306) carries the ropes at 303.
const HANGER=[242,303,-224]
const HANGER_WALL=T266.x-T266.t[3][2]/2 // tier 3 west face

const STATIONS={
  hal:frame(HAL,[0,0,-1],HANGER,'back'),
  ost:frame(OST,[0,0,1],HANGER,'back'),
  sol:frame(SOL,[1,0,0],PIN_S,'left'),
  pinS:frame(PIN_S,[0,0,1],SOL,'back'),
  pinN:frame(PIN_N,[0,0,-1],EXC,'back'),
  exc:frame(EXC,[0,0,1],PIN_N,'back'),
}
// Lines: two stations, supports between, cabin count and lacquer.
export const LINES=[
  {name:'Meridian',a:STATIONS.hal,b:STATIONS.ost,via:[HANGER],cabins:4,lacquer:0x8d8478,trim:0xa8854c},
  {name:'Pinnacle',a:STATIONS.sol,b:STATIONS.pinS,via:[],cabins:2,lacquer:0x4a1420,trim:0xb8924e},
  {name:'Exchange',a:STATIONS.pinN,b:STATIONS.exc,via:[],cabins:4,lacquer:0x141821,trim:0xa8854c},
]
const NCAB=LINES.reduce((n,l)=>n+l.cabins,0)

// ── each line's loop: dense samples, arc length, speed and a time table ──────────────────────
function loop(line){
  const {a:A,b:B,via}=line,pts=[],zone=[],ap=[] // zone: -1 span, else metres from the station mouth; ap: metres from the door
  const push=(p,z,d=99)=>{const q=pts[pts.length-1];if(q&&len(sub(p,q))<1e-4)return;pts.push(p);zone.push(z);ap.push(d)}
  const span=(ends)=>{
    // Ropes rest on the hanger saddles; each bay sags as a shallow parabola (catenary).
    for(let k=0;k+1<ends.length;k++){
      const p=ends[k],q=ends[k+1],h=Math.hypot(q[0]-p[0],q[2]-p[2]),sag=SAG*h,n=Math.ceil(h/.5)
      for(let i=k?1:0;i<=n;i++){const u=i/n;push([p[0]+(q[0]-p[0])*u,p[1]+(q[1]-p[1])*u-4*sag*u*(1-u),p[2]+(q[2]-p[2])*u],-1)}
    }
  }
  const station=(S)=>{
    // In at the left mouth, round the wheel past the back door, out at the right mouth.
    const inn=add(add(S.M,S.r,-H),UP,RAIL),wl=add(S.W,S.r,-H),wr=add(S.W,S.r,H),out=add(add(S.M,S.r,H),UP,RAIL)
    const run=len(sub(inn,wl)),arc=Math.PI*H
    for(let i=1,n=Math.ceil(run/.5);i<=n;i++)push(add(inn,sub(wl,inn),i/n),run*i/n)
    let apex=-1
    for(let i=1,n=Math.ceil(arc/.5);i<=n;i++){const th=Math.PI*i/n
      push(add(add(S.W,S.r,-H*Math.cos(th)),S.f,-H*Math.sin(th)),run+arc*i/n,Math.abs(arc*(i/n-.5)));if(i===n>>1)apex=pts.length-1}
    for(let i=1,n=Math.ceil(run/.5);i<=n;i++)push(add(wr,sub(out,wr),i/n),run*(1-i/n))
    return apex
  }
  const side=(S,s)=>add(add(S.M,S.r,s*H),UP,RAIL)
  // Supports: each takes the right/left rope at its own across-axis (the mean of the two bays).
  const sup=via.map((p,i)=>{const prev=i?via[i-1]:A.M,next=via[i+1]||B.M;const f=flat(sub(next,prev));return{p,r:right(f)}})
  span([side(A,1),...sup.map(s=>add(s.p,s.r,H)),side(B,-1)])
  const apexB=station(B)
  span([side(B,1),...sup.slice().reverse().map(s=>add(s.p,s.r,-H)),side(A,-1)])
  const apexA=station(A)
  // Close the loop: the last sample is A's right mouth, which is also the first.
  pts.pop();zone.pop();ap.pop()
  const n=pts.length,S=new Float64Array(n+1),tArr=new Float64Array(n+1),dwell=new Float64Array(n+1)
  const speed=i=>zone[i%n]<0?V_ROPE:(V_SLOW+(V_ROPE-V_SLOW)*(1-smooth(0,RAMP,zone[i%n])))*(.14+.86*smooth(0,4,ap[i%n]))
  for(let i=1;i<=n;i++){
    const d=len(sub(pts[i%n],pts[i-1]))
    S[i]=S[i-1]+d
    tArr[i]=tArr[i-1]+dwell[i-1]+d/(.5*(speed(i-1)+speed(i)))
    if(i===apexA||i===apexB)dwell[i]=DWELL
  }
  const P=tArr[n]+dwell[n]
  return {pts,zone,S,tArr,dwell,n,P,length:S[n]}
}
function smooth(a,b,x){const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
for(const l of LINES)l.loop=loop(l)

// Arc position s (m) along a loop at time t (s), wrapped.
function arcAt(lp,t){
  t=((t%lp.P)+lp.P)%lp.P
  let lo=0,hi=lp.n
  while(hi-lo>1){const m=(lo+hi)>>1;if(lp.tArr[m]<=t)lo=m;else hi=m}
  const go=lp.tArr[lo]+lp.dwell[lo]
  if(t<=go)return lp.S[lo]
  return lp.S[lo]+(lp.S[hi]-lp.S[lo])*Math.min(1,(t-go)/Math.max(1e-6,lp.tArr[hi]-go))
}
function pointAt(lp,s,out=[0,0,0]){
  s=((s%lp.length)+lp.length)%lp.length
  let lo=0,hi=lp.n
  while(hi-lo>1){const m=(lo+hi)>>1;if(lp.S[m]<=s)lo=m;else hi=m}
  const a=lp.pts[lo],b=lp.pts[hi%lp.n],k=(s-lp.S[lo])/Math.max(1e-6,lp.S[hi]-lp.S[lo])
  out[0]=a[0]+(b[0]-a[0])*k;out[1]=a[1]+(b[1]-a[1])*k;out[2]=a[2]+(b[2]-a[2])*k
  return out
}
function zoneAt(lp,s){
  s=((s%lp.length)+lp.length)%lp.length
  let lo=0,hi=lp.n
  while(hi-lo>1){const m=(lo+hi)>>1;if(lp.S[m]<=s)lo=m;else hi=m}
  return lp.zone[lo]
}
// Signed arc difference b-a on a loop.
const arcDiff=(lp,a,b)=>{let d=b-a;if(d>lp.length/2)d-=lp.length;if(d<-lp.length/2)d+=lp.length;return d}

// Pendulum: the cabin hangs ~4.6 m below its grip (period ~4.3 s), lightly damped. Its swing along
// the rope is the cabin's own acceleration passed through that pendulum, so it leans back as it
// leaves a station, swings forward as it brakes, and rocks a few times after each.
const G=9.8,OMEGA=Math.sqrt(G/4.6),ZETA=.13,OMEGA_D=OMEGA*Math.sqrt(1-ZETA*ZETA)
const TAP=.2,TAPS=45
const KERNEL=Array.from({length:TAPS},(_,k)=>{const tau=(k+.5)*TAP;return OMEGA*OMEGA/OMEGA_D*Math.exp(-ZETA*OMEGA*tau)*Math.sin(OMEGA_D*tau)*TAP})

// Every cabin's pose at time t: grip position, heading, swing along (pitch) and across (roll).
export function cabinPoses(t,out=[]){
  let i=0
  const p=[0,0,0],q=[0,0,0],r=[0,0,0]
  for(const line of LINES){const lp=line.loop
    for(let j=0;j<line.cabins;j++,i++){
      const off=j*lp.P/line.cabins,tt=t+off
      const s=arcAt(lp,tt)
      pointAt(lp,s,p);pointAt(lp,s+2.5,q);pointAt(lp,s-2.5,r)
      let dx=q[0]-r[0],dz=q[2]-r[2];const dl=Math.hypot(dx,dz)||1;dx/=dl;dz/=dl
      // Along-swing: convolve the past acceleration with the pendulum's response.
      let pitch=0,vPrev=arcDiff(lp,arcAt(lp,tt-TAP),s)/TAP
      for(let k=0;k<TAPS;k++){
        const s1=arcAt(lp,tt-(k+1)*TAP),s2=arcAt(lp,tt-(k+2)*TAP)
        const v=arcDiff(lp,s2,s1)/TAP,a=(vPrev-v)/TAP
        pitch+=KERNEL[k]*(-.75*a/G);vPrev=v
      }
      // Across-swing: the shared wind (stronger with height), sheltered under a station canopy.
      const z=zoneAt(lp,s),open=z<0?1:1-smooth(0,6,z)*.8
      const w=windAt(p[0],p[1],p[2],t),g=windGust(p[0],p[2],t)
      const across=w[0]*-dz+w[2]*dx,along=w[0]*dx+w[2]*dz
      const ph=i*2.399
      let roll=-(.06*across+(.012+.03*g)*Math.sin(OMEGA_D*t+ph)+.006*Math.sin(2.7*t+ph*3.1))*open
      pitch+=(.012*along+(.006+.014*g)*Math.sin(OMEGA_D*1.07*t+ph*1.7))*open
      out[i]={p:[p[0],p[1],p[2]],d:[dx,dz],pitch,roll,s,line,inStation:z>=0}
    }
  }
  return out
}

// ── station drawing (quads only: one draw call, solid) ────────────────────────────────────────
const C={ivory:0x857c70,ivory2:0x8d8478,bone:0x968c7f,brass:0x7d5f2c,gold:GILT,slate:0x1f2333,
  night:0x151a28,champ:0xc8904e,ink:0x0b0e17,wine:0x5a1622,iron:0x16141a,moon:0xe4ecff,red:0xff5535}
const moonHalo=0xcfdcff,champHalo=0xffc27a

export function stations(draw){
  const quad=(a,b,c,d,col,lit=false)=>draw.quad(a,b,c,d,col,lit)
  const glow=(p,r,c,k)=>draw.glow(p[0],p[1],p[2],r,c,k)
  // A quad whose face turns away from `from` (a point inside the solid it skins).
  function face(a,b,c,d,col,lit,from){
    const n=cross(sub(b,a),sub(c,a)),m=[(a[0]+c[0])/2,(a[1]+c[1])/2,(a[2]+c[2])/2]
    if(dot(n,sub(m,from))>=0)quad(a,b,c,d,col,lit);else quad(b,a,d,c,col,lit)
  }
  // An oriented box: centre and three half-axis vectors.
  function obox(c,U,V,W,col,lit=false){
    for(const [A,Bv,Cv] of[[U,V,W],[V,W,U],[W,U,V]])for(const s of[-1,1]){
      const q=(a,b)=>add(add(add(c,A,s),Bv,a),Cv,b)
      face(q(-1,-1),q(1,-1),q(1,1),q(-1,1),col,lit,c)
    }
  }
  function beam(p0,p1,w,h,col){
    const d=sub(p1,p0),f=unit(d),l=len(d)
    let s=cross(f,UP);if(len(s)<1e-3)s=[1,0,0];s=unit(s)
    const v=cross(s,f)
    obox(add(p0,d,.5),[f[0]*l/2,f[1]*l/2,f[2]*l/2],[v[0]*h/2,v[1]*h/2,v[2]*h/2],[s[0]*w/2,s[1]*w/2,s[2]*w/2],col)
  }
  // Evening dress, as sky.js draws its guests.
  function guest(P,gown,col,X){
    const b=(a,c,w,h,d,k)=>obox(add(add(P,X.f,a),UP,c),[X.f[0]*d/2,0,X.f[2]*d/2],[0,h/2,0],[X.r[0]*w/2,0,X.r[2]*w/2],k)
    if(gown){b(0,.45,.62,.9,.55,col);b(0,1.05,.4,.5,.32,col);b(0,1.38,.26,.18,.22,C.bone)}
    else{b(0,.42,.3,.84,.22,C.ink);b(0,1.08,.44,.56,.28,C.ink);b(.12,1.12,.12,.36,.1,C.bone)}
    b(0,1.58,.17,.22,.17,0x3a2a24)
    if(gown)b(0,1.72,.2,.08,.2,C.gold);else b(0,1.72,.22,.06,.22,C.ink)
  }
  function moonLamp(P,h=3.4,r=2.6,k=.55){
    beam(P,add(P,UP,h),.12,.12,C.brass)
    obox(add(P,UP,h+.2),[.21,0,0],[0,.21,0],[0,0,.21],C.moon,true);glow(add(P,UP,h+.2),r,moonHalo,k)
  }

  for(const S of Object.values(STATIONS)){
    const {B,f,r,wall}=S
    const at=(a,b,c)=>add(add(add(B,f,a),r,b),UP,c)
    // An oriented box in station coordinates: a along the deck, b across, c up.
    const sb=(a,b,c,ha,hb,hc,col,lit)=>obox(at(a,b,c),[f[0]*ha,0,f[2]*ha],[0,hc,0],[r[0]*hb,0,r[2]*hb],col,lit)
    const bay=wall==='left'?-1:0
    // Deck, buried 3 m into the tower at the back (or along its left edge).
    sb((L-3)/2,bay*1.5,-.7,(L+3)/2,WD+Math.abs(bay)*1.5,.7,C.ivory)
    // Gilt fascia round the free edges, a slate step beneath it.
    sb(L+.06,0,-.32,.08,WD+.06,.32,C.gold)
    for(const s of wall==='left'?[1]:[-1,1])sb(L/2,s*(WD+.06),-.32,L/2,.08,.32,C.gold)
    sb(L-.4,0,-1.55,.5,WD-.4,.18,C.slate)
    // Stepped Deco corbels carry the cantilever back to the stone.
    if(wall==='back'){
      for(const b of[-WD+1.1,-WD*.33,WD*.33,WD-1.1])for(let k=0;k<3;k++){
        const reach=L*(.86-k*.27),dep=1.5+k*1.7
        sb(reach/2-1,b,-1.4-dep/2-k*.2,reach/2+1,.55-k*.08,dep/2,k%2?C.slate:C.ivory2)}
    }else{
      for(const a of[1.5,L*.36,L*.64,L-1.5])for(let k=0;k<3;k++){
        const reach=2*WD*(.86-k*.27),dep=1.5+k*1.7
        sb(a,-WD-1+reach/2,-1.4-dep/2-k*.2,.55-k*.08,reach/2+1,dep/2,k%2?C.slate:C.ivory2)}
    }
    // A keel of three receding slabs under the mouth: the stage reads as a prow from below.
    for(let k=0;k<3;k++)sb(L-3-k*2.2,0,-2.1-k*1.1,2.6-k*.5,WD*(.62-k*.15),.55,k===1?C.gold:C.ivory2)
    // Brass lane inlays on the deck where the cabins glide in.
    for(const s of[-1,1])for(const e of[-1.6,1.6])sb((WHEEL+L)/2,s*H+e,.015,(L-WHEEL)/2,.06,.02,C.gold)
    // Parapets: an ivory wall with gilt coping along the open sides and the mouth's platform ends.
    const wallRun=(a0,b0,a1,b1)=>{const m=[(a0+a1)/2,(b0+b1)/2],l=Math.hypot(a1-a0,b1-b0)/2
      const along=a1!==a0,ha=along?l:.14,hb=along?.14:l
      sb(m[0],m[1],.5,ha,hb,.5,C.ivory2);sb(m[0],m[1],1.04,ha+.08,hb+.08,.05,C.gold)
      sb(m[0],m[1],.32,ha+.01,hb+.01,.035,C.gold)}
    for(const s of wall==='left'?[1]:[-1,1])wallRun(.3,s*(WD-.2),L-.2,s*(WD-.2))
    for(const s of[-1,1])wallRun(L-.2,s*(H+1.95),L-.2,s*(WD-.2))
    wallRun(L-.2,-(H-1.95),L-.2,H-1.95)
    if(wall==='left')wallRun(.3,-(WD-.2),.3,WD-.2)
    // The portal at the mouth: twin stepped pylons and a stepped lintel, a gilt sunburst over it.
    for(const s of[-1,1]){sb(L-.6,s*(WD-.9),3.2,.68,.68,3.2,C.ivory);sb(L-.6,s*(WD-.9),8.3,.52,.52,1.95,C.ivory)
      sb(L-.6,s*(WD-.9),6.45,.72,.72,.08,C.gold);sb(L-.6,s*(WD-.9),10.32,.62,.62,.12,C.gold);sb(L-.6,s*(WD-.9),.2,.82,.82,.2,C.slate)}
    sb(L-.45,0,10.75,.75,WD+.4,.35,C.ivory2);sb(L-.4,0,11.35,.62,WD-.6,.25,C.gold);sb(L-.35,0,11.85,.5,WD-1.8,.25,C.ivory)
    {const c=at(L+.12,0,12.1),N=9
      for(let i=0;i<N;i++){const a0=Math.PI*(i+.1)/N,a1=Math.PI*(i+.9)/N,R=3.3
        const p=(a,rr)=>add(add(c,r,Math.cos(a)*rr),UP,Math.sin(a)*rr)
        face(p(a0,.9),p(a1,.9),p(a1,R*(i%2?.78:1)),p(a0,R*(i%2?.78:1)),i%2?C.gold:C.brass,false,add(c,f,-1))}
      for(let i=0;i<6;i++){const a0=Math.PI*i/6,a1=Math.PI*(i+1)/6
        const p=(a,rr)=>add(add(c,r,Math.cos(a)*rr),UP,Math.sin(a)*rr)
        face(p(a0,0),p(a1,0),p(a1,.85),p(a0,.85),0xe8b070,100.3,add(c,f,-1))}}
    // Slim fluted columns along the open sides: base, shaft, gilt capital.
    for(const a of[.9,6.8,12.9])for(const s of[-1,1])if(!(wall==='left'&&s<0)){
      sb(a,s*(WD-.6),.25,.42,.42,.25,C.slate);sb(a,s*(WD-.6),5.2,.27,.27,4.95,C.ivory2)
      for(const e of[-1,1])sb(a+e*.2,s*(WD-.6),5.2,.035,.29,4.7,C.bone)
      sb(a,s*(WD-.6),10.05,.42,.42,.2,C.gold)}
    // Canopy: a deep ivory fascia with gilt bands, two stepped slabs over it, a gilt crown fin.
    sb((L-1)/2+.2,0,10.6,(L+1.4)/2,WD+.6,.2,C.ivory2)
    for(const s of[-1,1]){if(!(wall==='left'&&s<0)){sb((L-1)/2+.2,s*(WD+.62),10.85,(L+1.4)/2,.12,.45,C.ivory);sb((L-1)/2+.2,s*(WD+.7),10.45,(L+1.4)/2,.06,.05,C.gold)}}
    sb((L-1)/2,0,11.2,(L-3.4)/2,WD-1.2,.22,C.ivory)
    sb((L-1)/2,0,11.62,(L-8)/2,WD-3,.2,C.bone)
    sb((L-1)/2,0,12.4,(L-12)/2,.28,.6,C.gold);sb((L-1)/2,0,13.25,(L-15)/2,.22,.28,C.gold)
    // The soffit: a broad lamp-lit ceiling, so the stage glows when seen from below.
    face(at(-.8,-WD-.4,10.38),at(L+.4,-WD-.4,10.38),at(L+.4,WD+.4,10.38),at(-.8,WD+.4,10.38),0xa8703c,100.25,at(L/2,0,11))
    // The back: a lit glass door in a stepped gilt surround, a lit window each side.
    if(wall==='back'){
      face(at(.05,-1.6,0),at(.05,1.6,0),at(.05,1.6,4.4),at(.05,-1.6,4.4),C.champ,true,at(-1,0,2))
      for(let j=0;j<3;j++)sb(.12+j*.08,0,4.75+j*.45,.12,2.2-j*.5,.22,j===1?C.gold:C.ivory2)
      for(const s of[-1,1]){sb(.12,s*2.05,2.3,.12,.22,2.3,C.gold)
        face(at(.05,s*4.2-.7,1.6),at(.05,s*4.2+.7,1.6),at(.05,s*4.2+.7,5.6),at(.05,s*4.2-.7,5.6),C.champ,true,at(-1,s*4.2,3))}
    }else{
      // Along the face: a lit door and windows on the left wall, an ivory screen closing the back.
      const wx=-WD-.55
      for(const a of[L*.32,L*.62]){
        face(at(a-1.4,wx,0),at(a+1.4,wx,0),at(a+1.4,wx,4.2),at(a-1.4,wx,4.2),C.champ,true,at(a,wx-1,2))
        sb(a,wx+.12,4.6,1.9,.12,.22,C.gold)}
      sb(-.2,0,5.2,.3,WD,5.2,C.ivory2)
      for(const s of[-3.6,0,3.6])face(at(.12,s-1,1.4),at(.12,s+1,1.4),at(.12,s+1,7.4),at(.12,s-1,7.4),C.champ,true,at(-1,s,4))
    }
    // The bullwheel under the canopy: a brass rim on spokes, hung from a drive shaft.
    {const c=at(WHEEL,0,RAIL+.12),N=28
      for(let i=0;i<N;i++){const a0=2*Math.PI*i/N,a1=2*Math.PI*(i+1)/N
        const p=(a,rr,h)=>add(add(add(c,f,Math.cos(a)*rr),r,Math.sin(a)*rr),UP,h)
        face(p(a0,H-.06,-.22),p(a1,H-.06,-.22),p(a1,H-.06,.22),p(a0,H-.06,.22),C.gold,false,c)
        face(p(a0,H-.5,.22),p(a1,H-.5,.22),p(a1,H-.06,.22),p(a0,H-.06,.22),C.brass,false,add(c,UP,-1))}
      for(let i=0;i<8;i++){const a=Math.PI*i/4;beam(c,add(add(c,f,Math.cos(a)*(H-.3)),r,Math.sin(a)*(H-.3)),.16,.16,C.brass)}
      sb(WHEEL,0,RAIL+.12,.55,.55,.3,C.brass);sb(WHEEL,0,(RAIL+10.4)/2+.2,.22,.22,(10.4-RAIL)/2,C.iron)
      sb(WHEEL,0,9.6,1.4,1.4,.7,C.slate)}
    // Mouth sheaves: small wheels under each rope where it leaves the stage.
    for(const s of[-1,1]){const c=at(L-.7,s*H,RAIL-.42)
      beam(add(c,UP,.3),at(L-.7,s*H*.72,10.4),.12,.12,C.brass)
      for(const da of[-.45,.45]){const w=add(c,f,da)
        for(let i=0;i<8;i++){const a0=2*Math.PI*i/8,a1=2*Math.PI*(i+1)/8,R=.3
          const p=a=>add(add(w,f,Math.cos(a)*R),UP,Math.sin(a)*R)
          face(w,p(a0),p(a1),w,C.gold,false,add(w,r,-1))}}
      sb(L-.7,s*H,RAIL-.78,.75,.09,.08,C.brass)}
    // Lamps: moon lamps at the deck corners, lanterns hung above the island, the portal lamps,
    // and a broad warm wash so the stage reads from the Terrace.
    for(const a of[.9,L-.45])for(const s of[-1,1])if(!(wall==='left'&&s<0&&a<1))moonLamp(at(a,s*(WD-.3),0))
    for(const a of[L*.45,L*.75]){const p=at(a,0,8.1)
      beam(p,at(a,0,10.4),.06,.06,C.brass);obox(p,[.3,0,0],[0,.38,0],[0,0,.3],C.champ,true);glow(p,3.4,champHalo,.6)}
    for(const s of[-1,1])glow(at(L+.1,s*(WD-.9),7.4),2.2,champHalo,.55)
    glow(at(L*.55,0,5.2),9,champHalo,.32)
    // Guests waiting in evening dress.
    let seed=Math.round(B[0]*7+B[2]*3)>>>0
    const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
    const cols=[C.wine,0x24304a,C.bone,0x3b2440]
    for(let g=0;g<4;g++){const a=9+rnd()*8,b=g<2?(g?-1:1)*(WD-1.6):(rnd()-.5)*.8
      if(wall==='left'&&b<-WD+2)continue
      guest(at(a,b,0),g%2===0,cols[g],S)}
  }

  // ── the Meridian's hanger on Tower 266 ──────────────────────────────────────────────────────
  {const S=HANGER,lineDir=flat(sub(STATIONS.ost.M,STATIONS.hal.M)),r=right(lineDir)
    const roofY=T266.t[3][1],x0=HANGER_WALL+3.5,tipB=-(H-.4)
    const tip=add(S,r,tipB),z0=S[2]
    // Two Deco trusses, 2.4 m apart, from a stepped pedestal on the roof out over both ropes.
    for(const dz of[-1.25,1.25]){
      const bot=(x)=>[x,roofY+.2,z0+dz],top=(x)=>[x,roofY+2.4+(x-tip[0])/(x0-tip[0])*2.6,z0+dz]
      beam(bot(tip[0]),bot(x0),.7,.7,C.slate);beam(top(tip[0]),top(x0),.6,.6,C.brass)
      const n=8
      for(let i=0;i<=n;i++){const x=tip[0]+(x0-tip[0])*i/n
        beam(bot(x),top(x),.26,.26,C.brass)
        if(i<n){const x1=tip[0]+(x0-tip[0])*(i+1)/n;beam(i%2?bot(x):top(x),i%2?top(x1):bot(x1),.2,.2,C.gold)}}
    }
    for(let i=0;i<=4;i++){const x=tip[0]+(x0-tip[0])*i/4;beam([x,roofY+.2,z0-1.25],[x,roofY+.2,z0+1.25],.3,.3,C.slate)}
    // Pedestal on the roof, a stay to the mansard.
    for(let k=0;k<3;k++)obox([x0-1.2+k*.5,roofY+.4+k*.8,z0],[2-k*.45,0,0],[0,.4,0],[0,0,2.4-k*.4],k===1?C.gold:C.ivory)
    // Drop rods and sheave trains under each rope.
    for(const s of[-1,1]){
      const top=add(S,r,s*(H-.7)),y0=roofY+.2
      beam([top[0],y0,z0],[top[0],S[1]-.5,z0],.18,.18,C.brass)
      beam([top[0],S[1]-.5,z0],add(add(S,r,s*H),UP,-.5),.16,.16,C.brass)
      const c=add(add(S,r,s*H),UP,-.45)
      beam(add(c,lineDir,-2.6),add(c,lineDir,2.6),.22,.24,C.slate)
      for(const da of[-1.8,-.6,.6,1.8]){const w=add(add(c,lineDir,da),UP,.04)
        for(let i=0;i<8;i++){const a0=2*Math.PI*i/8,a1=2*Math.PI*(i+1)/8,R=.3
          const p=a=>add(add(w,lineDir,Math.cos(a)*R),UP,Math.sin(a)*R)
          face(w,p(a0),p(a1),w,C.gold,false,add(w,r,-1))}}
    }
    // Lamps: a red warning lamp at the tip, two warm lamps over the ropes.
    obox(add(tip,UP,roofY-S[1]+5.4),[.25,0,0],[0,.25,0],[0,0,.25],C.red,true);glow(add(tip,UP,roofY-S[1]+5.4),5,0xff4423,.6)
    for(const s of[-1,1])glow(add(add(S,r,s*H),UP,roofY-S[1]-.2),2.6,champHalo,.5)
  }
}

// ── cabins and ropes (one mesh) ───────────────────────────────────────────────────────────────
// Vertex layout: position, normal, info=(kind, cabin|radius, part, swing|side), tint, aux.
// kind 1 rope ribbon (position = centreline, normal = tangent, widened on screen, aux = arc m)
// kind 2 cabin part, in the cabin's frame: x along travel, y up from the grip, z outboard (right).
// Parts: 0 lacquer, 1 brass, 2 roof, 3 etched glass, 4 lit ceiling, 5 passenger, 6 crystal,
// 7 sunburst floor, 8 track rope, 9 haul rope, 10 curtain, 11 carpet, 12 glass, 13 lantern.
function collector(){
  const P=[],N=[],I=[],K=[],A=[]
  const vert=(p,n,info,t,aux)=>{P.push(p[0],p[1],p[2]);N.push(n[0],n[1],n[2]);I.push(info[0],info[1],info[2],info[3]);K.push(t[0],t[1],t[2]);A.push(aux)}
  return {P,N,I,K,A,vert}
}
const rgb=c=>[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255]
const lin=c=>rgb(c).map(v=>Math.pow(v,2.2)) // tints are lit in linear light, like the blimp

function cabin(G,idx,line,seed){
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const lac=rgb(line.lacquer).map(v=>v*.62),brass=lin(line.trim),roof=[.07,.05,.04]
  // A triangle with its own flat normal, or the normals given; wound so the face points along `out`.
  function tri(a,b,c,part,tint,swing,out,ns){
    let n=cross(sub(b,a),sub(c,a));const l=len(n)||1;n=[n[0]/l,n[1]/l,n[2]/l]
    if(out&&dot(n,out)<0){[b,c]=[c,b];if(ns)ns=[ns[0],ns[2],ns[1]];n=[-n[0],-n[1],-n[2]]}
    const info=[2,idx,part,swing];[a,b,c].forEach((p,k)=>G.vert(p,ns?ns[k]:n,info,tint,0))
  }
  const quad=(a,b,c,d,part,tint,swing,out,ns)=>{tri(a,b,c,part,tint,swing,out,ns&&[ns[0],ns[1],ns[2]]);tri(a,c,d,part,tint,swing,out,ns&&[ns[0],ns[2],ns[3]])}
  function box(c,hx,hy,hz,part,tint,swing=1,rot=0){
    const cs=Math.cos(rot),sn=Math.sin(rot),P=(x,y,z)=>[c[0]+x*cs-z*sn,c[1]+y,c[2]+x*sn+z*cs]
    for(const [ax,s] of[[0,1],[0,-1],[1,1],[1,-1],[2,1],[2,-1]]){
      const q=(u,v)=>{const p=[0,0,0];p[ax]=s;p[(ax+1)%3]=u;p[(ax+2)%3]=v;return P(p[0]*hx,p[1]*hy,p[2]*hz)}
      const ctr=q(0,0),out=sub(ctr,c)
      quad(q(-1,-1),q(1,-1),q(1,1),q(-1,1),part,tint,swing,out)}
  }
  function beam(p0,p1,w,part,tint,swing=1){
    const d=sub(p1,p0),f=unit(d),l=len(d)
    let s=cross(f,[1,0,0]);if(len(s)<1e-3)s=cross(f,UP);s=unit(s);const v=cross(s,f),c=add(p0,d,.5)
    const P=(a,b,e)=>add(add(add(c,f,a*l/2),s,b*w/2),v,e*w/2)
    for(const [A,B,Cc] of[[f,s,v],[s,v,f],[v,f,s]])void A,void B,void Cc
    const faces=[[[1,-1,-1],[1,1,-1],[1,1,1],[1,-1,1]],[[-1,-1,-1],[-1,1,-1],[-1,1,1],[-1,-1,1]],
      [[-1,1,-1],[1,1,-1],[1,1,1],[-1,1,1]],[[-1,-1,-1],[1,-1,-1],[1,-1,1],[-1,-1,1]],
      [[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1]]]
    for(const q of faces){const pts=q.map(([a,b,e])=>P(a,b,e)),m=pts.reduce((o,p)=>add(o,p,.25),[0,0,0])
      quad(...pts,part,tint,swing,sub(m,c))}
  }
  // The plan: a stadium, straight sides and round glass ends. 20 points, outward normals.
  const A=CAB.len,Bw=CAB.wid,st=A-Bw,O=[]
  for(let i=0;i<5;i++)O.push([-st+2*st*i/4,Bw])
  for(let i=1;i<6;i++){const t=Math.PI/2-Math.PI*i/6;O.push([st+Bw*Math.cos(t),Bw*Math.sin(t)])}
  for(let i=0;i<5;i++)O.push([st-2*st*i/4,-Bw])
  for(let i=1;i<6;i++){const t=-Math.PI/2-Math.PI*i/6;O.push([-st+Bw*Math.cos(t),Bw*Math.sin(t)])}
  const nrm=([x,z])=>Math.abs(x)<=st+1e-6?[0,0,Math.sign(z)]:unit([x-Math.sign(x)*st,0,z])
  const at=([x,z],y,s)=>[x*s,y,z*s]
  // A ring of quads between two heights; normals radial (smooth), tilted by the slope.
  function ring(y0,s0,y1,s1,part,tint,every=1,skip=()=>false){
    for(let i=0;i<O.length;i+=every){const j=(i+every)%O.length;if(skip(i))continue
      const a=at(O[i],y0,s0),b=at(O[j],y0,s0),c=at(O[j],y1,s1),d=at(O[i],y1,s1)
      const tilt=(s0-s1)*Bw/Math.max(.05,Math.abs(y1-y0))
      const na=unit(add(nrm(O[i]),UP,tilt)),nb=unit(add(nrm(O[j]),UP,tilt))
      quad(a,b,c,d,part,tint,1,add(nrm(O[i]),nrm(O[j])),[na,nb,nb,na])}
  }
  function fan(y,s,part,tint,up){for(let i=0;i<O.length;i++){const j=(i+1)%O.length
    tri([0,y,0],at(O[i],y,s),at(O[j],y,s),part,tint,1,[0,up,0],[[0,up,0],[0,up,0],[0,up,0]])}}
  const Y=CAB
  // Interior first (drawn before the glass): carpet, lit ceiling, passengers, chandelier, curtains.
  fan(Y.floor+.01,.97,11,[.3,.06,.05],1)
  fan(Y.lintel-.02,.97,4,[1,.8,.55],-1)
  const people=2+Math.floor(rnd()*3),dress=[[.32,.05,.07],[.06,.09,.16],[.55,.5,.44],[.2,.08,.18],[.03,.03,.04]]
  for(let k=0;k<people;k++){
    const x=-1.7+3.4*(k+.2+rnd()*.6)/people,z=(rnd()-.5)*1.3,rot=rnd()*6.28,f=Y.floor,gown=rnd()<.55
    const b=(dx,y,hx,hy,hz,tint)=>box([x+dx*Math.cos(rot),f+y,z+dx*Math.sin(rot)],hx,hy,hz,5,tint,1,rot)
    if(gown){const c=dress[Math.floor(rnd()*4)]
      b(0,.45,.31,.45,.28,c);b(0,1.05,.2,.25,.16,c);b(0,1.38,.13,.09,.11,[.62,.5,.4]);b(0,1.72,.1,.04,.1,[.6,.42,.15])}
    else{b(0,.42,.15,.42,.11,[.02,.02,.025]);b(0,1.08,.22,.28,.14,[.02,.02,.025]);b(.1,1.12,.06,.18,.05,[.62,.6,.56])
      b(0,1.78,.1,.1,.1,[.015,.015,.02])}
    b(0,1.58,.085,.11,.085,[.25,.15,.1])
  }
  {const y=Y.lintel-.32;beam([0,Y.lintel,0],[0,y,0],.04,1,brass)
    for(let i=0;i<8;i++){const a=i*Math.PI/4,b=a+Math.PI/4;beam([.3*Math.cos(a),y,.3*Math.sin(a)],[.3*Math.cos(b),y,.3*Math.sin(b)],.04,1,brass)}
    for(let i=0;i<7;i++){const a=i*Math.PI*2/6;const r=i<6?.24:0;box([r*Math.cos(a),y-.12-(i<6?0:.08),r*Math.sin(a)],.035,.07,.035,6,[1,1,1])}}
  // Curtains: gathered at both sides of most lights, a few drawn; lamp-lit, they glow cream.
  for(let i=0;i<O.length;i++){const j=(i+1)%O.length,a=at(O[i],0,.94),b=at(O[j],0,.94),x=rnd()
    const panel=(u0,u1)=>{const p=k=>[a[0]+(b[0]-a[0])*k,0,a[2]+(b[2]-a[2])*k]
      const m=p(u0),e=p(u1);quad([m[0],Y.sill,m[2]],[e[0],Y.sill,e[2]],[e[0],Y.lintel-.04,e[2]],[m[0],Y.lintel-.04,m[2]],10,[1,.86,.62],1,nrm(O[i]))}
    if(x<.16)panel(0,1);else if(x<.75){panel(0,.24);panel(.76,1)}}
  // The shell: keel, brass skirt, lacquer dado, brass sill, etched glass, mullions, frieze, roof.
  fan(Y.keel,.86,7,[1,.6,.25],-1)
  ring(Y.keel,.86,Y.keel+.18,1,1,brass)
  ring(Y.keel+.18,1,Y.sill-.05,1,0,lac)
  ring(Y.sill-.05,1.025,Y.sill+.05,1.025,1,brass)
  ring(Y.sill+.05,1,Y.sill+.5,1,3,[1,.66,.34])
  ring(Y.sill+.5,1.01,Y.sill+.56,1.01,1,brass)
  for(const p of O){const q=at(p,0,1.005);box([q[0],(Y.sill+Y.lintel)/2,q[2]],.045,(Y.lintel-Y.sill)/2,.045,1,brass)}
  ring(Y.lintel,1,Y.eave-.06,1,0,lac)
  ring(Y.eave-.06,1.04,Y.eave+.04,1.04,1,brass)
  ring(Y.eave+.04,1.04,Y.eave+.22,.97,2,roof)
  ring(Y.eave+.22,.97,Y.top,.78,2,roof)
  fan(Y.top,.78,2,roof,1)
  // Roof crest, end lanterns, a little brass number plate on each flank.
  box([0,Y.top+.13,0],1.3,.13,.18,1,brass);box([0,Y.top+.3,0],.8,.06,.12,0,lac)
  for(const s of[-1,1]){box([s*(A+.08),Y.eave-.3,0],.08,.16,.1,13,[1,.8,.5]);box([s*(A+.08),Y.eave-.1,0],.11,.04,.13,1,brass)
    box([s*.2,Y.sill-.45,s>0?Bw+.02:-Bw-.02],.32,.1,.015,1,brass)}
  // The hanger: a brass C on the outboard side from the grip down to the roof crest; the grip.
  {const P=[[0,.12,0],[0,.34,.38],[0,.02,.92],[0,-.6,1.08],[0,-2.1,1.08],[0,-2.6,.82],[0,-2.82,.38],[0,Y.top+.3,0]]
    for(let i=0;i+1<P.length;i++)beam(P[i],P[i+1],.22,1,brass)
    // A stepped Deco fan plate where the arm meets the crest, a lamp on the arm's knee.
    for(let k=0;k<3;k++)box([0,Y.top+.42+k*.13,.14-k*.05],.42-k*.12,.065,.05,1,brass)
    box([0,-1.35,1.18],.07,.18,.07,13,[1,.8,.5]);box([0,-1.13,1.18],.1,.04,.1,1,brass)}
  box([0,.22,0],.48,.13,.16,1,brass,0);box([0,.08,.24],.36,.12,.07,1,brass,0)
  // Glass last: the upper lights, curved round the ends, clear enough to see the room.
  ring(Y.sill+.56,1,Y.lintel,1,12,[1,1,1])
}

function ribbons(G,line){
  const lp=line.loop,step=i=>lp.zone[i]<0?4:1
  for(const [dy,r,part] of[[0,.16,8],[-.42,.075,9]]){
    let i=0
    while(i<lp.n){const j=Math.min(lp.n,i+step(i))
      const a=lp.pts[i],b=lp.pts[j%lp.n],ta=unit(sub(lp.pts[(i+1)%lp.n],lp.pts[(i-1+lp.n)%lp.n])),tb=unit(sub(lp.pts[(j+1)%lp.n],lp.pts[(j-1+lp.n)%lp.n]))
      const A=[a[0],a[1]+dy,a[2]],B=[b[0],b[1]+dy,b[2]],sa=lp.S[i],sb=lp.S[j]
      const v=(p,t,s,aux)=>G.vert(p,t,[1,r,part,s],[0,0,0],aux)
      v(A,ta,-1,sa);v(B,tb,-1,sb);v(B,tb,1,sb);v(A,ta,-1,sa);v(B,tb,1,sb);v(A,ta,1,sa)
      i=j}
  }
}

const poseGLSL=`
 uniform vec4 gondA[${NCAB}],gondB[${NCAB}];
 vec3 gondSwing(vec3 p,vec4 B){
  float cr=cos(B.w),sr=sin(B.w);p=vec3(p.x,p.y*cr-p.z*sr,p.y*sr+p.z*cr);
  float cp=cos(B.z),sp=sin(B.z);return vec3(p.x*cp-p.y*sp,p.x*sp+p.y*cp,p.z);
 }
 vec3 gondFrame(vec3 p,vec4 B){return vec3(B.x,0.,B.y)*p.x+vec3(0.,p.y,0.)+vec3(-B.y,0.,B.x)*p.z;}
`

function cabinMaterial(uni){
  return new T.ShaderMaterial({uniforms:uni,side:T.DoubleSide,transparent:true,
  vertexShader:`attribute vec4 info;attribute vec3 tint;attribute float aux;uniform float gondPx;
  ${poseGLSL}
  varying vec3 vW,vN,vL,vT;varying vec4 vI;varying float vA,vCov;
  void main(){
   vec3 p=position,n=normal;vL=p;vI=info;vT=tint;vA=aux;vCov=1.;
   if(info.x<1.5){
    // Rope: a ribbon turned to the eye, never thinner than ~.8 px; coverage carries the rest.
    vec3 Tg=normalize(normal),toC=cameraPosition-p;float d=length(toC);vec3 V=toC/d;
    vec3 S=cross(Tg,V);float sl=length(S);S=sl>1e-5?S/sl:vec3(0.,1.,0.);
    float mpp=2.*d/(projectionMatrix[1][1]*gondPx);
    float w=max(info.y,.9*mpp);vCov=clamp(info.y/w*1.8,0.,1.);
    p+=S*w*info.w;
    vec3 f=normalize(V-Tg*dot(V,Tg));n=normalize(f*.75+S*info.w*.66);
   }else{
    int i=int(info.y+.5);vec4 A=gondA[i],B=gondB[i];
    if(info.w>.5){p=gondSwing(p,B);n=gondSwing(n,B);}
    p=A.xyz+gondFrame(p,B);n=gondFrame(n,B);
   }
   vW=p;vN=n;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,
  fragmentShader:`uniform vec3 moon;uniform float clock;
  varying vec3 vW,vN,vL,vT;varying vec4 vI;varying float vA,vCov;
  ${busGLSL}
  void main(){
   float part=vI.z;
   vec3 N=normalize(vN),V=normalize(cameraPosition-vW);
   bool inner=!gl_FrontFacing&&vI.x>1.5;
   if(dot(N,V)<0.)N=-N;
   float nv=max(0.,dot(N,V));
   vec3 base=vT,emit=vec3(0.);float shine=1.,alpha=1.,room=0.;
   if(vI.x<1.5){
    // Rope: dark tarred steel, the red sky along its crown, glints riding the moving haul rope.
    base=vec3(.045,.04,.038);shine=2.4;alpha=vCov;
    float g=pow(max(0.,sin((vA-clock*${V_ROPE.toFixed(1)})*.55)),60.)*step(8.5,part);
    emit=vec3(1.,.7,.4)*g*.55+vec3(.3,.07,.04)*pow(max(0.,N.y),3.)*.3;
   }else if(part<.5){
    if(inner){base=vec3(.34,.16,.08);room=1.;}
    else{
     // Lacquer with three brass speed lines that step back along the flank.
     float y=vL.y-(${CAB.keel.toFixed(2)}),ax=abs(vL.x),l=0.;
     for(int k=0;k<3;k++){float yy=.48+float(k)*.17;l=max(l,(1.-smoothstep(.02,.02+fwidth(y)*1.5,abs(y-yy)))*step(ax,${(CAB.len-.5).toFixed(2)}-float(k)*.45));}
     base=mix(base,vec3(.5,.33,.12),l*step(vL.y,${(CAB.sill-.1).toFixed(2)}));shine=1.4;
    }
   }else if(part<1.5){shine=2.6;
   }else if(part<2.5){
    // Roof: lacquer on fine brass ribs.
    float rb=1.-smoothstep(.012,.03,abs(fract(vL.x/.45)-.5)*.45);base=mix(base,vec3(.36,.24,.09),rb*.6);shine=1.2;
   }else if(part<3.5){
    // Etched glass: a Deco fan in every light, lamp-lit from inside.
    float u=fract(atan(vL.z,vL.x)*3.18),v=(vL.y-(${CAB.sill.toFixed(2)}))/.5;
    float fan=.5+.5*cos(atan(u-.5,v+.2)*14.);
    emit=vec3(1.,.6,.28)*(.42+.3*fan)*(inner?.7:1.);base=vec3(0.);
   }else if(part<4.5){
    // The ceiling: coffered and lamp-lit, the warmest thing in the cabin.
    float co=max(smoothstep(.42,.48,abs(fract(vL.x/.7)-.5)),smoothstep(.42,.48,abs(fract(vL.z/.7)-.5)));
    emit=vec3(1.,.72,.42)*(.75-.35*co)*(1.-.35*smoothstep(.6,2.6,length(vL.xz)));base=vec3(0.);
   }else if(part<5.5){room=1.;
   }else if(part<6.5){emit=vec3(1.4,1.15,.85);base=vec3(0.);
   }else if(part<7.5){
    // The floor is a sunburst of amber glass, for whoever looks up.
    float a=atan(vL.z,vL.x)/6.2831853*24.,r=length(vL.xz*vec2(.55,1.));
    float ray=smoothstep(.35,.5,abs(fract(a)-.5)*2.);
    emit=mix(vec3(.5,.2,.06),vec3(1.,.62,.26),ray)*(.55+.45*smoothstep(1.4,.1,r));base=vec3(0.);
   }else if(part<10.5){
    float fold=.75+.25*sin(vL.x*31.+vL.z*29.);emit=vec3(1.,.8,.52)*.62*fold;base=vec3(0.);
   }else if(part<11.5){room=1.;
   }else if(part<12.5){
    // Glass: the red sky and the city's lamps in it, clear at a glance.
    vec3 R=reflect(-V,N);
    vec3 sky=mix(vec3(.05,.03,.035),vec3(.62,.14,.08),smoothstep(-.25,.45,R.y));
    float fr=pow(1.-nv,3.);alpha=.06+.45*fr;
    vec3 c=sky+vec3(.6,.62,.75)*pow(max(0.,dot(R,moon)),40.)*.5;
    gl_FragColor=vec4(bus(c,vW,N),alpha);return;
   }else{emit=vec3(1.5,1.,.6);base=vec3(0.);}
   vec3 c;
   if(room>.5){
    // Inside: everything lit warm by the chandelier, the far side a little darker.
    float k=.75+.35*smoothstep(${(CAB.floor).toFixed(2)},${(CAB.lintel).toFixed(2)},vL.y);
    c=base*vec3(1.,.64,.34)*1.7*k;
   }else{
    c=base*(.32+vec3(1.6,.55,.5)*max(0.,N.y)+vec3(1.1,.7,.4)*max(0.,-N.y)*.75+vec3(.85,.9,1.15)*max(0.,dot(N,moon))*.8);
    vec3 R=reflect(-V,N);
    c+=vec3(.55,.5,.55)*pow(max(0.,dot(R,moon)),24.)*.12*shine;
    c+=vec3(.6,.16,.08)*pow(max(0.,R.y),6.)*.05*shine;
    c+=vec3(.3,.07,.05)*pow(1.-nv,4.)*.5*max(.2,N.y+.5);
   }
   c+=emit;
   gl_FragColor=vec4(bus(c,vW,N),alpha);
  }`})
}

// The cabins' lights: chandelier, the soft glow round each car, end lanterns, the lit belly.
function lightMaterial(uni){
  return new T.ShaderMaterial({uniforms:uni,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:`attribute vec4 hc,hk;attribute float hcab;uniform float gondPx;
  ${poseGLSL}
  varying vec2 q;varying vec4 k;varying vec3 wc;
  void main(){
   int i=int(hcab+.5);vec4 A=gondA[i],B=gondB[i];
   vec3 c=A.xyz+gondFrame(gondSwing(hc.xyz,B),B);wc=c;
   vec4 v=viewMatrix*vec4(c,1.);
   // Keep at least ~1.7 px of radius; far away the light spreads and is only partly conserved.
   float pr=hc.w*projectionMatrix[1][1]*gondPx*.5/max(.1,-v.z);
   float kk=max(1.,2.4/max(pr,1e-3));
   q=position.xy;v.xy+=q*hc.w*kk;v.z+=hc.w*.3;
   k=hk;k.a*=pow(1./kk,.42);
   // Lamps under the cloud sea are hidden from an eye above it (as paint.js halo does).
   k.a*=1.-.96*smoothstep(455.,495.,cameraPosition.y)*(1.-smoothstep(440.,486.,c.y));
   gl_Position=projectionMatrix*v;
  }`,
  fragmentShader:`varying vec2 q;varying vec4 k;varying vec3 wc;
  ${busGLSL}
  void main(){float f=max(0.,1.-length(q));
   float air=busAir(wc,distance(wc,cameraPosition)).a;
   gl_FragColor=vec4(busLamp(k.rgb),k.a*f*f*f*(1.-air));}`})
}

export function gondolas(scene,u){
  const G=collector()
  let idx=0
  for(const line of LINES)for(let j=0;j<line.cabins;j++,idx++)cabin(G,idx,line,7919*(idx+3))
  for(const line of LINES)ribbons(G,line)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(G.P,3))
  geo.setAttribute('normal',new T.Float32BufferAttribute(G.N,3))
  geo.setAttribute('info',new T.Float32BufferAttribute(G.I,4))
  geo.setAttribute('tint',new T.Float32BufferAttribute(G.K,3))
  geo.setAttribute('aux',new T.Float32BufferAttribute(G.A,1))
  const uni={clock:u.clock||{value:0},moon:u.moon||{value:new T.Vector3(-.75,1,.42).normalize()},
    gondPx:{value:720},gondA:{value:Array.from({length:NCAB},()=>new T.Vector4())},gondB:{value:Array.from({length:NCAB},()=>new T.Vector4(1,0,0,0))}}
  const mesh=new T.Mesh(geo,cabinMaterial(uni))
  mesh.frustumCulled=false
  // Lights: five per cabin, in the cabin's frame.
  const lights=[]
  for(let i=0;i<NCAB;i++){const Y=CAB
    lights.push([0,Y.lintel-.42,0,1.3,1,.8,.52,.85,i],[0,(Y.keel+Y.top)/2,0,7.5,1,.72,.44,.4,i],
      [CAB.len+.1,Y.eave-.3,0,1.15,1,.72,.42,.8,i],[-CAB.len-.1,Y.eave-.3,0,1.15,1,.72,.42,.8,i],[0,Y.keel-.3,0,3.2,1,.58,.26,.3,i],[0,-1.35,1.18,.8,1,.74,.44,.6,i])}
  const lg=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
  lg.instanceCount=lights.length
  lg.setAttribute('hc',new T.InstancedBufferAttribute(new Float32Array(lights.flatMap(l=>l.slice(0,4))),4))
  lg.setAttribute('hk',new T.InstancedBufferAttribute(new Float32Array(lights.flatMap(l=>l.slice(4,8))),4))
  lg.setAttribute('hcab',new T.InstancedBufferAttribute(new Float32Array(lights.map(l=>l[8])),1))
  const glow=new T.Mesh(lg,lightMaterial(uni))
  glow.frustumCulled=false
  // Pose once per frame, whichever of the two draws first.
  let last=NaN
  const poses=[],size=new T.Vector2()
  const update=(renderer)=>{
    const target=renderer?.getRenderTarget?.()
    uni.gondPx.value=target?target.height:renderer?renderer.getDrawingBufferSize(size).y:720
    const t=uni.clock.value
    if(t===last)return
    last=t
    cabinPoses(t,poses)
    poses.forEach((c,i)=>{uni.gondA.value[i].set(c.p[0],c.p[1],c.p[2],0);uni.gondB.value[i].set(c.d[0],c.d[1],c.pitch,c.roll)})
  }
  mesh.onBeforeRender=update;glow.onBeforeRender=update
  update()
  scene.add(mesh,glow)
  return {mesh,glow,update}
}
