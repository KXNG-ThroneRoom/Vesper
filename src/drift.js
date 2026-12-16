import * as T from 'three'
import {randomSequence} from './batch.js'
import {windGLSL} from './wind.js'
import {busGLSL} from './bus.js'

// Things the air carries (r4-air, 2026-12-16). Two instanced draw calls, no per-frame CPU work:
// every position, tumble and wingbeat is a pure function of `clock` and the shared wind
// (windAt / windGust from wind.js), so litter and birds travel exactly where banners lean.
//
//   litter — newspaper pages tumbling, a handful of leaves, grey ash flakes and a few embers,
//            each kind on its own lattice tiled around the camera (recycled, never allocated).
//   flocks — pigeons that wheel downwind in loose weaving groups, gliding more than they flap.
//
// Particles live on a world-fixed lattice centred on the camera, ride the local wind for their
// short life, and fade in and out at both ends and at the lattice edge, so nothing pops.
// Where a piece flies through a wall it is simply hidden by the depth test.

const DBG='1.'
const common=`
 uniform float clock;
 float h1(float x){return fract(sin(x*91.345+7.1)*43758.5453);}
 mat3 tumble(vec3 a){
  float cx=cos(a.x),sx=sin(a.x),cy=cos(a.y),sy=sin(a.y),cz=cos(a.z),sz=sin(a.z);
  return mat3(cy,0.,-sy, 0.,1.,0., sy,0.,cy)*mat3(1.,0.,0., 0.,cx,sx, 0.,-sx,cx)*mat3(cz,sz,0., -sz,cz,0., 0.,0.,1.);
 }
`

// kind: 0 newspaper, 1 leaf, 2 ash flake, 3 ember
const COUNTS=[80,28,190,34]

export function drift(scene,uniforms){
 const rand=randomSequence(1216)
 // ---- litter ----
 const N=COUNTS.reduce((a,b)=>a+b,0)
 const seed=new Float32Array(N*4),kind=new Float32Array(N)
 let i=0
 COUNTS.forEach((c,k)=>{for(let j=0;j<c;j++,i++){seed.set([rand(),rand(),rand(),rand()],i*4);kind[i]=k}})
 const g=new T.InstancedBufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0],3))
 g.setAttribute('uv',new T.Float32BufferAttribute([0,0, 1,0, 1,1, 0,1],2))
 g.setIndex([0,1,2,0,2,3])
 g.setAttribute('seed',new T.InstancedBufferAttribute(seed,4))
 g.setAttribute('kind',new T.InstancedBufferAttribute(kind,1))
 g.instanceCount=N
 const litter=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
  vertexShader:windGLSL+common+`
  attribute vec4 seed; attribute float kind;
  varying vec2 q; varying vec3 vN; varying vec3 wp; varying vec4 vs; varying float vk; varying float vf;
  void main(){
   float K=kind;
   vec3 per=K<.5?vec3(150.,60.,150.):K<1.5?vec3(120.,50.,120.):vec3(64.,38.,64.);
   float life=K<.5?17.:K<1.5?15.:K<2.5?11.:7.;
   // each piece lives on a world-fixed lattice tiled around the camera
   vec3 base=seed.xyz*per;
   vec3 b=base+per*floor((cameraPosition-base)/per+.5);
   float age=fract(clock/life+seed.w)*life;
   vec3 V=windAt(b,clock);
   float gust=windGust(b,clock);
   float spd=K<.5?15.:K<1.5?13.:K<2.5?10.:9.;      // pieces travel close to the air's own speed
   vec3 pos=b+V*spd*(age-.5*life);
   float ph=seed.x*40.+seed.y*17.;
   // flutter: a page rides a rolling, slightly rising line, harder in a gust
   float fl=K<.5?1.1:K<1.5?.8:.35;
   pos+=vec3(sin(clock*1.7+ph),.6*cos(clock*1.3+ph*1.3),sin(clock*1.1+ph*.7))*fl*(.35+gust);
   pos.y+=(K<.5?-.1:K<1.5?-.18:K<2.5?-.05:.45)*age+(K<1.5?1.4*gust*sin(age*.8+ph):0.);
   float rate=K<.5?1.:K<1.5?2.1:0.;
   mat3 R=tumble(vec3(ph,ph*1.7+1.,ph*.6)+clock*vec3(1.3,.9,1.7)*rate*(.6+.8*gust));
   vec2 sz=(K<.5?vec2(.36,.26):K<1.5?vec2(.095,.07):K<2.5?vec2(.05):vec2(.032))*${DBG};
   float dist=length(pos-cameraPosition);
   float want=dist*.0024;                               // never thinner than ~1 px
   float grow=max(1.,want/max(sz.x,sz.y));
   vec2 c2=position.xy*sz*grow;
   vec3 world;
   if(K>1.5){
    vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
    world=pos+right*c2.x+up*c2.y;vN=normalize(cameraPosition-pos);
   }else{
    world=pos+R*vec3(c2,0.);vN=R*vec3(0.,0.,1.);
   }
   wp=world;q=position.xy;vs=seed;vk=K;
   vec3 e=abs((b-cameraPosition)/per*2.),e2=abs((pos-cameraPosition)/per*2.);
   float edge=1.-smoothstep(.62,1.,max(max(max(e.x,e.y),e.z),max(max(e2.x,e2.y),e2.z)));
   float ends=smoothstep(0.,1.4,age)*(1.-smoothstep(life-1.4,life,age));
   float below=1.-smoothstep(440.,480.,cameraPosition.y);
   vf=edge*ends*below*smoothstep(.5,2.2,dist)/grow;
   gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`,
  fragmentShader:busGLSL+`
  uniform vec3 moon; uniform float clock;
  varying vec2 q; varying vec3 vN; varying vec3 wp; varying vec4 vs; varying float vk; varying float vf;
  void main(){
   vec3 N=normalize(vN);if(!gl_FrontFacing&&vk<1.5)N=-N;
   float l=max(dot(N,moon),0.);
   vec3 lit=vec3(.2,.1,.11)+vec3(.62,.58,.66)*l+vec3(.55,.26,.1)*.3*clamp(.5-.5*N.y,0.,1.);
   vec3 c;float a=vf;
   if(vk<.5){                                           // newspaper
    vec2 u=q*.5+.5;
    if(vs.x>.55&&u.x+u.y>1.62)discard;                  // a torn corner
    float fold=smoothstep(.0,.05,abs(u.x-.5+(vs.y-.5)*.5));
    float col=step(.08,abs(fract(u.x*3.)-.5));
    float line=smoothstep(.34,.5,abs(fract(u.y*17.+vs.z*9.)-.5))*col*step(u.y,.74);
    float head=step(.77,u.y)*step(u.y,.9)*step(.1,u.x)*step(u.x,.9);
    vec3 paper=vec3(.78,.74,.64)*(1.-.5*line)*(1.-.62*head)*(.82+.18*fold);
    c=paper*lit;
    float rim=smoothstep(.0,.06,min(min(u.x,1.-u.x),min(u.y,1.-u.y)));
    c*=.82+.18*rim;
   }else if(vk<1.5){                                    // leaf
    float t=q.x*.5+.5;
    float w=pow(sin(3.14159*clamp(t,0.,1.)),.7)*.8;
    if(abs(q.y)>w)discard;
    vec3 g1=vec3(.1,.2,.07),g2=vec3(.55,.24,.05);
    vec3 leaf=mix(g1,g2,smoothstep(.2,.9,vs.z));
    leaf+=vec3(.12,.1,.05)*smoothstep(.07,.0,abs(q.y));
    c=leaf*lit*1.25;
   }else if(vk<2.5){                                    // ash flake, grey and soft
    float d=length(q);if(d>1.)discard;
    c=vec3(.34,.31,.3)*(.45+.9*l)+vec3(.18,.08,.04)*.5;
    a*=.62*(1.-smoothstep(.2,1.,d));
   }else{                                               // ember, a few seconds of glow
    float d=length(q);if(d>1.)discard;
    float flick=.7+.3*sin(clock*17.+vs.x*60.);
    c=mix(vec3(1.,.28,.06),vec3(1.,.8,.5),1.-smoothstep(0.,.5,d))*(1.4+1.6*flick);
    a*=(1.-smoothstep(.1,1.,d))*(.5+.5*flick);
   }
   c=bus(c,wp);
   if(a<.01)discard;
   gl_FragColor=vec4(c,a);
  }`})
 const bits=new T.Mesh(g,litter)
 bits.frustumCulled=false
 bits.renderOrder=9
 scene.add(bits)

 // ---- pigeons ----
 const F=8,M=9
 const verts=[],wing=[]
 const tri=(a,b,c,wa=0,wb=0,wc=0)=>{verts.push(...a,...b,...c);wing.push(wa,wb,wc)}
 // a pigeon, nose toward +x, wings along z, local metres
 tri([.2,0,0],[-.14,.04,.055],[-.14,.04,-.055])
 tri([.2,0,0],[-.14,-.045,-.05],[-.14,-.045,.05])
 tri([-.14,.04,.055],[-.14,.04,-.055],[-.3,0,0])             // tail
 for(const s of [1,-1]){                                  // wings: root edge on the body, tip flaps
  tri([.07,.02,.04*s],[-.13,.02,.05*s],[-.04,.0,.4*s],0,0,1)
  tri([-.13,.02,.05*s],[-.2,.0,.2*s],[-.04,.0,.4*s],0,.55,1)
 }
 const bg=new T.InstancedBufferGeometry()
 bg.setAttribute('position',new T.Float32BufferAttribute(verts,3))
 bg.setAttribute('wing',new T.Float32BufferAttribute(wing,1))
 const bird=new Float32Array(F*M*4),bph=new Float32Array(F*M)
 for(let f=0,k=0;f<F;f++)for(let m=0;m<M;m++,k++){
  bird.set([f,rand()*2-1,rand()*2-1,rand()*2-1],k*4);bph[k]=rand()
 }
 bg.setAttribute('bird',new T.InstancedBufferAttribute(bird,4))
 bg.setAttribute('bph',new T.InstancedBufferAttribute(bph,1))
 bg.instanceCount=F*M
 const flocks=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
  vertexShader:windGLSL+common+`
  attribute float wing; attribute vec4 bird; attribute float bph;
  varying vec3 wp; varying float vf;
  void main(){
   float f=bird.x;
   const vec3 per=vec3(420.,130.,420.);
   vec3 base=vec3(h1(f*1.7+.3),h1(f*3.1+2.),h1(f*5.3+4.))*per;
   vec3 b=base+per*floor((cameraPosition-base)/per+.5);
   const float life=46.;
   float age=fract(clock/life+h1(f*7.7))*life,along=age-.5*life;
   vec3 V=windAt(b,clock);
   vec2 wd=normalize(V.xz+vec2(1e-4));
   float speed=5.+24.*length(V.xz);                      // a front carries the whole flock faster
   vec2 side=vec2(-wd.y,wd.x);
   float w0=h1(f*9.1)*6.28,wf=.16+.07*h1(f*2.9);
   float weave=sin(along*wf+w0),dweave=cos(along*wf+w0);
   vec3 pos=b;
   pos.xz+=wd*speed*along+side*34.*weave;
   pos.y+=5.*sin(along*.11+w0*1.7);
   vec2 hv=wd*speed+side*34.*wf*dweave;
   vec3 vel=vec3(hv.x,5.*.11*cos(along*.11+w0*1.7),hv.y);
   vec3 X=normalize(vel);
   vec3 Z=normalize(cross(X,vec3(0.,1.,0.)));
   vec3 Y=cross(Z,X);
   float bank=clamp(-.9*weave,-.6,.6);                   // lean into the turn
   vec3 Y2=Y*cos(bank)+Z*sin(bank),Z2=Z*cos(bank)-Y*sin(bank);
   // loose cluster, each bird with its own slow drift inside it
   float t=clock;
   vec3 o=bird.yzw*vec3(6.,2.4,5.5)+vec3(sin(t*.31+bph*20.)*.9,sin(t*.47+bph*13.)*.5,cos(t*.27+bph*9.)*.9);
   vec3 lp=position*1.5;
   // flap-flap-glide: wings beat in bursts, then hold in a shallow V
   float burst=smoothstep(-.35,.5,sin(t*.8+bph*30.+f));
   float beat=sin(t*(24.+8.*bph)+bph*6.28);
   lp.y+=wing*(.2*beat*burst+.08*(1.-burst)+.03)*1.5;
   lp.x-=wing*.05*(beat*.5+.5)*burst;
   vec3 world=pos+X*(o.x+lp.x)+Y2*(o.y+lp.y)+Z2*(o.z+lp.z);
   wp=world;
   float ends=smoothstep(0.,2.5,age)*(1.-smoothstep(life-2.5,life,age));
   float d=length(world-cameraPosition);
   float below=1.-smoothstep(440.,480.,cameraPosition.y);
   vf=ends*below*(1.-smoothstep(170.,280.,d))*smoothstep(1.,3.,d);
   gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
  }`,
  fragmentShader:busGLSL+`
  uniform vec3 moon;
  varying vec3 wp; varying float vf;
  void main(){
   vec3 N=normalize(cross(dFdx(wp),dFdy(wp)));
   if(dot(N,cameraPosition-wp)<0.)N=-N;
   float l=max(dot(N,moon),0.);
   vec3 c=vec3(.035,.04,.06)+vec3(.3,.26,.3)*l*.5+vec3(.62,.27,.09)*.2*clamp(-N.y,0.,1.);
   c=bus(c,wp);
   gl_FragColor=vec4(c,vf);
  }`})
 const flock=new T.Mesh(bg,flocks)
 flock.frustumCulled=false
 flock.renderOrder=9
 scene.add(flock)
 return {litter:bits,flocks:flock}
}

