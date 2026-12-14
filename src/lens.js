import * as T from 'three'
import {noise} from './paint.js'
const vertexShader=`varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`
// Shared by every pass. Brush sizes are measured in sheet units (k), so the
// marks keep their scale on any display; nothing here moves with time.
const common=`
 varying vec2 st;
 uniform sampler2D frame,flow,canvas,lights,haze;
 uniform vec2 pixel;
 float luma(vec3 c){return dot(c,vec3(.25,.62,.13));}
 float sheet(){return clamp(.0011/pixel.y,.75,2.5);}
`
// Only passes that never draw into the flow target read it.
const brush=`
 // The slant of the painter's hand, used wherever the picture has no grain.
 vec2 hand(vec2 tex,float k){float a=1.1+1.3*(gsn(tex*.0035/k)-.5);return vec2(cos(a),sin(a));}
 // Scattered wet passages of shadow, where dark edges melt together.
 float wet(vec2 tex,float k,float l){return smoothstep(.45,.72,gsn(tex*.0055/k+5.))*(1.-smoothstep(.05,.3,l));}
 // Brush direction runs along the form; where the form is vague the stroke
 // carries on the way it was already travelling. z = how sure the form is.
 vec3 orient(vec2 uv,vec2 prev){
  vec4 f=texture2D(flow,uv);
  #ifdef PACK_FLOW
  f.xyz=(f.xyz-vec3(0.,0.,.50196078))*.05;
  #endif
  float tr=f.x+f.y,d=sqrt((f.x-f.y)*(f.x-f.y)+4.*f.z*f.z);
  float a=.5*atan(2.*f.z,f.x-f.y+1e-7);
  vec2 t=vec2(-sin(a),cos(a));
  float coh=smoothstep(.0002,.003,tr)*smoothstep(.15,.5,d/(tr+1e-6));
  t*=dot(t,prev)<0.?-1.:1.;
  return vec3(normalize(mix(prev,t,coh)+1e-5*t),coh);
 }
`
function pass(uniforms,source,strokes=false){
 return new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms,vertexShader,
  fragmentShader:noise+common+(strokes?brush:'')+source}))
}
export function lens(renderer,u){
 const target=o=>new T.WebGLRenderTarget(1,1,{depthBuffer:false,...o})
 const frame=new T.WebGLRenderTarget(1,1,{samples:2})
 const half=renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float')
 const flow=target({type:half?T.HalfFloatType:T.UnsignedByteType}),canvas=target(),lights=target(),haze=target()
 const cam=new T.Camera()
 const uniforms={...u,frame:{value:frame.texture},flow:{value:flow.texture},canvas:{value:canvas.texture},
                 lights:{value:lights.texture},haze:{value:haze.texture},pixel:{value:new T.Vector2()}}
 // Quarter res: the grain of the picture (structure tensor of perceptual
 // value) and the mean value of the neighbourhood, for grouping masses.
 const form=pass(uniforms,`
 void main(){
   float L[25];
   float m=0.;
   for(int j=0;j<5;j++)for(int i=0;i<5;i++){
     float v=sqrt(luma(texture2D(frame,st+vec2(float(i-2),float(j-2))*2.*pixel).rgb));
     L[j*5+i]=v;m+=v;
   }
   vec3 J=vec3(0.);
   for(int j=1;j<4;j++)for(int i=1;i<4;i++){
     float gx=L[j*5+i+1]-L[j*5+i-1],gy=L[j*5+i+5]-L[j*5+i-5];
     J+=(i==2&&j==2?2.:1.)*vec3(gx*gx,gy*gy,gx*gy);
   }
   #ifdef PACK_FLOW
   gl_FragColor=vec4(J.xy*2.,.50196078+J.z*2.,m/25.);
   #else
   gl_FragColor=vec4(J/10.,m/25.);
   #endif
 }`)
 // The gradient product can be negative. Pack it around an exact zero
 // on hardware that can render only to unsigned colour textures.
 if(!half)form.material.defines.PACK_FLOW=1
 const highlight=pass(uniforms,`
 void main(){
   vec3 l=vec3(0.);
   for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
     vec3 c=texture2D(frame,st+vec2(float(i),float(j))*1.5*pixel).rgb;
     l+=max(c-vec3(.45,.33,.25),0.)*smoothstep(.3,.8,luma(c));
   }
   gl_FragColor=vec4(l/9.,1.);
 }`)
 const scatter=pass(uniforms,`
 void main(){
   vec3 sum=vec3(0.);
   for(int i=0;i<24;i++){
     float a=float(i)*2.39996;
     sum+=texture2D(lights,st+vec2(cos(a),sin(a))*(1.+float(i)*2.2)*pixel).rgb;
   }
   gl_FragColor=vec4(sum/24.,1.);
 }`)
 // Half res: one loaded brush per point, dragged along the form both ways.
 // It only picks up paint like its own (pin lights and bars stay out), and
 // the bristle grain it leaves is integrated along the same path (alpha).
 const paint=pass(uniforms,`
 void main(){
   float k=sheet();
   vec2 tex=gl_FragCoord.xy*2.;
   vec3 c0=texture2D(frame,st).rgb;
   float l0=luma(c0),lost=wet(tex,k,l0);
   vec2 t0=orient(st,hand(tex,k)).xy;
   float keen=mix(10.,3.5,lost),h=1.5*k*(1.+.7*lost);
   vec3 acc=c0;
   float ws=1.,s=n(tex*.3/k),ss=1.;
   for(int side=0;side<2;side++){
     vec2 t=side==0?t0:-t0,p=st,q=tex;
     for(int i=1;i<8;i++){
       t=orient(p,t).xy;
       p+=t*pixel*h;q+=t*h;
       vec3 a=texture2D(frame,p).rgb;
       float w=exp(-keen*dot(abs(a-c0),vec3(1.)))*(1.-float(i)*.115);
       acc+=a*w;ws+=w;
       s+=n(q*.3/k)*w;ss+=w;
     }
   }
   vec3 c=acc/ws;
   // Passages close in value to their surroundings settle into one quiet mass.
   vec4 f=texture2D(flow,st);
   float L=luma(c),M=f.a*f.a;
   float pull=.4*exp(-7.*abs(sqrt(L)-f.a))*(1.-smoothstep(.3,.65,L));
   c*=mix(1.,clamp((M+.003)/(L+.003),.6,1.6),pull);
   gl_FragColor=vec4(c,clamp(.5+4.*(s/ss-.5),0.,1.));
 }`,true)
 const finish=pass(uniforms,`
 void main(){
   float k=sheet();
   vec2 tex=gl_FragCoord.xy,uv=st,p=st*2.-1.;
   vec2 paperP=tex/k;
   vec2 fibre=texture2D(paper,(paperP*.077+7.)/256.).gb-.5;
   vec2 tooth=texture2D(paper,(paperP*.45+13.)/256.).gb-.5;
   uv+=pixel*k*(fibre*1.62+tooth*.88);
   vec3 c0=texture2D(frame,uv).rgb;
   vec4 P=texture2D(canvas,uv);
   vec3 o=orient(uv,hand(tex,k));
   vec2 t=o.xy,nr=vec2(-t.y,t.x);
   float l0=luma(c0),lp=luma(P.rgb),lost=wet(tex,k,l0);
   float stroke=P.a*2.-1.;
   // Across the form: the paint on either side of this point.
   vec2 r=nr*pixel*3.4*k;
   vec3 A=texture2D(canvas,uv+r).rgb,B=texture2D(canvas,uv-r).rgb;
   vec3 Ah=texture2D(canvas,uv+.5*r).rgb,Bh=texture2D(canvas,uv-.5*r).rgb;
   float la=luma(A),lb=luma(B);
   // Only shadow and half-light edges are worked; lit shapes keep their drawing.
   float edge=smoothstep(.025,.1,abs(la-lb))*(1.-.84*smoothstep(.32,.72,max(la,lb)));
   vec3 AB=A-B;
   float ab=max(dot(AB,AB),1e-5);
   float at=(clamp(dot(Ah-B,AB)/ab,0.,1.)+clamp(dot(P.rgb-B,AB)/ab,0.,1.)+clamp(dot(Bh-B,AB)/ab,0.,1.))*(2./3.)-1.;
   // Found edges are dragged: dry bristles pull one value over the other and
   // run out unevenly along the edge. Lost edges melt in the wet passages.
   float brk=.55*stroke+.45*(2.*gsn(tex*.07/k+3.)-1.);
   vec3 dry=mix(B,A,smoothstep(-.18,.18,at+.6*brk));
   vec3 melt=.2*(A+B+Ah+Bh+P.rgb);
   vec3 base=mix(P.rgb,mix(dry,melt,lost),edge);
   // Small differences are painted out; strong ones (glints, windows, bars,
   // rain) survive, and always where they are bright.
   vec3 D=c0-P.rgb;
   float dm=max(max(abs(D.r),abs(D.g)),abs(D.b)),thr=mix(.04,.12,lost);
   float keep=mix(.18,1.,smoothstep(.5*thr,thr,dm))*(1.-.7*edge);
   keep=max(keep,smoothstep(.12,.3,dm)*smoothstep(.3,.6,max(l0,lp)));
   vec3 c=base+D*keep;
   // Set down a few wider, broken marks; drag the colour of the edge
   // down the length of the brush hairs before the tip lifts off.
   vec2 along=t*pixel*k*(2.6+2.4*abs(stroke));
   vec3 tip=texture2D(canvas,uv+along).rgb;
   vec3 heel=texture2D(canvas,uv-along*1.25).rgb;
   vec3 loaded=mix(tip,heel,smoothstep(-.25,.22,brk));
   float weight=smoothstep(.18,.57,abs(stroke)+.28*lost);
   float hold=1.-smoothstep(.085,.31,abs(luma(loaded)-lp));
   c=mix(c,loaded,.46*weight*hold*(1.-.6*keep));
   // Body of the paint: bristle ridges in the half-tones, strongest where the
   // form is sure, in patches rather than everywhere. Black sheet stays black.
   float l=luma(c);
   // Keep the broad blue washes in the depths quiet between lit windows.
   float mist=smoothstep(.04,.19,c.b-c.r)*(1.-smoothstep(.35,.7,l));
   float zone=mix(.35,1.,smoothstep(.35,.7,gsn(tex*.011/k+21.)));
   zone*=1.-mist*(.68-.36*o.z);
   float body=smoothstep(.012,.1,l)*(1.-.55*smoothstep(.45,.85,l));
   c*=1.+.23*body*zone*(.5+.5*o.z)*stroke;
   // Dry brush where light falls away into shadow: the sheet shows in the troughs.
   float ramp=smoothstep(.02,.07,l)*(1.-smoothstep(.15,.32,l))*zone;
   c*=1.-.255*ramp*(1.-smoothstep(-.8,-.2,stroke));
   // Butter: lit paint sits thick and warm on the ridges.
   c+=smoothstep(.35,.8,l)*max(stroke,0.)*vec3(.035,.022,.006);
   // Glow is swept along the form, not stamped round.
   vec3 bloom=vec3(0.);
   for(int i=0;i<8;i++){
     float a=float(i)*2.39996,rr=(1.5+float(i)*1.6)*k;
     bloom+=texture2D(lights,uv+(t*cos(a)*(1.+1.4*o.z)+nr*sin(a)*(1.-.45*o.z))*rr*pixel).rgb;
   }
   vec3 glow=bloom*.06+texture2D(haze,uv).rgb*.62;
   c+=glow*(1.-.55*min(c,1.));
   // Rich, coloured darks (cool) against warm light; washes settle in pools.
   l=luma(c);
   c=max(mix(vec3(l),c,1.1+.25*(1.-smoothstep(0.,.2,l))),0.);
   c*=mix(vec3(.84,1.,1.1),vec3(1.12,1.02,.93),smoothstep(.1,.65,l));
   float pool=gsn(tex*.0041/k+11.)-.5;
   c*=mix(vec3(.95,1.,1.06),vec3(1.06,1.,.94),clamp(.5+1.4*pool,0.,1.));
   // Mix adjacent values into bands of ink, lake blue and warm sienna.
   float tone=luma(c);
   float density=gsn(tex*vec2(.009,.0027)/k+21.);
   float poolEdge=gsn(tex*vec2(.028,.009)/k);
   float shade=1.-smoothstep(.025,.22,tone);
   float cool=smoothstep(-.04,.07,c.b-c.r);
   vec3 pigment=mix(vec3(1.29,.64,.71),vec3(.43,.75,1.44),cool);
   c=mix(c,tone*pigment,.29*shade);
   float scumble=smoothstep(.28,.6,density+.1*(poolEdge-.5));
   c*=mix(.79,1.1,scumble)*(.98+.075*poolEdge);
   c+=vec3(.005,.013,.026)*cool*scumble*smoothstep(.025,.07,tone);
   c=c*c/(c+.018); // ink cut: the deepest values go to black, never grey
   c*=1.-.16*dot(p,p);
   // Hue-keeping shoulder; the hottest bulbs bleach to a creamy warm white.
   float mx=max(c.r,max(c.g,c.b));
   float sh=mx<.76?mx:.76+.24*(1.-exp(-(mx-.76)*4.2));
   c*=sh/max(mx,1e-4);
   c=mix(c,vec3(1.,.94,.82)*sh,.4*smoothstep(.9,1.,sh));
   c+=vec3(.005,.007,.014)+.019*(texture2D(paper,tex/256.).g-.5);
   gl_FragColor=vec4(c,1.);
 }`,true)
 if(!half){
   paint.material.defines.PACK_FLOW=1
   finish.material.defines.PACK_FLOW=1
 }
 return {
  resize(w,h){
   frame.setSize(w,h);canvas.setSize(Math.ceil(w/2),Math.ceil(h/2))
   flow.setSize(Math.ceil(w/4),Math.ceil(h/4));lights.setSize(Math.ceil(w/4),Math.ceil(h/4))
   haze.setSize(Math.ceil(w/16),Math.ceil(h/16))
   uniforms.pixel.value.set(1/w,1/h)
  },
  render(scene,camera){
   renderer.setRenderTarget(frame);renderer.render(scene,camera)
   renderer.setRenderTarget(flow);renderer.render(form,cam)
   renderer.setRenderTarget(lights);renderer.render(highlight,cam)
   renderer.setRenderTarget(haze);renderer.render(scatter,cam)
   renderer.setRenderTarget(canvas);renderer.render(paint,cam)
   renderer.setRenderTarget(null);renderer.render(finish,cam)
  }
 }
}
