import {wakeGLSL} from './wake.js'
// A painted room behind each lit pane. Room placement is fixed to the building,
// so the view through the curtains shifts slightly when leaning forward.
//
// r4-facades (2026-12-16): rooms now belong to a building and a class. A slow city-wide field
// (about one tower across) gives each building its temperament: how many of its rooms are out,
// its colour temperature from candle amber to cold office white, and how it dresses its windows
// (curtains, venetian blinds, a bare bulb in the corner). Altitude sets the class: below the
// market rooms are dense, warm and cluttered (plants on the sill, washing behind the glass);
// above the cloud line they are tall, few and champagne-pale.
export const glass=`
${wakeGLSL}
// The low sky moves as a single wash across a bank. Slightly uneven panes
// catch different amounts of it. Keep the lamp and silhouettes behind it.
vec3 paneSky(vec3 V,vec3 N,float seed){
 float grazing=1.-clamp(abs(dot(N,V)),0.,1.);
 vec3 ray=reflect(-V,N);
 // A blue strip of haze below the ember horizon, softer than the sky on metal.
 float bank=1.-smoothstep(.04,.48,abs(ray.y+.36+.12*ray.x));
 // The captured city lies over that wash (src/reflection.js). Each pane sits a little out of true,
 // so a bank of windows breaks the skyline into facets instead of one flat mirror.
 vec4 city=vec4(0.);
 if(reflOn>0.){
  reflLod=1.2;city=cityBrushed(normalize(ray+(fract(seed*vec3(17.3,91.7,43.1))-.5)*vec3(.16,.1,.16)));reflLod=2.;
  reflK=0.; // the wash below stays the plain gradient
 }
 vec3 sky=mix(gloom(ray),vec3(.1,.19,.28),.38)+vec3(.04,.12,.19)*bank;
 reflK=1.;
 float catchLight=.085+.11*bank+.32*grazing*grazing+filmWet*(.09+.26*grazing);
 float uneven=.78+.44*fract(seed*7.3);
 return sky*catchLight*uneven*(1.-.45*city.a)+city.rgb*(.34+.7*grazing*grazing+.12*filmWet)*uneven;
}
vec3 windowLight(vec3 paintColor,vec3 pane,vec3 p,vec3 N,out bool roomLit){
 roomLit=false;
 vec2 q=pane.xy;
 vec2 dp=max(fwidth(q),vec2(.0005));
 float key=pane.z;
 // r4-facades: not a room. Ids from 100 are light-bearing glass laid by src/details.js:
 // 100-110 neon, lit dials and frieze slots (fraction sets the strength); 110+ stained glass.
 if(key>100.){
  if(key<110.)return paintColor*(.9+fract(key)*1.4);
  float lead=max(1.-smoothstep(0.,.07+1.5*dp.x,min(q.x,1.-q.x)),1.-smoothstep(0.,.07+1.5*dp.y,min(q.y,1.-q.y)));
  float mott=.6+.8*n(p.xy*2.3+p.z*1.7+fract(key)*40.);
  return mix(mix(paintColor*paintColor*2.4,paintColor*1.2,.3)*mott,vec3(.02,.017,.024),lead*.8*(1.-smoothstep(.2,.5,max(dp.x,dp.y))));
 }
 vec3 v=normalize(p-cameraPosition);
 vec2 interior=q+vec2(dot(v,vec3(N.z,0.,-N.x)),v.y)*.26;
 float lit=fract(key*27.6);
 float shade=fract(key*31.03);
 float desk=fract(key*91.1);
 // The building's temperament and the room's class.
 float bt=gsn(p.xz*.0105+vec2(3.1,7.7)),bs=gsn(p.xz*.0105+vec2(19.,2.3));
 float poor=1.-smoothstep(-150.,-70.,p.y),rich=smoothstep(110.,190.,p.y);
 // Some buildings keep early hours: up to a third of their rooms are out.
 float dim=step(fract(key*41.7),.36*smoothstep(.56,.74,bt)*(1.-poor));
 roomLit=dim<.5;
 // No two rooms keep the same hours: neighbourhoods of the facade burn together,
 // from low ember to hot cream, with the odd room in a cold lamp.
 float tier=fract(key*7.31),warmth=fract(key*3.77);
 float block=gsn(p.xz*.035+p.y*.06);
 float glow=mix(.42,1.22,smoothstep(.15,.85,.55*tier+.65*block-.1));
 vec3 windowTint=mix(vec3(1.12,.84,.6),vec3(1.,1.,1.03),warmth);
 windowTint=mix(windowTint,vec3(1.18,.56,.4),step(.86,warmth)*step(tier,.6));
 windowTint=mix(windowTint,vec3(.8,.98,1.1),step(.965,tier));
 // Colour temperature by building: candle amber, cream, or cold office white; class pulls it.
 vec3 temper=mix(vec3(1.14,.78,.5),vec3(1.,.97,.92),smoothstep(.3,.5,bs));
 temper=mix(temper,vec3(.86,.96,1.08),smoothstep(.74,.8,bt)*(1.-poor));
 temper=mix(temper,vec3(1.16,.7,.42),poor*.7);
 temper=mix(temper,vec3(1.06,.96,.82),rich*.6);
 windowTint*=temper;
 paintColor*=windowTint*glow*mix(1.,1.12,rich);
 // far-field: once a pane is under a pixel or two the room below is wholly replaced by its average
 // (the closing mix), so skip drawing it. Same result, bit for bit; FULL_DETAIL keeps the long way.
 float farK=smoothstep(.16,.68,max(dp.x,dp.y));
 #ifndef FULL_DETAIL
 if(farK>=1.)return paintColor*mix(1.14,.12,dim);
 #endif
 float w=abs(interior.x-.51);
 float fold=.5+.5*sin(interior.x*31.+key);
 float draw=smoothstep(.27-.18*shade,.37-.18*shade,w-.07*sin(q.y*3.14));
 // Dress: curtains on most buildings; venetian blinds on the offices; bare rooms down below.
 float venetian=smoothstep(.6,.66,bs)*(1.-poor);
 float bare=poor*step(.5,fract(key*5.3));
 float curtain=draw*(.37+.36*fold)*(1.-venetian)*(1.-.7*bare);
 float blind=step(.54,lit)*smoothstep(.9-.6*shade,.92-.6*shade,q.y)*(1.-venetian);
 float raised=.35+.6*fract(key*17.9);
 // Thin slats tend to their mean once a pixel spans a full period.
 float stripe=smoothstep(.35,.65,fract(q.y*18.+.5*q.x));
 float filtered=mix(stripe,.5,smoothstep(.28,1.,18.*dp.y+.5*dp.x));
 float slats=venetian*(1.-smoothstep(raised-dp.y*.5,raised+dp.y*.5,q.y))*(.35+.45*filtered);
 float sill=1.-smoothstep(.025,.065+dp.y,q.y);
 float rail=abs(q.y-.67);
 float frame=1.-smoothstep(.012,.012+dp.y,rail);
 float centre=1.-smoothstep(.016,.016+dp.x,abs(q.x-.5));
 float jamb=1.-smoothstep(.46-dp.x,.5,abs(q.x-.5));
 float lamp=exp(-5.*length((interior-vec2(.2+.53*lit,.41))*vec2(1.25,1.)));
 // A bare bulb in the corner of the room, hard and small.
 float bulb=exp(-60.*dot(interior-vec2(.12+.76*step(.5,desk),.78),interior-vec2(.12+.76*step(.5,desk),.78)))*bare;
 float floorLine=.1+.19*desk;
 float furniture=(1.-smoothstep(floorLine,floorLine+dp.y,interior.y))*step(.35,desk);
 vec3 room=paintColor*(1.43-.56*curtain-.52*blind-.6*furniture-.62*slats)*(.68+.42*q.y);
 // the glass itself is laid in with a dragged brush, not a flat fill
 room*=.88+.24*n(vec2(q.x*7.+key*61.,q.y*1.3+key*17.));
 room+=vec3(1.,.61,.24)*windowTint*lamp*.66*glow*(1.-.5*venetian);
 room+=vec3(1.,.82,.55)*bulb*1.4;
 // Someone is home: now and then a figure stands at the glass, head and shoulders against the lamp.
 vec2 fp=vec2(interior.x-(.32+.36*fract(key*13.7)),interior.y);
 float head=length((fp-vec2(0.,.5))/vec2(.115,.07));
 float torso=length(max(abs(fp-vec2(0.,.2))-vec2(.1,.17),0.)/vec2(.1,.06));
 float soft=8.*max(dp.x,dp.y);
 float figure=step(fract(key*57.31),.15)*(1.-smoothstep(.92-soft,1.08+soft,min(head,torso)))*(1.-.55*draw);
 room*=1.-.84*figure;
 // Below the market a plant or a jar stands on the sill: a dark leafy shape against the room.
 vec2 pp=(q-vec2(.22+.56*step(.5,fract(key*9.1)),.12))/vec2(.13,.12);
 float leaves=n(q*vec2(40.,30.)+key*13.);
 float plant=step(fract(key*23.3),.25+.25*poor)*(1.-smoothstep(.75,1.05+soft,length(pp)+.35*leaves-.1))*step(.06,q.y);
 room*=1.-.86*plant*(1.-rich);
 room=mix(room,vec3(.032,.047,.062),max(max(frame,centre*.74),max(1.-jamb,sill))*.87);
 room+=vec3(.046,.12,.18)*(.5+.5*sin(q.x*13.+q.y*3.+key))*smoothstep(.44,.92,q.y);
 // A room that is out: the pane holds a little of the sky and a dim shape of the room.
 if(dim>.5){
  float edge=max(max(frame,centre*.74),max(1.-jamb,sill));
  vec3 inside=paintColor*.045+vec3(.02,.03,.045)*(.6+.8*q.y);
  room=(inside*(1.-.28*curtain-.32*furniture)+paneSky(-v,N,key))*(1.-.64*edge);
 }
 return mix(room,paintColor*mix(1.14,.12,dim),farK);
}
// Procedural facades combine several rooms and masonry in one fragment.
vec3 windowLight(vec3 paintColor,vec3 pane,vec3 p,vec3 N){
 bool unused;
 return windowLight(paintColor,pane,p,N,unused);
}
`
