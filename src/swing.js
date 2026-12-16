// Hung and pivoting things that answer the wind and the clock (r4-swing, 2026-12-16).
//
// One mesh, one draw call, for everything that hangs or turns: market and lane lanterns, shop signs
// on brackets, wind chimes and door bells, weathervanes, chimney cowls, roof ventilators, and the
// bronze bells of the Belfry and of the Loggia of Hours. Every vertex carries its rest position and
// the pivot it hangs or turns about; the vertex shader moves it from the shared clock and the shared
// wind (src/wind.js), so hundreds of things cost no CPU. Only ten bells, the vane heading and the
// ventilator spin are worked out on the CPU, once a frame, into a few uniforms.
//
// The bells mirror the Loggia clock in src/score.js: same schedule, same real local time (see
// CHIME/chimeEvents below). A clock strike is a bell swinging up and its clapper meeting the lip.
//
// Fragment: the city's own paint (paint.js, BUILDING) with the shared bus as its last step.
// Added after collision, so nothing here is solid; nothing here sits on a route.
import * as T from 'three'
import {paint,halo} from './paint.js'
import {busGLSL} from './bus.js'
import {windGLSL,windDirection,windStrength,windGust} from './wind.js'
import {HUNG,boxFaces,barFaces,bellFaces,BELL_DEPTH,boxLantern,chime,doorBell,sign,armFaces} from './lanterns.js'
import {BELFRY_BELLS,BELFRY_VANES} from './belfry.js'
import {district} from './district.js'
import {WICK} from './spine.js'

// ---------------------------------------------------------------- the clock (mirrors src/score.js)
// Quarter phrases on four bells (G4 Bb4 C5 D5), one phrase at :15, two at :30, three at :45, four
// before the hour, timed so the first hour stroke (C3) lands on the hour; then the hour count,
// twelve-hour, 3.3 s apart. Times are the player's own local clock (Date). Keep in step with
// score.js `Q_PHRASES`, `Q_ORDER`, `Q_STEP`, `Q_PHRASE`, `HOUR_LEAD`, `HOUR_STEP` and `ring()`.
export const CHIME={
 phrases:[[67,70,74,72],[74,70,72,67],[72,74,70,67],[67,72,70,74],[74,72,70,67]],
 order:{1:[0],2:[1,2],3:[3,4,0],0:[1,2,3,4]},
 step:1.15,phrase:6.2,lead:4*6.2+1.2,hourStep:3.3
}
// Which bell sounds each note: 0 G4, 1 Bb4, 2 C5, 3 D5 (the quarter bells), 4 the hour bell (C3).
export const VOICE={67:0,70:1,72:2,74:3,48:4}
// Every strike belonging to the chime for the quarter mark `mark` (a Date on :00/:15/:30/:45):
// [{voice, at (ms since epoch)}], in time order. Pure: the same Date gives the same list.
export function chimeEvents(mark){
 const quarter=Math.round(mark.getMinutes()/15)%4,start=mark.getTime()-(quarter===0?CHIME.lead*1000:0),out=[]
 CHIME.order[quarter].forEach((p,i)=>CHIME.phrases[p].forEach((m,k)=>out.push({voice:VOICE[m],at:start+(i*CHIME.phrase+k*CHIME.step)*1000})))
 if(quarter===0)for(let k=0,n=mark.getHours()%12||12;k<n;k++)out.push({voice:4,at:mark.getTime()+k*CHIME.hourStep*1000})
 return out
}
// The strikes that can be sounding or about to sound at wall time ms: the chimes of the quarter
// mark just passed and the one coming (the hour's quarter phrases start 26 s early).
export function strikesNear(ms){
 const d=new Date(ms),prev=new Date(ms-((d.getMinutes()%15)*60+d.getSeconds())*1000-d.getMilliseconds())
 return [...chimeEvents(prev),...chimeEvents(new Date(prev.getTime()+900000))]
}

// ---------------------------------------------------------------- bell motion
// A strike: the bell is pulled up to one side over P seconds, peaks DELTA before the sound, and swings
// back through, dying away (consecutive hour strokes 3.3 s apart build a steady swing). The clapper
// lags as the bell rises, catches up as it slows, and meets the lip of the high side exactly on the
// audible strike, then bounces back and settles. Pure functions of wall time: renders and play agree.
const DELTA=.18
function pulse(tau,P,D){
 if(tau<-P)return 0
 if(tau<0)return .5-.5*Math.cos(Math.PI*(tau+P)/P)
 return Math.cos(Math.PI*tau/P)*Math.exp(-(tau/D)*(tau/D))
}
function bellAngle(b,events,t){ // t: wall time in seconds; events: this bell's strike times in seconds
 let a=0
 for(const s of events){const tau=t-(s-DELTA);if(tau>-b.P&&tau<4*b.D)a+=pulse(tau,b.P,b.D)}
 return b.A*a
}
function clapperRel(b,events,t){ // the clapper's angle relative to the bell; +rmax is the high lip
 let r=0
 const W=b.P+DELTA
 for(const s of events){const tau=t-s
  if(tau>-W&&tau<0){const x=(tau+W)/W,m=Math.max(0,(x-.55)/.45);r+=-.5*Math.sin(Math.PI*x)+m*m*(3-2*m)}
  else if(tau>=0&&tau<3)r+=Math.exp(-tau/.4)*Math.cos(tau*6.5)}
 return b.rmax*Math.max(-1,Math.min(1,r))
}

// ---------------------------------------------------------------- the weather side
// Vanes follow the wind's heading through a damped second-order response (slow, slight overshoot),
// written as a weighted sum over the recent past so it needs no state. Cowls are heavier still.
function heading(t,om,zeta){
 const a0=dirAngle(windDirection(t));let s=0,w=0
 const od=om*Math.sqrt(1-zeta*zeta)
 for(let k=0;k<64;k++){const tau=k*.25,h=Math.exp(-zeta*om*tau)*Math.sin(od*tau+.35)
  let d=dirAngle(windDirection(t-tau))-a0;d=Math.atan2(Math.sin(d),Math.cos(d));s+=h*d;w+=h}
 return a0+s/w
}
const dirAngle=([dx,dz])=>Math.atan2(-dz,dx) // the angle that turns local +x onto the wind's heading
// The ventilators turn with the running integral of the wind's strength (windStrength in wind.js).
const spin=t=>.6*t-(.12/.043)*Math.cos(.043*t)-(.08/.13)*Math.cos(.13*t+1)

// ---------------------------------------------------------------- shader
const VERT=`
 varying vec3 world,hue,assetP;
 flat varying vec3 assetN,worldN;
 varying float glassy;
 attribute vec3 paneId;varying vec3 pane;
 attribute vec3 tint,pivot,axis;
 attribute vec4 swing;
 uniform float clock;
 uniform float swingBell[16],swingClap[16];
 uniform vec3 swingVane;
 ${windGLSL}
 vec3 turn(vec3 v,vec3 k,float a){float c=cos(a),s=sin(a);return v*c+cross(k,v)*s+k*dot(k,v)*(1.-c);}
 // A hung body's tilt (radians, as a horizontal vector toward which its foot swings): a steady lean
 // with the air, and a swing at its own period that the gusts feed. Heavier swings slower, leans less,
 // and answers a gust a little later. L: pivot to body (m), m: heft, seed: phase.
 vec2 sway(vec3 P,float L,float m,float seed){
  float lag=.4*m;
  vec3 w=windAt(P,clock-lag);
  float g=windGust(P,clock-lag);
  vec2 d=wind.xy;
  float om=clamp(sqrt(9.81/max(L,.05)),1.2,3.6)/(.75+.25*m);
  float ph=clock*om+seed*6.2832;
  vec2 t=w.xz*(.1/m)+d*sin(ph)*(.01+.055*g*g)/m+vec2(-d.y,d.x)*sin(ph*.73+seed*11.)*(.005+.022*g)/m;
  float a=length(t);
  return a>.35?t*.35/a:t;
 }
 void main(){
  vec3 p=position,N=normal;
  float mode=swing.x;
  if(mode>.5&&mode<2.5){        // 1 pendulum, 2 hinge (a sign on its rings: only across the arm)
   vec2 t=sway(pivot,swing.y,swing.z,swing.w);
   if(mode>1.5){vec2 n=normalize(vec2(-axis.z,axis.x));t=n*dot(t,n);}
   float a=length(t);
   if(a>1e-5){vec3 k=vec3(-t.y,0.,t.x)/a;p=pivot+turn(p-pivot,k,a);N=turn(N,k,a);}
  }else if(mode>2.5&&mode<3.5){ // 3 bell: body (swing.z 0) or clapper (1, hung swing.w below the pivot)
   int i=int(swing.y+.5);
   if(swing.z>.5){vec3 c=pivot-vec3(0.,swing.w,0.);float r=swingClap[i];p=c+turn(p-c,axis,r);N=turn(N,axis,r);}
   float A=swingBell[i];
   p=pivot+turn(p-pivot,axis,A);N=turn(N,axis,A);
  }else if(mode>3.5){           // 4 vane or cowl, 5 ventilator: a turn about the vertical through the pivot
   float a=mode<4.5
    ?(swing.y<.5?swingVane.x:swingVane.y)+swing.w*sin(clock*(1.1+.4*swing.z)+swing.z*6.283)*(.25+.75*windGust(pivot,clock))
    :swingVane.z*swing.y+swing.z*6.283;
   float c=cos(a),s=sin(a);vec3 q=p-pivot;
   p=pivot+vec3(c*q.x+s*q.z,q.y,-s*q.x+c*q.z);N=vec3(c*N.x+s*N.z,N.y,-s*N.x+c*N.z);
  }
  // Paint and light are bound to the thing's own surface: read at rest, drawn where it has swung.
  assetP=position;hue=tint;glassy=step(.99,tint.r);assetN=normal;
  worldN=mat3(modelMatrix)*N;
  world=(modelMatrix*vec4(position,1.)).xyz;
  pane=paneId;
  gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(p,1.);
 }`
function material(u){
 const m=paint(u,false,'BUILDING')
 m.vertexShader=VERT
 let fs=m.fragmentShader
 const main=fs.lastIndexOf('void main(){')
 if(!fs.includes('VESPER_BUS'))fs=fs.slice(0,main)+busGLSL+fs.slice(main)
 if(!/c\s*=\s*bus\(c/.test(fs)){const k=fs.lastIndexOf('gl_FragColor=vec4(c,1.);');fs=fs.slice(0,k)+'c=bus(c,world);'+fs.slice(k)}
 m.fragmentShader=fs
 return m
}

// ---------------------------------------------------------------- geometry
const MODE={fixed:0,pendulum:1,hinge:2,bell:3,vane:4,turbine:5}
function writer(){
 const pos=[],nor=[],tint=[],piv=[],ax=[],sw=[]
 const rgb=c=>[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255]
 function tri(a,b,c,col,P,A,S){
  const ux=c[0]-b[0],uy=c[1]-b[1],uz=c[2]-b[2],vx=a[0]-b[0],vy=a[1]-b[1],vz=a[2]-b[2]
  let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const l=Math.hypot(nx,ny,nz)
  if(l<1e-9)return
  nx/=l;ny/=l;nz/=l
  const t=rgb(col)
  for(const v of[a,b,c]){pos.push(...v);nor.push(nx,ny,nz);tint.push(...t);piv.push(...P);ax.push(...A);sw.push(...S)}
 }
 function put(faces,mode,P=[0,0,0],A=[0,0,1],a=0,b=0,c=0){
  const S=[MODE[mode],a,b,c]
  for(const [p0,p1,p2,p3,col] of faces){tri(p0,p1,p2,col,P,A,S);tri(p0,p2,p3,col,P,A,S)}
 }
 function mesh(){
  const g=new T.BufferGeometry(),f=a=>new T.Float32BufferAttribute(a,3)
  g.setAttribute('position',f(pos));g.setAttribute('normal',f(nor));g.setAttribute('tint',f(tint))
  g.setAttribute('pivot',f(piv));g.setAttribute('axis',f(ax));g.setAttribute('swing',new T.Float32BufferAttribute(sw,4))
  g.setAttribute('paneId',f(new Array(pos.length).fill(0)))
  return g
 }
 return {put,mesh,get count(){return pos.length/3}}
}
const hash=(x,y,z)=>{const s=Math.sin(x*12.9898+y*78.233+z*37.719)*43758.5453;return s-Math.floor(s)}

// A weathervane: a gilt arrow with a fanned Deco tail on a rod, compass arms fixed beneath.
// s: length of the arrow (m). The arrow is built pointing +x (into the wind once turned).
function vane(put,x,y,z,s,seed){
 const fixed=[],F=[],GILT=0xd6a24e,DARK=0x1a1712
 barFaces(fixed,[x,y,z],[x,y+s*.9,z],s*.035,DARK)
 for(const [dx,dz] of[[1,0],[0,1]])barFaces(fixed,[x-dx*s*.28,y+s*.32,z-dz*s*.28],[x+dx*s*.28,y+s*.32,z+dz*s*.28],s*.02,DARK)
 boxFaces(fixed,x,y+s*.55,z,s*.09,s*.09,s*.09,GILT)
 const h=y+s*.75,w=s*.018
 F.push([[x-s*.42,h-w,z],[x+s*.36,h-w,z],[x+s*.36,h+w,z],[x-s*.42,h+w,z],GILT])
 F.push([[x,h-w,z-w],[x,h-w,z+w],[x,h+w,z+w],[x,h+w,z-w],GILT])
 F.push([[x+s*.36,h-s*.09,z],[x+s*.5,h,z],[x+s*.5,h,z],[x+s*.36,h+s*.09,z],GILT])        // arrowhead
 for(let i=0;i<5;i++){const a=(i-2)*.28,r=s*.2                                         // fanned tail
  F.push([[x-s*.32,h,z],[x-s*.32-Math.cos(a-.11)*r,h+Math.sin(a-.11)*r,z],[x-s*.32-Math.cos(a+.11)*r,h+Math.sin(a+.11)*r,z],[x-s*.32,h,z],i%2?GILT:0xb4803a])}
 put(fixed,'fixed')
 put(F,'vane',[x,0,z],[0,1,0],0,seed,.05)
}
// A chimney cowl: a pot, and a hood with its mouth turned away from the wind (built facing +x)
// and a small fin behind. r: pot radius.
function cowl(put,x,y,z,r,seed){
 const pot=[],F=[],TAU=Math.PI*2,n=8,POT=0x3a2a24,HOOD=0x26221f,LIP=0x6a4a30
 for(let i=0;i<n;i++){const a=i*TAU/n,b=a+TAU/n
  pot.push([[x+Math.cos(a)*r,y,z+Math.sin(a)*r],[x+Math.cos(b)*r,y,z+Math.sin(b)*r],[x+Math.cos(b)*r*.8,y+r*1.3,z+Math.sin(b)*r*.8],[x+Math.cos(a)*r*.8,y+r*1.3,z+Math.sin(a)*r*.8],POT])}
 const y0=y+r*1.3,R=r*.82
 // hood: a quarter-turn elbow from straight up round to +x, swept as rings
 const steps=4
 for(let s=0;s<steps;s++){const a0=s/steps*Math.PI/2,a1=(s+1)/steps*Math.PI/2
  for(let i=0;i<n;i++){const a=i*TAU/n,b=a+TAU/n
   F.push([bend(x,y0,z,R,r*.78,a0,a),bend(x,y0,z,R,r*.78,a0,b),bend(x,y0,z,R,r*.78,a1,b),bend(x,y0,z,R,r*.78,a1,a),HOOD])}}
 for(let i=0;i<n;i++){const a=i*TAU/n,b=a+TAU/n // the mouth's lip
  const m=(q,k)=>bend(x,y0,z,R,r*.78*k,Math.PI/2,q)
  F.push([m(a,1),m(b,1),m(b,1.18),m(a,1.18),LIP])}
 F.push([[x-r*.1,y0+R*.6,z],[x-r*.1,y0+R*1.5,z],[x-r*1.2,y0+R*1.2,z],[x-r*1.1,y0+R*.6,z],HOOD]) // fin
 put(pot,'fixed')
 put(F,'vane',[x,0,z],[0,1,0],1,seed,.03)
}
// A point on a pipe of radius rr bent from straight up (ang 0) to pointing +x (ang PI/2) about a
// centre R to the +x side of the stack; a is the angle round the pipe.
function bend(x,y0,z,R,rr,ang,a){
 const cx=x+R-Math.cos(ang)*R,cy=y0+Math.sin(ang)*R
 const nx=-Math.cos(ang),ny=Math.sin(ang) // from the bend centre outward, in the x-y plane
 const o=Math.cos(a)*rr
 return [cx+nx*o,cy+ny*o,z+Math.sin(a)*rr]
}
// A turbine ventilator: a collar, then a spinning head of twisted vanes (alternate light and dark,
// so the turning reads) under a cap.
function ventilator(put,x,y,z,r,seed){
 const base=[],F=[],TAU=Math.PI*2,n=12
 for(let i=0;i<8;i++){const a=i*TAU/8,b=a+TAU/8
  base.push([[x+Math.cos(a)*r*.7,y,z+Math.sin(a)*r*.7],[x+Math.cos(b)*r*.7,y,z+Math.sin(b)*r*.7],[x+Math.cos(b)*r*.7,y+r*.6,z+Math.sin(b)*r*.7],[x+Math.cos(a)*r*.7,y+r*.6,z+Math.sin(a)*r*.7],0x2a2622])}
 const y0=y+r*.6
 for(let i=0;i<n;i++){const a=i*TAU/n,b=a+TAU/n,tw=.45
  const p=(ang,yy,rr)=>[x+Math.cos(ang)*rr,yy,z+Math.sin(ang)*rr]
  F.push([p(a,y0,r*.75),p(b,y0,r*.75),p(b+tw,y0+r*.55,r),p(a+tw,y0+r*.55,r),i%2?0x8a7458:0x2c2824])
  F.push([p(a+tw,y0+r*.55,r),p(b+tw,y0+r*.55,r),p(b+tw*2,y0+r*1.1,r*.6),p(a+tw*2,y0+r*1.1,r*.6),i%2?0x6a5a46:0x221f1c])
  F.push([p(a+tw*2,y0+r*1.1,r*.6),p(b+tw*2,y0+r*1.1,r*.6),[x,y0+r*1.25,z],[x,y0+r*1.25,z],0x3a3028])}
 put(base,'fixed')
 put(F,'turbine',[x,0,z],[0,1,0],1.4+.8*seed,seed)
}

// ---------------------------------------------------------------- the bells
// A bell hung on its headstock: pivot at the gudgeons, swinging about `axis` (horizontal).
// Returns the bell record for the CPU side. voice: which clock note it sounds (VOICE).
function bell(put,idx,voice,pivot,axis,R,o={}){
 const [x,y,z]=pivot,top=y-.12-R*.12,F=[],cl=[],stock=[]
 const bronze=o.bronze??0x6e4a2b
 bellFaces(F,x,top,z,R,o.n??16,bronze,o.lip)
 // headstock: a dark oak beam along the axis, iron straps down to the crown, gudgeons at its ends
 const ax=axis[0],az=axis[2],L=o.stock??R*1.25
 boxFaces(stock,x,y,z,ax?L*2:R*.32,R*.26,az?L*2:R*.32,0x2a1f16)
 for(const s of[-1,1])barFaces(stock,[x+az*s*R*.3,y,z+ax*s*R*.3],[x+az*s*R*.28,top-R*.15,z+ax*s*R*.28],R*.05,0x1a1714)
 boxFaces(stock,x,top+.02,z,R*.62,R*.1,R*.62,0x2b2218)
 if(o.wheel){ // a ringing wheel beside the bell, turning with it
  const wr=o.wheelR??R*1.2,wz=o.wheel,n=16
  for(let i=0;i<n;i++){const a=i*Math.PI*2/n,b=a+Math.PI*2/n,Q=(an,r,d)=>[x+Math.sin(an)*r,y-Math.cos(an)*r,z+wz+d] // (axis along z)
   stock.push([Q(a,wr,-.06),Q(b,wr,-.06),Q(b,wr,.06),Q(a,wr,.06),0x3a2a1c],[Q(a,wr-.12,0),Q(b,wr-.12,0),Q(b,wr,0),Q(a,wr,0),0x2e2216])
   if(i%4===0)barFaces(stock,[x,y,z+wz],Q(a,wr,0),.07,0x2e2216)}
 }
 put(F,'bell',pivot,axis,idx,0,0)
 put(stock,'bell',pivot,axis,idx,0,0)
 // clapper: hung from a staple inside the crown, a rod and a ball reaching the sound bow
 const c=.12+R*.38,l=R*1.05,cy=y-c
 barFaces(cl,[x,cy,z],[x,cy-l,z],R*.07,0x14110f)
 boxFaces(cl,x,cy-l,z,R*.2,R*.24,R*.2,0x1d1915)
 barFaces(cl,[x,cy-l,z],[x,cy-l-R*.18,z],R*.05,0x14110f)
 put(cl,'bell',pivot,axis,idx,1,c)
 // At the ball the inside radius is about .62R; the clapper meets it after this relative angle.
 const ballDepth=c+l-(y-top)
 const inner=.5+.12*Math.min(1,ballDepth/(R*1.1))
 return {idx,voice,P:o.P??.8+R*.42,D:o.D??2.2+R*.6,A:o.A??.6,c,rmax:Math.min(.3,Math.atan2(inner*R-R*.12,l)),seed:hash(x,y,z),pos:pivot}
}

// ---------------------------------------------------------------- overheard lanes
// `overhear(draw)` wraps a district builder (depths, hollow) so that hung lights in it are rehung
// here, swinging, and so that shop doors, balconies, chimneys and stair huts get their signs,
// chimes, cowls and vanes. Everything else passes straight through to the batch.
const HEARD=[]
export function overhear(draw){
 return function heard(api){
  const boxes=[]
  draw({box:(...a)=>boxes.push(a),quad:api.quad,glow:api.glow})
  const keep=analyse(boxes)
  for(let i=0;i<boxes.length;i++)if(keep[i])api.box(...boxes[i])
 }
}
const LAMP=new Set([0xffd492,0x3a3226])
function analyse(boxes){
 const keep=boxes.map(()=>true)
 const big=boxes.filter(b=>b[3]*b[4]*b[5]>3)
 const inside=(x,y,z)=>big.some(b=>Math.abs(x-b[0])<b[3]/2&&Math.abs(y-b[1])<b[4]/2&&Math.abs(z-b[2])<b[5]/2)
 // a cell index of small boxes for touching tests
 const near=(x,y,z,r)=>boxes.filter(b=>Math.abs(b[0]-x)<r+b[3]/2&&Math.abs(b[1]-y)<r+b[4]/2&&Math.abs(b[2]-z)<r+b[5]/2)
 const outward=(x,y,z,nx,nz,d)=>inside(x-nx*d,y,z-nz*d)?1:inside(x+nx*d,y,z+nz*d)?-1:0
 boxes.forEach((b,i)=>{
  const [x,y,z,w,h,d,c]=b
  // A hung light: small, square in plan, lamp-coloured, nothing standing under it or sitting on it.
  if(LAMP.has(c)&&Math.abs(w-d)<.01&&w>=.15&&w<=.5&&h>=.2&&h<=.5){
   const top=y+h/2,bot=y-h/2
   const chain=boxes.find(o=>o!==b&&o[3]<=.06&&o[5]<=.06&&o[4]>=.3&&Math.abs(o[0]-x)<.03&&Math.abs(o[2]-z)<.03&&Math.abs(o[1]-o[4]/2-top)<.2)
   if(!chain&&w>.36)return
   const touching=near(x,y,z,.03).filter(o=>o!==b&&o!==chain&&(Math.abs(o[1]-o[4]/2-top)<.04||Math.abs(o[1]+o[4]/2-bot)<.04)&&o[3]*o[5]<4)
   if(touching.length)return
   keep[i]=false
   if(chain){keep[boxes.indexOf(chain)]=false;boxLantern(x,y,z,w,h,d,c,chain[1]+chain[4]/2,[chain[3]])}
   else boxLantern(x,y,z,w,h,d,c,top+.26)
   return
  }
  // A balcony deck in the Old Quarter (iron, 1 m deep) or the Hollow (0.9 m): a chime or a door bell
  // on an arm off the wall above it, at one end, clear of the french window.
  if((c===0x23252c&&Math.abs(h-.1)<.01||c===0x22252c&&Math.abs(h-.16)<.01)&&(Math.abs(w-1)<.01||Math.abs(d-1)<.01||Math.abs(w-.9)<.01||Math.abs(d-.9)<.01)&&Math.max(w,d)>=1.2){
   const alongX=Math.abs(d-1)<.01||Math.abs(d-.9)<.01,dep=alongX?d:w,len=alongX?w:d
   const nx=alongX?0:1,nz=alongX?1:0,s=outward(x,y,z,nx,nz,dep/2+.3)
   const k=hash(x,y,z)
   if(!s||k<.3)return
   const wall=[x-nx*s*dep/2,0,z-nz*s*dep/2],side=(k>.65?1:-1)*(len/2-.22),wp=[wall[0]+nz*side,0,wall[2]+nx*side]
   const F=[],hook=armFaces(F,wp,[nx*s,0,nz*s],y+2.3,Math.min(.8,dep-.1),.36)
   HEARD.push(F)
   if(k<.8)chime(hook,k*9);else doorBell(hook)
   return
  }
  // A doorway lintel in the Old Quarter: a hanging sign on a bracket over the door.
  if(c===0x14151a&&Math.abs(h-.18)<.01&&Math.min(w,d)>.28&&Math.min(w,d)<.32&&Math.abs(Math.max(w,d)-1.5)<.01){
   const alongX=Math.abs(w-1.5)<.01,nx=alongX?0:1,nz=alongX?1:0,s=outward(x,y,z,nx,nz,.5)
   if(!s)return
   const wall=[x-nx*s*.12,0,z-nz*s*.12]
   sign([wall[0]+nz*.95,0,wall[2]+nx*.95],[nx*s,0,nz*s],y+.4,hash(z,x,y))
   return
  }
  // A gallery shopfront's counter: a sign under the lean-to, on the side away from its lantern.
  if(c===0x35281d&&Math.abs(h-.1)<.01&&Math.abs(Math.min(w,d)-.34)<.01&&Math.max(w,d)>1){
   const alongX=Math.abs(d-.34)<.01,nx=alongX?0:1,nz=alongX?1:0,s=outward(x,y,z,nx,nz,.6)
   if(!s||hash(x,z,y)<.3)return
   const len=Math.max(w,d)/.74,tx=-nz*s,tz=nx*s,wall=[x-nx*s*.22-tx*len*.4,0,z-nz*s*.22-tz*len*.4]
   sign(wall,[nx*s,0,nz*s],y+1.5,hash(y,z,x))
   return
  }
  // Chimney caps: a cowl that turns its back to the wind.
  if(c===0x14151a&&Math.abs(w-1)<.01&&Math.abs(d-1)<.01&&Math.abs(h-.16)<.01){cowls.push([x,y+h/2,z,.26]);return}
  if(c===0x2a2420&&Math.abs(w-.3)<.01&&Math.abs(d-.3)<.01&&Math.abs(h-.7)<.01){cowls.push([x,y+h/2,z,.13]);return}
  // Stair-hut roofs: a vane or a ventilator.
  if(c===0x14151a&&Math.abs(w-2.5)<.01&&Math.abs(d-2.7)<.01&&Math.abs(h-.16)<.01){
   const k=hash(x,y,z);(k<.5?vanes:vents).push([x+(k-.5)*.8,y+h/2,z-.5+k*.6,k]);return}
 })
 return keep
}
const cowls=[],vanes=[],vents=[]

// ---------------------------------------------------------------- the build
export function swing(scene,u){
 const W=writer(),put=W.put,stats={}
 const tally=k=>{stats[k]=(stats[k]||0)+1}
 // 1. Everything hung by the district builders (market strings, overheard lanes).
 for(const h of HUNG.splice(0)){
  tally(h.mode==='hinge'?'signs':h.m<.5?'chimeTubes':'pendulums')
  if(h.fixed)put(h.fixed,'fixed')
  put(h.faces,h.mode,h.pivot,h.axis??[1,0,0],h.L,h.m,hash(...h.pivot))
 }
 for(const F of HEARD.splice(0))put(F,'fixed')
 stats.cowls=cowls.length;stats.roofVanes=vanes.length;stats.ventilators=vents.length
 for(const [x,y,z,r] of cowls.splice(0))cowl(put,x,y,z,r,hash(x,y,z))
 for(const [x,y,z,k] of vanes.splice(0))vane(put,x,y,z,1.5,k)
 for(const [x,y,z,k] of vents.splice(0))ventilator(put,x,y,z,.42,k)

 // 2. The Belfry: four quarter bells in the corner lanterns, the hour bell in the open chamber.
 const bells=[],[bx,by,bz]=district.belfry
 for(const b of BELFRY_BELLS)bells.push(bell(put,bells.length,b.voice,[bx+b.at[0],by+b.at[1],bz+b.at[2]],b.axis,b.R,b))
 for(const v of BELFRY_VANES)vane(put,bx+v[0],by+v[1],bz+v[2],v[3],hash(...v))

 // 3. The Loggia of Hours: the clock's own five bells on a beam between the corner piers of the
 // Wick's first setback, over the clock face, under a copper hood. The sound comes from here.
 {const X=WICK.x+12,y=59,Z0=WICK.z-4,Z1=WICK.z+10,fixed=[] // east face x -66; piers' inner faces z -120, -106
  const bx2=X+2.05
  boxFaces(fixed,bx2,y+.15,(Z0+Z1)/2,.32,.34,Z1-Z0+.4,0x2a2018)                        // the beam, into both piers
  for(const z of[Z0+.5,Z1-.5])barFaces(fixed,[X,y-1.1,z],[bx2,y+.02,z],.14,0x1d1a17)      // knees to the wall
  // hood: a copper pent roof, a gilt drip
  const E=X+3.25
  fixed.push([[X+.02,y+.85,Z0],[X+.02,y+.85,Z1],[E,y+.3,Z1],[E,y+.3,Z0],0x2f5a4a])
  for(let z=Z0+.7;z<Z1;z+=.7)barFaces(fixed,[X+.05,y+.87,z],[E,y+.32,z],.05,0x7a5a2c)   // standing seams
  fixed.push([[E,y+.3,Z0],[E,y+.3,Z1],[E,y+.14,Z1],[E,y+.14,Z0],0xc8963f])
  for(const z of[Z0,Z1])fixed.push([[X+.02,y+.85,z],[E,y+.3,z],[E,y+.14,z],[X+.02,y+.14,z],0x2a2622])
  put(fixed,'fixed')
  const L=[[2,-118.6,.55],[0,-116,.62],[4,-113,1],[1,-110,.58],[3,-107.4,.5]]
  for(const [voice,z,R] of L)bells.push(bell(put,bells.length,voice,[bx2,y-.08,z],[0,0,1],R,{A:voice===4?.5:.66,n:16,stock:R*1.05,bronze:0x74502e,lip:0xb98a4a}))
 }

 // 4. The Wick's needle carries the city's highest vane, turning over the Terrace's view.
 vane(put,WICK.x,349.8,WICK.z,5.2,.3)

 // 5. The Loggia clock tells the real time too: a dial plate laid over the old face (whose painted
 // hands stood at four), with an hour and a minute hand turned from the same wall clock as the bells.
 {const cx=WICK.x+12.05,cy=WICK.loggia+12,cz=WICK.z+3,plate=[],hh=[],mh=[],n=32,x0=cx+.36
  for(let i=0;i<n;i++){const a=i*Math.PI*2/n,b=a+Math.PI*2/n
   plate.push([[x0,cy,cz],[x0,cy+Math.sin(a)*2.78,cz+Math.cos(a)*2.78],[x0,cy+Math.sin(b)*2.78,cz+Math.cos(b)*2.78],[x0,cy,cz],0xeadfc6])
   plate.push([[x0,cy+Math.sin(a)*2.78,cz+Math.cos(a)*2.78],[x0,cy+Math.sin(b)*2.78,cz+Math.cos(b)*2.78],[x0-.32,cy+Math.sin(b)*2.9,cz+Math.cos(b)*2.9],[x0-.32,cy+Math.sin(a)*2.9,cz+Math.cos(a)*2.9],0x8a6a3a])}
  for(let k=0;k<60;k++){const a=k*Math.PI/30,r0=k%5?2.55:2.32,w=k%5?.02:.05
   plate.push([[x0+.01,cy+Math.sin(a)*r0-Math.cos(a)*w,cz+Math.cos(a)*r0+Math.sin(a)*w],[x0+.01,cy+Math.sin(a)*2.68-Math.cos(a)*w,cz+Math.cos(a)*2.68+Math.sin(a)*w],
    [x0+.01,cy+Math.sin(a)*2.68+Math.cos(a)*w,cz+Math.cos(a)*2.68-Math.sin(a)*w],[x0+.01,cy+Math.sin(a)*r0+Math.cos(a)*w,cz+Math.cos(a)*r0-Math.sin(a)*w],k%5?0x3a3026:0x15120f])}
  put(plate,'fixed')
  const hand=(F,len,w,tail,x,col)=>{F.push([[x,cy-tail,cz-w],[x,cy-tail,cz+w],[x,cy+len*.82,cz+w*.7],[x,cy+len*.82,cz-w*.7],col],[[x,cy+len*.82,cz-w*.7],[x,cy+len*.82,cz+w*.7],[x,cy+len,cz],[x,cy+len,cz],col])}
  hand(hh,1.45,.11,.3,x0+.04,0x15120f);hand(mh,2.3,.07,.38,x0+.06,0x15120f)
  boxFaces(mh,x0+.08,cy,cz,.05,.2,.2,0xc8963f)
  put(hh,'bell',[x0,cy,cz],[-1,0,0],10,0,0)
  put(mh,'bell',[x0,cy,cz],[-1,0,0],11,0,0)
 }

 const g=W.mesh()
 u.swingBell={value:new Float32Array(16)};u.swingClap={value:new Float32Array(16)};u.swingVane={value:new T.Vector3()}
 const mesh=new T.Mesh(g,material(u))
 stats.bells=bells.length;stats.vertices=W.count
 mesh.frustumCulled=false;mesh.name='swing';mesh.userData.stats=stats
 scene.add(mesh)

 // Lamplight under the Loggia hood and in the Belfry chamber, so the bronze reads at night.
 const lights=[[WICK.x+14.6,58.3,WICK.z-1.5,2.6,0xffc888,.38],[WICK.x+14.6,58.3,WICK.z+5.5,2.6,0xffc888,.38],[WICK.x+12.7,57.6,WICK.z+3,3.6,0xffd6a0,.3]]
 const hg=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
 hg.instanceCount=lights.length
 hg.setAttribute('centerRadius',new T.InstancedBufferAttribute(new Float32Array(lights.flatMap(l=>l.slice(0,4))),4))
 hg.setAttribute('radiance',new T.InstancedBufferAttribute(new Float32Array(lights.flatMap(l=>[(l[4]>>16&255)/255,(l[4]>>8&255)/255,(l[4]&255)/255,l[5]])),4))
 const glowMesh=new T.Mesh(hg,halo(u));glowMesh.frustumCulled=false;scene.add(glowMesh)

 // CPU side, once a frame: the ten bells from the wall clock, the vane heading and the spin.
 const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches
 let cacheKey=-1,events=[]
 mesh.onBeforeRender=()=>{
  const t=u.clock?.value??0,ms=typeof globalThis.vesperWall==='number'?globalThis.vesperWall:Date.now()
  const key=Math.floor(ms/60000)
  if(key!==cacheKey){cacheKey=key;events=strikesNear(ms)}
  const s=ms/1000
  for(const b of bells){
   const ev=events.filter(e=>e.voice===b.voice).map(e=>e.at/1000)
   const k=reduced?.35:1
   const gust=windGust(b.pos[0],b.pos[2],t)
   u.swingBell.value[b.idx]=k*bellAngle(b,ev,s)+.016*gust*Math.sin(t*(1.1-.2*b.seed)+b.seed*6.28)
   u.swingClap.value[b.idx]=k*clapperRel(b,ev,s)+.03*gust*Math.sin(t*1.9+b.seed*9)
  }
  // the Loggia clock's hands, local time, the minute hand creeping (no jumps)
  const d=new Date(ms),mins=d.getMinutes()+d.getSeconds()/60+d.getMilliseconds()/60000
  u.swingBell.value[10]=((d.getHours()%12)+mins/60)/12*Math.PI*2
  u.swingBell.value[11]=mins/60*Math.PI*2
  const a=heading(t,1.1,.38)
  u.swingVane.value.set(a+Math.PI,heading(t,.7,.5),spin(t)*2.4)
 }
 return {mesh,bells,count:W.count}
}
export {DELTA as STRIKE_LEAD,bellAngle,clapperRel}
