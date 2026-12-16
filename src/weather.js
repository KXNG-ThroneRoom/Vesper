import * as T from 'three'
import {randomSequence} from './batch.js'
import {noise} from './paint.js'
import {windGLSL} from './wind.js'
import {busGLSL} from './bus.js'

// Each beam is a soft wedge embedded in the scene. Intervening buildings
// occlude it, and the colour dies away in the air above the roof.
export function weather(scene,uniforms){
 const rand=randomSequence(142)
 function beam(x,y,z,angle,width,length,colour,strength,sway=0){
   const material=new T.ShaderMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{...uniforms,tint:{value:new T.Vector3(...colour)},strength:{value:strength},sway:{value:sway},phase:{value:rand()*6}},
    vertexShader:`varying vec2 q;uniform float clock,phase,sway;
    void main(){q=uv;vec3 p=position;p.x+=p.y*sway*sin(clock*.094+phase);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader:noise+`
    varying vec2 q;uniform vec3 tint;uniform float strength;
    void main(){float f=abs(q.x-.5)*2./(.078+.922*q.y);
    // The beams live under the cloud sea; from above the deck they are hidden.
    if(cameraPosition.y>490.)discard;
    float air=.82+.34*n(q*vec2(2.,13.)+clock*.055);
    gl_FragColor=vec4(tint,strength*air*(1.-smoothstep(.03,1.,f))*pow(1.-q.y,1.6)*(1.-smoothstep(440.,490.,cameraPosition.y)));}`})
   const mesh=new T.Mesh(new T.PlaneGeometry(width,length).translate(0,length/2,0),material)
   mesh.position.set(x,y,z);mesh.rotation.z=angle;scene.add(mesh)
 }
 const ice=[.68,.81,1],ochre=[1,.56,.24]
 for(const sign of [-1,1]){
   beam(117+sign*8,132,-323,sign*.44,56,238,ochre,.34,.23)
   beam(-135,-6,-220,sign*.29,29,147,ice,.31,.21)
   beam(-15,-111,-62,sign*.21,30,158,ice,.32,.1)
 }
 for(const [x,z,y] of [[-125,-111,-60],[144,-118,-76],[104,-198,-40],[-209,-261,-66],[-81,-64,-32],[75,-49,-41],[24,-210,-111]]){
   for(let k=-1;k<=1;k++)beam(x+k*13,y,z+32,0,24,122,k?ice:ochre,.29)
 }
 // Rain ribbons live in the world. Project the head and tail separately
 // so streaks visibly foreshorten as the viewer looks up or down.
 const g=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1))
 const drops=[]
 for(let i=0;i<18500;i++) drops.push(rand(),rand(),rand(),rand())
 g.instanceCount=drops.length/4
 g.setAttribute('drop',new T.InstancedBufferAttribute(new Float32Array(drops),4))
 const mat=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:windGLSL+`
  attribute vec4 drop; uniform float clock;
  varying vec2 streak; varying vec3 tint; varying vec3 wpos;
  void main(){
    float speed=9.+drop.w*6.;
    float fall=clock*speed;
    // r4-air: every drop falls along a line leaning with the shared wind. Its height along the fall
    // sets how far downwind it has been carried (stateless, so a veering wind never scrambles the rain).
    float fy=fract(drop.y-fall/46.);
    vec3 p0=vec3(drop.x*54.-27.,fy*46.-23.,-drop.z*30.+2.)+cameraPosition;
    vec3 W=windAt(p0,clock);
    float g=windGust(p0,clock);
    vec2 lean=min(W.xz*.62,vec2(.5))*(1.+.12*sin(.93*clock+drop.z*4.));  // metres sideways per metre fallen
    vec3 p=p0+vec3(lean.x,0.,lean.y)*-(fy*46.-23.);
    float reach=length(p-cameraPosition);
    // The streak's tail points up the slope: back into the wind it came from.
    vec3 d=vec3(-lean.x,1.,-lean.y)*( .105+.34*drop.w)*(1.+.5*g);
    vec3 tip=(modelViewMatrix*vec4(p,1.)).xyz;
    vec3 tail=(modelViewMatrix*vec4(p+d,1.)).xyz;
    vec3 v=mix(tip,tail,uv.y);
    vec2 dir=tail.xy*tip.z-tip.xy*tail.z;
    vec2 perp=normalize(vec2(-dir.y,dir.x)+.00001);
    float width=.005+.0022*max(1.,-v.z);
    v.xy+=perp*position.x*width;
    gl_Position=projectionMatrix*vec4(v,1.);
    streak=uv;
    float weight=smoothstep(1.,4.2,reach)*(1.-smoothstep(20.,37.,reach))*(.102+.243*drop.w);
    // Gust fronts drive heavier rain: the same bands that lift the banners sweep over the district.
    weight*=.62+.95*smoothstep(.3,.85,g);
    // It rains from the cloud sea down; above the deck the night is dry.
    weight*=1.-smoothstep(475.,520.,cameraPosition.y);
    vec3 lamp=vec3(sign(p.x)*2.32,p.x<0.?.17:1.16,-3.38);
    float gold=exp(-.58*length(p-lamp));
    tint=weight*(vec3(.56,.81,1.)+gold*vec3(3.2,1.34,.32));
    wpos=p;
  }`,
  fragmentShader:busGLSL+`varying vec2 streak;varying vec3 tint;varying vec3 wpos;
  void main(){
    float falloff=(1.-smoothstep(.05,.5,abs(streak.x-.5)))*(1.-streak.y);
    // Additive: attenuate by the opaque air only (never add busAir.rgb to zero-alpha pixels).
    vec3 c=busLamp(tint)*(1.-busAir(wpos,distance(wpos,cameraPosition)).a);
    gl_FragColor=vec4(c,falloff);
  }`})
 const rain=new T.Mesh(g,mat)
 rain.frustumCulled=false
 rain.renderOrder=8
 scene.add(rain)

 // r4-air: curtains. Far rain you can see coming: big soft veils of slanted streaks, tiled on a
 // world lattice around the camera, each one lit up by the shared gust field at its own position.
 // A gust front therefore sweeps across the district as a band of heavy rain, in the wind's
 // direction, arriving at near veils after far ones exactly as it does at the banners.
 const CN=84
 const cg=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1))
 const cd=[];for(let i=0;i<CN;i++)cd.push(rand(),rand(),rand(),rand())
 cg.instanceCount=CN
 cg.setAttribute('veil',new T.InstancedBufferAttribute(new Float32Array(cd),4))
 const curtainMat=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
  vertexShader:windGLSL+`
  attribute vec4 veil; uniform float clock;
  varying vec2 q; varying vec4 info; varying vec3 wpos;
  void main(){
    const vec3 per=vec3(720.,170.,720.);
    vec3 base=veil.xyz*per;
    vec3 c=base+per*floor((cameraPosition-base)/per+.5);
    c.y=cameraPosition.y+(c.y-cameraPosition.y)*.5;
    c.y=clamp(c.y,-300.,430.);
    vec3 to=cameraPosition-c;
    vec2 face=normalize(to.xz+1e-4);
    vec2 right=vec2(face.y,-face.x);
    float wide=110.+120.*veil.w,tall=120.;
    vec3 W=windAt(c,clock);
    float g=windGust(c,clock);
    float lean=min(length(W.xz)*.62,.5);
    float along=dot(normalize(W.xz+1e-4),right)*lean;         // sideways run of a streak across the veil
    vec3 p=c+vec3(right.x,0.,right.y)*position.x*wide+vec3(0.,position.y*tall,0.);
    wpos=p;
    q=uv;
    float d=length(to);
    float vis=smoothstep(60.,150.,d)*(1.-smoothstep(380.,600.,d));
    vis*=1.-smoothstep(430.,480.,cameraPosition.y);
    // Only the part of the curtain that is raining: gust fronts make it heavy, calm air only drizzle.
    float heavy=.16+.84*smoothstep(.38,.86,g);
    info=vec4(vis*heavy,along*tall,veil.w,g);
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,
  fragmentShader:noise+busGLSL+`
  varying vec2 q; varying vec4 info; varying vec3 wpos;
  void main(){
    // streaks: stretched noise that keeps its slant and runs downward with time
    float x=q.x*210.+info.y*q.y;
    float y=q.y*3.2+clock*(1.9+info.z);
    float a=n(vec2(x,y*5.)+info.z*91.);
    float b=n(vec2(x*.47+17.,y*2.6+3.));
    float s=smoothstep(.5,.86,.62*a+.5*b);
    float fade=smoothstep(0.,.14,q.x)*(1.-smoothstep(.86,1.,q.x))*smoothstep(0.,.2,q.y)*(1.-smoothstep(.72,1.,q.y));
    float haze=.35+.65*smoothstep(.2,.8,n(vec2(q.x*5.+info.z*40.,q.y*2.+clock*.05)));
    float k=info.x*fade*haze*(.03+.09*s);
    vec3 c=busLamp(vec3(.5,.74,1.)*k)*(1.-busAir(wpos,distance(wpos,cameraPosition)).a);
    gl_FragColor=vec4(c,1.);
  }`})
 const curtains=new T.Mesh(cg,curtainMat)
 curtains.frustumCulled=false
 curtains.renderOrder=7
 scene.add(curtains)
}
