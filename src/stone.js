// Wet carved limestone + oxidized bronze for the nocturne. Inject after `noise`; call material() before fog.
export const stone=`
 const vec3 MOON=vec3(-.527,.726,.441);
 // Running-bond blocks of size s (m): xy = bevel slope, z = mortar joint, w = per-block tone. Fades out as px nears s.
 vec4 ashlar(vec2 q,vec2 s,float px){
  q/=s; q.x+=.5*mod(floor(q.y),2.);
  vec2 id=floor(q), f=fract(q)-.5;
  vec2 e=clamp((.5-abs(f))*s/max(.12*s.y,px*1.6),0.,1.);
  float tone=fract(sin(dot(id,vec2(127.1,311.7)))*43758.5)-.5;
  float j=1.-smoothstep(0.,.4,min(e.x,e.y));
  return vec4(sign(f)*4.*e*(1.-e),j,tone)*(1.-smoothstep(.1,.5,px/s.y));
 }
 // What a wet surface mirrors: ember horizon, bruised zenith, low mist, petrol-blue moon lobe.
 vec3 gloom(vec3 r){
  vec3 s=mix(vec3(.52,.13,.065),vec3(.05,.03,.07),smoothstep(-.1,.7,r.y));
  s=mix(vec3(.16,.2,.26),s,smoothstep(-.45,0.,r.y));
  return s+vec3(.1,.38,.5)*pow(max(dot(r,MOON),0.),18.);
 }
 // Gouache over carved stone. A city-wide sweep groups neighbouring walls into
 // a few masses; inside them loaded pulls run down each face, dry drag lets the
 // dark sheet through, and a restrained scumble leans the same way everywhere.
 // Masonry is inked in near the eye and dissolves into the wash beyond.
 vec3 material(vec3 c,vec3 p,vec3 N,float dist){
  float lum=max(c.r,max(c.g,c.b));
  float lit=max(smoothstep(.4,.62,lum),smoothstep(.2,.32,c.r-c.b)); // windows, gold: untouched
  float metal=smoothstep(.01,.04,c.r-c.b)*smoothstep(.08,.18,lum), st=1.-metal;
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
  vec4 A=ashlar(q,vec2(4.2,2.15),px)*st;
  float pc=fract(q.x/12.8)-.5, pu=abs(pc)*12.8;
  float pil=side*st*(1.-smoothstep(1.6-px,1.6+px,pu));
  float fc=fract(q.y/25.6)-.5, fu=abs(fc)*25.6;
  float fz=side*st*(1.-smoothstep(.8-px,.8+px,fu));
  float saw=fract((q.y+abs(fract(q.x/3.2)-.5)*3.2)/.8)-.5;
  pil*=1.-fz;
  float iw=max(.12,px*1.2), inl=pil*(1.-smoothstep(.5,1.,pu/iw))*.12/iw;
  float joint=A.z*(1.-max(pil,fz))*(.35+.65*hair);
  // Fine running bond at arm's length. Bevels catch a hairline of
  // cool light above a dark mortar bed, fading before the joint aliases.
  vec4 cut=ashlar(q,mix(vec2(1.72,.82),vec2(.78,.46),up),px);
  float detail=st*(1.-max(pil,fz))*(1.-smoothstep(.028,.13,px));
  s*=(1.-.42*joint)*(1.+.12*A.w);
  s*=1.+detail*(.16*cut.w-.57*cut.z+.21*cut.x-.31*cut.y);
  s+=detail*vec3(.048,.063,.083)*max(0.,.58*cut.x-.82*cut.y)*(.5+.5*hair);
  s*=(1.-.3*pil*near*(.5-.5*cos(7.854*q.x)))*(1.+.6*fz*near*saw);
  // bronze: reeded, verdigris gathering where the wash pools
  float stain=gfbm(q*mix(vec2(.3,.035),vec2(.08),up)+3.);
  // atmos 2026-12-15: reeds (0.4 m) only within a few metres; further out they alias into scanlines.
  float rd=15.708*q.y, km=1.-smoothstep(.004,.012,px);
  float pat=metal*smoothstep(.44,.62,stain+.2*km*(.5-.5*cos(rd))+.3*pull);
  s*=1.+.3*metal*km*sin(rd);
  s=mix(s,vec3(.24,.66,.6)*lum*(1.+.6*pull),pat*.7);
  // rain: damp stone deepens; one brushed sheen of sky, never a glint on every arris
  float wet=clamp(.3+.9*smoothstep(.38,.62,stain)+.4*up,0.,1.)*st;
  s*=1.-.28*wet;
  float fres=.03+.97*pow(1.-nv,5.);
  float sheen=smoothstep(-.1,.25,pull+.6*scum)*(1.-dry);
  s+=amb*gloom(reflect(-V,N))*(fres*(.15+.4*wet)*sheen+.22*metal*(1.-pat));
  s+=amb*vec3(.55,.36,.13)*inl*(.15+.8*fres)*(.4+.6*smoothstep(.35,.6,hair));
  return mix(s,c,lit);
 }
`
