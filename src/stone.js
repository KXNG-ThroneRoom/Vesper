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
 vec3 material(vec3 c,vec3 p,vec3 N,float dist){
  float lum=max(c.r,max(c.g,c.b));
  float lit=max(smoothstep(.4,.62,lum),smoothstep(.2,.32,c.r-c.b)); // windows, gold: untouched
  float metal=smoothstep(.01,.04,c.r-c.b)*smoothstep(.08,.18,lum), st=1.-metal;
  float amb=clamp(.3+4.*lum,0.,1.); // keeps additive light out of deep shadow
  vec3 V=normalize(cameraPosition-p);
  float px=dist*.00105/max(abs(dot(N,V)),.3), up=step(.5,abs(N.y)), side=1.-up;
  vec2 t=N.xz/max(length(N.xz),1e-4);
  vec3 T3=mix(vec3(-t.y,0.,t.x),vec3(1.,0.,0.),up), B=mix(vec3(0.,1.,0.),vec3(0.,0.,1.),up);
  vec2 q=vec2(dot(p,T3),dot(p,B));
  // weather: slow stains, sliding rain streaks, grain
  float stain=wash(q*mix(vec2(.5,.045),vec2(.07),up)+3.);
  float streak=smoothstep(.55,.85,n(vec2(q.x*2.6,q.y*.09+clock*.5)))*side;
  float gr=wash(q*2.7)-.5, ch=wash(q*.19+17.)-.5;
  float wet=clamp(.35+.9*smoothstep(.35,.7,stain)+.5*streak+.4*up,0.,1.);
  // masonry: giant rusticated blocks with finer courses inside
  vec4 A=ashlar(q,vec2(4.2,2.15),px)*st, a=ashlar(q,vec2(1.38,.72),px)*st;
  vec2 g=(A.xy+.45*a.xy)*(.18+.5*stain);
  float joint=max(A.z,.7*a.z), kf=1.-smoothstep(.1,.45,px/.8);
  // fluted pilasters every 12.8 m with a raised edge and a thin gilt inlay down the centre
  float pc=fract(q.x/12.8)-.5, pu=abs(pc)*12.8;
  float pil=side*st*(1.-smoothstep(1.6-px,1.6+px,pu));
  float fl=cos(7.854*q.x);
  g=mix(g,vec2(sin(7.854*q.x)*kf,0.),pil);
  g.x+=sign(pc)*side*st*(1.-smoothstep(0.,px*1.5+.15,abs(pu-1.6)));
  float iw=max(.12,px*1.2), inl=pil*(1.-smoothstep(.5,1.,pu/iw))*.12/iw;
  // chevron frieze every 25.6 m interrupts blocks and flutes
  float fc=fract(q.y/25.6)-.5, fu=abs(fc)*25.6;
  float fz=side*st*(1.-smoothstep(.8-px,.8+px,fu));
  float saw=fract((q.y+abs(fract(q.x/3.2)-.5)*3.2)/.8)-.5;
  g=mix(g,vec2(0.),fz); pil*=1.-fz; inl*=1.-fz; joint*=1.-max(pil,fz);
  g.y+=sign(fc)*side*st*(1.-smoothstep(0.,px*1.5+.15,abs(fu-.8)));
  // bronze: reeded layers, verdigris pooling in grooves and under stains
  float rd=q.y*2.5, km=1.-smoothstep(.1,.45,px/.4);
  g=mix(g,vec2(0.,sin(6.2832*rd)*km),metal);
  float pat=metal*smoothstep(.42,.62,stain+.25*km*(.5-.5*cos(6.2832*rd))+.3*gr);
  // albedo
  // gouache laid in long pulls down the wall, with broad warm/cool passes;
  // the block courses sit underneath as drawing, not as a tiled texture
  float br=wash(q*mix(vec2(1.9,.085),vec2(.5),up)+41.)-.5;
  float tide=wash(q*.045+9.)-.5;
  // a broad flat brush over the top, wide enough to read from across the chasm
  float pull=wash(q*mix(vec2(.3,.014),vec2(.1),up)+73.)-.5;
  vec3 s=c*(1.+.17*gr+.3*ch+.5*br+.6*tide+.7*pull+.12*A.w+.13*a.w);
  s*=mix(vec3(.9,1.,1.1),vec3(1.1,1.,.92),clamp(.5+1.6*tide+.8*br,0.,1.));
  s*=(1.-.2*joint)*(1.-.4*pil*kf*(.5-.5*fl))*(1.+1.1*fz*kf*saw);
  s=mix(s,vec3(.3,.85,.75)*lum*(1.1+.6*gr),pat*.75);
  s*=mix(1.,.66,wet*.6*st);
  // relief light: moon rakes the bevels, sky fills upward-facing cuts
  vec3 bump=T3*g.x+B*g.y;
  float rel=dot(bump,MOON)+.3*g.y;
  s*=clamp(1.+.85*rel,.25,2.2);
  s+=vec3(.06,.17,.22)*max(rel,0.)*.35*amb;
  // wet specular: fresnel mirror of the sky, moon glint, ember-tinted runoff
  vec3 Nb=normalize(N+.51*bump), R=reflect(-V,Nb);
  float fres=.03+.97*pow(1.-max(dot(Nb,V),0.),5.);
  float gl=pow(max(dot(Nb,normalize(MOON+V)),0.),40.);
  vec3 env=gloom(R);
  s+=amb*(env*(.49*fres*wet+.25*metal*(1.-pat)+.08*streak)+vec3(.1,.34,.44)*gl*(.25*wet+.4*metal));
  s+=amb*vec3(.5,.11,.05)*streak*.05*smoothstep(.3,.7,stain);
  s+=amb*vec3(.55,.36,.13)*inl*(.12+fres+.5*streak+2.*gl);
  return mix(s,c,lit);
 }
`
