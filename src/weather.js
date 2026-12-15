import * as T from 'three'
import {randomSequence} from './batch.js'
import {noise} from './paint.js'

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
  vertexShader:`
  attribute vec4 drop; uniform float clock;
  varying vec2 streak; varying vec3 tint;
  void main(){
    float gust=.34*sin(.93*clock+drop.z*4.)+.17*sin(1.7*clock);
    float speed=9.+drop.w*6.;
    float fall=clock*speed;
    vec3 p=vec3(fract(drop.x-.004*fall+.007*gust)*54.-27.,
                fract(drop.y-fall/46.)*46.-23.,-drop.z*30.+2.);
    p+=cameraPosition;float reach=length(p-cameraPosition);
    vec3 d=vec3(.216+gust*.12,1.,.012)*( .105+.34*drop.w);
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
    // It rains from the cloud sea down; above the deck the night is dry.
    weight*=1.-smoothstep(475.,520.,cameraPosition.y);
    vec3 lamp=vec3(sign(p.x)*2.32,p.x<0.?.17:1.16,-3.38);
    float gold=exp(-.58*length(p-lamp));
    tint=weight*(vec3(.56,.81,1.)+gold*vec3(3.2,1.34,.32));
  }`,
  fragmentShader:`varying vec2 streak;varying vec3 tint;
  void main(){
    float falloff=(1.-smoothstep(.05,.5,abs(streak.x-.5)))*(1.-streak.y);
    gl_FragColor=vec4(tint,falloff);
  }`})
 const rain=new T.Mesh(g,mat)
 rain.frustumCulled=false
 rain.renderOrder=8
 scene.add(rain)
}
