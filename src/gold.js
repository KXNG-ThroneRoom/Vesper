// gold (2026-12-21): one gold for the whole city's architecture, lit by angle.
//
// Every gilt surface (the gold lines up the towers, cornices and crown trim, the hotel's gilding,
// the plaza's gilt, the cast eagles, crests and finials) shares one base colour, GOLD, and one
// shading function, gold() below. Its brightness comes only from the angle between the surface,
// the light and the eye, the way polished metal behaves:
//  - it mirrors the captured city (stone.js gloom(), src/reflection.js): red sky, lit crowns,
//    dark towers, each where it really stands. No texture of its own;
//  - the moon (shadowed by the caller) lays a highlight, and a broad sheen on planes turned to it;
//  - the baked lamp grids (spill) are read along the reflection and along the normal;
//  - at grazing angles it lifts and pales;
//  - turned away from all of that it falls to a deep, dark gold. Nothing in it glows by itself.
//
// Stability: thin strips and small ornament must not sparkle, so the lobe widens with distance and
// with the screen-space change of the normal, the reflection is read from a blurrier mip with it,
// and every highlight has a soft ceiling.
//
// Use: mark a palette colour with GILT (batch.js carries the finish to the shader) or give a cast
// GOLD.f0 as its tint (src/statuary.js). Requires, before goldGLSL: uniform vec3 moon, spillGLSL
// (src/spill.js) and gloomGLSL (src/stone.js).
import {surface,finish} from './surface.js'

// r stays under .99: batch.js reads tint.r >= .99 as glass.
export const GOLD={f0:[.96,.67,.26],rough:.26}
export const GOLD_HEX=(Math.round(GOLD.f0[0]*255)<<16)|(Math.round(GOLD.f0[1]*255)<<8)|Math.round(GOLD.f0[2]*255)
export const GILT=surface(GOLD_HEX,finish.gold)

export const goldGLSL=`
 const vec3 GOLD_F0=vec3(${GOLD.f0.join(',')});
 // The narrowest lobe a pixel can hold here (dn: how far the normal turns across it).
 float goldRough(float rough,float dist,vec3 dn){
  float a=rough*rough;
  return sqrt(sqrt(a*a+min(2.*dot(dn,dn),.18)+.05*smoothstep(40.,650.,dist)));
 }
 // The light it mirrors, most of the way to its own grey: the red sky and the amber lamps still warm
 // the gold but cannot turn it to copper. The gold keeps one hue; the light moves its value.
 vec3 goldTame(vec3 x){return mix(vec3(dot(x,vec3(.3,.55,.15))),x,.12);}
 // The city in the polish. blur 0 near and flat .. 1 far or curved: a calmer, wider look.
 vec3 goldMirror(vec3 N,vec3 V,float blur){
  vec3 R=reflect(-V,N);
  // Beyond the captured blocks (src/reflection.js) the nearest capture is not what this metal sees.
  float off=length(max(abs(reflP-vec3(0.,-40.,-360.))-vec3(330.,330.,330.),0.));
  reflK=1.-smoothstep(20.,220.,off);reflLod=mix(1.1,3.,blur);
  vec3 s=goldTame(gloom(normalize(mix(R,N,.4*blur))));
  reflK=1.;reflLod=2.;
  // Straight up is only the dim red lid of cloud: a ledge seen from above stays deep.
  s*=1.-.45*smoothstep(.35,.9,R.y);
  float l=dot(s,vec3(.3,.55,.15));
  // Metal is contrast: what is dark stays dark in it. The curve levels off, so a lit crown or the
  // ember horizon makes it bright gold, never white.
  return s*1.7*l/(.11+.35*l+l*l);
 }
 // Schlick, kept warm at grazing: polished gold goes pale gold, not white.
 vec3 goldFresnel(float nv){return GOLD_F0+(vec3(1.,.88,.62)-GOLD_F0)*pow(1.-nv,5.);}
 // N faces the eye. open: how much sky and city it sees. key: how much moon reaches it.
 // pat: patina (0 polished, 1 brown-black and matte).
 vec3 gold(vec3 P,vec3 N,vec3 V,float rough,float open,float key,float pat){
  float nv=max(dot(N,V),1e-3),blur=smoothstep(.2,.62,rough),graze=pow(1.-nv,3.);
  vec3 F=mix(goldFresnel(nv),GOLD_F0*vec3(.2,.15,.11),pat),L=normalize(moon);
  vec3 c=goldMirror(N,V,max(blur,pat))*F*(.8+1.1*graze*(1.-pat))*mix(.25,1.,open);
  // The moon: a normalised lobe with a ceiling, so a thin line cannot flash, over a broad sheen.
  float a2=max(rough*rough*rough*rough,1e-3),sp=2./a2-2.,nl=max(dot(N,L),0.);
  float D=(sp+2.)*.125*pow(max(dot(N,normalize(L+V)),0.),sp);
  c+=vec3(.86,.84,.8)*F*key*nl*(1.05*D/(1.+.4*D)+.18)*(1.-.7*pat);
  // Lamplight: a lamp seen in the polish, and the pool it throws on the metal.
  c+=F*(goldTame(spill(P,reflect(-V,N)))*(2.6-.8*blur)+goldTame(spill(P,N))*.45)*(1.-.5*pat);
  // What is left facing away from everything: deep gold.
  c+=GOLD_F0*GOLD_F0*vec3(.03,.024,.018)*(.4+.6*open);
  // A knee on the brightest channel: a strong glint pales toward champagne instead of clipping to yellow.
  float m=max(c.r,1e-4),k=max(m-.6,0.);
  return mix(c/m,vec3(1.,.85,.54),min(.8*k,.7))*(min(m,.6)+k/(1.+.9*k));
 }
 // A floodlight at the foot of the wall: metal shows it where it reflects down and out to the lamp.
 vec3 goldFlood(vec3 light,vec3 N,vec3 V){
  float seen=max(dot(reflect(-V,N),normalize(N-vec3(0.,.7,0.))),0.);
  return GOLD_F0*dot(light,vec3(.3,.55,.15))*(.75+1.5*seen*seen*seen);
 }
 // Gold painted into a stone face (belts and inlays): the same angle response, no lamps or moon.
 vec3 goldInlay(vec3 N,vec3 V){
  float nv=max(dot(N,V),1e-3);
  return goldMirror(N,V,1.)*goldFresnel(nv)*(.8+1.1*pow(1.-nv,3.));
 }
`
