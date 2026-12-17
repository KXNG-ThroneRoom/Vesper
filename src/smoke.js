// r5-smoke (2026-12-17): the city breathes. Coal smoke from the tenement stacks in the depths,
// steam from vents and cooling flues on the middle and upper roofs, and a few big signature plumes
// that stand over the circuit and read from the Terrace. All of it leans and shears in the one
// wind (src/wind.js), and it parts around the glider: the flyer pushes puffs aside, curls them
// round its path and drags them along, and the hole slowly heals behind it.
//
// Where: after collision is gathered (so none of this is solid), the survey reads every box batch and
// a 10 m sky-drop grid, keeps the tops that are real roofs (a sphere cast from above lands on that top,
// facing up, with open air over it, level footing and no street lamp on it), finds canyon walls beside
// the circuit for wall pipes, and picks sites near the guided circuit and in the Terrace view.
// Every stack stands on stone it was cast onto; nothing is authored in mid air.
//
// Draw calls: 3. Puffs (one instanced mesh, every motion a pure function of `clock`, the wind and
// the wake uniforms), the stacks (one box batch in the city material) and their ember halos.
// Per frame on the CPU: a sort of the ~46 emitter slots by distance (draw order back to front) and the wake
// ring buffer (wake(), called from main.js while flying).
import * as T from 'three'
import {noise} from './paint.js'
import {windGLSL} from './wind.js'
import {busGLSL} from './bus.js'
import {assemble} from './batch.js'
import {assetsAvailable,loadKTX2} from './assets.js'
import {circuit,arrival,district,rail} from './district.js'
import {WICK} from './spine.js'

// ── The wake: what the glider leaves in the air ─────────────────────────────────────────────────
// u.wakeP[i] = (x,y,z, clock when the glider was there); u.wakeV[i] = (velocity, speed).
// Slot 0 is the glider now; the rest are stamped every WAKE_STEP seconds, newest first.
export const WAKE_N=24,WAKE_STEP=.14,WAKE_LIFE=3.2
export function wakeUniforms(u){
 if(!u.wakeP){
  u.wakeP={value:Array.from({length:WAKE_N},()=>new T.Vector4(0,-1e4,0,-1e5))}
  u.wakeV={value:Array.from({length:WAKE_N},()=>new T.Vector4())}
 }
 return u
}
const ring={t:-1e9,stamp:-1e9,p:new T.Vector3(),v:new T.Vector3(),live:false}
// Called each flight frame with the glider's position (main.js). Walker and Terrace views never call
// it, so the stamps age past WAKE_LIFE and the smoke heals by itself.
export function wake(u,p,t){
 if(!u.wakeP)return
 const P=u.wakeP.value,V=u.wakeV.value
 const dt=t-ring.t
 // A launch, a reset or a teleport: start a fresh trail instead of smearing one across the city.
 if(!ring.live||dt<0||dt>.5||p.distanceTo(ring.p)>60){
  for(const q of P)q.w=-1e5
  ring.live=true;ring.stamp=-1e9;ring.v.set(0,0,0)
 }else if(dt>1e-4)ring.v.lerp(new T.Vector3().subVectors(p,ring.p).divideScalar(dt),Math.min(1,dt*20))
 ring.p.copy(p);ring.t=t
 if(t-ring.stamp>=WAKE_STEP){
  for(let i=WAKE_N-1;i>1;i--){P[i].copy(P[i-1]);V[i].copy(V[i-1])}
  P[1].set(p.x,p.y,p.z,t);V[1].set(ring.v.x,ring.v.y,ring.v.z,ring.v.length())
  ring.stamp=t
 }
 P[0].set(p.x,p.y,p.z,t);V[0].set(ring.v.x,ring.v.y,ring.v.z,ring.v.length())
}

// GLSL (vertex). Needs windGLSL before it. For a puff centred at p with radius r, at time t, whose
// air drifts at (windAt*k.x + up*k.y) m/s, returns the displacement the wake gives it. `cut` gets
// the closest point of the (drifted) path and its strength, `axis` the path direction and tube radius,
// so the fragment shader can carve the tunnel through the puff's painted body.
export const wakeGLSL=`
 uniform vec4 wakeP[${WAKE_N}];
 uniform vec4 wakeV[${WAKE_N}];
 vec3 wakeShift(vec3 p,float t,float r,vec2 k,out vec4 cut,out vec4 axis){
  cut=vec4(0.);axis=vec4(0.,1.,0.,1.);
  vec3 best=vec3(0.);float bw=0.;
  for(int i=0;i<${WAKE_N-1};i++){
   vec4 A=wakeP[i],B=wakeP[i+1];
   float s=t-A.w;
   if(s<-.02||t-B.w>${WAKE_LIFE.toFixed(2)}||B.w<-1e4)continue;
   s=max(s,0.);
   // the disturbed air rides with the smoke: up with its lift, downwind with the plume
   vec3 drift=(windAt(A.xyz,t)*k.x+vec3(0.,k.y,0.))*s;
   vec3 a=B.xyz+drift,b=A.xyz+drift,ab=b-a;
   float h=clamp(dot(p-a,ab)/max(dot(ab,ab),1e-4),0.,1.);
   vec3 q=a+ab*h;
   vec4 v=mix(wakeV[i+1],wakeV[i],h);
   float age=max(t-mix(B.w,A.w,h),0.);
   vec3 dir=v.w>.5?v.xyz/v.w:normalize(ab+vec3(0.,1e-4,0.));
   vec3 rp=p-q;rp-=dir*dot(rp,dir);
   float d=length(rp);
   // a tube about the glider's span, widening as it heals
   float R=4.2+.35*r+3.2*age;
   float f=exp(-d*d/(R*R));
   float sp=clamp(v.w/45.,.35,1.6);
   float live=smoothstep(0.,.06,age)*exp(-age*.45)*(1.-smoothstep(${(WAKE_LIFE*.45).toFixed(2)},${WAKE_LIFE.toFixed(2)},age));
   float w=f*live*sp;
   if(w<=bw)continue;
   bw=w;
   vec3 nrm=d>1e-3?rp/d:normalize(cross(dir,vec3(.31,1.,.17)));
   vec3 side=normalize(cross(dir,vec3(0.,1.,0.))+vec3(1e-4));
   // pushed out of the path, curled round it in two counter-rolling vortices (downwash between),
   // dragged along behind the flyer
   float roll=sign(dot(nrm,side)+1e-4);
   vec3 swirl=cross(dir,nrm)*roll;
   float spin=1.-exp(-age*2.2);
   best=(nrm*(1.25*R)*(.55+.45*spin)+swirl*R*1.15*spin-vec3(0.,1.,0.)*R*.45*spin)*f
       +dir*min(v.w,80.)*.16*(1.-exp(-age/.35))*exp(-d*d/(R*R*.6));
   best*=live*sp;
   cut=vec4(q,clamp(w*2.2,0.,1.));
   axis=vec4(dir,R*.8);
  }
  return best;
 }
`
// GLSL (fragment): how much of the painted puff at world point p the flyer carved away (0..1).
export const carveGLSL=`
 float wakeCarve(vec3 p,vec4 cut,vec4 axis,float wob){
  if(cut.w<.01)return 0.;
  vec3 rp=p-cut.xyz;rp-=axis.xyz*dot(rp,axis.xyz);
  float d=length(rp)/axis.w*(.8+.45*wob);
  return cut.w*(1.-smoothstep(.45,1.15,d));
 }
`

// ── Where the stacks stand ──────────────────────────────────────────────────────────────────────
const hash=(a,b,c=0)=>{const s=Math.sin(a*127.1+b*311.7+c*74.7)*43758.5453;return s-Math.floor(s)}
const LOOP=[...arrival,...circuit,circuit[0]]
function toCircuit(x,y,z){
 let best=Infinity
 for(let i=0;i+1<LOOP.length;i++){
  const a=LOOP[i],b=LOOP[i+1],abx=b[0]-a[0],aby=b[1]-a[1],abz=b[2]-a[2]
  const h=Math.max(0,Math.min(1,((x-a[0])*abx+(y-a[1])*aby+(z-a[2])*abz)/(abx*abx+aby*aby+abz*abz+1e-9)))
  best=Math.min(best,Math.hypot(x-a[0]-abx*h,y-a[1]-aby*h,z-a[2]-abz*h))
 }
 return best
}
// Seen from the Terrace (eye 0,2,-4, looking north)?
const terraceSees=(x,y,z)=>z<-110&&Math.abs(x)<.62*(-z)&&y>-150&&y<260
// Landmarks keep their silhouettes clean.
// The club's dining terrace, the Wick and the Terrace are public places, not roofs; the viaduct is the train's.
const LANDMARKS=[[district.lyric,40],[district.hotel,50],[district.belfry,36],[district.club,34],[[WICK.x,0,WICK.z],24],[[0,0,-4],34]]
const [RX,RY,RZ]=rail.origin,RC=Math.cos(rail.turn),RS=Math.sin(rail.turn)
const onRail=(x,y,z)=>{const dx=x-RX,dz=z-RZ,lz=dx*RS+dz*RC;return Math.abs(lz)<14&&y>RY-8&&y<RY+22}
const landmark=(x,z,y=0)=>LANDMARKS.some(([p,r])=>Math.hypot(x-p[0],z-p[2])<r)||onRail(x,y,z)
// Bounds the glider can reach (pilot.js BOUNDS), a little inside.
const IN=(x,y,z)=>x>-430&&x<430&&z>-820&&z<50&&y>-321&&y<470

// kind: 0 coal stack (tenement roofs below -60), 1 roof steam vent (mid and upper roofs),
// 2 signature plume (banded flues, two emitter slots each), 3 wall vent (a pipe out of a canyon wall)
const QUOTA=[16,14,4,12]
// Signature plumes. Two are art-directed and snap to the best real roof within 45 m of their mark:
// over the club's roofs inside the circuit's high loop (flown past at 80-100 m) and on the north
// leg of the circuit. Two more are found from the Terrace: the roofs whose plume the Terrace eye
// can actually see, rising clear of the first rank of towers.
const SIGNATURE=[[118,100,-318],[78,90,-440]]
const TERRACE_EYE=[0,4,-6]
export function survey(scene,world){
 scene.updateMatrixWorld(true)
 const m=new T.Matrix4(),v0=new T.Vector3(),v1=new T.Vector3()
 // Candidate roofs: (a) every box top in the district, its four corners and centre (setbacks and
 // roofs under bridges), (b) the first flat surface a sphere meets falling from the sky on a 10 m grid
 // (tower crowns built of many pieces). Every one is then checked by roof().
 const cands=[]
 const push=(x,y,z,big)=>{if(IN(x,y,z)&&!landmark(x,z,y))cands.push({x,y,z,big,dc:toCircuit(x,y,z)})}
 scene.traverseVisible(o=>{
  if(!(o.isInstancedMesh&&o.geometry.type==='BoxGeometry'))return
  const d=o.material?.defines||{}
  if(d.RAIL||d.TERRACE||d.ENGINE||d.HOTEL)return
  for(let i=0;i<o.count;i++){
   o.getMatrixAt(i,m);m.premultiply(o.matrixWorld)
   const e=m.elements,s=[0,4,8].map(k=>Math.hypot(e[k],e[k+1],e[k+2]))
   if(!(s[0]>3.6&&s[2]>3.6&&s[1]>2)||e[5]/s[1]<.985)continue
   const y=e[13]+s[1]/2,hx=s[0]/2,hz=s[2]/2
   if(!IN(e[12],y,e[14]))continue
   for(let q=0;q<5;q++){
    const c=q===4?0:.55,fx=(q&1?c:-c)*Math.max(0,hx-1.8),fz=(q&2?c:-c)*Math.max(0,hz-1.8)
    push(e[12]+e[0]/s[0]*fx+e[8]/s[2]*fz,y,e[14]+e[2]/s[0]*fx+e[10]/s[2]*fz,q===4&&hx>6&&hz>6)
   }
  }
 })
 for(let x=-240;x<=300;x+=10)for(let z=-660;z<=-20;z+=10){
  v0.set(x,478,z);v1.set(x,-318,z)
  const h=world.cast(v0,v1,.4)
  if(h&&h.normal.y>.9)push(x,v0.y+(v1.y-v0.y)*h.t-.4,z,true)
 }
 // Lamps (every halo in the city): a lit standard on the surface means people walk there.
 const lamps=new Map(),cell=(x,z)=>Math.floor(x/8)*4096+Math.floor(z/8)
 const lp=new T.Vector3()
 scene.traverseVisible(o=>{
  const a=o.geometry?.getAttribute?.('centerRadius');if(!a||!o.isMesh)return
  for(let i=0;i<a.count;i++){
   lp.set(a.getX(i),a.getY(i),a.getZ(i)).applyMatrix4(o.matrixWorld)
   const k=cell(lp.x,lp.z);let l=lamps.get(k);if(!l)lamps.set(k,l=[]);l.push(lp.x,lp.y,lp.z)
  }
 })
 function lampNear(x,y,z){
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   const l=lamps.get(cell(x+i*8,z+j*8));if(!l)continue
   for(let q=0;q<l.length;q+=3)if(Math.hypot(l[q]-x,l[q+2]-z)<8&&l[q+1]>y+.3&&l[q+1]<y+7)return true
  }
  return false
 }
 // A real roof: a sphere cast from above lands on it facing up, the air over it is open for
 // `clear` metres, and four feet a little apart stand on the same level (not a ledge or a rail).
 function roof(c,clear,rad,foot=1.2){
  const {x,y,z}=c
  v0.set(x,y+40,z);v1.set(x,y-3,z)
  const h=world.cast(v0,v1,.25)
  if(!h||h.normal.y<.9)return null
  const ry=v0.y+(v1.y-v0.y)*h.t-.25     // the sphere's centre rests a radius above the roof
  if(Math.abs(ry-y)>.45)return null
  v0.set(x,ry+1.5+rad,z);v1.set(x,ry+clear,z)
  if(world.cast(v0,v1,rad))return null
  for(const [dx,dz] of [[foot,0],[-foot,0],[0,foot],[0,-foot]]){
   v0.set(x+dx,ry+3,z+dz);v1.set(x+dx,ry-1,z+dz)
   const g=world.cast(v0,v1,.2)
   if(!g||Math.abs(v0.y+(v1.y-v0.y)*g.t-.2-ry)>.4)return null
  }
  // a roof, not a promenade: no street lamp standing on it close by
  if(lampNear(x,ry,z))return null
  return ry
 }
 const picked=[]
 const far=(c,r)=>picked.every(p=>Math.hypot(p.x-c.x,(p.y-c.y)*.6,p.z-c.z)>r)
 for(const [tx,ty,tz] of SIGNATURE){
  const near=cands.filter(c=>c.big&&Math.hypot(c.x-tx,c.z-tz)<45&&Math.abs(c.y-ty)<60)
   .sort((a,b)=>Math.hypot(a.x-tx,(a.y-ty)*.5,a.z-tz)-Math.hypot(b.x-tx,(b.y-ty)*.5,b.z-tz))
  for(const c of near){
   if(!far(c,60))continue
   const ry=roof(c,50,3,3.5)
   if(ry==null)continue
   picked.push({x:c.x,y:ry,z:c.z,kind:2,dc:c.dc});break
  }
 }
 const [ex,ey,ez]=TERRACE_EYE
 const seen=cands.filter(c=>c.big&&c.z<-150&&c.z>-620&&Math.abs(c.x-ex)<.5*(ez-c.z)&&c.y>-90&&c.y<260&&(c.y+30-ey)/(ez-c.z)<.4)
 // nearest the middle of the view and nearest the eye first (it reads larger); the first whose
 // column of air the Terrace eye can see (3 of 4 sightlines clear) and that is a real roof wins
 const prior=c=>Math.abs(Math.atan2(c.x-ex,ez-c.z))*160+(ez-c.z)*.12
 seen.sort((a,b)=>prior(a)-prior(b))
 let ns=0
 for(const c of seen){
  if(ns>=2)break
  if(!far(c,110))continue
  if(picked.some(p=>p.kind===2&&p.z<-200&&Math.abs(Math.atan2(p.x-ex,ez-p.z)-Math.atan2(c.x-ex,ez-c.z))<.17))continue
  let miss=0
  for(const up of [16,30,48,70]){
   v0.set(ex,ey,ez);v1.set(c.x+.92*up*.4,c.y+up,c.z-.38*up*.4)
   if(world.cast(v0,v1,1.5)&&++miss>1)break
  }
  if(miss>1)continue
  const ry=roof(c,40,2,2)
  if(ry==null)continue
  picked.push({x:c.x,y:ry,z:c.z,kind:2,dc:c.dc});ns++
 }
 // Roof stacks: the nearest to the circuit first (or seen from the Terrace), spread out;
 // coal on the tenements below -60, steam vents above.
 for(const kind of [0,1]){
  const list=cands.filter(c=>(kind?c.y>=-60&&c.y<300:c.y<-60)&&c.y>-300&&c.dc<160)
   .sort((a,b)=>(a.dc-(terraceSees(a.x,a.y,a.z)?30:0))-(b.dc-(terraceSees(b.x,b.y,b.z)?30:0)))
  let n=0
  for(const c of list){
   if(n>=QUOTA[kind])break
   if(!far(c,kind?32:24))continue
   const ry=roof(c,kind?24:20,1.2)
   if(ry==null)continue
   picked.push({x:c.x,y:ry,z:c.z,kind,dc:c.dc});n++
  }
 }
 // Wall vents: from points along the circuit, look sideways for a canyon wall 14-60 m off;
 // a pipe stands out of the wall there and blows steam back across the flight line.
 let n=0
 for(let k=0;k<LOOP.length-1&&n<QUOTA[3];k++){
  const a=LOOP[k],b=LOOP[k+1],L=Math.hypot(b[0]-a[0],b[2]-a[2])
  if(L<1)continue
  const tx=(b[0]-a[0])/L,tz=(b[2]-a[2])/L
  for(let f=.2;f<1&&n<QUOTA[3];f+=.3){
   const px=a[0]+(b[0]-a[0])*f,py=a[1]+(b[1]-a[1])*f,pz=a[2]+(b[2]-a[2])*f
   const side=hash(px,pz)<.5?1:-1,dy0=(hash(pz,px,1)-.6)*18
   for(const [sgn,dy] of [[side,dy0],[-side,dy0],[side,dy0-9],[-side,dy0+7]]){
    v0.set(px,py+dy,pz);v1.set(px-tz*sgn*60,py+dy,pz+tx*sgn*60)
    const h=world.cast(v0,v1,.5)
    if(!h||Math.abs(h.normal.y)>.12||h.t*60<14)continue
    const wx=v0.x+(v1.x-v0.x)*h.t-h.normal.x*.5,wy=py+dy,wz=v0.z+(v1.z-v0.z)*h.t-h.normal.z*.5
    const nx=h.normal.x,nz=h.normal.z,nl=Math.hypot(nx,nz);if(nl<.5)continue
    const c={x:wx,y:wy,z:wz}
    if(landmark(wx,wz,wy)||wz>-80||!far(c,30))continue   // the Terrace view stays clear
    // the wall continues above and below the pipe, and nothing stands right in front of it
    v0.set(wx+nx*3,wy+4,wz+nz*3);v1.set(wx-nx*.4,wy+4,wz-nz*.4)
    const up=world.cast(v0,v1,.2)
    v0.set(wx+nx*3,wy-3,wz+nz*3);v1.set(wx-nx*.4,wy-3,wz-nz*.4)
    const dn=world.cast(v0,v1,.2)
    if(!up||!dn)continue
    v0.set(wx+nx*1.5,wy,wz+nz*1.5);v1.set(wx+nx*12,wy+3,wz+nz*12)
    if(world.cast(v0,v1,1))continue
    picked.push({x:wx,y:wy,z:wz,kind:3,nx:nx/nl,nz:nz/nl,dc:toCircuit(wx,wy,wz)});n++
    break
   }
  }
 }
 return picked
}

// ── Stacks ──────────────────────────────────────────────────────────────────────────────────────
// Each site gets a stack whose mouth is the emitter. Coal: brick stack with a cap and clay pots.
// Vent: iron pipe with a hood. Signature: three banded brick flues on a plinth. Wall: a bracketed
// iron pipe elbowing out of the wall.
const BRICK=[0x2a1a15,0x301e17,0x24171a],SOOT=0x121117,IRON=0x18181d,CLAY=0x4a2a1c,BRASS=0x5c431f,OX=0x4a1c1c
function stacks(sites){
 const mouths=[]
 const draw=({box,glow})=>{
  for(const s of sites){
   const h=hash(s.x,s.z),{x,y,z}=s
   if(s.kind===0){
    const H=3.4+h*2.6,W=1.3+h*.5
    box(x,y+H/2,z,W,H,W,BRICK[Math.floor(h*3)])
    box(x,y+H+.18,z,W+.4,.36,W+.4,SOOT)
    for(const i of [-1,1])box(x+i*.3*W,y+H+.36+.55,z,.42,1.1,.42,CLAY)
    mouths.push({x,y:y+H+1.5,z,kind:0,scale:.9+h*.4})
    glow(x,y+H+1.3,z,1.1,0xff7a30,.6)
   }else if(s.kind===1){
    const H=1.6+h*2.2
    box(x,y+H/2,z,.7,H,.7,IRON)
    box(x,y+H+.12,z,1.3,.24,1.3,IRON)
    box(x,y+.4,z,1.6,.8,1.6,0x1f2026)
    mouths.push({x,y:y+H+.4,z,kind:1,scale:.85+h*.5})
   }else if(s.kind===2){
    box(x,y+1.2,z,8,2.4,8,0x1c1719)
    for(const [i,j] of [[-1,-1],[1,-1],[0,1]]){
     const fx=x+i*2.2,fz=z+j*1.9,H=12+(j>0?3:0)+h*2
     box(fx,y+2.4+H/2,fz,2.2,H,2.2,BRICK[(i+j+3)%3])
     box(fx,y+2.4+H*.72,fz,2.4,.5,2.4,OX)
     box(fx,y+2.4+H*.86,fz,2.4,.35,2.4,BRASS)
     box(fx,y+2.4+H+.2,fz,2.6,.4,2.6,SOOT)
     glow(fx,y+2.4+H+.3,fz,1.7,0xff9a50,.4)
    }
    mouths.push({x,y:y+2.4+15+h*2,z,kind:2,scale:1+h*.3})
   }else{
    const {nx,nz}=s,L=1.8
    box(x+nx*L/2,y,z+nz*L/2,Math.abs(nx)*L+.5,.5,Math.abs(nz)*L+.5,IRON)
    box(x+nx*L,y-.15,z+nz*L,.75,.9,.75,IRON)
    box(x+nx*.3,y-.7,z+nz*.3,Math.abs(nx)*.6+.15,.9,Math.abs(nz)*.6+.15,SOOT)
    mouths.push({x:x+nx*(L+.3),y,z:z+nz*(L+.3),kind:3,scale:.9+h*.4,dir:Math.atan2(nz,nx)})
   }
  }
 }
 return {draw,mouths}
}

// ── Puffs ───────────────────────────────────────────────────────────────────────────────────────
const P=32           // puffs per emitter slot
const SLOTS=48       // emitter slots (signature plumes take two)
// per kind: life s, start radius, sqrt growth, linear growth, jet speed, jet decay s, buoyant climb, wind take
const KIND=[[10,.45,1.1,.42,3.2,1.1,1.,7.5],[4.8,.3,1.,.42,7.5,.55,1.6,7.],[18,1.8,2.6,.85,6.5,2.,2.4,6.5],[4.4,.28,.95,.45,10.,.45,1.6,7.]]
// r5-gpu smoke assets: 16-frame billow flipbook (plumeFlip.ktx2, ETC1S linear) and the 64^3
// curl turbulence grid (curl3d.bin.gz). Over HTTP both swap in after boot; over file:// or on
// failure plumeOn stays 0 and the procedural puff shader is untouched.
let __smokeAssets=null
async function smokeGunzip(buffer){
 const head=new Uint8Array(buffer,0,2)
 if(head[0]!==0x1f||head[1]!==0x8b)return new Uint8Array(buffer)
 const stream=new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))
 return new Uint8Array(await new Response(stream).arrayBuffer())
}
function smokeAssetUniforms(){
 if(__smokeAssets)return __smokeAssets
 const dummy2=new T.DataTexture(new Uint8Array([0,128,128,0]),1,1);dummy2.needsUpdate=true
 const dummy3=new T.Data3DTexture(new Uint8Array([128,128,128,0]),1,1,1);dummy3.needsUpdate=true
 __smokeAssets={plumeFlip:{value:dummy2},curl3d:{value:dummy3},plumeOn:{value:0}}
 const mark=s=>{if(typeof document!=='undefined')document.documentElement.dataset.smokeDeck=s}
 if(!assetsAvailable()){mark('procedural');return __smokeAssets}
 mark('placeholder')
 Promise.all([
  loadKTX2('smoke/plumeFlip.ktx2'),
  fetch('./assets/smoke/curl3d.bin.gz',{cache:'no-cache'}).then(async res=>{
   if(!res.ok)throw new Error('curl3d HTTP '+res.status)
   const raw=await smokeGunzip(await res.arrayBuffer())
   if(raw.length!==64*64*64*4)throw new Error('curl3d '+raw.length+' bytes')
   const tex=new T.Data3DTexture(raw,64,64,64)
   tex.magFilter=tex.minFilter=T.LinearFilter
   tex.needsUpdate=true
   return tex
  })
 ]).then(([flip,curl])=>{
  if(!flip||!curl)throw new Error('missing asset')
  flip.colorSpace=T.NoColorSpace
  flip.wrapS=flip.wrapT=T.RepeatWrapping
  flip.minFilter=T.LinearMipmapLinearFilter;flip.magFilter=T.LinearFilter
  flip.needsUpdate=true
  __smokeAssets.plumeFlip.value.dispose?.();__smokeAssets.curl3d.value.dispose?.()
  __smokeAssets.plumeFlip.value=flip;__smokeAssets.curl3d.value=curl;__smokeAssets.plumeOn.value=1
  mark('ktx2')
 }).catch(e=>{console.warn('Vesper: smoke deck not used ('+e.message+')');mark('procedural-fallback')})
 return __smokeAssets
}

export function smoke(scene,u,world){
 wakeUniforms(u)
 const sites=survey(scene,world)
 const st=stacks(sites)
 const group=new T.Group();group.name='smoke'
 group.userData.sites=sites
 const built=assemble(st.draw,u,'BUILDING')
 group.add(built)
 // emitter slots
 const em=[]
 for(const m of st.mouths){
  const copies=m.kind===2?2:1
  for(let c=0;c<copies;c++)em.push({...m,dir:m.dir??0,seed:hash(m.x,m.z,c)+c*.5})
 }
 em.length=Math.min(em.length,SLOTS)
 const S=em.length
 const emA=Array.from({length:SLOTS},()=>new T.Vector4(0,-1e4,0,0)),emB=Array.from({length:SLOTS},()=>new T.Vector4())
 const g=new T.InstancedBufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0],3))
 g.setIndex([0,1,2,0,2,3])
 const slot=new Float32Array(S*P*2)
 for(let s=0;s<S;s++)for(let i=0;i<P;i++){slot[(s*P+i)*2]=s;slot[(s*P+i)*2+1]=i}
 g.setAttribute('slot',new T.InstancedBufferAttribute(slot,2))
 g.instanceCount=S*P
 const K=i=>`vec4(${KIND.map(k=>k[i].toFixed(3)).join(',')})`
 const mat=new T.ShaderMaterial({uniforms:{...u,emA:{value:emA},emB:{value:emB},...smokeAssetUniforms()},transparent:true,depthWrite:false,
 vertexShader:windGLSL+wakeGLSL+`
 attribute vec2 slot;
 uniform float clock;
 uniform vec4 emA[${SLOTS}];   // mouth xyz, kind
 uniform vec4 emB[${SLOTS}];   // scale, seed, draw newest first (1) or oldest first (0), jet heading (wall vents)
 varying vec3 wp;
 varying vec2 q;
 varying vec4 info;            // age/life, seed, radius, kind
 varying vec4 cut,axis;
 varying vec3 look;            // world up in the puff's own frame (along, across), and its stretch
 varying float fade;
 float h(float x){return fract(sin(x*91.345+7.1)*43758.5453);}
 float pick(vec4 v,float k){return k<.5?v.x:k<1.5?v.y:k<2.5?v.z:v.w;}
 // Where the stream's centre line is at age t: jet from the mouth (up, or out of the wall for
 // pipes), buoyant climb, then the wind takes it over ~1.4 s and shears it with height.
 vec3 path(float t,vec3 E,vec3 jd,float kind,float jet,float tj,float climb,float take,float k){
  float throw_=jet*tj*(1.-exp(-t/tj))*k;
  float lift=climb*t*k+(kind>2.5?.9*t*t/(1.+t):0.)+throw_*jd.y;
  vec3 W=windAt(E+vec3(0.,lift,0.),clock);
  float tau=t-1.4*(1.-exp(-t/1.4));
  vec3 c=E+jd*throw_*vec3(1.,0.,1.)+vec3(0.,lift,0.)+W*take*tau*(1.+.035*lift);
  c.y+=(1.-smoothstep(.15,.5,length(W.xz)))*.8*t;        // still air lets it stand up
  return c;
 }
 void main(){
  vec4 A=emA[int(slot.x)],B=emB[int(slot.x)];
  float kind=A.w,sc=B.x;
  float life=pick(${K(0)},kind),r0=pick(${K(1)},kind),gs=pick(${K(2)},kind),gl=pick(${K(3)},kind);
  float jet=pick(${K(4)},kind),tj=pick(${K(5)},kind),climb=pick(${K(6)},kind),take=pick(${K(7)},kind);
  float rate=${P}./life;
  float u=clock*rate+B.y*977.,k=floor(u),f=u-k;
  float j=B.z>.5?slot.y:${P-1}.-slot.y;      // 0 = newest
  float id=k-j;
  float t=(j+f)/rate,age=t/life;
  float sd=mod(id,4096.)+B.y*313.;
  float r1=h(sd),r2=h(sd+.37),r3=h(sd+.71);
  vec3 E=A.xyz;
  float gust=windGust(E,clock);
  vec3 jd=kind>2.5?vec3(cos(B.w),0.,sin(B.w)):vec3(0.,1.,0.);
  float kk=sc*(.85+.3*r2);
  vec3 c=path(t,E,jd,kind,jet,tj,climb,take,kk);
  vec3 vel=(path(t+.2,E,jd,kind,jet,tj,climb,take,kk)-c)*5.;
  // tight at the root, widening with height
  float r=(r0+gs*pow(t,.6)+gl*t)*sc*(.8+.35*r2)*(1.+.2*gust);
  // the column holds together near the mouth and breaks up as it climbs
  float spread=smoothstep(.0,.45,age);
  c+=(vec3(r1,r2*.6,r3)-vec3(.5,.3,.5))*r*1.1*spread;
  c.x+=sin(t*1.1+r1*6.2832)*.3*r*spread;c.z+=cos(t*.8+r3*6.2832)*.3*r*spread;
  c.y+=sin(t*1.3+r2*6.2832)*.12*r*spread;
  // the glider's wake
  vec3 D=wakeShift(c,clock,r,vec2(take*.7,climb*sc),cut,axis);
  c+=D;
  wp=c;
  vec4 mv=viewMatrix*vec4(c,1.);
  // Each puff is a streak along its own motion on screen: long enough to touch the next one (a
  // continuous stream, not beads), and torn out into streamers downwind as it ages.
  vec3 mvv=(viewMatrix*vec4(vel+D*2.,0.)).xyz;
  float vl=length(mvv.xy);
  vec2 ax=vl>1e-3?mvv.xy/vl:vec2(0.,1.);
  vec2 ay=vec2(-ax.y,ax.x);
  float foreshort=vl/max(length(mvv),1e-3);            // seen end-on, a streak is a disc
  float L=r*(1.+(.55*length(vel)/rate/max(r,.2)+1.1*age*(1.+r3))*foreshort);
  L=min(L,r*4.);
  mv.xy+=ax*position.x*L+ay*position.y*r;
  q=position.xy;
  vec3 up=(viewMatrix*vec4(0.,1.,0.,0.)).xyz;
  look=vec3(dot(up.xy,ax),dot(up.xy,ay),L/r);
  info=vec4(age,r1,r,kind);
  // fade puffs that would fill the lens, and those under the eye's near plane
  fade=smoothstep(r*.5,r*.5+5.,-mv.z)*smoothstep(0.,.03,age);
  gl_Position=fade<.002?vec4(0.,0.,2.,1.):projectionMatrix*mv;   // behind or on the eye: not drawn
 }`,
 fragmentShader:noise+busGLSL+carveGLSL+`
 uniform sampler2D plumeFlip;
 uniform highp sampler3D curl3d;
 uniform float plumeOn;
 varying vec3 wp;
 varying vec2 q;
 varying vec4 info;
 varying vec4 cut,axis;
 varying vec3 look;
 varying float fade;
 void main(){
  float a=info.x,seed=info.y,r=info.z,kind=info.w;
  float d=length(q);
  if(d>1.)discard;
  // Noise stretched along the streak: long torn fibres downwind, lumpy billows at the root.
  float str=look.z;
  vec2 uv=vec2(q.x*str*(.7-.35*a),q.y*(1.+1.6*a))*(.9+.06*r)+seed*vec2(211.,97.)+vec2(-a*2.5,0.);
  float warp=n(uv*.7+31.)-.5;
  uv+=vec2(warp*.8,warp*.5);
  float hgt=.5*n(uv)+.3*n(uv*2.3+17.)+.2*n(uv*5.1+41.);
  // erosion: the rim is eaten first, and more of the body the older (higher) the puff is
  float s=1.-d*d;
  float er=mix(.08,.5,a);
  float body=s+(hgt-.5)*mix(1.2,2.,a);
  float dens=smoothstep(er,er+mix(.65,.45,a),body)*(1.-smoothstep(.55,1.,d));
  // r5-gpu: sample the baked billow flipbook by puff age, its lookup warped by the 64^3 curl
  // field in world space so neighbouring puffs twist differently. Falls back to the
  // procedural density above over file:// or if the assets are missing.
  if(plumeOn>.5){
   vec3 cl=texture(curl3d,wp*.013+vec3(0.,clock*.035,0.)).xyz*2.-1.;
   float fr=floor(clamp(a,0.,1.)*15.0);
   vec2 fcell=vec2(mod(fr,4.),floor(fr/4.));
   vec2 fuv=q*.44+.5+cl.xy*(.10+.14*a);
   vec4 fl=texture2D(plumeFlip,(fcell+fract(fuv))/4.);
   hgt=fl.a;
   body=fl.r*2.2;
   dens=smoothstep(.02,.34,fl.r)*s*(1.-smoothstep(.8,1.,d));
  }
  dens*=1.-wakeCarve(wp,cut,axis,hgt);
  if(dens<.004)discard;
  // Light: the red sky on the upper rim, the lamps on the underside, a self-shadowed core.
  float yq=dot(q,look.xy)/max(length(look.xy),1e-3);       // -1 underside .. 1 top of the puff
  float top=smoothstep(-.3,.9,yq),bot=smoothstep(.2,-.9,yq);
  float thin=1.-smoothstep(0.,1.,body-er);                   // edges and wisps let light through (a broad ramp)
  float core=smoothstep(.3,1.1,body);                        // thick heart: light dies in it
  float low=1.-smoothstep(-220.,30.,wp.y);                   // the lamplit depths light smoke from below
  float mouth=exp(-a*9.);
  vec3 col;float alpha;
  if(kind<.5){
   // coal smoke: umber-grey, ember underglow at the stack, a warm rim where lamps and windows catch it
   col=mix(vec3(.2,.155,.13),vec3(.07,.055,.05),core*(.6+.4*bot));
   col+=vec3(.2,.12,.09)*top*(.3+.7*thin);                    // rim toward the red sky
   col+=vec3(.2,.13,.08)*thin*(.5+.7*low);                    // and lighter against the lit windows behind
   col+=BUS_LAMP*vec3(1.,.55,.3)*(.3+.7*bot)*(.75*mouth+.1*low);   // ember underglow near the mouth
   col*=.72+.56*hgt;
   alpha=dens*mix(.85,.14,pow(a,.45));
  }else{
   // steam: mid warm grey, self-shadowed core, rose-lit top from the sky, amber from the lamps below
   col=mix(vec3(.43,.39,.36),vec3(.2,.18,.19),core*(.6+.4*bot));        // underside of the heart in its own shadow
   col+=vec3(.16,.09,.08)*top*(.4+.6*thin)*smoothstep(.45,.75,hgt);   // sky-lit crowns of the billows
   col+=BUS_LAMP*vec3(.55,.42,.3)*bot*(.12+.25*low)*(1.-.5*a);
   col*=.7+.6*hgt;                                           // billows: light and shadow inside the body
   col=mix(col,vec3(.3,.31,.34),smoothstep(.35,1.,a)*.35);  // cools and greys as it thins
   alpha=dens*(kind>1.5?mix(.8,.1,pow(a,.45)):mix(.8,.12,pow(a,.45)));
  }
  col=min(col,vec3(.62));                                    // never near a lit window
  alpha*=(1.-smoothstep(.6,1.,a))*fade;
  // bus contract for transparent things: the lamp hue bend, then the one air (its colour and its
  // thinning). No busLight/busGlue: their surface relight and highlight knee flatten smoke into the walls.
  vec4 air=busAir(wp,distance(wp,cameraPosition));
  col=mix(busLamp(col),air.rgb,air.a);
  alpha*=1.-.3*air.a;
  gl_FragColor=vec4(col,alpha);
 }`})
 const puffs=new T.Mesh(g,mat)
 puffs.frustumCulled=false
 puffs.renderOrder=6
 // Back to front by emitter, and each plume drawn top-first or bottom-first by where the eye is.
 const order=em.map((_,i)=>i),dist=new Float32Array(S)
 puffs.onBeforeRender=(r,s,camera)=>{
  const c=camera.position
  for(let i=0;i<S;i++){const e=em[i];dist[i]=Math.hypot(e.x-c.x,e.y+8*e.scale-c.y,e.z-c.z)}
  order.sort((a,b)=>dist[b]-dist[a])
  for(let k=0;k<S;k++){
   const e=em[order[k]]
   emA[k].set(e.x,e.y,e.z,e.kind)
   emB[k].set(e.scale,e.seed,c.y>e.y+(e.kind===2?30:6)?1:0,e.dir)
  }
 }
 group.add(puffs)
 scene.add(group)
 return group
}
