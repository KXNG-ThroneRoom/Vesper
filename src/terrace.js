import * as T from 'three'
import {pigmentGLSL} from './pigment.js'
import {noise} from './paint.js'
import {depthType,reverseCamera} from './reverse-z.js'
import {busGLSL} from './bus.js' // r4-bus
export const floor=-1.63
export {terrace} from './lanterns.js'

// Rain-wet flagstones (Edges, 2026-12-15, critic #9). The terrace used to be one mirror with a
// straight edge. Now the stone is damp everywhere and water stands only in hollows: a feathered
// puddle mask in world metres, a sharp mirror in the pools, a blurred sheen on the damp stone that
// strengthens toward the horizon, and nothing reflective at the rim. Every fine pattern (joints,
// rings) is faded by its pixel footprint before it can alias, and the mirror is mip-mapped so the
// blur and the distance are both properly filtered.
// The mirror pass is only refreshed while standing on the terrace. From the air the pools fall
// back to a painted sky, so they never show a stale upside-down city.
export function paving(scene,renderer,u){
 const reflection=new T.WebGLRenderTarget(960,540,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,
  depthTexture:new T.DepthTexture(960,540,depthType(renderer))})
 const mirror=new T.PerspectiveCamera();reverseCamera(renderer,mirror)
 const uniforms={...u,wet:{value:reflection.texture}}
 const mat=new T.ShaderMaterial({uniforms,
 vertexShader:`varying vec4 clip;varying vec3 pos;
 void main(){pos=(modelMatrix*vec4(position,1.)).xyz;clip=projectionMatrix*viewMatrix*vec4(pos,1.);gl_Position=clip;}`,
 fragmentShader:noise+pigmentGLSL+busGLSL+`
 varying vec4 clip;varying vec3 pos;uniform sampler2D wet;
 void main(){
 vec2 p=pos.xz;
 vec3 V=cameraPosition-pos;float dist=length(V);V/=dist;
 float graze=1.-clamp(V.y,0.,1.);
 vec2 fw=fwidth(p);float px=max(fw.x,fw.y);
 // Flagstones: joints are drawn a pixel wide at least, and dissolve into the tone before they can shimmer.
 vec2 tp=p*vec2(.9,1.28),tile=.5-abs(fract(tp)-.5),ta=max(fwidth(tp),vec2(1e-4));
 vec2 jw=1.-smoothstep(vec2(.011),vec2(.011)+1.5*ta,tile);
 float grout=max(jw.x,jw.y)*(1.-smoothstep(.1,.3,max(ta.x,ta.y)));
 float slab=texture2D(paper,(floor(tp)+.5)/256.).g;
 float patina=wash(p*1.3+vec2(1.5,8.));
 // Where water stands: broad hollows, each flag tilted a little, a thread held in the joints.
 float hollow=.6*gsn(p*.43+vec2(3.1,7.7))+.4*gsn(p*1.17+vec2(11.,2.))+.11*(slab-.5)+.07*(patina-.5);
 // Two worn places are composed, not rolled: the hollow before the parapet where everyone stands
 // to look out, and a longer one off to the east.
 vec2 w1=(p-vec2(.5,-1.9))/vec2(3.1,1.15),w2=(p-vec2(6.4,1.2))/vec2(1.8,2.6);
 hollow+=.17*exp(-dot(w1,w1))+.12*exp(-dot(w2,w2));
 float pool=smoothstep(.47,.58,hollow);
 float damp=smoothstep(.24,.52,hollow);
 pool=max(pool,.4*grout*damp);
 // Rain rings live in the pools only, coarse enough to survive a few metres, gone beyond that.
 float calm=1.-smoothstep(.018,.06,px);
 vec2 rp=p*1.7,f=fract(rp),cell=floor(rp),slope=vec2(0.);
 float glint=0.;
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
   vec2 k=vec2(float(i),float(j));
   vec4 rng=texture2D(paper,(cell+k+vec2(18.5,3.5))/256.);
   float time=fract(clock*.83+rng.z);
   vec2 offset=f-k-rng.xy;
   float r=length(offset),ring=r-time*.8,fade=(1.-time)*(1.-time)*step(.35,rng.w);
   float h=exp(-abs(ring)*10.)*fade;
   slope+=offset/(.03+r)*sin(31.*ring)*h;
   glint+=h*max(0.,sin(31.*ring))*rng.w;
 }
 slope*=pool*calm;
 vec2 swell=vec2(gsn(p*2.1+vec2(clock*.31,0.)),gsn(p*2.1+vec2(7.,clock*.27)))-.5;
 vec2 uv=.5+.5*clip.xy/clip.w;uv.y=1.-uv.y;
 uv+=vec2(.01,.034)*slope+vec2(.004,.012)*swell*pool;
 // Pools mirror sharply; damp stone only smears the brightest things across itself.
 float lod=mix(4.6,.5,pool)+3.*smoothstep(.02,.16,px);
 vec3 seen=textureLod(wet,clamp(uv,.002,.998),lod).rgb;
 vec3 R=normalize(vec3(-V.x+.5*slope.x,V.y,-V.z+.5*slope.y));
 vec3 painted=mix(vec3(.34,.055,.035),vec3(.07,.014,.02),smoothstep(.12,.8,R.y));
 painted=mix(vec3(.05,.09,.13),painted,smoothstep(.02,.3,R.y));
 vec3 eye=cameraPosition-vec3(0.,0.,clamp(cameraPosition.z,-4.4,0.));
 seen=mix(painted,seen,1.-smoothstep(.6,2.6,length(eye)));
 float fres=graze*graze;
 vec3 stone=vec3(.03,.038,.056)*(.5+.95*patina)*(.78+.44*slab)*mix(1.,.58,damp);
 vec3 c=stone*(1.-grout*.72);
 // The outer rim takes no reflection and falls into shadow, so the terrace has no mirror edge.
 float rim=smoothstep(0.,3.2,min(18.-abs(p.x),12.44-p.y));
 float k=mix((.07+.5*fres)*damp,.5+.5*fres,pool)*rim;
 c=mix(c,seen*(.82+.36*patina),k);
 c+=vec3(.3,.52,.64)*glint*.1*pool*calm*rim;
 // A meniscus of sky along each shore, broken by the grain of the stone.
 float shore=pool*(1.-pool)*4.;
 c+=vec3(.05,.085,.11)*shore*smoothstep(.35,.7,patina)*(.3+.7*fres)*rim;
 c*=.32+.68*rim;
 // The far lip falls into shadow, then a worn, wet arris catches a broken line of light.
 float lip=p.y+3.56;
 c*=mix(.2,1.,smoothstep(.02,.75+.5*(patina-.5),lip));
 float arris=(1.-smoothstep(.012,.034,lip))*smoothstep(.38,.6,.6*n(vec2(p.x*9.,3.))+.5*n(vec2(p.x*1.3,7.)));
 c+=(vec3(.07,.13,.17)+vec3(.9,.36,.09)*exp(-1.1*abs(abs(p.x)-2.32)))*arris;
 // Lamplight from the two lanterns: a warm pool on the stone, a longer smear where it is wet.
 vec2 lamp=vec2(abs(p.x)-2.32,p.y+3.38);
 c+=vec3(.75,.25,.067)*exp(-2.4*length(lamp))*(.73+.6*n(p*32.)*calm+.3*(1.-calm));
 c+=vec3(.24,.075,.012)*exp(-6.*abs(lamp.x+.3*lamp.y))*(.35*damp+.65*pool)*(1.-smoothstep(1.5,4.5,lamp.y));
 gl_FragColor=vec4(bus(layPigment(c,pos,vec3(0.,1.,0.),.05),pos,vec3(0.,1.,0.)),1.); // r4-bus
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
