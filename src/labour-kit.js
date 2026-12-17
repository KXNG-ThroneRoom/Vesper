// Vesper — r7-labour: the kit behind the Undercity's working transport (src/labour.js, src/canal.js).
//
// Everything that moves is drawn by two meshes and posed on the GPU from the scene clock; the CPU
// does nothing per frame.
//   movers  one merged mesh in the city's paint (paint.js, patched like the r5 road cars). Every
//           vertex carries an object id; the object's motion lives in a small float texture
//           (labObj). A vertex is posed by labPose(): along a lane loop's time table (wagons,
//           rickshaws, handcarts, motorcycles, barges), round a paternoster chain, up an incline,
//           round a crane's slew and hoist, along a belt. Limbs (legs, arms, horses' legs, wheels,
//           poles) swing about their own pivot from the distance travelled.
//   lights  one instanced quad, premultiplied: additive lamps (head lamps, lanterns, car lamps,
//           washes on the cobbles) and alpha smoke (a tug's plume, born where the funnel was).
// Lane loops follow the r5-roads pattern: every vehicle on a loop shares one time->place table,
// so they keep their order and gaps forever; the gaps are proven at build (minGap) from the table.
import * as T from 'three'
import {paint} from './paint.js'
import {busGLSL} from './bus.js'
import {windGLSL} from './wind.js'

export const SAMPLES=2048
export const rgb=c=>[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255]
export function rng(seed){return()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)}
export const dim=(c,k)=>{const f=s=>Math.min(255,(c>>s&255)*k)|0;return f(16)<<16|f(8)<<8|f(0)}
const ease=k=>k*k*(3-2*k)

// ── paths ──────────────────────────────────────────────────────────────────────────────────────
// A turtle on the floor. Heading h: direction (cos h, 0, sin h). turn(r, a): a > 0 turns LEFT
// (h decreases: facing +x, left is -z), a < 0 turns right.
export function path(x,y,z,h=0){
  const P={x,y,z,h},pts=[[x,y,z]]
  const api={pts,
    here:()=>({...P}),
    line(len,dy=0){const n=Math.max(1,Math.ceil(len/.5))
      for(let i=0;i<n;i++){P.x+=Math.cos(P.h)*len/n;P.z+=Math.sin(P.h)*len/n;P.y+=dy/n;pts.push([P.x,P.y,P.z])}return api},
    turn(r,a,dy=0){const len=Math.abs(a)*r,n=Math.max(2,Math.ceil(len/.35))
      for(let i=0;i<n;i++){const h0=P.h;P.h-=a/n;const hm=(h0+P.h)/2
        P.x+=Math.cos(hm)*len/n;P.z+=Math.sin(hm)*len/n;P.y+=dy/n;pts.push([P.x,P.y,P.z])}return api},
    // line to a point (heading follows the line)
    to(x,z,y=P.y){const dx=x-P.x,dz=z-P.z,l=Math.hypot(dx,dz);if(l<1e-6)return api;P.h=Math.atan2(dz,dx);return api.line(l,y-P.y)},
    // turn round to a lane `sep` metres to the left through a bulb of radius Rb (swing out right, round, back)
    uturn(sep,Rb,r1=Math.max(1.5,Rb*.6)){
      const disp=a=>{let h=0,x=0,z=0;const st=(r,b)=>{const n=40;for(let i=0;i<n;i++){const h0=h;h-=b/n;const hm=(h0+h)/2;x+=Math.cos(hm)*Math.abs(b)*r/n;z+=Math.sin(hm)*Math.abs(b)*r/n}}
        st(r1,-a);st(Rb,Math.PI+2*a);st(r1,-a);return -z}
      let lo=0,hi=Math.PI/2
      if(disp(0)<=sep)return api.turn(sep/2,Math.PI)
      for(let k=0;k<40;k++){const m=(lo+hi)/2;if(disp(m)>sep)lo=m;else hi=m}
      const a=(lo+hi)/2;return api.turn(r1,-a).turn(Rb,Math.PI+2*a).turn(r1,-a)
    }}
  return api
}

// A closed lane loop with a speed profile and its time table. opts: v cruise (m/s), aLat lateral
// limit, acc, dwell [[x,z,seconds]] (stop at the nearest point), hide(x,y,z) -> true where unseen.
export function track(raw,{v=2,aLat=.55,acc=.4,vMin=.25,dwell=[],hide=null}={}){
  // resample at ~0.5 m, closed
  const pts=[];const src=raw.concat([raw[0]])
  for(let i=0;i<src.length-1;i++){const a=src[i],b=src[i+1],l=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]),n=Math.max(1,Math.ceil(l/.5))
    for(let k=0;k<n;k++)pts.push([a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n,a[2]+(b[2]-a[2])*k/n])}
  const N=pts.length,s=new Float64Array(N+1)
  for(let i=0;i<N;i++){const a=pts[i],b=pts[(i+1)%N];s[i+1]=s[i]+Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])}
  const L=s[N],hd=i=>{const a=pts[(i-4+N)%N],b=pts[(i+4)%N];return Math.atan2(b[2]-a[2],b[0]-a[0])}
  const vm=new Float64Array(N)
  const sd=(a,b)=>{let d=s[((b%N)+N)%N]-s[((a%N)+N)%N];if(d<0)d+=L;return d}
  for(let i=0;i<N;i++){let dh=hd(i+4)-hd(i-4);dh=Math.atan2(Math.sin(dh),Math.cos(dh))
    const k=Math.abs(dh)/Math.max(.5,sd(i-4,i+4))
    vm[i]=Math.max(vMin,Math.min(v,Math.sqrt(aLat/Math.max(k,1e-6))))}
  const stops=new Map()
  for(const [x,z,sec,dir] of dwell){let best=0,bd=1e9;pts.forEach((p,i)=>{const q=pts[(i+1)%N];if(dir&&Math.sign(q[0]-p[0])!==dir)return;const d=Math.hypot(p[0]-x,p[2]-z);if(d<bd){bd=d;best=i}});vm[best]=0;stops.set(best,(stops.get(best)||0)+sec)}
  // acceleration limits, twice round the loop so the seam settles
  for(let pass=0;pass<2;pass++){
    for(let i=1;i<=N;i++){const a=(i-1)%N,b=i%N,ds=s[i]-s[i-1];vm[b]=Math.min(vm[b],Math.sqrt(vm[a]*vm[a]+2*acc*ds))}
    for(let i=N;i>=1;i--){const a=i%N,b=i-1,ds=s[i]-s[i-1];vm[b]=Math.min(vm[b],Math.sqrt(vm[a]*vm[a]+2*acc*ds))}}
  const time=new Float64Array(N+1)
  for(let i=0;i<N;i++){const va=Math.max(vm[i],.06),vb=Math.max(vm[(i+1)%N],.06);time[i+1]=time[i]+(s[i+1]-s[i])*2/(va+vb)+(stops.get(i)||0)}
  const Tp=time[N]
  // time -> s fraction, and s fraction -> point (w = 1 shown, 0 hidden)
  const tRow=new Float32Array(SAMPLES*4),gRow=new Float32Array(SAMPLES*4)
  let i=0
  for(let j=0;j<SAMPLES;j++){const t=j/SAMPLES*Tp;while(i<N-1&&time[i+1]<=t)i++
    const st=stops.get(i)||0,t0=time[i]+st,f=t<t0?0:(t-t0)/Math.max(1e-6,time[i+1]-t0)
    tRow[j*4]=(s[i]+(s[i+1]-s[i])*Math.min(1,f))/L}
  let k=0
  for(let j=0;j<SAMPLES;j++){const sv=j/SAMPLES*L;while(k<N-1&&s[k+1]<=sv)k++
    const a=pts[k],b=pts[(k+1)%N],f=(sv-s[k])/Math.max(1e-6,s[k+1]-s[k])
    const p=[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f]
    gRow.set([...p,hide&&hide(...p)?0:1],j*4)}
  // shortest distance ahead of a follower that trails its leader by dt seconds, over the whole loop
  const sAt=t=>{const u=((t/Tp)%1+1)%1*SAMPLES,j=Math.floor(u),a=tRow[j*4],b=tRow[((j+1)%SAMPLES)*4];return(a+((b<a-.5?b+1:b)-a)*(u-j))*L}
  function minGap(dt,step=1){let m=1e9;for(let j=0;j<SAMPLES;j+=step){const t=j/SAMPLES*Tp;let d=sAt(t)-sAt(t-dt);d=((d%L)+L)%L;if(d<m)m=d}return m}
  return {pts,L,T:Tp,tRow,gRow,minGap,sAt,row:-1}
}

// Spread vehicles round a loop by time so that, everywhere on it (bends, stops), each follower
// keeps its length plus a gap behind the one ahead. items: [{len, ...}] in order. Returns phases.
export function spread(tr,items,R,{gap=[2.2,3.6],slack=[1,1.6],longGap=.2}={}){
  const out=[];let t=R()*tr.T,prev=null,first=null
  const need=(a,b)=>a.len/2+b.len/2+gap[0]+R()*(gap[1]-gap[0])
  // coarse search on a sparse sampling, then nudge up until the full table agrees
  const dtFor=g=>{let lo=0,hi=tr.T/2;if(tr.minGap(hi,4)<g)return null;for(let k=0;k<13;k++){const m=(lo+hi)/2;if(tr.minGap(m,8)>=g)hi=m;else lo=m}
    for(let k=0;k<40&&tr.minGap(hi)<g;k++)hi*=1.02;return tr.minGap(hi)<g?null:hi}
  for(const it of items){
    if(prev){const g=need(prev,it),dt=dtFor(g);if(dt==null)break
      t+=dt*(R()<longGap?2+R()*2.5:slack[0]+R()*(slack[1]-slack[0]))}
    // the last one must still clear the first, a loop later
    if(first){const g=need(it,first),dt=dtFor(g);if(dt==null||first.t+tr.T-t<dt)break}
    const o={...it,t,phase:((t/tr.T)%1+1)%1};out.push(o);if(!first)first=o;prev=it
  }
  return out
}

// Pack lane loops into one table texture: two rows per loop (time row, place row).
export function trackTexture(tracks){
  const data=new Float32Array(SAMPLES*Math.max(2,tracks.length*2)*4)
  tracks.forEach((t,k)=>{t.row=k*2;data.set(t.tRow,k*2*SAMPLES*4);data.set(t.gRow,(k*2+1)*SAMPLES*4)})
  const tex=new T.DataTexture(data,SAMPLES,Math.max(2,tracks.length*2),T.RGBAFormat,T.FloatType)
  tex.minFilter=tex.magFilter=T.NearestFilter;tex.generateMipmaps=false;tex.needsUpdate=true
  return tex
}

// ── motion kinds (object table: three vec4 per object, A B C) ────────────────────────────────────
export const K={STATIC:0,TRACK:1,CHAIN:2,INCLINE:3,SLEW:4,HOOK:5,ROPE:6,GANTRY:7,BELT:8,SPIN:9,GATE:10}
// limb types: 1 leg, 2 arm, 3 horse leg, 4 wheel (w = radius), 5 nod, 6 pole, 7 runner's leg, 8 runner's arm
export const LIMB={LEG:1,ARM:2,HOOF:3,WHEEL:4,NOD:5,POLE:6,RUN:7,RUNARM:8}

export const labourGLSL=`
uniform sampler2D labTrack,labObj;
uniform float clock;
uniform vec4 canalLock;uniform vec2 canalLevels,canalLockX;
float labLockY(float t){float k=fract(t/max(canalLock.x,1.)+canalLock.y),d=canalLock.z;
 float drain=smoothstep(.2*d,.8*d,k),fill=smoothstep(.5+.2*d,.5+.8*d,k);
 return mix(canalLevels.x,canalLevels.y,drain-fill);}
float labVis;
vec4 labO(float id,float k){float i=id*3.+k;return texelFetch(labObj,ivec2(int(mod(i,1024.)),int(floor(i/1024.))),0);}
float labS(float row,float tau){float u=fract(tau)*${SAMPLES}.,i=floor(u);
 float a=texelFetch(labTrack,ivec2(int(i),int(row)),0).x,b=texelFetch(labTrack,ivec2(int(mod(i+1.,${SAMPLES}.)),int(row)),0).x;
 if(b<a-.5)b+=1.;return mix(a,b,u-i);}
vec4 labG(float row,float sf){float u=fract(sf)*${SAMPLES}.,i=floor(u);
 vec4 a=texelFetch(labTrack,ivec2(int(i),int(row+1.)),0),b=texelFetch(labTrack,ivec2(int(mod(i+1.,${SAMPLES}.)),int(row+1.)),0);
 vec4 r=mix(a,b,u-i);r.w=min(a.w,b.w);return r;}
vec3 labRY(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(c*v.x-s*v.z,v.y,s*v.x+c*v.z);}
vec3 labRZ(vec3 v,vec2 piv,float a){vec2 q=v.xy-piv;float c=cos(a),s=sin(a);return vec3(piv+vec2(c*q.x-s*q.y,s*q.x+c*q.y),v.z);}
float labEase(float k){k=clamp(k,0.,1.);return k*k*(3.-2.*k);}
// a two-ended duty cycle: 0 at A, 1 at B; dwell fraction d at each end
float labCycle(float k,float d){return k<d?0.:k<.5?labEase((k-d)/(.5-d)):k<.5+d?1.:1.-labEase((k-.5-d)/(.5-d));}
// crane duty: slew A->B and back with hoists at each end. returns x: slew 0..1, y: hook lowering 0..1
vec2 labDuty(float k){
 float sl=k<.22?0.:k<.47?labEase((k-.22)/.25):k<.72?1.:k<.97?1.-labEase((k-.72)/.25):0.;
 float lw=k<.22?sin(3.1416*k/.22):(k>.47&&k<.72)?sin(3.1416*(k-.47)/.25):0.;
 return vec2(sl,lw*lw*(3.-2.*lw));}
// lateral acceleration of a slew (for the load's lag): second derivative of the ease, smoothed
float labSlewAcc(float k){
 float a=0.;
 for(int j=0;j<4;j++){float kk=k-float(j)*.006;
  float x=kk<.47&&kk>.22?(kk-.22)/.25:(kk>.72&&kk<.97)?(kk-.72)/.25:-1.;
  float sg=kk<.6?1.:-1.;a+=x<0.?0.:sg*(6.-12.*x);}
 return a*.25;}
vec3 labLimb(vec4 lb,vec3 p,inout vec3 n,float dist,float t){
 float ty=lb.x;if(ty<.5)return p;
 float ang=0.;vec2 piv=lb.yz;
 if(ty<1.5)ang=.5*sin(dist/1.45*6.2832+lb.w*6.2832);
 else if(ty<2.5)ang=.36*sin(dist/1.45*6.2832+lb.w*6.2832);
 else if(ty<3.5)ang=.42*sin(dist/2.3*6.2832+lb.w*6.2832);
 else if(ty<4.5)ang=-dist/max(lb.w,.05);
 else if(ty<5.5)ang=.07*sin(dist/2.3*12.566+lb.w);
 else if(ty<6.5)ang=.32*sin(t*.85+lb.w)-.1;
 else if(ty<7.5)ang=.78*sin(dist/2.1*6.2832+lb.w*6.2832);
 else ang=.18*sin(dist/2.1*6.2832+lb.w*6.2832);
 n=labRZ(n,vec2(0.),ang);return labRZ(p,piv,ang);}
// Pose a local point of object id at time t. n is rotated with it. labVis: 0 when the object is hidden.
vec3 labPose(float id,vec4 lb,vec3 p,float t,inout vec3 n){
 vec4 A=labO(id,0.),B=labO(id,1.),C=labO(id,2.);
 float kind=A.x;labVis=1.;
 if(kind<.5)return p;
 if(kind<1.5){                                        // along a lane loop
  float row=A.y,ph=A.z+t*A.w,lap=floor(ph),L=B.y;
  float s0=labS(row,ph),sf=s0+B.x/L;
  vec4 c=labG(row,sf);
  vec3 d=labG(row,sf+1.6/L).xyz-labG(row,sf-1.6/L).xyz;d.y=0.;        // every loop is level (the canal steps at the lock)
  vec3 f=length(d)>1e-4?normalize(d):vec3(1.,0.,0.);
  vec3 rt=normalize(cross(f,vec3(0.,1.,0.)));vec3 up=cross(rt,f);
  float dist=(lap+s0)*L+B.x;
  labVis=step(.5,c.w);
  if(B.w>0.&&canalLock.x>0.&&c.x>canalLockX.x&&c.x<canalLockX.y)c.y=labLockY(t);
  p=labLimb(lb,p,n,dist,t);p.z+=B.z;
  if(B.w>0.){float r=B.w*sin(t*1.13+id*1.7);p.y+=r*.5;p=labRZ(p.zyx,vec2(0.),r*.08).zyx;}
  n=f*n.x+up*n.y+rt*n.z;
  return c.xyz+f*p.x+up*p.y+rt*p.z;
 }
 if(kind<2.5){                                        // round a chain loop (paternoster cars, buckets)
  float r=C.z,H=B.w,P=2.*H+6.2832*r,d=fract(A.y+t/A.z)*P,lat,y;
  if(d<H){lat=r;y=d;}
  else if(d<H+3.1416*r){float a=(d-H)/r;lat=r*cos(a);y=H+r*sin(a);}
  else if(d<2.*H+3.1416*r){lat=-r;y=H-(d-H-3.1416*r);}
  else{float a=(d-2.*H-3.1416*r)/r;lat=-r*cos(a);y=-r*sin(a);}
  if(A.w>=0.)labVis=step(A.w,d)*step(d,C.w);
  vec3 tg=vec3(C.x,0.,C.y),nn=vec3(-C.y,0.,C.x);
  p=labLimb(lb,p,n,0.,t);
  n=tg*n.x+vec3(0.,n.y,0.)+nn*n.z;
  return B.xyz+tg*(lat+p.x)+vec3(0.,y+p.y,0.)+nn*p.z;
 }
 if(kind<3.5){                                        // up an incline, counterbalanced pairs
  float k=fract(t/A.z),e=labCycle(k,A.w);e=A.y>.5?1.-e:e;
  vec3 hx=normalize(vec3(C.x,0.,C.y)),rt=vec3(-hx.z,0.,hx.x);
  float sh=e*B.w;
  vec3 base=B.xyz+hx*sh+vec3(0.,sh*C.z,0.)+rt*C.w;
  p=labLimb(lb,p,n,0.,t);
  n=hx*n.x+vec3(0.,n.y,0.)+rt*n.z;
  return base+hx*p.x+vec3(0.,p.y,0.)+rt*p.z;
 }
 if(kind<6.5){                                        // a slewing crane: jib, hook and load, rope
  float k=fract(t/A.y+A.z);vec2 du=labDuty(k);
  float th=mix(A.w,B.w,du.x);
  if(kind<4.5){n=labRY(n,th);return B.xyz+labRY(p,th);}
  float R=C.x,yTip=C.y,drop=C.z*du.y,rope=1.2+drop;
  vec3 tip=B.xyz+labRY(vec3(R,0.,0.),th);tip.y=yTip;
  // the load lags the slew (tangential), then sways out its residual swing
  float acc=labSlewAcc(k)*R*(B.w-A.w)/pow(.25*A.y,2.);
  float sw=clamp(-acc/9.8,-.35,.35)+.05*sin(t*sqrt(9.8/rope)+id)*(1.-du.y);
  vec3 tang=labRY(vec3(0.,0.,1.),th);
  vec3 hook=tip+vec3(0.,-rope,0.)+tang*sw*rope;
  if(kind<5.5){
   if(C.w>.5){float c2=fract(k-.11);labVis=step(c2,.5);}       // a load: picked up at A, set down at B
   n=labRY(n,th);return hook+labRY(p,th);}
  float w=clamp(p.y,0.,1.);n=labRY(n,th);
  return mix(tip,hook,w)+labRY(vec3(p.x,0.,p.z),th);
 }
 if(kind<7.5){                                        // an overhead travelling crane: bridge, crab, hook, rope
  float k=fract(t/A.y+A.z);
  float tr=k<.2?0.:k<.45?labEase((k-.2)/.25):k<.65?1.:k<.9?1.-labEase((k-.65)/.25):0.;
  float lw=k<.2?sin(3.1416*k/.2):(k>.45&&k<.65)?sin(3.1416*(k-.45)/.2):0.;
  float rope=1.5+C.y*lw;
  vec3 tv=C.z>.5?vec3(0.,0.,1.):vec3(1.,0.,0.),cv=C.z>.5?vec3(1.,0.,0.):vec3(0.,0.,1.);
  vec3 off=tv*B.w*tr,coff=off+cv*C.x*(tr-.5);
  float acc=(k>.2&&k<.45?1.:k>.65&&k<.9?-1.:0.)*(6.-12.*fract((k<.5?k-.2:k-.65)/.25));
  float sw=clamp(-acc*B.w/pow(.25*A.y,2.)/9.8,-.3,.3);
  if(A.w<.5)return p+off;
  vec3 crab=B.xyz+coff;
  if(A.w<1.5)return p+coff;
  vec3 dirM=normalize(tv*B.w+cv*C.x);
  vec3 hook=crab+vec3(0.,-rope,0.)+dirM*sw*rope*.6;
  if(A.w<2.5){if(C.w>.5){float c2=fract(k-.1);labVis=step(c2,.45);}return hook+p;}
  float w=clamp(p.y,0.,1.);return mix(crab,hook,w)+vec3(p.x,0.,p.z);
 }
 if(kind<8.5){                                        // carried along a belt
  float f=fract(A.z+t*A.y/A.w);labVis=step(.02,f)*step(f,.98);
  return B.xyz+C.xyz*f*A.w+p;
 }
 if(kind<9.5){                                        // spinning about an axis through B
  float a=t*A.y;vec3 q=p-B.xyz;
  if(A.z<.5){q=q.zyx;q=labRZ(q,vec2(0.),a);q=q.zyx;n=n.zyx;n=labRZ(n,vec2(0.),a);n=n.zyx;}
  else if(A.z<1.5){q=labRZ(q,vec2(0.),a);n=labRZ(n,vec2(0.),a);}
  else{q=labRY(q,a);n=labRY(n,a);}
  return B.xyz+q;
 }
 // a lock gate swinging about its heel post
 float k=fract(t/max(A.y,1.)+A.z),kk=fract(k-C.x),o=smoothstep(0.,.04,kk)*(1.-smoothstep(C.y-.04,C.y,kk));
 float a=B.w+A.w*o;n=labRY(n,a);return B.xyz+labRY(p,a);
}`

// ── geometry collector ────────────────────────────────────────────────────────────────────────────
const RGB=new Map()
export function collector(){
  const P=[],N=[],C=[],W=[],O=[],LB=[],objs=[],lights=[]
  let cur=0,limb=[0,0,0,0],pane=[0,0,0]
  // a local placement (translate + yaw) applied to everything pushed while set
  let ox=0,oy=0,oz=0,cy=1,sy=0
  const X=v=>[ox+cy*v[0]-sy*v[2],oy+v[1],oz+sy*v[0]+cy*v[2]]
  const XN=v=>[cy*v[0]-sy*v[2],v[1],sy*v[0]+cy*v[2]]
  function object(A,B=[0,0,0,0],Cc=[0,0,0,0]){objs.push(A,B,Cc);cur=objs.length/3-1;return cur}
  const api={objs,lights,P,
    object,use(id){cur=id},get cur(){return cur},
    limb(l){limb=l||[0,0,0,0]},pane(p){pane=p||[0,0,0]},
    at(x=0,y=0,z=0,yaw=0){ox=x;oy=y;oz=z;cy=Math.cos(yaw);sy=Math.sin(yaw)},
    quad(a,b,c,d,col){
      // no temporaries: this runs ~40k times at boot
      const ax=ox+cy*a[0]-sy*a[2],ay=oy+a[1],az=oz+sy*a[0]+cy*a[2],bx=ox+cy*b[0]-sy*b[2],by=oy+b[1],bz=oz+sy*b[0]+cy*b[2]
      const cx=ox+cy*c[0]-sy*c[2],cy2=oy+c[1],cz=oz+sy*c[0]+cy*c[2],dx=ox+cy*d[0]-sy*d[2],dy=oy+d[1],dz=oz+sy*d[0]+cy*d[2]
      const ux=bx-ax,uy=by-ay,uz=bz-az,vx=cx-ax,vy=cy2-ay,vz=cz-az
      let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const l=Math.sqrt(nx*nx+ny*ny+nz*nz)||1;nx/=l;ny/=l;nz/=l
      let t=RGB.get(col);if(!t){t=rgb(col);RGB.set(col,t)}
      P.push(ax,ay,az,bx,by,bz,cx,cy2,cz,ax,ay,az,cx,cy2,cz,dx,dy,dz)
      const w=pane[2],l0=limb[0],l1=limb[1],l2=limb[2],l3=limb[3]
      for(let k=0;k<6;k++){N.push(nx,ny,nz);C.push(t[0],t[1],t[2]);O.push(cur);LB.push(l0,l1,l2,l3)}
      if(w)W.push(0,0,w,1,0,w,1,1,w,0,0,w,1,1,w,0,1,w);else W.push(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0)},
    tri(a,b,c,col){api.quad(a,b,c,c,col)},
    // a square-section beam between two local points
    beam(a,b,t,col){
      const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],l=Math.hypot(...d)
      const u=Math.abs(d[1])/l>.9?[1,0,0]:[0,1,0]
      let s=[d[1]*u[2]-d[2]*u[1],d[2]*u[0]-d[0]*u[2],d[0]*u[1]-d[1]*u[0]];const sl=Math.hypot(...s);s=s.map(v=>v/sl*t/2)
      let w=[d[1]*s[2]-d[2]*s[1],d[2]*s[0]-d[0]*s[2],d[0]*s[1]-d[1]*s[0]];const wl=Math.hypot(...w);w=w.map(v=>v/wl*t/2)
      const P=(p,i,j)=>[p[0]+s[0]*i+w[0]*j,p[1]+s[1]*i+w[1]*j,p[2]+s[2]*i+w[2]*j]
      for(const [i0,j0,i1,j1,k] of[[-1,-1,1,-1,.8],[1,-1,1,1,.9],[1,1,-1,1,1],[-1,1,-1,-1,.85]])
        api.quad(P(a,i0,j0),P(a,i1,j1),P(b,i1,j1),P(b,i0,j0),dim(col,k))},
    // axis-aligned box in local space
    box(x0,x1,y0,y1,z0,z1,col,skip=0){
      const q=api.quad,s=k=>!(skip>>k&1)
      if(s(0))q([x0,y1,z0],[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],col)
      if(s(1))q([x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],dim(col,.9))
      if(s(2))q([x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0],dim(col,.8))
      if(s(3))q([x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1],dim(col,.86))
      if(s(4))q([x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],dim(col,.74))
      if(s(5))q([x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],dim(col,.5))},
    cbox(x,y,z,w,h,d,col,skip=0){api.box(x-w/2,x+w/2,y,y+h,z-d/2,z+d/2,col,skip)},
    // a prism of n sides round an axis ('x' or 'z' or 'y') centred at c, radius r, length len
    prism(c,r,len,axis,n,col,caps=true){
      const pt=(a,u)=>{const p=Math.cos(a)*r,q=Math.sin(a)*r
        return axis==='x'?[c[0]+u,c[1]+q,c[2]+p]:axis==='z'?[c[0]+p,c[1]+q,c[2]+u]:[c[0]+p,c[1]+u,c[2]+q]}
      for(let k=0;k<n;k++){const a=k/n*6.2832,b=(k+1)/n*6.2832,sh=.8+.2*Math.cos((k+.5)/n*6.2832-1)
        api.quad(pt(a,-len/2),pt(b,-len/2),pt(b,len/2),pt(a,len/2),dim(col,sh))}
      if(caps)for(const u of[-len/2,len/2])for(let k=0;k<n;k+=2)api.quad(pt(k/n*6.2832,u),pt((k+1)/n*6.2832,u),pt((k+2)/n*6.2832,u),axis==='x'?[c[0]+u,c[1],c[2]]:axis==='z'?[c[0],c[1],c[2]+u]:[c[0],c[1]+u,c[2]],dim(col,.85))},
    // a spoked wheel facing z (in the x-y plane), centred (x,y,z), radius r
    wheel(x,y,z,r,col,spokes=true,th=.07){
      const n=12,rim=r*.82
      for(let k=0;k<n;k++){const a=k/n*6.2832,b=(k+1)/n*6.2832
        for(const zz of[z-th,z+th])api.quad([x+Math.cos(a)*rim,y+Math.sin(a)*rim,zz],[x+Math.cos(b)*rim,y+Math.sin(b)*rim,zz],[x+Math.cos(b)*r,y+Math.sin(b)*r,zz],[x+Math.cos(a)*r,y+Math.sin(a)*r,zz],col)
        api.quad([x+Math.cos(a)*r,y+Math.sin(a)*r,z-th],[x+Math.cos(b)*r,y+Math.sin(b)*r,z-th],[x+Math.cos(b)*r,y+Math.sin(b)*r,z+th],[x+Math.cos(a)*r,y+Math.sin(a)*r,z+th],dim(col,.7))}
      if(spokes)for(let k=0;k<6;k++){const a=k/6*6.2832,c=Math.cos(a),s=Math.sin(a),w=.035
        api.quad([x-s*w,y+c*w,z],[x+s*w,y-c*w,z],[x+c*rim+s*w,y+s*rim-c*w,z],[x+c*rim-s*w,y+s*rim+c*w,z],dim(col,.85))}
      api.cbox(x,y-.07,z,.16,.14,th*2+.12,dim(col,.6))},
    light(off,col,k,kind=[0,0,0,0]){lights.push({obj:cur,off:[...X(off),off[3]],col:[...rgb(col),k],kind})},
    // hand out what was collected
    take(){return{P,N,C,W,O,LB,objs,lights}}}
  return api
}

// ── a figure, in the house's peg-doll style ─────────────────────────────────────────────────────
// Local frame: +x forward, +y up, +z right; feet at y=0. pose: stand | walk | push | pull | sit |
// ride | pole | haul. Limbs get the limb attribute; rest angles are baked.
const COATS=[0x231d1c,0x2a2420,0x1e2226,0x302620,0x2c2a26,0x3a2a22,0x1f1f24,0x40302a,0x2b2e2c,0x4a3326,0x352a28,0x26302c]
const LEGS=[0x16171a,0x1d1b1a,0x24211e,0x1a1c20,0x2a241d]
export function figure(M,x,y,z,yaw,pose,R,o={}){
  const coat=o.coat??COATS[(R()*COATS.length)|0],legs=LEGS[(R()*LEGS.length)|0],skin=[0x8a6a52,0x7a5a44,0x9a7a5e,0x6a4c3a,0x5a4030][(R()*5)|0]
  const shawl=R()<.3&&pose!=='pull'&&pose!=='push',hat=shawl?-1:R()<.7?0:R()<.5?1:-1,ph=R()
  const s=o.scale??(.94+R()*.12)
  const c=Math.cos(yaw),sn=Math.sin(yaw)
  // local point -> object space (rotate by yaw about y, scale, translate)
  const tr=p=>[x+(c*p[0]-sn*p[2])*s,y+p[1]*s,z+(sn*p[0]+c*p[2])*s]
  const rz=(p,px,py,a)=>{const q=[p[0]-px,p[1]-py];return[px+Math.cos(a)*q[0]-Math.sin(a)*q[1],py+Math.sin(a)*q[0]+Math.cos(a)*q[1],p[2]]}
  // A limb pivots about the object-local z axis only when the figure faces +x in the object
  // (yaw 0 or pi); others get no swing.
  const swing=Math.abs(sn)<1e-3
  const Q=(a,b,cc,d,col,lb=[0,0,0,0])=>{M.limb(lb);M.quad(tr(a),tr(b),tr(cc),tr(d),col);M.limb(null)}
  const boxL=(x0,x1,y0,y1,z0,z1,col,rest=null,lb=[0,0,0,0])=>{
    const v=[[x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]].map(p=>rest?rz(p,...rest):p)
    const f=[[3,7,6,2],[4,5,6,7],[1,0,3,2],[5,1,2,6],[0,4,7,3]]
    f.forEach((q,i)=>Q(v[q[0]],v[q[1]],v[q[2]],v[q[3]],dim(col,[1,.9,.8,.86,.74][i]),lb))}
  const rings=(R2,col,cap=true,n=6)=>{
    const V=R2.map(([yy,w,d])=>Array.from({length:n},(_,i)=>{const a=(i+.5)/n*6.2832;return[d*Math.sin(a),yy,w*Math.cos(a)]}))
    for(let j=0;j<V.length-1;j++)for(let i=0;i<n;i++){const k=(i+1)%n;Q(V[j][k],V[j][i],V[j+1][i],V[j+1][k],dim(col,.85+.15*Math.cos((i+.5)/n*6.28)))}
    if(cap){const t=V[V.length-1],cc=[0,R2[R2.length-1][0]+.04,0];for(let i=0;i<n;i+=2)Q(cc,t[(i+2)%n],t[(i+1)%n],t[i],col)}}
  const sit=pose==='sit'||pose==='ride',lean=pose==='push'?.25:pose==='pull'?.3:pose==='haul'?.15:0
  const by=sit?-.42:0
  const lz=(p)=>rz([p[0],p[1]+by,p[2]],0,.9+by,-lean)            // lean forward at the hip
  // body
  const body=[[.5,.25,.18],[1.0,.2,.14],[1.33,.25,.15],[1.44,.12,.1]]
  {const n=6,V=body.map(([yy,w,d])=>Array.from({length:n},(_,i)=>{const a=(i+.5)/n*6.2832;return lz([d*Math.sin(a),yy,w*Math.cos(a)])}))
   for(let j=0;j<V.length-1;j++)for(let i=0;i<n;i++){const k=(i+1)%n;Q(V[j][k],V[j][i],V[j+1][i],V[j+1][k],dim(coat,.85+.15*Math.cos((i+.5)/n*6.28)))}}
  // head and hat / shawl
  {const hc=lz([0,1.56,0]),n=6
   const ring=(yy,w)=>Array.from({length:n},(_,i)=>{const a=(i+.5)/n*6.2832;return[hc[0]+w*Math.sin(a),hc[1]+yy,hc[2]+w*Math.cos(a)]})
   const a=ring(-.1,.075),b=ring(.04,.1),t=[hc[0],hc[1]+.12,hc[2]]
   for(let i=0;i<n;i++){const k=(i+1)%n;Q(a[k],a[i],b[i],b[k],skin);Q(b[k],b[i],t,t,shawl?dim(coat,1.3):skin)}
   if(hat===0){const h=[hc[0],hc[1]+.1,hc[2]];boxL(h[0]-.11,h[0]+.17,h[1],h[1]+.07,h[2]-.12,h[2]+.12,0x1a1716)}
   else if(hat===1){const h=[hc[0],hc[1]+.1,hc[2]];boxL(h[0]-.17,h[0]+.17,h[1],h[1]+.03,h[2]-.17,h[2]+.17,0x161414);boxL(h[0]-.1,h[0]+.1,h[1],h[1]+.14,h[2]-.1,h[2]+.1,0x1c1a18)}
   if(shawl){const sc=[0x3a1814,0x22261c,0x332a1e,0x1e1e26,0x40342a][(R()*5)|0];rings([[.96,.27,.21],[1.38,.26,.19],[1.62,.13,.13]].map(([yy,w,d])=>[yy+by,w,d]),sc,false)}}
  // legs: pivot at the hip
  const hip=.9+by
  for(const side of[-1,1]){const z0=side<0?-.14:.03,z1=side<0?-.03:.14
    let rest=sit?[0,hip,-1.45]:pose==='pole'&&side>0?[0,hip,.25]:null
    const lb=swing&&!sit&&pose!=='stand'&&pose!=='pole'?[pose==='pull'?LIMB.RUN:LIMB.LEG,0,hip,side<0?ph:ph+.5]:[0,0,0,0]
    if(lb[0]&&c<0){lb[3]+=.5}
    boxL(-.08,.1,by,hip,z0,z1,legs,rest,lb.map((v,i)=>i===1?x:i===2?y+v*s:v).map((v,i)=>i===1?x:v))}
  // arms: pivot at the shoulder
  const sh=1.4+by
  for(const side of[-1,1]){const z0=side<0?-.31:.22,z1=side<0?-.22:.31
    let ang=pose==='push'?-1.25:pose==='pull'?-.25:pose==='ride'?-1.05:pose==='sit'?-.55:pose==='pole'?-2.2:pose==='haul'?-2.6:0
    if(pose==='pole'&&side<0)ang=-1.6
    const rest=ang?[0,sh,ang]:null
    const lb=swing&&(pose==='walk'||pose==='pull')?[pose==='pull'?LIMB.RUNARM:LIMB.ARM,x,y+sh*s,side<0?ph+.5:ph]:[0,0,0,0]
    // the arm leans with the body
    const v=[[-.06,.78+by,z0],[.06,.78+by,z0],[.06,sh,z0],[-.06,sh,z0],[-.06,.78+by,z1],[.06,.78+by,z1],[.06,sh,z1],[-.06,sh,z1]].map(p=>lz(rest?rz(p,...rest):p))
    const f=[[3,7,6,2],[4,5,6,7],[1,0,3,2],[5,1,2,6],[0,4,7,3]]
    f.forEach((q,i)=>Q(v[q[0]],v[q[1]],v[q[2]],v[q[3]],dim(coat,[.95,.86,.76,.82,.7][i]),lb))}
  M.limb(null)
}

// ── a horse: barrel, neck, head, tail, four legs walking ────────────────────────────────────────
export function horse(M,x,y,z,R,col=null){
  const coat=col??[0x2a1c14,0x3a2818,0x1c1612,0x4a3424,0x262220,0x5a4a3c][(R()*6)|0],dark=dim(coat,.6)
  // barrel along x, centred (x, y+1.3, z)
  M.prism([x,y+1.32,z],.36,1.7,'x',8,coat)
  M.prism([x+.95,y+1.36,z],.3,.3,'x',6,coat,false);M.prism([x-.95,y+1.34,z],.33,.3,'x',6,coat,false)
  // neck up and forward, head down
  M.limb([LIMB.NOD,x+1.05,y+1.5,0])
  M.quad([x+.9,y+1.45,z-.14],[x+1.4,y+2.05,z-.1],[x+1.4,y+2.05,z+.1],[x+.9,y+1.45,z+.14],coat)
  M.quad([x+.9,y+1.65,z-.13],[x+1.25,y+2.22,z-.09],[x+1.4,y+2.05,z-.1],[x+.9,y+1.45,z-.14],dim(coat,.85))
  M.quad([x+.9,y+1.45,z+.14],[x+1.4,y+2.05,z+.1],[x+1.25,y+2.22,z+.09],[x+.9,y+1.65,z+.13],dim(coat,.85))
  M.quad([x+.9,y+1.65,z-.13],[x+.9,y+1.65,z+.13],[x+1.25,y+2.22,z+.09],[x+1.25,y+2.22,z-.09],dark)
  M.box(x+1.25,x+1.75,y+1.82,y+2.12,z-.09,z+.09,coat)
  M.box(x+1.68,x+1.82,y+1.78,y+1.98,z-.07,z+.07,dim(coat,.7))
  M.box(x+1.22,x+1.3,y+2.12,y+2.26,z-.08,z-.03,dark);M.box(x+1.22,x+1.3,y+2.12,y+2.26,z+.03,z+.08,dark)
  // blinkers and collar
  M.box(x+1.36,x+1.5,y+1.94,y+2.08,z-.12,z+.12,0x0c0b0a);M.box(x+.86,x+1.0,y+1.3,y+1.85,z-.24,z+.24,0x3a2a1a)
  M.limb(null)
  M.box(x-1.12,x-1.0,y+.7,y+1.4,z-.05,z+.05,dark)      // tail
  // legs: walk, four beats (LH .0, LF .25, RH .5, RF .75); pivot at the shoulder/hip
  for(const [lx,lz,ph] of[[-.72,-.17,0],[.72,-.17,.25],[-.72,.17,.5],[.72,.17,.75]]){
    M.limb([LIMB.HOOF,x+lx,y+1.15,ph])
    M.box(x+lx-.09,x+lx+.09,y+.12,y+1.2,z+lz-.07,z+lz+.07,lx>0?coat:dim(coat,.9))
    M.box(x+lx-.1,x+lx+.1,y,y+.16,z+lz-.08,z+lz+.08,0x18140f)
  }
  M.limb(null)
}

// ── the two moving meshes ─────────────────────────────────────────────────────────────────────────
export function objTexture(objs){
  const n=Math.max(1,objs.length),H=Math.ceil(n/1024),data=new Float32Array(1024*H*4)
  objs.forEach((v,i)=>data.set(v,i*4))
  const tex=new T.DataTexture(data,1024,H,T.RGBAFormat,T.FloatType)
  tex.minFilter=tex.magFilter=T.NearestFilter;tex.generateMipmaps=false;tex.needsUpdate=true
  return tex
}

export function moversMesh(D,uni){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(D.P,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(D.N,3))
  g.setAttribute('tint',new T.Float32BufferAttribute(D.C,3))
  g.setAttribute('paneId',new T.Float32BufferAttribute(D.W,3))
  g.setAttribute('labObjId',new T.Float32BufferAttribute(D.O,1))
  g.setAttribute('labLb',new T.Float32BufferAttribute(D.LB,4))
  const mat=paint(uni,false,'BUILDING')
  const vs=mat.vertexShader
  const a1='worldN=mat3(modelMatrix)*normal;',a2='vec4 pos=modelMatrix*vec4(assetP,1.);',a3='gl_Position=projectionMatrix*viewMatrix*pos;'
  if(vs.includes(a1)&&vs.includes(a2)&&vs.includes(a3)){
    mat.vertexShader=vs.replace('void main(){',labourGLSL+`
 attribute float labObjId;attribute vec4 labLb;
 void main(){`)
      .replace(a1,'vec3 labN=normal;vec3 labW=labPose(labObjId,labLb,position,clock,labN);worldN=labN;')
      .replace(a2,'vec4 pos=vec4(labW,1.);')
      .replace(a3,a3+'\n   if(labVis<.5)gl_Position=vec4(0.,0.,2.,1.);')
  }
  const m=new T.Mesh(g,mat);m.frustumCulled=false;m.name='labour-movers'
  return m
}

// lights: kind.x 0 lamp, 1 head lamp (bright facing the eye, along local +x), 2 wash on the ground
// (stretched along local +x), 3 smoke puff (kind.y life s, kind.z rise m/s, kind.w puff phase)
export function lightsMesh(D,uni){
  const L=D.lights,n=L.length,g=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
  const O=new Float32Array(n),F=new Float32Array(n*4),Cc=new Float32Array(n*4),Kk=new Float32Array(n*4)
  L.forEach((l,i)=>{O[i]=l.obj;F.set(l.off,i*4);Cc.set(l.col,i*4);Kk.set(l.kind,i*4)})
  g.setAttribute('lObj',new T.InstancedBufferAttribute(O,1));g.setAttribute('lOff',new T.InstancedBufferAttribute(F,4))
  g.setAttribute('lCol',new T.InstancedBufferAttribute(Cc,4));g.setAttribute('lKind',new T.InstancedBufferAttribute(Kk,4))
  g.instanceCount=n
  const mat=new T.ShaderMaterial({uniforms:uni,transparent:true,depthWrite:false,
    blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
    vertexShader:windGLSL+labourGLSL+`
 attribute float lObj;attribute vec4 lOff,lCol,lKind;
 varying vec2 q;varying vec4 tint;varying vec3 wp;varying float kind,age;
 void main(){
  kind=lKind.x;vec3 n0=vec3(1.,0.,0.);float t=clock,r=lOff.w;age=0.;
  vec3 lp=lOff.xyz;
  if(kind>2.5){age=fract(lKind.w+t/lKind.y);t=clock-age*lKind.y;}
  vec3 c=labPose(lObj,vec4(0.),lp,t,n0);
  vec3 fwd=normalize(n0);
  float a=lCol.a*labVis;
  vec4 mv=viewMatrix*vec4(c,1.);
  vec2 st=vec2(1.);
  if(kind>2.5){                                  // smoke: rises, spreads, drifts on the wind
   float ag=age*lKind.y;
   c+=vec3(0.,lKind.z*ag,0.)+windAt(c,clock)*ag*1.6+vec3(sin(lKind.w*40.+ag),0.,cos(lKind.w*23.+ag))*.25*ag;
   r*=1.+1.6*sqrt(age*3.);a*=smoothstep(0.,.08,age)*(1.-age)*(1.-age);
   mv=viewMatrix*vec4(c,1.);
  }else if(kind>1.5){                            // a wash on the ground, along the heading
   vec3 side=normalize(vec3(-fwd.z,0.,fwd.x));
   vec3 w=c+fwd*position.y*r*1.9+side*position.x*r*.75;
   q=position.xy;tint=vec4(lCol.rgb,a);wp=w;
   gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);return;
  }else{
   float px=3.*(-mv.z)/(projectionMatrix[1][1]*360.);
   if(kind>.5){vec3 eye=normalize(cameraPosition-c);a*=.35+1.4*pow(max(0.,dot(eye,fwd)),3.);r=max(r,px*1.4);}
   else r=max(r,px*.9);
  }
  q=position.xy;mv.xy+=q*r*st;mv.z+=r*.3;
  tint=vec4(lCol.rgb,a);wp=c;
  gl_Position=projectionMatrix*mv;
  if(labVis<.5||a<=0.)gl_Position=vec4(0.,0.,2.,1.);
 }`,
    fragmentShader:busGLSL+`
 varying vec2 q;varying vec4 tint;varying vec3 wp;varying float kind,age;
 void main(){
  float d=length(q);if(d>1.)discard;
  vec4 air=busAir(wp,distance(wp,cameraPosition));
  if(kind>2.5){
   float body=smoothstep(1.,.3,d+.25*sin(q.x*5.+age*9.)*sin(q.y*4.-age*7.));
   vec3 c=mix(vec3(.15,.13,.12),vec3(.3,.28,.27),age)+BUS_BOUNCE*.1*smoothstep(-.2,-1.,q.y);
   c=mix(busLamp(c),air.rgb,air.a*.7);
   float a=body*tint.a*.55;
   gl_FragColor=vec4(c*a,a);return;
  }
  float f=1.-d,shape=kind>1.5?f*f*.55:f*f*f+.25*f*f*f*f*f*f;
  vec3 c=busLamp(tint.rgb)*mix(vec3(1.,.7,.45),vec3(1.15,1.05,.9),f);
  float k=tint.a*shape*mix(1.-air.a,pow(1.-air.a,.4),.6);
  gl_FragColor=vec4(c*k,0.);
 }`})
  const m=new T.Mesh(g,mat);m.frustumCulled=false;m.name='labour-lights'
  return m
}

// The static half goes to assemble() (one painted batch). Boxes are drawn as quads so the batch
// costs two draws (quads + halos), not three.
export function kit(draw){
  const {quad,glow}=draw
  function oq(a,b,c,d,n,col,lit=false){
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2]
    const m=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx]
    if(m[0]*n[0]+m[1]*n[1]+m[2]*n[2]>=0)quad(a,b,c,d,col,lit);else quad(b,a,d,c,col,lit)}
  function box(x,y,z,w,h,d,col,skip=0){             // centred like batch.box: (x,y,z) is the centre
    const x0=x-w/2,x1=x+w/2,y0=y-h/2,y1=y+h/2,z0=z-d/2,z1=z+d/2,s=k=>!(skip>>k&1)
    if(s(0))oq([x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1],[0,1,0],col)
    if(s(1))oq([x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],[0,0,1],dim(col,.92))
    if(s(2))oq([x0,y0,z0],[x1,y0,z0],[x1,y1,z0],[x0,y1,z0],[0,0,-1],dim(col,.8))
    if(s(3))oq([x1,y0,z0],[x1,y0,z1],[x1,y1,z1],[x1,y1,z0],[1,0,0],dim(col,.86))
    if(s(4))oq([x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],[-1,0,0],dim(col,.74))
    if(s(5))oq([x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],[0,-1,0],dim(col,.45))}
  // a beam between two points with a square section
  function beam(a,b,t,col){
    const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],l=Math.hypot(...d)
    let u=Math.abs(d[1])/l>.9?[1,0,0]:[0,1,0]
    let s=[d[1]*u[2]-d[2]*u[1],d[2]*u[0]-d[0]*u[2],d[0]*u[1]-d[1]*u[0]];const sl=Math.hypot(...s);s=s.map(v=>v/sl*t/2)
    let w=[d[1]*s[2]-d[2]*s[1],d[2]*s[0]-d[0]*s[2],d[0]*s[1]-d[1]*s[0]];const wl=Math.hypot(...w);w=w.map(v=>v/wl*t/2)
    const P=(p,i,j)=>[p[0]+s[0]*i+w[0]*j,p[1]+s[1]*i+w[1]*j,p[2]+s[2]*i+w[2]*j]
    for(const [i0,j0,i1,j1,k] of[[-1,-1,1,-1,.8],[1,-1,1,1,.9],[1,1,-1,1,1],[-1,1,-1,-1,.85]])
      quad(P(a,i0,j0),P(a,i1,j1),P(b,i1,j1),P(b,i0,j0),dim(col,k))}
  function cyl(x,y,z,r,h,n,col,cap=false,r1=r){
    for(let k=0;k<n;k++){const a=k/n*6.2832,b=(k+1)/n*6.2832,sh=.78+.22*Math.cos((k+.5)/n*6.2832-.8)
      quad([x+Math.cos(a)*r,y,z+Math.sin(a)*r],[x+Math.cos(b)*r,y,z+Math.sin(b)*r],[x+Math.cos(b)*r1,y+h,z+Math.sin(b)*r1],[x+Math.cos(a)*r1,y+h,z+Math.sin(a)*r1],dim(col,sh))}
    if(cap)for(let k=0;k<n;k+=2){const P=j=>[x+Math.cos(j/n*6.2832)*r1,y+h,z+Math.sin(j/n*6.2832)*r1];quad([x,y+h,z],P(k),P(k+1),P(k+2),dim(col,.9))}}
  // a flat disc facing an axis
  function disc(c,r,axis,col,n=12){
    const P=Array.from({length:n},(_,i)=>{const a=i/n*6.2832,u=r*Math.cos(a),v=r*Math.sin(a)
      return axis==='x'?[c[0],c[1]+v,c[2]+u]:axis==='z'?[c[0]+u,c[1]+v,c[2]]:[c[0]+u,c[1],c[2]+v]})
    for(let i=0;i<n;i+=2)quad(c,P[i],P[(i+1)%n],P[(i+2)%n],col)}
  // a lattice mast between y0 and y1
  function lattice(x,z,w,d,y0,y1,col,step=4,post=.28){
    const H=y1-y0
    for(const [a,b] of[[-1,-1],[1,-1],[-1,1],[1,1]])box(x+a*w/2,y0+H/2,z+b*d/2,post,H,post,col)
    for(let y=y0+step;y<y1;y+=step){box(x,y,z-d/2,w,.16,.16,col);box(x,y,z+d/2,w,.16,.16,col);box(x-w/2,y,z,.16,.16,d,col);box(x+w/2,y,z,.16,.16,d,col)}
    for(let y=y0;y<y1-1;y+=step){const ya=y,yb=Math.min(y1,y+step)
      for(const s of[-1,1]){beam([x-w/2,ya,z+s*d/2],[x+w/2,yb,z+s*d/2],.1,col);beam([x+s*w/2,ya,z-d/2],[x+s*w/2,yb,z+d/2],.1,col)}}}
  return {quad,glow,oq,box,beam,cyl,disc,lattice}
}
