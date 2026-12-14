import * as T from 'three'
import {noise} from './paint.js'
const vertexShader=`varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`
function pass(uniforms,source){
 return new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms,vertexShader,fragmentShader:
  noise+'varying vec2 st;uniform sampler2D frame;uniform vec2 pixel;'+source}))
}
export function lens(renderer,u){
 const frame=new T.WebGLRenderTarget(1,1,{samples:2})
 const lights=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
 const haze=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
 const cam=new T.Camera()
 const uniforms={...u,frame:{value:frame.texture},lights:{value:lights.texture},haze:{value:haze.texture},
                 pixel:{value:new T.Vector2()}}
 const highlight=pass(uniforms,`
 void main(){
   vec3 l=vec3(0.);
   for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
     vec3 c=texture2D(frame,st+vec2(float(i),float(j))*1.33*pixel).rgb;
     l+=max(c-vec3(.41,.29,.22),0.)*smoothstep(.29,.74,dot(c,vec3(.35,.5,.15)));
   }
   gl_FragColor=vec4(l/9.,1.);
 }`)
 const scatter=pass(uniforms,`
 uniform sampler2D lights;
 void main(){
   vec3 sum=vec3(0.);
   for(int i=0;i<24;i++){
     float a=float(i)*2.39996;
     sum+=texture2D(lights,st+vec2(cos(a),sin(a))*(1.+float(i)*2.2)*pixel).rgb;
   }
   gl_FragColor=vec4(sum/24.,1.);
 }`)
 // The projection is left strictly rectilinear: the frame is sampled where it
 // was rendered. The painting happens along the picture's own edges instead.
 const finish=pass(uniforms,`
 uniform sampler2D lights,haze;
 float luma(vec3 c){return dot(c,vec3(.25,.62,.13));}
 void main(){
   vec2 uv=st, p=st*2.-1.;
   float rad=dot(p,p);
   vec2 tex=gl_FragCoord.xy;
   float k=clamp(.0011/pixel.y,.75,2.5); // brush size follows the sheet, not the pixel grid
   float tooth=texture2D(paper,tex/256.).g-.5;
   float tooth2=n(tex*.48)-.5;
   vec3 c0=texture2D(frame,uv).rgb;
   float l0=luma(c0);
   // Which way does the form run here? Strokes follow contours; on open
   // passages they fall back to the slant of the painter's hand.
   vec2 e=pixel*1.5*k;
   vec2 g=vec2(luma(texture2D(frame,uv+vec2(e.x,0.)).rgb)-luma(texture2D(frame,uv-vec2(e.x,0.)).rgb),
               luma(texture2D(frame,uv+vec2(0.,e.y)).rgb)-luma(texture2D(frame,uv-vec2(0.,e.y)).rgb));
   float gm=length(g);
   float ang=1.05+1.3*(n(tex*.011/k)-.5);
   vec2 hand=vec2(cos(ang),sin(ang));
   vec2 t=vec2(-g.y,g.x)/max(gm,1e-4);
   t*=dot(t,hand)<0.?-1.:1.;
   t=normalize(mix(hand,t,smoothstep(.012,.06,gm)));
   float len=k*(.55+1.3*n(tex*.07/k));
   // Lost and found: in scattered passages of shadow the brush is wetter and
   // dark edges melt into one another. Lit shapes are never touched.
   float lost=smoothstep(.5,.7,gsn(tex*.0058/k+5.))*(1.-smoothstep(.08,.28,l0));
   len*=1.+1.7*lost;
   float keen=mix(14.,4.5,lost);
   vec3 acc=c0; float wsum=1.;
   for(int i=1;i<=3;i++){
     vec2 o=t*pixel*float(i)*1.9*len;
     vec3 a=texture2D(frame,uv+o).rgb, b=texture2D(frame,uv-o).rgb;
     // A loaded brush carries one colour: unlike neighbours are left alone,
     // so pin lights, window bars and gilt lines keep their drawn edge.
     float wa=exp(-keen*dot(abs(a-c0),vec3(1.))), wb=exp(-keen*dot(abs(b-c0),vec3(1.)));
     acc+=a*wa+b*wb; wsum+=wa+wb;
   }
   vec3 c=mix(acc/wsum,c0,smoothstep(.5,.8,l0));
   vec3 bloom=vec3(0.);
   for(int i=0;i<10;i++){
     float a=float(i)*2.39996;
     vec2 d=vec2(cos(a),sin(a))*(1.+float(i)*1.17)*pixel;
     bloom+=texture2D(lights,uv+d).rgb;
   }
   float l=luma(c);
   c=mix(vec3(l),c,1.14);
   c*=mix(vec3(.8,1.02,1.07),vec3(1.15,1.03,.95),smoothstep(.12,.68,l));
   // Dry-brush drag of pigment over the dark sheet, fixed to the paper.
   vec2 bt=vec2(.5*tex.x+.866*tex.y,-.866*tex.x+.5*tex.y)/k;
   float drag=.6*n(bt*vec2(.035,.4))+.4*n(bt*vec2(.09,1.1)+19.)-.5;
   c*=1.+.11*drag*(1.-smoothstep(.45,.8,l));
   // Broad pools where the wash settled warmer or cooler on the sheet.
   float pool=gsn(tex*.0041/k+11.)-.5;
   c*=mix(vec3(.94,1.,1.07),vec3(1.07,1.,.93),clamp(.5+1.5*pool,0.,1.));
   c=max(c-.012,vec3(0.));
   c+=bloom*.077+texture2D(haze,uv).rgb*.86;
   c*=1.-.172*rad;
   // Shoulder rolls off the brightest bulbs before display clipping.
   c=min(c,.78)+.22*(1.-exp(-max(c-.78,0.)*4.55));
   c+=vec3(.008,.012,.022);
   c+=.014*tooth+.011*tooth2+.012*(n(tex*vec2(.19,.25))-.5);
   gl_FragColor=vec4(c,1.);
 }`)
 return {
  resize(w,h){
   frame.setSize(w,h);lights.setSize(Math.ceil(w/4),Math.ceil(h/4))
   haze.setSize(Math.ceil(w/16),Math.ceil(h/16))
   uniforms.pixel.value.set(1/w,1/h)
  },
  render(scene,camera){
   renderer.setRenderTarget(frame);renderer.render(scene,camera)
   renderer.setRenderTarget(lights);renderer.render(highlight,cam)
   renderer.setRenderTarget(haze);renderer.render(scatter,cam)
   renderer.setRenderTarget(null);renderer.render(finish,cam)
  }
 }
}
