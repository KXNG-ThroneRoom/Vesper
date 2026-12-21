import {pigmentGLSL} from './pigment.js'
import {cloudsUniform,seaGLSL} from './clouds.js'
import {hotel} from './hotel.js'
import {finish} from './surface.js'
import {glass} from './glass.js'
import {illumination} from './lighting.js'
import {stone} from './stone.js'
import * as T from 'three'
import {randomSequence} from './batch.js'
import {busGLSL,busSeaShare} from './bus.js'
import {reflectU,reflectGLSL} from './reflection.js' // the captured city, for gloom()
import {archGLSL} from './avenue.js'
import {GOLD,goldGLSL} from './gold.js' // the one city gold, shared with src/statuary.js

export function brush(){
 const r=randomSequence(57), data=new Uint8Array(256*256*4)
 for(let i=0;i<data.length;i++)data[i]=256*r()
 const tex=new T.DataTexture(data,256,256)
 tex.wrapS=tex.wrapT=T.RepeatWrapping
 tex.minFilter=T.LinearMipMapLinearFilter; tex.magFilter=T.LinearFilter
 tex.generateMipmaps=true; tex.needsUpdate=true
 return tex
}
export const noise=`
 uniform sampler2D paper;
 uniform float clock;
 float n(vec2 p){return texture2D(paper,p/256.).r;}
 float wash(vec2 p){
  return .48*n(p)+.27*n(p*2.12)+.14*n(p*4.4)+.075*n(p*9.3)+.035*n(p*19.);
 }
 // Smooth-edged value noise for large painted shapes: no bilinear creases when magnified.
 // Sampled at the top level: the cell seams would otherwise jump mip levels and draw a lattice.
 float gsn(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return textureLod(paper,(i+f+.5)/256.,0.).r;
 }
 float gfbm(vec2 p){
  return .5*gsn(p)+.25*gsn(p*2.03+7.)+.125*gsn(p*4.1+13.)+.0625*gsn(p*8.3+29.);
 }
 // One broad sweep of the brush shared by the whole city, leaning on the
 // diagonal, so neighbouring towers group into a few connected masses.
 float massing(vec3 p){
  vec2 s=vec2(p.x*.82+p.z*.57+p.y*.3,p.y*.95-p.x*.2);
  return gfbm(s*.0062+vec2(5.,11.));
 }
 float shaftHash(float x){return fract(sin(x*127.1+11.3)*43758.5453);}
 // Fixed in the world: cool shafts stand up out of the abyss, ember shafts
 // lean down from the clouds. Few, soft-sided, brushed along their length.
 vec2 lightShafts(vec3 p){
  float a=(p.x*.86+p.z*.5+p.y*.1)/150.,ia=floor(a),ha=shaftHash(ia);
  float wa=.035+.06*shaftHash(ia+9.);
  float cool=step(.45,ha)*(1.-smoothstep(.35*wa,wa,abs(fract(a)-.5-.3*(ha-.5))));
  cool*=(.45+.75*gsn(vec2(p.y*.011,ia*7.)))*(1.-smoothstep(-200.,170.,p.y));
  float b=(p.x*.62-p.z*.35-p.y*.7)/210.,ib=floor(b),hb=shaftHash(ib+17.);
  float wb=.05+.07*shaftHash(ib+5.);
  float ember=step(.52,hb)*(1.-smoothstep(.3*wb,wb,abs(fract(b)-.5-.3*(hb-.5))));
  ember*=(.4+.8*gsn(vec2(p.y*.009+3.,ib*5.)))*smoothstep(-160.,120.,p.y);
  return vec2(cool,ember);
 }
`
export function sky(uniforms){
 const g=new T.SphereGeometry(3600,32,16)
 const mat=new T.ShaderMaterial({uniforms:{...uniforms,clouds:cloudsUniform()},side:T.BackSide,depthWrite:false,
 vertexShader:`varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:noise+seaGLSL+busGLSL+`
 uniform sampler2D clouds;
 uniform vec3 moon;
 varying vec3 v;
 void main(){
  vec3 d=normalize(v);
  // The sky knows where the eye is. In the canyon it is the painted ceiling; climbing
  // toward the deck its masses swell overhead; above y≈480 the deck lies below as a
  // cloud sea under a clear dark night; down in the abyss it is a slot seen through haze.
  float H=cameraPosition.y;
  float aloft=smoothstep(445.,500.,H),nearing=smoothstep(240.,430.,H);
  float pit=1.-smoothstep(-280.,-110.,H);
  // A cloud deck in true perspective: broad masses overhead that flatten
  // and stack toward the ember horizon, as on a painted backdrop. Below the horizon
  // the projection is mirrored rather than clamped, so nothing smears into streaks.
  vec2 p=d.xz*mix(1.,.45,nearing)/(abs(d.y)+.34);
  p+=clock*vec2(.0045,.0012);
  vec2 w=vec2(gfbm(p*.55+3.),gfbm(p*.55+vec2(31.,17.)))-.47;
  vec2 q=p+1.25*w;
  vec2 s=vec2(.94*q.x-.34*q.y,.34*q.x+.94*q.y); // the sweep of the brush
  float big=gfbm(s*vec2(.5,1.15));
  float mid=gfbm(s*vec2(1.5,3.6)+big*1.6+40.);
  float lee=gfbm((s+vec2(.05,.2))*vec2(.5,1.15));
  float mass=big*.7+mid*.3;
  // One heavy bank of smoke leans in from the left; the right stays open.
  mass+=.22*(gfbm(p*.19+vec2(11.,4.))-.47)-.045*d.x*(1.-max(d.y,0.))+.07*nearing;
  float bristle=.6*n(s*vec2(5.,64.)+big*3.)+.4*n(s*vec2(11.,170.));
  // Three grouped values. Edges are lost on one flank and found on another,
  // and break up where the brush runs dry.
  float soft=mix(.02,.11,gsn(q*.8+70.));
  float e=mass+.045*(bristle-.5);
  float t1=smoothstep(.43-soft,.43+soft,e);
  float t2=smoothstep(.52-soft*.6,.52+soft*.6,e+.03*(mid-.47));
  float gr=length(vec2(d.x+.045,(d.y-.1)*1.5));
  vec3 open=mix(vec3(1.,.36,.13),vec3(.8,.1,.065),smoothstep(0.,.42,gr));
  open=mix(open,vec3(.42,.03,.05),smoothstep(.3,1.05,gr));
  open=mix(open,vec3(.12,.014,.04),smoothstep(.45,1.,d.y));
  vec3 body=mix(vec3(.4,.055,.04),vec3(.15,.018,.04),smoothstep(.05,.75,gr));
  vec3 core=mix(vec3(.16,.022,.035),vec3(.055,.01,.03),smoothstep(0.,.6,gr));
  vec3 c=mix(open,body,t1*.9);
  c=mix(c,core,t2*.92);
  // Bellies facing the glow catch it.
  float under=clamp((big-lee)*7.,0.,1.)*t1;
  c+=vec3(.75,.2,.05)*under*(1.-.55*t2)*exp(-1.6*gr)*.55;
  // City light reaches the low ceiling over the northern ridge. Colour the
  // undersides of the moving clouds in that direction, preserving dark folds.
  vec2 north=vec2(d.x+.065,(d.y-.295)*1.85);
  float backlight=smoothstep(.45,.91,-d.z)*exp(-4.2*dot(north,north));
  c+=vec3(.62,.089,.025)*backlight*(.47+.53*t1-.7*t2)*(.9+.46*under);
  c*=1.+.22*(bristle-.5)*(.4+.6*t1)+.24*(gfbm(q*2.7+5.)-.47);
  // Under the horizon: the abyss haze from inside the canyon, dark ember once above the roofs.
  // r4-bus: the deep air is petrol gloom now, not a lit cyan (critic #3).
  vec3 beneath=mix(mix(vec3(.19,.36,.43),BUS_PETROL,smoothstep(-.25,-.7,d.y)),vec3(.12,.035,.042),smoothstep(110.,400.,H));
  c=mix(c,beneath,1.-smoothstep(-.48,.056,d.y));
  // Unroll the brush marks on the vault. Thin iron-oxide red over blue charcoal.
  float azimuth=atan(d.x,-d.z)*.15915494+.5+clock*.00032;
  float alt=.82-.88*d.y;
  vec2 coord=vec2(azimuth,alt);
  float marks=texture2D(clouds,coord).r-.5;
  float paste=texture2D(clouds,coord*vec2(2.,.89)+vec2(.14,.06)).r-.5;
  // Overhead the unrolled vault pinches, so the zenith takes the study laid flat instead.
  float zen=smoothstep(.55,.85,d.y);
  vec2 flat2=d.xz/(d.y+.25)*vec2(.16,.62)+vec2(.31+clock*.0004,.5);
  marks=mix(marks,textureGrad(clouds,flat2,dFdx(flat2),dFdy(flat2)).r-.5,zen);
  paste=mix(paste,textureGrad(clouds,flat2*vec2(1.7,1.3)+.2,dFdx(flat2)*1.7,dFdy(flat2)*1.3).r-.5,zen);
  float veil=smoothstep(-.04,.16,d.y)*mix(1.,.75,zen)*(1.-aloft);
  float stroke=(marks+.37*paste)*veil;
  c=c*(1.+stroke*.88)+vec3(.23,.069,.061)*stroke;
  // Above the deck: a clear, dark upper night over an ember horizon, thin high
  // streaks of the same charcoal study, and the moon at last, softened by haze.
  float el=max(d.y,0.);
  vec3 up=mix(SEA_EDGE,vec3(.2,.035,.04),smoothstep(0.,.11,el));
  up=mix(up,vec3(.05,.014,.035),smoothstep(.06,.4,el));
  up=mix(up,vec3(.012,.009,.024),smoothstep(.35,.9,el));
  // A few long cirrus bars lying over the glow, drawn with the same charcoal.
  float hi=texture2D(clouds,vec2(azimuth*1.5+.37,.15+2.2*el)).r-.5;
  up*=1.+.55*hi*smoothstep(.01,.05,el)*(1.-smoothstep(.12,.3,el));
  // Stars, only up here: a sparse scatter fixed to the heavens, a few warmer and brighter.
  vec3 sd=d*260.;vec3 si=floor(sd),sf=fract(sd)-.5;
  float sh=fract(sin(dot(si,vec3(127.1,311.7,74.7)))*43758.5);
  float star=step(.9965,sh)*smoothstep(.2,.0,length(sf))*smoothstep(.06,.3,el);
  up+=star*mix(vec3(.55,.5,.6),vec3(1.,.8,.6),fract(sh*91.))*(.4+.6*fract(sh*517.));
  float mo=max(dot(d,normalize(moon)),0.);
  up+=vec3(1.,.87,.72)*smoothstep(.99955,.99975,mo)*.85+vec3(.55,.26,.17)*pow(mo,140.)*.3+vec3(.32,.09,.06)*pow(mo,10.)*.1;
  c=mix(c,up,aloft);
  // r3-clouds: the true deck takes over from the painted ceiling a little lower (was 330–430).
  if(H>290.){
   vec4 sea=cloudSea(cameraPosition,d,1e6);
   c=mix(c,sea.rgb,sea.a*smoothstep(290.,390.,H));
  }
  // From the floor the slot of sky is seen through three hundred metres of haze:
  // the same dull ember that the high stone fades to, with the red glowing through it.
  // r4-bus: the same veil the walls fade into (busAir street mode), so the slot is no cut-out.
  c=mix(c,busSlit(d,c),pit); // r5-air fix: a soft slit of the dome's own paint, not a flat cut-out
  gl_FragColor=vec4(max(c,vec3(.003)),1.);
 }`})
 const m=new T.Mesh(g,mat);m.renderOrder=5
 // The deck's floor as an occluder. Above the cloud sea, wherever the deck is thick
 // enough to hide what lies beneath, this sheet (just under the deck) is painted first
 // and writes depth, so the drowned city below is rejected before it is shaded. It
 // draws nothing while the eye is below the deck. Its quad sits far below the world so
 // the shadow bake never sees it; the shader places it under the camera each frame.
 const floorMat=new T.ShaderMaterial({uniforms,
  vertexShader:`varying vec3 wp;
  void main(){
   wp=vec3(cameraPosition.x+position.x*6000.,427.,cameraPosition.z+position.y*6000.);
   gl_Position=cameraPosition.y<492.?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(wp,1.);
  }`,
  fragmentShader:noise+seaGLSL+busGLSL+`varying vec3 wp;
  void main(){
   float t=distance(wp,cameraPosition);
   vec4 sea=cloudSea(cameraPosition,(wp-cameraPosition)/t,t);
   if(sea.a<.996)discard;
   gl_FragColor=vec4(sea.rgb,1.);
  }`})
 const deck=new T.Mesh(new T.PlaneGeometry(2,2).translate(0,0,-1e5),floorMat)
 deck.frustumCulled=false;deck.renderOrder=-1;m.add(deck)
 return m
}

export function paint(uniforms,boxes,kind){
 busSeaShare(uniforms) // far-field: the shared deck for every other bus() module
 for(const k in reflectU)if(!(k in uniforms))uniforms[k]=reflectU[k]
 return new T.ShaderMaterial({uniforms,defines:{[kind]:1,...(boxes?{BOXES:1}:{}),...(!boxes&&kind==="BUILDING"?{PANES:1}:{})},side:boxes?T.FrontSide:T.DoubleSide,
 vertexShader:`
 // far-field: the depth prepass and the colour pass are separate programs built from this one
 // source; invariant makes them land on the same depth, so the colour pass can test EQUAL.
 invariant gl_Position;
 #ifdef FINISH
 attribute float finishId;
 flat varying float surfaceId;
 #endif
 varying vec3 world,hue,assetP;
 flat varying vec3 assetN,worldN;
 varying float glassy;
 #ifdef BOXES
 varying vec3 lp,ext,bn;
 flat varying vec3 org,mid;
 #endif
 #ifdef PANES
 attribute vec3 paneId;varying vec3 pane;
 #endif
 ${boxes?'':'attribute vec3 tint;'}
 #ifdef STRIP
 attribute vec3 across;uniform float stripPx;varying float cover;
 #endif
 void main(){
   ${boxes?`assetP=(instanceMatrix*vec4(position,1.)).xyz;
   hue=instanceColor*(1.-abs(normal.x)*.33+normal.y*.25);
   if(normal.y<0.)hue*=.52;
   glassy=step(.99,instanceColor.r);
   ext=.5*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
   lp=position*2.*ext; bn=normal; org=instanceMatrix[3].xyz; mid=(modelMatrix*vec4(org,1.)).xyz;`:`assetP=position; hue=tint; glassy=step(.99,tint.r);`}
   // Boxes bake dimensions into instanceMatrix. Stop before modelMatrix
   // so the paint moves with the whole assembly, including moving trains.
   #ifdef FINISH
    surfaceId=finishId;
   #endif
   assetN=normal;
   worldN=mat3(modelMatrix)*normal;
   vec4 pos=modelMatrix*vec4(assetP,1.);
   #ifdef STRIP
   {
    // A gilt line narrower than a pixel lands on a pixel centre in one frame and misses it in the
    // next: it crawls and flashes. Keep its apparent width at ~1.2 px and dim it by how much of
    // that it really covers (cover), so a far line reads as a steady, fainter one.
    vec3 hw=mat3(modelMatrix)*across;
    vec3 V=normalize(cameraPosition-pos.xyz);
    float seen=max(length(hw-dot(hw,V)*V),1e-4);          // half-width as seen, after foreshortening
    float need=.6*max(-(viewMatrix*pos).z,.01)*stripPx;    // 0.6 px at this depth
    float f=clamp(need/seen,1.,6.);
    pos.xyz+=hw*(f-1.);cover=1./f;
   }
   #endif
   world=pos.xyz;
   #ifdef PANES
    pane=paneId;
   #endif
   gl_Position=projectionMatrix*viewMatrix*pos;
 }`,
 fragmentShader:'#define BUS_PAINT 1\n'+busGLSL+noise+seaGLSL+illumination+reflectGLSL+stone+goldGLSL+glass+hotel+pigmentGLSL+archGLSL+`
 varying vec3 world,hue,assetP;
 flat varying vec3 assetN,worldN;
 varying float glassy;
 uniform vec3 hotelOrigin;
 uniform float sightline;
 #ifdef BOXES
 varying vec3 lp,bn;
 flat varying vec3 org,mid;
 #endif
 #ifdef PANES
 varying vec3 pane;
 #endif
 #ifdef STRIP
 varying float cover;
 #endif
 #ifndef BUILDING
 // Gouache on the near forms: long loaded pulls down each face, a finer
 // bristle inside them, scumbled warm and cool pools, and gilt dragged on
 // dry so the dark sheet shows through. u is the width of the brush in metres.
 vec3 gouache(vec3 c,vec3 p,vec3 N,float u){
  float up=step(.6,abs(N.y));
  vec2 t=N.xz/max(length(N.xz),1e-4);
  vec3 T3=mix(vec3(-t.y,0.,t.x),vec3(1.,0.,0.),up),B=mix(vec3(0.,1.,0.),vec3(0.,0.,1.),up);
  vec2 q=vec2(dot(p,T3),dot(p,B))/u;
  float pull=wash(q*vec2(.55,.045)+41.)-.5;
  float fine=n(q*vec2(3.1,.21)+7.)-.5;
  float pool=gfbm(q*.06+9.)-.47;
  float dry=smoothstep(.4,.62,.55*n(q*vec2(5.3,.33)+23.)+.45*n(q*vec2(1.1,.09)+3.));
  float lum=max(c.r,max(c.g,c.b));
  float gilt=smoothstep(.03,.12,c.r-c.b)*smoothstep(.2,.42,lum);
  vec3 s=c*(1.+.9*pull+.28*fine+.55*pool);
  s*=mix(vec3(.84,.98,1.18),vec3(1.18,1.,.82),clamp(.5+2.4*pool+.8*pull,0.,1.));
  s*=mix(1.,.34+1.05*dry,gilt*.9);
  brushK=clamp(1.+1.3*pull+.5*fine+.8*pool,.3,1.9);
  return s;
 }
 #endif
 #if defined(BOXES)&&defined(AVENUE)
 // The towers' undressed returns, composed in each wall's own metres: corner
 // piers, a fluted attic, belt courses and bays cut back in two planes. Every
 // tower draws one of three elevations from its plot: glazed ribbons, paired
 // openings, or a blind wall of stepped niches around a single lit stair.
 // Light climbs out of the chasm and takes the belts from beneath.
 float h1(vec2 p){vec3 q=fract(p.xyx*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
 float nl(vec2 p,float texels){return textureLod(paper,p/256.,log2(max(texels,1.))).r;}
 float sl(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return textureLod(paper,(i+f+.5)/256.,0.).r;}
 #define COVER(d,w) clamp(.5-(d)/(w),0.,1.)
 // r4-facades: trim metals by building: bronze, verdigris copper, nickel, blackened iron (0 is gold: src/gold.js).
 vec3 skinMetal(float i){
  return i<1.5?vec3(.3,.18,.1):i<2.5?vec3(.17,.33,.28):i<3.5?vec3(.28,.3,.34):vec3(.09,.09,.11);
 }
 #ifdef FACADE
 // r4-facades (2026-12-16): the elevation of a wall nobody dressed. src/details.js lays a thin
 // skin box over each bare wall it surveys and writes the building's identity into the skin's
 // thickness: rhythm family, trim metal and its own plot hash. Here that becomes floors, bays,
 // piers and belts, rooms lit in runs the way households keep hours, whole dark storeys, a lit
 // stair core, and class by altitude: dense ember tenements below, tall pale rooms above.
 vec3 skinWall(vec3 c,vec3 N){
  bool fx=ext.x<ext.z;
  float th=fx?ext.x:ext.z;
  if(surfaceId!=0.||th>.03||abs(fx?bn.x:bn.z)<.5)return c;
  float code=clamp((2.*th-.012)/.02,0.,.9999)*25.;
  float rh=floor(code/5.),mi=floor(mod(code,5.)),own=fract(code);
  float S=fx?ext.z:ext.x,u=fx?lp.z:lp.x,t=lp.y+ext.y;
  vec2 px=max(fwidth(vec2(u,t)),vec2(.003));
  vec3 V=normalize(cameraPosition-world);
  float nv=abs(dot(N,V));
  // Rhythm: floor height, bay pitch, pane half-width and height, lit share, dark storeys.
  float fl=3.9,bay=3.2,pw=.62,ph=1.9,lit=.36,dark=.12;
  if(rh>.5){fl=4.4;bay=6.4;pw=2.6;ph=1.5;lit=.24;dark=.2;}
  if(rh>1.5){fl=4.65;bay=7.2;pw=.6;ph=2.3;lit=.22;dark=.22;}
  if(rh>2.5){fl=5.2;bay=4.6;pw=.42;ph=3.4;lit=.14;dark=.3;}
  if(rh>3.5){fl=4.4;bay=9.;pw=.5;ph=1.4;lit=.1;dark=.5;}
  float rich=smoothstep(110.,190.,world.y),poor=1.-smoothstep(-150.,-70.,world.y);
  lit*=(1.+.5*poor)*(1.-.35*rich);
  // Plan: margins, bays, and the piers between them.
  float m=min(2.4,S*.16),F=S-m;
  float nb=max(1.,floor(2.*F/bay)),bw=2.*F/nb;
  float b=clamp((u+F)/bw,0.,nb-.001),bid=floor(b),bx=(b-bid-.5)*bw;
  float field=COVER(abs(u)-F,px.x);
  // Elevation: floors from the foot of the wall; belts every few floors in the family metal.
  float base=2.,nf=floor((2.*ext.y-base-2.5)/fl);
  float fz=(t-base)/fl,fid=floor(fz),fy=(fz-fid)*fl;
  float valid=step(0.,fid)*step(fid,nf-1.)*field;
  vec2 sd=floor(org.xz*.5)+vec2(floor(org.y),own*97.);
  float sig=floor(own*7.);
  float stairB=floor(nb*(.25+.5*own)),isStair=(sig<.5||rh>3.5)&&nb>2.?1.-step(.5,abs(bid-stairB)):0.;
  float hb=h1(vec2(bid,3.)+sd);
  // Panes: one, a wide ribbon, or a pair; the warehouse keeps most bays blind.
  float paired=rh>1.5&&rh<3.5?1.:0.;
  // The room under this bay (its lamp tints the far average too).
  float hr=h1(vec2(bid*1.7,fid)+sd+13.); // (was bid*1.7+dx*.0: dx is finite, so the same)
  // Wake: rooms near the courier come on (feat wake); the far average follows the same share.
  float wuc=(bid+.5)*bw-F,wtc=base+(fid+.5)*fl;
  float wk=wake(mid+vec3(fx?0.:wuc,wtc-ext.y,fx?wuc:0.));
  wk=max(wk,.9*step(.955,fract(own*61.3+rh*.17)));
  float litW=lit*mix(.12,3.2,wk);
  // Class sets the lamp: tenement ember, office cream, champagne high up; the odd cold room.
  vec3 lamp=mix(vec3(1.,.72,.42),vec3(1.,.55,.28),poor);
  lamp=mix(lamp,vec3(1.,.9,.74),rich);
  lamp=mix(lamp,vec3(.78,.86,1.),step(.93,hr));
  lamp*=.8+.4*fract(hr*7.3);
  // Far off, the drawing settles into the wall's average: stone, a sprinkle of warm rooms.
  float far=smoothstep(.12,.45,max(px.y/ph,px.x/(2.*pw)));
  vec3 avg=c*(1.06)+lamp*vec3(1.,.8,.56)*min(litW,.8)*.55*(pw*ph*2.*(1.+paired))/(bw*fl)*field;
  // far-field: past that point the elevation below is wholly replaced by the average, so skip it.
  // Same result, bit for bit; FULL_DETAIL keeps the long way.
  #ifndef FULL_DETAIL
  if(far>=1.)return avg;
  #endif
  float dx=paired>.5?abs(bx)-(rh>2.5?.18:.22)*bw:bx;
  float wy0=rh>2.5&&rh<3.5?.9:fl*.32,wyc=wy0+ph*.5;
  float open=(rh>3.5?step(.68,hb):1.)*(1.-isStair);
  float pane=open*valid*COVER(abs(dx)-pw,px.x)*COVER(abs(fy-wyc)-ph*.5,px.y);
  // The opening, cut back into the wall (glass.js reveal).
  float nearK=1.-smoothstep(.035,.13,max(px.x,px.y)),cov=1.,scov=1.;
  vec3 T=fx?vec3(0.,0.,1.):vec3(1.,0.,0.),rr=vec3(-dot(V,T),-V.y,max(nv,.03)),jambC=vec3(0.),sjamb=vec3(0.);
  vec3 bareC=max(c-drawD,0.);
  vec2 gl=vec2(dx,fy-wyc);
  if(nearK>0.&&paired>.5&&bx<0.)rr.x=-rr.x;
  // Lit rooms: whole storeys dark; the rest lit in runs along a floor.
  float darkFloor=step(h1(vec2(fid,7.)+sd),dark);
  float runLen=2.+floor(h1(vec2(fid,3.)+sd)*6.);
  float runId=floor((bid+floor(h1(vec2(fid,9.)+sd)*7.))/runLen);
  float on=step(h1(vec2(runId,fid)+sd+11.),litW*1.25)*(1.-darkFloor*(1.-.7*wk))*step(.14,hr);
  // Stair core: small panes half a floor up, burning low all night.
  float sz=(t-base)/fl+.5,sid=floor(sz),sy=(sz-sid)*fl;
  float stair=isStair*field*step(0.,sid)*step(sid,nf-1.)*COVER(abs(bx)-.42,px.x)*COVER(abs(sy-fl*.5)-fl*.28,px.y);
  float stairOn=step(.18,h1(vec2(sid,5.)+sd));
  // Relief: piers stand proud between bays; sills catch the light, heads hold shadow.
  float pierW=mix(.55,.85,rich),pier=field*COVER(bw*.5-abs(bx)-pierW,px.x)*(rh<.5?step(.5,mod(bid,2.)):1.);
  float beltN=2.+floor(fract(own*3.7+rh*.31)*4.);
  float belt=valid*(mod(fid,beltN)<.5?1.:0.)*COVER(abs(fy-.15)-.2,px.y);
  vec3 metal=skinMetal(mi);
  float pool=sl(vec2(u*.09+sd.y*.37,t*.022+sd.x*.61));
  vec3 s=c*(1.+.18*pier+.1*(pool-.5));
  s+=edgeTint*.5*pier*COVER(abs(bw*.5-abs(bx)-pierW)-.06,px.x);
  // a belt in gold is the one city gold, seen at its own angle (src/gold.js)
  vec3 beltM=metal*.3*(.35+.65*pow(1.-nv,2.));
  if(mi<.5&&belt>0.)beltM=goldInlay(N,V)*.4;
  s=mix(s,c*.8+beltM+edgeTint*.9,belt*.8);
  // the belt's shadow on the storey beneath it
  s*=1.-.35*valid*(mod(fid+1.,beltN)<.5?1.:0.)*COVER(abs(fy-fl+.35)-.25,px.y);
  float sill=open*valid*COVER(abs(dx)-pw-.15,px.x)*COVER(abs(fy-wy0+.08)-.08,px.y);
  float head=open*valid*COVER(abs(dx)-pw-.1,px.x)*COVER(abs(fy-wy0-ph-.12)-.1,px.y);
  s+=edgeTint*1.4*sill;
  s*=1.-.45*head;
  // Glass: dark panes hold the sky; lit panes open on a room.
  vec2 cid=vec2(bid+step(0.,bx)*.5*paired,fid);
  float hw=h1(cid+sd*1.7+3.);
  winK=nearK;winR=rr;winM=vec2(2.*pw,ph);
  vec3 roomTint=lamp*mix(vec3(.82),vec3(1.24,1.12,.94),wk)*vec3(1.,.86,.66);
  if(nearK>0.&&pane>0.)jambC=reveal(vec2(dx,fy-wyc),vec2(pw,ph*.5),.36*nearK,rr,bareC,paired>.5&&bx<0.?-T:T,N,roomTint*on,px,gl,cov);
  float recess=smoothstep(0.,.27+px.x,pw-gl.x)*smoothstep(0.,.24+px.y,ph*.5-gl.y);
  vec3 glassC=mix(c,bareC*.5,nearK)*.3+paneSky(V,N,hw)*(.56+.44*recess);
  vec2 q=vec2((gl.x+pw)/(2.*pw),gl.y/ph+.5);
  if(rh>.5&&rh<1.5)glassC*=1.-.7*COVER(abs(fract(q.x*pw/.72)-.5)*1.44-.03,px.x);
  vec3 room=windowLight(roomTint,vec3(q,1.+hw),world,N);
  // dark sash bars on the unlit panes too, so an empty window is still a window
  float bars=nearK*max(COVER(abs(gl.x)-.035,px.x),max(COVER(abs(q.y-.67)*ph-.03,px.y),max(COVER(pw-.06-abs(gl.x),px.x),COVER(ph*.5-.06-abs(gl.y),px.y))));
  glassC=mix(glassC,bareC*.45,bars*.85);
  s=mix(s,mix(jambC,mix(glassC,room,on),cov),pane);
  // The sill stands proud and drops a shadow on the courses below it.
  s*=1.-.42*nearK*open*valid*COVER(abs(dx)-pw-.15,px.x)*smoothstep(wy0-.62,wy0-.17,fy)*step(fy,wy0-.16);
  vec2 sg=vec2(bx,sy-fl*.5);
  winM=vec2(.84,fl*.56);winR.x=-dot(V,T);
  if(nearK>0.&&stair>0.)sjamb=reveal(sg,vec2(.42,fl*.28),.36*nearK,winR,bareC,T,N,vec3(.72,.5,.28)*stairOn,px,sg,scov);
  vec2 qs=vec2(sg.x/.84+.5,sg.y/(fl*.56)+.5);
  vec3 stairRoom=windowLight(vec3(.72,.5,.28),vec3(qs,2.+sid*.13),world,N);
  s=mix(s,mix(sjamb,mix(glassC,stairRoom,stairOn),scov),stair);
  // The lamp spills onto the sill and no further.
  s+=lamp*.06*on*open*valid*(1.-pane)*exp(-2.6*length(max(vec2(abs(dx)-pw,abs(fy-wyc)-ph*.5),0.)));
  return mix(s,avg,far);
 }
 #endif
 vec3 blindWall(vec3 c,vec3 N){
 #ifdef FACADE
  return skinWall(c,N);
 #endif
  const float FL=4.65,AT=3.42,YC=2.325;
  bool flank=abs(bn.x)>.9;
  float S=flank?ext.z:ext.x,u=flank?lp.z:lp.x,t=ext.y-lp.y;
  vec2 px=max(fwidth(vec2(u,t)),vec2(.004));
  float stoneK=(1.-glassy)*(1.-smoothstep(.36,.5,max(hue.r,max(hue.g,hue.b))));
  // Fronts are dressed in geometry, and so is the flank that faces the avenue
  // on all but the far rows. Everything else is painted here.
  bool bare=bn.z<-.9||(flank&&(bn.x*(org.x>0.?1.:-1.)>0.||org.z<-680.));
  if(!bare||min(ext.x,ext.z)<=4.||ext.y<=6.||stoneK<=0.)return c;
  vec3 V=normalize(cameraPosition-world),tx=flank?vec3(0.,0.,1.):vec3(1.,0.,0.);
  #ifdef SOUTH
   tx=-tx;
  #endif
  float nv=abs(dot(N,V));
  vec2 sd=floor(org.xz*.5);
  vec4 K=fract(h1(sd)*vec4(1.,13.7,57.3,131.9));
  float gilt=step(.45,fract(K.x*29.3));
  // Plan: corner piers, then bays across the field between them.
  float m=clamp(S*.2,1.2,4.)*(.75+.5*K.x),F=S-m;
  float nb=max(1.,floor(2.*F/mix(3.1,4.5,K.y))),bw=2.*F/nb;
  float b=clamp((u+F)/bw,0.,nb-.001),bid=floor(b),bx=(b-bid-.5)*bw;
  float field=COVER(abs(u)-F,px.x);
  float hb=h1(vec2(bid,7.)+sd);
  float ww=.27*bw,wh=1.3,open=step(.13,hb),chan=1.,pair=0.,stair=0.;
  if(K.w>.38){ww=.3*bw;wh=1.11;open=step(.2,hb);chan=0.;pair=1.;}
  if(K.w>.7){
   stair=step(abs(bid-floor(nb*(.3+.4*K.y))),.5);
   ww=mix(.2,.14,stair)*bw;wh=mix(1.,1.75,stair);open=max(stair,step(.7,hb));chan=stair;pair=0.;
  }
  ww=min(ww,1.5);
  // Elevation: floors hang from the attic, belts gather them in groups.
  float tb=t-AT,nf=floor((2.*ext.y-AT-.8)/FL),bot=nf*FL;
  float fl=tb/FL+.5*stair,fid=floor(fl),fy=(fl-fid)*FL;
  float valid=step(stair-.5,fid)*step(fid,nf-.5);
  float GH=(3.+floor(K.z*3.99))*FL,gy=mod(tb,GH),gc=mod(tb-.25+.5*GH,GH)-.5*GH;
  float bm=step(-1.5,tb)*step(tb,bot+.5);
  float belt=COVER(abs(gc)-.25,px.y)*bm;
  // Reflected city light: broad pulls, amber on some plots and blue ink on the rest.
  float pool=sl(vec2(u*.09+sd.y*.37,t*.022+sd.x*.61));
  float sn=nl(vec2(u*2.3+sd.x*.7,t*.07+sd.y*.3),px.x*2.3);
  float rise=1.-smoothstep(-90.,170.,world.y);
  float G=clamp(rise*rise*(.3+1.2*pool)*(.55+.7*K.x),0.,1.);
  vec3 glowC=mix(vec3(.034,.078,.11),vec3(.16,.068,.022),smoothstep(.55,.75,.6*K.y+.5*pool+.15*rise));
  float rel=clamp(dot(c,vec3(.34))/.04,.4,2.);
  vec3 wall=c+glowC*G*rel;
  // Relief. The field sits behind the piers, the attic is fluted, bays are cut deeper still.
  float shade=1.-field*(.14+.2*(1.-smoothstep(0.,.6+px.x,u+F)));
  shade*=1.-field*COVER(abs(t-2.3)-.75,px.y)*(.3+.3*(1.-smoothstep(.2,.6,px.x/.8))*cos(7.854*u));
  float rw=ww+.2,dT,dB;
  if(open>.5){
   dT=mix(fy-YC+wh+.22,tb-.5,chan);dB=mix(YC+wh+.22-fy,bot-tb,chan);
  }else{
   // A blind bay: a tall niche between belts, its head stepped in.
   rw=bw*mix(.17,.3,smoothstep(-px.y,px.y,gy-2.8));dT=gy-1.6;dB=min(GH-1.-gy,bot-tb);
  }
  float R=COVER(abs(bx)-rw,px.x)*COVER(-min(dT,dB),px.y)*mix(valid,1.,max(chan,1.-open))*step(0.,tb);
  // Near, the recess is really cut: follow the eye to its back wall, and draw everything that
  // belongs to the bay there. Its returns are bare stone.
  float nearK=1.-smoothstep(.035,.13,max(px.x,px.y)),rcov=1.,pcov=1.;
  vec3 rr=vec3(-dot(V,tx),-V.y,max(nv,.03)),bareC=max(c-drawD,0.),cutC=vec3(0.),paneJ=vec3(0.);
  if(nearK>0.&&R>0.){
   vec2 l=vec2(bx,.5*(dB-dT)),g;
   cutC=reveal(l,vec2(rw,.5*(dT+dB)),.3*nearK,rr,bareC,tx,N,vec3(0.),px,g,rcov);
   vec2 go=g-l;
   bx+=go.x;u+=go.x;tb-=go.y;dT-=go.y;dB+=go.y;
   fl=tb/FL+.5*stair;fid=floor(fl);fy=(fl-fid)*FL;
   valid=step(stair-.5,fid)*step(fid,nf-.5);
  }
  float jamb=1.-smoothstep(0.,.5+px.x,bx+rw),head=1.-smoothstep(0.,.6+px.y,dT);
  shade*=1.-R*(.26+.34*max(jamb,head));
  float lit0=R*COVER(rw-bx-.12,px.x)*.12/(.12+px.x)*(1.-nearK);
  // Weather runs from the belts. Sky shadows fall under them, chasm shadows above.
  float under=step(0.,gc)*(1.-smoothstep(.25,1.4+px.y,gc)),over=step(gc,0.)*(1.-smoothstep(.25,1.2+px.y,-gc));
  shade*=1.-bm*(.38*under*(1.-G)+.3*over*G+.3*smoothstep(.5,.85,sn)*step(0.,gc)*exp(-.22*gc));
  // Corner piers carry twin reeds, and on gilded plots a thread of old brass.
  float pc=abs(abs(u)-S+.5*m),iw=max(.07,px.x*1.2),run=step(1.5,t);
  shade*=1.-.4*run*COVER(abs(pc-.22*m)-.05,px.x)*.1/(.1+px.x);
  float inl=run*(1.-smoothstep(.5,1.,pc/iw))*.07/iw;
  float fil=chan*open*R*COVER(min(fy,FL-fy)-.05,px.y)*.1/(.1+px.y);
  shade*=1.-.4*fil*(1.-gilt);
  vec3 s=mix(wall,bareC+glowC*G*rel,nearK*R)*shade+edgeTint*1.2*lit0;
  // Glass. Dark panes hold the sky, each a little out of true.
  float half1=pair>.5?.38*ww:ww,sgn=pair>.5&&bx<0.?-1.:1.;
  float mx=pair>.5?abs(bx)-.52*ww:bx;
  float wx=abs(mx)-half1,wy=abs(fy-YC)-wh;
  float pane=open*valid*COVER(wx,px.x)*COVER(wy,px.y);
  vec2 cid=vec2(bid,fid);
  float hw=h1(cid+sd*1.7+3.),hc=h1(floor(cid/vec2(3.,4.))+sd+11.);
  vec3 Rv=reflect(-V,normalize(N+.12*(fract(hw*vec3(1.,7.3,13.1))-.5)));
  vec3 glassC=s*.32+gloom(Rv)*(.035+.4*pow(1.-nv,5.)+filmWet*(.12+.34*pow(1.-nv,2.)));
  // A few rooms are lit, gathered in neighbourhoods; the stair burns low all night.
  float crisp=1.-smoothstep(.3,.8,max(px.x/bw,px.y/FL));
  float wuc=(bid+.5)*bw-F,wtc=AT+(fid+.5-.5*stair)*FL;
  float wk=wake(mid+vec3(flank?0.:wuc,ext.y-wtc,flank?wuc:0.));
  wk=max(wk,.9*step(.955,fract(K.x*53.1+K.z*7.9)));
  float p=mix(.004+.6*wk,.6,stair);
  // r4-facades: rooms keep hours in runs along a floor, and some storeys are dark from end to end.
  float runL=2.+floor(h1(vec2(fid,3.)+sd)*6.);
  float hr=h1(vec2(floor((bid+floor(h1(vec2(fid,9.)+sd)*7.))/runL),fid)+sd+21.);
  float darkF=step(h1(vec2(fid,5.)+sd),.1+.28*K.z)*(1.-stair);
  float on=step(mix(hw,hr,.75),p*1.35)*crisp*open*valid*(1.-darkF);
  float a=fract(hw/p),e=fract(a*17.7),f=fract(a*71.3);
  vec2 pg=vec2(mx,YC-fy);
  winR=vec3(rr.x*sgn,rr.yz);winM=2.*vec2(half1,wh);winK=nearK;
  if(nearK>0.&&pane>0.){
   paneJ=reveal(pg,vec2(half1,wh),.17*nearK,winR,bareC*.8,tx*sgn,N,vec3(1.,.66,.34)*on*.8,px,pg,pcov);
   wx=abs(pg.x)-half1;wy=abs(pg.y)-wh;
   bx=(pair>.5?(pg.x+.52*ww)*sgn:pg.x);fy=YC-pg.y;
  }
  vec2 q=vec2(bx/ww,(YC-fy)/wh),qi=q-vec2(dot(V,tx),V.y)*.3;
  vec3 warm=mix(vec3(1.,.6,.26),vec3(1.,.82,.52),e);
  warm=mix(warm,vec3(.86,.2,.07),step(.9,f));
  // r4-facades: each tower's temperature, pulled by class: amber below, champagne above, a few cold offices.
  warm=mix(warm,warm.gbr*.25+vec3(.62,.7,.78),step(.78,K.y)*.8);
  warm=mix(warm,vec3(1.,.9,.72),smoothstep(110.,190.,world.y)*.5);
  warm=mix(warm,vec3(.5,.4,.22),stair);
  float lamp=.35+.9*exp(-1.8*length(qi-vec2(mix(-.6,.6,f),-.45)));
  float drape=smoothstep(.35,.95,abs(qi.x)+.2*a)*(1.-stair);
  float blind=step(.5,e)*smoothstep(-px.y,px.y,(q.y-.9+1.2*f)*wh)*(1.-stair);
  float bar=max(COVER(abs(bx)-.045,px.x)*(1.-pair),COVER(abs(q.y-.3)*wh-.045,px.y))*.09/(.09+max(px.x,px.y));
  vec3 room=warm*mix(mix(vec3(.82),vec3(1.24,1.12,.94),wk),vec3(1.),stair)*lamp*(.4+.7*a)*(1.-.5*drape)*(1.-.5*blind)*(1.-.8*bar);
  if(nearK>0.&&on*pane>0.)room*=mix(vec3(1.),roomBehind(pg/winM+.5,winM,winR,hw+e)/max(lamp,.35),nearK*(1.-.7*max(drape,blind)));
  // Preserve the original reflection over occupied rooms.
  float recess=smoothstep(0.,.26+px.x,-wx)*smoothstep(0.,.24+px.y,-wy);
  vec3 darkGlass=s*.32+paneSky(V,N,hw)*(.56+.44*recess);
  float sash=nearK*max(COVER(-wx-.05,px.x),max(COVER(-wy-.05,px.y),COVER(abs(q.y-.3)*wh-.028,px.y)));
  darkGlass=mix(darkGlass,bareC*.4,.85*sash);
  s=mix(s,mix(paneJ,mix(darkGlass,room+.5*glassC,on),pcov),pane);
  s=mix(s,cutC,R*(1.-rcov));
  // The lamp spills onto sill and reveal, and no further.
  float spill=on*(1.-pane)*exp(-2.4*length(max(vec2(wx,wy),0.)))
    *clamp((bw-2.*abs(bx)),0.,1.)*clamp(2.*(YC-abs(fy-YC)),0.,1.);
  s+=warm*spill*rel*mix(.04,.085,step(YC,fy));
  // Belts stand proud of everything, lit along the top by the sky or along the soffit from below.
  s=mix(s,wall*1.1,belt);
  float lip=.08/(.08+px.y);
  s+=bm*lip*(edgeTint*1.5*(1.-G)*COVER(abs(gc+.21)-.04,px.y)+glowC*1.5*G*COVER(abs(gc-.21)-.04,px.y));
  // r4-facades: the inlay is the tower's own metal, not one brass for the whole skyline.
  float mi=floor(fract(K.y*7.7+K.z*3.1)*5.),inlay=gilt*smoothstep(.2,.55,sn)*(inl+fil+bm*lip*COVER(abs(gc-.03)-.035,px.y));
  if(inlay>0.){
   vec3 brass=mi<.5?goldInlay(N,V)*.35:skinMetal(mi)*1.4*(.06+.3*pow(1.-nv,3.));
   s+=(brass+glowC*G*1.6+edgeTint*.5)*inlay;
  }
  return mix(c,s,stoneK);
 }
 #endif
 void main(){
  reflP=world;
  #if defined(AVENUE)&&!defined(CUT_BY_DEPTH)
    // The tram avenue runs through the vaulted bases of the tower blocks (src/avenue.js: the same
    // arch is a collision void and is lined with stone, so the cut is a vault, not a missing base).
    // (CUT_BY_DEPTH: the depth prepass made this cut; see src/depth-pass.js.)
    if(avenueCut(world))discard;
  #endif
  float dist=distance(world,cameraPosition);
  // The cloud sea between the eye and this surface. Stone lost inside the deck is
  // never painted: from above the clouds that is most of the city, and it costs nothing.
  vec4 sea=vec4(0.);
  if(cameraPosition.y>290.){ // r3-clouds: was 330–430, matches the sky dome
   sea=cloudSea(cameraPosition,(world-cameraPosition)/max(dist,1e-3),dist);
   sea.a*=smoothstep(290.,390.,cameraPosition.y);
   sea.a=min(1.,sea.a*1.035); // r5-air: no ghost of an arris drawn through a full bank
   if(sea.a>.996){gl_FragColor=vec4(sea.rgb,1.);return;}
  }
  vec2 wall=vec2(world.x+world.z*.83,world.y);
  
  vec3 N=normalize(worldN)*(gl_FrontFacing?1.:-1.);
  vec3 tone=hue;
  #ifdef PANES
   // The pane in metres, from how its own 0..1 coordinates run over the wall. Every window quad
   // in the city gets a reveal from this, with no change to the builders.
   vec3 paneXY=pane,paneT=vec3(1.,0.,0.),paneJ=vec3(0.);
   vec2 paneM=vec2(1.);
   float paneCov=1.;
   bool glassPane=false;
   #ifdef FINISH
    glassPane=surfaceId==${finish.glass}.&&pane.z==0.;
   #endif
   vec3 dpx=dFdx(world),dpy=dFdy(world);
   vec2 dqx=dFdx(pane.xy),dqy=dFdy(pane.xy);
   float paneDet=dqx.x*dqy.y-dqy.x*dqx.y;
   vec3 paneU=(dpx*dqy.y-dpy*dqx.y)/(abs(paneDet)>1e-12?paneDet:1e-12),paneV=(dpy*dqx.x-dpx*dqy.x)/(abs(paneDet)>1e-12?paneDet:1e-12);
   vec2 panePx=max(vec2(length(vec2(dqx.x,dqy.x)),length(vec2(dqx.y,dqy.y))),vec2(1e-4));
   bool paneOpen=(glassPane||(pane.z>.5&&pane.z<100.))&&abs(N.y)<.3&&abs(paneDet)>1e-12;
   vec2 paneL=vec2(0.);float paneD=0.;
   if(paneOpen){
    paneM=vec2(length(paneU),length(paneV));paneT=paneU/max(paneM.x,1e-4);
    panePx*=paneM;
    winK=1.-smoothstep(.035,.13,max(panePx.x,panePx.y));
    // big panes sit deep, a lantern's glass barely behind its frame
    paneD=min(.3,.17*min(paneM.x,paneM.y))*winK;
    vec3 Vw=normalize(cameraPosition-world);
    winM=paneM;winR=vec3(-dot(Vw,paneT),-dot(Vw,normalize(paneV)),max(dot(Vw,N),.03));
    paneL=(pane.xy-.5)*paneM;
    paneXY.xy=clamp((paneL+winR.xy*paneD/winR.z)/paneM+.5,0.,1.);
   }
   // Sheet copper (civic-kit SHEET): bend the light round the curve the facet stands for.
   bool copper=pane.z>.08&&pane.z<.19&&abs(paneDet)>1e-12;
   float sides=1./max(pane.z-.05,.01);
   if(copper){
    paneM=vec2(length(paneU),length(paneV));panePx*=paneM;
    vec2 bend=(pane.xy-.5)*vec2(6.2832,abs(N.y)>.02?4.7124:0.)/sides;
    N=normalize(N+paneU/max(paneM.x,1e-4)*tan(bend.x)+paneV/max(paneM.y,1e-4)*tan(bend.y));
   }
   // Floodlit recesses are bare stone underneath; their tint is the lamp's colour.
   float washK=step(pane.z,-.5);
   tone=mix(hue,vec3(.034,.038,.062),washK);
  #endif
  vec3 c=tone;
  // The one city gold (src/gold.js): lit by angle after lightScene, in place of paint. Never a pane.
  #if defined(BUILDING)&&defined(FINISH)&&defined(PANES)
   bool gilt=surfaceId==${finish.gold}.&&abs(pane.z)<.05;
  #elif defined(BUILDING)&&defined(FINISH)
   bool gilt=surfaceId==${finish.gold}.;
  #else
   const bool gilt=false;
  #endif
  #ifdef BUILDING
    // A gilded ledge reflects sky on its horizontal lip. Only its narrow
    // upright edge reads as a gold stripe when looking down the shaft.
    vec3 baseColor=mix(tone,tone*.19+vec3(.008,.019,.024),smoothstep(.8,.99,N.y));
    filmWet=rainFilm(world,N,dist);
    #if defined(FINISH) && defined(PANES)
     if(surfaceId==${finish.glass}.&&pane.z==0.){
      vec2 inset=min(paneXY.xy,1.-paneXY.xy);
      float reveal=smoothstep(0.,.09,min(inset.x,inset.y));
      float seed=dot(world,N)*.13;
      c=(tone*(.22+.25*paneXY.y)+paneSky(normalize(cameraPosition-world),N,seed))*(.56+.44*reveal);
     }else
    #endif
    {
     #ifdef PANES
      if(copper)c=coppered(tone,world,N,pane.xy,paneM,panePx,sides>18.?4.:2.);else
     #endif
     if(!gilt)
     c=material(baseColor,world,N,dist);
    }
  #else
    vec3 raw=c;
    float gu=.025;
    float bright=smoothstep(.19,.58,max(tone.r,max(tone.g,tone.b)));
    float keep=glassy;
    #ifdef RAIL
     gu=.4;
    #endif
    #ifdef ENGINE
     gu=.3;
     keep=smoothstep(.6,.85,max(tone.r,max(tone.g,tone.b)));
    #endif
    #ifdef IVORY
     // r4-bus: the Upper Reach's ivory is honed stone in a broad, calm brush, not marbling.
     gu=2.2;keep=0.;
    #endif
    c=gouache(c,assetP,assetN,gu);
    #ifdef TERRACE
     // Brass and inlay only exist where the lantern finds them; below, shadow takes the drawing.
     vec3 lampP=vec3(sign(world.x)*2.32,world.x<0.?.17:1.16,-3.38);
     vec3 ray=lampP-world;
     float zone=step(abs(ray.y),.245)*step(length(ray.xz),.26);
     float L=1.-exp(-1.9*(.3+.7*max(0.,dot(N,normalize(ray))))/(.15+dot(ray,ray)));
     c*=mix(1.,mix(.24,1.22,L),bright);
     // Opal glass: a hot heart, deepening to amber at crown and cup, laid in with a loaded brush.
     vec3 opal=raw*mix(vec3(.9,.6,.34),vec3(1.06,1.03,.98),exp(-ray.y*ray.y/.02))
       *(.84+.32*wash(world.xy*vec2(60.,22.)+world.z*31.));
     c=mix(c,opal,zone*bright);
    #else
     #ifdef RAIL
      vec3 rr=onTrack(world);
      float ax=rr.x;
      float lm=mod(ax+216.,48.);lm=min(lm,48.-lm);
      float L=max(pow(smoothstep(0.,24.,rr.y),1.5),.85*exp(-lm*lm/170.)*step(rr.y,14.));
      if(rr.y<-1.3)L=.18+.55*smoothstep(-170.,-25.,rr.y);
      c*=mix(1.,mix(.22,1.18,L),bright);
     #endif
     c=mix(c,raw,keep);
    #endif
  #endif
  #ifdef PANES
   float relief=clamp(dot(c,vec3(.34))/.04,.35,2.3);
  #endif
  #ifdef IVORY
   // r4-bus: lit by the same moon and ink as the stone below, not glowing on its own.
   c=lightScene(c,tone*.75,world,N,dist,assetP);
   c*=vec3(1.14,1.,.84); // honed ivory keeps its warmth under the cool moon
  #else
   #ifdef BUILDING
    vec3 cutN=dist<140.?normalize(N+bumpN):N; // lamps and moon rake across the cut of the stone
   #else
    vec3 cutN=N;
   #endif
   vec3 flatN=N;N=cutN;
   #ifdef BUILDING
    if(dist<140.)faceN=flatN;
   #endif
   c=lightScene(c,tone,world,N,dist,assetP);
   N=flatN;
   if(gilt){
    vec3 Vg=normalize(cameraPosition-world);
    #ifdef STRIP
     vec3 dn=vec3(.2*(1.-cover)); // a line widened past its true width: soften its lobe to match
    #else
     const vec3 dn=vec3(0.);      // a flat face: the normal does not turn across a pixel
    #endif
    c=gold(world,dot(N,Vg)<0.?-N:N,Vg,goldRough(${GOLD.rough.toFixed(3)},dist,dn),cityAOAt(world+N*3.5),moonSeen,0.);
    edgeTint*=GOLD_F0;
   }
   #ifdef BUILDING
    drawD=drawD*paintGain+cutLight; // the whole trace of the masonry, as lit
   #endif
  #endif
  // r7-roads: the motor roads' own surfaces (pane codes from src/roads.js, all between .2 and .45):
  // .22/.25 asphalt lane (tunnel/open), .27 asphalt edge, .30 tunnel tile, .33/.39 concrete
  // (open/tunnel), .36 drain grate. Painted here instead of the stone, then lit; tunnels add the
  // sodium light of their lamp rows.
  #if defined(BUILDING)&&defined(ROADS)&&defined(PANES)
  if(pane.z>.2&&pane.z<.45){
   float g1=n(world.xz*vec2(7.3,7.9)+world.y),g2=n(world.xz*.9+3.),g3=wash(world.xz*.18+world.y*.1);
   vec2 wq=vec2(world.x+world.z,world.y);
   float pz=pane.z,inTunnel=step(pz,.235)+step(.295,pz)*step(pz,.315)+step(.38,pz);
   vec3 a;
   if(pz<.29){
    // Asphalt: grey-black aggregate, darker polished wheel tracks, an oil line between them,
    // square repairs; the edge strip is dirtier and uneven.
    a=hue*(.74+.55*g1)*(.78+.5*g3);
    float y=pane.y;
    float tr=exp(-pow((y-.25)/.075,2.))+exp(-pow((y-.75)/.075,2.));
    float oil=(1.-smoothstep(.03,.12,abs(y-.5)))*(.5+.8*g2);
    a*=1.-.3*tr-.22*oil;
    vec2 cell=floor(world.xz/vec2(5.3,3.1));
    float h=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453);
    a*=mix(1.,.8+.35*g2,step(.88,h));
    if(pz>.26)a*=.8+.4*g2;
   }else if(pz<.315){
    // Glazed tunnel tile: cream bricks in dark grout (lost with distance), grime rising from the road.
    vec2 t=vec2(wq.x/.6,wq.y/.3);
    vec2 f=abs(fract(t)-.5);
    float grout=smoothstep(.43,.49,max(f.x,f.y))*(1.-smoothstep(12.,45.,dist));
    a=hue*(.9+.2*n(floor(t)*7.3))*(.85+.3*g3);
    a=mix(a,vec3(.05,.045,.04),grout*.7);
    a*=mix(.45,1.,smoothstep(0.,.5,pane.y))*(.8+.35*n(vec2(wq.x*.7,wq.y*.05)+5.));
   }else{
    // Concrete (and iron grates): board marks, rain streaks, soot.
    a=hue*(.72+.45*g1)*(.8+.45*g3)*(.82+.36*n(vec2(wq.x*2.3,wq.y*.12)+17.));
    if(pz>.345&&pz<.375)a*=.35+.65*step(.5,fract(pane.x*7.));
   }
   c=lightScene(a,tone,world,N,dist,assetP);
   // Sodium light in the bores: strongest on the tiled walls under the lamp coves, a warm pool on
   // the road, dim in the vault; a slow beat every lamp bay (6 m).
   float beat=.75+.25*cos(6.2832*(world.x+world.z)/6.);
   float lit=pz<.29?1.1:pz<.315?.3+.55*pane.y:.4;
   c+=a*vec3(1.,.56,.22)*lit*beat*inTunnel*1.5;
  }
  #endif
  #ifdef PANES
   bool roomLit=false;
   if(pane.z>.5)c=windowLight(hue,paneXY,world,N,roomLit);
   if(paneD>.004){
    vec2 g;
    vec3 sideC=vec3(.05,.052,.064)*(.6+.8*n(world.xz*3.+world.y*2.))*(1.+1.6*lampSeen);
    paneJ=reveal(paneL,.5*paneM,paneD,winR,sideC,paneT,N,roomLit?hue*.8:vec3(0.),panePx,g,paneCov);
    c=mix(paneJ,c,paneCov);
   }
   if(washK>.5){
     // Light climbs the shaft from a hidden trough, dies upward, and is cut
     // by the piers either side: a designed shape, carrying the stone's relief.
     float rise=smoothstep(-.02,.13,pane.y)*exp(-2.7*pane.y);
     float bay=smoothstep(0.,.24,pane.x)*(1.-smoothstep(.76,1.,pane.x));
     float pull=.55+.9*wash(vec2(wall.x*.7,world.y*.035)+11.);
     c+=hue*relief*rise*(.22+.78*bay)*pull*(.25+.75*fract(-pane.z))*.6;
   }
  #endif
  #ifdef HOTEL
   vec3 dry=c;
   c=facadeLights(c,world-hotelOrigin,N,hue);
   if(gilt)c=dry+goldFlood(c-dry,dot(N,cameraPosition-world)<0.?-N:N,normalize(cameraPosition-world));
  #endif
  #ifdef BOXES
  {
   // Arrises are drawn by hand: a broken catch-light where an edge faces the
   // sky or a lamp, an ink line where it turns under, and nothing in between.
   // The original lookout faces the dressed sides of the towers. Light the
   // returns as well, with recessed paired windows on the large blind walls.
   #ifdef AVENUE
    if(!gilt)c=blindWall(c,N);
   #endif
   vec3 an=abs(bn);
   vec3 dd=ext-abs(lp)+an*1e4, hh=ext+an*1e4;
   float e=min(dd.x,min(dd.y,dd.z));
   float w=dist*.0015;
   float line=(1.-smoothstep(.35*w,1.3*w,e))*smoothstep(3.,8.,min(hh.x,min(hh.y,hh.z))/w)*(1.-glassy);
   float top=step(dd.y,min(dd.x,dd.z))*step(0.,lp.y)*(1.-an.y)+step(.5,bn.y);
   #ifdef TERRACE
    float ef=25.;
   #else
    #ifdef BUILDING
     float ef=.45;
     line*=1.-smoothstep(260.,620.,dist)*(1.-busHighK(world.y)); // clear-air: far towers keep their drawn edges
    #else
     float ef=1.1;
    #endif
   #endif
   vec2 ec=vec2(dot(assetP,vec3(1.,.7,1.3)),dot(assetP,vec3(-.6,1.1,.4)))*ef;
   float found=smoothstep(.46,.6,.6*n(ec)+.5*n(ec*.11+9.));
   // Only lit edges are drawn, as a loaded knife stroke; turned edges stay lost in the mass.
   #ifdef FINISH
    // A broken return on cast iron, including the long upright arrises.
    if(surfaceId==${finish.iron}.)top=max(top,.58*step(.5,an.x+an.z)*step(0.,dot(lp.xz,an.zx)));
   #endif
   c+=edgeTint*line*found*top*1.5;
  }
  #endif
  float fd=dist,flats=0.;
  #ifdef BOXES
   // Far blocks take one atmospheric value each, so the city stacks into
   // flat painted planes rather than a smooth camera-centred gradient.
   // r5-air: beyond the district every block is one plane, and the veil steps between planes.
   flats=max(smoothstep(140.,420.,dist),smoothstep(0.,60.,busOut(mid,distance(mid,cameraPosition))));
   flats*=1.-busHighK(world.y); // clear-air: towers above the floor are never stepped into flat planes
   fd=mix(dist,distance(mid,cameraPosition),.75*flats+.25*flats*flats);
  #endif
  float mist=wash(vec2(wall.x*.012+clock*.015,world.y*.045+world.z*.003));
  float depth=-world.y+65.*(mist-.5);
  float high=smoothstep(-30.,160.,world.y);
  // r4-bus: the base air is the bus's one curve (src/bus.js busAir), shared with every module;
  // the drifting mist moves its height. The painterly extras below ride on top of it.
  // r5-air: busAirQ integrates the banded air along the ray; flats steps the district's veil.
  // floor-air: on the floor the air is read at the true height (its pockets and glows are placed in the world).
  float floorEye=smoothstep(262.,306.,-cameraPosition.y);
  vec4 air=busAirQ(vec3(world.x,mix(-depth,world.y,floorEye),world.z),fd,flats);
  vec3 fog=air.rgb;
  float layer=air.a;
  float deep=smoothstep(120.,260.,depth);
  // clear-air (2026-12-21): the mist, the vapour shelf and the air shafts are floor air only now;
  // above about -130 the towers stand in clear air, at their own colour at any distance.
  float floorK=1.-busHighK(world.y);
  float vapor=smoothstep(.37,.8,mist)*smoothstep(25.,190.,depth)*floorK;
  float shelf=smoothstep(125.,520.,dist)*exp(-.00046*(depth-45.)*(depth-45.))*floorK;
  // r5-air: the mist shelf hanging under the bridges stays luminous (it is what separates the
  // planes in the opening view) but petrol-steel rather than cyan, going to petrol gloom deeper down.
  vec3 vapourColor=mix(vec3(.16,.27,.32),BUS_PETROL*1.4,deep);
  layer+=(1.-layer)*vapor*.06;
  // Looking into the lowest street with the long lens reveals the
  // pockets between drifting banks, keeping the wider canyon luminous.
  float opening=smoothstep(150.,320.,depth)*sightline;
  layer*=1.-opening*(.71-.22*mist);
  fog=mix(fog,mix(vec3(.12,.1,.11),vec3(.05,.06,.065),deep),opening); // r5-air: no cyan
  // The shafts live in the air: luminous cool from the abyss, ember from the clouds.
  // (On the floor the shafts are part of busAir's veil, as they were part of the old street fog.)
  // Concentrate the broadest shafts in their cores, leaving gaps for silhouettes.
  vec2 shaft=lightShafts(world);
  vec2 sh=shaft*mix(vec2(.68),vec2(1.08),smoothstep(vec2(.08),vec2(.76),shaft))*smoothstep(60.,260.,dist)*(1.-smoothstep(210.,304.,-cameraPosition.y))*floorK;
  // r4-bus: below the market the rising shafts carry the floor's lamplight, not a cyan glow.
  // r5-air: the rising shafts are pale steel high up (was cyan) and the floor's lamplight lower down.
  fog=mix(fog,mix(vec3(.3,.38,.4),vec3(.5,.31,.15),deep),sh.x*mix(.6,.4,deep)*(1.-high));
  layer+=(1.-layer)*sh.x*mix(.32,.2,deep)*(1.-high);
  fog=mix(fog,vec3(.86,.24,.11),sh.y*.4*high);
  layer+=(1.-layer)*sh.y*.18*high;
  float street=smoothstep(210.,304.,-cameraPosition.y);
  if(street>0.){
    vec3 above=c;
    float wetLight=wash(world.xz*vec2(3.3,.76));
    float lampDist=length(vec2(abs(world.x)-4.95,mod(world.z-60.+8.5,17.)-8.5));
    c+=vec3(.55,.205,.067)*exp(-lampDist*.54-abs(world.y+319.)*.71)*(.34+wetLight);
    c+=vec3(.019,.044,.071)*wetLight;
    if(world.y<-324.68){
      // Paint the lamp's virtual image below the tracks. Puddles pull it into
      // long ribbons and break it sideways into short flakes of coloured light.
      vec2 road=world.xz;
      float dye=gsn(road*vec2(1.2,5.1));
      float scratch=n(road*vec2(7.,16.));
      float height=max(.4,cameraPosition.y-world.y);
      vec2 virtualLamp=road+(road-cameraPosition.xz)*(6./height);
      float across=abs(virtualLamp.x)-4.95+(dye-.5)*.87;
      float along=mod(virtualLamp.y-60.+8.5,17.)-8.5;
      float nick=smoothstep(.29,.76,dye*.68+scratch*.32);
      float streak=exp(-abs(across)*1.72-abs(along)*.32);
      float flash=exp(-abs(across)*3.1-abs(along)*.5);
      float cool=exp(-abs(road.x+.28)*.78)*smoothstep(.2,.74,wetLight);
      c=mix(c*.8,c*1.15,wetLight);
      c+=vec3(.55,.19,.044)*streak*(.25+1.6*nick)+vec3(.96,.86,.52)*flash*nick;
      c+=vec3(.08,.21,.34)*cool*(.35+dye);
      float stripe=exp(-2.2*abs(abs(world.x)-4.85));
      c+=vec3(.32,.091,.029)*stripe*wetLight+vec3(.03,.045,.08)*wetLight;
    }
    // Reflected lanterns on the cobbles. Project the reflected view ray to
    // the height of the fixtures, broken by the local grain of each puddle.
    if(N.y>.95 && world.y<-323.6){
      vec2 ray=(world.xz-cameraPosition.xz)/max(.9,cameraPosition.y-world.y);
      vec2 grain=vec2(n(world.xz*vec2(3.,11.)),wetLight)-.5;
      vec3 mq=vec3(world.x,-320.,world.z)+vec3(ray.x+grain.x,0.,ray.y+grain.y)*4.5;
      vec3 mirror=laneLightAt(mq)+underLightAt(mq)*(1.-laneXZ(mq)); // r6-light: the Undercity's lamps in the puddles too
      float shine=smoothstep(.25,.64,wetLight+.32*grain.x);
      c+=mirror*vec3(1.5,1.12,.88)*shine;
    }
    c=mix(above,c,street);
    // From the floor, the high stone fades toward the same haze as the veiled sky (busStreet).
    // floor-air: busAir already carries the floor's air (src/floor-air.js), the same for every module.
    fog=mix(fog,air.rgb,floorEye);
    layer=mix(layer,air.a,floorEye);
  }
  // Bind even the light reflected by the wet street to the painted stone.
  #if defined(ENGINE)
   const float paintScale=.12;
  #elif defined(TERRACE)
   const float paintScale=.025;
  #elif defined(RAIL)
   const float paintScale=.45;
  #elif defined(IVORY)
   const float paintScale=.5;
  #else
   const float paintScale=1.;
  #endif
  #ifdef IVORY
   c=mix(c,layPigment(c,assetP,assetN,paintScale),.4);
  #else
   vec3 polish=c;
   c=layPigment(c,assetP,assetN,paintScale);
   if(gilt)c=mix(polish,c,.3); // polished metal takes only a little of the brush
  #endif
  // A painted interior supplies its own light. Keep pigment, palette and air.
  #ifdef PANES
   if(roomLit)c=busGlue(c);
   else{
  #endif
   c=busSurface(c,world,N);
  #ifdef PANES
   }
  #endif
  #ifdef STRIP
   c*=mix(.12,1.,cover); // the rest of the widened pixel is the dark wall behind the line
  #endif
  c=mix(c,vapourColor,shelf*(.18+.32*mist)*(1.-street));
  c=busVeil(c,vec4(fog,layer)); // r5-air: distance takes contrast and saturation, then the air
  c=mix(c,sea.rgb,sea.a);
  c=bus(c,world,N);        // r4-bus: the bus endpoint (paint lays in bus light, glue and air above)
  gl_FragColor=vec4(c,1.);
 }`})
}

export function halo(uniforms){
 return new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 vertexShader:`attribute vec4 centerRadius,radiance;varying vec2 q;varying vec4 tint;varying vec3 wc;varying float ground;
 void main(){
 vec4 pos=modelViewMatrix*vec4(centerRadius.xyz,1.);
 q=position.xy;pos.xy+=q*centerRadius.w;pos.z+=centerRadius.w*.1;
 tint=radiance;tint.a*=mix(1.,.5*exp(-max(0.,-pos.z-8.)*.011),smoothstep(210.,304.,-cameraPosition.y));tint.a*=exp(-max(0.,-pos.z-300.)*.0015);
 // floor-clarity: a glow over the street dies away before its flat card meets the ground (y -325).
 {float gy=(modelMatrix*vec4(centerRadius.xyz,1.)).y;ground=gy<-272.?(gy+325.+dot(viewMatrix[1].xyz,vec3(q,.1)*centerRadius.w))/min(centerRadius.w*.7,3.):1.;}
 wc=(modelMatrix*vec4(centerRadius.xyz,1.)).xyz; // r5-air: the halo fades through the shared air (fragment)
 // Lamps under the cloud sea are hidden from the eye above it (deck y≈428–486).
 float hy=(modelMatrix*vec4(centerRadius.xyz,1.)).y;
 tint.a*=1.-.96*smoothstep(455.,495.,cameraPosition.y)*(1.-smoothstep(440.,486.,hy));
 gl_Position=projectionMatrix*pos;
 }`,
 fragmentShader:busGLSL+`varying vec2 q;varying vec4 tint;varying vec3 wc;varying float ground;
 void main(){float f=max(0.,1.-length(q));
  float air=1.-busAir(wc,distance(wc,cameraPosition)).a; // r5-air: additive light fades by the bus air
  gl_FragColor=vec4(busLamp(tint.rgb),tint.a*f*f*f*air*smoothstep(0.,1.,ground));}`})
}
