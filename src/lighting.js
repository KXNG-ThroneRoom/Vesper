import * as T from 'three'
import {spillGLSL} from './spill.js'
import {standardDepth} from './reverse-z.js'

// Stone, gallery and rail stay put. Capture their shadows once from the
// opening in the clouds. Trains and weather arrive after this pass.
export function bakeMoon(scene,renderer,u){
 const size=Math.min(3072,renderer.capabilities.maxTextureSize)
 const target=new T.WebGLRenderTarget(size,size,{depthTexture:new T.DepthTexture(size,size)})
 const eye=new T.OrthographicCamera(-335,335,330,-330,1,1470)
 const centre=new T.Vector3(0,-14,-192)
 eye.position.copy(centre).addScaledVector(u.moon.value,762)
 eye.lookAt(centre)
 eye.updateMatrixWorld()
 const depth=new T.MeshDepthMaterial({side:T.DoubleSide})
 depth.colorWrite=false
 const hidden=[]
 scene.traverse(o=>{if(o.isMesh&&(o.material.transparent||!o.material.depthWrite)){hidden.push(o);o.visible=false}})
 scene.overrideMaterial=depth
 // exposed() reads this map as 0 near, 1 far
 standardDepth(renderer,()=>{renderer.setRenderTarget(target);renderer.render(scene,eye);renderer.setRenderTarget(null)})
 scene.overrideMaterial=null
 hidden.forEach(o=>o.visible=true)
 u.shadowMatrix.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse)
 u.shadowMapStatic.value=target.depthTexture
 u.texel.value=1/size
 depth.dispose()
}

export const illumination=`
uniform mat4 shadowMatrix;
uniform sampler2D shadowMapStatic;
uniform float texel, nose;
#ifdef RAIL
uniform mat4 railFromWorld;
vec3 onTrack(vec3 p){return (railFromWorld*vec4(p,1.)).xyz;}
#endif
uniform vec3 moon;
float brushK=1.;          // how loaded the brush is here; set by the surface painter
${spillGLSL}
float moonSeen=0.;         // does the moon reach this wall (0..1); read by the window reveals
vec3 lampSeen=vec3(0.);    // the lamplight falling on it
vec3 faceN=vec3(0.);       // the wall's own normal when N carries the cut of its stone; zero when they are the same
vec3 cutLight=vec3(0.);    // what that cut added to the light here
vec3 paintGain=vec3(1.);   // how strongly that light carries the paint; windows take the masonry off with it
vec3 edgeTint=vec3(0.);   // the light an upturned arris would catch
float exposed(vec3 p,vec3 N){
 // Cast shadows are brushed in: their edge wanders along the wall by under a metre.
 vec3 o=vec3(n(p.xy*.6+p.z*.43),n(p.zy*.6+p.x*.43+31.),n(p.xz*.6+p.y*.43+57.))-.5;
 o-=N*dot(o,N);
 vec3 uvw=(shadowMatrix*vec4(p+N*.23+o*1.5,1.)).xyz*.5+.5;
 float edge=max(abs(uvw.x-.5),abs(uvw.y-.5));
 if(edge>.5)return .35;
 vec2 uv=uvw.xy/texel-.5;
 vec2 f=fract(uv), b=(floor(uv)+.5)*texel;
 float d=uvw.z-.000105;
 vec2 a=vec2(texel,0.);
 float top=mix(step(d,texture2D(shadowMapStatic,b).x),step(d,texture2D(shadowMapStatic,b+a).x),f.x);
 float bottom=mix(step(d,texture2D(shadowMapStatic,b+a.yx).x),step(d,texture2D(shadowMapStatic,b+a.xx).x),f.x);
 return mix(mix(top,bottom,f.y),.35,smoothstep(.44,.5,edge));
}
vec3 lightScene(vec3 c, vec3 old, vec3 p, vec3 N, float dist, vec3 surfaceP){
 vec3 V=normalize(cameraPosition-p);
 float skyAO=cityAOAt(p+N*3.5);
 float light=exposed(p,N);
 moonSeen=light;
 float face=max(0.,dot(moon,N));
 #ifdef IVORY
 // Bright ivory is reflective stone even at the lightest end of the palette.
 float dark=1.;
 #else
 float dark=1.-smoothstep(.19,.58,max(old.r,max(old.b,old.g)));
 #endif
 float wet=smoothstep(.17,.78,n(surfaceP.xz*.26+vec2(.03,surfaceP.y*.033)))*mix(.22,1.,skyAO);
 float rim=pow(1.-max(0.,dot(N,V)),3.);
 // Moonlight is laid in shaped pools: one sweep across the city decides which
 // masses it finds, so neighbouring blocks share a light or share a shadow.
 float pool=smoothstep(.36,.58,massing(p)+.1*(wet-.5));
 float key=light*face*(.3+.7*pool);
 float high=smoothstep(32.,177.,p.y),abyss=1.-smoothstep(-260.,110.,p.y);
 vec2 sh=lightShafts(p)*smoothstep(25.,110.,dist)*(1.-smoothstep(-160.,-130.,p.y)); // clear-air: shaft light is floor air only, so towers do not change colour with distance
 // Shadow is ink, not grey: values gather toward one deep indigo body.
 float v=dot(c,vec3(.3,.5,.2));
 // r5-air: down in the canyons the ink loses its blue: petrol-dark, keyed by the lamps, not a teal cast.
 float lowK=1.-smoothstep(-200.,40.,p.y);
 vec3 ink=mix(c,v*mix(vec3(.66,.82,1.2),vec3(.86,.88,1.02),lowK),.45)*mix(vec3(.5,.58,.8),vec3(.55,.56,.64),lowK);
 ink=mix(ink,vec3(.013,.017,.036),.3*(1.-pool))*mix(.28,1.,skyAO);
 // floor-clarity: no moon and no sky reach the street, so its shadow is not ink. The stone keeps its
 // own colour, under a cool light from the slot overhead and a warm one coming up off the street.
 float fl=1.-smoothstep(-305.,-205.,p.y);
 ink=mix(ink,c*vec3(.8,.84,.98)*mix(.55,1.,skyAO),.8*fl);
 vec3 surface=mix(ink,c*vec3(1.22,1.34,1.46)*mix(.55,1.,skyAO),key);
 vec3 cool=vec3(.38,.74,.93)*(1.-.55*lowK)*mix(.3,1.,skyAO); // r5-air + T4 skyAO
 float edge=light*face*((.4+.9*wet)*(.5+.5*pool)+.3*rim);
 surface+=vec3(.03,.048,.066)*key*(.55+.8*wet);
 surface+=cool*(.1*edge+.026*max(0.,-N.y));
 // The abyss breathes up the walls; its shafts carry luminous cool much higher.
 // r4-bus: low down that breath is the floor's lamplight, amber, and the petrol above it is dimmer.
 vec3 breath=mix(vec3(.04,.11,.14),vec3(.12,.07,.03),1.-smoothstep(-320.,-170.,p.y));
 surface+=fl*c*(max(N.y,0.)*vec3(.7,.95,1.35)+(1.-abs(N.y))*vec3(.8,.55,.36)*exp(-max(p.y+325.,0.)/11.));
 surface+=breath*(abyss*(.2+.6*max(0.,-N.y))+sh.x*(.55+.45*wet))*(1.-.5*key);
 // Ember from the sky: on the crowns where the sweep allows, lower inside its shafts.
 float em=max(high*(.25+.75*pool),sh.y*smoothstep(-140.,40.,p.y))*mix(.08,1.,skyAO);
 surface+=vec3(.32,.072,.03)*(.19+.81*wet)*em*max(0.,.48+.52*N.x);
 // How strongly this light carries the paint under it: windows use it to take the masonry back off.
 paintGain=mix(vec3(1.),mix(mix(mix(vec3(.5,.58,.8),vec3(.55,.56,.64),lowK)*(1.-.3*(1.-pool))*mix(.28,1.,skyAO),vec3(.8,.84,.98)*mix(.55,1.,skyAO),.8*fl),vec3(1.22,1.34,1.46)*mix(.55,1.,skyAO),key),dark);
 if(faceN!=vec3(0.)){
  float k0=light*max(0.,dot(moon,faceN))*(.3+.7*pool),dk=key-k0;
  cutLight=dark*((c*vec3(1.22,1.34,1.46)*mix(.55,1.,skyAO)-ink)*dk+vec3(.03,.048,.066)*dk*(.55+.8*wet)
   +cool*(.1*light*(face-max(0.,dot(moon,faceN)))*((.4+.9*wet)*(.5+.5*pool)+.3*rim)+.026*(max(0.,-N.y)-max(0.,-faceN.y)))
   +vec3(.32,.072,.03)*(.19+.81*wet)*em*(max(0.,.48+.52*N.x)-max(0.,.48+.52*faceN.x)));
 }
 vec3 lit=mix(c,surface,dark);
 // Knife edges take the colour of whatever light finds them.
 edgeTint=mix(vec3(.045,.15,.19),vec3(.3,.08,.03),max(high,sh.y))*(.3+.7*light)*(.45+.55*pool)+cool*.12*sh.x;
 #ifdef RAIL
   vec3 r=onTrack(p);
   vec2 track=r.xz;
   float along=track.x-nose;
   float head=smoothstep(-1.,2.,along)*exp(-abs(along)*.052);
   float cone=length(vec2(track.y,r.y-4.8))/(3.3+max(0.,along)*.147);
   lit+=vec3(.93,.65,.28)*head*(1.-smoothstep(.2,1.5,cone));
   edgeTint+=vec3(.3,.2,.08)*head;
   lit+=vec3(.08,.078,.053)*wet*exp(-.3*abs(r.y))*(.15+.85*head);
 #endif
 #ifdef TERRACE
   vec3 lamp=vec3(sign(p.x)*2.32,p.x<0.?.17:1.16,-3.38);
   vec3 ray=lamp-p;
   float attn=1./(.15+dot(ray,ray));
   float lampKey=max(0.,dot(N,normalize(ray)));
   // Lamplight is laid on in strokes and turns ember red where it gives out into shadow.
   float glowI=attn*(.08+.3*lampKey)*brushK;
   vec3 warm=mix(vec3(.82,.17,.045),vec3(1.,.47,.13),smoothstep(.04,.4,glowI));
   lit+=warm*min(.6,glowI)*(.4+.6*wet)*dark;
   edgeTint=edgeTint*.5+vec3(1.,.5,.16)*min(.55,attn*.5);
   #endif
   // Warm bounce gives the real light fixtures a footprint beyond their halo.
   vec3 poolLight=spill(p,N);
   lampSeen=poolLight;
   float absorb=.25+.75*smoothstep(.005,.15,v);
   // floor-clarity: down there the lamps are the key light, and they show the colour of what they land on.
   // They keep a ceiling, so a crowded market stays lit canvas and never bleaches.
   vec3 lamplit=poolLight*mix(vec3(1.),clamp(c/max(v,.012),.45,1.45),.5*fl)*dark*(.34+.42*wet)*absorb;
   lit+=mix(lamplit,lamplit*1.45/(1.+1.7*dot(lamplit+lit*.6,vec3(.3,.5,.2))),fl);
   #ifdef IVORY
    // Warm diffuse fill in the open, with a separate bounce near fixtures.
    lit+=c*vec3(.32,.285,.105)*mix(.18,1.,skyAO)*(1.-.65*key);
    lit+=c*poolLight*vec3(1.12,1.32,.57);
   #endif
   edgeTint+=poolLight*.37;
   return lit;
   }`
