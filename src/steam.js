import * as T from 'three'
import {noise} from './paint.js'
import {windGLSL} from './wind.js'
import {busGLSL} from './bus.js'
import {wakeGLSL,carveGLSL,wakeUniforms} from './smoke.js' // r5-smoke: the glider's wake parts this plume too
import {stackAt} from './railway-train.js' // r7-train: the express runs the District Loop

// Exhaust plume for the locomotive. Entirely shader driven: N camera-facing puffs whose
// age is a pure function of uniforms.clock, so clock=0 still shows the whole trail.
// Slots are age-ordered (slot 0 = oldest, far down the train) and puff identity slides
// through the slots, which keeps draw order back-to-front for the scene camera.
const N=72, RATE=10          // puffs alive, puffs emitted per second → 7.2 s ≈ 230 m of trail
const STACK=[-8,11.6,0]      // stovepipe mouth in express-local space (see viaduct.js train)

export function steam(express,uniforms,speed){
 wakeUniforms(uniforms) // r5-smoke
 // r7-train: the loop bends, so a puff no longer trails straight back from the engine. Each slot
 // carries where the chimney was when that puff left it (row 0: xyz, 1 inside the tunnel) and the
 // engine's heading and speed then (row 1: dx, dz, speed, emission index), refreshed every frame
 // from the timetable (a pure function of the clock, so frozen and replayed clocks agree).
 const born=new Float32Array(N*2*4),bornTex=new T.DataTexture(born,N,2,T.RGBAFormat,T.FloatType)
 bornTex.needsUpdate=true
 const plumeU={...uniforms,plumeBorn:{value:bornTex}},sa=new Float64Array(7)
 function refresh(clock){
  const k=Math.floor(clock*RATE)
  for(let slot=0;slot<N;slot++){
   const id=k-(N-1-slot);stackAt(id/RATE,sa)
   born.set([sa[0],sa[1],sa[2],sa[6]],slot*4);born.set([sa[3],sa[4],sa[5],id],(N+slot)*4)
  }
  bornTex.needsUpdate=true
 }
 refresh(uniforms.clock?.value??0)
 // r7-train end
 const g=new T.InstancedBufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0],3))
 g.setIndex([0,1,2,0,2,3])
 const slot=new Float32Array(N); for(let i=0;i<N;i++)slot[i]=i
 g.setAttribute('slot',new T.InstancedBufferAttribute(slot,1))
 g.instanceCount=N
 const mat=new T.ShaderMaterial({uniforms:plumeU,transparent:true // r7-train: + plumeBorn
 ,depthWrite:false,side:T.DoubleSide,
 vertexShader:windGLSL+wakeGLSL+`
 attribute float slot;
 uniform float clock;
 uniform sampler2D plumeBorn; // r7-train
 varying vec2 q;
 varying vec3 wp;
 varying vec4 info;   // age seconds, seed, radius, chuff
 varying vec4 cut,axis; // r5-smoke
 float h(float x){return fract(sin(x*91.345+7.1)*43758.5453);}
 void main(){
  // r7-train: the puff's birth (where the chimney was, which way and how fast the engine ran)
  vec4 B0=texelFetch(plumeBorn,ivec2(int(slot),0),0),B1=texelFetch(plumeBorn,ivec2(int(slot),1),0);
  float id=B1.w;                   // emission index, constant for a puff's whole life
  float t=max(clock-id/${RATE}.,0.);
  vec3 F=vec3(B1.x,0.,B1.y),Rt=vec3(-B1.y,0.,B1.x);
  float v=B1.z,idle=smoothstep(0.,8.,v);           // standing at a platform the engine only simmers
  float sd=mod(id,4096.);
  float r1=h(sd),r2=h(sd+.37),r3=h(sd+.71);
  float chuff=.5+.5*sin(6.2832*id/4.5+1.7*sin(id*.37));
  // blast leaves with the engine, then drag hands it to the still air
  float carry=v*.45*(1.-exp(-t/.45));
  // r4-air: where the puff is in the world, and what the shared wind is doing there right now.
  vec3 w0=B0.xyz+F*carry;
  float gust=windGust(w0,clock);
  chuff=mix(chuff,1.,.55*gust);                    // a gust front makes the engine puff harder
  float r=(.76+3.9*sqrt(t)+.61*t)*(.7+.42*r2+.32*chuff)*(1.+.28*gust)*mix(.62,1.,idle);
  vec3 c=vec3(carry,7.9*(1.-exp(-t/1.1))+2.3*t,-1.1*t);   // train frame at birth: ahead, up, right
  c+=(vec3(r1,r2,r3)-.5)*vec3(.9,.8,.9)*r*.87;
  c.y+=chuff*r*.3+sin(t*1.3+r1*6.2832)*.22*r;   // billows heave as they roll
  c.z+=cos(t*.9+r3*6.2832)*.18*r;
  // The wind takes the plume: it lets go of the blast, accelerates to the air's speed over ~1.5 s,
  // and shears harder the higher a billow climbs. In still depths (wind low) it rises nearly straight.
  vec3 W=windAt(vec3(w0.x,w0.y+c.y,w0.z),clock);
  float tau=t-1.5*(1.-exp(-t/1.5));
  float shear=1.+.07*max(c.y,0.);
  vec3 drift=W*26.*tau*shear;
  c.y+=(1.-smoothstep(.15,.55,length(W.xz)))*1.6*(1.-exp(-t/1.6));   // calm air lets it climb
  wp=B0.xyz+F*c.x+vec3(0.,c.y,0.)+Rt*c.z+vec3(drift.x,0.,drift.z);
  r*=1.-B0.w;                                      // born inside the West Tower's tunnel: no puff
  wp+=wakeShift(wp,clock,r,vec2(26.,2.),cut,axis); // r5-smoke: pushed, curled and dragged by the glider
  vec4 mv=viewMatrix*vec4(wp,1.);
  mv.xy+=position.xy*r;
  q=position.xy;
  info=vec4(t,r1,r,chuff);
  gl_Position=projectionMatrix*mv;
 }`,
 fragmentShader:noise+busGLSL+carveGLSL+`
 varying vec3 wp;
 varying vec2 q;
 varying vec4 info;
 varying vec4 cut,axis; // r5-smoke
 float f3(vec2 p){return .55*n(p)+.3*n(p*2.3+17.)+.15*n(p*5.1+41.);}
 void main(){
  float t=info.x,seed=info.y,r=info.z,life=${N/RATE};
  float d=length(q);
  if(d>1.)discard;
  // puff-anchored turbulence that slowly rolls and churns with age
  float a=seed*6.2832+(seed-.5)*t*.7;
  vec2 p=mat2(cos(a),-sin(a),sin(a),cos(a))*q;
  vec2 uv=p*(1.57+.13*r)+seed*vec2(211.,97.)+vec2(0.,-t*.35);
  float hgt=f3(uv);
  // cauliflower silhouette: noise eats the rim, never the heart
  float s=1.-d*d;
  float s2=s+(hgt-.5)*1.3*(1.-s*.6);
  float dens=smoothstep(.06,.78,s2)*(1.-smoothstep(.46,1.,d));
  dens*=1.-wakeCarve(wp,cut,axis,hgt); // r5-smoke
  if(dens<.004)discard;
  // lumpy normal: sphere + relief from screen-space slope of the noise
  float body=sqrt(max(0.,s));
  vec2 gq=vec2(dFdx(hgt),dFdy(hgt))/max(abs(dFdx(q.x)),1e-4);
  gq*=min(1.,2./(length(gq)+1e-4));
  vec3 nv=normalize(vec3(q-gq*.21,body+.3));
  vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);
  vec3 key=normalize((viewMatrix*vec4(-.55,.45,-.7,0.)).xyz);   // ember sky, three-quarter back
  float ny=dot(nv,up);
  float w=dot(nv,key)*.5+.5;
  float sh=w*w*mix(.5,1.15,hgt)*1.35+.16*max(ny,0.)+(n(uv*3.1)-.5)*.1;
  // three-tone painted ramp: indigo shadow, silver body, peach light
  vec3 col=mix(vec3(.33,.38,.47),vec3(.72,.76,.81),smoothstep(.1,.46,sh));
  col=mix(col,vec3(.98,.83,.71),smoothstep(.46,.9,sh));
  // coal soot in the newborn blast
  col=mix(col,vec3(.1,.085,.085),.4*exp(-t*2.2)*(1.-hgt));
  // firebox + carriage windows lighting the underside
  float under=max(0.,-ny)*.75+.2;
  col+=vec3(1.,.5,.16)*under*(0.46*exp(-t*1.5)+.055*exp(-t*.22));
  // thin, noise-eaten edges transmit the glow behind them
  float thin=1.-smoothstep(.15,.85,s2);
  col+=vec3(1.,.5,.24)*thin*.1;
  // cool and thin into the night air with age
  col=mix(col,vec3(.34,.44,.54),smoothstep(1.5,life,t)*.5);
  col*=.962+.076*n(uv*7.3+31.);
  float alpha=dens*(.81*exp(-t*.64)+.099)*(.74+.26*info.w);
  alpha*=smoothstep(0.,.07,t)*(1.-smoothstep(life*.27,life*.89,t));
  col=bus(col,wp);
  gl_FragColor=vec4(col,alpha);
 }`})
 const plume=new T.Mesh(g,mat)
 plume.frustumCulled=false
 plume.renderOrder=6
 plume.onBeforeRender=()=>refresh(uniforms.clock?.value??0) // r7-train
 express.add(plume)
 return plume
}
