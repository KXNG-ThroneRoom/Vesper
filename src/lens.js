import {createDepthPass} from './depth-pass.js'
import {createTemporal,jittered} from './temporal.js'
import {depthType,depthSpan,reverseCamera} from './reverse-z.js'
import * as T from 'three'
import {rainU,rainGLSL} from './rain.js' // r6-rain: the rain map (wet ground only where it rains)

// Only radiance and colour grading belong here. A uniformly lit frame must
// stay uniform. All brush placement happens before the scene is projected.
// Contact darkening from the depth buffer (needs rangeAt, st and pixel).
const contactGLSL=`
 // Opposite samples cancel on flat sloped surfaces. Darken only inside
 // shallow folds where the depth changes close to the receiver.
 float horizon(vec2 offset,float z,float radius){
   vec2 dz=(z-vec2(rangeAt(st+offset),rangeAt(st-offset)))/radius;
   vec2 sides=dz*inversesqrt(1.+dz*dz);
   float pair=sides.x+sides.y;
   return max(0.,pair-.08)*(1.-smoothstep(1.6,5.,max(abs(dz.x),abs(dz.y))));
 }
 float contact(){
   float z=rangeAt(st);
   if(z>410.)return 0.;
   vec2 r=pixel*clamp(2.25*540./z,2.,10.);
   float d=max(.004,r.y*z*1.18);
   return (horizon(vec2(r.x,0.),z,d)+horizon(vec2(0.,r.y),z,d)
     +horizon(r*.32,z,d*.45)+horizon(r*vec2(-.32,.32),z,d*.45))*(1.-smoothstep(180.,410.,z));
 }
`
export function lens(renderer){
 const renderWithDepth=createDepthPass(renderer)
 // MSAA is decided by the quality ladder (src/quality.js); retina buffers run without it.
 const frame=new T.WebGLRenderTarget(1,1,{samples:0})
 frame.depthTexture=new T.DepthTexture(1,1,depthType(renderer)) // reverse-z.js: float, 1 near to 0 far
 const lights=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
 const haze=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
 const cam=new T.Camera()
 const uniforms={eye:{value:new T.Matrix4()},project:{value:new T.Matrix4()},unproject:{value:new T.Matrix4()},depthView:{value:frame.depthTexture},clipRange:{value:new T.Vector2()},frame:{value:frame.texture},lights:{value:lights.texture},
                 settled:{value:null},steady:{value:0},crisp:{value:0}, // temporal.js: the settled contact darkening
                 haze:{value:haze.texture},pixel:{value:new T.Vector2()},
                 airLens:{value:new T.Vector2()},airTime:{value:0}} // air.js: dive pressure (vignette) and the dance of colour at extreme dive speed
 Object.assign(uniforms,rainU) // r6-rain
 const plane=new T.PlaneGeometry(2,2)
 function pass(source,extra={}){
  return new T.Mesh(plane,new T.ShaderMaterial({uniforms:{...uniforms,...extra},depthTest:false,depthWrite:false,
   vertexShader:`varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
   fragmentShader:`
    varying vec2 st;
    uniform sampler2D frame,lights,haze;
    uniform vec2 pixel;
    float luma(vec3 c){return dot(c,vec3(.25,.62,.13));}
   `+source}))
 }
 const highlight=pass(`
 void main(){
   vec3 l=vec3(0.);
   for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
     vec3 c=texture2D(frame,st+vec2(float(i),float(j))*1.5*pixel).rgb;
     l+=max(c-vec3(.45,.33,.25),0.)*smoothstep(.3,.8,luma(c));
   }
   gl_FragColor=vec4(l/9.,1.);
 }`)
 const scatter=pass(`
 void main(){
   vec3 sum=vec3(0.);
   for(int i=0;i<24;i++){
     float a=float(i)*2.39996;
     sum+=texture2D(lights,st+vec2(cos(a),sin(a))*(1.+float(i)*2.2)*pixel).rgb;
   }
   gl_FragColor=vec4(sum/24.,1.);
 }`)
 const finish=pass(rainGLSL+`
 uniform sampler2D settled;uniform float steady,crisp;
 // Averaged over many offsets an edge is a little softer than one crisp sample. Give back that much
 // local contrast, never beyond what the neighbours already hold, so no line gains a halo.
 vec3 scene(){
   vec3 c=texture2D(frame,st).rgb;
   if(steady<.5||crisp<=0.)return c;
   vec3 a=texture2D(frame,st+vec2(pixel.x,0.)).rgb,b=texture2D(frame,st-vec2(pixel.x,0.)).rgb,
    d=texture2D(frame,st+vec2(0.,pixel.y)).rgb,e=texture2D(frame,st-vec2(0.,pixel.y)).rgb;
   vec3 lo=min(c,min(min(a,b),min(d,e))),hi=max(c,max(max(a,b),max(d,e)));
   return clamp(c+(c-.25*(a+b+d+e))*crisp,mix(c,lo,.8),mix(c,hi,.8));
 }
 uniform highp sampler2D depthView;
 uniform vec2 clipRange;
 uniform mat4 eye,project,unproject;
 float rangeAt(vec2 p){
   float z=texture2D(depthView,p).r;
   return clipRange.x/mix(${depthSpan(renderer,'clipRange')},z);
 }
 ${contactGLSL}
 // The lane already carries broad pools of light from off-camera lamps.
 // Recover sharp fragments of visible signs and silhouettes by intersecting
 // their reflected rays with the actual depth buffer. The ripples stay on stone.
 float grain(vec2 v){
   vec3 a=fract(v.xyx*vec3(.1031,.1030,.0973));
   a+=dot(a,a.yzx+33.33);
   return fract((a.x+a.y)*a.z);
 }
 float ripple(vec2 p){
   vec2 f=fract(p),i=floor(p);
   f=f*f*(3.-2.*f);
   return mix(mix(grain(i),grain(i+vec2(1,0)),f.x),
              mix(grain(i+vec2(0,1)),grain(i+1.),f.x),f.y);
 }
 // ── r6-rain: wet ground ───────────────────────────────────────────────────────────────────
 // Rain falls only where the rain map (src/rain.js) says the sky is open: a pixel is "open" when
 // it is the top surface at its spot (within a few cm of the map) and the slanted rain reaches it.
 // Open ground gets ring ripples (analytic, two staggered cells per pixel, no texture), puddle
 // patches with a sharp mirror, and wet stone with a broken sheen. Sheltered ground (under bridges,
 // decks, awnings, beside walls on the lee side) stays dry: no mirror, no rings.
 // Seam for a later baked exposure: multiply 'open' below by it.
 uniform float rainTime;
 vec4 rainRings(vec2 q,float t){
   vec2 g=vec2(0.);float glint=0.;
   for(int l=0;l<3;l++){
     float sc=l==0?.62:l==1?.47:.83;
     vec2 qq=q/sc+vec2(float(l)*.37,float(l)*.71);
     vec2 id=floor(qq),f=fract(qq)-.5;
     vec3 h=fract(sin(vec3(dot(id,vec2(127.1,311.7)),dot(id,vec2(269.5,183.3)),dot(id,vec2(419.2,371.9)))+float(l)*13.1)*43758.5453);
     float period=.55+.6*h.z;
     float ph=fract(t/period+h.z*7.31);
     vec2 d=f-(h.xy-.5)*.34;
     float r=length(d);
     float x=(r-.05-ph*.4)/.045;
     float amp=(1.-ph)*(1.-ph)*exp(-x*x);
     float wave=sin(x*2.6)*amp;
     g+=d/max(r,1e-3)*wave;
     glint+=amp*smoothstep(.3,1.,-x+.6)*(1.-ph);
   }
   return vec4(g,glint,0.);
 }
 vec3 puddles(vec3 paint){
   float z=rangeAt(st);
   if(z>95.)return paint;
   vec3 ray=(unproject*vec4(st*2.-1.,1.,1.)).xyz;
   vec3 local=ray*(z/-ray.z),p=(eye*vec4(local,1.)).xyz;
   bool street=eye[3].y<=-277.&&p.y<=-324.27&&p.y>=-325.45;
   float top=rainTop(p.xz);
   float onTop=1.-smoothstep(.1,.35,abs(p.y-top));
   // away from the floor, only top surfaces near the eye (roofs, decks, the podium, courts)
   if(!street&&(onTop<=0.||z>60.))return paint;
   // two slants average to a soft rain-shadow edge instead of a ruled line
   float open=onTop>0.?onTop*.5*(rainReach3(vec3(p.x,top+.02,p.z),rainLean.xy*.55)+rainReach3(vec3(p.x,top+.02,p.z),rainLean.xy*1.5)):0.;
   open*=rainLean.z;
   if(!street&&open<=0.)return paint;
   vec2 q=p.xz;
   float rain=ripple(q*vec2(4.,25.))-.5;
   float wet=smoothstep(.22,.72,ripple(q*vec2(.87,1.5))+.23*rain);
   // standing water in the hollows, only where it rains
   float pool=open*smoothstep(.6,.74,ripple(q*.31+3.7)*.75+ripple(q*1.3)*.25);
   vec2 fw=fwidth(q);float foot=max(fw.x,fw.y);
   vec4 rr=rainRings(q,rainTime)*open*(1.-smoothstep(.015,.05,foot));
   float rk=.012+.022*pool; // ring slope: small, the reflection does the showing
   vec3 normal=vec3(.012*rain*(1.-pool)+rk*rr.x,1.,(.035*rain+.012*(ripple(q*3.)-.5))*(1.-pool)+rk*rr.y);
   float dry=mix(.12,1.,open); // sheltered ground keeps a faint damp sheen only
   float sheen=rr.z*(.05+.1*pool);
   vec3 dir=reflect(normalize(p-eye[3].xyz),normalize(normal));
   if(dir.y<.02)return paint*(1.-.18*pool)+sheen;
   vec3 path=transpose(mat3(eye))*dir;
   vec2 uv;
   float prev=0.;
   for(int i=1;i<=16;i++){
     float t=float(i)*(.11+.145*float(i));
     vec3 test=local+t*path;
     vec4 clip=project*vec4(test,1.);
     if(clip.w<=0.)break;
     uv=.5+.5*clip.xy/clip.w;
     vec2 edge=min(uv,1.-uv);
     if(min(edge.x,edge.y)<0.)break;
     float gap=-test.z-rangeAt(uv);
     if(gap>0. && t*dir.y>(street?-324.-p.y:.9)){
       if(gap>1.5+t-prev)break;
       float lo=prev,hi=t;
       for(int j=0;j<5;j++){
         vec4 m=project*vec4(local+path*((lo+hi)*.5),1.);
         uv=.5+.5*m.xy/m.w;
         if(m.w>rangeAt(uv))hi=(lo+hi)*.5;else lo=(lo+hi)*.5;
       }
       // Sample the hit side of the final interval, never the last test
       // (which can be sky). Fade false hits across depth discontinuities.
       vec4 hit=project*vec4(local+hi*path,1.);
       uv=.5+.5*hit.xy/hit.w;
       edge=min(uv,1.-uv);
       float error=max(0.,hit.w-rangeAt(uv));
       float confidence=1.-smoothstep(.24,.95,error);
       vec3 image=texture2D(frame,uv).rgb;
       float mask=confidence*smoothstep(0.,.1,min(edge.x,edge.y))*(1.-smoothstep(49.,95.,z));
       float fresnel=1.-dir.y;
       float k=mask*mix(.14+.56*wet,.9,pool)*(.3+.7*fresnel)*dry;
       return mix(paint*(1.-.18*pool),image*vec3(.95,.95,1.),k)+sheen*(1.+3.*luma(image));
     }
     prev=t;
   }
   return paint*(1.-.18*pool)+sheen;
 }
 // ── end r6-rain ──────────────────────────────────────────────────────────────────────────────
 // air.js: at dive speed the colours blur and dance: they run outward from the way ahead, split
 // from red to blue, the city lights smear toward the centre of the dive, and hue and saturation
 // breathe slowly. k grows with the metres fallen, 0 to about 2.4. The blur fades to nothing at the
 // middle of the frame, and past k = 1 only the edges take more, so where he is going stays clear.
 uniform vec2 airLens;
 uniform float airTime;
 vec3 airDance(vec3 c,float k){
   vec2 d=st-.5;float e=dot(d,d);
   vec2 o=d*e*k*.048;
   vec3 run=vec3(0.),sum=vec3(0.);
   for(int i=0;i<7;i++){
     float s=float(i)/3.-1.;
     vec3 w=vec3(max(0.,.3+s),1.-.8*abs(s),max(0.,.3-s)); // red runs out, blue runs in
     run+=texture2D(frame,st+o*s*1.3).rgb*w;sum+=w;
   }
   c=mix(c,run/sum,vec3(.85)*smoothstep(0.,.03,e*min(k,1.)));
   k=mix(min(k,1.),k,smoothstep(.03,.22,e));
   vec3 smear=vec3(0.);
   for(int i=1;i<=4;i++)smear+=texture2D(lights,st-d*float(i)*.035*k).rgb;
   c+=smear*(.22*k);
   float l=luma(c),ph=airTime*1.9+d.x*3.1-d.y*2.3;
   c=mix(vec3(l),c,1.+.16*k*sin(airTime*1.3+e*6.));
   float a=.07*k*sin(ph);vec3 kk=vec3(.57735);float ca=cos(a);
   return c*ca+cross(kk,c)*sin(a)+kk*dot(kk,c)*(1.-ca);
 }
 void main(){
   vec3 c=puddles(scene());
   if(airLens.y>.002)c=airDance(c,airLens.y);
   float occlusion=(steady>.5?.47*texture2D(settled,st).r:min(.47,contact()*.19))*(1.-smoothstep(.24,.65,luma(c)));
   c*=1.-occlusion*vec3(1.,.93,.84);
   vec3 bloom=vec3(0.);
   for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)
     bloom+=texture2D(lights,st+vec2(float(i),float(j))*5.*pixel).rgb;
   vec3 glow=bloom*(.49/9.)+texture2D(haze,st).rgb*.51;
   c+=glow*(1.-.55*min(c,1.));
   float l=luma(c);
   c=max(mix(vec3(l),c,1.1+.25*(1.-smoothstep(0.,.2,l))),0.);
   c*=mix(vec3(.84,1.,1.1),vec3(1.12,1.02,.93),smoothstep(.1,.65,l));
   float tone=luma(c);
   float shade=1.-smoothstep(.025,.22,tone);
   float cool=smoothstep(-.04,.07,c.b-c.r);
   vec3 ink=mix(vec3(1.29,.64,.71),vec3(.43,.75,1.44),cool);
   c=mix(c,tone*ink,.29*shade);
   c=c*c/(c+.018);
   float mx=max(c.r,max(c.g,c.b));
   float sh=mx<.76?mx:.76+.24*(1.-exp(-(mx-.76)*4.2));
   c*=sh/max(mx,1e-4);
   c=mix(c,vec3(1.,.94,.82)*sh,.4*smoothstep(.9,1.,sh));
   if(airLens.x>.002)c*=1.-.32*airLens.x*smoothstep(.18,.75,length((st-.5)*vec2(1.3,1.)));
   gl_FragColor=vec4(c+vec3(.005,.007,.014),1.);
 }`)
 const temporal=createTemporal(renderer,{frame,uniforms,contactGLSL,pass}),STILL=[0,0]
 return {
  frame,
  temporal, // film.temporal.enabled is the A/B switch

  air:{lens:uniforms.airLens,time:uniforms.airTime}, // air.js
  depth:renderWithDepth, // far-field: its cutByDepth switch is the A/B for the colour-pass twins
  resize(w,h,samples=0){
   if(frame.samples!==samples){frame.samples=samples;frame.dispose()}
   frame.setSize(w,h)
   lights.setSize(Math.ceil(w/4),Math.ceil(h/4))
   haze.setSize(Math.ceil(w/16),Math.ceil(h/16))
   uniforms.pixel.value.set(1/w,1/h)
   temporal.resize(w,h)
  },
  render(scene,camera,useDepth=true){
   reverseCamera(renderer,camera) // before the jitter: three would re-project it mid-draw
   camera.updateMatrixWorld() // r6-rain: this frame's pose (it was a frame stale; the wet ground needs exact world positions)
   uniforms.eye.value.copy(camera.matrixWorld)
   uniforms.clipRange.value.set(camera.near,camera.far)
   // temporal.js: only the draw sees the jitter. The matrices the lens keeps are the jittered ones,
   // because they are read together with the depth that this draw writes.
   const on=temporal.enabled,at=on?temporal.offset():STILL
   const draw=()=>{
    uniforms.project.value.copy(camera.projectionMatrix)
    uniforms.unproject.value.copy(camera.projectionMatrixInverse)
    renderer.setRenderTarget(frame)
    if(useDepth)renderWithDepth(scene,camera)
    else renderer.render(scene,camera) // single-pass reference for visual checks
   }
   if(on)jittered(camera,at[0],at[1],frame.width,frame.height,draw)
   else draw()
   uniforms.frame.value=frame.texture;uniforms.steady.value=on?1:0;uniforms.crisp.value=temporal.tune.w
   if(on){
    const out=temporal.apply(scene,camera,at,mesh=>renderer.render(mesh,cam))
    uniforms.frame.value=out.textures[0];uniforms.settled.value=out.textures[1]
   }
   renderer.setRenderTarget(lights);renderer.render(highlight,cam)
   renderer.setRenderTarget(haze);renderer.render(scatter,cam)
   renderer.setRenderTarget(null);renderer.render(finish,cam)
  },
  // A fixed view, drawn until the jitter has settled. Same pose and clock, same picture.
  settle(scene,camera,frames=48){
   temporal.reset()
   for(let i=0;i<(temporal.enabled?frames:1);i++)this.render(scene,camera)
  }
 }
}
