import * as T from 'three'
import {pigmentGLSL} from './pigment.js'
import {noise} from './paint.js'
export const floor=-1.63
export {terrace} from './lanterns.js'

// Render the skyline from under the paving and break up its reflection with ripples.
export function paving(scene,renderer,u){
 const reflection=new T.WebGLRenderTarget(960,540)
 const mirror=new T.PerspectiveCamera()
 const uniforms={...u,wet:{value:reflection.texture}}
 const mat=new T.ShaderMaterial({uniforms,
 vertexShader:`varying vec4 clip;varying vec3 pos;
 void main(){pos=(modelMatrix*vec4(position,1.)).xyz;clip=projectionMatrix*viewMatrix*vec4(pos,1.);gl_Position=clip;}`,
 fragmentShader:noise+pigmentGLSL+`
 varying vec4 clip;varying vec3 pos;uniform sampler2D wet;
 void main(){
 vec2 p=pos.xz;
 vec2 uv=.5+.5*clip.xy/clip.w;uv.y=1.-uv.y;
 vec2 grid=vec2(.9,1.28);
 float patina=wash(p*2.8+vec2(1.5,8.));
 float wetness=smoothstep(.25,.51,patina);
 // Local circular ripples. Vary the phase and the point of impact per cell.
 vec2 f=fract(p*3.), cell=floor(p*3.);
 vec2 slope=vec2(0.);
 float glint=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
   vec2 k=vec2(float(i),float(j));
   vec4 rng=texture2D(paper,(cell+k+vec2(18.5,3.5))/256.);
   float time=fract(clock*1.51+rng.z);
   vec2 offset=f-k-rng.xy;
   float r=length(offset), ring=r-time*.86;
   float h=exp(-abs(ring)*16.)*(1.-time);
   slope+=offset/(.01+r)*sin(55.*ring)*h;
   glint+=h*(.18+.82*rng.w);
 }
 float ripple=n(p*vec2(13.,72.)+clock*.9)-.5;
 uv+=vec2(.015,.054)*(slope+.24*ripple);
 vec2 tile=abs(fract(p*grid)-.5);
 float joint=max(tile.x,tile.y);
 float grout=smoothstep(.488,.5,joint);
 vec3 c=texture2D(wet,uv).rgb;
 vec3 stone=vec3(.028,.038,.059)*(.35+patina);
 // Reflections are pulled toward the viewer with a half-dry brush.
 float pulled=.7+.6*n(p*vec2(38.,2.6)+5.);
 c=mix(stone,c*pulled,.17+.66*wetness)*(1.-grout*.87);
 c+=vec3(.38,.67,.81)*(glint*.41+.073*smoothstep(.475,.49,joint))*(1.-grout);
 // The far lip falls into shadow, then a worn, wet arris catches a broken line of light.
 float lip=p.y+3.56;
 c*=mix(.2,1.,smoothstep(.02,.75+.5*(patina-.5),lip));
 float arris=(1.-smoothstep(.012,.034,lip))*smoothstep(.38,.6,.6*n(vec2(p.x*9.,3.))+.5*n(vec2(p.x*1.3,7.)));
 c+=(vec3(.07,.13,.17)+vec3(.9,.36,.09)*exp(-1.1*abs(abs(p.x)-2.32)))*arris;
 vec2 dist=vec2(abs(p.x)-2.32,p.y+3.38);
 c+=vec3(.75,.25,.067)*exp(-2.4*length(dist))*(.73+.6*n(p*32.));
 c+=vec3(.24,.075,.012)*exp(-6.*abs(dist.x+.3*dist.y))*wetness;
 gl_FragColor=vec4(layPigment(c,pos,vec3(0.,1.,0.),.05),1.);
 }`})
 const mesh=new T.Mesh(new T.PlaneGeometry(36,16),mat)
 mesh.rotation.x=-Math.PI/2;mesh.position.set(0,floor,4.44);scene.add(mesh)
 let last=-10
 return camera=>{
   if(camera.position.z<-3.6||camera.rotation.x>.26||u.clock.value-last<.09&&last!==u.clock.value)return
   last=u.clock.value
   mirror.copy(camera);mirror.position.y=2*floor-camera.position.y
   mirror.rotation.x=-camera.rotation.x
   mesh.visible=false
   renderer.setRenderTarget(reflection);renderer.render(scene,mirror);mesh.visible=true
 }
}
