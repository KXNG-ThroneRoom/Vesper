import * as T from 'three'
import {randomSequence} from './batch.js'
import {assetsAvailable,loadKTX2} from './assets.js'

// A wraparound study in charcoal, painted once. The two sides of each drag
// leave different marks: a heavy heel, then parallel, broken bristle tips.
export function cloudCanvas(){
 const rand=randomSequence(927)
 const width=3072,height=768
 const canvas=document.createElement('canvas')
 canvas.width=width;canvas.height=height
 const ink=canvas.getContext('2d',{alpha:false})
 ink.fillStyle='#808080'
 ink.fillRect(0,0,width,height)

 function drag(x,y,span,thick,slope,bow,light,strength){
   const tail=rand()>.5?1:-1
   function tuft(start,end,offset,pressure,alpha){
     const path=new Path2D()
     for(let side=-1;side<=1;side+=2){
       for(let i=0;i<=12;i++){
         const t=start+(end-start)*(side<0?i:12-i)/12
         const s=t*2-1
         const v=slope*span*s*.5+bow*(s*s-1.)
         const r=Math.pow(Math.max(0,1-s*s),.46)
         const edge=r*(1-.48*s*tail)*(offset+pressure*side*(.71+rand()*.47))
         path.lineTo(span*s*.5,v+thick*edge)
       }
     }
     path.closePath()
     ink.globalAlpha=alpha*strength
     ink.fill(path)
     if(x<span/2||x>width-span/2){
       const shift=x<width/2?width:-width
       ink.translate(shift,0);ink.fill(path);ink.translate(-shift,0)
     }
   }
   ink.fillStyle=light?'#ffffff':'#000000'
   // Repeat only marks which cross the seam at the back of the sky.
   ink.save()
   ink.translate(x,y)
   tuft(0,1,0,.41,.39)
   for(let i=0;i<12;i++){
     const narrow=i>4
     tuft(rand()*.23,1-rand()*.26,(rand()-.5)*1.1,narrow?.018:.13,rand()*.47+.11)
   }
   ink.restore()
 }
 for(let layer=0;layer<3;layer++){
   const count=[190,520,1150][layer]
   for(let i=0;i<count;i++){
     const x=rand()*width, y=80+rand()*590
     const reach=(.24+rand()*.76)*[410,186,86][layer]
     const angle=x*Math.PI*2/width
     const slope=.23*Math.sin(angle*3+y*.004)-.16*Math.cos(angle*2)+.14*(rand()-.5)
     const thick=reach*(.09+.19*rand())
     const arc=(rand()-.5)*reach*.21
     const light=rand()<.44
     drag(x,y,reach,thick,slope,arc,light,[.57,.4,.28][layer])
   }
 }
 return canvas
}

// The study wraps round the sky and is clamped top and bottom; flipY stays false for both sources.
function dress(tex){
 tex.flipY=false
 tex.wrapS=T.RepeatWrapping;tex.wrapT=T.ClampToEdgeWrapping
 tex.colorSpace=T.NoColorSpace;tex.name='cloudStudy'
 return tex
}
export function cloudStudy(){return dress(new T.CanvasTexture(cloudCanvas()))}

const mark=state=>{if(typeof document!=='undefined')document.documentElement.dataset.clouds=state}

// r5-gpu: the baked cloud-deck height/density/flow field (deckField.ktx2, UASTC linear RGBA).
// Shared singleton so every material that includes seaGLSL samples the same texture. Over
// file:// or on failure deckOn stays 0 and the procedural deck is untouched.
let deckShared=null
export function deckFieldUniform(){
 if(deckShared)return deckShared
 const dummy=new T.DataTexture(new Uint8Array([128,128,128,255]),1,1);dummy.needsUpdate=true
 deckShared={deckField:{value:dummy},deckOn:{value:0}}
 const markDeck=s=>{if(typeof document!=='undefined')document.documentElement.dataset.deck=s}
 if(!assetsAvailable()){markDeck('procedural');return deckShared}
 markDeck('placeholder')
 loadKTX2('textures/deckField.ktx2').then(tex=>{
  if(!tex){markDeck('procedural-fallback');return}
  tex.flipY=false
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.colorSpace=T.NoColorSpace
  tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter
  tex.needsUpdate=true
  const old=deckShared.deckField.value
  deckShared.deckField.value=tex;deckShared.deckOn.value=1
  markDeck('ktx2')
  old.dispose?.()
 }).catch(()=>markDeck('procedural-fallback'))
 return deckShared
}

// The sky's clouds uniform. Over file:// the study is painted synchronously, as before.
// Over HTTP a 1×1 #808080 (the study's ground) stands in for frame 0 and the pre-baked
// KTX2 is swapped in when it arrives, or the study is painted on the CPU if the load fails.
// Needs initAssets(renderer) to have run first.
export function cloudsUniform(){
 if(!assetsAvailable()){mark('procedural');return {value:cloudStudy()}}
 const uniform={value:new T.DataTexture(new Uint8Array([128,128,128,255]),1,1)}
 uniform.value.needsUpdate=true
 mark('placeholder')
 uniform.ready=loadKTX2('textures/cloudStudy.ktx2').then(tex=>{
  const old=uniform.value
  uniform.value=tex?dress(tex):cloudStudy()
  mark(tex?'ktx2':'procedural-fallback')
  old.dispose()
  return uniform.value
 })
 return uniform
}

// The cloud sea (atmos, 2026-12-15; sculpted and lit by r3-clouds, 2026-12-15). One deck of
// cloud fixed in the world between y≈428 and 486. The rich live above it. It is not a mesh:
// every painted surface and the sky dome ask the same question — how much of the deck lies
// between the eye and here, and what colour is it — so tower crowns pierce it with a soft
// collar, the city below is only sensed from altitude, and sky and stone meet in one value.
// Three readings of the same volume, chosen by where the eye is:
//  above  — billowed tops lit by the moon, rimmed by the ember horizon, the city's warmth
//           bleeding up through thin patches and glowing in the rifts;
//  inside — a short marched walk through world-fixed wisps (10 steps), so banks pass the
//           glider and towers fade in and out;
//  below  — the underside as a low ceiling, lumpy and lit warm from the streets.
// Requires the `noise` chunk (gsn, gfbm, n, clock).
export const seaGLSL=`
 uniform sampler2D deckField;
 uniform float deckOn;
 const float SEA_LO=428.,SEA_HI=486.;
 const vec3 SEA_HAZE=vec3(.42,.085,.05);   // the ember horizon seen from above the deck
 // r5-air: above the deck the moon is the key, so the crowns are cold silver and the folds
 // deep ink-violet; the ember stays on the horizon, the rims and the rifts (was a rose wash).
 const vec3 SEA_ROSE=vec3(.6,.53,.6);       // moonlit crowns of the billows
 const vec3 SEA_MAUVE=vec3(.17,.105,.16);    // the body of the tops, lit by the red night
 const vec3 SEA_DUSK=vec3(.025,.024,.055);  // folds in the deck
 const vec3 SEA_EDGE=vec3(.6,.14,.065);    // where deck and sky meet
 const vec3 SEA_RIM=vec3(1.,.36,.14);      // the horizon glow caught on a billow's edge
 const vec3 SEA_GLOW=vec3(1.,.48,.16);     // city light rising through the deck
 const vec3 SEA_MOON=vec3(-.75,1.,.42)*.7546; // normalize(moon)
 // r4-air: the whole deck rides the shared wind. Fixed bearing (the wind's mean heading toward
 // the east-north-east, so no uniform is needed here); the deck slides 3.2 m/s, the loose wisps
 // inside it 6 m/s. A pattern at p moves toward +SEA_DIR when the lookup is shifted by -drift.
 const vec2 SEA_DIR=vec2(.924,-.383);
 vec2 seaDeck(vec2 xz){return xz-SEA_DIR*3.2*clock;}
 vec2 seaP(vec2 xz){return seaDeck(xz)*.0021;}
 // Coverage: 1 a solid bank, 0 an open rift. Rifts gather over the district and the
 // deck closes beyond the flight bounds, hiding the edge of the world.
 float seaCover(vec2 xz){
  vec2 p=seaP(xz);
  vec2 w=vec2(.65*gsn(p*.7+3.)+.35*gsn(p*1.45+8.),.65*gsn(p*.7+vec2(31.,17.))+.35*gsn(p*1.45+vec2(5.,40.)))-.5;
  vec2 q=p+1.2*w;
  float e=.66*gfbm(q+5.)+.34*gfbm(q*2.7+w*2.+40.);
  vec2 o=(xz-vec2(0.,-390.))/vec2(620.,660.);
  float far=smoothstep(.7,1.3,length(o));
  float c=clamp(.76+2.7*(e-.47)+.6*far,0.,1.);
  // r5-gpu: where the baked deck field is loaded its density drives the banks and rifts,
  // eroded by the drifted field itself (two octaves at different scales) to break the old smooth wash.
  if(deckOn>.5){
   vec2 fuv=fract(seaDeck(xz)*.00155+vec2(.23,.41));
   vec4 f=texture2D(deckField,fuv);
   vec4 f2=texture2D(deckField,fract(fuv*2.37+vec2(.11,.73)+f.ba*.03));
   // The field perturbs the procedural cover (banks and rifts) rather than replacing it, so
   // the district never opens onto bare geometry.
   c=clamp(c+(f.g-.5)*.34,0.,1.);
   c=clamp(c+.10*far,0.,1.);
  }
  return c;
 }
 // Height of the cloud tops in metres: rounded heaps of ~150, 55 and 20 m riding on the swell.
 // 1-(2n-1)^2 makes domes with creases between them rather than ridges.
 float seaPuff(vec2 g,float c,float detail){
  vec2 g1=mat2(.8,.6,-.6,.8)*g*.0067,g2=mat2(.34,-.94,.94,.34)*g*.019,g3=mat2(-.5,.87,-.87,-.5)*g*.052;
  float b1=2.*gsn(g1+3.)-1.,b2=2.*gsn(g2+9.)-1.,b3=2.*gsn(g3+21.)-1.;
  b1=1.-b1*b1;b2=1.-b2*b2;b3=1.-b3*b3;
  float h=40.*c+(38.*b1+10.*b2*detail+3.*b3*detail)*smoothstep(.3,.7,c);
  // r5-gpu: the baked field's height channel gives crowns and creases their grouping; a
  // finer warped tap of the same field adds erosion so the deck stops reading smooth from above.
  if(deckOn>.5){
   vec2 fuv=fract(g*.00155+vec2(.23,.41));
   vec4 f=texture2D(deckField,fuv);
   float crown=smoothstep(.3,.7,c);
   // Group the swell into the field's crowns and troughs; kept gentle so the soft procedural
   // billows read as painted cloud rather than contoured terrain.
   h+=(f.r-.5)*19.*crown;
  }
  return h;
 }
 // Warm pools of city light under the deck: brighter over the district's lit quarters.
 float seaPool(vec2 xz){
  return (.45+.9*gsn(xz*.0045+vec2(7.,3.)))*(1.-.5*smoothstep(500.,1100.,length(xz-vec2(0.,-300.))));
 }
 // From the abyss floor, the haze in a direction of elevation y: teal toward the walls,
 // a dull ember straight up where the sky glows through. Shared by stone and sky so
 // that, seen from the bottom, the two meet in one value.
 vec3 pitHaze(float y){return mix(vec3(.36,.25,.17),vec3(.29,.15,.115),smoothstep(.35,.97,y));} // r5-air: = busPit

 // Inside the deck: march ten geometric steps (3 m to ~170 m) through a world-fixed field of
 // wisps, then let the rest of the ray take a uniform bank. Returns colour and coverage.
 vec4 seaInside(vec3 ro,vec3 rd,float tEnd,float c){
  float ry=abs(rd.y)<1e-4?1e-4:rd.y;
  float tx=rd.y>0.?(SEA_HI-ro.y)/ry:(SEA_LO-ro.y)/ry;
  float tMax=min(tEnd,tx);
  float pool=seaPool(ro.xz);
  vec3 acc=vec3(0.);float T=1.;
  float t=0.,next=3.;
  for(int i=0;i<10;i++){
   float e=min(next,tMax);
   if(e<=t)break;
   float dt=e-t;vec3 p=ro+rd*(t+.5*dt);
   float h=clamp((p.y-SEA_LO)/(SEA_HI-SEA_LO),0.,1.);
   vec2 q=(p.xz-SEA_DIR*6.*clock)*.021+vec2(.031,-.017)*p.y;
   float w=.6*gsn(q)+.4*gsn(q*2.9+vec2(.06*p.y,13.));
   // r5-air: the wisps lean along the wind in a few broad sweeps, not fine combed hair.
   vec2 qs=vec2(dot(q,SEA_DIR),dot(q,vec2(-SEA_DIR.y,SEA_DIR.x)));
   w+=.14*(gsn(qs*vec2(.7,1.8)+5.)-.5);
   float prof=smoothstep(0.,.22,h)*(1.-smoothstep(.72,1.,h));
   float d=smoothstep(.42,.6,w)*prof*(.45+.55*c);
   float sigma=.0015+.04*d;
   // Lit warm from the streets below, rose-violet toward the top; thick cores sit darker.
   vec3 col=mix(vec3(.5,.17,.08)*pool,vec3(.34,.17,.24),smoothstep(.15,.95,h));
   // r5-air: the city glows up through the deck: looking down the murk is warm and lit,
   // looking up it is the cooler, dimmer moonlit top.
   col*=mix(vec3(1.35,1.05,.8),vec3(.72,.74,.95),smoothstep(-.7,.7,rd.y));
   // Wisps scatter the light: their thin edges glow, their cores hold a shadow, and the
   // further banks sink into a darker, warmer murk, so the deck has layers rather than a fog.
   float edge=d*(1.-smoothstep(.56,.75,w));
   col*=.5+.9*edge+.25*d;
   col=mix(col,vec3(.2,.06,.06)*pool,smoothstep(25.,260.,t)*.6);
   float a=1.-exp(-sigma*dt);
   acc+=T*a*col;T*=1.-a;
   t=e;next*=1.68;
  }
  if(t<tMax){
   float a=1.-exp(-.006*(tMax-t)*(.5+.5*c));
   float h=clamp((ro.y+rd.y*tMax-SEA_LO)/(SEA_HI-SEA_LO),0.,1.);
   acc+=T*a*mix(vec3(.24,.075,.06)*pool,vec3(.22,.1,.15),h)*mix(vec3(1.3,1.05,.8),vec3(.7,.72,.95),smoothstep(-.7,.7,rd.y));T*=1.-a;
  }
  return vec4(acc/max(1.-T,1e-4),1.-T);
 }

 // rgb: the deck's colour along the ray; a: how much of what lies behind it is hidden.
 vec4 cloudSea(vec3 ro,vec3 rd,float tEnd){
  float ry=abs(rd.y)<1e-4?1e-4:rd.y;
  float ta=(SEA_LO-ro.y)/ry,tb=(SEA_HI-ro.y)/ry;
  float t0=max(0.,min(ta,tb)),t1=min(tEnd,max(ta,tb));
  if(t1<=t0)return vec4(0.);
  vec3 m=ro+rd*t0;
  float c=seaCover(m.xz);
  float top=SEA_HI-50.*(1.-c),bot=SEA_LO+22.*(1.-c);
  float above=step(top,ro.y),below=step(ro.y,bot);
  // Anywhere within the slab the eye is in the volume, thin or thick, so the walk through is continuous.
  if(ro.y>SEA_LO+2.&&ro.y<SEA_HI-2.)return seaInside(ro,rd,tEnd,c);
  above=step(SEA_HI-2.,ro.y);below=1.-above;
  // Find the surface the eye meets: let the deck's top sink into its rifts and look again.
  m=ro+rd*max(0.,((above>0.?top:bot)-ro.y)/ry);c=seaCover(m.xz);top=SEA_HI-50.*(1.-c);bot=SEA_LO+22.*(1.-c);
  ta=(bot-ro.y)/ry;tb=(top-ro.y)/ry;
  float s0=max(0.,min(ta,tb)),s1=min(min(tEnd,max(ta,tb)),s0+2400.);
  float L=max(0.,s1-s0);
  float dens=smoothstep(.26,.5,c);
  float detail=exp(-s0*.0008);
  vec2 g=seaDeck(m.xz);
  // The normal's footprint widens with distance, so far billows soften instead of shimmering.
  float ep=7.+s0*.008;
  float pool=seaPool(m.xz);
  float thin=1.-smoothstep(.38,.82,c);
  vec3 col;float a;
  if(above>.5){
   a=1.-exp(-.1*L*dens);
   // Looking down through a rift the city lies in glowing haze, never bare.
   float endY=ro.y+rd.y*min(tEnd,1e5);
   float gap=.5*(1.-smoothstep(bot-80.,bot,endY));
   a=1.-(1.-a)*(1.-gap);
   // Soft collar: whatever stands in the deck sinks into it over ~30 m, never a cut edge.
   // It takes the cover a ray straight through the deck would get, so a roof inside it is no patch.
   float aFull=1.-.5*exp(-.1*min((top-bot)/abs(ry),2400.)*dens);
   a=max(a,aFull*smoothstep(top-3.,top-32.,endY));
   vec3 hx=vec3(seaPuff(g,c,detail),seaPuff(g+vec2(ep,0.),c,detail),seaPuff(g+vec2(0.,ep),c,detail));
   vec3 N=normalize(vec3(hx.x-hx.y,ep*1.7,hx.x-hx.z));
   float puff=clamp((hx.x-40.*c)/34.,0.,1.);   // 0 in a crease, 1 on a crown
   vec2 gb=mat2(.8,.6,-.6,.8)*g*.0067;float big=2.*gsn(gb+3.)-1.;big=1.-big*big;
   // Light wraps round the heaps (cloud is not stone); the creases stay dim but luminous.
   float moonK=clamp(dot(N,SEA_MOON)*.75+.25,0.,1.);
   float crown=smoothstep(.1,.95,mix(puff,big,.6));
   float lit=moonK*moonK*moonK*(.3+.7*crown)+.1*crown;
   // r5-air: painted like the dome overhead: a few broad strokes (~70 m across, ~170 m long)
   // swept along the wind and bent round the heaps, their values grouped into three tones,
   // lit crown, body and shadowed trough, with soft edges lost on one flank and found on another.
   vec2 gw=g*.01;gw+=1.2*vec2(gfbm(gw*.45+3.),gfbm(gw*.45+vec2(31.,17.)))-.55;
   vec2 flowDir=SEA_DIR;
   if(deckOn>.5){
    vec4 f=texture2D(deckField,fract(g*.00155+vec2(.23,.41)));
    flowDir=normalize(f.ba*2.-1.+vec2(1e-4)); // strokes follow the baked flow field
   }
   vec2 sp=vec2(dot(gw,flowDir),dot(gw,vec2(-flowDir.y,flowDir.x)));
   float sweep=gfbm(sp*vec2(.6,1.4)+5.);
   float v=mix(lit,sweep*1.25-.1,.3);
   float soft=mix(.07,.2,gsn(gw*1.3+70.));
   float t1=smoothstep(.3-soft,.3+soft,v),t2=smoothstep(.58-soft*.7,.58+soft*.7,v);
   lit=mix(lit,.1+.4*t1+.45*t2,.4);
   col=mix(SEA_DUSK,SEA_MAUVE,smoothstep(0.,.35,lit));
   col=mix(col,SEA_ROSE,smoothstep(.35,.95,lit));
   // Creases between heaps hold a cool shadow; it lifts with distance as the forms merge.
   col*=mix(.5+.5*crown,1.,.6*(1.-detail));
   // Rim: the edges of the heaps that turn away from the eye catch the ember horizon.
   float facing=clamp(dot(N,-rd),0.,1.);
   float rim=pow(1.-facing,3.)*smoothstep(.05,.45,length(N.xz));
   col+=SEA_RIM*rim*(.15+.45*crown)*dens*(.4+.6*detail);
   // Thin cloud glows from within, warm, where the city's light comes up through it.
   col+=SEA_GLOW*pool*(.05+.3*thin*thin)*(1.-.6*puff)*smoothstep(.15,.4,c);
   // A soft bristle of drift across the crowns, kept faint so it never smears the forms.
   vec2 sw=vec2(.9*g.x-.43*g.y,.43*g.x+.9*g.y)*.02;
   col*=1.+.05*(gsn(sw*vec2(.5,1.4))-.5)*detail*puff; // r5-air: broad, no fine hair
   // In the rifts: the city's amber haze, deepest at the centre, a hot lip where light spills.
   float lip=smoothstep(.22,.36,c)*(1.-smoothstep(.36,.52,c));
   // The rift's haze is patchy, like lit quarters seen through smoke, not a flat wash.
   float quarters=gsn(m.xz*.03+vec2(3.,9.));
   vec3 riftC=mix(vec3(.3,.11,.055),vec3(.13,.045,.04),smoothstep(.0,.3,c))*pool*(.6+.8*quarters);
   col=mix(col,riftC,1.-dens);
   col+=SEA_GLOW*lip*.28*pool;
   // Toward the horizon the tops take the ember glow on their backs.
   float graze=pow(1.-abs(rd.y),5.);
   col=mix(col,SEA_HAZE*(.9+.7*lit)+SEA_RIM*.12*rim,graze*.7*dens);
  }else{
   // The low ceiling from under it: lumpy undersides (mammatus) lit warm from the streets.
   a=1.-exp(-.08*L*dens);
   a=max(a,.5*smoothstep(.15,.45,c));
   // At grazing angles the ceiling dissolves into the painted horizon, so there is no seam.
   a*=smoothstep(.0,.09,rd.y);
   vec2 gu=g*1.4+vec2(17.,5.);
   vec3 hx=vec3(seaPuff(gu,c,detail),seaPuff(gu+vec2(ep,0.),c,detail),seaPuff(gu+vec2(0.,ep),c,detail));
   vec3 N=normalize(vec3(hx.x-hx.y,-ep*.9,hx.x-hx.z));
   float puff=clamp((hx.x-40.*c)/34.,0.,1.);
   // The streets light the bellies from below and a little from the brighter south-west.
   float up=clamp(dot(N,vec3(-.34,-.9,.27))*.8+.2,0.,1.);
   float warm=up*up*(.2+.8*puff)*pool;
   col=mix(vec3(.07,.02,.034),vec3(.5,.16,.065),clamp(warm,0.,1.)*(.6+.4*dens));
   // A few hot pools straight above the brightest lit quarters.
   col+=SEA_GLOW*.12*pool*pool*puff*puff*dens;
   // Thin places let the red night through, dark and smouldering.
   col=mix(col,vec3(.22,.035,.04),(1.-dens)*.7);
  }
  // Distance lays the ember haze over it, so the deck meets the horizon without a line.
  // From under the deck the far ceiling sinks into the same dark ember as the sky below the horizon.
  col=mix(col,above>.5?SEA_HAZE:vec3(.16,.045,.04),1.-exp(-(above>.5?.0004:.0011)*s0));
  col=mix(col,SEA_EDGE,smoothstep(.9,1.,1.-exp(-.00042*s0))*above);
  return vec4(col,a);
 }
`
