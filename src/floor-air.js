// The floor's air (the Undercity, y -325 … -150): bad air that reads as layered atmosphere rather
// than one flat umber wash (owner, Dec 2026: "plain brown … brown smog … ruins the visibility").
//
// What it is, in the order the eye meets it:
//   base      a cool slate haze, thickest on the cobbles and thinning up the walls (the two floor
//             bands of busAirQ, src/bus.js). It is a little lighter than the soot-dark stone, so far
//             walls step back in planes and silhouettes stand against it; lit windows, lamps and
//             fires carry the warmth.
//   pockets   the density is not uniform: a drifting low-frequency field gives thinner and thicker
//             banks, heavier round the works and the refinery, lighter over the market.
//   glows     firelight held in the smoke round the floor's real heat sources (the pour, the
//             furnace, the flares, the smithy, braziers, the market lanterns): a closed-form
//             point-light in-scatter integral along the view ray, so the pools are volumetric and
//             warm while the air between them stays cool.
//   shafts    soft columns of the city's light falling through gaps overhead into the open yards,
//             broken by the drifting smoke.
// Glows and shafts are premultiplied light with a little occlusion of their own (thick lit smoke
// hides what is behind it). From high up the floor's fires are carried by the smog-glow sprites
// (src/undercity-life.js kind 7), which fade in with distance as these fade out.
//
// Cost: the CPU picks the three glows and three shafts that matter for this eye once per render
// (floorAirUpdate, hooked on scene.onBeforeRender by src/undercity.js) and writes them to shared
// uniforms that busLink() hands to every bus material. With the eye above the floor they are all
// off and the shader skips the whole term on one uniform test.
import {Vector4} from 'three'

const G=-325
// Thickness of the floor air, the one knob (Dec 2026, owner: "a little bit of it", not the old wash).
// FLOOR_HAZE: slate street haze per metre of sightline, seen with the eye on the floor, thinned by
// the drifting pockets. Nearly none now (Dec 2026, owner: the old .03 "kills all of the detail and
// contrast"): walls keep their colour at any distance and the fires still glow in their own smoke.
// Raise for thicker, 0 for none. The ground mist on the cobbles is .6 of
// it. Rebuild (npm run build) after changing it.
export const FLOOR_HAZE=.0012
// Heat sources: x, y, z, reach (m), colour r, g, b, strength. The places of undercity.js smog().
const HOT=[
 [142,G+10,-404,18, 1.,.42,.13, .9],   // the pour, Crucible Works casting yard
 [188,G+8, -413,14, 1.,.36,.1,  .75],  // the furnace tap
 [296,G+66,-410,16, 1.,.46,.16, .7],   // refinery flare
 [226,G+52,-404,13, 1.,.46,.16, .55],  // refinery flare, lower
 [92, G+4, -383,10, 1.,.45,.16, .6],   // the smithy hearths
 [180,G+4, -372,10, 1.,.32,.08, .45],  // slag heap
 [-55,G+5, -376,12, 1.,.62,.3,  .5],   // Rag Fair: braziers mid-market
 [-80,G+5, -363,10, 1.,.62,.3,  .4],   // Rag Fair: west rows
 [-30,G+5, -392,10, 1.,.62,.3,  .4],   // Rag Fair: east rows
 [-250,G+4,-415,10, 1.,.55,.25, .4],   // the Courts' braziers
 [-110,G+4,-430,10, 1.,.6,.3,   .35],  // Long Street shopfronts
 [-9, G+5, -429,10, 1.,.7,.4,   .4],   // Shift Halt
 [0,  G+5, -537,12, 1.,.58,.28, .3],   // Back Lane
 [-71,G+4, -156.5,9,1.,.62,.3, .4],   // Pump Court lantern tree, Cinder Row
]
// Shafts of light from above: x, z, radius (m), strength. Open yards under gaps in the decks.
const SHAFTS=[
 [-62,-372,7,1.], [-30,-392,5,.7], [140,-402,8,.8], [-240,-418,6,.6], [12,-438,5,.6], [-120,-428,5,.55],
 [-96,-150,4,.6], [60,-200,5,.5],
]
const N=3
export const floorAirUniforms={
 busClock:{value:0},                                       // a getter onto the shared clock (src/undercity.js)
 busFloorHot:{value:Array.from({length:N},()=>new Vector4())},  // xyz, reach
 busFloorHotC:{value:Array.from({length:N},()=>new Vector4())}, // rgb x strength x fade, unused
 busFloorShaft:{value:Array.from({length:N},()=>new Vector4())},// x, z, radius, strength x fade
 busFloorOn:{value:0},                                     // 0 off (eye above the floor) .. 1
}
const sm=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
// Pick what matters for an eye at (x, y, z). Cheap: 20 distances.
export function floorAirUpdate(x,y,z){
 const U=floorAirUniforms
 const on=1-sm(-210,-90,y)
 U.busFloorOn.value=on
 const hot=U.busFloorHot.value,hc=U.busFloorHotC.value,sh=U.busFloorShaft.value
 for(let i=0;i<N;i++){hc[i].set(0,0,0,0);sh[i].set(0,0,1,0)}
 if(on<=0)return
 // the broad glow is the near view; from afar the smog-glow sprite takes over
 const h=HOT.map(s=>{const d=Math.hypot(s[0]-x,s[1]-y,s[2]-z);return {s,w:(1-sm(70,150,d))*s[7]}})
  .filter(o=>o.w>0).sort((a,b)=>b.w-a.w).slice(0,N)
 h.forEach((o,i)=>{const s=o.s,w=o.w*on;hot[i].set(s[0],s[1],s[2],s[3]);hc[i].set(s[4]*w,s[5]*w,s[6]*w,0)})
 const k=SHAFTS.map(s=>{const d=Math.hypot(s[0]-x,s[1]-z);return {s,w:(1-sm(150,320,d))*s[3]}})
  .filter(o=>o.w>0).sort((a,b)=>b.w-a.w).slice(0,N)
 k.forEach((o,i)=>{const s=o.s;sh[i].set(s[0],s[1],s[2],o.w*on)})
}

export const floorAirGLSL=`
 uniform float busClock,busFloorOn;
 uniform vec4 busFloorHot[${N}],busFloorHotC[${N}],busFloorShaft[${N}];
 const vec3 FLOOR_SHAFT=vec3(.33,.37,.43);   // the city's light from above, cooled by the smoke
 const vec3 FLOOR_MIST=vec3(.205,.2,.2);   // the mist on the cobbles: lamplit slate
 const float FLOOR_HAZE=${FLOOR_HAZE.toFixed(5)}; // the one knob (top of this file)
 float floorHash(vec2 p){p=fract(p*vec2(.1031,.103));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
 float floorNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(floorHash(i),floorHash(i+vec2(1,0)),f.x),mix(floorHash(i+vec2(0,1)),floorHash(i+vec2(1,1)),f.x),f.y);}
 // Density multiplier of the floor air at q: drifting banks, heavier round the works.
 float floorPocket(vec3 q){
  vec2 w=vec2(.9,.4)*busClock;                       // the banks drift with the wind, slowly
  float n=floorNoise((q.xz+w)*.018);
  vec2 a=(q.xz-vec2(190.,-405.))*vec2(.011,.017);   // Crucible Works and the Retort
  vec2 b=(q.xz-vec2(-55.,-372.))*vec2(.02,.024);    // the market: lanterns and people, less smoke
  return clamp(.4+1.2*n+.6*exp(-dot(a,a))-.3*exp(-dot(b,b)),.3,1.9);
 }
 // In-scattered light from a soft point source over the eye-to-p segment (unit direction r, length L):
 // the closed form of the integral of 1/(h^2+(t-s)^2+r0^2) dt from 0 to L.
 float floorBeam(vec3 E,vec3 r,float L,vec4 c){
  vec3 v=c.xyz-E;float s=dot(v,r);
  float h2=max(dot(v,v)-s*s,0.);
  if(h2>c.w*c.w*6.25)return 0.;                     // the ray passes wide of the pool: most pixels
  float H=sqrt(h2+c.w*c.w*.09);
  float reach=1.-smoothstep(c.w*.9,c.w*2.5,sqrt(h2));
  float k=c.w/H;
  return reach*(atan((L-s)/H)+atan(s/H))*k*min(k,1.); // falls off fast past the pool
 }
 // Glows and shafts for the ray eye-to-p (length d). rgb: premultiplied light, a: its occlusion.
 // pk: the density pocket along this ray (busAirQ samples it once for the bands and the mist).
 vec4 floorLight(vec3 p,float d,float pk){
  if(busFloorOn<=0.)return vec4(0.);
  vec3 E=cameraPosition;
  float L=max(distance(p,E),1e-3);vec3 r=(p-E)/L;L=min(L,d);
  vec3 acc=vec3(0.);
  for(int i=0;i<${N};i++){
   if(busFloorHotC[i].r<=0.)break;                         // sorted by weight on the CPU
   acc+=busFloorHotC[i].rgb*floorBeam(E,r,L,busFloorHot[i]);
  }
  acc*=.11*(.9+.1*sin(busClock*1.3+p.x*.013));            // the fires breathe a little
  float k=dot(acc,vec3(.3,.55,.15))*1.2;                   // lit smoke round a fire hides what is behind it
  vec3 beams=vec3(0.);
  // Shafts: vertical soft columns; where the ray passes closest in plan, how much shaft it crosses.
  vec2 D=r.xz;float hz=max(length(D),.05);
  // the light comes down: looking up a shaft sees it bright (forward scatter), looking down on it, faint
  float phase=mix(.12,1.,smoothstep(-.85,-.15,r.y))*(1.+.6*max(r.y,0.));
  for(int i=0;i<${N};i++){
   vec4 s=busFloorShaft[i];
   if(s.w<=0.)break;
   float t=clamp(dot(s.xy-E.xz,D)/(hz*hz),0.,L);           // closest approach in plan
   vec3 q=E+r*t;
   float b=length(s.xy-q.xz)/s.z;
   if(b>2.6)continue;
   float chord=min(2.*s.z*sqrt(max(1.-b*b*.16,0.))/hz,3.*s.z);
   float fall=(.6+.4*smoothstep(-326.,-170.,q.y))*(1.-smoothstep(-170.,-140.,q.y)); // spent by the floor
   float smoke=.35+.65*floorNoise(vec2(q.y*.05-busClock*.3,float(i)*7.1)+q.xz*.06);
   beams+=FLOOR_SHAFT*s.w*exp(-b*b*2.)*chord*fall*smoke*phase*.13;
  }
  acc+=beams;k=clamp(k+dot(beams,vec3(.3,.55,.15))*.5,0.,.45); // a shaft is mostly light, little veil
  // Street haze: with the eye down among the lamps, the sightline thickens into slate (FLOOR_HAZE),
  // in pockets, behind the glows and shafts. Steep rays up the walls fade it out (they meet the pit
  // veil in busAirQ instead), so the high stone and the sky slot keep their look.
  {
   float street=smoothstep(262.,306.,-E.y)*(1.-smoothstep(.2,.7,r.y));
   float h=(1.-exp(-FLOOR_HAZE*max(L-11.,0.)*mix(1.,pk,.6)))*street;
   vec3 hc=mix(vec3(.2,.2,.21),vec3(.17,.185,.215),smoothstep(25.,180.,L));
   acc+=hc*h*(1.-k);k=1.-(1.-k)*(1.-h);
  }
  // Ground mist: a thin layer lying on the cobbles (density falls off over ~5 m of height), in pockets.
  // Closed-form optical depth of exp(-(y-floor)/H) along the ray.
  float yE=max(E.y+325.,0.),yP=max(E.y+r.y*L+325.,0.),dyM=yP-yE;
  if(min(yE,yP)<14.){
   float eE=exp(-yE*.33),eP=exp(-yP*.33);
   float tau=FLOOR_HAZE*.6*L*(abs(dyM)<.01?eE:(eE-eP)*3./dyM)*pk;
   float m=(1.-exp(-tau))*busFloorOn;
   acc=acc*(1.-m)+FLOOR_MIST*m;
   k=1.-(1.-k)*(1.-m);
  }
  return vec4(acc,k);
 }
`
