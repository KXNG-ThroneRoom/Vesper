// r7-train: the district loop's alignment. Pure data and maths (no three.js), shared by the
// railway model (railway.js), the train's placement (main.js), its plume (steam.js), its sound
// (score.js) and the survey tools.
//
// A classic railway alignment: straight tangents between points of intersection (PI), each corner
// a circular curve of radius R. s is metres along the rail in the direction of travel; s = 0 is the
// old straight viaduct's own origin (rail.origin), so on the straight s equals its local x.
// The loop runs east along the straight, north up the east edge, west along the Long Street canyon
// over the Shift Halt, south through the West Tower and back onto the straight.
import {rail} from './district.js'

const [OX,OY,OZ]=rail.origin
const DX=Math.cos(rail.turn),DZ=-Math.sin(rail.turn)       // travel direction on the straight
const lineX=x=>{const l=(x-OX)/DX;return [x,OZ+DZ*l]}       // the straight's line where it reaches x
// Corners in travel order, [x, z, radius]. The first and last lie on the straight's line beyond its
// deck ends (local x ±240), so the old viaduct stays one straight run.
export const PI=[
 [...lineX(436),118],          // south-east: off the straight's east end, sweeping north
 [436,-438.5,62],              // north-east
 [-268,-433,62],               // north-west, into the West Tower
 [...lineX(-268),58],          // south-west, out of the tower and onto the straight
]

function build(){
 const n=PI.length,seg=[]
 const leg=PI.map((p,i)=>{const q=PI[(i+1)%n],dx=q[0]-p[0],dz=q[1]-p[1],l=Math.hypot(dx,dz);return {dx:dx/l,dz:dz/l,l}})
 const corner=PI.map((p,i)=>{
  const a=leg[(i+n-1)%n],b=leg[i],R=p[2]
  const turn=Math.atan2(a.dx*b.dz-a.dz*b.dx,a.dx*b.dx+a.dz*b.dz)   // signed, in the x-z angle sense
  const T=R*Math.tan(Math.abs(turn)/2),sg=Math.sign(turn)
  const pin=[p[0]-a.dx*T,p[1]-a.dz*T]
  return {p,R,turn,T,sg,h0:Math.atan2(a.dz,a.dx),in:pin,out:[p[0]+b.dx*T,p[1]+b.dz*T],
   centre:[pin[0]-a.dz*R*sg,pin[1]+a.dx*R*sg]}
 })
 let s=0
 for(let i=0;i<n;i++){
  const c=corner[i],c2=corner[(i+1)%n]
  if(leg[i].l<c.T+c2.T-1e-6)throw new Error('railway: corners '+i+' and '+((i+1)%n)+' overlap')
  seg.push({kind:'arc',c,s0:s,len:c.R*Math.abs(c.turn)});s+=c.R*Math.abs(c.turn)
  const l=Math.hypot(c2.in[0]-c.out[0],c2.in[1]-c.out[1])
  seg.push({kind:'line',a:c.out,s0:s,len:l,dx:leg[i].dx,dz:leg[i].dz});s+=l
 }
 return {seg,corner,total:s}
}
const {seg:SEG,corner:CORNER,total:LENGTH}=build()
// Where the origin falls: on the straight leg (the one that ends at corner 0).
const S0=(()=>{const g=SEG[SEG.length-1];return g.s0+(OX-g.a[0])*g.dx+(OZ-g.a[1])*g.dz})()

export const wrap=s=>((s%LENGTH)+LENGTH)%LENGTH
export const delta=(a,b)=>{let d=wrap(a-b);if(d>LENGTH/2)d-=LENGTH;return d}

// Exact plan position at s: [x, z, dx, dz, curvature]; curvature + = a left turn (yaw increasing).
function planAt(s,o){
 const u=wrap(s+S0)
 let lo=0,hi=SEG.length-1
 while(lo<hi){const m=(lo+hi+1)>>1;if(SEG[m].s0<=u)lo=m;else hi=m-1}
 const g=SEG[lo],d=u-g.s0
 if(g.kind==='line'){o[0]=g.a[0]+g.dx*d;o[1]=g.a[1]+g.dz*d;o[2]=g.dx;o[3]=g.dz;o[4]=0;return o}
 const c=g.c,h=c.h0+c.sg*d/c.R
 o[0]=c.centre[0]+Math.sin(h)*c.R*c.sg;o[1]=c.centre[1]-Math.cos(h)*c.R*c.sg
 o[2]=Math.cos(h);o[3]=Math.sin(h);o[4]=-c.sg/c.R
 return o
}

// Tables every half metre: smoothed curvature (cant ramps over the tangents), cant, rail height.
const STEP=.5,N=Math.ceil(LENGTH/STEP)
const tmp=new Float64Array(5)
const K=new Float64Array(N)
for(let i=0;i<N;i++)K[i]=planAt(i*STEP,tmp)[4]
function smooth(arr,W){
 const h=Math.round(W/STEP),out=new Float64Array(N);let acc=0
 for(let k=-h;k<=h;k++)acc+=arr[(k+N)%N]
 for(let i=0;i<N;i++){out[i]=acc/(2*h+1);acc+=arr[(i+h+1)%N]-arr[(i-h+N)%N]}
 return out
}
const KS=smooth(K,22)
// Cant: full 6.5° on curves of 150 m and tighter, eased in and out. + = lean into a left turn.
export const CANT=6.5*Math.PI/180
const BANK=Float64Array.from(KS,k=>Math.sign(k)*CANT*Math.min(1,Math.abs(k)*150))

// Nearest s to a plan point (coarse, for tools and profile knots).
export function sOf(x,z){let bs=0,bd=Infinity;for(let s=0;s<LENGTH;s+=1){planAt(s,tmp);const d=(tmp[0]-x)**2+(tmp[1]-z)**2;if(d<bd){bd=d;bs=s}}return bs}

// ── stations ─────────────────────────────────────────────────────────────────
// stop: where the locomotive's nose halts (s). The platform runs back from there, one train long.
// side: +1 = platform on the right of the direction of travel, -1 = left.
const PLATFORM=226
export const STATIONS=[
 {id:'ironside',name:'Ironside',stop:sOf(436,-366),side:1},          // east edge, platform outboard
 {id:'long-street',name:'Long Street · Shift Halt',stop:sOf(-97,-433.5),side:-1}, // over the Undercity's halt
].map(st=>({...st,from:st.stop-PLATFORM+4,to:st.stop+4,length:PLATFORM}))

// ── the West Tower tunnel ────────────────────────────────────────────────────
// The line bores through the West Tower (skyline block, x -286..-210 at this height) close to its
// west face. Faces measured by casting along x = -268 (tools/rail-ray.mjs): north face z -384.25,
// south face z -329.75, both flat from below the rail to y -26. Collision is unchanged: the
// tower stays solid and the tunnel is a painted bore with lit portals.
export const TUNNEL={id:'west-tower',north:-384.25,south:-329.75,top:-26}
// s where the centreline crosses the plane z = Z (bisection near a guess; the line runs south there)
function crossZ(Z,guess){let a=guess-30,b=guess+30;for(let k=0;k<50;k++){const m=(a+b)/2;if(planAt(m,tmp)[1]<Z)a=m;else b=m}return (a+b)/2}
TUNNEL.from=crossZ(TUNNEL.north,sOf(-268,TUNNEL.north))
TUNNEL.to=crossZ(TUNNEL.south,sOf(-268,TUNNEL.south))
// ── vertical profile ─────────────────────────────────────────────────────────
// The north leg runs 8 m higher, over the Belfry causeway walk; the straight keeps the old -44.
// Each change of grade is a parabolic vertical curve V metres long; the grade between is constant
// (about 2.3 % up the north-east corner, 2 % down through the West Tower). Stations stay level.
export const LOW=OY,HIGH=OY+8
const V=40
export const PROFILE={rise:[STATIONS[0].to+2,STATIONS[1].from-2],fall:[STATIONS[1].to+2,LENGTH-246]}
// height fraction 0..1 of a ramp from a to b with vertical curves of length V at both ends
function ramp(a,b,x){
 if(x<=a)return 0;if(x>=b)return 1
 const L=b-a,v=Math.min(V,L/2),g=1/(L-v)   // grade that climbs 1 over the ramp
 if(x<a+v)return g*(x-a)**2/(2*v)
 if(x>b-v)return 1-g*(b-x)**2/(2*v)
 return g*(x-a-v/2)
}
function heightAt(s){
 const {rise,fall}=PROFILE,u=wrap(s)
 return LOW+(HIGH-LOW)*(ramp(rise[0],rise[1],u)-ramp(fall[0],fall[1],u))
}
const Y=Float64Array.from({length:N},(_,i)=>heightAt(i*STEP))

// Lookup at s: [x, y, z, dx, dz, curvature (smoothed), cant, grade, curvature (exact)].
const out=new Float64Array(9),pl=new Float64Array(5)
export function at(s,o=out){
 planAt(s,pl)
 const u=wrap(s)/STEP,i=Math.floor(u)%N,f=u-Math.floor(u),j=(i+1)%N
 o[0]=pl[0];o[2]=pl[1];o[3]=pl[2];o[4]=pl[3]
 o[1]=Y[i]+(Y[j]-Y[i])*f
 o[5]=KS[i]+(KS[j]-KS[i])*f
 o[6]=BANK[i]+(BANK[j]-BANK[i])*f
 o[7]=(Y[j]-Y[i])/STEP
 o[8]=pl[4]
 return o
}

export const LOOP={
 length:LENGTH,at,wrap,delta,sOf,corners:CORNER,stations:STATIONS,profile:PROFILE,tunnel:TUNNEL,
 inTunnel:s=>{const w=wrap(s);return w>TUNNEL.from&&w<TUNNEL.to},
 // [x, y, z] every `every` metres, for tools
 sample(every=1){const r=[];for(let s=0;s<LENGTH;s+=every){const q=at(s);r.push([q[0],q[1],q[2]])}return r},
 // the old straight viaduct carries s in [LENGTH-240, LENGTH) and [0, 240]
 onOldDeck:s=>{const w=wrap(s);return w<=240||w>=LENGTH-240},
}
