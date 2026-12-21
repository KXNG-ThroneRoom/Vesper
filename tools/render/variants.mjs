// Source patches for the render lab (tools/render/lab.mjs). Each variant is a list of
// [file, find, replace] edits applied in memory while bundling src/main.js. src/ is never edited.
// A find string that is missing fails the build, so a patch can never silently do nothing.
//
// Variants:
//   lab        always on: hooks the lab needs (an albedo output switch in paint.js).
//   hdr        the frame target becomes RGBA16F (half float) instead of RGBA8. Nothing else.
//   lit        the energy fix for surfaces: a bright base colour is no longer treated as self-lit
//              (lightScene's `dark` and busLight's emissive guess only fire for true emitters,
//              max channel >= .9), and bus's per-surface highlight knee is lifted (the tone
//              mapper's job in an HDR frame).
//   tonemap    the finish pass: exposure + Khronos PBR Neutral instead of the hand curve, the
//              painterly grade (ink shadows, warm/cool split) kept after it in display space.
//   rainlit    rain streaks and curtains: no self-glow; light comes only from lamps, the
//              searchlight and a faint sky term, with a forward-scatter phase.
export const VARIANTS={
 lab:[
  ['paint.js',"  c=bus(c,world,N);        // r4-bus: the bus endpoint (paint lays in bus light, glue and air above)\n  gl_FragColor=vec4(c,1.);",
   "  c=bus(c,world,N);        // r4-bus: the bus endpoint (paint lays in bus light, glue and air above)\n  gl_FragColor=vec4(c,1.);\n  #ifdef LAB_ALBEDO\n  gl_FragColor=vec4(tone,1.);\n  #endif"],
 ],
 hdr:[
  ['lens.js',"const frame=new T.WebGLRenderTarget(1,1,{samples:0})","const frame=new T.WebGLRenderTarget(1,1,{samples:0,type:T.HalfFloatType})"],
  ['lens.js',"const lights=new T.WebGLRenderTarget(1,1,{depthBuffer:false})","const lights=new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:T.HalfFloatType})"],
 ],
 lit:[
  // lightScene: only true emitters (lamp globes, max channel >= .9) skip the light.
  ['lighting.js',"float dark=1.-smoothstep(.19,.58,max(old.r,max(old.b,old.g)));","float dark=1.-smoothstep(.9,.97,max(old.r,max(old.b,old.g)));"],
  // paint.js: gouache's 'bright' and the ENGINE keep use the same guess; leave them (they shape brush, not light).
  // bus: the same guess decides what busLight relights and what the glue's knee spares.
  ['bus.js',"  float e=smoothstep(.5,.95,m);\n  float near=","  float e=smoothstep(.9,.97,m);\n  float near="],
  ['bus.js',"  float kn=m>.3?.3+(m-.3)/(1.+(m-.3)*3.):m;","  float kn=m;"],
 ],
 tonemap:[
  ['lens.js',"   c=c*c/(c+.018);\n   float mx=max(c.r,max(c.g,c.b));\n   float sh=mx<.76?mx:.76+.24*(1.-exp(-(mx-.76)*4.2));\n   c*=sh/max(mx,1e-4);\n   c=mix(c,vec3(1.,.94,.82)*sh,.4*smoothstep(.9,1.,sh));",
   "   c=c*c/(c+.018);\n   c=labNeutral(c*labExposure);"],
  ['lens.js'," void main(){\n   vec3 c=puddles(texture2D(frame,st).rgb);",
   ` uniform float labExposure;
 // Khronos PBR Neutral (2024): linear in the mid-tones, a hue-preserving shoulder above .76.
 vec3 labNeutral(vec3 color){
   const float startCompression=.8-.04,desaturation=.15;
   float x=min(color.r,min(color.g,color.b));
   float offset=x<.08?x-6.25*x*x:.04;
   color-=offset;
   float peak=max(color.r,max(color.g,color.b));
   if(peak<startCompression)return color;
   const float d=1.-startCompression;
   float newPeak=1.-d*d/(peak+d-startCompression);
   color*=newPeak/peak;
   float g=1.-1./(desaturation*(peak-newPeak)+1.);
   return mix(color,newPeak*vec3(1.),g);
 }
 void main(){
   vec3 c=puddles(texture2D(frame,st).rgb);`],
  ['lens.js',"haze:{value:haze.texture},pixel:{value:new T.Vector2()}}","haze:{value:haze.texture},pixel:{value:new T.Vector2()},labExposure:{value:globalThis.labExposure??1}}"],
 ],
 // pbr: one light budget for every paint() surface (towers, buildings, civic, roads; not rail/terrace).
 // radiance = calibrated albedo x irradiance(moon + sky + bounce + lamps) + emission, computed in linear,
 // then re-encoded so the rest of the painterly pipeline (pigment, bus air, grade) runs unchanged.
 // The old lightScene's additive "painted light" (ink, cool, breath, ember) becomes albedo-multiplied light.
 pbr:[
  ['lighting.js',"vec3 lightScene(vec3 c, vec3 old, vec3 p, vec3 N, float dist, vec3 surfaceP){","vec3 lightSceneOld(vec3 c, vec3 old, vec3 p, vec3 N, float dist, vec3 surfaceP){"],
  ['lighting.js',"   return lit;\n   }`","   return lit;\n   }\n"+String.raw`
#ifndef LAB_MOON
#define LAB_MOON 0.42
#define LAB_SKY 0.10
#define LAB_BOUNCE 0.07
#define LAB_LAMP 2.2
#endif
vec3 labLin(vec3 c){return pow(max(c,0.),vec3(2.2));}
vec3 labEnc(vec3 c){return pow(max(c,0.),vec3(1./2.2));}
// The authored palette -> physical albedo: luminance mapped into .03..~.8 (no paint is blacker than
// soot or whiter than fresh plaster), chroma kept.
vec3 labAlbedo(vec3 c){
 vec3 l=labLin(c);float y=dot(l,vec3(.2126,.7152,.0722));
 float t=.03+.85*pow(y,.7);
 return l*(t/max(y,1e-5));
}
vec3 lightScene(vec3 c, vec3 old, vec3 p, vec3 N, float dist, vec3 surfaceP){
 #if defined(RAIL)||defined(TERRACE)
  return lightSceneOld(c,old,p,N,dist,surfaceP);
 #else
 float m=max(old.r,max(old.g,old.b));
 float emit=smoothstep(.9,.97,m);
 vec3 V=normalize(cameraPosition-p);
 float skyAO=cityAOAt(p+N*3.5);
 float light=exposed(p,N);
 float face=max(0.,dot(moon,N));
 float wet=smoothstep(.17,.78,n(surfaceP.xz*.26+vec2(.03,surfaceP.y*.033)))*mix(.22,1.,skyAO);
 float rim=pow(1.-max(0.,dot(N,V)),3.);
 float pool=smoothstep(.36,.58,massing(p)+.1*(wet-.5));
 float high=smoothstep(32.,177.,p.y);
 vec2 sh=lightShafts(p)*smoothstep(25.,110.,dist);
 vec3 alb=labAlbedo(c);
 // irradiance, scene units (1 = white card reads display white before the tone map)
 vec3 Emoon=vec3(.66,.72,.9)*LAB_MOON*light*face*(.3+.7*pool);
 float up=.5+.5*N.y,open=smoothstep(-170.,230.,p.y);
 vec3 Esky=mix(vec3(.30,.20,.20),vec3(.75,.24,.14),open)*LAB_SKY*up*mix(.15,1.,skyAO)*(.4+.6*open);
 float floorL=1.-smoothstep(-325.,-160.,p.y),abyss=1.-smoothstep(-260.,110.,p.y);
 vec3 Ebounce=mix(vec3(.25,.4,.45),vec3(.6,.38,.18),floorL)*LAB_BOUNCE*((1.-up)*(.5+.5*abyss)+.35*sh.x);
 vec3 Eember=vec3(.9,.25,.1)*LAB_SKY*.8*max(high*(.25+.75*pool),sh.y*smoothstep(-140.,40.,p.y))*mix(.08,1.,skyAO)*max(0.,.48+.52*N.x);
 vec3 Elamp=spill(p,N)*LAB_LAMP*(.8+.4*wet);
 vec3 rad=alb*(Emoon+Esky+Ebounce+Eember+Elamp);
 // a little wet sheen: specular of the sky and moon, not albedo-scaled
 rad+=vec3(.02,.025,.035)*wet*rim*LAB_SKY*4.*skyAO+vec3(.6,.65,.8)*LAB_MOON*.04*wet*light*face*rim;
 vec3 lit=labEnc(rad);
 edgeTint=mix(vec3(.045,.15,.19),vec3(.3,.08,.03),max(high,sh.y))*(.3+.7*light)*(.45+.55*pool)*.6+spill(p,N)*.3;
 return mix(lit,c,emit);
 #endif
}
`+"`"],
  // the bus relight is replaced by the light above (paint only); the searchlight and the glue stay, minus the per-surface knee
  ['paint.js',"  c=busSurface(c,world,N); // r4-bus","  c=busGlue(busSpot(c,world,N)); // r4-bus"],
  ['bus.js',"  float kn=m>.3?.3+(m-.3)/(1.+(m-.3)*3.):m;","  float kn=m;"],
 ],
 // near: per-pixel lights in WebGL2. The lab picks the 32 lamps that matter most near the eye each
 // frame (CPU, tools/render/lab-hooks.js) into a uniform array; every paint() surface loops over
 // them: inverse-square falloff with a smooth window, Lambert diffuse plus a wet GGX-ish glint.
 // The baked volumes keep the far field and soft fill (scaled down to avoid double counting).
 near:[
  ['main.js',"const u={beat:","const u={labLampP:{value:Array.from({length:32},()=>new T.Vector4(0,-1e5,0,1))},labLampC:{value:Array.from({length:32},()=>new T.Vector4())},beat:"],
  ['lighting.js',"vec3 lightScene(vec3 c, vec3 old, vec3 p, vec3 N, float dist, vec3 surfaceP){\n #if","uniform vec4 labLampP[32],labLampC[32];\nvec3 lightScene(vec3 c, vec3 old, vec3 p, vec3 N, float dist, vec3 surfaceP){\n #if"],
  ['lighting.js',"vec3 rad=alb*(Emoon+Esky+Ebounce+Eember+Elamp);",`vec3 El=vec3(0.),Es=vec3(0.);
 for(int i=0;i<32;i++){
  vec3 d=labLampP[i].xyz-p;float r2=dot(d,d),R=labLampP[i].w;
  if(r2>R*R)continue;
  vec3 L=d*inversesqrt(r2);
  float win=1.-r2/(R*R);win*=win;
  vec3 e=labLampC[i].rgb*win/(r2+1.)*(labLampC[i].w>.5?1.:mix(.12,1.,smoothstep(-.2,.3,L.y))); // street lamps throw down; floods (w=1) up
  El+=e*max(dot(N,L),0.);
  vec3 H=normalize(L+V);float nh=max(dot(N,H),0.);
  Es+=e*pow(nh,mix(18.,90.,wet))*(.04+.25*wet)*max(dot(N,L),0.)*4.;
 }
 vec3 rad=alb*(Emoon+Esky+Ebounce+Eember+Elamp*.6+El)+Es;`],
 ],
 // prepass: opaque depth first (one cheap depth-only draw of everything), then the full shading with
 // the depth already there, so the paint shader runs once per visible pixel instead of per overdraw.
 // Lab-grade: MeshDepthMaterial ignores custom vertex motion (posed trains, civic anim).
 prepass:[
  ['lens.js',"renderer.setRenderTarget(frame);renderer.render(scene,camera)",`renderer.setRenderTarget(frame)
   if(globalThis.labPrepass!==false){
    const pre=globalThis.__labPre??=Object.assign(new T.MeshDepthMaterial(),{colorWrite:false})
    const hid=[];scene.traverse(o=>{const m=Array.isArray(o.material)?o.material[0]:o.material;if(o.visible&&m&&(m.transparent||m.depthWrite===false||o.isPoints||o.isLine)){hid.push(o);o.visible=false}})
    scene.overrideMaterial=pre;renderer.render(scene,camera);scene.overrideMaterial=null;hid.forEach(o=>o.visible=true)
    renderer.autoClearDepth=false;renderer.render(scene,camera);renderer.autoClearDepth=true
   }else renderer.render(scene,camera)`],
 ],
 rainlit:[
  // Streaks: the base colour (a self-glow of .5,.72,.95 x weight) becomes a faint sky term; lamp light carries them.
  ['weather.js',"tint=weight*(mix(vec3(.5,.72,.95),vec3(.6,.64,.72),snow)+lamp*mix(2.4+6.*back,3.6+1.6*back,snow)+gold*vec3(3.2,1.34,.32));",
   "tint=weight*(mix(vec3(.05,.07,.1),vec3(.6,.64,.72),snow)+lamp*mix(3.+9.*back,3.6+1.6*back,snow)+gold*vec3(3.2,1.34,.32));"],
  ['weather.js',"vec3 c=busLamp((mix(vec3(.5,.74,1.),vec3(.62,.66,.75),rainSnow)+glow*3.2)*k);",
   "vec3 c=busLamp((mix(vec3(.05,.074,.1),vec3(.62,.66,.75),rainSnow)+glow*4.)*k);"],
 ],
}
