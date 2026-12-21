import * as T from 'three'
import {depthSpan} from './reverse-z.js'

// Temporal anti-aliasing. Each frame samples the scene at a slightly different sub-pixel offset and
// blends into the image so far, reprojected by depth, so gilt lines, far windows and fine courses
// settle instead of crawling.
//
// Knowing what moves. The city has no motion vectors, but it is nearly all fixed, so the frame's
// unused alpha channel says which pixels are not: a mover's material keeps its colour blending and
// writes 0 there (a translucent one lowers it by its own opacity). No extra pass, no shader edits.
//   fixed pixels  long history, loose clipping: a sub-pixel line seen in one jitter and missed in
//                 the next must not be thrown away
//   movers        short history, tight clipping, so nothing trails
//   the hero      the glider or the courier fills the centre of the screen, so it is reprojected by
//                 its own rigid motion as well (uniform 'hero')
// The pixel a mover has just left is told by the previous frame's flag and drops its history.
//
// The contact darkening is read from the jittered depth, so it settles here too (second target).

// Vertex motion too small to see from frame to frame, or instance lists that change with the eye only.
const FIXED=/^(greenery|ornament)/
const MOVES=/^(blimp|eye|life-traffic|courier-mesh)/
const halton=(i,b)=>{let f=1,r=0;while(i>0){f/=b;r+=f*(i%b);i=Math.floor(i/b)}return r}
export const PHASES=16
export const JITTER=Array.from({length:PHASES},(_,i)=>[halton(i+1,2)-.5,halton(i+1,3)-.5])

// Colour blending stays as it was; only what reaches alpha changes.
export function markMover(m){
 if(!m||m.userData.mover)return
 if(m.blending===T.NoBlending||(m.blending===T.NormalBlending&&!m.transparent)){
  m.blendSrc=T.OneFactor;m.blendDst=T.ZeroFactor;m.blendDstAlpha=T.ZeroFactor
 }else{
  if(m.blending===T.NormalBlending){
   m.blendSrc=m.premultipliedAlpha?T.OneFactor:T.SrcAlphaFactor;m.blendDst=T.OneMinusSrcAlphaFactor
  }else if(m.blending===T.AdditiveBlending){
   m.blendSrc=m.premultipliedAlpha?T.OneFactor:T.SrcAlphaFactor;m.blendDst=T.OneFactor
  }else if(m.blending!==T.CustomBlending)return
  m.blendDstAlpha=T.OneMinusSrcAlphaFactor
 }
 m.blendEquationAlpha=T.AddEquation;m.blendSrcAlpha=T.ZeroFactor
 m.blending=T.CustomBlending
 m.userData.mover=true
}

// Shift the projection by a fraction of a pixel for one render, whatever that render does.
export function jittered(camera,x,y,w,h,draw){
 const p=camera.projectionMatrix.elements,a=p[8],b=p[9],inverse=camera.projectionMatrixInverse.clone()
 p[8]+=2*x/w;p[9]+=2*y/h
 camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
 try{return draw()}
 finally{p[8]=a;p[9]=b;camera.projectionMatrixInverse.copy(inverse)}
}

export function createTemporal(renderer,{frame,uniforms,contactGLSL,pass}){
 const gl=renderer.extensions
 const supported=gl.has('EXT_color_buffer_float')||gl.has('EXT_color_buffer_half_float')
 const make=()=>{
  const t=new T.WebGLRenderTarget(1,1,{count:2,depthBuffer:false,type:T.HalfFloatType,generateMipmaps:false})
  t.textures[1].type=T.UnsignedByteType
  return t
 }
 let now=null,past=null,index=0,valid=false,settling=0
 const size=new T.Vector2(1,1)
 const own={
  history:{value:null},historyAux:{value:null},
  jitter:{value:new T.Vector2()},fresh:{value:1},
  open:{value:new T.Matrix4()},          // unjittered projection of this frame
  pastFromEye:{value:new T.Matrix4()},pastHero:{value:new T.Matrix4()},pastProject:{value:new T.Matrix4()},
  // Kernel steepness, clip width in deviations, share of a new frame, sharpening in the finish (lens.js).
  tune:{value:new T.Vector4(4,2,.1,.7)},
  firm:{value:new T.Vector2(.2,.42)},          // history kept past the clip on fixed pixels; share of a new frame on movers
  hero:{value:new T.Vector4()},travel:{value:0},rest:{value:1},focal:{value:1}
 }
 const resolve=pass(`
 layout(location=1) out highp vec4 aux;
 uniform sampler2D historyAux;
 uniform highp sampler2D history;
 uniform highp sampler2D depthView;
 uniform vec2 clipRange,jitter;
 uniform mat4 unproject,open,pastFromEye,pastHero,pastProject;
 uniform vec4 hero,tune;uniform vec2 firm;
 uniform float fresh,travel,focal,rest;
 float rangeAt(vec2 p){
   float z=texture2D(depthView,p).r;
   return clipRange.x/mix(${depthSpan(renderer,'clipRange')},z);
 }
 ${contactGLSL}
 vec3 toY(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),.5*(c.r-c.b),dot(c,vec3(-.25,.5,-.25)));}
 vec3 fromY(vec3 c){return vec3(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z);}
 // Catmull-Rom from five bilinear taps: repeated bilinear reads would blur the paint away.
 vec3 sharp(vec2 uv){
   vec2 p=uv/pixel,m=floor(p-.5)+.5,f=p-m;
   vec2 a=f*(-.5+f*(1.-.5*f)),b=1.+f*f*(-2.5+1.5*f),c=f*(.5+f*(2.-1.5*f)),d=f*f*(-.5+.5*f);
   vec2 bc=b+c,mid=(m+c/bc)*pixel,lo=(m-1.)*pixel,hi=(m+2.)*pixel;
   vec4 s=vec4(texture2D(history,mid).rgb,1.)*bc.x*bc.y
    +vec4(texture2D(history,vec2(mid.x,lo.y)).rgb,1.)*bc.x*a.y
    +vec4(texture2D(history,vec2(lo.x,mid.y)).rgb,1.)*a.x*bc.y
    +vec4(texture2D(history,vec2(hi.x,mid.y)).rgb,1.)*d.x*bc.y
    +vec4(texture2D(history,vec2(mid.x,hi.y)).rgb,1.)*bc.x*d.y;
   return max(s.rgb/s.a,0.);
 }
 void main(){
   vec3 mean=vec3(0.),square=vec3(0.),c=vec3(0.);
   float total=0.,still=1.,z=1e9;vec2 at=st;
   for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
     vec2 o=vec2(float(i),float(j)),p=st+o*pixel;
     vec4 s=texture2D(frame,p);
     vec3 y=toY(s.rgb);
     vec2 d=o+jitter;                       // where this sample really fell, from the pixel's centre
     float w=exp(-tune.x*dot(d,d));
     c+=y*w;total+=w;mean+=y;square+=y*y;
     still=min(still,s.a);
     float r=rangeAt(p);if(r<z){z=r;at=p;}
   }
   c/=total;mean/=9.;
   vec3 spread=sqrt(max(square/9.-mean*mean,0.));
   float moves=1.-still;
   float shade=min(1.,contact()*.19/.47);
   // Follow the nearest surface in the neighbourhood, so an outline moves as one with its object.
   vec3 ray=(unproject*vec4(at*2.-1.,1.,1.)).xyz,eyeP=ray*(z/-ray.z);
   bool own=distance(eyeP,hero.xyz)<hero.w&&moves>.5;
   vec4 was=(own?pastHero:pastFromEye)*vec4(eyeP,1.);
   vec4 a=open*vec4(eyeP,1.),b=pastProject*was;
   vec2 uv=st+.5*(b.xy/b.w-a.xy/a.w);
   float keep=1.-fresh;
   vec2 edge=min(uv,1.-uv);
   if(b.w<=0.||min(edge.x,edge.y)<0.)keep=0.;
   vec3 result=c;
   if(keep>0.){
     ivec2 top=textureSize(history,0)-1;
     float hz=texelFetch(history,clamp(ivec2(uv/pixel),ivec2(0),top),0).a;
     vec2 old=texture2D(historyAux,uv).rg;
     float ez=max(-was.z,.01),near=abs(hz);
     // Uncovered by a mover: what is stored is the mover. Its successor starts clean.
     if(hz<0.&&moves<.5&&near<ez*.985)keep=0.;
     // Uncovered by the city: a nearer surface was here, and the eye travelled far enough to part
     // the two. Less than a pixel apart it is only a thin line that this jitter missed.
     float parted=travel*focal*max(0.,1./near-1./ez);
     float bare=step(near,ez*.97)*smoothstep(.5,1.6,parted);
     float m=clamp(max(moves,old.g)*2.5,0.,1.);
     keep*=1.-bare;
     if(keep>0.){
       vec3 h=toY(sharp(uv));
       float loose=mix(own?1.1:tune.y,.8,own?0.:m);
       vec3 box=spread*loose+.004,dv=h-mean,q=abs(dv)/box;
       float over=max(q.x,max(q.y,q.z));
       if(over>1.)h=mix(h,mean+dv/over,mix(own?1.:firm.x,1.,m));
       float share=mix(tune.z*rest,own?.14:firm.y,m);
       result=mix(c,h,(1.-share)*keep);
       shade=mix(shade,old.r,(1.-share)*keep);
     }
   }
   gl_FragColor=vec4(max(fromY(result),0.),moves>.5?-z:z);
   aux=vec4(shade,moves,0.,1.);
 }`,own)

 const state={
  supported,
  enabled:supported,
  // Frames still to draw before a still image stops improving (main.js draws them when it would idle).
  get settling(){return state.enabled?settling:0},
  get valid(){return valid},
  hero:null,            // {root, radius}: the body the camera follows
  // Something changed under a still eye: keep drawing until it has blended in.
  touch(){if(!settling)settling=PHASES*2},
  reset(){valid=false;index=0;settling=PHASES*2},
  resize(w,h){
   size.set(w,h);state.reset()
   if(now){now.setSize(w,h);past.setSize(w,h)}
  },
  // Movers that announce themselves: a vertex shader that reads the clock, a known name, or a root.
  watch(scene,roots=[]){
   scene.traverse(o=>{if(o.material)consider(o)})
   for(const r of roots)r.traverse(o=>{if(o.material)markMover(o.material)})
  },
  offset(){return valid||settling?JITTER[index%PHASES]:JITTER[0]},
  resolve,
  tune:own.tune.value,firm:own.firm.value,
  apply
 }
 function consider(o){
  const name=o.name||''
  if(FIXED.test(name))return
  if(MOVES.test(name)||/\bclock\b/.test(o.material.vertexShader||''))markMover(o.material)
 }
 // The rest give themselves away: a mesh whose matrix or vertex data changes is a mover from then on.
 const seen=new WeakMap()
 function trace(scene){
  scene.traverseVisible(o=>{
   if(!o.material||o.material.userData?.mover||o.userData.still||FIXED.test(o.name))return
   const e=o.matrixWorld.elements
   let sum=o.instanceMatrix?.version||0
   if(o.geometry){const a=o.geometry.attributes;for(const k in a)sum+=a[k].data?a[k].data.version:a[k].version||0}
   const p=seen.get(o)
   if(!p){consider(o);seen.set(o,[sum,...e]);return}
   let moved=p[0]!==sum;for(let i=0;i<16;i++)if(p[i+1]!==e[i]){moved=true;p[i+1]=e[i]}
   p[0]=sum
   if(moved)markMover(o.material)
  })
 }
 const view=new T.Matrix4(),world=new T.Matrix4(),projection=new T.Matrix4(),heroWas=new T.Matrix4(),inverse=new T.Matrix4()
 const eye=new T.Vector3(),eyeWas=new T.Vector3(),look=new T.Vector3(),lookWas=new T.Vector3()
 let heroRoot=null
 // Runs after the scene is drawn, with the camera's own (unjittered) projection restored.
 function apply(scene,camera,[jx,jy],draw){
  if(!now){now=make();past=make();now.setSize(size.x,size.y);past.setSize(size.x,size.y)}
  trace(scene)
  eye.setFromMatrixPosition(camera.matrixWorld);camera.getWorldDirection(look)
  const travel=eye.distanceTo(eyeWas)
  // A cut: farther than any flight goes in a frame, or a turn no pilot makes.
  if(valid&&(travel>14||look.dot(lookWas)<.8||Math.abs(camera.projectionMatrix.elements[5]/projection.elements[5]-1)>.15))state.reset()
  if(travel>1e-5||look.distanceToSquared(lookWas)>1e-12)settling=PHASES*2
  else if(settling)settling--
  own.fresh.value=valid?0:1
  own.rest.value=settling<PHASES*1.5?.5:1 // the eye has come to rest: average over more frames
  own.jitter.value.set(jx,jy)
  own.open.value.copy(camera.projectionMatrix)
  own.travel.value=travel;own.focal.value=camera.projectionMatrix.elements[5]*size.y*.5
  own.pastFromEye.value.multiplyMatrices(view,camera.matrixWorld)
  own.pastProject.value.copy(projection)
  const hero=state.hero?.()
  if(hero){
   hero.root.updateWorldMatrix(true,false)
   if(heroRoot===hero.root)own.pastHero.value.copy(view).multiply(heroWas).multiply(inverse.copy(hero.root.matrixWorld).invert()).multiply(camera.matrixWorld)
   else own.pastHero.value.copy(own.pastFromEye.value)
   eyeWas.setFromMatrixPosition(hero.root.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
   own.hero.value.set(eyeWas.x,eyeWas.y,eyeWas.z,hero.radius)
   heroWas.copy(hero.root.matrixWorld)
  }else own.hero.value.w=0
  heroRoot=hero?.root||null
  own.history.value=past.textures[0];own.historyAux.value=past.textures[1]
  renderer.setRenderTarget(now);draw(resolve)
  const out=now;now=past;past=out
  view.copy(camera.matrixWorldInverse);projection.copy(camera.projectionMatrix);eyeWas.copy(eye);lookWas.copy(look)
  valid=true;index=(index+1)%PHASES
  return out
 }
 state.dispose=()=>{now?.dispose();past?.dispose();now=past=null;state.reset()}
 return state
}
