// Vesper — r7-roads: the motor network as data (Claude, 2026-12-17).
//
// One connected network over the lower city. Every road that meets a tower goes through it in a
// real bored tunnel (BORES), and each bore is also a void in the solid world (collision.js) and a
// hole in the tower's paint (roads.js carve), so the glider can fly through.
//
//   Meridian Way  2+2  y -150   far west (beyond the bounds) → West Alley → Customs → Hotel Bore →
//                              the well (Well Junction with the Spur) → the canyon → E1 (lanes drop)
//   Undercroft    1+1           E1 Bore → Foundry Spiral (4¾ laps, -150 → -226) → T2 Bore → the old
//                              Undercroft line → Courts Run → far west (beyond the bounds)
//   Belfry Cut    1+1  -80…-116  far north → North Run (climbing toward the upper city) → T1 Bore →
//                              over the well → T3 upper bore → T7 upper bore → Gate Bore → far south
//   Market Spur   1+1  -150…-140 Well Junction → T3 lower bore → T7 Bore → Gate lower bore → far south
//   T3 interchange: a hidden spiral garage ramp inside T3 joins the Belfry and Spur bores.
//
// Traffic is stateless and GPU-driven (roads.js). Cars follow ROUTES: closed loops through the
// network (lanes, junction turns, lane changes, the T3 ramp, and a hidden return between two
// far portals). Every route's period divides one global cycle P, so the whole city repeats every
// P seconds. Each lane has one speed profile shared by every car that uses it, so two cars on a
// lane keep their time gap all along it; fleet() books every car's passing times on every lane,
// junction crossing and signal window and only places a car where nothing conflicts. The result
// is a timetable with no overlaps, real platoons, braking into junctions and turns, and signals
// that agree with the cars.
import * as T from 'three'

export const LANE=3.3,WALK=1.25,PARA=.4,CURB=.18,DECK=1.7
// Global cycle (s): every route's period is P/k for a whole k.
export const P=1200
// Bores: clear half-width at the deck per lanes-each-way, wall height, crown height above the deck.
export const MOUTH=5.4,HOOD=5.7
export const BORE={1:{w:7.3,wall:7.2,crown:11.2},2:{w:10.6,wall:7.6,crown:12.2}}

// ── The roads. pts: centreline control points (centripetal Catmull-Rom, resampled every metre).
// bores: [[x,z],[x,z]] plan points of the two tower faces (projected onto the road), each a
// flyable tunnel. far: [s-from-the-end-or-start] closed portals beyond the flight bounds.
// arch / brackets: [[x,z],[x,z]] spans (plan points projected onto the road), as in r5.
// aux: [[x,z],[x,z],side] an auxiliary lane (turn / merge lane) on one side.
// taper: [[x,z],[x,z],lanes] the deck narrows from `lanes` each way to road.endLanes.
export const ROADS=[
 {id:'meridian',name:'Meridian Way',lanes:2,v:15,
  pts:[[-600,-150,-302],[-562.2,-150,-302],[-420,-150,-302],[-300,-150,-302],[-151.1,-150,-302],[-18.9,-150,-302],
   [5,-150,-302],[45,-150,-288],[78,-150,-252],[112,-150,-235],[150,-150,-234],[185,-150,-240],
   [212,-150,-250],[221,-150,-268],[222,-150,-281.4]],
  far:{a:[[-562.2,-302],[-600,-302]]},
  bores:[[[-151.1,-302],[-18.9,-302]]],
  customs:[[-232,-302]],
  arch:[[[-12,-302],[95,-243]]],brackets:[[[128,-234],[214,-255],1]],
  aux:[[[-30,-302],[62,-271],1]],
  taper:[[[178,-238],[214,-256],1]],
  junction:{at:[26,-292]}},
 {id:'undercroft',name:'Undercroft',lanes:1,v:12,
  pts:null, // built below: E1 Bore, the Foundry Spiral, T2 Bore, the old line, the Courts Run
  far:{b:[[-572.6,-425],[-610,-425]]},
  bores:[[[222,-281.4],[222,-340.6]],[[156.5,-344],[77.5,-344]]],
  spiral:{c:[249,-378],r:27,top:-150,bottom:-226,laps:4.75},
  arch:[[[-40,-348],[60,-343]]]},
 {id:'belfry',name:'Belfry Cut',lanes:1,v:12,
  pts:[[28,-80,-850],[28,-80,-814.2],[28,-86,-700],[28,-94,-580],[29,-101,-470],[31,-106,-420],[31,-106,-408],
   [31,-106,-363.5],[31,-106.4,-350],[30,-111,-300],[29,-115.6,-249],[29,-116,-234.5],[29,-112,-185.5],
   [36,-110,-140],[44,-108,-104],[44,-108,-74.1],[44,-108,-34.6],[44,-108,-9.4],[44,-108,60],[44,-108,117.2],[44,-108,150]],
  far:{a:[[28,-814.2],[28,-850]],b:[[44,117.2],[44,150]]},
  bores:[[[31,-408],[31,-363.5]],[[29,-234.5],[29,-185.5]],[[44,-104],[44,-74.1]],[[44,-34.6],[44,-9.4]]],
  arch:[[[31,-362],[29,-236]]]},
 {id:'spur',name:'Market Spur',lanes:1,v:11,
  pts:[[27.6,-150,-296.4],[25.2,-150,-284],[23.6,-149.6,-270],[22,-146.5,-234.5],[22,-143,-185.5],[29,-141,-150],[35,-140,-118],
   [35,-140,-103.9],[36,-140,-74.1],[42,-140,-50],[44,-140,-34.6],[44,-140,-9.4],[44,-140,60],[44,-140,117.2],[44,-140,150]],
  far:{b:[[44,117.2],[44,150]]},
  bores:[[[22,-234.5],[22,-185.5]],[[35,-103.9],[36,-74.1]],[[44,-34.6],[44,-9.4]]],
  arch:[[[36,-74],[44,-35]]]}
]

// The Undercroft's centreline: E1 Bore north, the Foundry Spiral down 4¾ laps (centre c, radius r,
// entering at its west point heading north and leaving at its south point heading west), the run
// along E1's north face into T2, then the old Undercroft line and the Courts Run west.
{
 const U=ROADS[1],S=U.spiral,pts=[[222,-150,-281.4],[222,-150,-310],[222,-150,-340.6],[222,-150,-360]]
 const th0=Math.PI,th1=Math.PI+S.laps*2*Math.PI,steps=Math.round(S.laps*24)
 for(let i=0;i<=steps;i++){
  const th=th0+(th1-th0)*i/steps,k=i/steps
  pts.push([S.c[0]+S.r*Math.cos(th),S.top+(S.bottom-S.top)*k,S.c[1]+S.r*Math.sin(th)])
 }
 pts.push([228,-226,-350.2],[200,-226,-347.5],[175,-226,-345],[156.5,-226,-344],[117,-226,-344],[77.5,-226,-344],
  [50,-226,-343],[0,-226,-344],[-50,-226,-350],[-80,-226,-372],[-94,-226,-398],[-112,-226,-418],[-150,-226,-425],
  [-300,-226,-425],[-480,-226,-425],[-572.6,-226,-425],[-610,-226,-425])
 U.pts=pts
}

const half=(road,lanes=road.lanes)=>lanes*LANE+.35          // carriageway half width
export const edgeOf=(road,lanes=road.lanes)=>half(road,lanes)+WALK+PARA

// ── Centreline samples every metre: p, unit tangent t, horizontal right r, arc length s, and the
// deck's half widths at that sample (taper and aux lanes): hl (left), hr (right).
const cache=new Map()
export function roadPath(road){
 if(cache.has(road))return cache.get(road)
 const curve=new T.CatmullRomCurve3(road.pts.map(p=>new T.Vector3(...p)),false,'centripetal')
 curve.arcLengthDivisions=Math.ceil(curve.getLength()*2)
 curve.updateArcLengths()
 const L=curve.getLength(),n=Math.max(2,Math.ceil(L)),P=[]
 for(let i=0;i<=n;i++){
  const u=i/n,p=curve.getPointAt(u),t=curve.getTangentAt(u)
  const h=Math.hypot(t.x,t.z)||1
  P.push({p:[p.x,p.y,p.z],t:[t.x,t.y,t.z],r:[-t.z/h,0,t.x/h],s:u*L,i})
 }
 const out={P,L,n}
 cache.set(road,out)
 // plan point → sample index
 out.at=(x,z)=>{let b=0,d=1e18;for(let i=0;i<=n;i++){const q=P[i].p,e=(q[0]-x)**2+(q[2]-z)**2;if(e<d){d=e;b=i}}return b}
 const H=half(road),H1=half(road,1)
 for(const q of P){q.hl=H;q.hr=H;q.lanes=road.lanes}
 for(const [a,b,lanes] of road.taper??[]){
  const i0=out.at(...a),i1=out.at(...b)
  for(let i=i0;i<=n;i++){const k=Math.min(1,(i-i0)/(i1-i0)),w=H+(H1-H)*(k*k*(3-2*k));P[i].hl=P[i].hr=w;if(k>=1)P[i].lanes=1}
 }
 for(const [a,b,side] of road.aux??[]){
  const i0=out.at(...a),i1=out.at(...b),ramp=24
  for(let i=i0;i<=i1;i++){const k=Math.min(1,(i-i0)/ramp,(i1-i)/ramp),w=LANE*(k*k*(3-2*k))
   if(side>0)P[i].hr+=w;else P[i].hl+=w}
  out.aux={i0,i1,side,ramp}
 }
 out.bores=(road.bores??[]).map(([a,b])=>{const i0=out.at(...a),i1=out.at(...b);return[Math.min(i0,i1),Math.max(i0,i1)]})
 out.far={}
 for(const end of['a','b'])if(road.far?.[end]){const [a,b]=road.far[end];const i0=out.at(...a),i1=out.at(...b);out.far[end]=[Math.min(i0,i1),Math.max(i0,i1)]}
 return out
}
// Plan polylines for tools (tools/r7/map.mjs overlays them).
export const ROADS_PLAN=ROADS.map(r=>roadPath(r).P.filter((_,i)=>i%4===0).map(q=>q.p))

// ── Bores: one oriented box per tunnel (centre, heading, half length, half width, the deck's
// slope along it, floor and crown above the deck line at the centre). The box is the clear
// interior plus the lining; it reaches MOUTH m past each tower face, under the portal hood, so
// whatever stands proud of the face (piers, balconies) is cut too and the hood hides the cut.
// far: the closed portals beyond the flight bounds (drawn, never carved).
export const BORES=[]
for(const road of ROADS){
 const R=roadPath(road),{P}=R
 const lanesAt=i=>P[i].lanes
 const add=(i0,i1,far)=>{
  const A=P[i0].p,B=P[i1].p,dx=B[0]-A[0],dz=B[2]-A[2],len=Math.hypot(dx,dz),ln=Math.max(lanesAt(i0),lanesAt(i1)),sec=BORE[ln]
  const c=[(A[0]+B[0])/2,(A[1]+B[1])/2,(A[2]+B[2])/2]
  BORES.push({road,i0,i1,far:!!far,lanes:ln,c,dir:[dx/len,dz/len],hl:len/2+MOUTH,hw:sec.w+.45,slope:(B[1]-A[1])/len,
   lo:-DECK-1.6,hi:sec.crown+.5,sec,name:road.name})
 }
 for(const [i0,i1] of R.bores)add(i0,i1,false)
 for(const end of['a','b'])if(R.far[end])add(...R.far[end],true)
}
// Is (x,y,z) inside a bore? Returns the bore and how deep along it (0 at a mouth), or null.
export function boreAt(x,y,z,grow=0){
 for(const b of BORES){
  const dx=x-b.c[0],dz=z-b.c[2],s=dx*b.dir[0]+dz*b.dir[1],l=dz*b.dir[0]-dx*b.dir[1]
  if(Math.abs(s)>b.hl+grow||Math.abs(l)>b.hw+grow)continue
  const y0=b.c[1]+b.slope*s
  if(y<y0+b.lo-grow||y>y0+b.hi+grow)continue
  return {b,s,l,depth:b.hl-Math.abs(s),y0}
 }
 return null
}
// Acoustics: how far inside a tunnel the ear is (0 outside, 1 well inside), with the bore.
// A few metres past each mouth the tunnel already colours the sound (the mouth itself rings).
export function tunnelAt(x,y,z){
 const q=boreAt(x,y,z,6)
 if(!q||q.b.far)return {k:0,bore:null,depth:0}
 const k=Math.min(1,Math.max(0,(q.depth+4)/14))*Math.min(1,Math.max(0,1-(Math.abs(q.l)-q.b.hw)/6))
 return {k,bore:q.b,depth:q.depth,len:q.b.hl*2-2*MOUTH}
}

// ── Tracks: one polyline per lane and direction (and per connector). Points every ~1 m with
// x,y,z, the road sample index, the cumulative distance, and a speed profile.
const tracks=[]
function track(kind,pts,extra){
 const n=pts.length,X=new Float64Array(n),Y=new Float64Array(n),Z=new Float64Array(n),D=new Float64Array(n)
 pts.forEach((p,i)=>{X[i]=p[0];Y[i]=p[1];Z[i]=p[2];if(i)D[i]=D[i-1]+Math.hypot(p[0]-pts[i-1][0],p[1]-pts[i-1][1],p[2]-pts[i-1][2])})
 const t={id:tracks.length,kind,n,X,Y,Z,D,slow:[],...extra}
 tracks.push(t)
 return t
}
const laneOff=k=>(k+.5)*LANE+.18
const LANES=new Map()   // `${road.id}:${dir}:${k}` → track
function laneTrack(road,dir,k){
 const key=`${road.id}:${dir}:${k}`
 if(LANES.has(key))return LANES.get(key)
 const {P,n}=roadPath(road),o=laneOff(k)*dir,pts=[],idx=[]
 for(let j=0;j<=n;j++){const i=dir>0?j:n-j,q=P[i];pts.push([q.p[0]+q.r[0]*o,q.p[1],q.p[2]+q.r[2]*o]);idx.push(i)}
 const cruise=road.v*(road.lanes>1?(k===0?1.08:k===1?.88:.7):1)
 const t=track('lane',pts,{road,dir,k,idx,cruise})
 LANES.set(key,t)
 return t
}
// index on a lane track of road sample i
const onLane=(t,i)=>t.dir>0?i:t.n-1-i

// Connector between two tracks: a cubic from track A at index ia to track B at ib, tangent to both.
function bridge(A,ia,B,ib,kind,extra){
 const p0=[A.X[ia],A.Y[ia],A.Z[ia]],p3=[B.X[ib],B.Y[ib],B.Z[ib]]
 const ta=dirAt(A,ia),tb=dirAt(B,ib),chord=Math.hypot(p3[0]-p0[0],p3[2]-p0[2])
 const k=chord*(extra?.bend??.42)
 const p1=[p0[0]+ta[0]*k,0,p0[2]+ta[2]*k],p2=[p3[0]-tb[0]*k,0,p3[2]-tb[2]*k]
 const m=Math.max(4,Math.ceil(chord*1.3)),pts=[]
 for(let j=0;j<=m;j++){const u=j/m,a=(1-u)**3,b=3*u*(1-u)**2,c=3*u*u*(1-u),d=u**3,e=u*u*(3-2*u)
  pts.push([a*p0[0]+b*p1[0]+c*p2[0]+d*p3[0],p0[1]+(p3[1]-p0[1])*e,a*p0[2]+b*p1[2]+c*p2[2]+d*p3[2]])}
 return track(kind,pts,{from:[A,ia],to:[B,ib],...extra})
}
// Lane change on one road and direction: blend two parallel lane tracks over m samples.
function shift(A,ia,B,m,kind='shift'){
 const pts=[]
 for(let j=0;j<=m;j++){const u=j/m,e=u*u*(3-2*u),a=ia+j,b=ia+j
  pts.push([A.X[a]+(B.X[b]-A.X[a])*e,A.Y[a]+(B.Y[b]-A.Y[a])*e,A.Z[a]+(B.Z[b]-A.Z[a])*e])}
 return track(kind,pts,{from:[A,ia],to:[B,ia+m]})
}
function dirAt(t,i){
 const a=Math.max(0,i-2),b=Math.min(t.n-1,i+2),dx=t.X[b]-t.X[a],dz=t.Z[b]-t.Z[a],l=Math.hypot(dx,dz)||1
 return [dx/l,0,dz/l]
}

// ── The network's lanes and connectors.
const [MER,UND,BEL,SPU]=ROADS
const RP=r=>roadPath(r)
const M1=[laneTrack(MER,1,0),laneTrack(MER,1,1)],M0=[laneTrack(MER,-1,0),laneTrack(MER,-1,1)]
const MA=laneTrack(MER,1,2)    // the aux lane beside eastbound (only used where the deck has it)
const U1=laneTrack(UND,1,0),U0=laneTrack(UND,-1,0)
const B1=laneTrack(BEL,1,0),B0=laneTrack(BEL,-1,0)
const S1=laneTrack(SPU,1,0),S0=laneTrack(SPU,-1,0)
export const LANE_TRACKS=[...M1,...M0,MA,U1,U0,B1,B0,S1,S0]

const mer=RP(MER),und=RP(UND),bel=RP(BEL),spu=RP(SPU)
const iJ=mer.at(...MER.junction.at)                  // Meridian sample at the junction mouth
const iSpurMouth=0                                   // the Spur starts at Meridian's south kerb
// Lane drop before E1: the kerb lane eastbound ends; the westbound kerb lane begins after it.
const iTaper0=mer.at(...MER.taper[0][0])
const dropE=shift(M1[1],onLane(M1[1],iTaper0-50),M1[0],46,'merge')
const addW=shift(M0[0],onLane(M0[0],iTaper0-4),M0[1],40,'diverge')
// Meridian's inner lanes and the Undercroft's lanes meet end to end at E1's south face.
// Well Junction: right turns use the aux lane (a deceleration / acceleration lane on the south side).
const aux=mer.aux
const auxIn=shift(M1[1],onLane(M1[1],aux.i0+aux.ramp),MA,26,'diverge')
const auxOut=shift(MA,onLane(MA,iJ+22),M1[1],30,'merge')
// The Spur leaves Meridian's south edge here (first Spur sample clear of Meridian's carriageway).
export const SPUR_EDGE=(()=>{const m=mer.P;for(let i=0;i<spu.n;i++){const p=spu.P[i].p,k=mer.at(p[0],p[2]),q=m[k]
 if((p[0]-q.p[0])*q.r[0]+(p[2]-q.p[2])*q.r[2]>q.hr-.3)return i}return 0})()
const sIn=onLane(S1,SPUR_EDGE),sOut=onLane(S0,SPUR_EDGE)   // the Spur's lanes at the junction mouth
const turnES=bridge(MA,onLane(MA,iJ-10),S1,sIn+5,'turn',{bend:.5})          // eastbound → Spur, right
const turnSE=bridge(S0,sOut-5,MA,onLane(MA,iJ+10),'turn',{bend:.5})          // Spur → eastbound, right
const turnWS=bridge(M0[0],onLane(M0[0],iJ+7),S1,sIn+7,'turn',{bend:.55})     // westbound → Spur, left
const turnSW=bridge(S0,sOut-7,M0[0],onLane(M0[0],iJ-8),'turn',{bend:.55})    // Spur → westbound, left
// T3 interchange: a hidden spiral garage ramp joins the Belfry (upper) and Spur (lower) bores.
// Cars leave a lane into a side bay in the tunnel wall, are hidden while they wind through the
// tower, and come out of a bay in the other bore.
const bT3=bel.bores[1],sT3=spu.bores[0]
function bay(L,i,side,out){
 // a short curve from the lane into a bay 5 m into the wall (side ±1 = right/left of travel)
 const n=18,pts=[],d=dirAt(L,i),r=[-d[2],0,d[0]]
 for(let j=0;j<=n;j++){const u=j/n,e=u*u*(3-2*u),k=out?1-u:u,ii=out?i-n+j:i+j,w=(out?1-e:e)*side*7.2
  const a=Math.min(L.n-1,Math.max(0,ii));pts.push([L.X[a]+r[0]*w,L.Y[a],L.Z[a]+r[2]*w])
  void k}
 return track(out?'bayOut':'bayIn',pts,out?{to:[L,i]}:{from:[L,i]})
}
const midB=onLane(B1,Math.round((bT3[0]+bT3[1])/2)),midBb=onLane(B0,Math.round((bT3[0]+bT3[1])/2))
const midS=onLane(S1,Math.round((sT3[0]+sT3[1])/2)),midSb=onLane(S0,Math.round((sT3[0]+sT3[1])/2))
const bayB1=bay(B1,midB-9,1,false),bayB0in=bay(B0,midBb-9,1,false),bayB0out=bay(B0,midBb+14,1,true),bayB1out=bay(B1,midB+14,1,true)
const bayS1out=bay(S1,midS+14,1,true),bayS0out=bay(S0,midSb+14,1,true),bayS1in=bay(S1,midS-9,1,false),bayS0in=bay(S0,midSb-9,1,false)
export const BAYS=[[BEL,midB,1],[BEL,midBb,-1],[SPU,midS,1],[SPU,midSb,-1]]

// Junction signal: cycle C, two stages. Through traffic and right turns from Meridian go in
// stage A, the Spur and the westbound left turn in stage B (with all-red between).
export const SIGNAL={C:40,A:[0,21],B:[25,36],at:iJ}

// ── Speed profiles. Each track gets cruise × curvature limit × slow zones, then smoothed with
// acceleration 1.6 m/s² and braking 2.4 m/s². Connectors blend the speeds of their two lanes.
const LAT=2.3,ACC=1.6,BRK=2.4
function profile(t,cruise,endA,endB){
 const n=t.n,v=new Float64Array(n)
 for(let i=0;i<n;i++){
  let sp=cruise instanceof Function?cruise(i):cruise
  const a=Math.max(0,i-3),b=Math.min(n-1,i+3)
  if(b-a>=4){
   const ax=t.X[i]-t.X[a],az=t.Z[i]-t.Z[a],bx=t.X[b]-t.X[i],bz=t.Z[b]-t.Z[i],la=Math.hypot(ax,az),lb=Math.hypot(bx,bz)
   if(la>.5&&lb>.5){const cr=Math.abs(ax*bz-az*bx)/(la*lb),turn=Math.asin(Math.min(1,cr)),R=(la+lb)/2/Math.max(turn,1e-4)
    sp=Math.min(sp,Math.sqrt(LAT*R))}
  }
  for(const [c,r,lim] of t.slow){const d=Math.abs(i-c);if(d<r)sp=Math.min(sp,lim+(sp-lim)*(d/r)**2)}
  v[i]=Math.max(3.2,sp)
 }
 if(endA!=null)v[0]=endA
 if(endB!=null)v[n-1]=endB
 for(let i=1;i<n;i++){const ds=t.D[i]-t.D[i-1];v[i]=Math.min(v[i],Math.sqrt(v[i-1]**2+2*ACC*ds))}
 for(let i=n-2;i>=0;i--){const ds=t.D[i+1]-t.D[i];v[i]=Math.min(v[i],Math.sqrt(v[i+1]**2+2*BRK*ds))}
 if(endA!=null)v[0]=Math.min(v[0],endA)
 t.v=v
 // time to reach each point
 const tm=new Float64Array(n)
 for(let i=1;i<n;i++)tm[i]=tm[i-1]+(t.D[i]-t.D[i-1])*2/(v[i-1]+v[i])
 t.tm=tm
}
// Slow zones on lanes: the junction (minor road and left-turn lane), the customs posts, the lane
// drop, tunnel mouths a touch, and the bays of the T3 interchange.
{
 const zone=(t,i,r,v)=>t.slow.push([i,r,v])
 const custom=mer.at(...MER.customs[0])
 for(const t of[...M1,...M0])zone(t,onLane(t,custom),70,6.5)
 zone(M0[0],onLane(M0[0],iJ),70,6.2)
 zone(M1[0],onLane(M1[0],iJ),60,10)
 zone(M1[1],onLane(M1[1],iJ),70,8.5)
 zone(M0[1],onLane(M0[1],iJ),60,10)
 zone(MA,onLane(MA,iJ),40,5.6)
 zone(S0,sOut-5,50,5.2)
 zone(S1,sIn+5,30,6)
 zone(M1[1],onLane(M1[1],iTaper0-28),40,10.5)
 for(const [t,i] of[[B1,midB],[B0,midBb],[S1,midS],[S0,midSb]])zone(t,i,50,7)
 for(const t of LANE_TRACKS)profile(t,t.cruise)
 const vAt=(t,i)=>t.v[Math.min(t.n-1,Math.max(0,i))]
 for(const c of tracks){
  if(c.kind==='lane')continue
  if(c.from&&c.to){const [A,ia]=c.from,[B,ib]=c.to,va=vAt(A,ia),vb=vAt(B,ib)
   profile(c,i=>va+(vb-va)*i/(c.n-1),va,vb)}
  else profile(c,7,null,null)
 }
}

// ── Routes. A route is a closed loop of pieces: [track, from index, to index] or a hidden piece
// {hide:seconds} (the far tunnels and the T3 ramp). Every route has exactly one adjustable
// hidden piece (the return between two far portals) that pads its period to P/k.
const L=(t,a,b)=>[t,a,b]
const end=t=>t.n-1
const fromPt=c=>c.from[1],toPt=c=>c.to[1]
const farB=(r,end)=>roadPath(r).far[end]
// lane index ranges
const M1end=onLane(M1[0],mer.n),M0start=onLane(M0[0],mer.n)
const ROUTE_DEFS=[]
const route=(name,pieces,kinds,weight=1)=>ROUTE_DEFS.push({name,pieces,kinds,weight})
// helper: hidden pieces. far: adjustable; ramp: fixed.
const far=(s=12)=>({hide:s,pad:true})
const ramp=(s=16)=>({hide:s})
// 1. Meridian eastbound to the Spiral and the Undercroft, out west; and back.
for(const k of[0,1]){
 const head=k?[L(M1[1],0,fromPt(dropE)),L(dropE,0,end(dropE)),L(M1[0],toPt(dropE),M1end)]:[L(M1[0],0,M1end)]
 route(`M${k}>U`,[...head,L(U1,0,end(U1)),far(20)],[0,1,2,3],k?1.6:1)
}
for(const k of[0,1]){
 const tail=k?[L(M0[0],M0start,fromPt(addW)),L(addW,0,end(addW)),L(M0[1],toPt(addW),end(M0[1]))]:[L(M0[0],M0start,end(M0[0]))]
 route(`U>M${k}`,[L(U0,0,end(U0)),...tail,far(20)],[0,1,2,3],k?1.6:1)
}
// 2. Meridian eastbound → Spur south (right turn on the aux lane); Spur north → Meridian westbound (left).
route('M>S',[L(M1[1],0,fromPt(auxIn)),L(auxIn,0,end(auxIn)),L(MA,toPt(auxIn),fromPt(turnES)),L(turnES,0,end(turnES)),
 L(S1,toPt(turnES),end(S1)),far(20)],[0,1,2,3])
route('S>M',[L(S0,0,fromPt(turnSW)),L(turnSW,0,end(turnSW)),L(M0[0],toPt(turnSW),end(M0[0])),far(20)],[0,1,2,3])
// 3. Spur north → Meridian eastbound (right) → Spiral → Undercroft; and back with a left turn.
route('S>U',[L(S0,0,fromPt(turnSE)),L(turnSE,0,end(turnSE)),L(MA,toPt(turnSE),fromPt(auxOut)),L(auxOut,0,end(auxOut)),
 L(M1[1],toPt(auxOut),fromPt(dropE)),L(dropE,0,end(dropE)),L(M1[0],toPt(dropE),M1end),L(U1,0,end(U1)),far(20)],[0,1,2,3])
route('U>S',[L(U0,0,end(U0)),L(M0[0],M0start,fromPt(turnWS)),L(turnWS,0,end(turnWS)),
 L(S1,toPt(turnWS),end(S1)),far(20)],[0,1,2,3])
// 4. The Belfry Cut end to end, both ways (coaches run it).
route('B>B',[L(B1,0,end(B1)),far(20)],[0,1,2,3],1.3)
route('B<B',[L(B0,0,end(B0)),far(20)],[0,1,2,3],1.3)
// 5. Belfry south → the T3 ramp → Spur south; Spur north → ramp → Belfry north.
route('B>T3>S',[L(B1,0,fromPt(bayB1)),L(bayB1,0,end(bayB1)),ramp(),L(bayS1out,0,end(bayS1out)),L(S1,midS+14,end(S1)),far(20)],[0,1,3])
route('S>T3>B',[L(S0,0,midSb-9),L(bayS0in,0,end(bayS0in)),ramp(),L(bayB0out,0,end(bayB0out)),L(B0,midBb+14,end(B0)),far(20)],[0,1,3])
// 6. Belfry south → ramp → Spur north → Meridian (east, right turn; west, left turn) and back.
route('B>T3>M',[L(B1,0,fromPt(bayB1)),L(bayB1,0,end(bayB1)),ramp(),L(bayS0out,0,end(bayS0out)),L(S0,midSb+14,fromPt(turnSW)),
 L(turnSW,0,end(turnSW)),L(M0[0],toPt(turnSW),end(M0[0])),far(20)],[0,1,3])
route('M>T3>B',[L(M1[1],0,fromPt(auxIn)),L(auxIn,0,end(auxIn)),L(MA,toPt(auxIn),fromPt(turnES)),L(turnES,0,end(turnES)),
 L(S1,toPt(turnES),midS-9),L(bayS1in,0,end(bayS1in)),ramp(),L(bayB0out,0,end(bayB0out)),L(B0,midBb+14,end(B0)),far(20)],[0,1,3])
route('B>T3>U',[L(B1,0,fromPt(bayB1)),L(bayB1,0,end(bayB1)),ramp(),L(bayS0out,0,end(bayS0out)),L(S0,midSb+14,fromPt(turnSE)),
 L(turnSE,0,end(turnSE)),L(MA,toPt(turnSE),fromPt(auxOut)),L(auxOut,0,end(auxOut)),L(M1[1],toPt(auxOut),fromPt(dropE)),
 L(dropE,0,end(dropE)),L(M1[0],toPt(dropE),M1end),L(U1,0,end(U1)),far(20)],[0,1,3])
route('U>T3>B',[L(U0,0,end(U0)),L(M0[0],M0start,fromPt(turnWS)),L(turnWS,0,end(turnWS)),
 L(S1,toPt(turnWS),midS-9),L(bayS1in,0,end(bayS1in)),ramp(),L(bayB0out,0,end(bayB0out)),L(B0,midBb+14,end(B0)),far(20)],[0,1,3])
void bayB0in;void bayS0in;void bayB1out;void bayS1out

// Expand a route into a timeline: arrays of position (x,y,z), visibility, track id and index,
// route time. Pieces join end to start; a hidden piece holds the last position.
function expand(def){
 const X=[],Y=[],Z=[],V=[],TR=[],IX=[],TM=[],SP=[]
 let t=0,last=null
 const uses=[]   // [track, i0, i1, time at i0]
 for(const pc of def.pieces){
  if(pc.hide!=null){
   const d=pc.hide
   if(pc.pad)def.padAt=X.length
   X.push(last[0]);Y.push(last[1]);Z.push(last[2]);V.push(0);TR.push(-1);IX.push(0);TM.push(t);SP.push(0)
   t+=d
   continue
  }
  const [tr,a,b]=pc
  uses.push([tr,a,b,t])
  for(let i=a;i<=b;i++){
   const tt=t+tr.tm[i]-tr.tm[a]
   if(TM.length&&tt<=TM[TM.length-1]+1e-6)continue
   X.push(tr.X[i]);Y.push(tr.Y[i]);Z.push(tr.Z[i]);V.push(1);TR.push(tr.id);IX.push(i);TM.push(tt);SP.push(tr.v[i])
  }
  t+=tr.tm[b]-tr.tm[a]
  last=[tr.X[b],tr.Y[b],tr.Z[b]]
 }
 return {X,Y,Z,V,TR,IX,TM,SP,uses,time:t}
}

// ── Crossings: points where two tracks cross in plan at about the same height (junction turns
// across the opposing lanes). Precomputed with a coarse grid.
function crossings(){
 const out=[],cell=6,grid=new Map()
 const key=(x,z)=>`${Math.floor(x/cell)},${Math.floor(z/cell)}`
 for(const t of tracks)for(let i=0;i<t.n-1;i+=1){const k=key(t.X[i],t.Z[i]);if(!grid.has(k))grid.set(k,[]);grid.get(k).push([t,i])}
 const seen=new Set()
 for(const list of grid.values()){
  for(let a=0;a<list.length;a++)for(let b=a+1;b<list.length;b++){
   const [A,i]=list[a],[B,j]=list[b]
   if(A===B)continue
   if(A.kind==='lane'&&B.kind==='lane'&&A.road===B.road)continue
   if(Math.abs(A.Y[i]-B.Y[j])>4)continue
   // segment intersection i..i+1 with j..j+1
   const ax=A.X[i],az=A.Z[i],bx=A.X[i+1],bz=A.Z[i+1],cx=B.X[j],cz=B.Z[j],dx=B.X[j+1],dz=B.Z[j+1]
   const den=(bx-ax)*(dz-cz)-(bz-az)*(dx-cx);if(Math.abs(den)<1e-9)continue
   const u=((cx-ax)*(dz-cz)-(cz-az)*(dx-cx))/den,w=((cx-ax)*(bz-az)-(cz-az)*(bx-ax))/den
   if(u<0||u>1||w<0||w>1)continue
   // tracks that merge (one ends on the other) touch tangentially: not a crossing
   const ta=dirAt(A,i),tb=dirAt(B,j);if(Math.abs(ta[0]*tb[0]+ta[2]*tb[2])>.94)continue
   const id=`${Math.min(A.id,B.id)}:${Math.max(A.id,B.id)}:${Math.round(ax/3)}:${Math.round(az/3)}`
   if(seen.has(id))continue
   seen.add(id)
   out.push({A,i,B,j,x:ax,z:az})
  }
 }
 return out
}

// ── The timetable. Book every car's passing times; place a car only where it keeps its
// headway from every other car on every shared lane, crossing and signal stage.
export const CAR_LENGTH=[4.8,4.8,10.4,6.6]   // sedan, cab, coach, van
const SEDAN=0,CAB=1,COACH=2,VAN=3
function rng(seed){return()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)}
// Signal stop lines: [track, index, stage]. A car crossing one does so only in its stage's green.
const STOPS=[[M1[0],onLane(M1[0],iJ),'A'],[M1[1],onLane(M1[1],iJ),'A'],[M0[1],onLane(M0[1],iJ),'A'],[M0[0],onLane(M0[0],iJ),'A'],
 [turnES,0,'A'],[turnWS,0,'B'],[turnSW,0,'B'],[turnSE,0,'B']]
const KS=[1,2,3,4,6,8,12]
const gcd=(a,b)=>b?gcd(b,a%b):a
export function network(){
 if(network.cache)return network.cache
 const t0=performance.now()
 const routes=ROUTE_DEFS.map(def=>{
  const r={...def,...expand(def)}
  const pad=def.pieces.filter(p=>p.pad).reduce((a,p)=>a+p.hide,0)
  const k=Math.max(...KS.filter(k=>P/k>=r.time-pad+18))
  r.T=P/k;r.k=k
  r.trackUses=r.uses.map(([tr,a,b,t])=>({tr,a,b,c:t-tr.tm[a]}))
  return r
 })
 // bookings per track: {a,b,c (clock at track time 0),len,k}
 const book=new Map(),cross=crossings(),crossBook=cross.map(()=>[])
 for(const r of routes){
  r.crossUses=[]
  cross.forEach((x,ci)=>{for(const u of r.trackUses){
   if(u.tr===x.A&&x.i>=u.a&&x.i<=u.b)r.crossUses.push([ci,u.c+x.A.tm[x.i]])
   if(u.tr===x.B&&x.j>=u.a&&x.j<=u.b)r.crossUses.push([ci,u.c+x.B.tm[x.j]])}})
  r.stops=[]
  for(const u of r.trackUses)for(const [tr,i,stage] of STOPS)if(u.tr===tr&&i>=u.a&&i<=u.b)r.stops.push([u.c+tr.tm[i],stage])
 }
 const mod=(x,m)=>((x%m)+m)%m
 // two periodic passings (periods P/k1, P/k2) come within h of each other iff their offset does,
 // modulo P/lcm(k1,k2)
 const clash=(d,k1,k2,h)=>{const g=P/(k1*k2/gcd(k1,k2)),e=mod(d,g);return e<h||g-e<h}
 function fits(r,start,len){
  for(const u of r.trackUses){
   const list=book.get(u.tr.id);if(!list)continue
   for(const o of list){
    if(o.b<u.a||o.a>u.b)continue
    const vm=Math.max(3.2,minV(u.tr,Math.max(o.a,u.a),Math.min(o.b,u.b)))
    if(clash(start+u.c-o.c,r.k,o.k,((len+o.len)/2+3.2)/vm))return false
   }
  }
  for(const [ci,t] of r.crossUses)for(const o of crossBook[ci])if(clash(start+t-o.t,r.k,o.k,3.4))return false
  for(const [t,stage] of r.stops){const w=SIGNAL[stage],ph=mod(start+t,SIGNAL.C);if(ph<w[0]+.6||ph>w[1]-1.2)return false}
  return true
 }
 function place(r,start,len){
  for(const u of r.trackUses){if(!book.has(u.tr.id))book.set(u.tr.id,[]);book.get(u.tr.id).push({a:u.a,b:u.b,c:start+u.c,len,k:r.k})}
  for(const [ci,t] of r.crossUses)crossBook[ci].push({t:start+t,k:r.k})
 }
 const rnd=rng(77151)
 const cars=[]
 // Round robin: each route walks forward through its own period, placing cars in platoons.
 const state=routes.map(()=>({t:rnd()*8,prev:4.8,done:false}))
 for(let pass=0;pass<5000&&state.some(s=>!s.done);pass++){
  routes.forEach((r,ri)=>{
   const s=state[ri];if(s.done)return
   if(rnd()>r.weight/1.6)return
   const x=rnd()
   const type=r.kinds.includes(COACH)&&x<.1?COACH:r.kinds.includes(VAN)&&x<.22?VAN:x<.46?CAB:SEDAN
   const len=CAR_LENGTH[type]
   const vm=r.vmin??=Math.max(3.5,Math.min(...r.trackUses.map(u=>minV(u.tr,u.a,u.b))))
   const hNom=(s.prev/2+len/2+3.2)/Math.max(vm,6)
   let t=s.t+hNom*(rnd()<.22?2.5+rnd()*6:1+rnd()*.8),ok=false
   for(let tries=0;tries<40&&t<r.T;tries++,t+=.4+rnd()*.6)if(fits(r,t,len)){ok=true;break}
   if(t>=r.T){s.done=true;return}
   s.t=t
   if(!ok)return
   place(r,t,len)
   cars.push({route:ri,t0:t,type,len})
   s.prev=len
  })
 }
 network.cache={routes,cars,cross,tracks,ms:performance.now()-t0}
 return network.cache
}
const vminCache=new Map()
function minV(t,a,b){const k=t.id*1e6+a*1000+b;let m=vminCache.get(k);if(m==null){m=Infinity;for(let i=a;i<=b;i++)m=Math.min(m,t.v[i]);vminCache.set(k,m)}return m}

// Where every car is at clock t (CPU, for the audio). Returns [{x,y,z,vx,vy,vz,type,vis}].
export function carsAt(clock,near=null,radius=80){
 const {routes,cars}=network(),out=[]
 for(const c of cars){
  const r=routes[c.route]
  const tau=((clock-c.t0)%r.T+r.T)%r.T
  // binary search the route timeline
  let lo=0,hi=r.TM.length-1
  while(hi-lo>1){const m=(lo+hi)>>1;if(r.TM[m]<=tau)lo=m;else hi=m}
  if(!r.V[lo])continue
  const span=r.TM[hi]-r.TM[lo]||1,k=Math.min(1,(tau-r.TM[lo])/span)
  const x=r.X[lo]+(r.X[hi]-r.X[lo])*k,y=r.Y[lo]+(r.Y[hi]-r.Y[lo])*k,z=r.Z[lo]+(r.Z[hi]-r.Z[lo])*k
  if(near&&Math.hypot(x-near[0],y-near[1],z-near[2])>radius)continue
  const sp=r.SP[lo]+(r.SP[hi]-r.SP[lo])*k,d=Math.hypot(r.X[hi]-r.X[lo],r.Y[hi]-r.Y[lo],r.Z[hi]-r.Z[lo])||1
  out.push({x,y,z,vx:(r.X[hi]-r.X[lo])/d*sp,vy:(r.Y[hi]-r.Y[lo])/d*sp,vz:(r.Z[hi]-r.Z[lo])/d*sp,type:c.type,speed:sp})
 }
 return out
}
export const TRACKS=tracks
