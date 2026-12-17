// r7-sky — the Overhead's route and time tables (Claude, round 7). No three.js here: node tools and
// tests import it directly.
//
// One closed loop, clockwise from above, ~1.8 km at rail height 118–132 m, threaded through the east
// cluster: the Accord Square halt off the Ostrander's north face, north through the gap between the
// Exchange and its western neighbour, east behind the Exchange row, south down the east margin past
// the Pinnacle halt, west along Solace's south face (the Solace halt), north through the slot
// between Halcyon and Solace, a jog west under T266's flank, and north along the stepped tower's
// west face and the west edge of Accord Square back to the Accord halt.
// The route is straight runs joined by circular fillets (radius per corner), so it can be laid
// tight against tower faces. Heights are keyed at points and eased along the arc.

// ── the plan: corners [x, z, fillet radius] in order of travel ───────────────────────────────
export const CORNERS=[
 [191,-522.5,14],   // out of the Accord halt, turn north
 [191,-615,20],     // behind the Exchange row, turn east
 [430,-615,24],     // east margin, turn south
 [430,-28,24],      // south-east corner, turn west
 [289,-28,14],      // turn north into the Halcyon–Solace slot
 [289,-168,13],     // turn west under T266
 [228,-168,13],     // turn north in the slot between T266 and the low tower west of it
 [228,-262,18],     // bend north-east
 [266,-300,18],     // along the stepped tower's west face
 [266,-522.5,16],   // the west edge of Accord Square, turn west into the halt
]
// Rail-centre heights at points along the loop (nearest arc position), eased between.
const HEIGHT_KEYS=[
 [215,-522.5,128.2],[191,-560,129],[300,-615,131],[430,-470,129],
 [430,-226,119.8],[430,-120,121],[332,-28,122.8],[289,-100,125],
 [250,-168,128],[228,-215,129.5],[266,-410,129],[266,-500,128.2],
]
// Halts: stop point (the train's head stops here), platform side (+1 right of travel, -1 left),
// platform deck height, the tower face the platform hangs off (an axis-aligned plane), name.
export const HALTS=[
 {name:'Accord',at:[215,-522.5],side:-1,deck:123.4,face:{axis:2,at:-512.5},bury:-.4,from:200,to:242},
 {name:'Pinnacle',at:[430,-220],side:1,deck:115,face:{axis:0,at:416},from:-252,to:-200},
 {name:'Solace',at:[326,-28],side:1,deck:118,face:{axis:2,at:-37},from:308,to:356},
]
export const CAR={len:11,gap:1.3,hang:1.9,body:2.9,width:2.5} // metres; hang: rail centre to car roof
export const TRAINS=5,CARS=2
export const RAIL={w:1.7,h:1.9} // the box girder
const V_CRUISE=16,A_LAT=1.7,A_ACC=1.0,A_DEC=1.1,DWELL=16,G=9.8

const sub2=(a,b)=>[a[0]-b[0],a[1]-b[1]],len2=a=>Math.hypot(a[0],a[1]),unit2=a=>{const l=len2(a)||1;return[a[0]/l,a[1]/l]}
const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}

// ── the plan, sampled: straights and fillets every <= STEP metres ────────────────────────────
const STEP=.5
export function plan(corners){
 const n=corners.length,pts=[],curv=[]
 const fil=corners.map((c,i)=>{
  const p=corners[(i-1+n)%n],q=corners[(i+1)%n]
  const din=unit2(sub2(c,p)),dout=unit2(sub2(q,c))
  const cr=din[0]*dout[1]-din[1]*dout[0],dt=din[0]*dout[0]+din[1]*dout[1]
  const th=Math.atan2(cr,dt),t=c[2]*Math.tan(Math.abs(th)/2)
  const A=[c[0]-din[0]*t,c[1]-din[1]*t],B=[c[0]+dout[0]*t,c[1]+dout[1]*t]
  // the turn's centre lies on the inside: left of travel for cr>0 (x→ z+ is a right turn in plan)
  const nrm=cr>0?[-din[1],din[0]]:[din[1],-din[0]]
  const C=[A[0]+nrm[0]*c[2],A[1]+nrm[1]*c[2]]
  return {A,B,C,th,R:c[2]}
 })
 for(let i=0;i<n;i++){
  const f=fil[i],g=fil[(i+1)%n]
  // the arc of corner i
  const a0=Math.atan2(f.A[1]-f.C[1],f.A[0]-f.C[0]),m=Math.max(2,Math.ceil(Math.abs(f.th)*f.R/STEP))
  for(let k=0;k<m;k++){const a=a0+f.th*k/m;pts.push([f.C[0]+f.R*Math.cos(a),f.C[1]+f.R*Math.sin(a)]);curv.push(Math.sign(f.th)/f.R)}
  // the straight to the next corner
  const d=sub2(g.A,f.B),L=len2(d),k2=Math.max(1,Math.ceil(L/STEP))
  for(let k=0;k<k2;k++){pts.push([f.B[0]+d[0]*k/k2,f.B[1]+d[1]*k/k2]);curv.push(0)}
 }
 return {pts,curv}
}

// A loop: fillet plan, eased heights, a speed profile with stops, and the time to each sample.
export function buildLoop({corners,heights,halts,vCruise,aLat,aAcc,aDec,dwell:DW,hold}){
 const {pts:P2,curv}=plan(corners),n=P2.length
 const S=new Float64Array(n+1)
 for(let i=1;i<=n;i++)S[i]=S[i-1]+len2(sub2(P2[i%n],P2[i-1]))
 const L=S[n]
 const nearest=(x,z)=>{let b=0,d=1e9;for(let i=0;i<n;i++){const e=(P2[i][0]-x)**2+(P2[i][1]-z)**2;if(e<d){d=e;b=i}}return b}
 // heights: eased between keys in arc order
 const keys=heights.map(([x,z,y])=>[S[nearest(x,z)],y]).sort((a,b)=>a[0]-b[0])
 const Y=new Float64Array(n)
 for(let i=0;i<n;i++){
  const s=S[i];let k=keys.findIndex(q=>q[0]>s);if(k<0)k=0
  const b=keys[k],a=keys[(k-1+keys.length)%keys.length]
  let sa=a[0],sb=b[0];if(sb<=sa)sb+=L;let ss=s;if(ss<sa)ss+=L
  Y[i]=a[1]+(b[1]-a[1])*smooth(sa,sb,ss)
 }
 const pts=P2.map((p,i)=>[p[0],Y[i],p[1]])
 // halts on the arc
 halts=halts.map(h=>({...h,s:S[nearest(...h.at)]}))
 // speed limit per sample: cruise, curves, and zero at each halt's stop point
 const vmax=new Float64Array(n+1)
 for(let i=0;i<=n;i++){const k=Math.abs(curv[i%n]);vmax[i]=Math.min(vCruise,k>0?Math.sqrt(aLat/k):vCruise)}
 // a curve's limit applies to the whole train, so hold it a train length before and after
 const span=hold
 const held=Float64Array.from(vmax)
 for(let i=0;i<=n;i++)if(vmax[i]<vCruise){const w=Math.ceil(span/STEP);for(let j=-w;j<=w;j++){const k=((i+j)%n+n)%n;held[k]=Math.min(held[k],vmax[i])}}
 held[n]=held[0]
 const stopIdx=halts.map(h=>nearest(...h.at))
 for(const i of stopIdx)held[i]=0
 // forward (accelerate) and backward (brake) passes, twice round so the wrap settles
 const v=Float64Array.from(held)
 for(let pass=0;pass<2;pass++){
  for(let i=1;i<=n;i++){const ds=S[i]-S[i-1];v[i%n]=Math.min(v[i%n],Math.sqrt(v[i-1]**2+2*aAcc*ds))}
  for(let i=n-1;i>=0;i--){const ds=S[i+1]-S[i];v[i]=Math.min(v[i],Math.sqrt(v[(i+1)%n]**2+2*aDec*ds))}
 }
 // time to each sample; dwell at each stop
 const t=new Float64Array(n+1),dwell=new Float64Array(n+1)
 for(const i of stopIdx)dwell[i]=DW
 for(let i=1;i<=n;i++){
  const ds=S[i]-S[i-1],va=Math.max(v[i-1],.05),vb=Math.max(v[i%n],.05)
  // creeping into a stop: integrate the braking curve, not 1/v
  t[i]=t[i-1]+dwell[i-1]+2*ds/(va+vb)
 }
 const P=t[n]+dwell[n%n]
 return {pts,curv,S,L,n,v,t,dwell,P,halts,stopIdx}
}

export function buildRoute(){
 return buildLoop({corners:CORNERS,heights:HEIGHT_KEYS,halts:HALTS,vCruise:V_CRUISE,aLat:A_LAT,aAcc:A_ACC,aDec:A_DEC,dwell:DWELL,hold:CARS*(CAR.len+CAR.gap)})
}

// Arc position (m) at time t (s) for a car whose head is `back` metres behind the train head.
export function arcAt(R,t){
 t=((t%R.P)+R.P)%R.P
 let lo=0,hi=R.n
 while(hi-lo>1){const m=(lo+hi)>>1;if(R.t[m]<=t)lo=m;else hi=m}
 const go=R.t[lo]+R.dwell[lo]
 if(t<=go)return R.S[lo]
 return R.S[lo]+(R.S[hi]-R.S[lo])*Math.min(1,(t-go)/Math.max(1e-6,R.t[hi]-go))
}
export function pointAt(R,s,out=[0,0,0]){
 s=((s%R.L)+R.L)%R.L
 let lo=0,hi=R.n
 while(hi-lo>1){const m=(lo+hi)>>1;if(R.S[m]<=s)lo=m;else hi=m}
 const a=R.pts[lo],b=R.pts[hi%R.n],k=(s-R.S[lo])/Math.max(1e-6,R.S[hi]-R.S[lo])
 out[0]=a[0]+(b[0]-a[0])*k;out[1]=a[1]+(b[1]-a[1])*k;out[2]=a[2]+(b[2]-a[2])*k
 return out
}
export function curvAt(R,s){
 s=((s%R.L)+R.L)%R.L
 let lo=0,hi=R.n
 while(hi-lo>1){const m=(lo+hi)>>1;if(R.S[m]<=s)lo=m;else hi=m}
 return R.curv[lo]
}

// The pendulum. A car hangs from its bogie ~3.4 m above its centre of mass; with dampers it swings
// with a period of ~3.7 s and settles in two or three swings. Across the track it is driven by the
// curve (it leans out of the turn, by atan(v²κ/g) once settled); along it by the train's own
// braking and starting (it swings forward as it brakes into a halt, back as it leaves).
// Simulated once for a lead car over two laps at 30 Hz; the second lap is kept. Roll is baked by
// arc (every car in a train passes a curve at the same speed), pitch by time.
export function swing(R,{arm=3.4,zeta=.32,pitchK=.65,rollK=1}={}){
 const OMEGA=Math.sqrt(G/arm),ZETA=zeta
 const dt=1/30,steps=Math.ceil(R.P/dt)
 let roll=0,rv=0,pitch=0,pv=0,sPrev=arcAt(R,-dt),vPrev=0
 const rollS=new Float64Array(R.n).fill(NaN),pitchT=new Float32Array(steps),runT=new Float32Array(steps)
 for(let pass=0;pass<2;pass++)for(let k=0;k<steps;k++){
  const tt=k*dt,s=arcAt(R,tt)
  let ds=s-sPrev;if(ds<-R.L/2)ds+=R.L
  const vel=ds/dt,acc=(vel-vPrev)/dt
  const lat=vel*vel*curvAt(R,s)
  // driven damped pendulums (semi-implicit Euler)
  const rTarget=Math.atan(lat/G)*rollK,pTarget=Math.atan(-acc/G)*pitchK
  rv+=(-2*ZETA*OMEGA*rv-OMEGA*OMEGA*(roll-rTarget))*dt;roll+=rv*dt
  pv+=(-2*ZETA*OMEGA*pv-OMEGA*OMEGA*(pitch-pTarget))*dt;pitch+=pv*dt
  if(pass===1){
   let lo=0,hi=R.n;while(hi-lo>1){const m=(lo+hi)>>1;if(R.S[m]<=s)lo=m;else hi=m}
   rollS[lo]=roll;pitchT[k]=pitch;runT[k]=Math.min(1,Math.abs(vel)/2.5)
  }
  sPrev=s;vPrev=vel
 }
 // fill any arc sample the 30 Hz walk skipped
 for(let i=0;i<R.n;i++)if(Number.isNaN(rollS[i])){let j=i;while(Number.isNaN(rollS[j%R.n]))j++;rollS[i]=rollS[j%R.n]}
 return {rollS,pitchT,runT,dt}
}
