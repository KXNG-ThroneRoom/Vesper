// Vesper — cloth in the one wind (r4-cloth, 2026-12-16).
//
// Banners on the tall towers, blade banners on the Crescent's lamp standards, flags on the
// rich roofs, bunting across a lower street, laundry over the working lanes, and shop awnings.
// Every piece hangs from something real: each mount is found by casting against the collision
// world, and a piece whose wall, roof or kerb is not where it should be is simply not built.
//
// One merged, indexed mesh (one draw call) carries all the cloth and its brass hardware; one
// more carries the lamp halos. Everything moves in the vertex shader from `clock` and the city
// wind (src/wind.js): cloth streams downwind, billows with a wave travelling from its attached
// edge, lifts as a gust front passes and droops in calm air. Attached edges never move, except
// that a cord between two walls swings as a whole about its chord and carries what hangs on it.
//
// The material is the city's own paint (src/paint.js, kind "CLOTH") with three splices: the
// vertex drape, the woven emblems, and lamp light through the cloth. Its fragment ends in the
// shared bus stage. Added after collision capture: cloth never blocks flight and casts no
// baked shadow.
//
// r5-cloth (2026-12-17): cloth that reads from the glide. Great banners (mode 5: 30-92 m long, a
// gilt bar and finials, weighted hem, floodlights whose light reaches the whole cloth) on the
// procession towers, the hotel, the Lyric, the Belfry, the rich towers and the faces the circuit
// passes; invented heraldry (the Vesper crest, the evening star in a crescent, chevron cascades, a
// rising sun). Raked flagstaffs on lee faces, gonfalons on poles elsewhere, streamers and
// swallowtails on the tower crowns, festoons with lamp bulbs across the mid and lower streets.
// Still one cloth mesh and one halo mesh: two draw calls.
//
//   banners(scene,u,world)  builds and adds the cloth; returns {mesh,halos,pieces}
//   clothPieces             [{kind,site,centre,reach,from,to,r5}] of the last build, for test/cloth.mjs
//                           (from..to: the piece's vertex range; r5: added this round)
import * as T from 'three'
import {paint,halo} from './paint.js'
import {windGLSL} from './wind.js'
import {busGLSL} from './bus.js'
import {circuit} from './district.js' // r5-cloth: streamer masts go nearest the guided route
import {stops} from './stops.js' // r5-cloth: and keep away from the atlas places

const circuitPoints=()=>new T.CatmullRomCurve3(circuit.map(p=>new T.Vector3(...p)),true).getSpacedPoints(120).map(v=>v.toArray())

export const clothPieces=[]

// ── Palette: a small coherent set. Cloth is kept in the city's shaded value range, so the moon,
// the abyss light and the lamps all find it; only the gilt and lamp glass run bright.
const OX=0x561219,OX2=0x5c1a1c,TEAL=0x0a4a44,TEAL2=0x123e40,IVORY=0x77705e,BLACK=0x0b0a0f
// r5-cloth: a deeper petrol teal for the floodlit great banners (TEAL glows too green under the lamps)
const PETROL=0x0d3337
const BRASS=0x8a6a32,BRASS_DK=0x4a3820,IRON=0x1c1c24,CORD=0x0e0d12,LAMP=0xffd8a0
const LINEN=[0x6a6456,0x4f5966,0x5c4038,0x726a58,0x3e4c5a,0x665c48,0x562c28]
// Woven designs (fragment): 0 plain, 1 stepped chevrons, 2 sunburst, 3 ziggurat stripe,
// 4 pinstripe (shirts), 5 awning stripes with scalloped hem, 6 flag chevron, 7 pennant edge.
// Accents: 0 gold, 1 ivory, 2 oxblood, 3 teal.

const rgb=c=>[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255]
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k]
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const len=a=>Math.hypot(a[0],a[1],a[2])
const unit=a=>{const l=len(a)||1;return[a[0]/l,a[1]/l,a[2]/l]}
const DOWN=[0,-1,0],UP=[0,1,0]

// ── Geometry: one indexed buffer. Per vertex:
//  anchor  the rest point on the attached edge this vertex hangs from
//  hang    unit rest direction away from that edge, scaled by the piece's width W (metres)
//  cloth   s (metres from the edge), L (free length), seed, mode
//          mode 0 rigid hardware, 1 hanging flush to a wall, 2 hanging free, 3 flag, 4 membrane
//  line    sag of the cord at this peg (0: fixed mount), cord's horizontal normal x,z, seed
//  lamp    the lamp nearest this piece (xyz) and its strength
//  pat     u across (0..1), v down (in widths), design, accent
function builder(){
 const A={position:[],normal:[],tint:[],anchor:[],hang:[],cloth:[],line:[],lamp:[],pat:[]},index=[]
 let count=0
 const NOLINE=[0,0,0,0],NOLAMP=[0,0,0,0]
 function vert(p,n,tint,anchor,hang,cloth,line=NOLINE,lamp=NOLAMP,pat=[0,0,0,0]){
  A.position.push(...p);A.normal.push(...n);A.tint.push(...tint);A.anchor.push(...anchor)
  A.hang.push(...hang);A.cloth.push(...cloth);A.line.push(...line);A.lamp.push(...lamp);A.pat.push(...pat)
  return count++
 }
 // A grid of cloth. o: {at(e) edge point, E across, D hang, W, L, ni, nj, tint, mode, seed,
 // lamp, design, accent, foot(u) length fraction at the hem, width(f) width fraction down the piece,
 // line(e) cord data for a peg at e}
 function sheet(o){
  const N=unit(cross(o.E,o.D)),tint=rgb(o.tint),H=o.D.map(v=>v*(o.vw||o.W))
  const ni=o.ni,nj=o.nj,ids=[]
  for(let j=0;j<=nj;j++)for(let i=0;i<=ni;i++){
   const u=i/ni,f=j/nj,foot=o.foot?o.foot(u):1,wf=o.width?o.width(f*foot):1
   const e=o.W*(.5+(u-.5)*wf),s=o.L*foot*f,a=o.at(e)
   ids.push(vert(add(a,o.D,s),N,tint,a,H,[s,o.L,o.seed,o.mode],o.line?o.line(e):NOLINE,o.lamp||NOLAMP,[e/(o.uw||o.W),s/(o.vw||o.W),o.design||0,o.accent||0]))
  }
  for(let j=0;j<nj;j++)for(let i=0;i<ni;i++){
   const a=ids[j*(ni+1)+i],b=a+1,c=a+ni+1,d=c+1
   index.push(a,b,c,b,d,c)
  }
 }
 // Rigid four-sided rod from a to b (radius r). A cord passes line data per end.
 function rod(a,b,r,c,la=NOLINE,lb=NOLINE){
  const d=unit(sub(b,a)),s=Math.abs(d[1])>.9?[1,0,0]:UP,x=unit(cross(d,s)),y=cross(x,d),tint=rgb(c)
  const ring=[[x,y],[y,x.map(v=>-v)],[x.map(v=>-v),y.map(v=>-v)],[y.map(v=>-v),x]]
  for(const [p,q] of ring){
   const n=unit(add(p,q)),P=[]
   for(const [o,l] of [[a,la],[b,lb]])for(const k of [p,q]){const v=add(o,k,r);P.push(vert(v,n,tint,v,UP,[0,0,0,0],l))}
   index.push(P[0],P[2],P[1],P[1],P[2],P[3])
  }
 }
 function block(c,w,h,d,col){
  const tint=rgb(col),hx=w/2,hy=h/2,hz=d/2
  for(const [n,u,v] of [[[1,0,0],[0,0,-1],[0,1,0]],[[-1,0,0],[0,0,1],[0,1,0]],[[0,1,0],[1,0,0],[0,0,-1]],
   [[0,-1,0],[1,0,0],[0,0,1]],[[0,0,1],[1,0,0],[0,1,0]],[[0,0,-1],[-1,0,0],[0,1,0]]]){
   const o=add(c,[n[0]*hx,n[1]*hy,n[2]*hz]),su=[u[0]*hx,u[1]*hy,u[2]*hz],sv=[v[0]*hx,v[1]*hy,v[2]*hz]
   const P=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{const p=add(add(o,su,a),sv,b);return vert(p,n,tint,p,UP,[0,0,0,0])})
   index.push(P[0],P[1],P[2],P[0],P[2],P[3])
  }
 }
 // Flat quad (rigid), wound so its face looks along n.
 function plate(a,b,c,d,n,col){
  const tint=rgb(col),P=[a,b,c,d].map(p=>vert(p,n,tint,p,UP,[0,0,0,0]))
  const f=cross(sub(b,a),sub(c,a))
  if(f[0]*n[0]+f[1]*n[1]+f[2]*n[2]>=0)index.push(P[0],P[1],P[2],P[0],P[2],P[3])
  else index.push(P[0],P[2],P[1],P[0],P[3],P[2])
 }
 function geometry(){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(A.position,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(A.normal,3))
  g.setAttribute('tint',new T.Float32BufferAttribute(A.tint,3))
  g.setAttribute('anchor',new T.Float32BufferAttribute(A.anchor,3))
  g.setAttribute('hang',new T.Float32BufferAttribute(A.hang,3))
  for(const k of ['cloth','line','lamp','pat'])g.setAttribute(k,new T.Float32BufferAttribute(A[k],4))
  g.setIndex(index)
  return g
 }
 return {sheet,rod,block,plate,geometry,get vertices(){return count},get triangles(){return index.length/3}}
}

// ── Shader splices into the city paint ────────────────────────────────────────────────────────
const drapeGLSL=`
 attribute vec3 anchor,hang;
 attribute vec4 cloth,line,lamp,pat;
 varying vec3 clothN;
 varying vec4 vLamp,vPat;
 varying float vFold,vLen;
 uniform float clock;
 ${windGLSL}
 vec3 cW;float cG,cM,cGI;
 // Every wave's time term is rate0*clock + gustRate*cGI (cGI: the gust integrated over time at
 // the anchor, src/wind.js), never clock*(rate0+gustRate*gust): that form's speed grows with the
 // clock and turned the banners into a 20-60 Hz buzz after a few minutes of play.
 // A cord between two walls swings about its chord, carrying whatever is pegged to it.
 vec3 cordShift(vec3 A){
  if(line.x<=0.)return A;
  vec3 perp=vec3(line.y,0.,line.z);
  float sc=dot(cW,perp);
  float phi=1.25*sc/(abs(sc)+.3)+.16*windSway(A,clock,line.w)*(.25+cM);
  return A+line.x*(vec3(0.,1.-cos(phi),0.)+sin(phi)*perp);
 }
 vec3 drape(vec3 A,float s,out float fold){
  float L=cloth.y,seed=cloth.z,mode=cloth.w;
  vec3 D=normalize(hang),Nr=normal,E=cross(D,Nr);
  // Weight: a long banner is slow and heavy, a pennant or a shirt flutters.
  float heavy=smoothstep(1.2,11.,L),g=cG,m=cM,grow=s/max(L,.01);
  float lam=clamp(mix(.6,.9,heavy)*L,.4,10.),k=6.2832/lam;
  float wr=mix(7.,1.25,heavy),wt=wr*(.7*clock+.6*cGI); // rate wr*(.7+.6*g)
  float e=dot(A,E);
  float ph=k*s-wt+seed*6.2832+e*mix(1.4,.3,heavy);
  float amp=min(.55,L*mix(.085,.03,heavy)*(.2+m)*(.5+.7*g));
  if(mode>2.5&&mode<3.5){
   // Flag: the fly turns downwind, stiffening as the air quickens; in calm it hangs by the mast.
   vec2 wd=cW.xz;float wm=length(wd);
   vec3 fly=wm>1e-4?vec3(wd.x,0.,wd.y)/wm:vec3(wind.x,0.,wind.y);
   // up in the rich air (m ~ .3-.9) the flag stands out nearly flat; only a true lull lets it fall
   float droop=mix(1.25,.05,smoothstep(.06,.5,m))+.06*sin(clock*1.1+seed*5.)*(1.-.6*g);
   vec3 F=cos(droop)*fly+sin(droop)*vec3(0.,-1.,0.);
   vec3 side=normalize(cross(vec3(0.,1.,0.),fly));
   // r5-cloth: a long streamer or swallowtail whips: shorter waves running faster down the fly,
   // growing toward the tail, with a second harmonic that snaps the tip.
   float lng=smoothstep(5.,12.,L);
   float fk=mix(6.2832/max(.7*L,.3),6.2832/clamp(.32*L,2.2,7.),lng);
   // The rate quickens with the air: wr*(.7+.6g)*(1.3+.8*smoothstep(.3,.9,m)) for a flag,
   // (4.2+5m)*(.8+.4g) for a streamer, m the air speed at this height. Taken at a still gust
   // (f0) and a full one (f1) for the district's mean strength, and run through cGI.
   float mS=.6*windHeight(A.y),m0=mS*.45,m1=mS*1.2;
   float f0=mix(wr*.7*(1.3+.8*smoothstep(.3,.9,m0)),(4.2+5.*m0)*.8,lng);
   float f1=mix(wr*1.3*(1.3+.8*smoothstep(.3,.9,m1)),(4.2+5.*m1)*1.2,lng);
   float fwT=f0*clock+(f1-f0)*cGI;
   float wave=sin(fk*s-fwT+seed*6.2832+.8*e)+lng*.45*sin(2.3*fk*s-1.9*fwT+seed*3.1+1.3*e);
   fold=wave*grow;
   float famp=min(.4,L*.11)+lng*L*.05*(.5+.5*g);
   return A+F*s+side*(famp*(.3+m)*wave*grow)+vec3(0.,-.03*L*grow*grow+lng*.25*famp*grow*sin(fk*.5*s-.6*fwT+seed*5.),0.);
  }
  if(mode>4.5){
   // r5-cloth: a great banner. A gilt bar at the head and a weighted hem keep it on the wall;
   // it bellies off the stone when the air pulls it, presses flat when the air pushes, and long
   // waves roll down from the bar while its vertical pleats breathe. Never moves into the wall.
   float W=length(hang),sig=dot(cW,Nr),sc=clamp(L/30.,.5,1.4);
   float bel=sin(3.1416*pow(clamp(grow,0.,1.),.8));
   float bulge=(.3+1.5*smoothstep(-.1,1.1,sig)*(.55+.45*g))*sc;
   float kk2=6.2832/clamp(L*.3,4.,16.);
   float wv=sin(kk2*s-(1.9*clock+1.3*cGI)+seed*6.2832+e*.35)+.45*sin(2.1*kk2*s-(3.3*clock+1.6*cGI)+e*.9+seed*3.);
   float am=(.16+.45*m)*(.4+.6*g)*sc*.65;
   float lp=max(W/4.5,.7);
   float pl=sin(e*6.2832/lp+seed*9.+.35*sin(clock*.55+s*.09+seed*4.));
   fold=wv*(.25+.75*grow)*.8+pl*.7;
   float off=bulge*bel+am*wv*(.25+.75*grow)+lp*.085*(.45+.55*grow)*pl;
   off=max(off,-.45);
   vec3 side=E*(dot(cW,E)*.03*L*grow*grow*(.6+.4*g));
   return A+D*s+Nr*off+side;
  }
  if(mode>3.5&&mode<4.5){
   // Membrane on a frame (an awning's canopy): it breathes, and bellies up as a gust passes.
   float b=sin(3.1416*grow);
   float wave=sin(k*.5*s+e*2.3-wt+seed*6.2832);
   fold=wave*b;
   return A+D*s+Nr*(b*(.03+.1*g*m)+.04*wave*b*(.3+m));
  }
  // Hanging cloth: the wind across its face swings it out from the attached edge (drag ~ v²),
  // the hem further than the head, along an arc of constant length.
  float sig=dot(cW,Nr),w0=mix(.3,1.,heavy);
  float th=1.45*sig*abs(sig)/(sig*sig+w0*w0);
  th+=mix(.22,.05,heavy)*windSway(A,clock,seed)*(.2+m);
  if(mode<1.5)th=max(th,.015);
  float a0=th*.55,kk=th*.45/max(L,.01);
  vec2 arc=abs(kk)>1e-4?vec2(sin(a0+kk*s)-sin(a0),cos(a0)-cos(a0+kk*s))/kk:s*vec2(cos(a0),sin(a0));
  float shear=dot(cW,E)*mix(.32,.1,heavy);
  vec3 Nd=cos(a0+kk*s)*Nr-sin(a0+kk*s)*D;
  float wave=sin(ph)+.35*sin(1.9*ph+1.3+e*.7);
  if(mode<1.5)wave=wave*.5+.55;
  // the folds a hanging cloth keeps even in still air, opening toward the hem
  float lf=mix(.28,1.1,heavy),hs=sin(e*6.2832/lf+seed*9.),hangF=(hs+(mode<1.5?.8:0.))*(.3+.7*grow)*lf*.09*(1.-.5*smoothstep(.3,1.,m));
  fold=wave*grow+hs*(.3+.7*grow);
  return A+D*arc.x+Nr*arc.y+E*(shear*s*grow)+Nd*(amp*wave*grow+hangF);
 }
`
const placeGLSL=`
  vec4 pos;
  cW=windAt(anchor,clock);cG=windGust(anchor,clock);cGI=windGustInt(anchor,clock);cM=length(cW);
  vLamp=lamp;vPat=pat;vLen=cloth.y/max(length(hang),.01);vFold=0.;
  if(cloth.w<.5){
   pos=modelMatrix*vec4(cordShift(anchor)+position-anchor,1.);clothN=mat3(modelMatrix)*normal;
  }else{
   vec3 A=cordShift(anchor),D=normalize(hang),E=cross(D,normal);
   float ds=max(.04,cloth.y*.03),f1,f2;
   float f0;
   vec3 P=drape(A,cloth.x,f0),P1=drape(A,cloth.x+ds,f1),P2=drape(A+E*.06,cloth.x,f2);
   vFold=f0;
   vec3 n=cross(P2-P,P1-P);
   clothN=mat3(modelMatrix)*(length(n)>1e-8?normalize(n):normal);
   pos=modelMatrix*vec4(P,1.);
  }
`
const weaveGLSL=`
 varying vec3 clothN;
 varying vec4 vLamp,vPat;
 varying float vFold,vLen;
 float clothGilt=0.;
 float clothBand(float a,float lo,float hi){float w=fwidth(a)*.75+1e-4;return smoothstep(lo-w,lo+w,a)*(1.-smoothstep(hi-w,hi+w,a));}
 // Woven emblems in the cloth's own coordinates: u across 0..1, v down in widths.
 vec3 clothWeave(vec3 c){
  float d=vPat.z;
  if(d<.5)return c;
  float u=vPat.x,v=vPat.y,x=abs(u-.5),b=vLen-v,ac=mod(vPat.w,4.),hem=floor(vPat.w/4.+.01),m=0.;
  vec3 acc=ac<.5?vec3(.44,.3,.1):ac<1.5?vec3(.5,.47,.39):ac<2.5?vec3(.3,.05,.06):vec3(.05,.19,.2);
  if(d>7.5){
   // r5-cloth heraldry, drawn to read from a hundred metres. The hem's own line: 1 pointed,
   // 2 swallowtail, 0 square; a gilt fringe of tassels runs along it.
   float bl=hem>1.5?b-.45*(1.-2.*x):hem>.5?b-x:b;
   if(d<12.5&&bl<.07&&fract(u*30.)>.52)discard;
   float fr=d<12.5?clothBand(bl,.07,.16):0.;
   if(d<8.5){
    // The Vesper crest: a gilt roundel under a fan of rays, the evening star over a chevron V;
    // stepped head bands, a double border, nested chevrons falling to a fringed point.
    vec2 q=vec2(u-.5,v-1.05);float r=length(q),a=atan(q.x,-q.y);
    m=max(clothBand(x,.385,.425),clothBand(x,.45,.47));
    m=max(m,max(clothBand(v,.05,.12),clothBand(v,.15,.18)*step(x,.385)));
    m=max(m,clothBand(r,.29,.335));
    m=max(m,step(.5,fract(a*2.546+.25))*clothBand(r,.37,.62)*step(abs(a),1.95)*step(x,.385));
    vec2 sq=q-vec2(0.,-.115);float sr=length(sq),sa=atan(sq.x,sq.y);
    m=max(m,1.-smoothstep(-.01,.01,sr-.13*(.32+.68*pow(abs(cos(sa*4.)),7.))));
    vec2 vq=q-vec2(0.,.0);float vy=clamp(vq.y/.22,0.,1.);
    m=max(m,clothBand(abs(vq.x)-.15*(1.-vy),-.035,.035)*step(0.,vq.y)*step(vq.y,.22));
    float ch=fract((v-1.62+.55*x)/.42);
    m=max(m,step(ch,.2)*step(x,.33)*step(1.6,v)*step(.55,bl));
    m=max(m,fr);
   }else if(d<9.5){
    // The evening star cradled in a crescent moon, stepped bars below, a lozenge chain to the hem.
    vec2 q=vec2(u-.5,v-1.);float r=length(q);
    m=max(clothBand(x,.4,.44),clothBand(v,.06,.13));
    float moon=(1.-smoothstep(-.012,.012,r-.31))*smoothstep(-.012,.012,length(q-vec2(0.,-.1))-.27);
    vec2 sq=q-vec2(0.,-.1);float sr=length(sq),sa=atan(sq.x,sq.y);
    m=max(m,max(moon,1.-smoothstep(-.01,.01,sr-.15*(.3+.7*pow(abs(cos(sa*4.)),8.)))));
    for(int i=0;i<3;i++){float fi=float(i);m=max(m,clothBand(v,1.52+fi*.17,1.6+fi*.17)*step(x,.36-fi*.09));}
    float lz=abs(fract((v-2.)/.6)-.5)*.6;
    m=max(m,step(x+lz,.11)*step(2.,v)*step(.45,bl));
    m=max(m,clothBand(x,0.,.012)*step(2.,v)*step(.3,bl));
    m=max(m,fr);
   }else if(d<10.5){
    // Chevron cascade: nested gilt chevrons the whole length, a border and a head band.
    m=max(clothBand(x,.38,.43),clothBand(v,.06,.16));
    float ch=fract((v-.35+.7*x)/.55);
    m=max(m,(step(ch,.16)+step(.3,ch)*step(ch,.36))*step(x,.34)*step(.3,v)*step(.25,bl));
    m=max(m,fr);
   }else if(d<11.5){
    // A sunburst rising from the hem, rays climbing the cloth; a head band and an eight-point star.
    vec2 q=vec2(u-.5,bl-.1);float r=length(q),a=atan(q.x,q.y);
    m=max(clothBand(x,.4,.445),clothBand(v,.06,.14));
    m=max(m,step(r,.28)*step(0.,q.y));
    m=max(m,step(.36,r)*step(r,min(vLen*.55,1.6))*step(.55,fract(a*2.228+.5))*step(abs(a),1.35)*step(x,.4));
    vec2 sq=vec2(u-.5,v-.62);float sr=length(sq),sa=atan(sq.x,sq.y);
    m=max(m,1.-smoothstep(-.01,.01,sr-.24*(.3+.7*pow(abs(cos(sa*4.)),7.))));
    m=max(m,fr);
   }else if(d<12.5){
    // A gonfalon: stepped ziggurat crown, ladder of bars, the star at its heart.
    float tier=floor((v-.18)/.12);
    m=max(clothBand(x,.4,.45),step(.18,v)*step(tier,3.)*step(x,.4-.08*tier)*step(.5,fract((v-.18)/.12+.25)));
    vec2 sq=vec2(u-.5,v-1.05);float sr=length(sq),sa=atan(sq.x,sq.y);
    m=max(m,1.-smoothstep(-.01,.01,sr-.3*(.3+.7*pow(abs(cos(sa*4.)),7.))));
    m=max(m,clothBand(x,0.,.03)*step(1.45,v)*step(.3,bl));
    m=max(m,fr);
   }else if(d<13.5){
    // Pennant and streamer: two gilt stripes down the fly, a deep hoist band.
    m=max(clothBand(x,.14,.24),clothBand(v,.06,.4));
   }else{
    // Facade flag: gilt hoist band, an eight-point star, a chevron to the fly.
    vec2 sq=vec2(u-.5,v-.62);float sr=length(sq),sa=atan(sq.x,sq.y);
    m=max(clothBand(v,.04,.2),1.-smoothstep(-.01,.01,sr-.28*(.3+.7*pow(abs(cos(sa*4.)),7.))));
    float cv=v-1.05-.6*x;m=max(m,clothBand(cv,0.,.16)*step(x,.42));
   }
   clothGilt=clamp(m,0.,1.)*step(ac,.5);
   return mix(c,acc,clamp(m,0.,1.));
  }
  if(d<1.5){
   // stepped chevrons: an edge stripe each side, a head band, three chevrons over the hem
   m=max(clothBand(x,.36,.41),clothBand(v,.28,.38));
   float xs=floor(x*5.+.5)/5.;
   for(int i=0;i<3;i++){float c0=.8+.5*float(i);m=max(m,clothBand(b-c0-.8*xs,0.,.2)*step(x,.36));}
  }else if(d<2.5){
   // sunburst: a gilt half-sun under the head band, rays fanning down; a band over the hem
   vec2 q=vec2(u-.5,v-.55);float r=length(q),a=atan(q.x,q.y);
   m=max(clothBand(x,.41,.445),clothBand(v,.12,.2));
   m=max(m,step(r,.2)*step(.0,q.y));
   m=max(m,step(.27,r)*step(r,1.15)*step(.5,fract(a*2.55+.5))*step(abs(a),1.35));
   m=max(m,clothBand(b,.42,.56));
  }else if(d<3.5){
   // ziggurat: a stepped crown at the head and one gilt stripe down the middle
   float tier=floor((v-.3)/.16);
   m=step(.3,v)*step(tier,3.)*step(x,.42-.09*tier);
   m=max(m,clothBand(x,0.,.055)*step(1.,v)*step(.5,b));
   m=max(m,clothBand(b,.28,.36)*step(x,.42));
  }else if(d<4.5){
   m=step(fract(u*8.),.14)*.6;
  }else if(d<5.5){
   // awning: broad stripes; the hem is cut in scallops
   m=step(.5,fract(u));
   if(vLen<.5&&b<.1*(1.-abs(sin(3.1416*u))))discard;
  }else if(d<6.5){
   // flag: a gilt chevron pointing down the fly, a band at the hoist
   float yy=abs(u-.5),cv=v-.5*vLen;
   m=max(clothBand(cv+.8*yy,-.12,.12)*step(yy,.4),clothBand(v,.08,.18));
  }else{
   m=clothBand(x,.42,.5);
  }
  return mix(c,acc,clamp(m,0.,1.));
 }
`
const lampGLSL=`
  {
   // Lamp light through the cloth: a lamp on the far side glows through the weave, dyed by it;
   // on the near side it washes the face. Folds darken in the troughs of the travelling wave.
   vec3 Lp=vLamp.xyz-world;float d2=dot(Lp,Lp);vec3 Ld=Lp*inversesqrt(max(d2,1e-4));
   // r5-cloth: a negative strength is a floodlight below a great banner: range R (whole metres)
   // and strength k (tenths) packed as -(R+k/10); it reaches the whole cloth and rakes its folds.
   float flood=step(vLamp.w,-.5),R=floor(-vLamp.w),fk=fract(-vLamp.w)*10.;
   float att=flood>.5?fk*(.3+.7/(1.+d2/(R*R))):vLamp.w/(1.+.06*d2);
   float face=dot(N,Ld),thin=1.-.5*smoothstep(.2,.45,max(tone.r,max(tone.g,tone.b)));
   vec3 lampC=vec3(1.,.6,.27);
   vec3 dye=tone/max(.04,max(tone.r,max(tone.g,tone.b)));
   float wrapL=flood>.5?clamp(face*1.5+.08,0.,1.):clamp(face*.6+.4,0.,1.);
   c+=lampC*(tone*1.6+dye*.05+.015)*wrapL*att;
   c+=lampC*mix(dye,vec3(1.),.25)*max(0.,-face)*att*.22*thin;
   // gold thread catches the lamp and throws it back toward the eye
   vec3 Vd=normalize(cameraPosition-world);
   c+=lampC*vec3(1.,.78,.42)*clothGilt*att*(.22+.6*pow(max(dot(N,normalize(Ld+Vd)),0.),6.))*wrapL;
   c*=1.+mix(.16,.3,flood)*clamp(vFold,-1.5,1.5);
  }
`
function clothMaterial(u){
 const m=paint(u,false,'CLOTH')
 const splice=(src,at,text,after=true)=>{
  if(!src.includes(at))throw Error('banners.js: paint shader changed; splice point missing: '+at)
  return src.replace(at,after?at+text:text+at)
 }
 let v=m.vertexShader,f=m.fragmentShader
 v=splice(v,'void main(){',`\n #ifdef CLOTH\n${drapeGLSL}\n #endif\n `,false)
 v=splice(v,'vec4 pos=modelMatrix*vec4(assetP,1.);','')
 v=v.replace('vec4 pos=modelMatrix*vec4(assetP,1.);',`
  #ifdef CLOTH
  ${placeGLSL}
  #else
  vec4 pos=modelMatrix*vec4(assetP,1.);
  #endif`)
 f=splice(f,'uniform float sightline;',`\n${busGLSL}\n #ifdef CLOTH\n${weaveGLSL}\n #endif\n`)
 f=splice(f,'vec3 N=normalize(worldN)*(gl_FrontFacing?1.:-1.);',`\n  #ifdef CLOTH\n  N=normalize(clothN)*(gl_FrontFacing?1.:-1.);\n  #endif`)
 f=splice(f,'vec3 c=tone;',`\n  #ifdef CLOTH\n  tone=clothWeave(tone);c=tone;\n  #endif`)
 f=splice(f,'c=lightScene(c,tone,world,N,dist,assetP);',`\n  #ifdef CLOTH\n${lampGLSL}\n  #endif`)
 // The shared bus is the last step; add it unless the paint already sends through it.
 if(!/bus\(c,\s*world\)/.test(f)){
  const i=f.lastIndexOf('gl_FragColor=vec4(c,1.);')
  if(i<0)throw Error('banners.js: paint shader changed; final colour missing')
  f=f.slice(0,i)+'c=bus(c,world);\n  '+f.slice(i)
 }
 m.vertexShader=v;m.fragmentShader=f
 return m
}

// ── Placement against the real city ──────────────────────────────────────────────────────────
function surveyor(world){
 const a=new T.Vector3(),b=new T.Vector3()
 // First solid along a→b: {p, n, d} or null.
 function ray(from,to){
  a.fromArray(from);b.fromArray(to)
  const h=world.cast(a,b,.04)
  if(!h)return null
  const d=len(sub(to,from))*h.t
  return {p:add(from,unit(sub(to,from)),d),n:h.normal.toArray(),d}
 }
 // A vertical wall seen from `from` looking along horizontal `dir`: {p, n (outward, horizontal)}.
 function wall(from,dir,max=120){
  const h=ray(from,add(from,dir,max))
  if(!h||Math.abs(h.n[1])>.2)return null
  return {p:h.p,n:unit([h.n[0],0,h.n[2]]),d:h.d}
 }
 // Is the wall plane through p (outward n) solid at every listed point, to within tol?
 function solid(p,n,pts,tol=.7){
  for(const q of pts){
   const from=add(q,n,4),h=ray(from,add(q,n,-3))
   if(!h||Math.abs(h.d-4)>tol)return false
  }
  return true
 }
 // Free air: nothing within r of the segment a→b (approximated by a cast both ways).
 function clear(p,q,r=.3){
  a.fromArray(p);b.fromArray(q)
  return !world.cast(a,b,r)&&!world.cast(b,a,r)
 }
 function ground(x,z,from,depth=60){
  const h=ray([x,from,z],[x,from-depth,z])
  return h&&h.n[1]>.7?h.p[1]:null
 }
 return {ray,wall,solid,clear,ground}
}

// ── The pieces ────────────────────────────────────────────────────────────────────────────────
function kit(G,S,glows){
 let seed=4471
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 // r5-cloth: each note also records the vertex range built since the last one (from, to), so a test
 // can tell one piece from another; r5 marks the pieces this round added.
 let lastV=0
 const R5=new Set(["great","gonfalon","streamer","flag"])
 const note=(kind,site,centre,reach)=>{clothPieces.push({kind,site,centre:centre.map(v=>+v.toFixed(2)),reach:+reach.toFixed(2),
  from:lastV,to:G.vertices,r5:R5.has(kind)||site==="festoons"});lastV=G.vertices}

 // A row of long banners hung flush on a tower face from brass bars on brackets, each lit from
 // below by a small floodlight. Looks for the wall from `from` along `dir`.
 function towerRow(site,from,dir,{n=3,spacing=7,W=2.4,L=16,field=TEAL,design=1,accent=0,lit=[1,1,1],offset=0}){
  const w=S.wall(from,dir)
  if(!w)return 0
  const E=cross(DOWN,w.n),top=from[1]
  let made=0
  for(let i=0;i<n;i++){
   const o=offset+(i-(n-1)/2)*spacing,c=add(w.p,E,o)
   const corners=[]
   for(const e of [-.55,-.25,0,.25,.55])for(const y of [.6,-L*.25,-L*.5,-L*.75,-L])corners.push(add(add(c,E,e*W),[0,y,0]))
   if(!S.solid(c,w.n,corners,.45))continue
   const bar=add(c,w.n,.7),at=e=>add(bar,E,e-W/2)
   const lampAt=add(add(c,w.n,1.25),[0,-L-1.1,0]),on=lit[i%lit.length]
   G.sheet({at,E,D:DOWN,W,L,ni:6,nj:Math.round(L*1.6),tint:field,mode:1,seed:rnd(),design,accent,
    foot:u=>1-.08*Math.abs(2*u-1),lamp:on?[...lampAt,3.2]:[0,0,0,0]})
   // bar, two stand-off brackets, finials
   G.rod(at(-.25),at(W+.25),.05,BRASS)
   for(const e of [.15,W-.15]){G.rod(add(at(e),w.n,-.7),at(e),.035,BRASS_DK);G.rod(add(add(at(e),w.n,-.7),[0,-.7,0]),at(e),.025,BRASS_DK)}
   for(const e of [-.3,W+.3])G.block(at(e),.16,.16,.16,BRASS)
   if(on){
    // floodlight on a short arm under the hem, aimed up the cloth
    const f=add(c,w.n,1.1),y=lampAt[1]-.3
    G.rod(add(c,[0,y-c[1],0]),[f[0],y,f[2]],.04,BRASS_DK)
    G.block([f[0],y,f[2]],.34,.24,.34,BRASS_DK);G.block([f[0],y+.17,f[2]],.28,.1,.28,LAMP)
    glows.push([f[0],y+.3,f[2],2.2,0xffb46a,.6],[f[0],y+3,f[2],5.5,0xff9a50,.14])
   }
   note('banner',site,add(bar,[0,-L/2,0]),L*.9+W)
   made++
  }
  return made
 }

 // Blade banners on lamp standards: an arm off the mast toward the road, a banner below it whose
 // face looks along the road. `posts`: [{x,y,z,arm:[dx,0,dz]}] with y the arm height.
 function standards(site,posts,{W=.8,L=2.5,fields=[IVORY,OX],design=2,accent=0}){
  let k=0
  for(const p of posts){
   const base=[p.x,p.y,p.z],arm=p.arm,E=arm,N=unit(cross(E,DOWN))
   const tip=add(base,arm,W+.35),at=e=>add(add(base,arm,.3),E,e)
   const field=fields[k%fields.length]
   G.sheet({at,E,D:DOWN,W,L,ni:3,nj:9,tint:field,mode:2,seed:rnd(),design:field===IVORY?design:3,accent,
    foot:u=>1-.12*Math.abs(2*u-1),lamp:[p.x,p.y+.9,p.z,1.1]})
   G.rod(base,tip,.035,BRASS);G.block(tip,.1,.1,.1,BRASS)
   G.rod(add(base,[0,-L-.05,0]),add(add(base,arm,W*.5),[0,-L-.05,0]),.02,BRASS_DK)
   note('standard',site,add(at(W/2),[0,-L/2,0]),L+W)
   k++
  }
  return k
 }

 // A mast on a roof with a flag at the head. Finds the roof by casting down at (x,z).
 function mast(site,x,z,from,{h=9,W=1.6,L=2.8,field=OX,accent=0}){
  const y=S.ground(x,z,from,from-0),why=r=>{if(banners.debug)console.log('mast',x.toFixed(1),z.toFixed(1),from-12,r);return 0}
  if(y==null)return why('no roof')
  if(Math.abs(y-(from-12))>5)return why('roof at '+y.toFixed(1))
  for(const [dx,dz] of [[.8,0],[-.8,0],[0,.8],[0,-.8]]){const g=S.ground(x+dx,z+dz,from,from-y+3);if(g==null||Math.abs(g-y)>.3)return why('uneven '+g)}
  const head=[x,y+h,z]
  // The fly only ever points downwind (toward +x and -z as the wind veers): keep that sector clear.
  for(const a of [-.1,.4,.9])for(const dy of [-.3,-W-.3]){
   const p=[x,y+h+dy,z]
   if(!S.clear(add(p,[Math.cos(a)*.3,0,-Math.sin(a)*.3]),add(p,[Math.cos(a)*(L+.6),0,-Math.sin(a)*(L+.6)]),.35))return why('crowded')
  }
  G.block([x,y+.3,z],.9,.6,.9,BRASS_DK);G.block([x,y+.7,z],.5,.2,.5,BRASS)
  G.rod([x,y+.6,z],head,.07,BRASS);G.block(add(head,[0,.15,0]),.22,.22,.22,LAMP)
  glows.push([x,y+h+.15,z,1.4,0xff5a3a,.6])
  // stays to the roof
  for(const [dx,dz] of [[2.2,0],[-2.2,0],[0,2.2],[0,-2.2]])G.rod([x+dx,y+.05,z+dz],[x,y+h*.62,z],.012,IRON)
  // flag: hoist along the mast from just under the head, fly toward the wind (rest: +x)
  const top=add(head,[0,-.35,0]),at=e=>add(top,DOWN,e)
  G.sheet({at,E:DOWN,D:[1,0,0],W,L,ni:6,nj:14,tint:field,mode:3,seed:rnd(),design:6,accent,lamp:[x,y+h+.15,z,.5]})
  note('flag',site,top,L+W)
  return 1
 }

 // A cord between two fixed points with eyes at each end. ln(t) is the peg data at t.
 function cordBetween(pa,pb,sag,eyes=[null,null]){
  const span=len(sub(pb,pa)),perp=unit(cross(UP,sub(pb,pa))),sw=rnd()
  const pt=t=>add(add(pa,sub(pb,pa),t),[0,-sag*4*t*(1-t),0])
  const ln=t=>[sag*4*t*(1-t),perp[0],perp[2],sw]
  const S2=Math.max(10,Math.ceil(span/.8))
  for(let i=0;i<S2;i++){const t0=i/S2,t1=(i+1)/S2;G.rod(pt(t0),pt(t1),.012,CORD,ln(t0),ln(t1))}
  eyes.forEach((n,k)=>{if(!n)return;const p=k?pb:pa;G.block(add(p,n,.06),.12,.12,.12,BRASS);G.block(p,.24,.24,.05,BRASS_DK)})
  return {pa,pb,span,pt,ln,perp}
 }
 // A cord anchored to two walls: casts both ways along `axis` from `at`. Returns the cord or null.
 function cordAcross(at,axis,{min=4,max=26,sag=.6,eye=true}){
  const a=S.wall(at,axis.map(v=>-v),max),b=S.wall(at,axis,max)
  if(!a||!b)return null
  const pa=add(a.p,a.n,.05),pb=add(b.p,b.n,.05),span=len(sub(pb,pa))
  if(span<min||span>max)return null
  return {...cordBetween(pa,pb,sag,eye?[a.n,b.n]:[null,null]),a,b}
 }
 // Bunting: pennants every `pitch` metres along a cord. A pennant that would touch anything
 // below the cord is left off.
 function pennants(site,c,{pitch=.62,W=.46,L=.62,colours=[OX2,IVORY,TEAL2,0x8a6a32],lampOf}={}){
  const n=Math.floor((c.span-.6)/pitch),E=unit(sub(c.pb,c.pa)),dt=W/c.span
  let made=0
  for(let i=0;i<n;i++){
   const t=(i+.5)/n,t0=t-dt/2,p=c.pt(t)
   if(!S.clear(add(p,[0,-.05,0]),add(p,[0,-L-.25,0]),.12))continue
   G.sheet({at:e=>c.pt(t0+e/c.span),E,D:DOWN,W,L,ni:2,nj:4,tint:colours[i%colours.length],mode:2,seed:rnd(),
    width:f=>1-f*.96,line:e=>c.ln(t0+e/c.span),design:7,accent:i%colours.length===1?2:0,lamp:lampOf?lampOf(t):undefined})
   made++
  }
  note('bunting',site,c.pt(.5),c.span/2+L)
  return made
 }
 function bunting(site,at,axis,{sag=.9,max=26,...o}={}){
  const c=cordAcross(at,axis,{sag,max})
  return c?pennants(site,c,o):0
 }
 // Washing on a pulley line between two windows. Each window is drawn lit (a warm pane in a
 // dark frame, flush on the wall) and is the lamp the washing glows against.
 function laundry(site,at,axis,{sag=.45,max=14,min=3.5,colours=LINEN}){
  const c=cordAcross(at,axis,{sag,max,min,eye:false})
  if(!c)return 0
  const E=unit(sub(c.pb,c.pa))
  for(const [p,w] of [[c.pa,c.a],[c.pb,c.b]]){
   const R=cross(UP,w.n),o=add(p,w.n,.02),q=(x,y)=>add(add(o,R,x),[0,y,0])
   G.plate(q(-.62,-.15),q(.62,-.15),q(.62,1.55),q(-.62,1.55),w.n,0x15120f)
   const g=add(o,w.n,.01),r=(x,y)=>add(add(g,R,x),[0,y,0])
   G.plate(r(-.5,-.02),r(.5,-.02),r(.5,1.42),r(-.5,1.42),w.n,0xe8a65a)
   G.plate(add(r(-.03,-.02),w.n,.01),add(r(.03,-.02),w.n,.01),add(r(.03,1.42),w.n,.01),add(r(-.03,1.42),w.n,.01),w.n,0x15120f)
   G.block(add(add(p,w.n,.12),[0,-.2,0]),.9,.08,.32,0x231d19)   // sill
   G.block(add(p,w.n,.1),.12,.12,.12,IRON)                       // pulley
   glows.push([...add(add(p,w.n,.4),[0,.7,0]),1.6,0xffb066,.35])
  }
  const lampOf=t=>{const w=t<.5?c.a:c.b,p=t<.5?c.pa:c.pb;return[...add(add(p,w.n,-.3),[0,.7,0]),1.5]}
  let t=.08+rnd()*.06,count=0
  while(t<.9){
   const kind=rnd(),col=colours[Math.floor(rnd()*colours.length)]
   let W,L,width=null,design=0,two=false
   if(kind<.3){W=.95+rnd()*.3;L=.8+rnd()*.2;width=f=>f<.28?1:.62;design=rnd()<.4?4:0}        // shirt
   else if(kind<.52){W=1.3+rnd()*.7;L=1.4+rnd()*.7}                                           // sheet
   else if(kind<.7){W=.34;L=1.15+rnd()*.2;two=true}                                           // long johns
   else{W=.35+rnd()*.25;L=.4+rnd()*.25}                                                       // cloths
   const t0=t,dt=(two?2*W+.1:W)/c.span
   if(t0+dt>.94)break
   const mid=c.pt(t0+dt/2)
   if(!S.clear(add(mid,[0,-.05,0]),add(mid,[0,-L-.4,0]),Math.min(.5,W/2))){t+=dt+.3/c.span;continue}
   const hang=(t0,W,L)=>G.sheet({at:e=>c.pt(t0+e/c.span),E,D:DOWN,W,L,ni:Math.max(2,Math.round(W*4)),nj:Math.max(3,Math.round(L*6)),
    tint:col,mode:2,seed:rnd(),width,line:e=>c.ln(t0+e/c.span),design,accent:1,lamp:lampOf(t0)})
   if(two){hang(t0,W,L);hang(t0+(W+.1)/c.span,W,L);t+=(2*W+.1)/c.span}else{hang(t0,W,L);t+=dt}
   // pegs
   G.block(c.pt(t0),.03,.07,.03,0x3a2c20)
   t+=(.12+rnd()*.35)/c.span;count++
  }
  note('laundry',site,c.pt(.5),c.span/2+2)
  return count
 }

 // ── r5-cloth: cloth that reads from the glide ───────────────────────────────────────────────
 const why=(what,site,r)=>{if(banners.debug)console.log(what,site,r);return 0}
 const HEM={square:0,point:1,swallow:2}
 // A box laid along a horizontal axis E (the batch boxes are axis-aligned, so pick the axis).
 const along=(c,E,l,h,t,col)=>Math.abs(E[0])>Math.abs(E[2])?G.block(c,l,h,t,col):G.block(c,t,h,l,col)
 // Deco finial at p pointing along unit d: two stepped collars, a lit bead and a gilt spike.
 function finial(p,d,s=1){
  G.block(p,.34*s,.34*s,.34*s,BRASS_DK);G.block(add(p,d,.24*s),.24*s,.24*s,.24*s,BRASS)
  G.rod(add(p,d,.3*s),add(p,d,.9*s),.07*s,BRASS);G.rod(add(p,d,.9*s),add(p,d,1.4*s),.035*s,BRASS)
  G.block(add(p,d,.62*s),.16*s,.16*s,.16*s,LAMP)
 }
 const hemFoot=(hem,W,L)=>hem==='point'?u=>1-.5*W/L*Math.abs(2*u-1):hem==='swallow'?u=>1-.45*W/L*(1-Math.abs(2*u-1)):null

 // A great banner, W x L metres, on a tower face found by casting from `from` along `dir`:
 // a gilt bar on two stand-off brackets with stepped finials and a pediment, the cloth (mode 5),
 // and `floods` floodlights on arms below the hem whose light reaches the whole cloth.
 function greatBanner(site,from,dir,{W=8,L=40,top,shift=0,field=OX,design=8,accent=0,hem='point',floods=2,flood=1.5,stand=1.2,tol=.6,max=180}){
  const w0=S.wall(from,dir,max)
  if(!w0)return why('great',site,'no wall')
  // the bay the banner hangs in may stand back from the face the cast found: find its own plane
  const c0=add([w0.p[0],top??from[1],w0.p[2]],cross(DOWN,w0.n),shift),w=S.wall(add(c0,w0.n,14),w0.n.map(v=>-v),30)
  if(!w||len(sub(w.n,w0.n))>.1)return why('great',site,'no bay at '+c0.map(v=>v.toFixed(0)))
  const E=cross(DOWN,w.n)
  let c=[w.p[0],c0[1],w.p[2]]
  // relief: every point behind the cloth must be stone within `tol` of the most proud of them;
  // the bar stands off from that most proud plane
  const depth=[]
  for(const e of [-.5,-.25,0,.25,.5])for(const f of [0,.15,.3,.45,.6,.75,.9]){
   const q=add(add(c,E,e*W),[0,-f*L,0]),h=S.ray(add(q,w.n,4),add(q,w.n,-8))
   depth.push(h&&Math.abs(h.n[1])<.2?h.d-4:null)
  }
  if(depth.includes(null))return why('great',site,'open wall at '+c.map(v=>v.toFixed(0)))
  const front=Math.min(...depth)
  if(Math.max(...depth)-front>tol)return why('great',site,'relief '+(Math.max(...depth)-front).toFixed(2)+' at '+c.map(v=>v.toFixed(0)))
  c=add(c,w.n,-front)
  for(const e of [-.45,0,.45]){const q=add(add(c,E,e*W),w.n,stand+1.4);if(!S.clear(q,add(q,[0,-L*.9,0]),.7))return why('great',site,'crowded at '+c.map(v=>v.toFixed(0)))}
  const bar=add(c,w.n,stand),at=e=>add(bar,E,e-W/2),R=Math.round(Math.min(70,L*1.05))
  const fl=add(add(c,w.n,stand+7),[0,-L-4,0])
  G.sheet({at,E,D:DOWN,W,L,ni:Math.ceil(W*2.2),nj:Math.ceil(L*1.1),tint:field,mode:5,seed:rnd(),design,accent:accent+4*HEM[hem],
   foot:hemFoot(hem,W,L),lamp:floods?[...fl,-(R+flood/10)]:[0,0,0,0]})
  // the bar, its finials, two brackets with struts, a stepped gilt pediment over the middle
  G.rod(at(-.7),at(W+.7),.12,BRASS)
  finial(at(-.7),E.map(v=>-v),1.3);finial(at(W+.7),E,1.3)
  for(const e of [.6,W-.6]){const wl=add(at(e),w.n,-stand);G.rod(wl,at(e),.07,BRASS_DK);G.rod(add(wl,[0,-1.4,0]),at(e),.05,BRASS_DK);G.block(wl,.4,.6,.4,BRASS_DK)}
  for(let k=0;k<3;k++)along(add(bar,[0,.3+k*.32,0]),E,W*(.36-.1*k),.32,.22,k===2?LAMP:BRASS)
  // floodlights on arms from the wall under the hem, aimed up the cloth
  let lamps=0
  for(let i=0;i<floods;i++){
   const e=floods===1?W/2:W*(.12+.76*i/(floods-1)),b0=add(add(c,E,e-W/2),[0,-L-2.6,0])
   const hb=S.ray(add(b0,w.n,6),add(b0,w.n,-6))
   if(!hb||Math.abs(hb.n[1])>.2||hb.d>9)continue
   const base=hb.p,head=add(b0,w.n,stand+3.2)
   G.rod(base,head,.08,BRASS_DK);G.rod(add(base,[0,-1.2,0]),add(head,[0,-.1,0]),.05,BRASS_DK)
   G.block(head,.7,.45,.7,BRASS_DK);G.block(add(head,[0,.3,0]),.58,.14,.58,LAMP)
   glows.push([...add(head,[0,.6,0]),2.8,0xffb46a,.75],[...add(add(head,w.n,-1.4),[0,4,0]),8,0xff9a50,.1])
   lamps++
  }
  note('great',site,add(bar,[0,-L/2,0]),L/2+W)
  if(banners.debug)console.log('great',site,c.map(v=>v.toFixed(1)).join(','),'n',w.n.map(v=>v.toFixed(2)).join(','),'lamps',lamps)
  return 1
 }

 // Gonfalons: banners hung from horizontal poles standing out of a facade, in a row along it.
 // Each faces along the street, so a glider coming down the avenue sees them square on; a wall
 // lamp to one side lights one face and glows through to the other.
 function gonfalons(site,from,dir,{n=4,spacing=10,y,out=4.8,W=2.6,L=7.5,fields=[OX,TEAL],design=12,accent=0,hem='point',max=120}){
  const w=S.wall(from,dir,max)
  if(!w)return why('gonfalon',site,'no wall')
  const E=cross(DOWN,w.n),yy=y??from[1]
  let made=0
  for(let i=0;i<n;i++){
   const c=add([w.p[0],yy,w.p[2]],E,(i-(n-1)/2)*spacing)
   if(!S.solid(c,w.n,[add(c,[0,.6,0]),add(c,[0,-.6,0]),add(c,E,.6),add(c,E,-.6)],.35)){why('gonfalon',site,'wall');continue}
   const head=add(c,w.n,out-.4),inner=add(head,w.n,-W),sw=L*.62
   let ok=S.clear(add(c,w.n,.5),add(c,w.n,out+1),.3)
   for(const p of [head,inner])for(const k of [-1,0,1])ok=ok&&S.clear(add(p,[0,-.4,0]),add(add(p,[0,-L-.6,0]),E,k*sw),.35)
   if(!ok){why('gonfalon',site,'crowded '+c.map(v=>v.toFixed(0)));continue}
   const tip=add(c,w.n,out),seat=add(c,[0,-.14,0])
   G.rod(c,tip,.08,BRASS);G.block(c,.5,.7,.5,BRASS_DK);finial(tip,w.n,.8)
   const at=e=>add(add(inner,w.n,e),[0,-.16,0])
   for(const e of [0,W])G.block(at(e),.12,.12,.12,BRASS)
   const lamp=add(add(seat,E,1.6*(i%2?1:-1)),[0,-.9,0]),field=fields[i%fields.length]
   G.block(add(lamp,w.n,.1),.3,.42,.3,LAMP);glows.push([...add(lamp,w.n,.35),1.7,0xffb46a,.55])
   G.sheet({at,E:w.n,D:DOWN,W,L,ni:Math.ceil(W*3),nj:Math.ceil(L*2.2),tint:field,mode:2,seed:rnd(),design,accent:accent+4*HEM[hem],
    foot:hemFoot(hem,W,L),lamp:[...add(lamp,w.n,.5),2.4]})
   note('gonfalon',site,add(at(W/2),[0,-L/2,0]),L*.62+W)
   made++
  }
  return made
 }

 // Flags on flagstaffs raked up out of a facade, Deco finial at the head. The fly turns with the
 // wind; a staff is only set where every heading the wind can take leaves the fly in free air.
 function flagstaffs(site,from,dir,{n=3,spacing=10,y,staff=7,tilt=.55,W=2.6,L=4.4,fields=[OX,TEAL,BLACK],design=14,accent=0,max=120,shape,tol=.35}){
  const w=S.wall(from,dir,max)
  if(!w)return why('staff',site,'no wall')
  const E=cross(DOWN,w.n),yy=y??from[1]
  const sd=unit(add(w.n.map(v=>v*Math.cos(tilt)),UP,Math.sin(tilt)))
  let made=0
  for(let i=0;i<n;i++){
   const c=add([w.p[0],yy,w.p[2]],E,(i-(n-1)/2)*spacing)
   if(!S.solid(c,w.n,[add(c,[0,.5,0]),add(c,[0,-.5,0]),add(c,E,.5),add(c,E,-.5)],tol)){why('staff',site,'wall');continue}
   const tip=add(c,sd,staff),top=add(tip,sd,-.4),at=e=>add(top,sd,-e)
   let ok=S.clear(add(c,sd,.6),add(tip,sd,1.4),.3)
   for(const a of [-.12,.15,.45,.75,.92])for(const e of [0,W*.5,W]){
    const p=at(e),f=[Math.cos(a),0,-Math.sin(a)]
    ok=ok&&S.clear(add(p,f,.3),add(p,f,L+.7),.4)
   }
   ok=ok&&S.clear(at(W),add(at(W),[0,-L,0]),.35)
   if(!ok){why('staff',site,'crowded '+c.map(v=>v.toFixed(0)));continue}
   G.rod(c,tip,.085,BRASS);G.block(c,.5,.5,.5,BRASS_DK);finial(tip,sd,.85)
   const lamp=add(add(c,[0,-.9,0]),w.n,.25)
   G.block(lamp,.28,.38,.28,LAMP);glows.push([...add(lamp,w.n,.3),1.5,0xffb46a,.5])
   G.sheet({at,E:sd.map(v=>-v),D:unit(cross(sd,UP)),W,L,ni:6,nj:Math.ceil(L*3.4),tint:fields[i%fields.length],mode:3,seed:rnd(),design,accent,
    foot:shape==='swallow'?u=>1-.32*(1-Math.abs(2*u-1)):null,lamp:[...add(lamp,w.n,.4),2]})
   note('flag',site,at(W/2),L+W)
   made++
  }
  return made
 }

 // A tall mast on a high roof flying long streamers and swallowtail pennants in the hard air.
 // pennants: [{y (metres below the head), W, L, field, cut:'swallow'|'taper'}]
 function streamerMast(site,x,z,from,{h=16,pennants,depth=30}){
  const y=S.ground(x,z,from,depth)
  if(y==null)return why('streamer',site,'no roof at '+x+','+z)
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const g=S.ground(x+dx,z+dz,y+2,4);if(g==null||Math.abs(g-y)>.35)return why('streamer',site,'uneven')}
  const head=[x,y+h,z]
  if(!S.clear([x,y+1,z],add(head,UP,1),.4))return why('streamer',site,'mast blocked')
  const ok=[]
  for(const p of pennants){
   let free=true
   for(const a of [-.12,.2,.5,.8,.92])for(const dy of [p.y+.1,p.y+p.W+.1]){
    const q=add(head,DOWN,dy),f=[Math.cos(a),0,-Math.sin(a)]
    free=free&&S.clear(add(q,f,.3),add(q,f,p.L+.8),.5)
   }
   if(free)ok.push(p);else why('streamer',site,'crowded pennant at '+p.y)
  }
  if(!ok.length)return 0
  G.block([x,y+.4,z],1.2,.8,1.2,BRASS_DK);G.block([x,y+.95,z],.7,.3,.7,BRASS)
  G.rod([x,y+.8,z],head,.12,BRASS);finial(head,UP,1.2)
  glows.push([x,y+h+.95,z,1.8,0xff5a3a,.7])
  for(const [dx,dz] of [[3,0],[-3,0],[0,3],[0,-3]])G.rod([x+dx,y+.05,z+dz],[x,y+h*.6,z],.015,IRON)
  for(const p of ok){
   const t=add(head,DOWN,p.y),at=e=>add(t,DOWN,e)
   G.rod(add(t,[0,.05,0]),add(t,[.3,.05,0]),.04,BRASS)
   G.sheet({at,E:DOWN,D:[1,0,0],W:p.W,L:p.L,ni:4,nj:Math.ceil(p.L*2.4),tint:p.field,mode:3,seed:rnd(),design:13,accent:p.accent||0,
    foot:p.cut==='swallow'?u=>1-.3*(1-Math.abs(2*u-1)):null,width:p.cut==='taper'?f=>1-.88*f:p.cut==='swallow'?f=>1-.35*f:null,
    lamp:[x,y+h+.95,z,.6]})
   note('streamer',site,t,p.L+p.W)
  }
  return ok.length
 }

 // Festoons across a street: a cord between facing walls, big pennants, and lamp bulbs that ride
 // the cord as it swings.
 function festoon(site,at,axis,{sag=1.4,max=34,min=8,pitch=1.2,W=.9,L=1.3,colours=[OX2,IVORY,TEAL2,BRASS],bulb=2.4}={}){
  const c=cordAcross(at,axis,{sag,max,min})
  if(!c)return why('festoon',site,'no walls '+at.map(v=>v.toFixed(0)))
  const n=Math.floor(c.span/bulb),lampOf=t=>[...add(c.pt(Math.round(t*n)/n),[0,-.3,0]),.9]
  for(let i=1;i<n;i++){
   const t=i/n,p=c.pt(t)
   G.rod(add(p,[0,-.02,0]),add(p,[0,-.26,0]),.1,LAMP,c.ln(t),c.ln(t))
   glows.push([...add(p,[0,-.15,0]),1.1,0xffc27a,.45])
  }
  return pennants(site,c,{pitch,W,L,colours,lampOf})
 }

 const awned=[]
 // Shop awnings along a wall: canvas on a frame sloping out from the wall, a scalloped valance.
 function awnings(site,from,dir,{n=3,spacing=4.2,W=3.2,out=1.6,drop=.7,fields=[OX2,TEAL2],y,within=99}){
  const w=S.wall(from,dir),why=r=>{if(banners.debug)console.log('awning',site,from.map(v=>v.toFixed(1)).join(','),r);return 0}
  if(!w)return why('no wall')
  if(w.d>within)return why('wall at '+w.d.toFixed(1))
  const E=cross(DOWN,w.n)
  let made=0
  for(let i=0;i<n;i++){
   const c=add(add(w.p,E,(i-(n-1)/2)*spacing),[0,(y??from[1])-w.p[1],0])
   if(awned.some(p=>len(sub(p,c))<W+.2)){why('taken');continue}
   // the bar mounts on the fascia above the shop window: that strip must be flush; the window below may be recessed
   if(!S.solid(c,w.n,[0,.35,.7].flatMap(y=>[-W/2+.1,0,W/2-.1].map(e=>add(add(c,E,e),[0,y,0]))),.3)){why('wall not solid, x '+w.p[0].toFixed(1));continue}
   if(!S.clear(add(add(c,w.n,.4),[0,-.3,0]),add(add(c,w.n,out+.2),[0,-drop-.4,0]),.25)){why('crowded');continue}
   const back=add(c,w.n,.06),front=add(add(c,w.n,out),[0,-drop,0]),D=unit(sub(front,back)),depth=len(sub(front,back))
   const at=e=>add(back,E,e-W/2),field=fields[i%fields.length]
   // canvas: membrane from the wall bar to the front bar (its attached edge is the wall)
   G.sheet({at,E,D,W,L:depth,ni:Math.round(W*3),nj:5,tint:field,mode:4,seed:rnd(),design:5,accent:1,uw:.45,vw:1,lamp:[...add(c,[0,-1.6,0]),1]})
   // valance: hangs from the front bar, scalloped hem
   const vf=e=>add(front,E,e-W/2)
   G.sheet({at:vf,E,D:DOWN,W,L:.32,ni:Math.round(W*4),nj:3,tint:field,mode:2,seed:rnd(),design:5,accent:1,uw:.45,vw:1,
    lamp:[...add(c,[0,-1.6,0]),1]})
   G.rod(vf(-.04),vf(W+.04),.025,BRASS)
   for(const e of [0,W]){G.rod(at(e),vf(e),.02,IRON);G.rod(add(at(e),[0,-.9,0]),vf(e),.015,IRON)}
   note('awning',site,add(c,w.n,out/2),W/2+.6);awned.push(c)
   made++
  }
  return made
 }
 // A row of shopfronts: walks along `along` from `from` (casting along `dir`) and finds each run
 // of flush fascia at the awning's height; one awning is centred on every run wide enough.
 function shopRow(site,from,dir,along,length,{maxW=2.6,minW=1.6,y,...o}={}){
  const runs=[],step=.25,yy=y??from[1]
  let run=null
  for(let k=0;k<=length/step;k++){
   const q=add(from,along,k*step),hit=[0,.35,.7].map(dy=>S.wall(add(q,[0,yy-q[1]+dy,0]),dir,12))
   const d=hit.every(h=>h)?hit[0].d:null,flush=d!=null&&hit.every(h=>Math.abs(h.d-d)<.12)
   if(flush&&run&&Math.abs(run.d-d)<.12){run.b=k*step;continue}
   if(run)runs.push(run)
   run=flush?{a:k*step,b:k*step,d}:null
  }
  if(run)runs.push(run)
  let made=0
  for(const r of runs){
   const w=r.b-r.a-.45
   if(w<minW)continue
   const at=add(from,along,(r.a+r.b)/2)
   const fs=o.fields||[OX2,TEAL2]
   made+=awnings(site,at,dir,{n:1,W:Math.min(maxW,w),y:yy,...o,fields:[fs[runs.indexOf(r)%fs.length]]})
  }
  return made
 }
 // Valances for the canopies the city already built over its shops: walks along `along` from
 // a street point `from`, finds each canopy's outer lip by casting down while stepping toward the
 // wall (`dir`) within ±band of height y, and hangs a scalloped striped fringe from every lip.
 function valances(site,from,dir,along,length,{y,band=.8,reach=6,L=.34,fields=[OX2,TEAL2]}={}){
  const step=.25,runs=[]
  let run=null
  for(let k=0;k<=length/step;k++){
   const q=add(from,along,k*step)
   let lip=null
   for(let t=0;t<=reach;t+=.125){
    const p=add(q,dir,t),h=S.ray([p[0],y+band,p[2]],[p[0],y-band,p[2]])
    if(h&&h.n[1]>.5){
     // refine the lip between the last miss and this hit
     let lo=Math.max(0,t-.125),hi=t
     for(let i=0;i<5;i++){const m=(lo+hi)/2,pm=add(q,dir,m),hm=S.ray([pm[0],y+band,pm[2]],[pm[0],y-band,pm[2]]);if(hm&&hm.n[1]>.5)hi=m;else lo=m}
     lip={t:hi,y:h.p[1]};break
    }
   }
   if(lip&&run&&Math.abs(run.t-lip.t)<.2&&Math.abs(run.y-lip.y)<.12){run.b=k*step;continue}
   if(run)runs.push(run)
   run=lip?{a:k*step,b:k*step,...lip}:null
  }
  if(run)runs.push(run)
  let made=0
  for(const r of runs){
   const W=r.b-r.a-.1
   if(banners.debug)console.log('valance run',site,r)
   if(W<1.2)continue
   const o=add(add(from,dir,r.t-.035),along,r.a+.05)
   const lip0=[o[0],r.y-.01,o[2]],at=e=>add(lip0,along,e),mid=at(W/2)
   if(!S.clear(add(add(mid,dir,-.12),[0,-.25,0]),add(add(mid,dir,-.12),[0,-L-.3,0]),.1)){if(banners.debug)console.log('valance crowded',mid);continue}
   const field=fields[made%fields.length],lamp=[...add(add(mid,dir,1.2),[0,-1.4,0]),1]
   G.sheet({at,E:along,D:DOWN,W,L,ni:Math.round(W*4),nj:3,tint:field,mode:2,seed:rnd(),design:5,accent:1,uw:.45,vw:1,lamp})
   G.rod(at(-.03),at(W+.03),.022,BRASS)
   note('valance',site,add(mid,[0,-L/2,0]),L+.3)
   made++
  }
  return made
 }
 return {towerRow,shopRow,valances,standards,mast,bunting,pennants,cordBetween,laundry,awnings,rnd,greatBanner,gonfalons,flagstaffs,streamerMast,festoon}
}

// Boxes of a given size in the city's own batches (lamp masts and the like): their centres.
function findBoxes(scene,[w,h,d],[y0,y1]){
 const m=new T.Matrix4(),out=[]
 scene.traverse(o=>{
  if(!o.isInstancedMesh||o.geometry.type!=='BoxGeometry')return
  for(let i=0;i<o.count;i++){
   o.getMatrixAt(i,m);m.premultiply(o.matrixWorld)
   const e=m.elements
   if(e[13]<y0||e[13]>y1)continue
   const sx=Math.hypot(e[0],e[1],e[2]),sy=Math.hypot(e[4],e[5],e[6]),sz=Math.hypot(e[8],e[9],e[10])
   if(Math.abs(sx-w)<.01&&Math.abs(sy-h)<.01&&Math.abs(sz-d)<.01)out.push([e[12],e[13],e[14]])
  }
 })
 return out
}
// Lamp standards of the Crescent (a .16 × 4.4 × .16 mast); each arm reaches toward the roadway,
// the side where the deck lies at the kerb's level and the far side is open.
function crescentPosts(scene,S){
 const posts=[]
 for(const [x,y,z] of findBoxes(scene,[.16,4.4,.16],[8,20])){
  const base=y-3.2,yDeck=y-3.2-.15
  let sx=0,sz=0
  for(let k=0;k<16;k++){
   const a=k/16*Math.PI*2,d=[Math.cos(a),0,Math.sin(a)]
   const g=S.ground(x+d[0]*2.6,z+d[2]*2.6,base+3,8)
   const o=S.ground(x-d[0]*2.6,z-d[2]*2.6,base+3,8)
   if(g!=null&&Math.abs(g-yDeck)<.1&&(o==null||o<yDeck-1||o>yDeck+.5)){sx+=d[0];sz+=d[2]}
  }
  if(Math.hypot(sx,sz)>.5)posts.push({x,y:base+4.55,z,arm:unit([sx,0,sz])})
 }
 return posts
}
// Setback roofs of the tall towers: corners of a lower tier that stand clear of the tier above.
// world.blocks holds the upright tower masses [centre, axes, half sizes].
function setbackCorners(world,minY){
 const B=world.blocks.map(b=>({x:b[0],z:b[2],hx:b[12]*Math.abs(b[3])+b[14]*Math.abs(b[9]),hz:b[12]*Math.abs(b[5])+b[14]*Math.abs(b[11]),
  y0:b[1]-b[13],y1:b[1]+b[13]}))
 const out=[]
 for(const lo of B){
  if(lo.y1<minY)continue
  const up=B.find(u=>u!==lo&&Math.abs(u.y0-lo.y1)<1.5&&Math.abs(u.x-lo.x)<2&&Math.abs(u.z-lo.z)<2)
  if(!up)continue
  for(const [sx,sz] of [[1,1],[-1,-1],[1,-1],[-1,1]]){
   const x=lo.x+sx*(lo.hx-3.4),z=lo.z+sz*(lo.hz-3.4)
   if(Math.abs(x-up.x)<up.hx+2.6&&Math.abs(z-up.z)<up.hz+2.6)continue
   out.push([x,z,lo.y1,Math.round(lo.x)+','+Math.round(lo.z)])
  }
 }
 return out
}

export function banners(scene,u,world){
 clothPieces.length=0
 const G=builder(),S=surveyor(world),glows=[],K=kit(G,S,glows)
 const sites={}
 const tally=(site,n)=>{sites[site]=(sites[site]||0)+n}

 // 1. The Procession — the two towers that frame the first glide off the terrace (r5-cloth: the
 //    great banners that replace r4's row of small ones). Deep teal crest banners on the lee face
 //    (the wind pulls them off the wall); oxblood evening-star banners on the windward face across
 //    the avenue (pressed to the stone, only rippling).
 tally('procession',K.greatBanner('procession',[0,20,-64],[-1,0,0],{W:8.5,L:56,top:44,shift:-8,field:PETROL,design:8,hem:'point',tol:1.2,stand:2}))
 tally('procession',K.greatBanner('procession',[0,20,-64],[-1,0,0],{W:8.5,L:56,top:44,shift:9,field:PETROL,design:8,hem:'point',tol:1.2,stand:2}))
 tally('procession',K.greatBanner('procession',[0,20,-60],[1,0,0],{W:8,L:33,top:46,shift:4,field:OX,design:9,hem:'swallow'}))
 tally('procession',K.greatBanner('procession',[0,20,-60],[1,0,0],{W:8,L:33,top:46,shift:-10,field:OX,design:9,hem:'swallow'}))

 // r5-cloth: the hotel's flank bays, the far focus of the terrace view: a pair of crest banners
 // framing its lit centre.
 for(const shift of [-25,25])
  tally('hotel',K.greatBanner('hotel',[-90,20,-200],[0,0,-1],{W:9,L:58,top:35,shift,field:OX,design:8,hem:'point',tol:2,stand:1.4,flood:3.2}))

 // r5-cloth: great banners along the guided circuit, each on a face the glider looks at for a while
 // (sites from tools/cloth-sites.mjs; every one re-verified against the stone here).
 // Under the terrace: the city crest, seen on the glide home.
 tally('circuit',K.greatBanner('terrace',[-30,-10,-40],[0,0,1],{W:10,L:30,top:-14,shift:4,field:OX,design:8,hem:'point',tol:1.5,stand:1.6}))
 // The Lyric's west face: a premiere, three teal sunbursts.
 for(const shift of [-13,0,13])
  tally('lyric',K.greatBanner('lyric',[1,40,-113],[1,0,0],{W:7.5,L:52,top:72,shift,field:PETROL,design:11,hem:'swallow',tol:1.5,stand:1.6}))
 // The Belfry's west face, below its bell chamber: two oxblood crests in the circuit's turn.
 for(const shift of [-6,-14])
  tally('belfry',K.greatBanner('belfry',[-24,10,-395],[1,0,0],{W:6.5,L:42,top:40,shift,field:OX,design:9,hem:'point',tol:1.3,stand:1.4}))
 // The great blank face east of the low turn (x 77), seen across the void from the circuit.
 for(const shift of [-2,-16])
  tally('circuit',K.greatBanner('void',[-8,-30,-343],[1,0,0],{W:10,L:52,top:-4,shift,field:shift<0?PETROL:BLACK,design:shift<0?8:10,hem:'point',tol:1.2,stand:1.4}))
 // The club tower's south face, which the circuit passes close on its climb.
 for(const shift of [-12,8])
  tally('circuit',K.greatBanner('club',[140,40,-256],[0,0,-1],{W:8,L:36,top:72,shift,field:shift<0?BLACK:OX,design:shift<0?10:8,hem:'swallow',tol:1.3,stand:1.4}))
 // The lower town: crests on the faces the low loop circles.
 tally('circuit',K.greatBanner('lower',[-80,-75,-176],[0,0,1],{W:7,L:44,top:-66,field:PETROL,design:9,hem:'point',tol:1.3,stand:1.4}))
 tally('circuit',K.greatBanner('lower',[-91,-104,-184],[-1,0,0],{W:7,L:44,top:-96,field:OX,design:10,hem:'point',tol:1.3,stand:1.4}))

 // r5-cloth: the rich towers. One great banner on each west face, toward the district.
 tally('rich',K.greatBanner('halcyon',[185,200,-110],[1,0,0],{W:10,L:70,top:205,shift:-6,field:BLACK,design:8,hem:'point',tol:1.3,stand:1.6}))
 tally('rich',K.greatBanner('corvin',[240,240,-172],[1,0,0],{W:11,L:92,top:300,field:OX,design:9,hem:'swallow',tol:1.3,stand:1.6,flood:2.4}))
 tally('rich',K.greatBanner('solace',[260,200,-58],[1,0,0],{W:9,L:64,top:232,field:PETROL,design:11,hem:'point',tol:1.3,stand:1.6}))
 // The high turn of the circuit (y 40-100, z -430..-300): faces it climbs past.
 tally('high',K.greatBanner('high',[124,50,-400],[0,0,1],{W:9,L:56,top:66,field:PETROL,design:8,hem:'point',tol:1.3,stand:1.6}))
 tally('high',K.greatBanner('high',[200,104,-349],[1,0,0],{W:10,L:66,top:118,field:OX,design:9,hem:'swallow',tol:1.3,stand:1.6}))
 tally('high',K.greatBanner('high',[183,60,-250],[0,0,1],{W:8,L:50,top:72,shift:10,field:BLACK,design:11,hem:'point',tol:1.3,stand:1.6}))

 // r5-cloth: streamers and swallowtails on the crowns of the tall towers, where the air is hardest.
 // Every tower top that no tier stands on, from y 100 up, nearest the circuit first.
 {
  const tops=world.blocks.map(b=>({x:b[0],z:b[2],y1:b[1]+b[13],hx:b[12]*Math.abs(b[3])+b[14]*Math.abs(b[9]),hz:b[12]*Math.abs(b[5])+b[14]*Math.abs(b[11])}))
   .filter(b=>b.y1>90&&b.y1<480&&b.x>-170&&b.x<380&&b.z>-470&&b.z<20)
  const loop=circuitPoints()
  const away=b=>Math.min(...loop.map(p=>Math.hypot(p[0]-b.x,p[1]-b.y1,p[2]-b.z)))
  tops.sort((a,b)=>away(a)-away(b))
  const fields=[IVORY,OX,0x9a7a3a,IVORY,TEAL]
  let n=0;const placed=[]
  for(const b of tops){
   if(n>=14)break
   for(const [sx,sz] of [[1,1],[-1,-1],[1,-1],[-1,1],[0,0]]){
    const x=b.x+sx*Math.max(0,b.hx-3),z=b.z+sz*Math.max(0,b.hz-3),f=fields[n%fields.length]
    if(placed.some(p=>Math.hypot(p[0]-x,p[1]-b.y1,p[2]-z)<30))continue
    if(Math.hypot(x-75,z+80)<25&&b.y1>120&&b.y1<175)continue // the atlas courses to the Upper Reach climb past this roof
    if(stops.some(s=>Math.hypot(s.point[0]-x,s.point[1]-b.y1,s.point[2]-z)<50))continue
    const made=K.streamerMast('streamers',x,z,b.y1+8,{h:15+(n%3)*3,depth:14,pennants:[
     {y:.5,W:3.2,L:14+(n%2)*3,field:f,cut:'swallow',accent:f===OX?0:2},{y:4.4,W:1.6,L:22+(n%3)*4,field:fields[(n+1)%fields.length],cut:'taper',accent:n%2?0:2}]})
    if(made){tally("streamers",made);n++;placed.push([x,b.y1,z]);break}
   }
  }
 }

 // r5-cloth: flags on raked staffs and gonfalons on poles along the avenue under the terrace.
 tally('flags',K.flagstaffs('avenue',[0,-26,-64],[-1,0,0],{n:4,spacing:9,staff:7,W:2.8,L:4.6,tol:1.2}))
 tally('gonfalons',K.gonfalons('avenue',[0,-24,-60],[1,0,0],{n:4,spacing:10,W:2.6,L:7.5,fields:[OX,BLACK]}))
 // Rows on the facades the circuit glides along (sites from tools/cloth-sites.mjs, 32 x 10 m runs).
 // Raked flagstaffs where the wind carries the fly off the wall (lee faces); gonfalons elsewhere.
 for(const [at,dir,o] of [
  [[-26,-30,-165],[-.84,0,.55],{n:5,spacing:7}],
  [[11,-30,-158],[-.52,0,.85],{n:5,spacing:7}],
  [[153,14,-170],[0,0,1],{n:5,spacing:8}],
  [[0,20,-10],[0,0,1],{n:4,spacing:9}],
  [[-74,-28,-120],[0,0,1],{n:5,spacing:8}],
  [[-108,-108,-170],[0,0,1],{n:4,spacing:8}],
  [[-120,-64,-170],[0,0,1],{n:4,spacing:8}]])
  tally('flags',K.flagstaffs('rows',at,dir,{staff:7,W:2.8,L:4.6,tol:1.2,fields:[OX,TEAL,BLACK,OX2],...o}))
 for(const [at,dir,o] of [
  [[-21,-14,-280],[0,0,-1],{n:4,spacing:10}],
  [[38,-50,-330],[0,0,-1],{n:4,spacing:10}],
  [[40,-23,-199],[1,0,0],{n:4,spacing:10}],
  [[20,-54,-47],[1,0,0],{n:4,spacing:10}],
  [[240,128,-372],[1,0,0],{n:3,spacing:10,W:3.2,L:9}],
  [[105,10,-160],[0,0,-1],{n:4,spacing:10}],
  [[60,-100,-116],[1,0,0],{n:4,spacing:10}]])
  tally('gonfalons',K.gonfalons('rows',at,dir,{W:2.6,L:7.5,fields:[OX,TEAL,BLACK],...o}))

 // r5-cloth: festoons strung across the streets of the mid and lower levels, below and beside
 // the circuit (sites from tools/cloth-gaps.mjs).
 for(const [at,axis] of [
  [[-58,-94,-186],[1,0,0]],[[-59,-106,-186],[1,0,0]],[[-40,-82,-108],[0,0,1]],[[-58,-76,-229],[0,0,1]],
  [[-103,-106,-210],[1,0,0]],[[-70,-94,-224],[0,0,1]],[[-106,-94,-234],[1,0,0]],[[-70,-52,-95],[0,0,1]],
  [[-70,-40,-95],[0,0,1]],[[-52,-88,-232],[0,0,1]],[[-113,-70,-240],[1,0,0]],[[-124,-112,-197],[0,0,1]],
  [[-34,-106,-108],[0,0,1]],[[-15,-106,-192],[1,0,0]],[[-76,-64,-97],[0,0,1]],[[-70,-58,-134],[0,0,1]],
  [[-17,-82,-210],[1,0,0]],[[-118,-34,-234],[0,0,1]],[[158,8,-185],[0,0,1]],[[158,-4,-156],[0,0,1]],
  [[-58,-16,-40],[0,0,1]],[[-58,-28,-40],[0,0,1]],[[-58,-40,-40],[0,0,1]]])
  tally('festoons',K.festoon('festoons',at,axis,{}))

 // 2. The Crescent dressed for a premiere at the Garnet: ivory sunbursts and black ziggurats on
 //    the avenue's lamp standards.
 tally('crescent',K.standards('crescent',crescentPosts(scene,S),{}))

 // 3. Rich roofs: flags on masts at the setbacks of the tall towers above y 150, where the air
 //    is quick and hard. Two diagonal corners per roof at most; a handful in all.
 {
  const corners=setbackCorners(world,120).filter(([x,z])=>x>-160&&x<420&&z>-520&&z<40).sort((a,b)=>b[2]-a[2])
  const fields=[OX,TEAL,BLACK,OX2],seen={}
  let n=0
  for(const [x,z,y,tower] of corners){
   if((seen[tower]||0)>=2||n>=10)continue
   const made=K.mast('roofs',x,z,y+12,{field:fields[n%fields.length],h:15+(n%3)*2,L:6.2+(n%2)*1.2,W:3.4+(n%2)*.5}) // r5-cloth: sized for the skyline (was h 11, 3.8 x 2.2 m)
   n+=made;seen[tower]=(seen[tower]||0)+made
  }
  tally('roofs',n)
 }

 // 4. The West high street (y -70) dressed for a festival: bunting fans from the tower wall over
 //    the shophouses to the street lamps, and new canvas awnings on the bare shopfronts.
 {
  const lamps=findBoxes(scene,[.14,3.4,.14],[-90,-60])
  const street=lamps.filter(([x,y])=>Math.abs(x+48.7)<.6&&Math.abs(y+68)<.5).map(([x,y,z])=>[x,y+1.6,z])
  const lampAt=z=>street.find(p=>Math.abs(p[2]-z)<.6)
  const wallAt=(z,y)=>{const w=S.wall([-50,y,z],[-1,0,0],12);return w&&w.p[0]<-56?[add(w.p,w.n,.05),w.n]:null}
  for(const [zw,zl,y,sag] of [[-85,-81,-56,.5],[-72.5,-77,-55,.6],[-68,-63,-55,.6],[-56.5,-63,-56,.5]]){
   const w=wallAt(zw,y),l=lampAt(zl)
   if(w&&l)tally('festival',K.pennants('festival',K.cordBetween(w[0],l,sag,[w[1],null])))
  }
  const a=lampAt(-77),b=lampAt(-63)
  if(a&&b)tally('festival',K.pennants('festival',K.cordBetween(a,b,1.1),{colours:[IVORY,OX2]}))
  tally('valances',K.valances('festival',[-47,-67,-75],[-1,0,0],[0,0,1],25,{y:-67.2}))
  tally('awnings',K.shopRow('festival',[-46,-66.5,-75],[-1,0,0],[0,0,1],25,{within:8.5,out:1.5,drop:.55,fields:[OX2,TEAL2,0x5a4a2a]}))
  // The span below the route: pennants strung diagonally across the deck, lamp to lamp.
  const span=lamps.filter(([x,y])=>Math.abs(y+67.9)<.3&&x>-40&&x<40).map(([x,y,z])=>[x,y+1.6,z]).sort((p,q)=>p[0]-q[0])
  for(let i=0;i+1<span.length;i++)if(len(sub(span[i+1],span[i]))<40)
   tally('span',K.pennants('span',K.cordBetween(span[i],span[i+1],.9),{colours:[OX2,0x8a6a32,TEAL2]}))
 }

 // The Low quay (y -150), deep in the blue: the same canvas over its shopfronts.
 tally('valances',K.valances('quay',[19,-147,-34],[1,0,0],[0,0,1],20,{y:-147.2,fields:[TEAL2,OX2,0x2c4c52]}))
tally('awnings',K.shopRow('quay',[18,-146.5,-33],[1,0,0],[0,0,1],18,{out:1.4,drop:.5,fields:[TEAL2,OX2,0x2c4c52]}))

 // The Cascade's lit arcades (east flank of the tower at (-49,-28)): an awning over each arch.
 for(const [x,y,z] of [[-24,-115.75,-20.4],[-24,-115.75,-23.6],[-20,-127.75,-35.6],[-20,-127.75,-32.4]])
  tally('awnings',K.awnings('cascade',[x,y,z],[-1,0,0],{n:1,W:2.4,out:1.3,drop:.5,within:9,fields:[[OX2,TEAL2,0x5a4a2a,0x2c4c52][Math.abs(Math.round(z*3))%4]]}))

 // 5. Washing over the depths lanes: lines between facing tenement windows, at staggered heights.
 for(const [at,axis] of [
  [[-85,-312,-141],[0,0,1]],[[-82,-307,-140],[0,0,1]],[[-58,-306,-129],[0,0,1]],[[-61,-300,-130],[0,0,1]],
  [[-64,-300,-163],[0,0,1]],[[-64,-295,-160],[0,0,1]],
  [[-58,-312,-172],[1,0,0]],[[-57,-306,-173],[1,0,0]],[[-58,-300,-172],[1,0,0]]])
  tally('washing',K.laundry('washing',at,axis,{}))

 const mesh=new T.Mesh(G.geometry(),clothMaterial(u))
 mesh.frustumCulled=false
 mesh.name='cloth'
 scene.add(mesh)
 let halos=null
 if(glows.length){
  const g=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
  g.instanceCount=glows.length
  g.setAttribute('centerRadius',new T.InstancedBufferAttribute(new Float32Array(glows.flatMap(l=>l.slice(0,4))),4))
  g.setAttribute('radiance',new T.InstancedBufferAttribute(new Float32Array(glows.flatMap(l=>[...rgb(l[4]),l[5]])),4))
  halos=new T.Mesh(g,halo(u));halos.frustumCulled=false;halos.name='cloth-halos'
  scene.add(halos)
 }
 banners.stats={vertices:G.vertices,triangles:G.triangles,sites,halos:glows.length,drawCalls:halos?2:1}
 return {mesh,halos,pieces:clothPieces}
}
