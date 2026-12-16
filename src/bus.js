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
 // 1. One key, one fill, one bounce.
 vec3 busLight(vec3 c,vec3 p,vec3 N){
  float m=max(c.r,max(c.g,c.b));
  float e=smoothstep(.5,.95,m);
  float near=1.-smoothstep(140.,560.,distance(p,cameraPosition));
  float open=smoothstep(-170.,230.,p.y);
  float floorL=1.-smoothstep(-325.,-160.,p.y);
  float up=max(N.y,0.),dn=max(-N.y,0.),sd=1.-abs(N.y);
  // The fill is what the sides see: petrol depth in the canyons, red night all round up high.
  float aloft=smoothstep(90.,330.,p.y);
  vec3 T=vec3(1.)+up*open*vec3(.42,-.04,-.16)
               +dn*(.55+.45*floorL)*(1.-.6*aloft)*vec3(.46,.14,-.18)
               +sd*mix(vec3(-.1,-.05,.03),vec3(.16,-.03,-.1),aloft);
  // Above the cloud deck the key changes hands: the moon finds every crown that breaks the sea.
  float deck=smoothstep(440.,520.,p.y),mf=max(dot(N,vec3(-.527,.726,.441)),0.);
  T+=deck*mf*vec3(.3,.28,.38);
  vec3 A=(up*open*BUS_KEY+dn*(.45+.55*floorL)*BUS_BOUNCE+deck*mf*vec3(.68,.52,.54))*.016;
  return mix(c,c*T+A,near*(1.-e));
 }
 // The haze seen from the floor in a direction of elevation y: petrol-amber gloom toward the walls,
 // a dull ember straight up where the sky glows through (the sky dome's pit veil uses it too).
 vec3 busPit(float y){return mix(vec3(.29,.43,.48),vec3(.29,.13,.115),smoothstep(.35,.97,y));}
 // 2. Shared air. rgb: the air's colour here; a: how much of it lies between the eye and p.
 //    d is the eye distance (paint.js passes a per-block value for far towers).
 vec4 busAir(vec3 p,float d){
  vec3 E=cameraPosition;
  float depth=-p.y;
  float low=smoothstep(0.,405.,depth);
  float high=smoothstep(-30.,160.,p.y);
  float layer=1.-exp(-.00076*max(0.,d-80.));
  vec3 fog=mix(vec3(.25,.167,.205),vec3(.62,.092,.052),high);
  // Keep the first rank of shafts cool against the warm distant silhouettes.
  float ridge=smoothstep(45.,175.,p.y)*(1.-smoothstep(590.,900.,d));
  fog=mix(fog,vec3(.095,.12,.23),ridge*.71);
  // The layered blue depths of the canyons...
  fog=mix(fog,vec3(.19,.42,.51),smoothstep(-20.,160.,depth));
  // ...going down into a deep petrol gloom, warming to lamplit amber at the floor (was a lit cyan).
  fog=mix(fog,BUS_PETROL,smoothstep(110.,240.,depth));
  fog=mix(fog,BUS_GLOOM,smoothstep(250.,330.,depth));
  layer+=(1.-layer)*low*.97;
  // Seen from above the roofs the abyss is not a lit aquarium: its haze goes dark.
  float aboveRoofs=smoothstep(280.,470.,E.y);
  fog=mix(fog,fog*vec3(.3,.2,.24)+vec3(.025,.008,.012),aboveRoofs*smoothstep(-40.,160.,depth));
  // On descent the nearby air clears before street lamps emerge.
  layer*=mix(1.,smoothstep(6.,150.,d),smoothstep(45.,200.,-E.y));
  // On the floor: close petrol air, lamplit amber gloom through the middle distance, and up the
  // walls the same dull ember as the slot of sky (busPit), so stone and sky meet in one value.
  float street=smoothstep(210.,304.,-E.y);
  if(street>0.){
   // Round 3 / Vesper-Flight street air: cool luminous teal through the near and middle
   // distance, fading to the ember pit haze up the walls and overhead.
   vec3 sf=mix(vec3(.13,.24,.32),vec3(.31,.46,.51),smoothstep(25.,180.,d));
   float dy=(p.y-E.y)/max(d,1e-3);
   sf=mix(sf,busPit(dy),smoothstep(60.,260.,d));
   fog=mix(fog,sf,street);
   layer=mix(layer,1.-exp(-.013*max(d-11.,0.)),street);
  }
  return vec4(fog,clamp(layer,0.,1.));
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
   vec4 air=busAir(p,distance(p,cameraPosition));
   c=mix(c,air.rgb,air.a);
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
