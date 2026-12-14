import {hotel} from './hotel.js'
import {glass} from './glass.js'
import {illumination} from './lighting.js'
import {stone} from './stone.js'
import * as T from 'three'
import {randomSequence} from './batch.js'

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
 float gsn(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return texture2D(paper,(i+f+.5)/256.).r;
 }
 float gfbm(vec2 p){
  return .5*gsn(p)+.25*gsn(p*2.03+7.)+.125*gsn(p*4.1+13.)+.0625*gsn(p*8.3+29.);
 }
`
export function sky(uniforms){
 const g=new T.SphereGeometry(3600,32,16)
 const mat=new T.ShaderMaterial({uniforms,side:T.BackSide,depthWrite:false,
 vertexShader:`varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:noise+`
 varying vec3 v;
 void main(){
  vec3 d=normalize(v);
  // A cloud deck in true perspective: broad masses overhead that flatten
  // and stack toward the ember horizon, as on a painted backdrop.
  vec2 p=d.xz/(max(d.y,0.)+.34);
  p+=clock*vec2(.0045,.0012);
  vec2 w=vec2(gfbm(p*.55+3.),gfbm(p*.55+vec2(31.,17.)))-.47;
  vec2 q=p+1.25*w;
  vec2 s=vec2(.94*q.x-.34*q.y,.34*q.x+.94*q.y); // the sweep of the brush
  float big=gfbm(s*vec2(.5,1.15));
  float mid=gfbm(s*vec2(1.5,3.6)+big*1.6+40.);
  float lee=gfbm((s+vec2(.05,.2))*vec2(.5,1.15));
  float mass=big*.7+mid*.3;
  // One heavy bank of smoke leans in from the left; the right stays open.
  mass+=.22*(gfbm(p*.19+vec2(11.,4.))-.47)-.045*d.x*(1.-max(d.y,0.));
  float bristle=.6*n(s*vec2(5.,64.)+big*3.)+.4*n(s*vec2(11.,170.));
  // Three grouped values. Edges are lost on one flank and found on another,
  // and break up where the brush runs dry.
  float soft=mix(.02,.11,gsn(q*.8+70.));
  float e=mass+.045*(bristle-.5);
  float t1=smoothstep(.43-soft,.43+soft,e);
  float t2=smoothstep(.52-soft*.6,.52+soft*.6,e+.03*(mid-.47));
  float gr=length(vec2(d.x+.045,(d.y-.1)*1.5));
  vec3 open=mix(vec3(1.,.4,.11),vec3(.8,.13,.05),smoothstep(0.,.42,gr));
  open=mix(open,vec3(.4,.035,.04),smoothstep(.3,1.05,gr));
  open=mix(open,vec3(.12,.014,.04),smoothstep(.45,1.,d.y));
  vec3 body=mix(vec3(.4,.055,.04),vec3(.15,.018,.04),smoothstep(.05,.75,gr));
  vec3 core=mix(vec3(.16,.022,.035),vec3(.055,.01,.03),smoothstep(0.,.6,gr));
  vec3 c=mix(open,body,t1*.9);
  c=mix(c,core,t2*.92);
  // Bellies facing the glow catch it.
  float under=clamp((big-lee)*7.,0.,1.)*t1;
  c+=vec3(.75,.2,.05)*under*(1.-.55*t2)*exp(-1.6*gr)*.55;
  c*=1.+.22*(bristle-.5)*(.4+.6*t1)+.24*(gfbm(q*2.7+5.)-.47);
  c=mix(c,vec3(.41,.56,.61),1.-smoothstep(-.48,.056,d.y));
  gl_FragColor=vec4(c,1.);
 }`})
 const m=new T.Mesh(g,mat);m.renderOrder=5; return m
}

export function paint(uniforms,boxes,kind){
 return new T.ShaderMaterial({uniforms,defines:{[kind]:1,...(boxes?{BOXES:1}:{}),...(!boxes&&kind==="BUILDING"?{PANES:1}:{})},side:boxes?T.FrontSide:T.DoubleSide,
 vertexShader:`
 varying vec3 world,hue;
 varying float glassy;
 #ifdef BOXES
 varying vec3 lp,ext,bn;
 #endif
 #ifdef PANES
 attribute vec3 paneId;varying vec3 pane;
 #endif
 ${boxes?'':'attribute vec3 tint;'}
 void main(){
   ${boxes?`vec4 pos=modelMatrix*instanceMatrix*vec4(position,1.);
   hue=instanceColor*(1.-abs(normal.x)*.33+normal.y*.25);
   if(normal.y<0.)hue*=.52;
   glassy=step(.99,instanceColor.r);
   ext=.5*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
   lp=position*2.*ext; bn=normal;`:`vec4 pos=modelMatrix*vec4(position,1.); hue=tint; glassy=step(.99,tint.r);`}
   world=pos.xyz;
   #ifdef PANES
    pane=paneId;
   #endif
   gl_Position=projectionMatrix*viewMatrix*pos;
 }`,
 fragmentShader:noise+illumination+stone+glass+hotel+`
 varying vec3 world,hue;
 varying float glassy;
 uniform vec3 hotelOrigin;
 uniform float sightline;
 #ifdef BOXES
 varying vec3 lp,ext,bn;
 #endif
 #ifdef PANES
 varying vec3 pane;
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
 void main(){
  #ifdef AVENUE
    // The railway runs through the vaulted bases of the tower blocks.
    if(world.y < -290. - .05*world.x*world.x && abs(world.x)<16. && world.z > -175.)discard;
  #endif
  float dist=distance(world,cameraPosition);
  vec2 wall=vec2(world.x+world.z*.83,world.y);
  
  vec3 N=normalize(cross(dFdx(world),dFdy(world)));
  vec3 tone=hue;
  #ifdef PANES
   // Floodlit recesses are bare stone underneath; their tint is the lamp's colour.
   float washK=step(pane.z,-.5);
   tone=mix(hue,vec3(.034,.038,.062),washK);
  #endif
  vec3 c=tone;
  #ifdef BUILDING
    // A gilded ledge reflects sky on its horizontal lip. Only its narrow
    // upright edge reads as a gold stripe when looking down the shaft.
    vec3 baseColor=mix(tone,tone*.19+vec3(.008,.019,.024),smoothstep(.8,.99,N.y));
    c=material(baseColor,world,N,dist);
  #else
    vec3 raw=c,gp=world,gN=N;
    float gu=.025;
    float bright=smoothstep(.19,.58,max(tone.r,max(tone.g,tone.b)));
    float keep=glassy;
    #ifdef RAIL
     gu=.4;
    #endif
    #ifdef ENGINE
     // The train carries its own paint: strokes ride with the carriages.
     mat2 rot=mat2(.932327,-.361615,.361615,.932327);
     vec3 er=world-vec3(0.,-44.,-127.);
     vec2 et=rot*er.xz,en=rot*N.xz;
     gp=vec3(et.x-nose,er.y,et.y);gN=vec3(en.x,N.y,en.y);gu=.3;
     keep=smoothstep(.6,.85,max(tone.r,max(tone.g,tone.b)));
    #endif
    c=gouache(c,gp,gN,gu);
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
      vec3 rr=world-vec3(0.,-44.,-127.);
      float ax=.932327*rr.x+.361615*rr.z;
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
  c=lightScene(c,tone,world,N,dist);
  #ifdef PANES
   if(pane.z>.5)c=windowLight(hue,pane,world,N);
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
   c=facadeLights(c,world-hotelOrigin,N,hue);
  #endif
  #ifdef BOXES
  {
   // Arrises are drawn by hand: a broken catch-light where an edge faces the
   // sky or a lamp, an ink line where it turns under, and nothing in between.
   // The original lookout faces the dressed sides of the towers. Light the
   // returns as well, with recessed paired windows on the large blind walls.
   #ifdef AVENUE
    bool rear=bn.z<-.9 || (abs(bn.x)>.9 && bn.x*world.x>0.);
    if(rear && min(ext.x,ext.z)>4. && ext.y>6.){
      float span=bn.z<-.9?ext.x:ext.z;
      float along=bn.z<-.9?lp.x:lp.z;
      vec2 grid=vec2(along/span*.5+.5, (ext.y-lp.y)/4.65) * vec2(max(3.,floor(span/2.9)),1.);
      vec2 id=floor(grid), cell=abs(fract(grid)-.5);
      float aa=clamp(dist*.00027,.008,.12);
      float bay=1.-smoothstep(.31-aa,.31+aa,cell.x);
      float glass=(1.-smoothstep(.19-aa,.19+aa,cell.x))*(1.-smoothstep(.26-aa,.26+aa,cell.y));
      float light=n(id+floor(world.xz-lp.xz)*.43);
      float frame=smoothstep(.015,.015+aa,cell.x)*smoothstep(.012,.012+aa,abs(cell.y-.12));
      c*=1.-.32*bay-.27*glass;
      if(light>.81)c+=glass*frame*vec3(1.,.70,.39)*(.27+3.25*(light-.81));
    }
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
     line*=1.-smoothstep(260.,620.,dist);
    #else
     float ef=1.1;
    #endif
   #endif
   vec2 ec=vec2(dot(world,vec3(1.,.7,1.3)),dot(world,vec3(-.6,1.1,.4)))*ef;
   float found=smoothstep(.46,.6,.6*n(ec)+.5*n(ec*.11+9.));
   c+=edgeTint*line*found*top;
   c*=1.-.5*line*(1.-top)*(1.-found);
  }
  #endif
  float layer=1.-exp(-.00076*max(0.,dist-80.));
  float mist=wash(vec2(wall.x*.012+clock*.015,world.y*.045+world.z*.003));
  float depth=-world.y+65.*(mist-.5);
  float low=smoothstep(0.,405.,depth);
  float high=smoothstep(-30.,160.,world.y);
  vec3 fog=mix(vec3(.25,.167,.205),vec3(.62,.092,.052),high);
  fog=mix(fog,vec3(.21,.47,.57),smoothstep(-20.,160.,depth));
  fog=mix(fog,vec3(.49,.69,.73),low*low);
  layer+= (1.-layer)*low*.98;
  float vapor=smoothstep(.37,.8,mist)*smoothstep(25.,190.,depth);
  float shelf=smoothstep(125.,520.,dist)*exp(-.00046*(depth-45.)*(depth-45.));
  vec3 vapourColor=vec3(.19,.39,.52);
  c=mix(c,vapourColor,shelf*(.18+.32*mist));
  layer+=(1.-layer)*vapor*.42;
  // Looking into the lowest street with the long lens reveals the
  // pockets between drifting banks, keeping the wider canyon luminous.
  float opening=smoothstep(150.,320.,depth)*sightline;
  layer*=1.-opening*(.71-.22*mist);
  fog=mix(fog,vec3(.17,.31,.39),opening);
  // On descent the nearby air clears before street lamps emerge.
  layer*=mix(1.,smoothstep(6.,150.,dist),smoothstep(45.,200.,-cameraPosition.y));
  float street=smoothstep(210.,304.,-cameraPosition.y);
  if(street>0.){
    vec3 above=c;
    float wetLight=wash(world.xz*vec2(3.3,.76));
    float lampDist=length(vec2(abs(world.x)-5.4,mod(world.z-60.+8.5,17.)-8.5));
    c+=vec3(.83,.36,.12)*exp(-lampDist*.4-abs(world.y+319.)*.15)*(.34+wetLight);
    c+=vec3(.044,.095,.112)*wetLight;
    if(world.y<-324.68){
      float stripe=exp(-1.35*abs(abs(world.x)-4.7));
      c+=vec3(.19,.11,.045)*stripe*wetLight*2.+vec3(.04,.07,.1)*wetLight;
    }
    c=mix(above,c,street);
    fog=mix(fog,mix(vec3(.13,.24,.32),vec3(.31,.46,.51),smoothstep(25.,180.,dist)),street);
    layer=mix(layer,1.-exp(-.013*max(dist-11.,0.)),street);
  }
  c=mix(c,fog,layer);
  gl_FragColor=vec4(c,1.);
 }`})
}

export function halo(uniforms){
 return new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
 vertexShader:`attribute vec4 centerRadius,radiance;varying vec2 q;varying vec4 tint;
 void main(){
 vec4 pos=modelViewMatrix*vec4(centerRadius.xyz,1.);
 q=position.xy;pos.xy+=q*centerRadius.w;pos.z+=centerRadius.w*.1;
 tint=radiance;tint.a*=mix(1.,.34*exp(-max(0.,-pos.z-8.)*.036),smoothstep(210.,304.,-cameraPosition.y));tint.a*=exp(-max(0.,-pos.z-180.)*.0025);
 gl_Position=projectionMatrix*pos;
 }`,
 fragmentShader:`varying vec2 q;varying vec4 tint;
 void main(){float f=max(0.,1.-length(q));gl_FragColor=vec4(tint.rgb,tint.a*f*f*f);}`})
}
