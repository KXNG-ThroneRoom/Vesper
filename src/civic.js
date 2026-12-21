import {surface,finish} from './surface.js'
// r6-civic — Accord Square: the civic tier of the upper city (Claude, round 6).
// "Ground level way up in the air." A paved square on a three-storey podium deck at y 72, slung in
// the open shaft between the Ostrander (west), the Exchange (north) and the stepped tower to the
// south, over the low roofs 170 m below. Around it, in honed white stone:
//   north  the Sterling Reserve, a bank: octastyle portico, pediment, bronze doors, a dome
//   east   the Ministry of Accord: a long colonnade, an attic, flags, a central stepped tower
//   south  the Collegium: a quad with a domed library and a clock gate
//   west   the Vigil, an observatory: a great dome with its slit open and a telescope, two small domes
// and a lamplit plaza with a ring carriageway, a fountain and a monument, trees in planters,
// people promenading under umbrellas, cabs. The links that make it continuous ground are in
// src/skyways.js (bridge to the Crown's Lookout, gallery into the Ostrander, escalator gallery up
// the stepped tower, the Reserve's lift to the Exchange gondola station, a high bridge).
// Nothing existing is moved: everything stands in air the survey (tools/civic-band.mjs) found open.
//
// Entry points (src/architecture.js, marked // r6-civic):
//   civicRig(add(civic),u)   stone + ivory batches, before the spill bake and collision (solid, lit)
//   civicLife(scene,u)       anim + folk meshes, after collision (nothing that moves is solid)
import * as T from 'three'
import {assemble} from './batch.js'
import {paint} from './paint.js'
import {ink} from './life.js'
import {windGLSL} from './wind.js'
import {SHEET,recorder,lcg,column,entablature,pediment,steps,lampStandard,planter,windows,folkKit} from './civic-kit.js'
import {skyways} from './skyways.js'
import {GILT} from './gold.js' // the one city gold

// ── Site ─────────────────────────────────────────────────────────────────────────────────────
export const Y=72                                   // the paving: Accord Square's "ground"
export const DECK={x0:214,x1:358,z0:-553,z1:-397}   // the podium deck (plan), plus a strip to the south tower
export const SOUTH_FACE=-391.4,EXCHANGE_FACE=-553.5,OSTRANDER_FACE=212.5
export const PLAZA={x0:250,x1:324,z0:-518,z1:-440}
export const CENTRE=[287,-479]
const PODIUM=56 // podium underside; three storeys of lit rooms under the square

// Palette. Ivory is a warm honed stone (r4-bus IVORY paint lights it like masonry); a touch
// brighter than the Upper Reach so the civic buildings read white against the dark towers.
export const C={
  white:0xa59d8f,white2:0x9c9486,shade:0x8b8376,base:0x958c7e,lead:0x3f454c,
  pave:surface(0x262a31,finish.masonry),pave2:surface(0x2e323a,finish.masonry),sett:surface(0x1f2228,finish.masonry),kerb:0x6f685e,band:0x77705f,
  ink:0x0b0d13,stone:surface(0x1d222b,finish.masonry),stone2:surface(0x272c36,finish.masonry),dark:0x14171e,bronze:surface(0x3d2f1d,finish.bronze),bronze2:surface(0x5a4426,finish.bronze),
  gilt:GILT,brass:0x7d5f2c,glass:surface(0x1d2733,finish.glass),lit:0xd9b07a,litCool:0xc9d2d8,
  verd:0x2f5a50,verd2:0x3d6b5e,copper:0x6b4a2e,water:0x8fb6c4,oxblood:0x5e1620,navy:0x18223a,
  lamp:0xffe4b0,moon:0xdfe6ff,warm:0xffd492,leaf:0x1d4234
}
// A lead roof laid over an ivory top (keeps the white for the walls; roofs read dark from above).
const leadRoof=(K,x0,x1,z0,z1,y,col=0x3a3f46)=>K.Q([x0,y+.03,z1],[x1,y+.03,z1],[x1,y+.03,z0],[x0,y+.03,z0],col,[0,1,0])
const N_=[0,0,-1],S_=[0,0,1],E_=[1,0,0],W_=[-1,0,0],UP=[0,1,0],DN=[0,-1,0]

// Fly-to points for the atlas live in src/stops.js (accord-square, vigil-observatory).

// ── Build once, replay into batches ───────────────────────────────────────────────────────────
let built=null
function build(){
  if(built)return built
  const K=recorder(),rnd=lcg(61337)
  podium(K,rnd)
  plaza(K,rnd)
  reserve(K,rnd)
  ministry(K,rnd)
  collegium(K,rnd)
  vigil(K,rnd)
  westRange(K,rnd)
  skyways(K,rnd)
  folk(K,rnd)
  return built=K
}
const replay=(rec)=>({box,quad,glow})=>{
  for(const b of rec.b)box(...b)
  for(const q of rec.q)quad(...q)
  if(rec.g&&glow)for(const g of rec.g)glow(...g)
}
export function civic(draw){replay(build().stone)(draw)}
export function civicIvory(draw){replay(build().ivory)(draw)}
// Ivory goes on the stone group (one more box + quad draw), so it is gathered as solid with it.
export function civicRig(group,u){
  group.name='civic'
  group.add(assemble(civicIvory,u,'IVORY'))
  // The square's quads are laid on its boxes: paving flush on the deck slab (both at Y), lead
  // roofs, windows and bands a few cm proud. A 24-bit depth buffer with a 0.24 m near plane
  // cannot tell a few cm apart beyond ~250 m, and flush faces never, so seen from a dive they
  // flicker in stripes and blocks. Pull every quad batch a few depth steps toward the eye (GPU
  // state only, no geometry or shader change; the depth prepass copies the same offset).
  group.traverse(o=>{
    if(o.isMesh&&!o.isInstancedMesh&&o.geometry.attributes.tint){
      const m=o.material
      m.polygonOffset=true;m.polygonOffsetFactor=-1;m.polygonOffsetUnits=-4
    }
  })
  group.add(deckSolid())
  return group
}
// The podium's solid top for walking and landing, drawn nowhere. The paving slab (kerb box, Y-.6..Y)
// sits within collision.js's SKIN of the podium body under it, so the collision world counts it as
// paint and drops it, and the square's solid top stood 0.6 m under the drawn paving: the courier
// walked knee-deep. One invisible box per deck block, from the podium underside up to the paving,
// is the larger solid, so collision keeps it (and drops the body inside it). Nothing drawn changes.
function deckSolid(){
  const {x0,x1,z0,z1}=DECK,cx=(x0+x1)/2,cz=(z0+z1)/2
  const blocks=[[cx,cz,x1-x0,z1-z0],[322,(z1+SOUTH_FACE)/2-.1,72,z1-SOUTH_FACE-.2+.4]]
  const m=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),blocks.length),o=new T.Object3D()
  blocks.forEach(([x,z,w,d],i)=>{o.position.set(x,(PODIUM+Y)/2,z);o.scale.set(w,Y-PODIUM,d);o.updateMatrix();m.setMatrixAt(i,o.matrix)})
  m.visible=false;m.name='civic-deck-solid'
  return m
}

// ── Podium deck: three storeys of lit rooms under the square, an inverted stepped soffit, piers ──
function podium(K,rnd){
  const {x0,x1,z0,z1}=DECK,cx=(x0+x1)/2,cz=(z0+z1)/2,W=x1-x0,D=z1-z0
  // The body: solid, so the deck is ground for the glider too.
  K.B(cx,(PODIUM+Y-.6)/2,cz,W,Y-.6-PODIUM,D,C.stone)
  // strip to the south tower (the Collegium's cloister stands on it)
  K.B(322,(PODIUM+Y-.6)/2,(z1+SOUTH_FACE)/2-.1,72,Y-.6-PODIUM,z1-SOUTH_FACE-.2+.4,C.stone)
  // Paving slab top edge and cornice band, bronze lamp line on the fascia.
  K.B(cx,Y-.3,cz,W+.6,.6,D+.6,C.kerb)
  K.B(cx,Y-1.4,cz,W+1.4,1.0,D+1.4,C.stone2)
  K.B(cx,Y-2.05,cz,W+1.5,.12,D+1.5,C.gilt)
  K.B(cx,PODIUM+.6,cz,W+1.2,1.2,D+1.2,C.stone2)
  K.B(cx,PODIUM+1.3,cz,W+1.3,.1,D+1.3,C.bronze2)
  // Fascia windows (west face only where it is free of the Ostrander; east and south faces).
  const faces=[
    {o:[x0,PODIUM,z1],u:[0,0,-1],n:W_,len:z1-(-449)},                 // west, south of the Ostrander
    {o:[x0,PODIUM,-512],u:[0,0,-1],n:W_,len:553-512},                 // west, north of it
    {o:[x1,PODIUM,z0],u:[0,0,1],n:E_,len:D+5},                         // east
    {o:[x0,PODIUM,z1],u:[1,0,0],n:S_,len:286-x0}                       // south (west part)
  ]
  for(const f of faces){
    windows(K,f.o,f.u,f.n,f.len,[2.6,7.2,11.6],{pitch:3.6,w:1.7,h:2.6,lit:.55,rnd})
    // pilasters between bays every 14.4 m
    const L=f.len,ux=f.u[0],uz=f.u[2]
    for(let s=7.2;s<L;s+=14.4){const p=[f.o[0]+ux*s+f.n[0]*.3,f.o[2]+uz*s+f.n[2]*.3]
      K.B(p[0],(PODIUM+Y)/2-1,p[1],Math.abs(uz)*.9+Math.abs(ux)*1.2+.01,Y-PODIUM-2.4,Math.abs(ux)*.9+Math.abs(uz)*1.2+.01,C.stone2)}
  }
  // A lamp line under the cornice: small warm lamps on brackets round the visible faces.
  for(let z=z1-4;z>-449;z-=12)K.G(x0-1.2,Y-3.2,z,1.6,C.warm,.55)
  for(let z=z0+6;z<z1;z+=12)K.G(x1+1.2,Y-3.2,z,1.6,C.warm,.55)
  for(let x=x0+6;x<286;x+=12)K.G(x,Y-3.2,z1+1.2,1.6,C.warm,.55)
  // Inverted stepped soffit: the deck reads as a built thing from below, not a slab.
  for(let i=0;i<3;i++){const k=i+1,inset=8*k,h=4
    K.B(cx,PODIUM-h*(i+.5),cz,W-inset*2,h,D-inset*2,i%2?C.stone2:C.stone)
    K.B(cx,PODIUM-h*(i+1)+.3,cz,W-inset*2+.4,.15,D-inset*2+.4,C.bronze)}
  // Soffit lamps: a grid of downlights in the coffer edges.
  for(let x=x0+10;x<x1;x+=22)for(let z=z0+10;z<z1;z+=22){
    const inX=Math.min(x-x0,x1-x),inZ=Math.min(z-z0,z1-z),ring=Math.min(inX,inZ)
    if(ring<8){K.B(x,PODIUM-.15,z,.9,.3,.9,C.lamp);K.G(x,PODIUM-.6,z,2.2,C.warm,.5)}}
  // Piers: down to the old roofs below (survey: roof −97 at (257,−505), −43 at (342,−488),
  // +22 on the long block under the west edge). Lit service rooms in slits.
  const piers=[[257,-505,14,14,-97],[342,-488,13,13,-43],[221,-420,9,12,22],[221,-468,8,10,22]]
  for(const [x,z,w,d,foot] of piers){
    const top=PODIUM-12,h=top-foot
    K.B(x,foot+h/2,z,w,h,d,C.stone)
    // stepped capital under the soffit and a plinth on the roof
    for(let j=0;j<3;j++)K.B(x,top-1.5-j*1.6,z,w+3-j,1.6,d+3-j,j===1?C.stone2:C.stone)
    K.B(x,foot+1,z,w+2,2,d+2,C.stone2)
    // bronze bands and slit windows on the faces
    for(let y=foot+12;y<top-8;y+=18)K.B(x,y,z,w+.25,.35,d+.25,C.bronze)
    for(const [nx,nz] of[[1,0],[-1,0],[0,1],[0,-1]]){
      const fx=x+nx*(w/2+.04),fz=z+nz*(d/2+.04),span=nx?d:w,ux=nz?1:0,uz=nx?1:0
      for(let y=foot+6;y<top-6;y+=9){if(rnd()<.35)continue
        for(const s of[-span*.25,span*.25])
          K.Q([fx+ux*(s-.45),y,fz+uz*(s-.45)],[fx+ux*(s+.45),y,fz+uz*(s+.45)],[fx+ux*(s+.45),y+4.2,fz+uz*(s+.45)],[fx+ux*(s-.45),y+4.2,fz+uz*(s-.45)],C.lit,[nx,0,nz],rnd()<.6)}
    }
  }
  // Deep corbels against the towers that carry the deck's edges (stepped Deco brackets).
  const corbel=(x,z,nx,nz,len)=>{for(let j=0;j<5;j++){const pr=6-j*1.1,h=3
    K.B(x+nx*pr/2,PODIUM-2-j*h-h/2,z+nz*pr/2,nx?pr:len-j*.8,h,nz?pr:len-j*.8,j%2?C.stone2:C.stone)}}
  for(const z of[-530,-470,-420])corbel(OSTRANDER_FACE+.1,z,1,0,7)
  for(const x of[236,274,312])corbel(x,EXCHANGE_FACE+.1,0,1,8)
  for(const x of[296,330,352])corbel(x,SOUTH_FACE-.1,0,-1,8)
}

// ── The plaza: setts, bands, ring carriageway, fountain and monument, lamps, trees ──────────
function plaza(K,rnd){
  const {x0,x1,z0,z1}=DECK,[cx,cz]=CENTRE
  // Paving: one dark sett field over the deck, lighter granite bands on a 6 m grid.
  K.Q([x0,Y,z1],[x1,Y,z1],[x1,Y,z0],[x0,Y,z0],C.pave,UP)
  K.Q([286,Y,SOUTH_FACE-.2],[x1,Y,SOUTH_FACE-.2],[x1,Y,z1],[286,Y,z1],C.pave,UP)
  const y1=Y+.02
  for(let x=PLAZA.x0;x<=PLAZA.x1+.1;x+=6.17)K.Q([x-.18,y1,PLAZA.z1],[x+.18,y1,PLAZA.z1],[x+.18,y1,PLAZA.z0],[x-.18,y1,PLAZA.z0],C.band,UP)
  for(let z=PLAZA.z0;z<=PLAZA.z1+.1;z+=6.5)K.Q([PLAZA.x0,y1,z+.18],[PLAZA.x1,y1,z+.18],[PLAZA.x1,y1,z-.18],[PLAZA.x0,y1,z-.18],C.band,UP)
  // The ring carriageway: dark asphalt annulus r 22..30, kerbs, a pale centre line.
  const ring=(r0,r1,y,col,n=48)=>{for(let i=0;i<n;i++){const a=i/n*Math.PI*2,b=(i+1)/n*Math.PI*2
    const P=(r,t)=>[cx+r*Math.cos(t),y,cz+r*Math.sin(t)]
    K.Q(P(r0,a),P(r1,a),P(r1,b),P(r0,b),col,UP)}}
  ring(22,30,Y+.04,C.sett)
  ring(25.9,26.1,Y+.06,0xb8ad92)
  ring(21.6,22.2,Y+.18,C.kerb);ring(30,30.6,Y+.18,C.kerb)
  // kerb faces
  for(const r of[21.6,30.6]){const n=48;for(let i=0;i<n;i++){const a=i/n*Math.PI*2,b=(i+1)/n*Math.PI*2,s=r<25?-1:1
    K.Q([cx+r*Math.cos(a),Y,cz+r*Math.sin(a)],[cx+r*Math.cos(b),Y,cz+r*Math.sin(b)],[cx+r*Math.cos(b),Y+.18,cz+r*Math.sin(b)],[cx+r*Math.cos(a),Y+.18,cz+r*Math.sin(a)],C.kerb,[s*Math.cos((a+b)/2),0,s*Math.sin((a+b)/2)])}}
  // Inner court: a sunburst of ivory and dark setts round the basin.
  for(let i=0;i<32;i++){const a=i/32*Math.PI*2,b=(i+1)/32*Math.PI*2
    const P=(r,t)=>[cx+r*Math.cos(t),Y+.05,cz+r*Math.sin(t)]
    K.Q(P(10.5,a),P(21.6,a),P(21.6,b),P(10.5,b),i%2?C.pave2:C.band,UP)}
  // Fountain: a stepped basin (ivory rim), water (dark mirror), an inner bowl on a pedestal.
  K.lathe('i',cx,cz,[[Y,10.4],[Y+.9,10.4],[Y+.9,9.7],[Y+.3,9.7]],32,C.white2,{})
  K.lathe('s',cx,cz,[[Y+.55,9.7],[Y+.55,0]],32,0x10161c)  // water
  K.lathe('i',cx,cz,[[Y+.5,2.2],[Y+2.6,1.4],[Y+3.1,4.4],[Y+3.6,4.6],[Y+3.6,4.2],[Y+3.25,4.0]],24,C.white)
  K.lathe('s',cx,cz,[[Y+3.45,4.15],[Y+3.45,0]],24,0x1a2329)
  // Monument: a fluted column on a pedestal, a gilt figure holding up a lamp (the "Accord").
  K.V(cx,Y+5.2,cz,3.6,3.4,3.6,C.base);K.V(cx,Y+7.2,cz,4.2,.6,4.2,C.white)
  K.V(cx,Y+3.9,cz,4.4,.8,4.4,C.white)
  K.lathe('i',cx,cz,[[Y+7.5,.78],[Y+19,.68],[Y+20.5,.64]],12,C.white)
  K.V(cx,Y+21,cz,2.6,1,2.6,C.white2)
  // the figure: robed, arm raised with a lamp (bronze, gilt edges)
  K.lathe('s',cx,cz,[[Y+21.5,1.35],[Y+23.6,.95],[Y+25.9,.62],[Y+26.7,.78],[Y+27.6,.42],[Y+28.5,.0]],10,C.bronze2,{cap:true})
  K.lathe('s',cx,cz,[[Y+21.5,1.4],[Y+21.9,1.38]],10,C.gilt)
  K.B(cx+.4,Y+28.6,cz,.24,2.6,.24,C.bronze2);K.B(cx+.4,Y+30.2,cz,.7,.7,.7,C.lamp);K.G(cx+.4,Y+30.2,cz,3,C.warm,.95)
  K.B(cx,Y+5.2,cz-1.82,2.2,1.4,.06,C.gilt)  // dedication plaque
  // basin uplights and spouts
  for(let i=0;i<8;i++){const a=i/8*Math.PI*2;K.G(cx+8.6*Math.cos(a),Y+.9,cz+8.6*Math.sin(a),2.1,0xcfe4ff,.45)}
  K.G(cx,Y+4,cz,4.5,0xdfe9ff,.45)
  // Lamp standards round the ring's outer kerb and the plaza's edges.
  for(let i=0;i<12;i++){const a=(i+.5)/12*Math.PI*2;lampStandard(K,cx+32*Math.cos(a),Y,cz+32*Math.sin(a),{})}
  for(let i=0;i<10;i++){const a=(i+.5)/10*Math.PI*2;lampStandard(K,cx+20.6*Math.cos(a),Y,cz+20.6*Math.sin(a),{globes:1,h:4.2,r:2.6,k:.7})}
  // Avenues of clipped trees in ivory planters along the plaza's east and west edges.
  for(let z=PLAZA.z0+6;z<=PLAZA.z1-4;z+=9){
    planter(K,PLAZA.x0+1.5,Y,z,1,'ball',(z|0)&7);planter(K,PLAZA.x1-1.5,Y,z,1,'ball',((z|0)>>1)&7)}
  // Cypresses at the plaza's four corners, and benches.
  for(const [x,z] of[[PLAZA.x0+1.5,PLAZA.z0-1],[PLAZA.x1-1.5,PLAZA.z0-1],[PLAZA.x0+1.5,PLAZA.z1+2],[PLAZA.x1-1.5,PLAZA.z1+2]])planter(K,x,Y,z,1.15,'cone',3)
  for(let z=PLAZA.z0+10.5;z<=PLAZA.z1-6;z+=18)for(const x of[PLAZA.x0+4.2,PLAZA.x1-4.2]){
    K.B(x,Y+.45,z,.6,.12,2.6,C.bronze);K.B(x,Y+.22,z-1.1,.5,.44,.12,C.dark);K.B(x,Y+.22,z+1.1,.5,.44,.12,C.dark)}
  // A newspaper kiosk and a flower stall on the south-east of the ring.
  const kiosk=(x,z,col)=>{K.lathe('s',x,z,[[Y,1.2],[Y+1.1,1.2]],8,0x2b2a33);K.lathe('s',x,z,[[Y+1.1,1.15],[Y+2,1.15]],8,C.lit,{lit:true})
    K.lathe('s',x,z,[[Y+2,1.9],[Y+2.3,1.9],[Y+3.1,.3]],8,col,{cap:true});K.G(x,Y+1.6,z,2.6,C.warm,.6)}
  kiosk(cx+24,cz+24,C.verd);kiosk(cx-24,cz+25,C.oxblood)
}

// ── The Sterling Reserve (north): portico, pediment, bronze doors, attic and dome ────────────
function reserve(K,rnd){
  const cx=287,zf=-531,zb=EXCHANGE_FACE+.1,x0=251,x1=323
  const top=Y+26,attic=top+4
  // body (ivory), rusticated ground storey, piano nobile windows
  K.V(cx,(Y+top)/2,(zf+zb)/2,x1-x0,top-Y,zf-zb,C.white2)
  K.V(cx,Y+3.4,zf+.25,x1-x0+.5,6.8,.6,C.base)
  for(let y=Y+1.2;y<Y+6.6;y+=1.35)K.V(cx,y,zf+.6,x1-x0+.5,.16,.2,C.shade)
  entablature(K,x0-.5,x1+.5,zb,zf+.6,top-3.4,{col:C.white,shade:C.white2})
  K.V(cx,top+2,(zf+zb)/2-1,x1-x0-2,4,zf-zb-3,C.white2) // attic
  K.V(cx,attic+.25,(zf+zb)/2-1,x1-x0-1.4,.5,zf-zb-2.4,C.white)
  leadRoof(K,x0+.6,x1-.6,zb+1.2,zf-2.2,attic+.5)
  // windows on the wings: tall lit windows with ivory surrounds, pilasters between
  for(const side of[-1,1]){
    for(let k=0;k<4;k++){const x=cx+side*(21+k*4.6)
      K.Q([x-1,Y+9,zf+.03],[x+1,Y+9,zf+.03],[x+1,Y+17,zf+.03],[x-1,Y+17,zf+.03],C.lit,S_,rnd()<.7)
      K.V(x,Y+17.6,zf+.3,2.8,.6,.6,C.white);K.V(x,Y+8.7,zf+.3,2.6,.4,.5,C.white)
      K.V(x+side*2.3,Y+14,zf+.35,1,20,.7,C.white)}
    // side faces (east/west) with windows
    const fx=side<0?x0-.03:x1+.03
    windows(K,[fx,Y,zb],[0,0,1],[side,0,0],zf-zb,[9],{pitch:4.6,w:2,h:8,lit:.6,rnd})
  }
  // The portico: eight columns, steps, pediment.
  const pz=zf+7.2,colH=18,r=1.05,span=8*6.3
  K.V(cx,Y+3.4,(zf+pz)/2+.6,span+5,6.8,pz-zf+1.6,C.base) // podium of the portico
  steps(K,cx,pz+1.4,Y,span+2,9,.755,.6,[0,1],{col:C.white2})
  for(let i=0;i<8;i++){const x=cx+(i-3.5)*6.3
    column(K,x,pz-.8,Y+6.8,colH,r,{col:C.white,base:C.base,cap:C.white})
    column(K,x,zf+2.2,Y+6.8,colH,r*.9,{col:C.white2,base:C.base,cap:C.white2})}
  const eTop=entablature(K,cx-span/2-1.5,cx+span/2+1.5,zf,pz+.6,Y+6.8+colH,{col:C.white,shade:C.white2,gilt:C.gilt})
  pediment(K,cx,eTop,pz+.6,span+3,7.4,pz-zf+.6,[0,1],{col:C.white,tymp:C.shade,roof:C.lead})
  // portico ceiling (coffered) and the inner wall: three bronze doors, lit transoms
  K.Q([cx-span/2-1,Y+6.8+colH-.02,zf],[cx+span/2+1,Y+6.8+colH-.02,zf],[cx+span/2+1,Y+6.8+colH-.02,pz+.6],[cx-span/2-1,Y+6.8+colH-.02,pz+.6],C.shade,DN)
  for(const dx of[-9.4,0,9.4]){const x=cx+dx,s=dx?.85:1
    K.Q([x-2.2*s,Y+6.8,zf+.02],[x+2.2*s,Y+6.8,zf+.02],[x+2.2*s,Y+6.8+9*s,zf+.02],[x-2.2*s,Y+6.8+9*s,zf+.02],C.bronze2,S_)
    K.B(x,Y+6.8+4.5*s,zf+.03,.08,9*s,.05,C.gilt)
    K.Q([x-2.2*s,Y+7+9*s,zf+.02],[x+2.2*s,Y+7+9*s,zf+.02],[x+2.2*s,Y+10+9*s,zf+.02],[x-2.2*s,Y+10+9*s,zf+.02],C.lit,S_,true)
    K.V(x,Y+6.8+9*s+.1,zf+.4,5.4*s,.5,.7,C.white)
    K.G(x,Y+8.5,zf+2.5,3.2,C.warm,.55)}
  // floodlights at the portico's foot light the columns (spill), soft halos low in the rain
  for(let i=0;i<4;i++)K.G(cx+(i-1.5)*13,Y+7.6,pz+3,9,0xffe2b8,.24)
  // Dome on a drum behind the portico, ivory with gilt ribs; a lantern with a lit cupola.
  const dz=-542,dr=11.5,dy=attic+.5
  K.lathe('i',cx,dz,[[dy,dr+1.4],[dy+1,dr+1.4],[dy+1,dr+.6]],24,C.white)
  K.lathe('i',cx,dz,[[dy+1,dr],[dy+8,dr]],24,C.white2)
  for(let i=0;i<24;i++){const a=(i+.5)/24*Math.PI*2,x=cx+(dr+.35)*Math.cos(a),z=dz+(dr+.35)*Math.sin(a)
    K.V(x,dy+4.6,z,.8,7,.8,C.white)
    if(i%2===0)K.Q([cx+(dr+.02)*Math.cos(a-.08),dy+2.6,dz+(dr+.02)*Math.sin(a-.08)],[cx+(dr+.02)*Math.cos(a+.08),dy+2.6,dz+(dr+.02)*Math.sin(a+.08)],
      [cx+(dr+.02)*Math.cos(a+.08),dy+6.6,dz+(dr+.02)*Math.sin(a+.08)],[cx+(dr+.02)*Math.cos(a-.08),dy+6.6,dz+(dr+.02)*Math.sin(a-.08)],C.lit,[Math.cos(a),0,Math.sin(a)],rnd()<.8)}
  K.V(cx,dy+8.4,dz,2*dr+1.6,.8,2*dr+1.6,C.white) // drum cornice (square read is hidden by the dome)
  K.dome('i',cx,dy+8.8,dz,dr,24,8,(j,i)=>i%3===0?C.white:C.white2)
  for(let i=0;i<12;i++){const a=i/12*Math.PI*2
    for(let j=0;j<7;j++){const t0=j/8*Math.PI/2,t1=(j+1)/8*Math.PI/2,R=dr+.12
      const P=(t,s)=>[cx+R*Math.cos(t)*Math.cos(a+s),dy+8.8+R*Math.sin(t),dz+R*Math.cos(t)*Math.sin(a+s)]
      K.Q(P(t0,-.025),P(t0,.025),P(t1,.025),P(t1,-.025),C.gilt,[Math.cos(a)*Math.cos(t0),Math.sin(t0),Math.sin(a)*Math.cos(t0)])}}
  const ly=dy+8.8+dr-.4
  K.lathe('s',cx,dz,[[ly,2.2],[ly+3.2,2.2]],8,C.lit,{lit:true})
  for(let i=0;i<8;i++){const a=i/8*Math.PI*2;K.V(cx+2.35*Math.cos(a),ly+1.6,dz+2.35*Math.sin(a),.4,3.2,.4,C.white)}
  K.lathe('s',cx,dz,[[ly+3.2,2.8],[ly+3.7,2.8],[ly+5.2,.7],[ly+6.8,.1]],8,C.gilt,{cap:true})
  K.G(cx,ly+1.6,dz,4.5,C.warm,.7)
  // Flags flanking the steps (animated in civicLife) on bronze poles.
  for(const s of[-1,1]){const x=cx+s*(span/2+5),z=pz+5
    K.B(x,Y+.6,z,1.4,1.2,1.4,C.base);K.B(x,Y+9,z,.22,18,.22,C.bronze2);K.B(x,Y+18.2,z,.5,.5,.5,C.gilt)
    FLAGS.push([x,Y+17.6,z,6.5,C.oxblood])}
}
export const FLAGS=[]

// ── The Ministry of Accord (east): colonnade, attic, central stepped tower, flags ───────────────
function ministry(K,rnd){
  const xf=330,xb=DECK.x1,z0=-552,z1=-452,cz=(z0+z1)/2,top=Y+24
  K.V((xf+xb)/2,(Y+top)/2,cz,xb-xf,top-Y,z1-z0,C.white2)
  K.V(xf-.3,Y+3,cz,.6,6,z1-z0+.4,C.base)
  for(let y=Y+1.1;y<Y+5.8;y+=1.2)K.V(xf-.65,y,cz,.2,.16,z1-z0+.4,C.shade)
  entablature(K,xf-.4,xb,z0,z1,top-3.2,{col:C.white,shade:C.white2})
  K.V((xf+xb)/2+1,top+1.6,cz,xb-xf-3,3.2,z1-z0-2,C.white2)
  leadRoof(K,xf+1,xb-.5,z0+1,z1-1,top+3.2)
  // windows behind the colonnade (three floors) and a lit ground floor
  windows(K,[xf,Y,z0],[0,0,1],W_,z1-z0,[7.5,12.6,17.4],{pitch:5.5,w:2,h:3.4,lit:.62,rnd,off:-.04})
  // the colonnade: a free-standing screen of columns 4.5 m in front on a terrace with steps
  const xc=xf-4.5
  K.V(xc+1.5,Y+.9,cz,7,1.8,z1-z0,C.base)
  steps(K,xc-2,cz,Y,z1-z0-8,3,.6,.7,[-1,0],{col:C.white2})
  for(let z=z0+3.5;z<=z1-3.4;z+=5.5)column(K,xc,z,Y+1.8,17,.85,{col:C.white,base:C.base,cap:C.white})
  entablature(K,xc-1.6,xf,z0+1,z1-1,Y+18.8,{col:C.white,shade:C.white2,gilt:C.gilt})
  K.Q([xc-1.5,Y+18.78,z0+1],[xf,Y+18.78,z0+1],[xf,Y+18.78,z1-1],[xc-1.5,Y+18.78,z1-1],C.shade,DN)
  // the central pavilion: a stepped tower (Deco classical) with a lit lantern and a flagstaff
  const tz=cz,tx=(xf+xb)/2+1
  const tiers=[[top+6,26,18],[top+16,18,14],[top+25,13,10],[top+33,9,7]]
  let yb=top
  for(const [yt,w,d] of tiers){K.V(tx,(yb+yt)/2,tz,d,yt-yb,w,C.white2);K.V(tx,yt+.25,tz,d+1.2,.5,w+1.2,C.white);yb=yt+.5}
  for(const s of[-1,1])for(let k=0;k<3;k++)K.Q([tx-9.05,top+5+k*2.4,tz+s*3.2-1],[tx-9.05,top+5+k*2.4,tz+s*3.2+1],[tx-9.05,top+6.8+k*2.4,tz+s*3.2+1],[tx-9.05,top+6.8+k*2.4,tz+s*3.2-1],C.litCool,W_,true)
  K.Q([tx-7.05,top+13.5,tz-2.5],[tx-7.05,top+13.5,tz+2.5],[tx-7.05,top+18.5,tz+2.5],[tx-7.05,top+18.5,tz-2.5],C.lit,W_,true)
  K.lathe('s',tx,tz,[[yb,2.2],[yb+3,2.2]],8,C.lit,{lit:true});K.lathe('s',tx,tz,[[yb+3,2.8],[yb+3.4,2.8],[yb+5,.3]],8,C.gilt,{cap:true})
  K.G(tx,yb+1.5,tz,4.5,C.moon,.6)
  K.B(tx,yb+10,tz,.24,10,.24,C.bronze2);FLAGS.push([tx,yb+14.6,tz,7.5,C.navy])
  // a pediment over the central bay of the colonnade
  pediment(K,xc-1.6,Y+18.8+4,cz,22,4.6,6,[-1,0],{col:C.white,tymp:C.shade,roof:C.lead})
  // flags on the colonnade terrace, and floodlights
  for(let z=z0+9;z<=z1-9;z+=16.5){K.B(xc-3.4,Y+.5,z,1,1,1,C.base);K.B(xc-3.4,Y+7.5,z,.18,15,.18,C.bronze2);K.B(xc-3.4,Y+15.1,z,.4,.4,.4,C.gilt)
    FLAGS.push([xc-3.4,Y+14.6,z,4.6,rnd()<.5?C.oxblood:C.navy])}
  for(let z=z0+8;z<z1;z+=16)K.G(xc-2,Y+3,z,8,0xe6ecff,.22)
  // The Ministry's flank toward the Collegium (south face).
  windows(K,[xb,Y,z1+.04],[-1,0,0],S_,xb-xf,[7.5,12.6,17.4],{pitch:5,w:2,h:3.2,lit:.5,rnd})
}

// ── The Collegium (south-east): a quad, the library dome, the clock gate ──────────────────────
function collegium(K,rnd){
  const x0=298,x1=DECK.x1,z0=-446,z1=SOUTH_FACE-.2,h=16
  // ranges: north (gate range), east (library), south (against the tower: a cloister), west (arcade)
  const range=(cx,cz,w,d,hh)=>{K.V(cx,Y+hh/2,cz,w,hh,d,C.white2);K.V(cx,Y+hh+.3,cz,w+1,.6,d+1,C.white)
    K.Q([cx-w/2+.5,Y+hh+.6,cz-d/2+.5],[cx+w/2-.5,Y+hh+.6,cz-d/2+.5],[cx+w/2-.5,Y+hh+3.6,cz],[cx-w/2+.5,Y+hh+3.6,cz],C.lead,[0,1,-1])
    K.Q([cx-w/2+.5,Y+hh+.6,cz+d/2-.5],[cx+w/2-.5,Y+hh+.6,cz+d/2-.5],[cx+w/2-.5,Y+hh+3.6,cz],[cx-w/2+.5,Y+hh+3.6,cz],C.lead,[0,1,1])}
  range((x0+344)/2+4,z0+4,344-x0-8,8,h)            // north range
  range((x0+344)/2+4,z1-4,344-x0-8,8,h-2)          // south range
  // north range: Gothic-classical lit windows on both faces
  windows(K,[x0+8,Y,z0],[1,0,0],N_,344-x0-8,[4,9.5],{pitch:4.2,w:1.6,h:4,lit:.7,rnd,col:0xe2b87e})
  windows(K,[x0+8,Y,z0+8],[1,0,0],S_,344-x0-8,[4,9.5],{pitch:4.2,w:1.6,h:4,lit:.6,rnd,col:0xe2b87e})
  windows(K,[x0+8,Y,z1-8],[1,0,0],N_,344-x0-8,[3.5,8.5],{pitch:4.2,w:1.6,h:3.6,lit:.6,rnd,col:0xe2b87e})
  // The library (east): a drum and dome on a square hall, long lit windows.
  const lx=351,lz=(z0+z1)/2,lw=14,ld=z1-z0
  K.V(lx,Y+10,lz,lw,20,ld,C.white2);entablature(K,lx-lw/2,lx+lw/2,z0,z1,Y+17,{col:C.white,shade:C.white2})
  leadRoof(K,lx-lw/2-.6,lx+lw/2+.6,z0-.6,z1+.6,Y+21)
  for(let k=0;k<6;k++){const z=z0+5+k*(ld-10)/5
    K.Q([lx-lw/2-.03,Y+4,z-1],[lx-lw/2-.03,Y+4,z+1],[lx-lw/2-.03,Y+15,z+1],[lx-lw/2-.03,Y+15,z-1],0xf0c486,W_,true)
    K.V(lx-lw/2-.2,Y+15.4,z,.5,.6,2.8,C.white)}
  K.lathe('i',lx,lz,[[Y+20.4,6.4],[Y+25,6.4]],20,C.white2)
  K.dome('s',lx,Y+25,lz,6.6,20,6,C.verd2,{sheet:true})
  K.dome('s',lx,Y+25.02,lz,6.62,20,6,C.verd,{skip:(i,j)=>i%2===1||j>4,sheet:true})
  K.lathe('s',lx,lz,[[Y+31.3,1.2],[Y+33,1.2]],8,C.lit,{lit:true});K.lathe('s',lx,lz,[[Y+33,1.6],[Y+33.3,1.6],[Y+35,.1]],8,C.gilt,{cap:true})
  K.G(lx,Y+32,lz,3,C.warm,.6)
  // West arcade (the quad's open side to the plaza): piers and round-headed openings.
  for(let z=z0+8;z<=z1-8;z+=5){K.V(x0+1,Y+4.5,z,1.4,9,1.4,C.white);K.V(x0+1,Y+9.4,z,1.8,.8,1.8,C.white)}
  K.V(x0+1,Y+11,(z0+z1)/2,2,2.4,z1-z0-14,C.white2)
  // Quad: lawn, crossing paths, a great tree, lamps.
  const qx0=x0+3,qx1=344,qz0=z0+8,qz1=z1-8,qcx=(qx0+qx1)/2,qcz=(qz0+qz1)/2
  K.Q([qx0,Y+.03,qz1],[qx1,Y+.03,qz1],[qx1,Y+.03,qz0],[qx0,Y+.03,qz0],0x1b2a22,UP)
  K.Q([qcx-1.2,Y+.05,qz1],[qcx+1.2,Y+.05,qz1],[qcx+1.2,Y+.05,qz0],[qcx-1.2,Y+.05,qz0],C.band,UP)
  K.Q([qx0,Y+.05,qcz+1.2],[qx1,Y+.05,qcz+1.2],[qx1,Y+.05,qcz-1.2],[qx0,Y+.05,qcz-1.2],C.band,UP)
  planter(K,qcx+7,Y,qcz-6,1.4,'tier',4);planter(K,qcx-8,Y,qcz+6,1.2,'tier',5)
  for(const [x,z] of[[qcx-6,qcz-4],[qcx+6,qcz+4]])lampStandard(K,x,Y,z,{globes:1,h:3.8,r:2.4,k:.7})
  // The clock gate: a tall tower at the quad's north-west corner, facing the plaza.
  const gx=x0+4,gz=z0+3,gw=9,gt=Y+44
  K.V(gx,(Y+gt)/2,gz,gw,gt-Y,gw,C.white2)
  for(let y=Y+12;y<gt;y+=10)K.V(gx,y,gz,gw+.8,.5,gw+.8,C.white)
  for(const [sx,sz] of[[-1,-1],[1,-1],[-1,1],[1,1]])K.V(gx+sx*(gw/2-.2),(Y+gt)/2,gz+sz*(gw/2-.2),1.5,gt-Y,1.5,C.white)
  for(const [nx,nz] of[[0,-1],[-1,0],[1,0],[0,1]])K.Q([gx+nx*(gw/2+.03)-nz*1.6,Y+23,gz+nz*(gw/2+.03)+nx*1.6],[gx+nx*(gw/2+.03)+nz*1.6,Y+23,gz+nz*(gw/2+.03)-nx*1.6],[gx+nx*(gw/2+.03)+nz*1.6,gt-11,gz+nz*(gw/2+.03)-nx*1.6],[gx+nx*(gw/2+.03)-nz*1.6,gt-11,gz+nz*(gw/2+.03)+nx*1.6],C.shade,[nx,0,nz])
  // gate arch (dark opening) toward the plaza and the south approach
  for(const [n,o] of[[N_,[gx,gz-gw/2-.03]],[W_,[gx-gw/2-.03,gz]]]){
    const ux=n[2]?1:0,uz=n[0]?1:0,P=(u,y)=>[o[0]+ux*u,y,o[1]+uz*u]
    K.Q(P(-2.2,Y),P(2.2,Y),P(2.2,Y+8),P(-2.2,Y+8),C.ink,n)
    K.Q(P(-1,Y+14),P(1,Y+14),P(1,Y+21),P(-1,Y+21),C.lit,n,true)
    // the clock: ivory dial, gilt ring, hands (set at ten to midnight, forever)
    const cy=gt-6.5,R=3.4,cn=[n[0]*1.08,0,n[2]*1.08]
    for(let i=0;i<24;i++){const a=i/24*Math.PI*2,b=(i+1)/24*Math.PI*2
      const D=(r,t)=>{const q=P(r*Math.cos(t),cy+r*Math.sin(t));return[q[0]+cn[0]*.05,q[1],q[2]+cn[2]*.05]}
      K.Q(D(0,a),D(R,a),D(R,b),D(0,b),0xfff0d0,n)
      K.Q(D(R,a),D(R+.45,a),D(R+.45,b),D(R,b),C.gilt,n)}
    const hand=(a,l,w)=>{const D=(r,s)=>{const q=P(r*Math.cos(a)+s*-Math.sin(a),cy+r*Math.sin(a)+s*Math.cos(a));return[q[0]+cn[0]*.1,q[1],q[2]+cn[2]*.1]}
      K.Q(D(-.3,-w),D(l,-w),D(l,w),D(-.3,w),C.ink,n)}
    hand(Math.PI/2,2.9,.09);hand(Math.PI/2+Math.PI/6*2,2.1,.14)
    K.G(o[0]+n[0]*2.2,cy,o[1]+n[2]*2.2,4.2,0xfff1d2,.38)
  }
  // belfry stage and spire
  K.V(gx,gt+3,gz,gw-1.6,6,gw-1.6,C.white)
  for(const [nx,nz] of[[1,0],[-1,0],[0,1],[0,-1]])K.Q([gx+nx*(gw/2-.75)-nz*1.6,gt+1,gz+nz*(gw/2-.75)+nx*1.6],[gx+nx*(gw/2-.75)+nz*1.6,gt+1,gz+nz*(gw/2-.75)-nx*1.6],[gx+nx*(gw/2-.75)+nz*1.6,gt+5,gz+nz*(gw/2-.75)-nx*1.6],[gx+nx*(gw/2-.75)-nz*1.6,gt+5,gz+nz*(gw/2-.75)+nx*1.6],0xe8b46c,[nx,0,nz],true)
  K.lathe('s',gx,gz,[[gt+6,(gw-1.6)*.7],[gt+14,.15]],4,C.lead,{a0:Math.PI/4})
  K.B(gx,gt+15,gz,.15,2.4,.15,C.gilt)
  K.G(gx,gt+3,gz,3.6,C.warm,.55)
}

// ── The Vigil (south-west): the observatory ─────────────────────────────────────────────────
export const VIGIL={x:233,z:-421,base:Y+32,r:10.5}
function vigil(K,rnd){
  const {x,z,base,r}=VIGIL
  // podium hall with an arcade through it (the Lookout bridge's landing passes under)
  const hx0=DECK.x0+.5,hx1=256,hz0=-446,hz1=DECK.z1-.5
  K.V((hx0+hx1)/2,Y+7,(hz0+hz1)/2,hx1-hx0,14,hz1-hz0,C.white2)
  entablature(K,hx0,hx1,hz0,hz1,Y+12.6,{col:C.white,shade:C.white2})
  leadRoof(K,hx0-.6,hx1+.6,hz0-.6,hz1+.6,Y+16.6)
  // rusticated base, pilasters on the west front (the face the guided circuit sees through the slot)
  K.V(hx0-.2,Y+1.4,(hz0+hz1)/2,.5,2.8,hz1-hz0+.4,C.base)
  for(let z=hz0+2;z<=hz1-1;z+=8)K.V(hx0-.3,Y+7.4,z,.7,11.6,1.3,C.white)
  for(let x=hx0+2;x<=hx1-1;x+=8)K.V(x,Y+7.4,hz0-.3,1.3,11.6,.7,C.white)
  // a pedimented west door with bronze leaves and a lit fanlight
  {const z=(hz0+hz1)/2
   K.Q([hx0-.62,Y,z-2],[hx0-.62,Y,z+2],[hx0-.62,Y+6,z+2],[hx0-.62,Y+6,z-2],C.bronze2,W_)
   K.Q([hx0-.62,Y+6.3,z-2],[hx0-.62,Y+6.3,z+2],[hx0-.62,Y+8,z+2],[hx0-.62,Y+8,z-2],C.lit,W_,true)
   for(const s2 of[-1,1])K.V(hx0-.9,Y+4.2,z+s2*2.8,1.2,8.4,1.2,C.white)
   pediment(K,hx0-1.5,Y+8.6,z,7,2.2,1.2,[-1,0],{col:C.white,tymp:C.shade,roof:C.lead})}
  // windows round the hall (west face looks at the guided circuit through the slot)
  windows(K,[hx0,Y,hz1],[0,0,-1],W_,hz1-hz0,[3.2,8.4],{pitch:4,w:1.6,h:3.4,lit:.7,rnd,col:0xdcc08f})
  windows(K,[hx1,Y,hz0],[0,0,1],E_,hz1-hz0,[3.2,8.4],{pitch:4,w:1.6,h:3.4,lit:.6,rnd,col:0xdcc08f})
  windows(K,[hx0,Y,hz0],[1,0,0],N_,hx1-hx0,[3.2,8.4],{pitch:4,w:1.6,h:3.4,lit:.6,rnd,col:0xdcc08f})
  // the tower drum rising from the hall to the dome
  K.lathe('i',x,z,[[Y+15,r+1.2],[base,r+1.2]],20,C.white2)
  K.lathe('i',x,z,[[base,r+2],[base+.8,r+2],[base+.8,r+1.2]],20,C.white)
  // two storeys of tall slit windows between pilasters, a belt course between them
  const mid=(Y+16.5+base)/2
  K.lathe('i',x,z,[[mid-.4,r+1.7],[mid+.4,r+1.7]],20,C.white)
  for(let i=0;i<20;i++){const a=(i+.5)/20*Math.PI*2,R=r+1.22,P=(s,y)=>[x+R*Math.cos(a+s),y,z+R*Math.sin(a+s)]
    const pa=i/20*Math.PI*2;K.V(x+(r+1.45)*Math.cos(pa),(Y+16+base)/2,z+(r+1.45)*Math.sin(pa),.9,base-Y-16,.9,C.white)
    if(i%2)continue
    for(const [y0,y1] of[[Y+17.5,mid-1.4],[mid+1.2,base-1.2]])
      K.Q(P(-.09,y0),P(.09,y0),P(.09,y1),P(-.09,y1),0xc9d2d8,[Math.cos(a),0,Math.sin(a)],rnd()<.55)}
  // observing gallery: a balcony ring with a rail, at the dome's foot
  K.lathe('s',x,z,[[base+.8,r+3.2],[base+1.05,r+3.2]],24,C.bronze)
  K.lathe('s',x,z,[[base+1.05,r+3.15],[base+2.2,r+3.15]],24,0x1a1d22,{})
  // a static solid core inside the turning dome (the dome shell itself is not solid)
  K.B(x,base+4,z,r*1.2,7,r*1.2,C.stone)
  // dome support ring (the dome itself and the telescope are in the anim mesh)
  K.lathe('s',x,z,[[base+.8,r+.3],[base+1.5,r+.3]],24,C.brass)
  // two small domes on the hall's corners
  for(const [sx,sz] of[[hx0+6,hz1-6],[hx1-6,hz0+6]]){
    K.lathe('i',sx,sz,[[Y+14,3.6],[Y+17,3.6]],14,C.white2)
    K.dome('s',sx,Y+17,sz,3.7,14,5,C.verd2,{sheet:true})
    K.Q([sx-.35,Y+17.1,sz+3.75],[sx+.35,Y+17.1,sz+3.75],[sx+.35,Y+20.6,sz+.6],[sx-.35,Y+20.6,sz+.6],0x0c0f14,[0,.6,1])}
  // arcade passage: the Lookout bridge enters at the south, a lit vault through to the plaza
  K.Q([262-4,Y+.04,hz1],[262+4,Y+.04,hz1],[262+4,Y+.04,hz0],[262-4,Y+.04,hz0],C.pave2,UP)
  // inscription band and a lamp over the west door
  K.B(hx0-.1,Y+10.6,(hz0+hz1)/2,.1,1.1,16,C.bronze2)
  K.G(hx0-1.5,Y+6,(hz0+hz1)/2,3.5,C.warm,.55)
  K.G(x,base+12,z,7,0xffe7c4,.28)
}

// ── West range: the stoa in front of the Ostrander, the gallery door into it ──────────────────
function westRange(K,rnd){
  const x0=DECK.x0+.5,xf=240,z0=-552,z1=-450
  K.V((x0+xf)/2-2,Y+9,(z0+z1)/2,xf-x0-4,18,z1-z0,C.white2)
  entablature(K,x0,xf-4,z0,z1,Y+15.4,{col:C.white,shade:C.white2})
  leadRoof(K,x0-.6,xf-3.4,z0-.6,z1+.6,Y+19.4)
  windows(K,[xf-4,Y,z1],[0,0,-1],E_,z1-z0,[4,9.5],{pitch:4.5,w:1.8,h:3.8,lit:.6,rnd})
  // the stoa: a colonnade on the east front
  for(let z=z0+3;z<=z1-3;z+=5)column(K,xf,z,Y+.8,13,.7,{col:C.white,base:C.base,cap:C.white})
  K.V(xf-1.5,Y+.4,(z0+z1)/2,5,.8,z1-z0,C.base)
  entablature(K,xf-1.2,xf+1.2,z0+1,z1-1,Y+13.8,{col:C.white,shade:C.white2})
  K.Q([xf-4,Y+13.78,z0+1],[xf+1,Y+13.78,z0+1],[xf+1,Y+13.78,z1-1],[xf-4,Y+13.78,z1-1],C.shade,DN)
  for(let z=z0+8;z<z1;z+=14)K.G(xf-2.6,Y+11,z,2.8,C.warm,.55)
}

// ── People: promenaders, a cab rank, cabs on the ring; walkers and cabs move on the clock ──────
function folk(K,rnd){
  const F=folkKit(K),{person,car}=F,[cx,cz]=CENTRE,pick=a=>a[rnd()*a.length|0]
  const COATS=[0x14161c,0x1b1d24,0x22252c,0x2a2228,0x16181e,0x26242a],GOWNS=[0x3a1620,0x2b2230,0x45392b,0x1a2a33,0x4a141c],
    UMB=[0x0c0d12,0x1b2738,0x4a141c,0xc9bd9a,0x0c0d12],rim={d:[0,.4,1],k:.55}
  F.still()
  // the cab rank before the Reserve's steps, and their drivers
  const rank=[[cx-13,-509.5],[cx-6.5,-509.5],[cx+6.5,-509.5]]
  for(const [x,z] of rank)car(F.frame(x,Y,z,0),pick([{body:0x121317,trim:0x9aa0a6},{body:0x2e1016,trim:0x9a927c},{body:0x141c2c,trim:0x9aa0a6}]))
  person(cx-9.6,Y,-507.4,{yaw:Math.PI,coat:0x2a2622,cut:'jacket',hat:'cap',ember:true,lean:-.05,rim})
  // on the Reserve's steps: men in black coats, a woman in a pale wrap
  for(let i=0;i<7;i++){const x=cx-16+rnd()*32,z=-518.6-rnd()*3.4,y=Y+Math.max(0,(-518-z))*1.26
    const f=rnd()<.4;person(x,y,z,{yaw:rnd()*6.28,coat:f?pick(GOWNS):pick(COATS),sex:f?'f':'m',hat:f?'cloche':'fedora',cut:f?'dress':'coat',collar:!f,rim})}
  // at the fountain rim, the colonnades and the kiosks
  for(let i=0;i<10;i++){const a=rnd()*6.28,r=11.2+rnd()*.8;const f=rnd()<.45
    person(cx+r*Math.cos(a),Y,cz+r*Math.sin(a),{yaw:Math.atan2(Math.cos(a),Math.sin(a))+(rnd()-.5),coat:f?pick(GOWNS):pick(COATS),sex:f?'f':'m',
      hat:f?'cloche':'fedora',cut:f?'dress':'coat',umb:rnd()<.6?pick(UMB):null,pose:rnd()<.3?'rail':'stand',carry:rnd()<.3?'bag':null,rim})}
  for(let i=0;i<8;i++){const z=-545+i*11+rnd()*4;person(334-6.5-rnd()*2,Y+1.8,z,{yaw:-Math.PI/2+(rnd()-.5),coat:pick(COATS),umb:rnd()<.5?pick(UMB):null,carry:rnd()<.5?'case':'paper',rim})}
  for(let i=0;i<6;i++){const z=-548+i*16+rnd()*6;person(242.5+rnd()*2,Y+.8,z,{yaw:Math.PI/2+(rnd()-.5),coat:pick(COATS),sex:rnd()<.4?'f':'m',hat:rnd()<.4?'cloche':'fedora',umb:rnd()<.4?pick(UMB):null,rim})}
  person(cx+22.6,Y,cz+24.8,{yaw:-.7,coat:0x2c2a26,carry:'paper',rim});person(cx-23,Y,cz+26.4,{yaw:.6,coat:0x3a1620,sex:'f',hat:'cloche',carry:'basket',rim})
  // A doorman at the Vigil's door; a couple at the Lookout bridge's head.
  person(213.2,Y,-421,{yaw:-Math.PI/2,coat:0x33161c,hat:'peaked',band:0xb8893c,umb:0x0c0d12,rim})
  // Promenade: walkers circling the inner court on the clock (two stride poses each).
  const walkers=14
  for(let i=0;i<walkers;i++){const r=14.2+(i%3)*2.1,dir=i%2?1:-1,speed=(1.05+rnd()*.35)*dir/r,ph=rnd()*6.28,f=rnd()<.5
    const o={coat:f?pick(GOWNS):pick(COATS),sex:f?'f':'m',hat:f?'cloche':'fedora',cut:f?'dress':'coat',umb:rnd()<.65?pick(UMB):null,pose:'walk',carry:rnd()<.3?'bag':null,rim}
    for(const v of[1,2]){F.orbit(cx,cz,speed,ph,v);person(cx+r,Y,cz,{...o,yaw:dir>0?Math.PI:0,step:v===1?1:-1})}}
  // Cabs on the ring carriageway (counter-clockwise from above, keep left of the centre line).
  for(let i=0;i<3;i++){const r=27.9,w=6.2/r;F.orbit(cx,cz,w,i*2.1+.4,0)
    car(F.frame(cx+r,Y,cz,Math.PI/2),pick([{body:0x561412,fender:0x0b0c10,taxi:true,glass:0x4a3418},{body:0x141c2c,trim:0x9aa0a6},{body:0x12332b,fender:0x0b0c10,taxi:true,glass:0x4a3418}]))}
  F.still()
}

// ── Moving parts (after collision): one painted anim mesh, one inked folk mesh ─────────────────
// Modes in the anim attribute: 1 lift ride, 2 slewing dome/telescope, 3 flag in the wind, 4 orbit, 5 water jet.
const MOVE=`
attribute vec4 anim,pivot;
uniform float clock;
${windGLSL}
float civRide(float t,float per,float ph,float dw){
 float tt=mod(t+ph,per),run=(per-2.*dw)*.5;
 if(tt<dw)return 0.;
 if(tt<dw+run)return smoothstep(0.,1.,(tt-dw)/run);
 if(tt<2.*dw+run)return 1.;
 return 1.-smoothstep(0.,1.,(tt-2.*dw-run)/run);
}
vec2 civRot(vec2 v,float a){float c=cos(a),s=sin(a);return vec2(c*v.x+s*v.y,-s*v.x+c*v.y);}
void civicMove(inout vec3 p,inout vec3 n){
 float m=anim.x;
 if(m<.5)return;
 if(m<1.5){p.y+=pivot.w*civRide(clock,anim.y,anim.z,anim.w);return;}
 if(m<2.5){float a=anim.z+anim.y*sin(clock*anim.w+anim.z);p.xz=pivot.xz+civRot(p.xz-pivot.xz,a);n.xz=civRot(n.xz,a);return;}
 if(m<3.5){
  vec3 w=windAt(pivot.xyz,clock);float s=length(w.xz);vec2 d=s>1e-4?w.xz/s:wind.xy;
  float L=pivot.w,u=anim.y,v=anim.z;
  float stiff=clamp(s*1.1,.15,1.);
  float wave=sin(u*7.-clock*(4.+4.*s)+anim.w*6.)*(.05+.2*u)*L*.22*stiff;
  vec2 side=vec2(-d.y,d.x);
  p=pivot.xyz+vec3(d.x,0.,d.y)*u*L*(.35+.65*stiff)+vec3(side.x,0.,side.y)*wave-vec3(0.,v*L*.6+u*L*(1.-stiff)*.85,0.);
  n=normalize(vec3(side.x,0.,side.y)+vec3(d.x,0.,d.y)*cos(u*7.-clock*5.)*.4);
  return;}
 if(m<4.5){
  if(anim.w>.5){float st=step(.5,fract(clock*.9+anim.z*1.7));if(abs((anim.w-1.)-st)>.5){p=vec3(0.,-9999.,0.);return;}}
  float a=anim.z+anim.y*clock;p.xz=pivot.xz+civRot(p.xz-pivot.xz,a);n.xz=civRot(n.xz,a);return;}
 if(m<5.5){p.y=pivot.y+(p.y-pivot.y)*(.82+.18*sin(clock*2.3+anim.z));return;}
}
`
const ANCHOR='vec4 pos=modelMatrix*vec4(assetP,1.);'
function moving(u,geo,inked){
  const mat=paint(u,false,'BUILDING')
  if(mat.vertexShader.includes(ANCHOR)){
    if(geo.attributes.finishId)mat.defines.FINISH=1
    mat.vertexShader=MOVE+mat.vertexShader.replace(ANCHOR,
      'vec3 civP=assetP,civN=normal;civicMove(civP,civN);worldN=mat3(modelMatrix)*civN;vec4 pos=modelMatrix*vec4(civP,1.);')
  }
  const mesh=new T.Mesh(geo,mat);mesh.frustumCulled=false
  const g=new T.Group();g.add(mesh)
  if(inked)ink(g)
  return g
}
function geometry(s){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(s.P,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(s.N,3))
  g.setAttribute('paneId',new T.Float32BufferAttribute(s.I,3))
  g.setAttribute('tint',new T.Float32BufferAttribute(s.C,3))
  if(s.F.some(Boolean))g.setAttribute('finishId',new T.Uint8BufferAttribute(s.F,1))
  g.setAttribute('anim',new T.Float32BufferAttribute(s.A,4))
  g.setAttribute('pivot',new T.Float32BufferAttribute(s.V,4))
  g.computeBoundingSphere()
  return g
}
// The facade and roof surveys (details.js, smoke.js) dress the old city's bare walls. The civic
// quarter is drawn whole, so it is veiled from them: hidden just before details() runs and shown
// again here, after them. Collision, the spill bake and the shadow capture already have it.
export function civicVeil(scene){const g=scene.getObjectByName('civic');if(g)g.visible=false}
export function civicLife(scene,u){
  const K=build(),g=scene.getObjectByName('civic');if(g)g.visible=true
  if(!K.animDone){animParts(K);K.animDone=true}
  const a=moving(u,geometry(K.anim),false);a.name='civic-anim';scene.add(a)
  const f=moving(u,geometry(K.folk),true);f.name='civic-folk';scene.add(f)
  return {anim:a,folk:f}
}
// The moving pieces: flags, the Vigil's dome and telescope, the Reserve's lift cages, fountain jets.
function animParts(K){
  const S=K.anim
  flagQuads(K)
  // The Vigil: a slewing dome with its slit open, and the telescope inside pointing out of it.
  const {x,z,base,r}=VIGIL,dy=base+1.5
  const slew=[2,.6,Math.PI-.35,.021] // amplitude, phase, rate: a slow hunt across the southern sky
  S.set(slew,[x,dy,z,0])
  K.lathe('a',x,z,[[dy,r],[dy+1.4,r]],24,C.copper,{lit:SHEET(24)})
  K.dome('a',x,dy+1.4,z,r,24,8,(j,i)=>j>5?C.verd2:C.verd,{skip:(i,j)=>(i===0||i===23)&&j<8,sheet:true})
  // slit shutter edges (gilt) and the dark interior behind the slit
  for(let j=0;j<8;j++){const t0=j/8*Math.PI/2,t1=(j+1)/8*Math.PI/2
    for(const a of[-1/24*Math.PI*2,1/24*Math.PI*2]){const R=r+.08
      const P=(t,s)=>[x+R*Math.cos(t)*Math.cos(a+s),dy+1.4+R*Math.sin(t),z+R*Math.cos(t)*Math.sin(a+s)]
      K.QA(P(t0,-.02),P(t0,.02),P(t1,.02),P(t1,-.02),C.gilt,[Math.cos(a),0,Math.sin(a)])}
    const R=r*.82,a0=-1/24*Math.PI*2,a1=1/24*Math.PI*2
    const P=(t,s)=>[x+R*Math.cos(t)*Math.cos(s),dy+1.4+R*Math.sin(t),z+R*Math.cos(t)*Math.sin(s)]
    K.QA(P(t0,a0),P(t0,a1),P(t1,a1),P(t1,a0),0x090b10,[-1,0,0])}
  // telescope: a long brass tube tilted up out of the slit (+x local), on a fork mount
  const tilt=.62,L=13,rad=.9
  const ax=[Math.cos(tilt),Math.sin(tilt),0],c0=[x-2,dy+5,z]
  const up=[-Math.sin(tilt),Math.cos(tilt),0],side=[0,0,1]
  for(let i=0;i<10;i++){const a=i/10*Math.PI*2,b=(i+1)/10*Math.PI*2,R=(t)=>rad*(t>.8?1.25:1)
    for(const [t0,t1] of[[0,.8],[.8,1]]){
      const P=(t,s)=>[c0[0]+ax[0]*L*t+(up[0]*Math.cos(s)+side[0]*Math.sin(s))*R(t0),c0[1]+ax[1]*L*t+(up[1]*Math.cos(s)+side[1]*Math.sin(s))*R(t0),c0[2]+ax[2]*L*t+(up[2]*Math.cos(s)+side[2]*Math.sin(s))*R(t0)]
      const m=(a+b)/2
      K.QA(P(t0,a),P(t0,b),P(t1,b),P(t1,a),t0>.5?C.gilt:C.brass,[up[0]*Math.cos(m),up[1]*Math.cos(m),Math.sin(m)])}}
  K.qbox('a',[x-2,dy+3,z],[.5,0,0],[0,2.2,0],[0,0,1.6],C.bronze)
  // Lift cages: the Reserve's private lift up the Exchange face to the gondola station.
  for(const [cx,ph] of LIFTS){
    S.set([1,LIFT.period,ph,LIFT.dwell],[cx,LIFT.y0,LIFT.z,LIFT.y1-LIFT.y0])
    const y=LIFT.y0,z0=LIFT.z,w=3.2,d=3,h=3.6
    K.qbox('a',[cx,y+.15,z0],[w/2,0,0],[0,.15,0],[0,0,d/2],C.bronze)
    K.qbox('a',[cx,y+h-.1,z0],[w/2+.1,0,0],[0,.2,0],[0,0,d/2+.1],C.brass)
    for(const [nx,nz] of[[1,0],[-1,0],[0,1]]){const fx=cx+nx*w/2,fz=z0+nz*d/2,ux=nz?1:0,uz=nx?1:0,s=nx?d/2:w/2
      K.QA([fx-ux*s,y+.3,fz-uz*s],[fx+ux*s,y+.3,fz+uz*s],[fx+ux*s,y+h-.2,fz+uz*s],[fx-ux*s,y+h-.2,fz-uz*s],0xe9c88f,[nx,0,nz],true)
      for(const k of[-.5,0,.5])K.qbox('a',[fx+ux*k*s*2*.9,y+h/2,fz+uz*k*s*2*.9],[.05+.02*nx*nx,0,0],[0,h/2,0],[0,0,.05+.02*nz*nz],C.brass)}
    K.qbox('a',[cx,y+h+.6,z0],[.5,0,0],[0,.6,0],[0,0,.5],C.brass)
  }
  // Fountain jets: eight arcs and a central plume, pale, swelling on the clock.
  const [fx,fz]=CENTRE
  for(let i=0;i<8;i++){const a=i/8*Math.PI*2,ph=i*.7
    S.set([5,0,ph,0],[fx,Y+.6,fz,0])
    const P=(t)=>{const r=8.4-t*5.2,y=Y+.6+Math.sin(t*Math.PI)*3.2;return[fx+r*Math.cos(a),y,fz+r*Math.sin(a)]}
    for(let k=0;k<6;k++){const p=P(k/6),q=P((k+1)/6),s=[-Math.sin(a)*.12,0,Math.cos(a)*.12]
      K.QA([p[0]-s[0],p[1],p[2]-s[2]],[p[0]+s[0],p[1],p[2]+s[2]],[q[0]+s[0],q[1],q[2]+s[2]],[q[0]-s[0],q[1],q[2]-s[2]],C.water,[Math.cos(a),1,Math.sin(a)])}}
  S.set([5,0,1.3,0],[fx,Y+3.6,fz,0])
  K.lathe('a',fx,fz,[[Y+3.6,.35],[Y+6.5,.22],[Y+7.4,.05]],6,0xa9cad6)
  S.set([0,0,0,0],[0,0,0,0])
}
// Flags in the wind: quads whose every corner carries its own (u,v) along the fly and hoist.
function flagQuads(K){
  const S=K.anim,nu=6,nv=2
  for(const [x,y,z,L,col] of FLAGS){
    const seed=Math.abs(Math.sin(x*12.9+z*78.2))
    // rest positions (for the brush) laid out east of the pole; the shader places them downwind
    const V=(a,b)=>[x+a/nu*L,y-b/nv*L*.6,z]
    const push=(a,b)=>{S.set([3,a/nu,b/nv,seed],[x,y,z,L])}
    for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){
      const c=(j===0&&i===nu-1)?0xa8854c:col
      // emit the two triangles manually so each vertex gets its own anim
      const corners=[[i,j],[i+1,j],[i+1,j+1],[i,j],[i+1,j+1],[i,j+1]]
      for(const side of[1,-1]){
        const order=side>0?corners:[corners[0],corners[2],corners[1],corners[3],corners[5],corners[4]]
        for(const [a,b] of order){push(a,b);vertex(S,V(a,b),[0,0,side],c)}}
    }
  }
  S.set([0,0,0,0],[0,0,0,0])
}
function vertex(S,p,n,col){
  S.P.push(...p);S.N.push(...n);S.C.push((col>>16&255)/255,(col>>8&255)/255,(col&255)/255);S.I.push(0,0,0);S.F.push(0)
  S.A.push(...S.cur());S.V.push(...S.curPivot())
}
export const LIFT={y0:Y+28,y1:299,z:EXCHANGE_FACE+2.2,period:150,dwell:14}
export const LIFTS=[[302.5,0],[307.5,75]]
