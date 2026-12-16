import * as T from 'three'

// Only radiance and colour grading belong here. A uniformly lit frame must
// stay uniform. All brush placement happens before the scene is projected.
export function lens(renderer){
 // MSAA is decided by the quality ladder (src/quality.js); retina buffers run without it.
 const frame=new T.WebGLRenderTarget(1,1,{samples:0})
 frame.depthTexture=new T.DepthTexture(1,1,T.UnsignedIntType)
 const lights=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
 const haze=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
 const cam=new T.Camera()
 const uniforms={eye:{value:new T.Matrix4()},project:{value:new T.Matrix4()},unproject:{value:new T.Matrix4()},depthView:{value:frame.depthTexture},clipRange:{value:new T.Vector2()},frame:{value:frame.texture},lights:{value:lights.texture},
                 haze:{value:haze.texture},pixel:{value:new T.Vector2()}}
 const plane=new T.PlaneGeometry(2,2)
 function pass(source){
  return new T.Mesh(plane,new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,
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
 const finish=pass(`
 uniform highp sampler2D depthView;
 uniform vec2 clipRange;
 uniform mat4 eye,project,unproject;
 float rangeAt(vec2 p){
   float z=texture2D(depthView,p).r;
   return clipRange.x/mix(1.,clipRange.x/clipRange.y,z);
 }
 // Opposite samples cancel on flat sloped surfaces. Darken only inside
 // shallow folds where the depth changes close to the receiver.
 float horizon(vec2 offset,float z,float radius){
   vec2 dz=(z-vec2(rangeAt(st+offset),rangeAt(st-offset)))/radius;
   vec2 sides=dz*inversesqrt(1.+dz*dz);
   float pair=sides.x+sides.y;
   return max(0.,pair-.08)*(1.-smoothstep(1.6,5.,max(abs(dz.x),abs(dz.y))));
 }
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
 vec3 puddles(vec3 paint){
   if(eye[3].y>-277.)return paint;
   float z=rangeAt(st);
   vec3 ray=(unproject*vec4(st*2.-1.,1.,1.)).xyz;
   vec3 local=ray*(z/-ray.z),p=(eye*vec4(local,1.)).xyz;
   if(p.y> -324.27 || p.y< -325.45 || z>95.)return paint;
   vec2 q=p.xz;
   float rain=ripple(q*vec2(4.,25.))-.5;
   float wet=smoothstep(.22,.72,ripple(q*vec2(.87,1.5))+.23*rain);
   vec3 normal=vec3(.012*rain,1.,.035*rain+.012*(ripple(q*3.)-.5));
   vec3 dir=reflect(normalize(p-eye[3].xyz),normalize(normal));
   if(dir.y<.02)return paint;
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
     if(gap>0. && p.y+t*dir.y> -324.){
       if(gap>1.5+t-prev)break;
       float lo=prev,hi=t;
       for(int j=0;j<3;j++){
         vec4 m=project*vec4(local+path*((lo+hi)*.5),1.);
         uv=.5+.5*m.xy/m.w;
         if(m.w>rangeAt(uv))hi=(lo+hi)*.5;else lo=(lo+hi)*.5;
       }
       vec3 image=texture2D(frame,uv).rgb;
       float mask=smoothstep(0.,.1,min(edge.x,edge.y))*(1.-smoothstep(49.,95.,z));
       float fresnel=1.-dir.y;
       return mix(paint,image*vec3(.95,.95,1.),mask*(.14+.56*wet)*(.3+.7*fresnel));
     }
     prev=t;
   }
   return paint;
 }
 float contact(){
   float z=rangeAt(st);
   if(z>410.)return 0.;
   vec2 r=pixel*clamp(2.25*540./z,2.,10.);
   float d=max(.004,r.y*z*1.18);
   return (horizon(vec2(r.x,0.),z,d)+horizon(vec2(0.,r.y),z,d)
     +horizon(r*.32,z,d*.45)+horizon(r*vec2(-.32,.32),z,d*.45))*(1.-smoothstep(180.,410.,z));
 }
 void main(){
   vec3 c=puddles(texture2D(frame,st).rgb);
   float occlusion=min(.55,contact()*.21)*(1.-smoothstep(.24,.65,luma(c)));
   c*=1.-occlusion*vec3(1.,.93,.84);
   vec3 bloom=vec3(0.);
   for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)
     bloom+=texture2D(lights,st+vec2(float(i),float(j))*5.*pixel).rgb;
   vec3 glow=bloom*(.48/9.)+texture2D(haze,st).rgb*.62;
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
   gl_FragColor=vec4(c+vec3(.005,.007,.014),1.);
 }`)
 return {
  frame,
  resize(w,h,samples=0){
   if(frame.samples!==samples){frame.samples=samples;frame.dispose()}
   frame.setSize(w,h)
   lights.setSize(Math.ceil(w/4),Math.ceil(h/4))
   haze.setSize(Math.ceil(w/16),Math.ceil(h/16))
   uniforms.pixel.value.set(1/w,1/h)
  },
  render(scene,camera){
   uniforms.eye.value.copy(camera.matrixWorld)
   uniforms.project.value.copy(camera.projectionMatrix)
   uniforms.unproject.value.copy(camera.projectionMatrixInverse)
   uniforms.clipRange.value.set(camera.near,camera.far)
   renderer.setRenderTarget(frame);renderer.render(scene,camera)
   renderer.setRenderTarget(lights);renderer.render(highlight,cam)
   renderer.setRenderTarget(haze);renderer.render(scatter,cam)
   renderer.setRenderTarget(null);renderer.render(finish,cam)
  }
 }
}
