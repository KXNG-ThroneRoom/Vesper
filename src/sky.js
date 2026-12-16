// Vesper — the Upper Reach (sky, 2026-12-15). Where the wealthy live their whole lives above the
// clouds, built onto the setbacks of three of the tall Deco needles east of the terrace
// (src/heights.js): Halcyon (236,-110), Corvin (318,-163) and Solace (332,-60).
// Sparse elegance in ivory, brass and moonlight, the opposite of the warm crowded depths.
//    214  the Orangery: a glass-vaulted winter garden cantilevered off Halcyon's west setback
//    262  the Gilt Gallery: a glazed sky-bridge from Halcyon to Corvin
//    308  the Ivory Loggia: a penthouse colonnade on Halcyon's upper setback
//    350  the Long Walk from Corvin to the Solace Ballroom, lit windows on a cantilevered prow
//    525+ the Mooring Mast on Corvin's crown, a night liner moored to it above the cloud sea
// Deterministic, no IO. World coordinates. Everything solid is anchored to a tower face or a
// setback; the liner hangs from the mast cup. All of it sits 100 m+ above the guided circuit.
// Two entry points: `sky` (the stone batch, BUILDING paint, lit panes) for add(), and `rig`, which
// hangs three things on that group: the ivory work in the calmer ENGINE paint, the swaying liner,
// and a sweeping searchlight. The cloud sea is atmos's; this module has no vapour of its own.
import * as T from 'three'
import {assemble} from './batch.js'

// Tier footprints of a needle, mirrored from heights.js hall(): [lo,hi,width,depth] per tier.
function tiers(width,depth,roof,index){
  const k=index%3===0?[.44,.71,.91]:index%3===1?[.64,.83,.95]:[.33,.57,.82]
  const l=[-360,...k.map(h=>roof*h),roof]
  return [0,1,2,3].map(i=>[l[i],l[i+1],width*[1,.8,.57,.36][i],depth*(1-i*.14)])
}
export const HALCYON={x:236,z:-110,t:tiers(68,60,376,5)}
export const CORVIN={x:318,z:-163,t:tiers(44,49,491,4)}
export const SOLACE={x:332,z:-60,t:tiers(56,46,427,8)}
// Levels of the places (floor heights).
// The mast stands on Corvin's central crown fin (roof+34), above the cloud sea at ~430-480.
const ORANGERY=HALCYON.t[1][1],GALLERY=262,LOGGIA=HALCYON.t[2][1],BALL=SOLACE.t[2][1],CROWN=CORVIN.t[3][1]+34

// The liner's mooring: its nose sits in Corvin's mast cup, heading north-west. Local +x is the hull axis.
const LINER_DIR=[-.62,-.78],LINER_HEAD=Math.atan2(.78,-.62)
const NOSE=[CORVIN.x+LINER_DIR[0]*1.4,CROWN+38+1.6,CORVIN.z+LINER_DIR[1]*1.4]
// The searchlight stands on the south-west corner of the Ostrander penthouse terrace (375 m), in the
// terrace's north sky slot, and sweeps the arc over the city between south and west.
const OSTRANDER={x:194,z:-481,t:tiers(37,63,452,1)}
export const SEARCHLIGHT=[OSTRANDER.x-13.4,OSTRANDER.t[1][1]+3,OSTRANDER.z+25.8]

export function sky(draw){body(draw,'stone')}
// pass: 'stone' everything but the ivory and the liner; 'ivory' the plain ivory work only;
// 'liner' the liner alone, in its own frame (nose at the origin) so it can sway.
function body(draw,pass){
  let section='city'
  let seed=90731
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  // r4-bus: ivory and bone are a warm honed grey near half value (critic #5), lit like stone in
  // the IVORY paint; the gold is aged, not new leaf. Was ivory aba59f, ivory2 bab3ad, bone cac2bb, gold c9a05a.
  const C={ivory:0x857c70,ivory2:0x8d8478,bone:0x968c7f,brass:0x7d5f2c,gold:0xa8854c,ink:0x0b0e17,
    slate:0x1f2333,night:0x151a28,glass:0x5d7380,glassD:0x2a3644,moon:0xe4ecff,champ:0xc8904e,
    leaf:0x1d4234,frond:0x2c5a43,hull:0x111217,hull2:0x17181e,rib:0x8a6a34,lacquer:0x1b1418,wine:0x5a1622}
  const moonHalo=0xcfdcff,champHalo=0xffc27a
  const IV=new Set([C.ivory,C.ivory2,C.bone])
  const take=(col,lit)=>section==='liner'?pass==='liner':pass==='liner'?false:pass==='ivory'?IV.has(col)&&!lit:!(IV.has(col)&&!lit)
  const ch=Math.cos(LINER_HEAD),sh=Math.sin(LINER_HEAD)
  const local=p=>{if(pass!=='liner')return p;const dx=p[0]-NOSE[0],dz=p[2]-NOSE[2];return[dx*ch-dz*sh,p[1]-NOSE[1],dx*sh+dz*ch]}
  const box=(x,y,z,w,h,d,c)=>{if(section==='liner')throw Error('liner parts must be quads');if(take(c,false))draw.box(x,y,z,w,h,d,c)}
  const quad=(a,b,c,d,col,lit)=>{if(take(col,lit))draw.quad(local(a),local(b),local(c),local(d),col,lit)}
  const glow=(x,y,z,r,c,k)=>{if(pass==='ivory'||(section==='liner')!==(pass==='liner'))return;const p=local([x,y,z]);draw.glow(p[0],p[1],p[2],r,c,k)}
  const B=box

  // ── vector kit ─────────────────────────────────────────────────────────────────────────────
  const add=(a,b,s=1)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s]
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
  const len=a=>Math.hypot(...a),unit=a=>{const l=len(a)||1;return[a[0]/l,a[1]/l,a[2]/l]}
  // A quad whose face turns away from `from` (a point inside the solid it skins).
  function face(a,b,c,d,col,lit,from){
    const n=cross(sub(b,a),sub(c,a)),m=[(a[0]+c[0])/2,(a[1]+c[1])/2,(a[2]+c[2])/2]
    if(dot(n,sub(m,from))>=0)quad(a,b,c,d,col,lit);else quad(b,a,d,c,col,lit)
  }
  // An oriented box: centre and three half-axis vectors. Quads, so it may lie at any angle.
  function obox(c,U,V,W,col,lit=false){
    const p=(a,b,e)=>add(add(add(c,U,a),V,b),W,e)
    for(const [A,Bv,Cv] of[[U,V,W],[V,W,U],[W,U,V]])for(const s of[-1,1]){
      const q=(a,b)=>add(add(add(c,A,s),Bv,a),Cv,b)
      face(q(-1,-1),q(1,-1),q(1,1),q(-1,1),col,lit,c)
    }
    void p
  }
  // A beam from p0 to p1, w wide (horizontal) and h tall.
  function beam(p0,p1,w,h,col){
    const d=sub(p1,p0),f=unit(d),l=len(d)
    let s=cross(f,[0,1,0]);if(len(s)<1e-3)s=[1,0,0];s=unit(s)
    const v=cross(s,f)
    obox(add(p0,d,.5),[f[0]*l/2,f[1]*l/2,f[2]*l/2],[v[0]*h/2,v[1]*h/2,v[2]*h/2],[s[0]*w/2,s[1]*w/2,s[2]*w/2],col)
  }
  // A quad on a vertical plane: origin o, horizontal unit tangent t, outward normal n, [u,v] corners.
  function wq(o,t,n,pts,col,lit=false,off=.04){
    const w=pts.map(([u,v])=>[o[0]+t[0]*u+n[0]*off,o[1]+v,o[2]+t[2]*u+n[2]*off])
    face(w[0],w[1],w[2],w[3],col,lit,add(o,n,-1))
  }
  // A tall window with a stepped Deco head, lit or dark, w wide and h tall to the springing.
  function window(o,t,n,w,h,col,lit=true){
    wq(o,t,n,[[-w/2,0],[w/2,0],[w/2,h],[-w/2,h]],col,lit)
    wq(o,t,n,[[-w/2,h],[w/2,h],[w*.22,h+w*.45],[-w*.22,h+w*.45]],col,lit)
    wq(o,t,n,[[-w/2-.18,-.25],[w/2+.18,-.25],[w/2+.18,0],[-w/2-.18,0]],C.gold,false,.08) // sill
  }
  // Ivory column: plinth, shaft, brass necking, capital. Thick enough to be solid to a glider.
  function column(x,y,z,h,r=1.25){
    B(x,y+.25,z,r+.5,.5,r+.5,C.ivory)
    B(x,y+h/2,z,r,h-.9,r,C.bone)
    B(x,y+h-.9,z,r+.12,.16,r+.12,C.brass)
    B(x,y+h-.4,z,r+.6,.8,r+.6,C.ivory2)
  }
  // Evening dress: a gown that flares to the floor, or a tailcoat with white front.
  function guest(x,y,z,gown,col=C.ink){
    if(gown){B(x,y+.45,z,.62,.9,.55,col);B(x,y+1.05,z,.4,.5,.32,col);B(x,y+1.38,z,.26,.18,.22,C.bone)}
    else{B(x,y+.42,z,.3,.84,.22,C.ink);B(x,y+1.08,z,.44,.56,.28,C.ink);B(x,y+1.12,z+.1,.12,.36,.1,C.bone)}
    B(x,y+1.58,z,.17,.22,.17,0x3a2a24)
    if(gown)B(x,y+1.72,z,.2,.08,.2,C.gold);else B(x,y+1.72,z,.22,.06,.22,C.ink)
  }
  // A moon lamp: brass stem, frosted globe, a cool halo.
  function moonLamp(x,y,z,h=3.2,r=2.4,k=.5){
    B(x,y+h/2,z,.12,h,.12,C.brass);B(x,y+h+.2,z,.42,.42,.42,C.moon);B(x,y+h-.05,z,.5,.08,.5,C.gold)
    glow(x,y+h+.2,z,r,moonHalo,k)
  }
  // Stepped Deco corbel under a cantilever, running from the wall (w0) out to the lip (w1) along
  // axis 'x' or 'z', at position u on the other axis. Three steps, deepest at the wall.
  function corbel(axis,u,w0,w1,top,depth,thick=1.4){
    for(let s=0;s<3;s++){
      const out=w0+(w1-w0)*(1-s*.3),h=depth*(.35+s*.32),c=(w0+out)/2,span=Math.abs(out-w0)
      if(axis==='x')B(c,top-h/2-.1,u,span,h,thick,s%2?C.slate:C.ivory)
      else B(u,top-h/2-.1,c,thick,h,span,s%2?C.slate:C.ivory)
    }
  }

  // ── 1. The Orangery (Halcyon west setback, 214) ────────────────────────────────────────────
  {const {x:X,z:Z}=HALCYON,[lo,hi,w1,d1]=HALCYON.t[1],y=hi+.3
    const edge=X-w1/2,x0=edge-4.6,x1=X-HALCYON.t[2][2]/2-1.9,z0=Z-17,z1=Z+17
    // floor slab cantilevered 4.6 m past the cornice, carried on stepped corbels
    B((x0+x1)/2,y-.6,(z0+z1)/2,x1-x0,1.2,z1-z0+1,C.ivory)
    B(x0-.1,y-.55,(z0+z1)/2,.3,.5,z1-z0+1.4,C.brass)
    for(let z=z0+1;z<=z1-1;z+=5.6)corbel('x',z,edge,x0,y-1.2,7)
    // plinth, glass walls on brass mullions, and a barrel vault of glass on brass ribs
    const gx0=x0+.4,gx1=x1-.2,cx=(gx0+gx1)/2,R=(gx1-gx0)/2,wall=4.6,top=y+.8+wall
    B(gx0,y+.4,(z0+z1)/2,.6,.8,z1-z0-1,C.ivory2)
    for(const zz of[z0+.6,z1-.6])B(cx,y+.4,zz,gx1-gx0,.8,.6,C.ivory2)
    const bay=2.4,n=Math.round((z1-z0-1.2)/bay)
    for(let i=0;i<n;i++){const zc=z0+.6+(i+.5)*(z1-z0-1.2)/n
      wq([gx0,y+.8,zc],[0,0,1],[-1,0,0],[[-bay/2+.1,0],[bay/2-.1,0],[bay/2-.1,wall],[-bay/2+.1,wall]],i%3==1?C.glass:0x8a7c56,true,.3) // r4-bus: was 0x7a9a86 (green)
      B(gx0-.1,y+.8+wall/2,zc-bay/2,.22,wall,.22,C.brass)}
    // the vault: eight facets per bay along z, glass between ribs every 2.4 m
    const K=8,arc=k=>{const a=Math.PI*k/K;return[cx-R*Math.cos(a),top+R*.85*Math.sin(a)]}
    for(let k=0;k<K;k++){const [ax,ay]=arc(k),[bx,by]=arc(k+1)
      face([ax,ay,z0+.3],[bx,by,z0+.3],[bx,by,z1-.3],[ax,ay,z1-.3],k==3||k==4?0x9fb8b0:0x6e8a86,k<3,[cx,top,(z0+z1)/2])
      for(let z=z0+.6;z<=z1;z+=bay)beam([ax,ay+.05,z],[bx,by+.05,z],.16,.16,C.gold)}
    // gable fans at each end: glass radiating from a brass hub
    for(const [zz,s] of[[z0+.3,-1],[z1-.3,1]]){
      for(let k=0;k<K;k++){const [ax,ay]=arc(k),[bx,by]=arc(k+1)
        face([cx,top,zz],[ax,ay,zz],[bx,by,zz],[cx,top+.01,zz],0x86a296,true,[cx,top,zz-s])}
      face([gx0,y+.8,zz],[gx1,y+.8,zz],[gx1,top,zz],[gx0,top,zz],0x7a9a86,true,[cx,top-2,zz-s])
      B(cx,top+.2,zz+s*.15,.5,.5,.3,C.gold)}
    B(cx,top+R*.85+.15,(z0+z1)/2,.35,.3,z1-z0,C.gold) // ridge
    // palms and citrus inside, seen through the end glass; lamps green-gold among the leaves
    for(let i=0;i<6;i++){const zc=z0+3+i*5.4+rnd(),xc=cx+(rnd()-.5)*2
      B(xc,y+1.6,zc,.28,3.2,.28,0x3a2a1e)
      for(const [a,b] of[[1.6,.5],[.5,1.6],[1.1,1.1]])B(xc,y+3.3+rnd()*.4,zc,a+rnd(),.5,b+rnd(),i%2?C.leaf:C.frond)
      glow(xc-1.6,y+2.6,zc,3.6,0xd9e6a8,.32)}
    // a terrace rail and two guests at the glass, a lantern at each end of the slab
    for(let z=z0;z<=z1;z+=1.4)B(x0+.2,y+.55,z,.06,1.1,.06,C.brass)
    B(x0+.2,y+1.12,(z0+z1)/2,.1,.08,z1-z0,C.gold)
    guest(x0+1.4,y,Z-4,true,C.wine);guest(x0+1.5,y,Z-3.2,false)
    moonLamp(x0+.6,y,z0+.6,3.6,3,.55);moonLamp(x0+.6,y,z1-.6,3.6,3,.55)
  }

  // ── 2. The Gilt Gallery (Halcyon → Corvin, 262) ──────────────────────────────────────────
  // A glazed sky-bridge on a fish-belly keel. Portals at both ends, lit doors, nobody hurrying.
  const gallery={a:[HALCYON.x+HALCYON.t[2][2]/2,GALLERY,-122],b:[CORVIN.x-CORVIN.t[0][2]/2,GALLERY,-148]}
  function bridge(a,b,W,glazed){
    const d=sub(b,a),L=len(d),f=unit(d),s=unit(cross([0,1,0],f)),up=[0,1,0],mid=add(a,d,.5)
    const at=(u,side,h)=>add(add(add(a,f,u),s,side),up,h)
    // deck and gilt fascia
    obox(add(mid,up,-.5),[f[0]*L/2,0,f[2]*L/2],[0,.5,0],[s[0]*W/2,0,s[2]*W/2],C.slate)
    for(const k of[-1,1])beam(at(0,k*(W/2+.05),-.75),at(L,k*(W/2+.05),-.75),.18,.3,C.gold)
    // fish-belly keel: two shallow ivory arcs under the deck, with brass hangers
    const N=Math.ceil(L/3),sag=Math.min(9,L*.13)
    for(const k of[-1,1])for(let i=0;i<N;i++){
      const u0=L*i/N,u1=L*(i+1)/N,y0=-1-sag*Math.sin(Math.PI*i/N),y1=-1-sag*Math.sin(Math.PI*(i+1)/N)
      beam(at(u0,k*(W/2-.6),y0),at(u1,k*(W/2-.6),y1),1.2,1.3,i%2?C.slate:0x2b3042)
      if(i)beam(at(u0,k*(W/2-.6),-1),at(u0,k*(W/2-.6),y0),.14,.14,C.brass)}
    for(let i=1;i<N;i+=2){const u=L*i/N,y0=-1-sag*Math.sin(Math.PI*i/N)
      beam(at(u,-(W/2-.6),y0),at(u,W/2-.6,y0),.3,.3,C.slate)}
    return {f,s,L,at,d}
  }
  {const W=6.2,{f,s,L,at}=bridge(gallery.a,gallery.b,W,true),H=3.6
    const N=Math.round(L/3.2)
    for(let i=0;i<N;i++){const u0=L*i/N,u1=L*(i+1)/N
      for(const k of[-1,1]){
        // low ivory dado, then glass to the cornice
        face(at(u0,k*W/2,0),at(u1,k*W/2,0),at(u1,k*W/2,.9),at(u0,k*W/2,.9),C.ivory2,false,at((u0+u1)/2,0,.5))
        face(at(u0+.08,k*W/2,.9),at(u1-.08,k*W/2,.9),at(u1-.08,k*W/2,H),at(u0+.08,k*W/2,H),i%4==2?C.glassD:C.glass,(i+k)%3!=0,at((u0+u1)/2,0,2))
        beam(at(u0,k*(W/2+.05),0),at(u0,k*(W/2+.05),H),.22,.22,C.brass)
      }
      // the roof: a shallow glazed pitch over brass ribs
      const r0=at(u0,-W/2-.2,H),r1=at(u1,-W/2-.2,H),c0=at(u0,0,H+1.3),c1=at(u1,0,H+1.3),l0=at(u0,W/2+.2,H),l1=at(u1,W/2+.2,H)
      face(r0,r1,c1,c0,0x55667a,false,at((u0+u1)/2,0,H-1))
      face(c0,c1,l1,l0,0x55667a,false,at((u0+u1)/2,0,H-1))
      beam(r0,c0,.2,.2,C.gold);beam(c0,l0,.2,.2,C.gold)
      if(i%2==1)glow(...at((u0+u1)/2,0,H-.4),2.6,moonHalo,.42)
    }
    beam(at(0,0,H+1.35),at(L,0,H+1.35),.25,.25,C.gold)
    // portals: twin ivory pylons and a stepped lintel against each tower, a lit door between
    for(const [u,o] of[[.2,1],[L-.2,-1]]){
      for(const k of[-1,1])beam(at(u,k*(W/2+.9),-1.2),at(u,k*(W/2+.9),H+3.2),1.4,1.4,C.ivory)
      for(let j=0;j<3;j++)beam(at(u,-(W/2+1.6-j*.9),H+1.8+j*.7),at(u,W/2+1.6-j*.9,H+1.8+j*.7),.9,.7,j==1?C.gold:C.ivory2)
      void o
    }
    // two guests at the glass mid-span, and one walking with a cane
    {const p=at(L*.46,-1.6,0),q=at(L*.5,-1.9,0),r=at(L*.72,1.2,0)
      guest(p[0],p[1],p[2],true,0x24304a);guest(q[0],q[1],q[2],false);guest(r[0],r[1],r[2],false)}
    void f;void s
  }

  // ── 3. The Ivory Loggia (Halcyon upper setback, 308) ───────────────────────────────────────
  {const {x:X,z:Z}=HALCYON,[,hi,w2,d2]=HALCYON.t[2],[,,w3,d3]=HALCYON.t[3],y=hi
    const xo=X-w2/2+1.2,xi=X-w3/2-1.9,zs=Z+d2/2-1.0,zi=Z+d3/2+1.7,H=7.4
    // west colonnade: columns along the ledge lip, a lit salon screen behind, a coffered roof
    for(let z=Z-d3/2+1;z<=Z+d3/2+.2;z+=4.2)column(xo,y,z,H)
    for(let z=Z-d3/2+3.1;z<=Z+d3/2-1;z+=4.2){
      window([xi,y+.6,z],[0,0,1],[-1,0,0],2.2,4.6,C.champ,true)
      B(xi-.3,y+3.6,z-2.1,.5,6.4,.6,C.ivory2)
      B((xo+xi)/2,y+H+.1,z-2.1,xi-xo,.5,.4,C.ivory)}
    B((xo+xi)/2-.2,y+H+.6,Z+1.5,xi-xo+2,.8,d3+6,C.ivory2)
    B(xo-.65,y+H+.3,Z+1.5,.25,.5,d3+6,C.gold)
    B(xi-.4,y+H/2+.6,Z,.4,H,d3,C.night)
    // south return: a shallow arcade across the corner, columns stepping east
    for(let x=xo;x<=X+w3/2+1;x+=4.2)column(x,y,zs,H-1.2)
    B(X-(w2-w3)/4,y+H-.6,zs,w2/2+w3/2,.6,1.8,C.ivory2)
    // brass rail between the columns, lamps hung under the roof, guests at ease
    B(xo-.1,y+1.05,Z+1,.08,.08,d3+4,C.gold)
    for(let z=Z-d3/2+3.1;z<=Z+d3/2;z+=8.4){B((xo+xi)/2,y+H-.6,z,.06,1.2,.06,C.brass)
      B((xo+xi)/2,y+H-1.4,z,.5,.5,.5,C.moon);glow((xo+xi)/2,y+H-1.4,z,2.6,moonHalo,.5)}
    guest(xo+1.6,y,Z-6,true,0x3b2440);guest(xo+1.4,y,Z-5.2,false)
    guest(xo+2.2,y,Z+7,true,C.bone);guest(xo+1.4,y,Z+12,false)
    // an urn of white flowers at each end of the colonnade
    for(const z of[Z-d3/2-.6,Z+d3/2+1.6]){B(xo+1.6,y+.5,z,.9,1,.9,C.ivory2);B(xo+1.6,y+1.25,z,1.2,.5,1.2,0xc9d6c4)}
    void zi
  }

  // ── 4. The Long Walk and the Solace Ballroom (350) ─────────────────────────────────────────
  // An open promenade from Corvin's south face to a ballroom on a cantilevered prow at Solace.
  {const {x:X,z:Z}=SOLACE,[,hi,w2,d2]=SOLACE.t[2],[,,w3,d3]=SOLACE.t[3],y=hi
    const px0=X-11-6,px1=X+11-6,front=Z-d2/2-13,back=Z-d3/2-1.8,lip=front-6,cx=(px0+px1)/2
    // the prow: a slab from the setback out over the void, a deep stepped keel under it
    B(cx,y-.7,(lip+back)/2,px1-px0+2,1.4,back-lip,C.ivory)
    B(cx,y-1.5,lip+.2,px1-px0+2.4,.4,.6,C.gold)
    for(let x=px0;x<=px1+.1;x+=5.5)corbel('z',x,Z-d2/2,lip,y-1.4,14,1.6)
    for(let k=0;k<4;k++)B(cx,y-3-k*3.6,Z-d2/2-2-(3-k)*1.6,px1-px0-k*4,3.4,(3-k)*3.2+1.6,k%2?C.slate:C.ivory2)
    // the ballroom: tall lit windows between ivory pilasters on three sides, a stepped crown
    const H=9.6,T=y+H
    B(cx,y+H/2,(front+back)/2,px1-px0,H,back-front,C.night)
    const bays=5,bw=(px1-px0)/bays
    for(let i=0;i<bays;i++){const x=px0+bw*(i+.5)
      if(i==2){wq([x,y,front],[1,0,0],[0,0,-1],[[-1.5,0],[1.5,0],[1.5,4.2],[-1.5,4.2]],C.champ,true,.08)
        B(x,y+4.9,front-1.6,4.2,.3,3.2,C.gold);B(x,y+4.6,front-3,.1,.8,.1,C.brass)}
      else window([x,y+1.1,front],[1,0,0],[0,0,-1],bw-1.9,5.6,C.champ,true)
      glow(x,y+5,front-.6,3.4,champHalo,.26)}
    for(let i=0;i<=bays;i++)B(px0+bw*i,y+H/2,front-.35,1.3,H,.8,C.ivory2)
    for(const [xx,nx] of[[px0,-1],[px1,1]]){const n=2,dz=(back-front)/n
      for(let j=0;j<n;j++)window([xx,y+1.1,front+dz*(j+.5)],[0,0,1],[nx,0,0],dz-2,5.6,C.champ,true)
      B(xx+nx*.35,y+H/2,front-.35,1.3,H,1.3,C.ivory2)}
    // entablature, attic and a stepped crest over the door: three gilt steps and a moon lamp
    B(cx,T+.4,(front+back)/2-.5,px1-px0+1.6,.8,back-front+1.6,C.ivory)
    B(cx,T+.85,front-.4,px1-px0+1.8,.18,.4,C.gold)
    B(cx,T+1.6,(front+back)/2,px1-px0-2,1.6,back-front-1,C.ivory2)
    for(let j=0;j<3;j++)B(cx,T+2.7+j*1.1,front+.6+j*.5,7-j*2.2,1.1,1.2,j==1?C.gold:C.ivory)
    B(cx,T+6.2,front+1.6,.5,.6,.5,C.moon);glow(cx,T+6.2,front+1.4,3.2,moonHalo,.5)
    // the terrace in front: balustrade along the lip, couples dancing out under the night
    for(let x=px0-1;x<=px1+1;x+=1.2)if(Math.abs(x-cx)>3)B(x,y+.55,lip+.3,.14,1.1,.14,C.ivory2)
    for(const k of[-1,1])B(cx+k*(px1-px0+2.4+6)/4,y+1.15,lip+.3,(px1-px0+2.4-6)/2,.12,.3,C.gold)
    for(const [x,z,g] of[[px0+3,front-3,0x2a3550],[px0+3.5,front-3.4,0],[px1-4,front-2.4,C.wine],[px1-3.4,front-2.9,0],[px0+7,lip+1,C.bone]])
      guest(x,y,z,!!g,g||C.ink)
    moonLamp(px0-.5,y,lip+.8,3.8,3,.55);moonLamp(px1+.5,y,lip+.8,3.8,3,.55)

    // the Long Walk: deck from Corvin's south face to the prow lip, ivory balustrade, lamps
    const a=[cx,y,CORVIN.z+CORVIN.t[1][3]/2],b=[cx,y,lip],W=5.2
    const {L,at}=bridge(a,b,W,false)
    for(let u=1;u<L;u+=1.3)for(const k of[-1,1])beam(at(u,k*(W/2-.15),0),at(u,k*(W/2-.15),1),.14,.14,C.ivory2)
    for(const k of[-1,1])beam(at(0,k*(W/2-.15),1.05),at(L,k*(W/2-.15),1.05),.22,.16,C.gold)
    for(let u=6;u<L-3;u+=9){const k=(Math.round(u/9)%2)*2-1,p=at(u,k*(W/2-.3),0);moonLamp(p[0],p[1],p[2],3.6,2.6,.5)}
    // mid-span belvedere bay: the deck widens, a bench and a brass telescope point west
    {const p=at(L*.5,0,0)
      B(p[0],y-.45,p[2],W+5,.9,6,C.ivory);for(const k of[-1,1])B(p[0]+k*(W/2+2.5),y+.55,p[2],.2,1.1,6,C.ivory2)
      B(p[0]-W/2-1.6,y+.4,p[2],.6,.4,2.4,0x2a2420);B(p[0]+W/2+1.6,y+.9,p[2]-1,.12,1.8,.12,C.brass)
      beam([p[0]+W/2+1.6,y+1.8,p[2]-1],[p[0]+W/2+.6,y+2.2,p[2]-1.8],.22,.22,C.gold)
      guest(p[0]-W/2-1.4,y,p[2]+.6,true,0x24304a);guest(p[0]+1,y,p[2]-8,false)}
    // a portal on Corvin's face, lit door
    for(const k of[-1,1])B(cx+k*(W/2+.8),y+2.6,a[2]-.4,1.4,5.2,.8,C.ivory)
    B(cx,y+5.6,a[2]-.4,W+3,.8,.9,C.ivory2);B(cx,y+6.2,a[2]-.5,W-1,.4,.7,C.gold)
    wq([cx,y,a[2]],[1,0,0],[0,0,-1],[[-1.6,0],[1.6,0],[1.6,4],[-1.6,4]],C.champ,true,.9)
    void w3;void w2
  }

  // ── 6. Penthouse crowns on the other tall needles ─────────────────────────────────────────
  // A glazed penthouse front with a lit window band on the upper tier, a balustraded terrace on
  // the setback, festoons and guests. Low ones (Ostrander 375, Exchange 405) face the terrace and
  // sit under the cloud sea; the Pinnacle's (513) rides above it.
  function penthouse(T,i,faces,warm){
    const [,hi,wl,dl]=T.t[i],[,,wu,du]=T.t[i+1],y=hi,H=6.2
    for(const [nx,nz] of faces){
      const tw=[Math.abs(nz),0,Math.abs(nx)],n=[nx,0,nz],half=nx?du/2:wu/2,span=(nx?du:wu)-4
      const wall=nx?wu/2:du/2,lipD=nx?wl/2:dl/2,o=[T.x+nx*(wall+1.9),y,T.z+nz*(wall+1.9)]
      void half
      // dark glazed front set proud of the facade piers, the window band, a canopy over it
      B(T.x+nx*(wall+.95),y+H/2+.3,T.z+nz*(wall+.95),nx?1.9:span+1,H,nx?span+1:1.9,C.night)
      const N=Math.floor(span/3.4)
      for(let k=0;k<N;k++){const u=-span/2+(k+.5)*span/N
        window([o[0]+tw[0]*u,y+.7,o[2]+tw[2]*u],tw,n,2.3,4.1,warm?C.champ:0xf4e6cc,true)
        B(o[0]+tw[0]*(u+span/N/2),y+H/2+.3,o[2]+tw[2]*(u+span/N/2),nx?.7:.9,H,nx?.9:.7,C.ivory2)}
      B(T.x+nx*(wall+2.6),y+H+.6,T.z+nz*(wall+2.6),nx?3.4:span+2,.6,nx?span+2:3.4,C.ivory)
      B(T.x+nx*(wall+4.25),y+H+.4,T.z+nz*(wall+4.25),nx?.2:span+2,.3,nx?span+2:.2,C.gold)
      // the terrace lip: balustrade, gilt rail, festoons swagging between lamp posts
      const lx=T.x+nx*(lipD-.4),lz=T.z+nz*(lipD-.4)
      for(let u=-span/2;u<=span/2;u+=1.3)B(lx+tw[0]*u,y+.55,lz+tw[2]*u,.14,1.1,.14,C.ivory2)
      B(lx,y+1.15,lz,nx?.3:span+.4,.12,nx?span+.4:.3,C.gold)
      for(let u=-span/2;u<=span/2+.1;u+=span/4){B(lx+tw[0]*u,y+1.9,lz+tw[2]*u,.1,3.8,.1,C.brass)
        B(lx+tw[0]*u,y+3.9,lz+tw[2]*u,.36,.36,.36,C.moon);glow(lx+tw[0]*u,y+3.9,lz+tw[2]*u,2.2,moonHalo,.5)}
      for(let u=-span/2;u<span/2-.1;u+=span/4)for(let j=1;j<8;j++){const f=j/8,uu=u+f*span/4,yy=y+3.7-1.1*Math.sin(Math.PI*f)
        glow(lx+tw[0]*uu,yy,lz+tw[2]*uu,.9,j%2?champHalo:0xffc890,.55)
        B(lx+tw[0]*uu,yy,lz+tw[2]*uu,.16,.2,.16,C.champ)}
      // a broad soft wash of room light on the terrace, legible from far below
      for(let k=0;k<4;k++){const u=-span*.375+k*span/4
        glow(T.x+nx*(wall+3.2)+tw[0]*u,y+3.2,T.z+nz*(wall+3.2)+tw[2]*u,Math.min(7,span*.16),warm?champHalo:0xe8e0d0,.6)}
      for(let g=0;g<3;g++){const u=(rnd()-.5)*span*.8
        guest(lx-nx*1.4+tw[0]*u,y,lz-nz*1.4+tw[2]*u,g%2==0,[C.wine,0x24304a,C.bone][g])}
    }
  }
  const EXCHANGE={x:276,z:-575,t:tiers(107,43,488,4)}
  const PINNACLE={x:384,z:-226,t:tiers(63,58,564,6)}
  penthouse(OSTRANDER,1,[[0,1],[-1,0]],true)
  penthouse(EXCHANGE,1,[[0,1]],true)
  penthouse(PINNACLE,2,[[0,1],[-1,0]],false)

  // ── 5. The Mooring Mast (Corvin crown, 525–563) and the liner moored to it, above the clouds ─
  {const {x:X,z:Z}=CORVIN,y=CROWN,top=y+38
    // a brass lattice tower tapering from 3 m to 1.2 m half-width, rings every 4 m
    const hw=h=>3-1.8*(h-y)/(top-y)
    for(const [sx,sz] of[[1,1],[1,-1],[-1,1],[-1,-1]])beam([X+sx*3,y,Z+sz*3],[X+sx*1.2,top,Z+sz*1.2],1.25,1.25,C.brass)
    for(let h=y+4;h<top;h+=4){const r=hw(h)
      for(const [a,b] of[[[1,1],[1,-1]],[[1,-1],[-1,-1]],[[-1,-1],[-1,1]],[[-1,1],[1,1]]])
        beam([X+a[0]*r,h,Z+a[1]*r],[X+b[0]*r,h,Z+b[1]*r],.16,.16,C.gold)}
    // passenger gallery: an octagon deck with rail, at the height of the liner's gondola door
    const gy=top-7
    for(let k=0;k<8;k++){const a0=k*Math.PI/4,a1=a0+Math.PI/4,r=4.6
      face([X,gy,Z],[X+r*Math.cos(a0),gy,Z+r*Math.sin(a0)],[X+r*Math.cos(a1),gy,Z+r*Math.sin(a1)],[X,gy+.01,Z],C.ivory,false,[X,gy-1,Z])
      beam([X+r*Math.cos(a0),gy+1.1,Z+r*Math.sin(a0)],[X+r*Math.cos(a1),gy+1.1,Z+r*Math.sin(a1)],.1,.1,C.gold)
      B(X+r*Math.cos(a0),gy+.55,Z+r*Math.sin(a0),.1,1.1,.1,C.brass)}
    // the cup: a brass cone and the mooring head; a red beacon over it
    for(let k=0;k<8;k++){const a0=k*Math.PI/4,a1=a0+Math.PI/4
      face([X+1.2*Math.cos(a0),top,Z+1.2*Math.sin(a0)],[X+1.2*Math.cos(a1),top,Z+1.2*Math.sin(a1)],[X+.4*Math.cos(a1),top+2.4,Z+.4*Math.sin(a1)],[X+.4*Math.cos(a0),top+2.4,Z+.4*Math.sin(a0)],C.gold,false,[X,top+1,Z])}
    B(X,top+2.8,Z,.6,.8,.6,0xff5535);glow(X,top+2.8,Z,6,0xff4423,.55)
    moonLamp(X+4,gy,Z+.5,2.6,2.2,.45)
    guest(X-2.6,gy,Z+2,true,C.bone);guest(X-2,gy,Z+2.6,false)

    // searchlight housing on the Ostrander terrace corner: slate plinth, brass drum, a hot lens
    {const [sx,sy,sz]=SEARCHLIGHT
      B(sx,sy-2.2,sz,1.8,1.6,1.8,C.slate);B(sx,sy-1.1,sz,1.4,.6,1.4,C.brass)
      B(sx,sy-.2,sz,.9,1.2,.9,C.brass);B(sx,sy+.45,sz,.7,.12,.7,C.gold)
      glow(sx,sy+.3,sz,2.2,0xffe6bc,.6)}
  }
  // ── 5b. The liner: a dark lacquered hull with fine brass ribs, moored nose-on to the cup ─────
  section='liner'
  {const dir=[LINER_DIR[0],0,LINER_DIR[1]],side=unit(cross([0,1,0],dir)),Lh=66,R0=8.2,nose=NOSE,up=[0,1,0]
    const radius=t=>R0*Math.pow(Math.max(0,1-Math.pow((t-.36)/(t<.36?.36:.64),2)),.5)
    const at=(t,a,dr=0)=>{const r=radius(t)+dr,c=add(nose,dir,Lh*t);return add(add(c,side,r*Math.cos(a)),up,r*Math.sin(a)*.94)}
    const S=40,Q=28,ts=Array.from({length:S+1},(_,i)=>.5-.5*Math.cos(Math.PI*i/S))
    for(let i=0;i<S;i++)for(let j=0;j<Q;j++){
      const a0=2*Math.PI*j/Q,a1=2*Math.PI*(j+1)/Q,c=add(nose,dir,Lh*(ts[i]+ts[i+1])/2)
      if(radius(ts[i])+radius(ts[i+1])<.05)continue
      face(at(ts[i],a0),at(ts[i+1],a0),at(ts[i+1],a1),at(ts[i],a1),j>=17&&j<=24?C.hull2:C.hull,false,c)}
    // fine brass ribs: nine thin girth rings standing just proud of the lacquer
    for(let k=1;k<=9;k++){const t=k/10.5,c=add(nose,dir,Lh*t)
      for(let j=0;j<Q;j++){const a0=2*Math.PI*j/Q,a1=2*Math.PI*(j+1)/Q
        const p=(a,dt)=>add(at(t,a,.05),dir,dt)
        face(p(a0,-.09),p(a0,.09),p(a1,.09),p(a1,-.09),C.rib,false,c)}}
    // a brass nose cone where the hull meets the cup
    for(let j=0;j<Q;j+=2){const a0=2*Math.PI*j/Q,a1=2*Math.PI*(j+2)/Q,t=.035
      face(nose,at(t,a0,.03),at(t,a1,.03),add(nose,dir,.001),C.rib,false,add(nose,dir,2))}
    // cruciform tail fins: lacquered blades with a brass leading edge
    {const t0=.8,c0=add(nose,dir,Lh*t0),c1=add(nose,dir,Lh*.985)
      for(const [vx,vy] of[[0,1],[0,-1],[1,0],[-1,0]]){const o=[side[0]*vx,vy,side[2]*vx],r0=radius(t0),r1=radius(.985)
        const a=add(c0,o,r0*.9),b=add(c1,o,r1),cc=add(add(c1,dir,1.5),o,r1+6.5),d=add(add(c0,dir,4),o,r0+4.5)
        const nrm=unit(cross(o,dir))
        face(a,b,cc,d,C.hull2,false,add(c0,nrm,-1));face(b,a,d,cc,C.hull2,false,add(c0,nrm,1))
        beam(a,d,.14,.14,C.rib)}}
    // the gondola: a lacquered car with brass trim and a row of small warm windows each side
    {const c=add(add(nose,dir,Lh*.4),up,-R0*.94-1.6),Ld=7.5
      obox(c,[dir[0]*Ld,0,dir[2]*Ld],[0,1.3,0],[side[0]*1.7,0,side[2]*1.7],C.lacquer)
      obox(add(c,up,1.32),[dir[0]*(Ld+.2),0,dir[2]*(Ld+.2)],[0,.08,0],[side[0]*1.8,0,side[2]*1.8],C.rib)
      for(const k of[-1,1])for(let i=0;i<10;i++){const u=-6.3+i*1.4,o=add(add(c,dir,u),side,k*1.72)
        wq(add(o,up,-.15),[dir[0],0,dir[2]],[side[0]*k,0,side[2]*k],[[-.42,0],[.42,0],[.42,.62],[-.42,.62]],0xffb05a,false,.02)
        if(i%3==1)glow(...add(add(o,side,k*.6),up,.15),1.5,0xffb870,.35)}
      for(const u of[-4.5,4.5])beam(add(c,dir,u),add(add(c,dir,u),up,2.2),.24,.24,C.rib)
      // engine pods on brass struts
      for(const k of[-1,1]){const e=add(add(add(nose,dir,Lh*.62),side,k*(R0*.92)),up,-R0*.45)
        obox(e,[dir[0]*2.2,0,dir[2]*2.2],[0,.7,0],[side[0]*.7,0,side[2]*.7],C.hull2)
        beam(e,add(e,side,-k*1.6),.16,.16,C.rib)}
      // running lights: red to port, green to starboard, white at the tail
      const port=add(add(c,side,-1.9),dir,Ld-1),star=add(add(c,side,1.9),dir,Ld-1)
      obox(port,[.2,0,0],[0,.2,0],[0,0,.2],0xff2a1a);obox(star,[.2,0,0],[0,.2,0],[0,0,.2],0x2aff66)
      glow(...port,2.4,0xff3a2a,.7);glow(...star,2.4,0x4aff8a,.6)
      glow(...add(nose,dir,Lh+1.4),2.2,0xfff2e0,.55)}
    // two mooring lines from the bow down to the gallery
    {const gy=CROWN+31
      for(const k of[-1,1]){const p=add(add(nose,dir,4),side,k*2.4),q=[CORVIN.x+k*side[0]*3.6,gy+1.1,CORVIN.z+k*side[2]*3.6]
        beam(p,q,.08,.08,C.rib)}}
  }
  section='city'
}

// Hang the moving and differently painted parts on the assembled sky group. Called once, right
// after add(sky) and before collision capture, so the ivory and the liner (at rest) both collide.
export function rig(group,u){
  group.add(assemble(d=>body(d,'ivory'),u,'IVORY')) // r4-bus: was 'ENGINE'; see paint.js IVORY
  const ship=assemble(d=>body(d,'liner'),u,'ENGINE')
  ship.position.set(...NOSE);ship.rotation.y=LINER_HEAD;group.add(ship)
  // A slow sway on the scene clock: the tail swings about the moored nose and bobs a little.
  const sway=()=>{const t=u.clock?.value??0
    ship.rotation.set(0,LINER_HEAD+.03*Math.sin(t*.21)+.012*Math.sin(t*.53),.012*Math.sin(t*.29));ship.updateMatrixWorld(true)}
  ship.children.forEach(m=>{m.frustumCulled=false;m.onBeforeRender=sway})
  group.add(searchlight(u))
  return group
}
// A slow brass searchlight from the Ostrander terrace: an open cone of faint additive light that
// fades along its length and toward its edges. World-bound geometry; it carries no tint, so it is
// not collision. Sweeps the south-west arc over the city, tilted 26 degrees from upright.
function searchlight(u){
  const L=300,g=new T.CylinderGeometry(15,.45,L,20,1,true)
  g.translate(0,L/2,0)
  const mat=new T.ShaderMaterial({uniforms:{},transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    vertexShader:`varying float t;varying vec3 vn,vv;
    void main(){t=position.y/${L}.;vec4 p=modelViewMatrix*vec4(position,1.);vv=-p.xyz;vn=normalMatrix*normal;gl_Position=projectionMatrix*p;}`,
    fragmentShader:`varying float t;varying vec3 vn,vv;
    void main(){float f=abs(dot(normalize(vn),normalize(vv)));
     float a=f*f*pow(1.-t,1.7)*smoothstep(0.,.02,t)*.085;
     gl_FragColor=vec4(vec3(1.,.9,.72),a);}`})
  const beam=new T.Mesh(g,mat),pivot=new T.Group()
  beam.rotation.z=-.45;pivot.add(beam);pivot.position.set(...SEARCHLIGHT)
  beam.frustumCulled=false
  beam.onBeforeRender=()=>{const t=u.clock?.value??0
    pivot.rotation.y=-2.36+.85*Math.sin(t*2*Math.PI/70);pivot.updateMatrixWorld(true)}
  pivot.rotation.y=-2.36
  return pivot
}
export const SKY_LEVELS={ORANGERY,GALLERY,LOGGIA,BALL,CROWN}
