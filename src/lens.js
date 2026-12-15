import * as T from 'three'

// Only radiance and colour grading belong here. A uniformly lit frame must
// stay uniform. All brush placement happens before the scene is projected.
export function lens(renderer){
 // MSAA is decided by the quality ladder (src/quality.js); retina buffers run without it.
 const frame=new T.WebGLRenderTarget(1,1,{samples:0})
 const lights=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
 const haze=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
 const cam=new T.Camera()
 const uniforms={frame:{value:frame.texture},lights:{value:lights.texture},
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
 void main(){
   vec3 c=texture2D(frame,st).rgb;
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
   renderer.setRenderTarget(frame);renderer.render(scene,camera)
   renderer.setRenderTarget(lights);renderer.render(highlight,cam)
   renderer.setRenderTarget(haze);renderer.render(scatter,cam)
   renderer.setRenderTarget(null);renderer.render(finish,cam)
  }
 }
}
