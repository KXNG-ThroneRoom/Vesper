// r7-train: the express on the district loop. Its timetable is a pure function of the scene clock,
// so a frozen clock, reduced motion and the render harnesses all show the same train, and the
// steam plume can ask where the chimney was at any earlier moment.
//
// Speed: 30 m/s on the straights, slowing so that the whole train (not just the engine) takes each
// curve within 2.6 m/s² of lateral acceleration (about 1.1 of it taken by the cant), stopping at both stations
// for DWELL seconds. Accelerates and brakes at 1 m/s².
//
// Articulation: the locomotive, the tender and each of the ten cars ride on two bogies that follow
// the rail. A body is placed on the chord between its bogies (so it overhangs the inside of a curve
// as a real carriage does), pitched to the grade and rolled with the cant.
import {LOOP,STATIONS} from './railway-path.js'

export const VTOP=30,ALAT=2.6,ACC=1,DEC=1,DWELL=18
export const TRAIN_LENGTH=216
// Units in the train's own straight layout (viaduct.js train: nose at x = 0, travelling +x).
// [front bogie x, rear bogie x]
export const UNITS=[[-5,-16],[-22.75,-27.75]]
for(let k=0;k<10;k++){const xf=-31-k*18.6,xr=xf-17.6;UNITS.push([xf-3.2,xr+(k===9?4.4:3.2)])}
// Which unit a point of the straight layout belongs to (by its x).
export const unitOf=x=>x>-20?0:x>-31?1:2+Math.min(9,Math.max(0,Math.floor((-31-x)/18.6)))

// ── timetable ────────────────────────────────────────────────────────────────
const L=LOOP.length,DS=1,M=Math.ceil(L/DS)
const q=new Float64Array(8)
const vCurve=new Float64Array(M)
for(let i=0;i<M;i++){const k=Math.abs(LOOP.at(i*DS,q)[5]);vCurve[i]=Math.min(VTOP,k>1e-5?Math.sqrt(ALAT/k):VTOP)}
// The nose may not run faster than the slowest curve anywhere under the train.
const vLim=new Float64Array(M)
for(let i=0;i<M;i++){let v=VTOP;for(let d=0;d<=TRAIN_LENGTH;d+=2)v=Math.min(v,vCurve[(i-Math.round(d/DS)+M*2)%M]);vLim[i]=v}
const stops=STATIONS.map(st=>Math.round(LOOP.wrap(st.stop)/DS)%M).sort((a,b)=>a-b)
for(const i of stops)vLim[i]=0
// Forward (acceleration) and backward (braking) passes, started at a stop so the loop closes.
const v=Float64Array.from(vLim)
for(let pass=0;pass<2;pass++){
 for(let n=1;n<=M;n++){const i=(stops[0]+n)%M,j=(i-1+M)%M;v[i]=Math.min(v[i],Math.sqrt(v[j]*v[j]+2*ACC*DS))}
 for(let n=1;n<=M;n++){const i=(stops[0]-n+M*2)%M,j=(i+1)%M;v[i]=Math.min(v[i],Math.sqrt(v[j]*v[j]+2*DEC*DS))}
}
// Time along one lap, starting at the first stop, with dwells inserted at every stop.
const TS=new Float64Array(M+1+stops.length*2),SS=new Float64Array(TS.length),VS=new Float64Array(TS.length)
let n=0,t=0
for(let k=0;k<=M;k++){
 const i=(stops[0]+k)%M
 if(stops.includes(i)&&k<M){TS[n]=t;SS[n]=k*DS;VS[n]=0;n++;t+=DWELL}
 TS[n]=t;SS[n]=k*DS;VS[n]=v[i];n++
 if(k<M){const j=(i+1)%M;t+=2*DS/Math.max(1e-3,v[i]+v[j])}
}
const COUNT=n
export const LAP=t
const S_START=stops[0]*DS
// The opening Terrace shot: at clock 0 the nose is 39 m along the straight, as it always was.
const T0=(()=>{const target=LOOP.wrap(39-S_START);for(let k=1;k<COUNT;k++)if(SS[k]>=target){const f=(target-SS[k-1])/(SS[k]-SS[k-1]||1);return TS[k-1]+(TS[k]-TS[k-1])*f}return 0})()

// Where the nose is at scene time t: {s, v}.
export function trainAt(time,o={s:0,v:0}){
 const u=((time+T0)%LAP+LAP)%LAP
 let lo=0,hi=COUNT-1
 while(lo<hi-1){const m=(lo+hi)>>1;if(TS[m]<=u)lo=m;else hi=m}
 const dt=TS[hi]-TS[lo]
 if(dt<=1e-9){o.s=LOOP.wrap(S_START+SS[lo]);o.v=0;return o}
 // constant acceleration within a step: s = s0 + v0 τ + ½ a τ²
 const tau=u-TS[lo],v0=VS[lo],v1=VS[hi],a=(v1-v0)/dt
 o.s=LOOP.wrap(S_START+SS[lo]+v0*tau+.5*a*tau*tau);o.v=v0+a*tau
 return o
}

// Body placement. Writes 12 column-major 4×4 matrices (world from straight layout) into out.
const pf=new Float64Array(8),pr=new Float64Array(8)
export function placeUnits(sNose,out,info){
 for(let k=0;k<UNITS.length;k++){
  const [b1,b0]=UNITS[k],c=(b0+b1)/2
  LOOP.at(sNose+b1,pf);LOOP.at(sNose+b0,pr)
  let ux=pf[0]-pr[0],uy=pf[1]-pr[1],uz=pf[2]-pr[2];const l=Math.hypot(ux,uy,uz)||1;ux/=l;uy/=l;uz/=l
  const mx=(pf[0]+pr[0])/2,my=(pf[1]+pr[1])/2,mz=(pf[2]+pr[2])/2
  const roll=-(pf[6]+pr[6])/2                       // lean into the curve
  // basis: X along the chord, Z to the right (horizontal), Y up; then roll about X
  const hz=Math.hypot(ux,uz)||1
  let zx=-uz/hz,zy=0,zz=ux/hz                         // right = forward × up, horizontal
  let yx=zy*uz-zz*uy,yy=zz*ux-zx*uz,yz=zx*uy-zy*ux    // up = right × forward
  const cr=Math.cos(roll),sr=Math.sin(roll)
  const Yx=yx*cr+zx*sr,Yy=yy*cr+zy*sr,Yz=yz*cr+zz*sr
  const Zx=zx*cr-yx*sr,Zy=zy*cr-yy*sr,Zz=zz*cr-yz*sr
  const o=k*16
  out[o]=ux;out[o+1]=uy;out[o+2]=uz;out[o+3]=0
  out[o+4]=Yx;out[o+5]=Yy;out[o+6]=Yz;out[o+7]=0
  out[o+8]=Zx;out[o+9]=Zy;out[o+10]=Zz;out[o+11]=0
  out[o+12]=mx-ux*c;out[o+13]=my-uy*c;out[o+14]=mz-uz*c;out[o+15]=1
  if(info&&k===0){info.x=pf[0];info.y=pf[1];info.z=pf[2];info.dx=ux;info.dz=uz}
 }
 return out
}
// A point of the straight layout (x, y, z) carried onto the curved train at sNose → [x, y, z].
const one=new Float64Array(16*UNITS.length)
export function carry(sNose,x,y,z,o=[0,0,0]){
 placeUnits(sNose,one)
 const m=unitOf(x)*16
 o[0]=one[m]*x+one[m+4]*y+one[m+8]*z+one[m+12]
 o[1]=one[m+1]*x+one[m+5]*y+one[m+9]*z+one[m+13]
 o[2]=one[m+2]*x+one[m+6]*y+one[m+10]*z+one[m+14]
 return o
}

// The chimney at scene time t: world position of the stovepipe mouth (layout (-8, 11.6, 0)), the
// engine's heading and speed. For the steam plume's emission history.
const st={s:0,v:0},lf=new Float64Array(8),lr=new Float64Array(8)
export function stackAt(time,o){
 trainAt(time,st)
 const [b1,b0]=UNITS[0]
 LOOP.at(st.s+b1,lf);LOOP.at(st.s+b0,lr)
 let ux=lf[0]-lr[0],uy=lf[1]-lr[1],uz=lf[2]-lr[2];const l=Math.hypot(ux,uy,uz)||1;ux/=l;uy/=l;uz/=l
 const c=(b0+b1)/2,x=-8-c,roll=-(lf[6]+lr[6])/2,h=11.6
 // up, leaning into the curve: the stack top swings inward by h·sin(roll)
 const hz=Math.hypot(ux,uz)||1,rx=-uz/hz,rz=ux/hz
 o[0]=(lf[0]+lr[0])/2+ux*x+rx*h*Math.sin(roll)
 o[1]=(lf[1]+lr[1])/2+uy*x+h*Math.cos(roll)
 o[2]=(lf[2]+lr[2])/2+uz*x+rz*h*Math.sin(roll)
 o[3]=ux/hz;o[4]=uz/hz;o[5]=st.v
 o[6]=LOOP.inTunnel(st.s-8)?1:0
 return o
}
