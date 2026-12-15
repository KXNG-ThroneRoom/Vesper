import * as T from 'three'
import {randomSequence} from './batch.js'

// A wraparound study in charcoal, painted once. The two sides of each drag
// leave different marks: a heavy heel, then parallel, broken bristle tips.
export function cloudStudy(){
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
 const tex=new T.CanvasTexture(canvas)
 tex.flipY=false
 tex.wrapS=T.RepeatWrapping
 return tex
}

// The cloud sea (atmos, 2026-12-15). One deck of cloud fixed in the world between
// y≈428 and 486. The rich live above it. It is not a mesh: every painted surface and
// the sky dome ask the same question — how much of the deck lies between the eye and
// here, and what colour is it — so tower crowns pierce it with a soft collar, the city
// below is hidden from altitude, and the sky and the stone always meet in one value.
// Requires the `noise` chunk (gsn, gfbm, clock) and a `moon` uniform.
export const seaGLSL=`
 const float SEA_LO=428.,SEA_HI=486.;
 const vec3 SEA_HAZE=vec3(.42,.085,.05);   // the ember horizon seen from above the deck
 const vec3 SEA_ROSE=vec3(.43,.27,.31);    // moonlit shoulders
 const vec3 SEA_DUSK=vec3(.03,.027,.058);   // folds in the deck
 const vec3 SEA_EDGE=vec3(.6,.14,.065);   // where deck and sky meet
 const vec3 SEA_GLOW=vec3(.95,.34,.1);     // city light at the lips of the rifts
 vec2 seaP(vec2 xz){return xz*.0021+clock*vec2(.0019,.0007);}
 // Coverage: 1 a solid bank, 0 an open rift. Rifts gather over the district and the
 // deck closes beyond the flight bounds, hiding the edge of the world.
 float seaCover(vec2 xz){
  vec2 p=seaP(xz);
  vec2 w=vec2(.65*gsn(p*.7+3.)+.35*gsn(p*1.45+8.),.65*gsn(p*.7+vec2(31.,17.))+.35*gsn(p*1.45+vec2(5.,40.)))-.5;
  vec2 q=p+1.2*w;
  float e=.66*gfbm(q+5.)+.34*gfbm(q*2.7+w*2.+40.);
  vec2 o=(xz-vec2(0.,-390.))/vec2(620.,660.);
  float far=smoothstep(.7,1.3,length(o));
  return clamp(.76+2.7*(e-.47)+.6*far,0.,1.);
 }
 // Height of the cloud tops in metres: puffs of 150, 55 and 20 m riding on the swell.
 float seaPuff(vec2 g,float c,float detail){
  vec2 g1=mat2(.8,.6,-.6,.8)*g*.0067,g2=mat2(.34,-.94,.94,.34)*g*.019,g3=mat2(-.5,.87,-.87,-.5)*g*.052;
  float b1=abs(2.*gsn(g1+3.)-1.),b2=abs(2.*gsn(g2+9.)-1.),b3=abs(2.*gsn(g3+21.)-1.);
  return 40.*c+(22.*b1+9.*b2*detail+3.5*b3*detail)*smoothstep(.3,.7,c);
 }
 // From the abyss floor, the haze in a direction of elevation y: teal toward the walls,
 // a dull ember straight up where the sky glows through. Shared by stone and sky so
 // that, seen from the bottom, the two meet in one value.
 vec3 pitHaze(float y){return mix(vec3(.29,.43,.48),vec3(.29,.13,.115),smoothstep(.35,.97,y));}
 // rgb: the deck's colour along the ray; a: how much of what lies behind it is hidden.
 vec4 cloudSea(vec3 ro,vec3 rd,float tEnd){
  float ry=abs(rd.y)<1e-4?1e-4:rd.y;
  float ta=(SEA_LO-ro.y)/ry,tb=(SEA_HI-ro.y)/ry;
  float t0=max(0.,min(ta,tb)),t1=min(tEnd,max(ta,tb));
  if(t1<=t0)return vec4(0.);
  // Find the surface the eye meets: sample where the ray enters, then let the deck's
  // top sink into its rifts and look again (one step of relief).
  vec3 m=ro+rd*t0;
  float c=seaCover(m.xz);
  float top=SEA_HI-50.*(1.-c),bot=SEA_LO+22.*(1.-c);
  float above=step(top,ro.y),below=step(ro.y,bot);
  if(above+below>0.){m=ro+rd*max(0.,((above>0.?top:bot)-ro.y)/ry);c=seaCover(m.xz);top=SEA_HI-50.*(1.-c);bot=SEA_LO+22.*(1.-c);}
  ta=(bot-ro.y)/ry;tb=(top-ro.y)/ry;
  float s0=max(0.,min(ta,tb)),s1=min(min(tEnd,max(ta,tb)),s0+2400.);
  float L=max(0.,s1-s0);
  float dens=smoothstep(.3,.6,c);
  // Seen across from above or below the deck is dense; from inside you see a little way.
  float a=1.-exp(-mix(.05,.13,above+below)*L*dens);
  // Looking down through a rift the city lies deep in glowing haze, never bare.
  float endY=ro.y+rd.y*min(tEnd,1e5);
  a=1.-(1.-a)*(1.-.6*above*(1.-smoothstep(bot-80.,bot,endY)));
  // Billows: rounded puffs with creases between them (|2n-1| at three sizes), on the
  // deck's own swell. The moon lights the shoulders that face it; the light is laid in
  // three values with lost and found edges, and a dry bristle drags across the tops.
  float detail=exp(-s0*.0009);
  vec2 g=m.xz+clock*vec2(.6,.25);
  vec3 hx=vec3(seaPuff(g,c,detail),seaPuff(g+vec2(5.,0.),c,detail),seaPuff(g+vec2(0.,5.),c,detail));
  vec3 Nc=normalize(vec3(hx.x-hx.y,9.,hx.x-hx.z));
  float diff=dot(Nc,normalize(vec3(-.75,.62,.42)));
  // Cloud is not stone: light wraps round the puffs and the creases stay luminous.
  float puff=clamp((hx.x-40.*c)/26.,0.,1.);
  float soft=mix(.08,.2,gsn(g*.012+70.));
  float lit=.55*smoothstep(.45-soft,.75+soft,diff)+.45*smoothstep(.25,.75,puff);
  vec2 sw=vec2(.9*g.x-.43*g.y,.43*g.x+.9*g.y)*.02;
  float bristle=(.6*n(sw*vec2(3.,30.))+.4*n(sw*vec2(8.,80.)))-.5;
  float h=clamp((m.y-SEA_LO)/(SEA_HI-SEA_LO),0.,1.);
  vec3 col=mix(SEA_DUSK,SEA_ROSE,(.2+.8*lit)*smoothstep(.42,.82,c));
  col+=vec3(.035,.025,.05)*(1.-lit)*smoothstep(.5,.9,c);
  col*=1.+.3*bristle*detail;
  // Toward the horizon the tops take the ember glow on their backs.
  float graze=pow(1.-abs(rd.y),6.);
  col=mix(col,SEA_HAZE*(.8+.6*lit),graze*.75*smoothstep(.4,.8,c));
  // The lips of the rifts are lit from below; inside, the city lies in a dark warm haze.
  float lip=smoothstep(.3,.42,c)*(1.-smoothstep(.42,.54,c));
  col=mix(col,vec3(.06,.03,.04),(1.-dens)*above);
  col+=SEA_GLOW*lip*.13*above;
  // Seen from inside or under, the deck is the painted ceiling: dark crimson, lit from below.
  // Inside it, banks loom out of the murk at two depths as the glider passes through.
  vec3 inner=mix(vec3(.1,.02,.03),vec3(.4,.085,.05),(1.-h)*(.4+.6*c));
  if(above+below<.5){
   vec3 r1=ro+rd*min(28.,L),r2=ro+rd*min(75.,L);
   float bank=smoothstep(.4,.7,.6*gsn(r1.xz*.045+r1.y*.03)+.4*gsn(r2.xz*.02+r2.y*.02+40.));
   inner=mix(vec3(.07,.018,.03),vec3(.34,.1,.08),clamp(.5-.6*rd.y+.0*h,0.,1.)*(.3+.7*bank));
   inner+=vec3(.1,.05,.06)*smoothstep(.2,.8,rd.y)*(1.-bank);
  }
  col=mix(col,inner,(1.-above)*.85);
  // Distance lays the ember haze over it, so the deck meets the horizon without a line.
  col=mix(col,SEA_HAZE,1.-exp(-.00036*s0));
  col=mix(col,SEA_EDGE,smoothstep(.9,1.,1.-exp(-.00042*s0))*above);
  return vec4(col,a);
 }
`
