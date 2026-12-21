import * as T from 'three'
import {randomSequence} from './batch.js'
import {noise} from './paint.js'
import {windGLSL} from './wind.js'
import {busGLSL} from './bus.js'
import {spillGLSL} from './spill.js'
import {rainU,rainGLSL,bakeRain,updateRain} from './rain.js' // r6-rain

// Each beam is a soft wedge embedded in the scene. Intervening buildings
// occlude it, and the colour dies away in the air above the roof.
// r6-rain: renderer and the moving things to leave out of the rain map (see src/rain.js).
export function weather(scene,uniforms,renderer=null,exclude=[],reveal=[]){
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
 rain(scene,uniforms,renderer,exclude,reveal)
}

// ── r6-rain: rain that lives in the world ────────────────────────────────────────────────────
// Three draw calls (streaks, curtains, impacts), all stateless on the GPU. Every one of them asks
// the boot-time rain map (src/rain.js) where the rain can reach: drops end on the first surface
// along their slanted fall, splashes sit on real ledges and cobbles, eaves drip, and nothing falls
// under a bridge, an arcade or an awning. Counts scale with the quality ladder.
const LADDER=[1,.86,.74,.63,.54]
// r7-polish: the Rain switch (the bar's Rain button and K, src/main.js). Off: the air empties in
// under a second, the ground dries over three, then the three rain draws are skipped entirely.
// rainU.rainAir carries the air's weight (streaks, curtains, splashes, the glider's spray and the
// eye's lit rain); rainLean.z carries the ground's (puddles, ripples, drips, the street sheen).
// Snow: the same switch with a second form. In snow the same drops fall as slow, drifting flakes
// (rainU.rainSnow; each drop turns at its own moment, so rain and snow cross-fade), there are no
// splashes, drips or street sheen, and snow settles on open ground and roofs (rainU.rainCover,
// painted from the rain map in dryShelter below: no new draws, no new bake).
const sw={on:true,snow:false,air:1,ground:1,flake:0,cover:0,at:null,meshes:[]}
const ease=x=>x*x*(3-2*x)
// <html data-rain>: on, drying (fading out) or off (no rain draws). <html data-snow>: on or off.
const mark=()=>{if(typeof document==='undefined')return
 const d=document.documentElement.dataset
 d.rain=sw.on?'on':sw.meshes[0]?.visible===false?'off':'drying'
 d.snow=sw.on&&sw.snow?'on':'off'}
// mode: 'rain', 'snow' or 'off'. setRain(on) is the old two-way switch (on means rain).
export function setWeather(mode,instant=false){
 sw.on=mode==='rain'||mode==='snow';if(sw.on)sw.snow=mode==='snow';sw.at=null
 if(instant){
  sw.air=sw.on?1:0;sw.ground=sw.on&&!sw.snow?1:0;sw.flake=sw.snow?1:0;sw.cover=sw.on&&sw.snow?1:0
  rainU.rainAir.value=sw.air;rainU.rainLean.value.z=sw.ground;rainU.rainSnow.value=sw.flake;rainU.rainCover.value=sw.cover
 }
 for(const m of sw.meshes)m.visible=sw.on||sw.air>0||sw.ground>0
 mark()
}
export const setRain=(on,instant=false)=>setWeather(on?'rain':'off',instant)
export const rainIsOn=()=>sw.on&&!sw.snow
export const snowIsOn=()=>sw.on&&sw.snow
export const weatherMode=()=>sw.on?sw.snow?'snow':'rain':'off'
const targets=()=>({air:sw.on?1:0,ground:sw.on&&!sw.snow?1:0,flake:sw.snow?1:0,cover:sw.on&&sw.snow?1:0})
// Still fading in or out (the page keeps drawing frames until it settles).
export const rainFading=()=>{const t=targets();return sw.air!==t.air||sw.ground!==t.ground||sw.flake!==t.flake||sw.cover!==t.cover}
// Eased weight of the falling rain, 0..1 (the score fades the rain sound with it; snow falls silent).
export const rainLevel=()=>ease(sw.air)*(1-sw.flake)
// Advance the switch. The page calls it every frame (so settled snow melts even with the rain
// draws hidden); returns true while anything is still fading.
export function weatherStep(){
 const now=typeof performance!=='undefined'?performance.now():0
 const dt=sw.at===null?0:Math.min(.25,(now-sw.at)/1000);sw.at=now
 const t=targets(),mv=(v,to,up,down)=>v<to?Math.min(to,v+dt/up):Math.max(to,v-dt/down)
 sw.air=mv(sw.air,t.air,.9,.7);sw.ground=mv(sw.ground,t.ground,3,3)
 if(sw.on)sw.flake=mv(sw.flake,t.flake,1.6,1.6) // off: the last form fades out as it is
 sw.cover=mv(sw.cover,t.cover,40,25)            // snow settles over ~40 s and melts over ~25 s
 rainU.rainAir.value=ease(sw.air);rainU.rainSnow.value=sw.flake;rainU.rainCover.value=ease(sw.cover)
 const hide=!sw.on&&sw.air<=0&&sw.ground<=0
 if(hide&&sw.meshes[0]?.visible){for(const m of sw.meshes)m.visible=false;mark()}
 return rainFading()
}
const stepSwitch=()=>(weatherStep(),ease(sw.ground))
if(typeof globalThis!=='undefined'){globalThis.vesperRainSet=setRain;globalThis.vesperWeather=setWeather} // inspection tools
// Raw lamp light at p from the baked volumes (src/spill.js), before spill()'s soft knee.
const lampGLSL=`
 vec3 rainLamp(vec3 p){
  vec3 l=cityLightAt(p);
  if(p.y< -272.)l+=(laneLightAt(p)+underLightAt(p)*(1.-laneXZ(p)))*1.28; // r6-light: + the Undercity
  if(p.y> -252.&&p.y< -104.)l+=roadLightAt(p)*1.12;
  return l;
 }
 float rainLuma(vec3 c){return dot(c,vec3(.3,.55,.15));}
 vec3 rainFwd(){return -vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);}
`
function rain(scene,uniforms,renderer,exclude,reveal){
 if(renderer)bakeRain(scene,renderer,exclude,reveal)
 dryShelter(scene)
 const rand=randomSequence(611)
 const coarse=typeof matchMedia!=='undefined'&&matchMedia('(pointer:coarse)').matches
 const U={...uniforms,...rainU}
 const level=()=>{
  const q=renderer?.domElement?.dataset?.quality
  return LADDER[Math.min(LADDER.length-1,Math.max(0,parseInt(q)||0))]*(coarse?.72:1)
 }

 // ── 1. Streaks ─────────────────────────────────────────────────────────────────────────────
 // Three nested tiers of drops, each tiled on a world lattice (a box that wraps around a centre
 // a little ahead of the eye). The drops are fixed in the world and the eye flies through them,
 // so speed reads as rain rushing past. They fall along the shared wind's slant; the field's
 // sideways travel is the integral of that lean (rainDrift), so a veering wind never scrambles it.
 // Each streak is the drop's path during a short exposure relative to the moving camera: at rest
 // a short slanted stroke, at 50 m/s a long smear away from the direction of flight.
 const NS=14000 // r7-polish: was 18,500
 const g=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1))
 const drops=new Float32Array(NS*4)
 for(let i=0;i<NS;i++){
  const tier=i%10<4?0:i%10<8?1:2
  drops.set([rand(),rand(),rand(),tier+Math.min(.999,rand())],i*4)
 }
 g.instanceCount=NS
 g.setAttribute('drop',new T.InstancedBufferAttribute(drops,4))
 const mat=new T.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:windGLSL+spillGLSL+rainGLSL+lampGLSL+`
  attribute vec4 drop; uniform float clock;
  varying vec2 streak; varying vec3 tint; varying vec3 wpos; varying float floorY; varying float vw; varying float snowCap;
  void main(){
    float tier=floor(drop.w),r=fract(drop.w);
    vec3 S=tier<.5?vec3(20.):tier<1.5?vec3(54.,44.,54.):vec3(128.,84.,128.);
    vec3 C=cameraPosition+rainFwd()*S*.3;
    // Snow: this drop falls as a flake once the switch's share passes its own threshold. Flakes
    // fall at about a metre a second, ride the wind three times further and flutter as they go.
    float snow=step(fract(r*53.7+drop.y*17.3)*.998+.001,rainSnow);
    float speed=mix(8.5+5.5*r,.75+.7*r,snow),drift=mix(1.,3.2,snow);
    vec3 pw=vec3(drop.x*S.x+rainDrift.x*speed*drift,drop.y*S.y-clock*speed,drop.z*S.z+rainDrift.y*speed*drift);
    pw.xz+=snow*vec2(sin(clock*(.9+.8*r)+drop.x*40.),cos(clock*(.7+.6*r)+drop.z*40.))*(.25+.35*fract(r*9.1));
    vec3 p=C+mod(pw-C+.5*S,S)-.5*S;
    vec3 q=abs(p-C)/(.5*S);
    float edge=1.-smoothstep(.7,1.,max(q.x,max(q.y,q.z)));
    vec2 lean=rainLean.xy*drift;
    // Motion relative to the eye over a short exposure.
    vec3 eye=rainEye*min(1.,60./max(length(rainEye),1e-3));
    vec3 vr=vec3(lean.x*speed,-speed,lean.y*speed)-eye;
    float tau=.012+.018*r;
    vec3 d=-vr*tau;
    float L0=speed*tau,L=length(d),lmax=tier<.5?2.4:tier<1.5?3.2:3.8; // r7-polish: shorter smears (was 3 / 4 / 4.5)
    if(L>lmax){d*=lmax/L;L=lmax;}
    vec3 tail=p+d;
    // Where the rain stops: march from the upper end, clip the lower end on the surface below it.
    float open=rainReach(d.y>0.?tail:p,lean,0.);
    floorY=rainTop(p.xz);
    float reach=distance(p,cameraPosition);
    float gst=windGust(p,clock);
    // Calm air thins the rain; a gust front thickens it (density first, then weight).
    float dens=.52+.48*smoothstep(.25,.8,gst);
    float keep=step(fract(r*7.31+drop.x*13.7+drop.z*5.3),dens);
    // r7-polish: the nearest drops (the ones that fill the frame) fade in from 1 to 3.5 m, and the near tier is dimmer.
    float weight=open*keep*edge*smoothstep(mix(1.,.4,snow),mix(3.5,1.6,snow),reach)*mix(1.,1.8,snow)*(.105+.23*r)*(.78+.44*smoothstep(.3,.85,gst));
    weight*=tier<.5?.72:tier<1.5?.88:.85;
    weight*=1.-smoothstep(470.,505.,p.y); // it rains from the cloud sea down
    weight*=pow(clamp(L0/max(L,1e-3),.1,1.),.3)*rainAir; // a longer smear spreads the light (partly: the eye reads speed lines as brighter than they are)
    weight*=1.+.55*smoothstep(10.,50.,length(eye)); // in flight a light rush of lines, never a wall (r7-polish: was 1+1.3)
    vec3 tip=(viewMatrix*vec4(p,1.)).xyz,tl=(viewMatrix*vec4(tail,1.)).xyz;
    if(weight<=1e-4||tip.z>-.3){gl_Position=vec4(2.,2.,2.,1.);return;}
    if(tl.z>-.3)tl=mix(tip,tl,(tip.z+.3)/(tip.z-tl.z));
    // Light: the city's baked lamp volumes, brighter when the lamp is behind the drop (forward scatter).
    vec3 lamp=rainLamp(p);
    vec3 vdir=(p-cameraPosition)/max(reach,1e-3);
    float back=clamp((rainLuma(rainLamp(p+vdir*3.))-rainLuma(lamp))*5.,0.,1.);
    vec3 tl3=vec3(sign(p.x)*2.32,p.x<0.?.17:1.16,-3.38); // the Terrace lanterns, close by at the opening
    float gold=exp(-.58*length(p-tl3));
    vw=weight;
    // A flake scatters the light it falls through evenly; a drop mostly forward.
    // Let unlit streaks recede between lights. Snow keeps its diffuse response.
    float catchLight=smoothstep(.015,.21,rainLuma(lamp)+gold);
    vec3 ambient=vec3(.5,.72,.95)*mix(.56,.92,catchLight);
    tint=weight*(mix(ambient,vec3(.6,.64,.72),snow)+lamp*mix(3.1+6.8*back,3.6+1.6*back,snow)+gold*vec3(3.2,1.34,.32));
    vec2 dir=tl.xy*tip.z-tip.xy*tl.z;
    float dl=length(dir);
    vec2 ax=dl>1e-9?dir/dl:vec2(0.,1.); // on screen, from the tail toward the tip
    vec2 perp=vec2(-ax.y,ax.x);
    float width=.003+.0015*max(1.,-mix(tip.z,tl.z,uv.y)); // r7-polish: thinner (was .0038+.0019z)
    snowCap=0.;
    if(snow>.5){
      // A flake is a capsule: a soft disc (never under ~1.5 px) stretched by its motion on screen.
      float rad=max(.014+.012*r,.0011*max(1.,-tip.z));
      float sl=length(tip.xy/tip.z-tl.xy/tl.z)*(-tip.z);
      tip.xy+=ax*rad;tl.xy-=ax*rad;
      width=2.*rad;snowCap=(sl+2.*rad)/rad;
    }
    vec3 v=mix(tip,tl,uv.y);
    v.xy+=perp*position.x*width;
    gl_Position=projectionMatrix*vec4(v,1.);
    streak=uv;
    wpos=mix(p,tail,uv.y);
  }`,
  fragmentShader:busGLSL+`varying vec2 streak;varying vec3 tint;varying vec3 wpos;varying float floorY;varying float vw;varying float snowCap;
  void main(){
    if(wpos.y<floorY)discard; // the drop ends on the surface it hit
    float falloff=(1.-smoothstep(.05,.5,abs(streak.x-.5)))*(1.-.82*streak.y);
    if(snowCap>0.){ // a flake: distance to the capsule's spine, in radii
      float y=streak.y*snowCap,dd=length(vec2((streak.x-.5)*2.,y-clamp(y,1.,snowCap-1.)));
      falloff=(1.-smoothstep(.3,1.,dd))*sqrt(min(1.,3./snowCap));
    }
    // Additive: attenuate by the opaque air only (never add busAir.rgb to zero-alpha pixels).
    vec3 c=busLamp(tint);
    // The Belfry eye's searchlight (src/bus.js): drops inside the cone flare, far more when the
    // beam comes toward the eye (water scatters forward).
    float sp=busSpotAt(wpos);
    if(sp>0.){float fwd=max(dot(busSpotD.xyz,normalize(cameraPosition-wpos)),0.);c+=busSpotC.rgb*sp*vw*(1.8+5.*pow(fwd,6.))*mix(.12,1.,smoothstep(3.,30.,distance(wpos,cameraPosition)));}
    // r7-polish: a softer flare toward the eye (was 2.2+14), and drops right around the eye barely catch
    // it, so flying through the cone is a brief pale wash, not a burst of white streaks.
    c*=1.-busAir(wpos,distance(wpos,cameraPosition)).a;
    gl_FragColor=vec4(c,falloff);
  }`})
 const streaks=new T.Mesh(g,mat)
 streaks.frustumCulled=false
 streaks.renderOrder=8
 streaks.onBeforeRender=(r,s,camera)=>{
  updateRain(camera,uniforms.clock.value,stepSwitch()) // r7-polish: the switch's ground weight
  g.instanceCount=Math.round(NS*level())
 }
 scene.add(streaks)

 // ── 2. Curtains ────────────────────────────────────────────────────────────────────────────
 // r4-air: far rain you can see coming: big soft veils of slanted streaks on a world lattice
 // around the camera, each lit by the shared gust field at its own position, so a gust front
 // sweeps across the district as a band of heavy rain. r6-rain: each veil now ends on the roofs
 // and decks beneath it (the rain map, per fragment), vanishes under shelter, and carries the
 // colour of the lamps it falls through (baked volumes, per vertex on a 6x8 grid).
 const CN=84
 const cg=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1,6,8))
 const cd=[];for(let i=0;i<CN;i++)cd.push(rand(),rand(),rand(),rand())
 cg.instanceCount=CN
 cg.setAttribute('veil',new T.InstancedBufferAttribute(new Float32Array(cd),4))
 const curtainMat=new T.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
  vertexShader:windGLSL+spillGLSL+rainGLSL+lampGLSL+`
  attribute vec4 veil; uniform float clock;
  varying vec2 q; varying vec4 info; varying vec3 wpos; varying vec3 glow; varying vec3 wdir;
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
    float vis=smoothstep(80.,180.,d)*(1.-smoothstep(380.,600.,d)); // r7-polish: further off (was 60-150 m)
    vis*=1.-smoothstep(430.,480.,cameraPosition.y);
    // Only the part of the curtain that is raining: gust fronts make it heavy, calm air only drizzle.
    float heavy=.16+.6*smoothstep(.38,.86,g); // r7-polish: calmer gusts (was .16+.84)
    info=vec4(vis*heavy*rainAir,along*tall,veil.w,g);
    glow=rainLamp(p);
    wdir=vec3(normalize(W.xz+1e-4),length(W.xz));
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,
  fragmentShader:noise+busGLSL+rainGLSL+`
  varying vec2 q; varying vec4 info; varying vec3 wpos; varying vec3 glow; varying vec3 wdir;
  void main(){
    // The sheet ends on the first surface below it; under a deck there is no sheet at all.
    float top=rainTop(wpos.xz);
    float land=smoothstep(top-.5*rainSnow,top+4.,wpos.y);
    // The roof alone misses a wind shadow beside a wall.
    if(land>0.&&rainSnow<1.)land*=mix(rainReach3(wpos,rainLean.xy),1.,rainSnow);
    if(land<=0.)discard;
    // streaks: stretched noise that keeps its slant and runs downward with time
    float s=0.;
    if(rainSnow<.999){
      float x=q.x*210.+info.y*q.y;
      float y=q.y*3.2+clock*(1.9+info.z);
      float a=n(vec2(x,y*5.)+info.z*91.);
      float b=n(vec2(x*.47+17.,y*2.6+3.));
      s=smoothstep(.5,.86,.62*a+.5*b)*(1.-rainSnow);
    }
    if(rainSnow>.001){ // snow: a slow drifting speckle instead of streaks
      float x=q.x*130.+info.y*q.y*2.5;
      float y=q.y*11.+clock*(.2+.1*info.z);
      float a=n(vec2(x,y*1.3)+info.z*91.);
      float b=n(vec2(x*.53+17.,y*.8+3.));
      s+=smoothstep(.55,.9,.6*a+.5*b)*1.25*rainSnow;
    }
    float fade=smoothstep(0.,.14,q.x)*(1.-smoothstep(.86,1.,q.x))*smoothstep(0.,.2,q.y)*(1.-smoothstep(.72,1.,q.y));
    float haze=.35+.65*smoothstep(.2,.8,n(vec2(q.x*5.+info.z*40.,q.y*2.+clock*.05)));
    // Sheets: bands of heavy rain in world space, travelling downwind (shared by every veil, so a
    // front crosses the district as one moving wall), each band torn by noise.
    float ph=dot(wpos.xz,wdir.xy)*.0095-clock*(.16+.012*wdir.z)+.35*n(wpos.xz*.006+vec2(0.,clock*.03));
    float front=smoothstep(.15,.9,.5+.5*sin(ph*6.2832));
    float shaft=smoothstep(.3,.75,n(vec2(dot(wpos.xz,vec2(-wdir.y,wdir.x))*.05,wpos.y*.004+clock*.35)));
    float k=info.x*fade*haze*(.026+.075*s)*land*(.4+.8*front)*(.7+.45*shaft); // r7-polish: calmer bands (was (.03+.09s)(.3+1.3f)(.6+.7sh))
    vec3 c=busLamp((mix(vec3(.5,.74,1.),vec3(.62,.66,.75),rainSnow)+glow*3.2)*k);
    float sp=busSpotAt(wpos);
    if(sp>0.)c+=busSpotC.rgb*sp*k*2.5;
    c*=1.-busAir(wpos,distance(wpos,cameraPosition)).a;
    gl_FragColor=vec4(c,1.);
  }`})
 const curtains=new T.Mesh(cg,curtainMat)
 curtains.frustumCulled=false
 curtains.renderOrder=7
 scene.add(curtains)

 // ── 3. Impacts: splashes, eave drips and their splats ──────────────────────────────────────
 // One instanced draw, two quads per instance. Splashes live a third of a second each, at a new
 // world spot every life (a hash of the life's index on a world lattice around the eye, so they
 // never slide with the camera), on the map's top surface where the rain reaches it and the ground
 // is flat. Quad 0 is the crown (droplets thrown up and out, a short sheet), quad 1 the ring.
 // Drips: candidate points on a fixed world lattice look for a step down in the map (an eave,
 // cornice, deck edge or gutter); where the high side takes rain, a beaded thread falls from the
 // edge to the surface below, accelerating, leaning with the wind, and splats there.
 const N0=700,N1=1000,ND=1024 // r7-polish: splashes were 900 / 1,300 // near splashes, far splashes, drip candidates (32x32 lattice)
 const kinds=[]
 for(let i=0;i<N0;i++)kinds.push(0)
 for(let i=0;i<N1;i++)kinds.push(1)
 for(let i=0;i<ND;i++)kinds.push(2+i) // drips carry their lattice slot
 for(let i=kinds.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[kinds[i],kinds[j]]=[kinds[j],kinds[i]]}
 const NI=kinds.length
 const imp=new Float32Array(NI*4)
 kinds.forEach((k,i)=>{
  if(k<2)imp.set([rand(),rand(),rand(),k],i*4)
  else{const s=k-2;imp.set([(s%32+.5)/32,(Math.floor(s/32)+.5)/32,rand(),2+rand()*.999],i*4)}
 })
 const ig=new T.InstancedBufferGeometry()
 ig.setAttribute('position',new T.Float32BufferAttribute([-1,0,0, 1,0,0, 1,1,0, -1,1,0, -1,-1,1, 1,-1,1, 1,1,1, -1,1,1],3))
 ig.setIndex([0,1,2,0,2,3,4,5,6,4,6,7])
 ig.setAttribute('imp',new T.InstancedBufferAttribute(imp,4))
 ig.instanceCount=NI
 const impMat=new T.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
  vertexShader:windGLSL+spillGLSL+rainGLSL+lampGLSL+`
  attribute vec4 imp; uniform float clock;
  varying vec3 vq; varying vec4 vInfo; varying vec3 vTint; varying vec3 wpos;
  vec2 h22(vec2 p){vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));a+=dot(a,a.yzx+33.33);return fract((a.xx+a.yz)*a.zy);}
  void hide(){gl_Position=vec4(2.,2.,2.,1.);vTint=vec3(0.);}
  void main(){
    float part=position.z;
    vec2 lean=rainLean.xy;
    vec3 f=rainFwd();
    vec2 fh=f.xz;
    vq=vec3(position.xy,part);
    float px=.0016; // ~one pixel per metre of distance at 720p, 59 degrees
    if(imp.w<1.5){
      // ── splash
      float near=step(imp.w,.5);
      float S=mix(46.,15.,near);
      float life=.26+.16*imp.z;
      float ph=clock/life+imp.x*31.;
      float cyc=floor(ph),age=fract(ph);
      vec2 hs=h22(vec2(cyc,imp.y*4096.)+imp.z*77.);
      vec2 C=cameraPosition.xz+fh*S*.33;
      vec2 xz=C+mod(hs*S-C+.5*S,vec2(S))-.5*S;
      float y=rainTop(xz);
      float r1=abs(rainTop(xz+vec2(.8,0.))-y),r2=abs(rainTop(xz-vec2(.8,0.))-y);
      float r3=abs(rainTop(xz+vec2(0.,.8))-y),r4=abs(rainTop(xz-vec2(0.,.8))-y);
      float rough=max(max(r1,r2),max(r3,r4));
      vec3 at=vec3(xz.x,y+.015,xz.y);
      float dist=distance(at,cameraPosition);
      float gst=windGust(at,clock);
      float dens=.5+.5*smoothstep(.25,.8,gst);
      if(y<-1e3||rough>.4||dist>S*.75||h22(hs*91.+3.).x>dens*rainAir*(1.-rainSnow)||at.y>470.){hide();return;}
      if(rainReach(at,lean,.35)<.5){hide();return;}
      float R=(near>.5?.05+.05*hs.x:.09+.08*hs.x);
      float grow=max(1.,2.2*px*dist/R);   // never smaller than ~2 px; fade to match
      R*=grow;
      vec3 V=cameraPosition-at;
      vec3 right=normalize(vec3(-V.z,0.,V.x)+1e-5);
      vec3 p;
      if(part<.5)p=at+right*position.x*R*1.25+vec3(0.,position.y*R*1.5,0.);
      else p=at+vec3(position.x*R*1.3,.004,position.y*R*1.3);
      wpos=p;
      vec3 lamp=rainLamp(at+vec3(0.,.4,0.));
      float fadeD=(1.-smoothstep(S*.5,S*.75,dist))*smoothstep(.4,1.2,dist);
      vTint=(vec3(.42,.58,.78)*.32+lamp*2.6)*fadeD/(grow*grow)*(.6+.6*hs.y);
      vInfo=vec4(age,0.,hs.y*37.,1.);
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      return;
    }
    // ── drip: a lattice point near an edge of the map
    const float D=1.5,S=48.;
    vec2 C=cameraPosition.xz+fh*S*.25;
    vec2 xz=C+mod(imp.xy*S-C+.5*S,vec2(S))-.5*S;
    vec2 cell=floor(xz/D+.5);
    xz+=(h22(cell+.37)-.5)*D*.7;
    float seed=fract(imp.w);
    float h0=rainTop(xz);
    if(h0<-1e3||h0>470.){hide();return;}
    vec2 dir=vec2(0.);float best=0.;
    for(int k=0;k<4;k++){
      vec2 dk=k==0?vec2(1.,0.):k==1?vec2(-1.,0.):k==2?vec2(0.,1.):vec2(0.,-1.);
      float dd=h0-rainTop(xz+dk*.95);
      if(dd>best){best=dd;dir=dk;}
    }
    float h1=h0-best;
    if(best<1.6||best>36.||h0-rainTop(xz+dir*2.2)<1.4||h22(cell*1.7+5.).y>.85*rainLean.z){hide();return;} // r7-polish: eaves stop as the ground dries
    if(rainReach(vec3(xz.x,h0,xz.y),lean,.35)<.5){hide();return;}
    // The edge: bisect once between the high texel and the low one.
    vec2 e=xz+dir*(rainTop(xz+dir*.5)>h0-.5?1.1:.65); // edge plus a lip, so the thread clears the wall
    float F=best;
    vec3 A=vec3(e.x,h0-.04,e.y);
    vec2 eb=e+lean*F*.5;vec3 B=vec3(eb.x,h0-F,eb.y);
    float dist=distance(.5*(A+B),cameraPosition);
    if(distance(A,cameraPosition)>S*.6&&distance(B,cameraPosition)>S*.6){hide();return;}
    float period=seed<.2?.06+.06*seed:.16+.55*seed;   // a few run as streams, the rest bead steadily
    vec3 V=cameraPosition-A;
    vec3 lampA=rainLamp(A+vec3(dir.x,0.,dir.y)*.6),lampB=rainLamp(B+vec3(0.,.5,0.));
    vec3 p;
    if(part<.5){
      vec3 right=normalize(vec3(-V.z,0.,V.x)+1e-5);
      float dv=distance(mix(A,B,position.y),cameraPosition);
      float w=max(.016,.0024*dv);  // about 1.5 px wide at any distance, a finger's width up close
      p=mix(A,B,position.y)+right*position.x*w;
      // Cool and dim in the dark; bright only where a lamp is near (the bead catches the lamp).
      vec3 lampT=mix(lampA,lampB,position.y);
      vTint=(vec3(.42,.58,.78)*.45+lampT*7.*smoothstep(.01,.12,rainLuma(lampT)))*(1.-smoothstep(S*.4,S*.6,dist));
    }else{
      float R=.16+.08*seed;
      float grow=max(1.,2.2*px*distance(B,cameraPosition)/R);
      R*=grow;
      p=B+vec3(position.x*R,.006,position.y*R);
      vTint=(vec3(.42,.58,.78)*.4+lampB*4.5)/(grow*grow)*(1.-smoothstep(S*.4,S*.6,dist))*(seed<.2?1.:.55);
    }
    wpos=p;
    vInfo=vec4(fract(clock/(seed<.2?.18:max(period,.3))+seed*13.),1.,seed*91.,F);
    vInfo.y=1.+period; // >1: drip, carries its period
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,
  fragmentShader:busGLSL+`
  uniform float clock;
  varying vec3 vq; varying vec4 vInfo; varying vec3 vTint; varying vec3 wpos;
  vec2 h22(vec2 p){vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));a+=dot(a,a.yzx+33.33);return fract((a.xx+a.yz)*a.zy);}
  void main(){
    float a=0.;
    float age=vInfo.x;
    if(vq.z>.5){
      // the ring: expands, thins and fades; a flash at its birth
      float r=length(vq.xy);
      float rho=.18+.82*sqrt(age);
      a=exp(-pow((r-rho)*(12.+10.*age),2.))*(1.-age)*(1.-age)*.55;
      a+=exp(-r*r*60.)*(1.-smoothstep(0.,.15,age))*1.2;
      a*=step(r,1.);
    }else if(vInfo.y<.5){
      // the crown: a short sheet rising at the rim, then droplets thrown up and out
      vec2 q=vec2(vq.x,vq.y*1.2);
      float rim=.25+.55*sqrt(age),hgt=.55*sin(3.14159*clamp(age*1.7,0.,1.));
      a=exp(-pow((abs(q.x)-rim)*7.,2.))*(1.-smoothstep(hgt-.12,hgt,q.y))*(1.-age)*.9;
      for(int k=0;k<6;k++){
        vec2 hk=h22(vec2(float(k)*7.1,vInfo.z));
        float t=age*1.05;
        vec2 dp=vec2((hk.x*2.-1.)*(.7+.5*hk.y)*t,(1.5+1.3*hk.y)*t-2.7*t*t);
        if(dp.y<0.)continue;
        vec2 dd=(q-dp)*vec2(1.,.65);
        a+=exp(-dot(dd,dd)*260.)*(1.-age*.7)*1.6;
      }
    }else{
      // the thread: beads released every period, falling under gravity, stretching as they speed up
      float period=vInfo.y-1.;
      float F=vInfo.w;
      float s=vq.y*F;                       // metres fallen at this fragment
      float t=sqrt(2.*s/9.8);               // seconds to get here
      float vel=9.8*t+.4;
      float len=.06+vel*.03;               // bead + its motion smear, in metres
      float ph=fract((clock-t)/period+vInfo.z);
      float bead=1.-smoothstep(0.,len/(vel*period),ph);
      float across=1.-smoothstep(.1,.5,abs(vq.x));
      // the water leaves the eave as beads; a few metres down they break up and thin out
      a=bead*across*1.8*(1.-.5*smoothstep(4.,30.,s));
      a+=period<.13?.22*across*(1.-smoothstep(1.,6.,s)):0.; // a steady stream: a short glassy rope
    }
    if(a<=.002)discard;
    vec3 c=busLamp(vTint)+busSpotC.rgb*busSpotAt(wpos)*.6; // the searchlight catches crowns and beads
    c*=1.-busAir(wpos,distance(wpos,cameraPosition)).a;
    gl_FragColor=vec4(c,min(a,1.5));
  }`})
 const impacts=new T.Mesh(ig,impMat)
 impacts.frustumCulled=false
 impacts.renderOrder=8
 impacts.onBeforeRender=()=>{ig.instanceCount=Math.round(NI*level())}
 scene.add(impacts)
 sw.meshes=[streaks,curtains,impacts] // r7-polish: hidden (no draws) once the switch is off and dry
 setWeather(weatherMode(),true)
}

// The painted street (src/paint.js) lays a wet sheen and lamp reflections on every floor surface.
// Under bridges, decks and awnings the ground is dry: patch the paint shader from here so paint.js
// keeps no rain code (one anchor line; if the anchor ever changes, this quietly does nothing and
// dataset.rainDry reports 0).
const DRY_ANCHOR='float wetLight=wash(world.xz*vec2(3.3,.76));'
const SNOW_ANCHOR='c=busSurface(c,world,N);'
function dryShelter(scene){
 let n=0
 scene.traverse(o=>{for(const m of [].concat(o.material||[])){
  if(!m.isShaderMaterial||m.userData.rainDry)continue
  const fs=String(m.fragmentShader)
  if(!fs.includes('#define BUS_PAINT')||!fs.includes(DRY_ANCHOR))continue
  m.fragmentShader=fs.replace('#define BUS_PAINT 1\n','#define BUS_PAINT 1\n'+rainGLSL)
   // Snow lies on the top surface the snow reaches (the rain map), on ground flat enough to hold it,
   // filling in from drifts and patches as it settles. One texel fetch, only while snow lies.
   .replace(SNOW_ANCHOR,`if(rainCover>0.&&N.y>.55){
    float rt=rainTop(world.xz),lie=step(abs(world.y-rt),.6)*smoothstep(.55,.85,N.y);
    float patchy=.55*n(world.xz*.9)+.45*n(world.xz*.13+7.);
    float k=lie*smoothstep(0.,.3,rainCover*1.3-.3*patchy)*(.8+.2*patchy);
    // Snow keeps the light it is lit by: a few times brighter than the stone, a touch cooler and paler.
    float l=dot(c,vec3(.3,.55,.15));
    vec3 snow=min(max(mix(c,vec3(l)*vec3(.92,.97,1.08),.45)*2.,vec3(.25,.265,.31)),vec3(.62));
    c=mix(c,snow*(.86+.28*patchy),k);
   }
   `+SNOW_ANCHOR)
   .replace(DRY_ANCHOR,DRY_ANCHOR+`
    if(world.y<-324.){float rt=rainTop(world.xz);wetLight*=mix(.28,1.,step(abs(world.y-rt),.35)*rainReach3(vec3(world.x,rt+.02,world.z),rainLean.xy));}
    wetLight*=mix(.4,1.,rainLean.z); // r7-polish: Rain off: the street dries to a damp sheen
    wetLight*=1.-.8*rainCover; // snow: no wet sheen under it`)
  for(const k in rainU)if(!(k in m.uniforms))m.uniforms[k]=rainU[k]
  m.defines.RAIN_SURFACE=1
  m.userData.rainDry=true;m.needsUpdate=true;n++
 }})
 if(typeof document!=='undefined')document.documentElement.dataset.rainDry=String(n)
}
