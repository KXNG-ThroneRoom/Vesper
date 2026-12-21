// The city "bus": like a mix bus in music, every material sends its colour
// through one shared final stage so separately-built pieces sit in the same
// air, light and palette. It is applied in world space per material (it is NOT
// a screen-space post filter, which this project rejects).
//
// Contract for every fragment shader that shades city stuff (stone, metal,
// cloth, leaves, people, cars, props, lights):
//   - include `busGLSL` once in the fragment shader source
//   - as the LAST step before gl_FragColor, call:  c = bus(c, worldPos);
//   - pass the world position of the fragment (not view space).
// Emissive things (lamps, windows, neon) pass through too; bus() keeps
// bright emissive values bright and only bends their hue toward the shared key.
//
// Round 4 starts with a pass-through stub; the r4-bus agent fills it in.
//
// ── r4-bus (2026-12-16): what the bus does, in order ─────────────────────────────────────────
//   bus(c,p)    = busAir( busGlue( busLight(c,p,N) ), p )   N from screen derivatives of p
//   bus(c,p,N)  = the same with your own world normal (better on smooth curved skins)
//   1. busLight  One key, one fill, one bounce for the whole city: red sky from above (stronger the
//                higher and more open the surface), amber street bounce from below (strongest on
//                the lamplit floor), a side fill that is petrol-blue in the canyons and red night
//                up high, and above the cloud deck the moon as key. A gentle relight of the colour
//                you already made, plus a breath of it on black cloth; emissives are left alone.
//   2. busAir    The one atmospheric curve, by distance AND height, camera-aware (street mode on the
//                floor, clearing air on descent, dark abyss seen from above the roofs). paint.js
//                builds its painterly fog on exactly this curve, so stone and non-stone match.
//                Below ~-130 the air is a deep petrol-blue gloom that warms to amber at the floor.
//   3. busGlue   Palette pull (stray hues bend toward the ember↔petrol axis that carries oxblood,
//                ember, aged gold, ivory and petrol-blue), a soft chroma knee, a surface-only
//                highlight knee so nothing outshines a lamp, a shared ink black, and emissives
//                bent a little toward the one lamp temperature.
//   The glue works on the surface before the air, so the air (the shared "reverb") stays exactly
//   the colour of the sky behind it and far things dissolve into it without a seam.
// Additive light (halos, bulbs, beams): c = busLamp(c) for the hue bend only, and fade it yourself
// (or multiply by 1.-busAir(p,d).a). The sky dome is the backdrop and takes no bus, except that
// seen from the floor it wears busPit(dir.y), the same veil busAir fades the high walls into.
// A shader whose own fog is built from busAir (only paint.js) defines BUS_PAINT before the include,
// calls c=busSurface(c,p,N) (light + glue) before its fog, and its closing c=bus(c,p,N) is then
// a pass-through.
// Cost: ~40 ALU ops, no textures, no passes. busGLSL is fragment-only (it uses dFdx/dFdy).
//
// ── r6-eye (2026-12-17): one moving spotlight, the clock-tower eye's searchlight ─────────────────
//   busLight now ends with busSpot(): one cone test against three shared uniforms, so every surface
//   that goes through bus()/busSurface() (stone, cloth, leaves, people, cars, the glider) is lit by the
//   beam where it lands. Outside the cone the term is exactly zero (one dot product and a branch).
//     uniform vec4 busSpotP  xyz the lens (world), w the reach: metres along the axis to the first
//                            solid the beam meets (src/eye.js marches the collision world once a frame).
//                            Light fades out just past the reach, the cheap stand-in for a shadow.
//     uniform vec4 busSpotD  xyz unit beam direction, w cos(outer half-angle)
//     uniform vec4 busSpotC  rgb colour x intensity (all zero = off), w cos(inner half-angle)
//     uniform float busSpotW feat/eye-hunt: extra albedo-free share (0 = off), so the beam reads cold
//                            on a red-lit floor while it holds the courier
//   float busSpotAt(p)       0..1 beam irradiance at p, for additive or particle shaders that do not
//                            call bus() (rain, steam, sprites): c += busSpotC.rgb*busSpotAt(p)*k.
//   JS: busSpotUniforms holds the three shared {value} objects (src/eye.js writes them every frame);
//   busLink(scene) gives them to every ShaderMaterial whose fragment shader includes busGLSL. Call it
//   once after the scene is built (src/main.js does). A material built later and never linked reads
//   all-zero uniforms, which busSpot treats as off.
import {Vector4} from 'three'
import {seaGLSL} from './clouds.js'
import {floorAirGLSL,floorAirUniforms} from './floor-air.js' // floor-air: the Undercity's own air (see that file)
export const busSpotUniforms={busSpotP:{value:new Vector4(0,0,0,0)},busSpotD:{value:new Vector4(0,-1,0,.999)},busSpotC:{value:new Vector4(0,0,0,.9995)},busSpotW:{value:0}}
// far-field (2026-12-21): one cloud deck for everything. paint.js (stone) and greenery.js hide what
// lies in or under the deck with cloudSea(); every other bus() module (smoke, signs, cabins, cars,
// cloth, halos, props) used to skip it and floated crisp and dark over the clouds. busLink() now
// gives those materials the same cloudSea, folded into busAir(), so anything that goes through
// bus()/busVeil() or fades by busAir().a sinks into the deck exactly as the stone does.
// The deck code is clouds.js seaGLSL itself, renamed (busSea_*) so it never collides with a
// shader's own noise/clock. paint() hands over the shared paper and clock (busSeaShare).
const seaU={paper:null,clock:null}
export function busSeaShare(u){if(u?.paper&&u?.clock&&!seaU.paper){seaU.paper=u.paper;seaU.clock=u.clock}}
let seaSrc=null
function seaPrelude(){
 if(seaSrc)return seaSrc
 const src=`uniform sampler2D paper;uniform float clock;
 float gsn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return textureLod(paper,(i+f+.5)/256.,0.).r;}
 float gfbm(vec2 p){return .5*gsn(p)+.25*gsn(p*2.03+7.)+.125*gsn(p*4.1+13.)+.0625*gsn(p*8.3+29.);}
 `+seaGLSL
 seaSrc='#define BUS_SEA 1\n'+src.replace(/\b(paper|clock|gsn|gfbm|sea[A-Z]\w*|pitHaze|cloudSea|SEA_\w+)\b/g,'busSea_$1')+'\n'
 return seaSrc
}
export function busLink(root){
 let n=0
 const shared={...busSpotUniforms,...floorAirUniforms} // floor-air: busClock rides along
 root.traverse(o=>{for(const m of [].concat(o.material||[])){
  if(!m.isShaderMaterial||!String(m.fragmentShader).includes('VESPER_BUS'))continue
  let added=false
  for(const k in shared)if(m.uniforms[k]!==shared[k]){m.uniforms[k]=shared[k];added=true}
  // The deck, for shaders that do not already draw it themselves (paint.js, greenery.js).
  const fs=m.fragmentShader
  if(seaU.paper&&!fs.includes('#define BUS_PAINT')&&!fs.includes('vec4 cloudSea(')&&!fs.includes('#define BUS_SEA')){
   const at=fs.indexOf('#ifndef VESPER_BUS')
   if(at>=0){
    m.fragmentShader=fs.slice(0,at)+seaPrelude()+fs.slice(at)
    m.uniforms.busSea_paper=seaU.paper;m.uniforms.busSea_clock=seaU.clock;added=true
   }
  }
  if(added){m.needsUpdate=true;n++}
 }})
 return n
}
export const busGLSL=`
 #ifndef VESPER_BUS
 #define VESPER_BUS 1
 const vec3 BUS_KEY=vec3(.62,.13,.07);     // the red night sky, from above
 const vec3 BUS_BOUNCE=vec3(.55,.3,.12);   // amber street light, from below
 const vec3 BUS_LAMP=vec3(1.,.64,.32);     // the one lamp temperature
 const vec3 BUS_INK=vec3(.011,.014,.027);  // the one black
 const vec3 BUS_PETROL=vec3(.06,.125,.152); // the deep air
 const vec3 BUS_GLOOM=vec3(.15,.098,.058); // lamplit air on the floor (ember, not khaki)
 float busY(vec3 c){return dot(c,vec3(.3,.55,.15));}
 vec3 busFacing(vec3 p){
  vec3 X=cross(dFdx(p),dFdy(p));float l=length(X);
  vec3 N=l>1e-12?X/l:vec3(0.,1.,0.);
  return dot(N,cameraPosition-p)<0.?-N:N;
 }
 // r6-eye: the clock-tower eye's searchlight (see the header). Zero outside the cone.
 uniform vec4 busSpotP,busSpotD,busSpotC;
 uniform float busSpotW; // feat/eye-hunt: a plain white share of the beam, 0 except while the Eye holds the courier
 float busSpotAt(vec3 p){
  if(busSpotC.r+busSpotC.g+busSpotC.b<=0.)return 0.;
  vec3 v=p-busSpotP.xyz;float d=length(v);
  float k=dot(v,busSpotD.xyz)/max(d,1e-3);
  if(k<=busSpotD.w)return 0.;
  float cone=smoothstep(busSpotD.w,busSpotC.w,k);
  float reach=1.-smoothstep(busSpotP.w,busSpotP.w*1.08+6.,d);
  return cone*reach/(1.+d*d*3e-6);
 }
 // A strong cold light on whatever the colour already is: the lit colour stands in for albedo, with a
 // floor so black cloth and ink still show the disc.
 vec3 busSpot(vec3 c,vec3 p,vec3 N){
  float s=busSpotAt(p);
  if(s<=0.)return c;
  c=max(c,0.);
  vec3 l=normalize(busSpotP.xyz-p);
  float lam=.2+.8*max(dot(N,l),0.);
  vec3 alb=c*.8/(busY(c)+.35);          // what the surface would reflect: dark stays dark, ink stays legible
  vec3 r=c+busSpotC.rgb*(s*lam)*(alb+.02+busSpotW);
  // r6-eye follow-up: a shoulder instead of a clip, so a lit glider or wall keeps its detail
  float y0=busY(c),y=busY(r),k=max(y0,.5);
  return y>k?r*((k+(y-k)/(1.+(y-k)/.6))/y):r;
 }
 // 1. One key, one fill, one bounce.
 vec3 busLight(vec3 c,vec3 p,vec3 N){
  float m=max(c.r,max(c.g,c.b));
  float e=smoothstep(.5,.95,m);
  float near=1.-smoothstep(140.,560.,distance(p,cameraPosition));
 near=max(near,smoothstep(-160.,-130.,p.y)); // clear-air: far towers keep the same light as near ones (no colour shift)
  float open=smoothstep(-170.,230.,p.y);
  float floorL=1.-smoothstep(-325.,-160.,p.y);
  float up=max(N.y,0.),dn=max(-N.y,0.),sd=1.-abs(N.y);
  // The fill is what the sides see: petrol depth in the canyons, red night all round up high.
  float aloft=smoothstep(90.,330.,p.y);
  vec3 T=vec3(1.)+up*open*vec3(.42,-.04,-.16)
               +dn*(.55+.45*floorL)*(1.-.6*aloft)*vec3(.46,.14,-.18)
               +sd*mix(vec3(-.08,-.05,-.005),vec3(.16,-.03,-.1),aloft); // r5-air: less blue in the canyons
  // Above the cloud deck the key changes hands: the moon finds every crown that breaks the sea.
  float deck=smoothstep(440.,520.,p.y),mf=max(dot(N,vec3(-.527,.726,.441)),0.);
  T+=deck*mf*vec3(.3,.28,.38);
  vec3 A=(up*open*BUS_KEY+dn*(.45+.55*floorL)*BUS_BOUNCE+deck*mf*vec3(.68,.52,.54))*.016;
  vec3 r=mix(c,c*T+A,near*(1.-e));
  // r6-eye: the searchlight, where it lands. Only true emitters (m past 1) are spared: a glider lit
  // by its own lamps (m about .9) must still catch it.
  float es=smoothstep(1.,1.6,m);
  return es<1.?mix(r,busSpot(r,p,N),1.-es):r;
 }
 // The haze seen from the floor in a direction of elevation y: petrol-amber gloom toward the walls,
 // a dull ember straight up where the sky glows through (the sky dome's pit veil uses it too).
 // r5-air fix: warm umber toward the walls (was teal), dull ember overhead.
 // floor-air (Dec 2026): slate toward the walls, a dull ember overhead (was umber .36,.25,.17 all round).
 vec3 busPit(float y){return mix(vec3(.15,.155,.175),vec3(.27,.14,.11),smoothstep(.35,.97,y));}
 // r5-air: the floor air. Warm umber gloom close by, amber where the lamp pools add up further
 // off, fading up the walls into the pit haze (dyn: elevation of the view ray). Replaces the
 // Round 3 teal street fog; paint.js and greenery.js use the same function.
 // floor-air: cool slate near and far (was umber to amber); greenery.js still uses this.
 vec3 busStreet(float d,float dyn){
  vec3 sf=mix(vec3(.12,.12,.13),vec3(.11,.125,.15),smoothstep(25.,180.,d));
  return mix(sf,busPit(dyn),smoothstep(60.,260.,d)*smoothstep(.15,.6,dyn));
 }
 // r5-air: from the floor the slot of sky is a thin slit of distant light seen through 300 m of
 // haze. The dome keeps its own painted strokes (sky), desaturated by the haze and lifted toward
 // the zenith core, and falls off into the dull pit veil toward the walls. Used by sky() only.
 vec3 busSlit(vec3 d,vec3 sky){
  float core=smoothstep(.7,.999,d.y);core*=core;
  vec3 seen=mix(vec3(busY(sky)),sky,.25)*2.;      // the dome through the haze: greyed, lifted
  vec3 glow=mix(busPit(d.y),seen+vec3(.24,.14,.1),core*.9);
  return glow+vec3(.3,.17,.1)*core*core*core;      // a soft bright core, no hard rim
 }
 // 2. Shared air (r5-air, 2026-12-17). rgb: the colour of the air between the eye and p;
 //    a: how much of it lies there. d is the eye distance (paint.js passes a per-block value
 //    for far towers, so whole blocks step back as one painted plane).
 //    The air is a column of bands from the floor to the ceiling, each with its own density and
 //    in-scattered colour, integrated along the view ray front to back. So looking down, along and
 //    up from one height see different air, and the picture shifts continuously while diving:
 //      above the deck  thin, clear, moonlit: far crowns stay crisp;
 //      the deck        (cloudSea draws the cloud itself) a warm glowing band;
 //      upper city      the red night, the colour of the sky at the horizon, so far towers dissolve
 //                      into the sky behind them;
 //      mid city        plum, then petrol-dark: windows and lamps carry the light;
 //      deep shafts     thicker and darker going down, warming to the floor's amber lamp gloom.
 //    Beyond the district the air thickens into a veil (busOut), so the outskirts fall back as
 //    flat silhouette planes and the edge of the flight bounds reads as the end of the district.
 const float BUS_BY[10]=float[10](-325.,-250.,-160.,-60.,30.,120.,250.,430.,490.,820.);
 // floor-clarity (2026-12): the floor bands nearly clear too (were .0044,.0028,.0026,.0006), like the city above.
 // floor-air: the floor bands thinner (were .0072,.006,.0036); floorPocket() varies them in place
 // and floorLight() adds a ground mist (src/floor-air.js).
 // clear-air (2026-12-21): the mid and high bands nearly clear (were .0016,.0008,.00072,.0006,.0011,
 // .0003,.00007 from -60 up), so far towers keep their own colour and detail.
 const float BUS_BR[10]=float[10](.0004,.0003,.0003,.0002,.00012,.0001,.0001,.0003,.00008,.00004);
 // r5-air fix: the low bands lifted (warm umber-amber floor gloom, legible on a dim screen).
 // floor-air: the floor bands slate, not umber (were .3,.2,.12 / .31,.21,.13 / .15,.135,.125); warmth
 // comes from the fires and lamps (floorLight), cool from the shadowed distance.
 const vec3 BUS_BC[10]=vec3[10](vec3(.17,.178,.198),vec3(.15,.16,.185),vec3(.13,.13,.14),vec3(.12,.125,.135),
   vec3(.2,.13,.155),vec3(.34,.1,.08),vec3(.56,.1,.056),vec3(.44,.12,.075),vec3(.26,.09,.09),vec3(.12,.06,.085));
 // floor-air: the Undercity's pockets, glows and shafts (src/floor-air.js).
 ${floorAirGLSL}
 // clear-air (2026-12-21): 1 in the mid and high city (above about -130), 0 on the floor (below -160).
 // Every distance fade above the floor is multiplied out by it; the floor's own air is untouched.
 float busHighK(float y){return smoothstep(-160.,-130.,y);}
 // The district: x and z of the flight bounds (src/pilot.js BOUNDS).
 const vec4 BUS_DISTRICT=vec4(-450.,450.,-850.,70.);
 // Metres of the eye-to-p ray (length d) that run outside the district, below the cloud deck.
 float busOut(vec3 p,float d){
  vec3 E=cameraPosition;
  vec2 D=p.xz-E.xz;
  D=vec2(abs(D.x)<1e-3?1e-3:D.x,abs(D.y)<1e-3?1e-3:D.y);
  vec2 ta=(BUS_DISTRICT.xz-E.xz)/D,tb=(BUS_DISTRICT.yw-E.xz)/D;
  vec2 t0=min(ta,tb),t1=max(ta,tb);
  float i0=clamp(max(t0.x,t0.y),0.,1.),i1=clamp(min(t1.x,t1.y),0.,1.);
  float inside=max(0.,i1-i0);
  // Crowns standing up through the deck keep the clear upper air.
  return d*(1.-inside)*(1.-smoothstep(400.,520.,p.y));
 }
 // How bright the night sky is behind a view direction: the ember glow low over the long axis of
 // the district (north up the avenue, and back south over the terrace), dark crimson toward the
 // flanks and overhead. The upper air takes this, so far towers dissolve into the sky behind them
 // instead of glowing against a dark part of it.
 float busGlowAt(vec3 rd){
  float gr=length(vec2(rd.x+.045,(rd.y-.1)*1.5));
  return exp(-3.2*gr*gr);
 }
 // far-field: the cloud deck between the eye and p (rgb colour, a cover), exactly as paint.js lays
 // it over the stone. Zero when the eye is below the deck or the material was never linked (busLink).
 // Additive lights that do not take busAir() fade by it themselves: c*=1.-busSeaAt(p).a.
 vec4 busSeaAt(vec3 p){
  #ifdef BUS_SEA
   vec3 E=cameraPosition;
   if(E.y<=290.)return vec4(0.);
   float L=max(distance(p,E),1e-3);
   vec4 s=busSea_cloudSea(E,(p-E)/L,L);
   s.a=min(1.,s.a*smoothstep(290.,390.,E.y)*1.035);
   return s;
  #else
   return vec4(0.);
  #endif
 }
 // The band of the air column holding height y (band i runs from BUS_BY[i] to BUS_BY[i+1];
 // the lowest and highest run on without end).
 int busBand(float y){
  int b=0;
  for(int j=1;j<9;j++)b+=y>=BUS_BY[j]?1:0;
  return b;
 }
 // Band integration. q (0..1) steps the veil into a few flat planes (used by paint.js for blocks).
 vec4 busAirQ(vec3 p,float d,float q){
  vec3 E=cameraPosition;
  float L=max(distance(p,E),1e-3);
  float Py=E.y+(p.y-E.y)*d/L;            // the ray's end height, scaled to the given distance
  float dy=Py-E.y;dy=abs(dy)<1e-3?1e-3:dy;
  vec3 acc=vec3(0.);float T=1.;
  float glow=busGlowAt((p-E)/L);
  float skyK=mix(.36,1.,glow);
  // Looking along a canyon the eye runs past miles of lit windows, so the middle air glows a
  // luminous petrol-steel (the depth under the bridges in the opening view); looking down a
  // shaft it sees only the dark below. Steeper rays take less of the glow.
  float along=1.-smoothstep(.12,.6,abs(dy)/max(d,1e-3));
  float pk=-1.;                          // floor-air: the floor's density pocket on this ray, sampled once
  // far-field: visit only the bands the ray crosses, from the eye's band to the end's. The others
  // add nothing (t1<=t0 below); the loop still runs front to back, so the sum is the same.
  #ifdef FULL_DETAIL
  for(int k=0;k<9;k++){
   int i=dy<0.?8-k:k;                   // front to back
  #else
  int bE=busBand(E.y),span=abs(busBand(Py)-bE);
  for(int k=0;k<9;k++){
   if(k>span)break;
   int i=dy<0.?bE-k:bE+k;               // front to back
  #endif
   float lo=i==0?-1e5:BUS_BY[i],hi=i==8?1e5:BUS_BY[i+1];
   float ta=(lo-E.y)/dy,tb=(hi-E.y)/dy;
   float t0=clamp(min(ta,tb),0.,1.),t1=clamp(max(ta,tb),0.,1.);
   if(t1<=t0)continue;
   float ym=E.y+dy*.5*(t0+t1);
   float f=clamp((ym-BUS_BY[i])/(BUS_BY[i+1]-BUS_BY[i]),0.,1.);
   float tau=mix(BUS_BR[i],BUS_BR[i+1],f)*(t1-t0)*d;
   // floor-air: the floor bands take the drifting pockets (one sample, mid-segment of the first floor band met).
   if(i<2){if(pk<0.)pk=floorPocket(E+(p-E)*(d/L*.5*(t0+t1)));tau*=pk;}
   // Leave the first plane clear. Build density along each segment of the
   // sightline so a distant wall behind a bridge recedes into the lit air.
   float range=d*.5*(t0+t1);
   float airDepth=mix(.74,1.24,smoothstep(32.,176.,range));
   tau*=mix(1.,airDepth,smoothstep(-290.,-160.,ym)*(1.-busHighK(ym))); // clear-air: floor only (was up to 420)
   float a=1.-exp(-tau);
   vec3 col=mix(BUS_BC[i],BUS_BC[i+1],f)*mix(1.,skyK,smoothstep(60.,250.,ym));
   vec3 lum=mix(vec3(.08,.13,.15),vec3(.16,.26,.31),smoothstep(-220.,-50.,ym));
   col=mix(col,lum,along*smoothstep(-290.,-170.,ym)*(1.-smoothstep(-10.,90.,ym)));
   // floor-air: lamplit near air a touch warm, the shadowed distance cool.
   if(i<2)col*=mix(vec3(1.1,1.,.88),vec3(.9,.98,1.1),smoothstep(40.,220.,range));
   acc+=T*a*col;T*=1.-a;
  }
  // floor-air: firelight held in the smoke and shafts from above, premultiplied, with their own occlusion.
  vec4 fl=floorLight(p,d,pk<0.?1.:pk);
  acc=acc*(1.-fl.a)+fl.rgb;T*=1.-fl.a;
  vec3 fog=acc/max(1.-T,1e-4);
  // pass11-air: aerial perspective. Past the first 60 m each step back takes more of the air
  // behind it: ember toward the red skyline up high, lifted petrol along the canyon, amber over
  // the floor. Far blocks (q) step into flat ranks, so the city stacks into painted planes.
  {
   float ye=Py;
   float ar=max(d-60.0,0.)/220.0;
   float ah=1.-exp(-ar*(0.35+0.65*ar));
   float aq=(floor(ah*5.0)+smoothstep(.35,.65,fract(ah*5.0)))/5.0;
   ah=mix(ah,aq,q)*0.68;
   ah*=mix(0.45,1.,along)*(1.-smoothstep(430.,500.,ye))*(1.-smoothstep(200.,262.,-E.y));
   ah*=1.-busHighK(max(E.y,ye)); // clear-air: no aerial-perspective fade on the towers, only floor to floor
   vec3 ember=mix(vec3(.2,.045,.045),vec3(.46,.11,.06),glow);
   vec3 petrol=vec3(.11,.2,.245);
   vec3 amber=vec3(.32,.21,.125);
   vec3 ac=mix(amber,petrol,smoothstep(-290.,-170.,ye));
   ac=mix(ac,ember,smoothstep(-20.,200.,ye));
   // Looking down from height the air behind a block is the lamp-lit haze of the city below.
   float down=smoothstep(.08,.4,(E.y-ye)/max(d,1e-3));
   ac=mix(ac,vec3(.27,.14,.09),down*smoothstep(-170.,-20.,ye));
   float lay0=1.-T;
   fog=(fog*lay0+ac*ah)/max(lay0+ah,1e-4);
   T*=1.-ah;
  }
  float layer=1.-T;
  // The veil beyond the district: behind everything else on the ray. Its planes step lighter
  // toward the sky's glow as they recede, the first ranks darker and flat.
  float o=busOut(vec3(p.x,Py,p.z),d)*(1.-busHighK(max(E.y,Py))); // clear-air: no veil over the outskirts above the floor
  if(o>0.){
   float v=1.-exp(-.003*o);
   float vq=(floor(v*4.)+smoothstep(.3,.7,fract(v*4.)))*.25;
   v=mix(v,vq,q);
   // The first ranks beyond the edge go flat and dark, a wall of silhouettes; the ranks behind
   // them step lighter toward the sky's tone, like painted flats on a stage.
   float yv=clamp(p.y,-325.,430.);
   vec3 sky=mix(vec3(.05,.04,.05),vec3(.5,.095,.06)*skyK,smoothstep(-80.,300.,yv));
   // Kept darker than the sky behind them, so a far rank never glows against a dark cloud.
   vec3 vc=mix(vec3(.03,.022,.03),sky*.5,smoothstep(.4,.97,v));
   fog=mix(vc,fog,layer/max(layer+T*v,1e-4));
   layer+=T*v;
  }
  // On the floor: the street air (busStreet), fading up the walls to the pit haze of the sky slot.
  // r5-air: only once the eye is down among the lamps (was from -210), so a dive keeps the amber gloom.
  // floor-air: the floor's air is the banded air above (slate, pockets, glows, shafts) all the way
  // down, so a descent has no hand-over. Only steep rays up the walls fade into the pit veil of the
  // sky slot (busPit), as before, so the high stone meets the slot without a seam.
  float street=smoothstep(262.,306.,-E.y);
  if(street>0.){
   float dyn=(p.y-E.y)/max(d,1e-3);
   float up=smoothstep(.15,.6,dyn)*smoothstep(60.,300.,d)*street;
   fog=mix(fog,busPit(dyn),up);
   layer=max(layer,(1.-exp(-.0009*max(d-60.,0.)))*up);
  }
  #ifdef BUS_SEA
  // The cloud deck between the eye and p, as paint.js lays it over the stone (busLink).
  if(E.y>290.){
   vec4 s=busSeaAt(p);
   float na=1.-(1.-clamp(layer,0.,1.))*(1.-s.a);
   fog=(fog*clamp(layer,0.,1.)*(1.-s.a)+s.rgb*s.a)/max(na,1e-4);
   layer=na;
  }
  #endif
  return vec4(fog,clamp(layer,0.,1.));
 }
 vec4 busAir(vec3 p,float d){return busAirQ(p,d,0.);}
 // Lay the air over a colour: distance takes contrast and saturation first, then the air's colour.
 vec3 busVeil(vec3 c,vec4 air){
  c=mix(c,vec3(busY(c)),.5*air.a);
  return mix(c,air.rgb,air.a);
 }
 // 4. Emissives: bright stays bright, hue bends toward the shared lamp.
 vec3 busLamp(vec3 c){
  float m=max(c.r,max(c.g,c.b));
  return mix(c,BUS_LAMP*m,.16*smoothstep(.45,1.,m));
 }
 // 3. Glue.
 vec3 busGlue(vec3 c){
  c=max(c,0.);
  float m=max(c.r,max(c.g,c.b));
  float e=smoothstep(.56,.96,m);
  // Opponent plane: a=red-green, b=yellow-blue. The city's palette lies along one axis
  // (ember/oxblood/gold at ~36 degrees, petrol-blue opposite); stray greens and violets
  // lie across it, so the across component is shortened.
  float Y=(c.r+c.g+c.b)/3.;
  float a=c.r-c.g,b=.5*(c.r+c.g)-c.b;
  float pa=.809*a+.588*b,pw=(-.588*a+.809*b)*mix(.6,.75,e);
  // A soft knee on chroma: nothing is far more saturated than its neighbours unless it glows.
  float C=length(vec2(pa,pw)),K=.12+.9*Y;
  float k=C>K?mix((K+(C-K)*.45)/C,1.,e):1.;
  pa*=k;pw*=k;
  a=.809*pa-.588*pw;b=.588*pa+.809*pw;
  float s=(b+3.*Y)/1.5;
  c=max(vec3(.5*(s+a),.5*(s-a),3.*Y-s),0.);
  // A surface-only highlight knee: lit stone, ivory and lacquer stay below the lamps.
  m=max(c.r,max(c.g,c.b));
  float kn=m>.3?.3+(m-.3)/(1.+(m-.3)*3.):m;
  c*=mix(kn,m,e)/max(m,1e-4);
  // One black: the deepest darks of every module share the city's ink.
  float y=busY(c);
  c=mix(c,BUS_INK*(y/busY(BUS_INK)),.5*(1.-smoothstep(.004,.035,y)));
  return busLamp(c);
 }
 vec3 busSurface(vec3 c,vec3 p,vec3 N){return busGlue(busLight(c,p,N));}
 vec3 bus(vec3 c,vec3 p,vec3 N){
  #ifndef BUS_PAINT
   c=busSurface(c,p,N);
   c=busVeil(c,busAir(p,distance(p,cameraPosition)));
  #endif
  return c;
 }
 vec3 bus(vec3 c,vec3 p){
  #ifdef BUS_PAINT
   return c;
  #else
   return bus(c,p,busFacing(p));
  #endif
 }
 #endif
`
