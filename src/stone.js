import {finish} from './surface.js'
// The reflected city, for every surface that mirrors it (stone, glass, gold). Needs n() and reflectGLSL.
export const gloomGLSL=`
 const vec3 MOON=vec3(-.527,.726,.441);
 // Brushed, not polished: the ray wavers in upright pulls, so a lit crown breaks into strokes.
 vec4 cityBrushed(vec3 r){
  float pull=n(vec2((reflP.x+reflP.z*.83)*1.9,reflP.y*.13)+19.)-.5,fleck=n(reflP.xz*3.1+reflP.y*.9)-.5;
  return cityMirror(reflP,normalize(r+vec3(pull,.5*fleck,pull)*.07*reflLod),reflLod);
 }
 // The gradient stands in until the city has been captured (src/reflection.js), and keeps a share after.
 // What a wet surface mirrors: ember horizon, bruised zenith, low mist, petrol-blue moon lobe.
 vec3 gloom(vec3 r){
  vec3 s=mix(vec3(.52,.13,.065),vec3(.05,.03,.07),smoothstep(-.1,.7,r.y));
  s=mix(vec3(.16,.2,.26),s,smoothstep(-.45,0.,r.y));
  s+=vec3(.1,.38,.5)*pow(max(dot(r,MOON),0.),18.);
  if(reflOn>0.&&reflK>.01){
   vec4 city=cityBrushed(r);
   s=mix(s,city.rgb*2.6/max(city.a,.001)+.3*s,city.a*reflK);
  }
  return s;
 }
`
// Wet carved limestone + oxidized bronze for the nocturne. Inject after `noise`; call material() before fog.
export const stone=`
 // Set once per visible building fragment. Keep the painted base patina
 // in dry weather and add a water film only where the slant reaches it.
 #ifdef FINISH
 flat varying float surfaceId;
 #else
 const float surfaceId=0.;
 #endif
 #ifdef BOXES
 varying vec3 ext;
 #endif
 float filmWet=0.;
 vec3 drawD=vec3(0.);     // what the masonry drawing added to the paint here (windows take it off again)
 vec3 bumpN=vec3(0.);     // slope of the cut stone and brick, added to the wall's normal for the light
 float rainFilm(vec3 p,vec3 N,float dist){
  #ifdef RAIN_SURFACE
   if(rainLean.z<=0.||dist>=115.||N.y<-.1)return 0.;
   vec3 sampleP=p+N*.72;
   float facing=clamp(N.y-dot(N.xz,rainLean.xy)*1.8,0.,1.);
   if(facing<=0.||rainTop(sampleP.xz)>sampleP.y+.1)return 0.;
   return rainLean.z*facing*rainReach3(sampleP,rainLean.xy)*(1.-smoothstep(55.,115.,dist));
  #else
   return 0.;
  #endif
 }
 // Running-bond blocks of size s (m): xy = bevel slope, z = mortar joint, w = per-block tone. Fades out as px nears s.
 vec4 ashlar(vec2 q,vec2 s,float px){
  q/=s; q.x+=.5*mod(floor(q.y),2.);
  vec2 id=floor(q), f=fract(q)-.5;
  vec2 e=clamp((.5-abs(f))*s/max(.12*s.y,px*1.6),0.,1.);
  float tone=fract(sin(dot(id,vec2(127.1,311.7)))*43758.5)-.5;
  float j=1.-smoothstep(0.,.4,min(e.x,e.y));
  return vec4(sign(f)*4.*e*(1.-e),j,tone)*(1.-smoothstep(.1,.5,px/s.y));
 }
${gloomGLSL}
 // Sheet copper on a curved roof: standing seams up the curve, staggered laps across it, verdigris
 // run down the sheets. uv, m: the facet's own coordinates and its size in metres; N is already
 // bent round the curve. Nothing here depends on which way a facet faces, so the roof is one skin.
 vec3 coppered(vec3 c,vec3 p,vec3 N,vec2 uv,vec2 m,vec2 px,float sheets){
  float sx=uv.x*sheets,sid=floor(sx),sf=fract(sx),w=m.x/sheets;
  float ry=uv.y*2.+.5*mod(sid,2.),lap=(fract(ry)-.5)*m.y*.5;
  float near=1.-smoothstep(.05,.22,max(px.x,px.y));
  float e=(sf<.5?sf:sf-1.)*w;                       // metres from the nearest seam, signed
  float rib=exp(-pow(e/max(.05,px.x),2.))*near,side=exp(-pow((e-.085)/max(.055,px.x),2.))*near;
  float tuck=(1.-smoothstep(0.,max(.05,px.y),abs(lap-.02)))*near;
  float run=n(vec2(p.x*1.3+p.z*1.9,p.y*.16)+7.),cloud=gfbm(p.xz*.22+p.y*.17+3.);
  float hair=n(vec2(p.x*5.1-p.z*6.3,p.y*.7)+19.);
  float own=fract(sin(dot(vec2(sid,floor(ry)),vec2(127.1,311.7))+floor(p.y*.4)*7.7)*43758.5)-.5;
  float lum=dot(c,vec3(.3,.5,.2));
  vec3 s=c*(.8+.5*cloud+.16*own*near+.18*(hair-.5));
  s=mix(s,lum*vec3(1.05,1.75,1.5),.5*smoothstep(.45,.75,run*.6+cloud*.5));   // fresh verdigris, chalky
  s=mix(s,lum*vec3(.62,.5,.42),.6*smoothstep(.52,.8,hair*.45+(1.-run)*.6));   // old brown copper between
  s*=1.-.45*side-.35*tuck;
  s+=c*.7*rib;
  vec3 V=normalize(cameraPosition-p);float nv=max(dot(N,V),0.);
  reflK=.85;reflLod=3.; // weathered sheet: the city only as broad tints
  vec3 sheen=gloom(reflect(-V,N));
  reflK=1.;reflLod=2.;
  return s+sheen*(.05+.3*pow(1.-nv,4.))*(.5+.6*hair);
 }
 // Gouache over carved stone. A city-wide sweep groups neighbouring walls into
 // a few masses; inside them loaded pulls run down each face, dry drag lets the
 // dark sheet through, and a restrained scumble leans the same way everywhere.
 // Masonry is inked in near the eye and dissolves into the wash beyond.
 vec3 material(vec3 c,vec3 p,vec3 N,float dist){
  float lum=max(c.r,max(c.g,c.b));
  float lit=max(smoothstep(.4,.62,lum),smoothstep(.2,.32,c.r-c.b)); // windows, gold: untouched
  float metal=smoothstep(.01,.04,c.r-c.b)*smoothstep(.08,.18,lum), st=1.-metal;
  // The tint on a return or a roof changes with the face. Its finish does not.
  bool iron=surfaceId==${finish.iron}.;
  bool timber=surfaceId==${finish.timber}.;
  bool brick=surfaceId==${finish.brick}.;
  bool bronze=surfaceId==${finish.bronze}.;
  bool stoneFace=brick||surfaceId==${finish.masonry}.;
  if(iron||timber||bronze||stoneFace){
   metal=bronze?1.:0.;
   st=stoneFace?1.:0.;
   lit=0.;
  }
  float amb=clamp(.3+4.*lum,0.,1.); // keeps additive light out of deep shadow
  vec3 V=normalize(cameraPosition-p);
  float nv=max(dot(N,V),0.);
  float px=dist*.00105/max(abs(dot(N,V)),.3), up=step(.5,abs(N.y)), side=1.-up;
  vec2 t=N.xz/max(length(N.xz),1e-4);
  vec3 T3=mix(vec3(-t.y,0.,t.x),vec3(1.,0.,0.),up), B=mix(vec3(0.,1.,0.),vec3(0.,0.,1.),up);
  vec2 q=vec2(dot(p,T3),dot(p,B));
  float near=1.-smoothstep(.05,.2,px);
  float mass=smoothstep(.36,.6,massing(p));
  // loaded pulls: a metre wide, many storeys long
  vec2 bq=q*mix(vec2(1.,.06),vec2(.3),up);
  float pull=.6*n(bq+41.)+.4*n(bq*vec2(2.3,1.7)+7.)-.5;
  // dry drag: where the brush ran out its hairs break into long broken marks
  float load=n(q*mix(vec2(.4,.025),vec2(.15),up)+13.);
  float hair=n(q*mix(vec2(4.5,.1),vec2(1.2),up)+29.);
  float dry=smoothstep(.56,.74,load)*smoothstep(.4,.62,hair)*st;
  vec2 r=vec2(.82*q.x-.57*q.y,.57*q.x+.82*q.y);
  float scum=n(r*vec2(.16,1.3)+53.)-.5;
  float tide=gfbm(q*.03+9.)-.47;
  vec3 s=c*(.68+.55*mass)*(1.+.5*pull+.25*scum*(.4+.6*mass)+.55*tide);
  s*=mix(vec3(.88,.97,1.13),vec3(1.12,.99,.86),clamp(.5+1.8*tide+.6*pull,0.,1.));
  s=mix(s,s*mix(.5,1.4,mass),dry);
  // masonry drawing: rusticated courses, fluted piers with a gilt thread, a chevron frieze
  float dressed=brick?0.:st;
  vec4 A=ashlar(q,vec2(4.2,2.15),px)*dressed;
  float pc=fract(q.x/12.8)-.5, pu=abs(pc)*12.8;
  float pil=side*dressed*(1.-smoothstep(1.6-px,1.6+px,pu));
  float fc=fract(q.y/25.6)-.5, fu=abs(fc)*25.6;
  float fz=side*dressed*(1.-smoothstep(.8-px,.8+px,fu));
  float saw=fract((q.y+abs(fract(q.x/3.2)-.5)*3.2)/.8)-.5;
  pil*=1.-fz;
  float iw=max(.12,px*1.2), inl=pil*(1.-smoothstep(.5,1.,pu/iw))*.12/iw;
  float joint=A.z*(1.-max(pil,fz))*(.35+.65*hair);
  // Fine running bond at arm's length. Bevels catch a hairline of
  // cool light above a dark mortar bed, fading before the joint aliases.
  float detail=st*(1.-max(pil,fz))*(1.-smoothstep(.028,.13,px));
  // far-field: the fine bond is drawn only where it shows (detail>0); elsewhere it adds nothing.
  vec4 cut=vec4(0.);
  #ifndef FULL_DETAIL
  if(detail>0.)
  #endif
  {
   vec2 bond=brick?vec2(.58,.255):mix(vec2(1.72,.82),vec2(.78,.46),up);
   cut=ashlar(q,bond,px);
   // The joint is a groove. Follow the eye into it: the near lip hides the bed and the far
   // side of the block shows, so the courses turn as you pass instead of lying on the wall.
   float groove=(1.-smoothstep(.006,.022,px))*cut.z;
   if(groove>.01){
    vec2 slant=-vec2(dot(V,T3),dot(V,B))/max(abs(dot(V,N)),.3);
    cut=ashlar(q+slant*groove*(brick?.02:.034),bond,px);
   }
  }
  // Mortar breaks where the brush is loaded. Keep the brick warmer than the cut stone.
  if(brick){
   detail*=.24+.46*smoothstep(.25,.72,hair+.4*pull);
   s*=vec3(1.22,1.05,.94);
  }
  vec3 before=s;
  s*=(1.-.42*joint)*(1.+.12*A.w);
  s*=1.+detail*(.16*cut.w-.57*cut.z+.21*cut.x-.31*cut.y);
  s+=detail*(brick?.44:1.)*vec3(.048,.063,.083)*max(0.,.58*cut.x-.82*cut.y)*(.5+.5*hair);
  drawD=s-before;
  bumpN=(T3*cut.x+B*cut.y)*.5*detail+(T3*A.x+B*A.y)*.3*(1.-max(pil,fz));
  float reed=(1.-.3*pil*near*(.5-.5*cos(7.854*q.x)))*(1.+.6*fz*near*saw);
  s*=reed;drawD*=reed;
  // bronze: reeded, verdigris gathering where the wash pools
  float stain=gfbm(q*mix(vec2(.3,.035),vec2(.08),up)+3.);
  // atmos 2026-12-15: reeds (0.4 m) only within a few metres; further out they alias into scanlines.
  float rd=15.708*q.y, km=1.-smoothstep(.004,.012,px);
  float pat=metal*smoothstep(.44,.62,stain+.2*km*(.5-.5*cos(rd))+.3*pull);
  s*=1.+.3*metal*km*sin(rd);
  s=mix(s,vec3(.24,.66,.6)*lum*(1.+.6*pull),pat*(bronze?.42:.7));
  // Grain runs along the board. Let the bristles disappear before they shimmer.
  if(timber){
   vec2 grain=q;
   #ifdef BOXES
    // A horizontal beam can face either street. Compare dimensions in its face.
    float span=dot(abs(T3),ext);
    if(span>dot(abs(B),ext))grain=q.yx;
   #endif
   float fibre=n(grain*vec2(8.,.38)+pull*.7)-.5;
   s*=vec3(1.1,.97,.83)*(1.+.55*fibre*(1.-smoothstep(.018,.08,px)));
  }
  // rain: damp stone deepens; one brushed sheen of sky, never a glint on every arris
  float wet=clamp(.3+.9*smoothstep(.38,.62,stain)+.4*up,0.,1.)*st;
  float soak=stoneFace ? .08+.16*hair : .14;
  float damp=1.-(.28+soak*filmWet)*wet;
  s*=damp;drawD*=damp*(1.-lit);
  float fres=.03+.97*pow(1.-nv,5.);
  float sheen=smoothstep(-.1,.25,pull+.6*scum)*(1.-dry);
  // Which surfaces show the captured city: metal, a wet film, and any face seen along its length.
  reflK=max(max(metal,iron?.85:0.),max(.8*filmWet,.7*smoothstep(.06,.4,fres)));
  // Warm paint passes the metal test by its colour alone; on a pitched roof it stays paint.
  if(!bronze&&N.y>.2&&N.y<.95)reflK*=1.-.75*metal;
  reflLod=mix(3.,2.2,filmWet);
  vec3 sky=gloom(reflect(-V,N));
  reflK=1.;reflLod=2.;
  if(iron){
   s*=vec3(.73,.82,.93)*(.88+.24*hair);
   s+=amb*mix(sky,vec3(.15,.26,.35),.62)*(.055+.62*fres)*(.32+.68*sheen);
  }else if(bronze){
   s+=amb*sky*vec3(1.15,.88,.58)*(.12+.58*fres)*(.6+.4*sheen)*(1.-.7*pat);
  }else if(!timber){
   s+=amb*sky*(fres*(.15+.4*wet)*sheen+.22*metal*(1.-pat));
  }
  // Stone catches a broken wash. Bronze carries a narrower, brighter rim.
  float rim=pow(clamp(1.-nv,0.,1.),3.);
  // The same sheltered film breaks over pigment and collects along the metal.
  float broken=.35+.65*sheen;
  float coat=st*sheen*(.09+.26*rim)+metal*(.14+.68*rim)*(1.-.6*pat);
  if(iron)coat=(.12+.52*rim)*broken;
  if(bronze)coat=(.09+.8*rim*rim)*broken*(1.-.6*pat);
  if(timber){s*=1.-filmWet*(.12+.18*hair);coat=.08*sheen*rim;}
  s+=filmWet*amb*sky*coat;
  s+=amb*vec3(.55,.36,.13)*inl*(.15+.8*fres)*(.4+.6*smoothstep(.35,.6,hair));
  return mix(s,c,lit);
 }
`
