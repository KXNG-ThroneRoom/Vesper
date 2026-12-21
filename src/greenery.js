// Vesper — green (r4-green, 2026-12-16). Living plants on the balconies, terraces and roofs,
// all moving in the city's one wind (src/wind.js). Green tells the vertical class story:
//   above the vapour deck  clipped topiary in Deco planters, cypress, small lit ornamental trees
//                          and a wisteria pergola: neat, symmetrical, expensive
//   the middle             potted olive / fig / bay, ivy on railings, window boxes
//   the depths             tins of geraniums on stair landings, tomato cans, herbs on lit sills,
//                          vines spilling from gutters, one stubborn courtyard tree, a roof allotment
// Sites are found from the geometry: the Upper Reach is laid out from sky.js's tier constants,
// and the depths' and the Hollow's builders are replayed into a recorder here, so every pot
// stands on a real balcony slab, landing, sill or bed (nothing in those modules is edited).
//
// Drawing: leaves are painted billboard clumps, a scalloped silhouette with a rounded normal
// borrowed from the whole canopy, near-black with a warm rim from the nearest window or lamp and
// a cool/ember rim from the sky. Trunks, stems and pergola wisteria share the same mesh.
// Motion is all in the vertex shader from `clock` + the shared wind: trunks bend downwind, crowns
// rock and shiver as a gust front passes, vines and racemes swing, more with height. In gusts a
// few leaves tear loose from the high gardens and the courtyard tree and are carried downwind.
//
// Draw calls: 1 (all foliage, bark and falling leaves) + planters via assemble('ENGINE'):
// 1 instanced boxes + 1 halos (uplights) = 3. Added after collision capture: nothing here is solid.
import * as T from 'three'
import {noise} from './paint.js'
import {seaGLSL} from './clouds.js'
import {windGLSL} from './wind.js'
import {busGLSL} from './bus.js'
import {assemble} from './batch.js'
import {depths} from './depths.js'
import {hollow} from './hollow.js'
import {HALCYON,SOLACE} from './sky.js'

const hex=c=>[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255]
const lcg=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
// Mirrors sky.js / heights.js tier footprints: [lo,hi,width,depth] per tier.
function tiers(width,depth,roof,index){
  const k=index%3===0?[.44,.71,.91]:index%3===1?[.64,.83,.95]:[.33,.57,.82]
  const l=[-360,...k.map(h=>roof*h),roof]
  return [0,1,2,3].map(i=>[l[i],l[i+1],width*[1,.8,.57,.36][i],depth*(1-i*.14)])
}
const PINNACLE={x:384,z:-226,t:tiers(63,58,564,6)}

// Replays a builder ({box,quad,glow}) and keeps what it drew, in order.
function record(build){
  const boxes=[],quads=[]
  build({box:(x,y,z,w,h,d,c)=>boxes.push({x,y,z,w,h,d,c,q:quads.length}),
    quad:(a,b,c,d,col,win)=>quads.push({a,b,c,d,col,win,b0:boxes.length}),glow:()=>{}})
  return {boxes,quads}
}
const near=(a,b,e=.002)=>Math.abs(a-b)<e

// Leaf and bark palette (raw hex, as the rest of the city passes tints).
const LEAF={dark:0x10170f,olive:0x1b1f16,fig:0x121c12,bay:0x0f1a11,box:0x0e1d12,cypress:0x0b140d,ivy:0x0e1a10,
  herb:0x1a2614,tomato:0x142314,wisteria:0x131f14,ornament:0x131d12,geranium:0x15240f}
const FLOWER={geranium:0x9a1c14,pink:0xa8364a,wisteria:0x8c78b8,white:0x9c968a,tomato:0xa0281a,blossom:0xa88486}
const BARK=0x1c1512,STEM=0x1a2016

export function greenery(scene,u){
  // ── geometry buffers ───────────────────────────────────────────────────────────────────────
  const P=[],AN=[],CO=[],NO=[],TI=[],DA=[],LA=[],IX=[]
  let lamp=[0,0,0,0]                      // warm light for whatever is planted next: [x,y,z,strength]
  const rnd=lcg(20261216)
  const R=(a,b)=>a+(b-a)*rnd()
  function vert(p,an,co,n,tint,da){
    P.push(...p);AN.push(...an);CO.push(...co);NO.push(...n);TI.push(...tint);DA.push(...da);LA.push(...lamp)
    return P.length/3-1
  }
  const norm=v=>{const l=Math.hypot(...v)||1;return[v[0]/l,v[1]/l,v[2]/l]}
  // A billboard clump of leaves. root/lev drive the sway; canopy is the centre its normal leans from.
  // style 1 wild, 2 clipped, 3 flowers, 4 a leaf torn loose. hang: 1 swings below root like a pendulum.
  function clump(c,r,canopy,root,lev,col,style=1,k=.012,hang=0){
    let n=norm([c[0]-canopy[0],c[1]-canopy[1],c[2]-canopy[2]]);if(!isFinite(n[0])||Math.hypot(...n)<.5)n=[0,1,0]
    const s=rnd(),t=hex(col),an=[...root,lev],da=[s,style,k,hang]
    const i=vert(c,an,[-1,-1,r],n,t,da);vert(c,an,[1,-1,r],n,t,da);vert(c,an,[1,1,r],n,t,da);vert(c,an,[-1,1,r],n,t,da)
    IX.push(i,i+1,i+2,i,i+2,i+3)
  }
  // A four-sided limb from p0 (radius r0) to p1 (r1); levers measured from root.
  function limb(p0,p1,r0,r1,root,col,k=.012,hang=0){
    const d=norm([p1[0]-p0[0],p1[1]-p0[1],p1[2]-p0[2]])
    let a=Math.abs(d[1])<.9?[0,1,0]:[1,0,0]
    const s=norm([d[1]*a[2]-d[2]*a[1],d[2]*a[0]-d[0]*a[2],d[0]*a[1]-d[1]*a[0]])
    const v=[d[1]*s[2]-d[2]*s[1],d[2]*s[0]-d[0]*s[2],d[0]*s[1]-d[1]*s[0]]
    const lv=p=>hang?Math.max(0,root[1]-p[1]):Math.max(0,p[1]-root[1])
    const t=hex(col),sd=rnd()
    const ring=(p,r)=>[0,1,2,3].map(j=>{const ca=[1,0,-1,0][j],sa=[0,1,0,-1][j];return{p:[p[0]+(s[0]*ca+v[0]*sa)*r,p[1]+(s[1]*ca+v[1]*sa)*r,p[2]+(s[2]*ca+v[2]*sa)*r],n:[s[0]*ca+v[0]*sa,s[1]*ca+v[1]*sa,s[2]*ca+v[2]*sa]}})
    const A=ring(p0,r0),B=ring(p1,r1)
    for(let j=0;j<4;j++){const k2=(j+1)%4,i=P.length/3
      for(const q of[A[j],A[k2],B[k2],B[j]])vert(q.p,[...root,lv(q.p)],[0,0,0],q.n,t,[sd,0,k,hang])
      IX.push(i,i+1,i+2,i,i+2,i+3)}
  }

  // ── planters: a static batch in the calm ENGINE paint, like the sky's ivory work ───────────────
  const boxes=[],glows=[]
  const box=(x,y,z,w,h,d,c)=>boxes.push([x,y,z,w,h,d,c])
  const glow=(x,y,z,r,c,k)=>glows.push([x,y,z,r,c,k])
  const IV=0xaba59f,IV2=0xbab3ad,GILT=0xc9a05a,LACQ=0x141318,SOIL=0x140f0b,TERRA=0x5a2c1c,TERRA2=0x4a2418,
    TIN=0x46474d,RUST=0x5e3220,WOOD=0x35281d,BRASS=0x7d5f2c,LAMPC=0xffd492
  // Deco planter: stepped ivory plinth, the body, a gilt band and soil. Returns the soil level.
  function deco(x,y,z,w,h,ww=w){
    box(x,y+.06,z,w+.14,.12,ww+.14,IV2);box(x,y+h/2+.06,z,w,h-.12,ww,IV)
    box(x,y+h-.12,z,w+.06,.07,ww+.06,GILT);box(x,y+h-.02,z,w-.06,.06,ww-.06,SOIL)
    return y+h
  }
  function lacquer(x,y,z,w,h){box(x,y+h/2,z,w,h,w,LACQ);box(x,y+h-.05,z,w+.05,.06,w+.05,GILT);box(x,y+h-.01,z,w-.08,.04,w-.08,SOIL);return y+h}
  function terra(x,y,z,r,h,col=TERRA){box(x,y+h*.35,z,r*1.5,h*.7,r*1.5,col);box(x,y+h*.82,z,r*1.85,h*.36,r*1.85,col);box(x,y+h+.02,z,r*1.9,.06,r*1.9,TERRA2);box(x,y+h+.01,z,r*1.6,.05,r*1.6,SOIL);return y+h}
  function tin(x,y,z,r=.1,h=.22,col=TIN){box(x,y+h/2,z,r*2,h,r*2,col);box(x,y+h-.01,z,r*1.7,.03,r*1.7,SOIL);return y+h}
  function uplight(x,y,z,k=.5){box(x,y+.06,z,.16,.12,.16,LAMPC);glow(x,y+.35,z,1.5,0xffc98a,k)}

  // ── plant kit ────────────────────────────────────────────────────────────────────────────────
  // Small tree: trunk with a slight lean, a few limbs into a rounded crown of wild clumps.
  function tree(x,y,z,o={}){
    const {h=2.4,crown=.9,squash=.85,trunk=.06,leaf=LEAF.olive,n:n0=14,k=.03,lean=[0,0],cr:cr0=.45,flowers=0,fcol=FLOWER.white,leaves=0}=o,n=Math.round(n0*1.6),cr=cr0*.8
    const root=[x,y,z],top=[x+lean[0]*h,y+h,z+lean[1]*h]
    const base=[x+lean[0]*h*.55,y+h-crown*squash*.9,z+lean[1]*h*.55]
    limb(root,base,trunk,trunk*.75,root,BARK,k)
    const cc=[top[0],top[1]-crown*squash*.15,top[2]]
    for(let i=0;i<3;i++){const a=i*2.1+rnd(),q=[cc[0]+Math.cos(a)*crown*.5,cc[1]-crown*.1,cc[2]+Math.sin(a)*crown*.5]
      limb(base,q,trunk*.6,trunk*.3,root,BARK,k)}
    for(let i=0;i<n;i++){
      // points on a squashed sphere, denser toward the outside, a few inside for body
      const u=rnd()*2-1,a=rnd()*6.283,s=Math.sqrt(1-u*u),f=i<n*.75?.72+.25*rnd():.3*rnd()
      const c=[cc[0]+Math.cos(a)*s*crown*f,cc[1]+u*crown*squash*f,cc[2]+Math.sin(a)*s*crown*f]
      clump(c,crown*cr*(.8+.4*rnd()),cc,root,c[1]-y,leaf,1,k)
    }
    for(let i=0;i<flowers;i++){const u=rnd()*.9+.1,a=rnd()*6.283,s=Math.sqrt(1-u*u)
      const c=[cc[0]+Math.cos(a)*s*crown*.95,cc[1]+u*crown*squash*.95,cc[2]+Math.sin(a)*s*crown*.95]
      clump(c,crown*R(.07,.11),cc,root,c[1]-y,fcol,3,k)}
    for(let i=0;i<leaves;i++)drop(cc,crown*.9)
    return cc
  }
  // Clipped ball on a clean stem (a standard), or a low ball sitting on the soil.
  function ball(x,y,z,r,stem=0,col=LEAF.box,k=.004){
    const root=[x,y,z],c=[x,y+stem+r,z]
    if(stem)limb(root,[x,y+stem+r*.3,z],.035,.03,root,BARK,k)
    const n=Math.max(7,Math.round(r*30))
    for(let i=0;i<n;i++){const u=rnd()*2-1,a=rnd()*6.283,s=Math.sqrt(1-u*u),f=.48+.16*rnd()
      clump([c[0]+Math.cos(a)*s*r*f,c[1]+u*r*f*.92,c[2]+Math.sin(a)*s*r*f],r*.55,c,root,stem+r*(1+u*f),col,2,k)}
    return c
  }
  // A clipped cone or a cypress flame: stacked clumps narrowing to a point.
  function spire(x,y,z,h,r,col=LEAF.cypress,style=2,k=.006,flame=false){
    const root=[x,y,z],levels=Math.max(5,Math.round(h/(flame?.15:.2)))
    limb(root,[x,y+.3,z],.05,.05,root,BARK,k)
    for(let i=0;i<levels;i++){const t=(i+.5)/levels;if(flame&&t>.93)break
      const w=flame?r*Math.min(1,.7+1.2*t)*Math.pow(1-t,.75):r*(1-t*.92)
      const yy=y+.15+h*t,per=w>.22?3:w>.12?2:1
      for(let j=0;j<per;j++){const a=(j/per+rnd()*.3)*6.283,o=per>1?w*.45:0
        clump([x+Math.cos(a)*o,yy+R(-.05,.05),z+Math.sin(a)*o],Math.max(flame?.2:.14,w*(per>1?.62:.85)),[x,yy-h*.06,z],root,yy-y,col,style,k)}
    }
  }
  // A loose pot plant: wild clumps round a centre, optional flowers on top.
  function bush(x,y,z,r,o={}){
    const {n=Math.max(3,Math.round(r*14)),col=LEAF.geranium,flowers=0,fcol=FLOWER.geranium,k=.06,height=r}=o
    const root=[x,y,z],c=[x,y+height*.7,z]
    for(let i=0;i<n;i++){const a=rnd()*6.283,f=.3+.6*rnd(),q=[x+Math.cos(a)*r*f,y+height*(.35+.55*rnd()),z+Math.sin(a)*r*f]
      clump(q,r*(.45+.25*rnd()),c,root,q[1]-y+.15,col,1,k)}
    for(let i=0;i<flowers;i++){const a=rnd()*6.283,f=.6*rnd(),q=[x+Math.cos(a)*r*f,y+height*(.85+.3*rnd()),z+Math.sin(a)*r*f]
      clump(q,r*(.22+.1*rnd()),c,root,q[1]-y+.2,fcol,3,k)}
  }
  // A trailing vine hanging from (x,y,z): a chain of small clumps that swings below its hold.
  function vine(x,y,z,len,out,o={}){
    const {col=LEAF.ivy,r=.2,k=.34,wander=.25,fcol=0,lean=.25}=o
    const root=[x,y,z],n=Math.max(3,Math.round(len/(r*1.25)))
    let px=x,pz=z
    for(let i=0;i<n;i++){const t=i/n,yy=y-len*t-R(0,.12)
      if(i>1&&rnd()<.22)continue
      px+=(rnd()-.5)*wander*r;pz+=(rnd()-.5)*wander*r
      const ox=out[0]*(lean*r+.08*Math.sin(t*3)),oz=out[1]*(lean*r+.08*Math.sin(t*3))
      const rr=r*(1-.45*t)*(.8+.4*rnd())
      clump([px+ox,yy,pz+oz],rr,[x-out[0],yy+.3,z-out[1]],root,y-yy+.05,col,1,k,1)
      if(fcol&&rnd()<.35)clump([px+ox*1.4,yy-.05,pz+oz*1.4],rr*.5,[x-out[0],yy,z-out[1]],root,y-yy+.1,fcol,3,k,1)
    }
  }
  // Ivy along a rail from a to b (at the rail's height), with strands falling over its face.
  function ivy(a,b,out,o={}){
    const {r=.16,drop=.7,every=.55,col=LEAF.ivy}=o
    const L=Math.hypot(b[0]-a[0],b[2]-a[2]),n=Math.max(2,Math.round(L/(r*1.3)))
    for(let i=0;i<=n;i++){const t=i/n,p=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
      if(rnd()<.18)continue
      const q=[p[0]+out[0]*.03,p[1]+R(-.05,.08),p[2]+out[1]*.03]
      clump(q,r*R(.8,1.25),[p[0]-out[0],p[1]-.2,p[2]-out[1]],[p[0],p[1]-1,p[2]],1,col,1,.04)
      if(rnd()<every*.35)vine(p[0]+out[0]*.08,p[1]-.02,p[2]+out[1]*.08,drop*R(.5,1.4),out,{r:r*.85,col,k:.3})
    }
  }
  // Wisteria: leaf along a beam a→b and racemes hanging from it.
  function wisteria(a,b,o={}){
    const {n=10,drops=.7,len=[.6,1.2]}=o
    for(let i=0;i<=n;i++){const t=i/n,p=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
      clump([p[0]+R(-.12,.12),p[1]+R(.02,.18),p[2]+R(-.12,.12)],R(.24,.34),[p[0],p[1]-.6,p[2]],[p[0],p[1]-3,p[2]],3,LEAF.wisteria,1,.016)
      if(rnd()<drops){const L=R(len[0],len[1]),m=Math.round(L/.1)
        for(let j=0;j<m;j++){const q=[p[0]+R(-.05,.05),p[1]-.1-j*.11,p[2]+R(-.05,.05)]
          clump(q,.13*(1-.55*j/m),[p[0],p[1]-.1-j*.11+.4,p[2]],[p[0],p[1]-.05,p[2]],p[1]-q[1],FLOWER.wisteria,3,.3,1)}}
    }
  }
  // Loose leaves that a gust may tear away from a crown (see the vertex shader, style 4).
  const drops=[]
  function drop(c,r){drops.push([c[0]+R(-r,r)*.6,c[1]+R(-.2,.5)*r,c[2]+R(-r,r)*.6])}

  // ══ ABOVE THE VAPOUR: the rich ══════════════════════════════════════════════════════════════
  // The Solace Ballroom terrace (350): a pair of cypress at the door, standards before the end
  // windows, low clipped balls in troughs at the balustrade, two small lit trees at the corners.
  {const X=SOLACE.x,Z=SOLACE.z,d2=SOLACE.t[2][3],y=SOLACE.t[2][1],px0=X-17,px1=X+5,cx=(px0+px1)/2
    const front=Z-d2/2-13,lip=front-6
    lamp=[cx,y+3,front+.2,1.6]
    for(const s of[-1,1]){const x=cx+s*3.05,zz=front-.85,top=deco(x,y,zz,.78,.72);spire(x,top,zz,4.2,.62,LEAF.cypress,1,.013,true)}
    for(const x of[px0+2.2,px1-2.2]){lamp=[x,y+3,front+.3,1.8];const zz=front-.8,top=deco(x,y,zz,.66,.6);ball(x,top,zz,.5,1.05,LEAF.box,.012)}
    for(const [x0,x1] of[[px0+.6,px0+4.8],[px1-4.8,px1-.6]]){const zz=lip+.95,w=x1-x0
      lamp=[(x0+x1)/2,y+4,lip+.8,.9]
      box((x0+x1)/2,y+.25,zz,w,.5,.62,IV);box((x0+x1)/2,y+.46,zz,w+.06,.06,.68,GILT);box((x0+x1)/2,y+.5,zz,w-.08,.04,.5,SOIL)
      for(let i=0;i<4;i++)ball(x0+w*(i+.5)/4,y+.5,zz,.34,0,LEAF.box,.01)}
    for(const x of[px0+.9,px1-.9]){const zz=front-3.4;lamp=[x,y+.3,zz,2.4]
      const top=lacquer(x,y,zz,.9,.55);uplight(x+.32,top,zz-.32,.55)
      tree(x,top,zz,{h:2.4,crown:1.0,squash:.8,leaf:LEAF.ornament,n:16,k:.032,flowers:22,fcol:FLOWER.blossom,leaves:6})}
  }
  // The Pinnacle's west penthouse terrace (513), above the cloud sea: a wisteria pergola on the
  // axis, clipped cones before the piers, two lit ornamental trees at the ends.
  {const T=PINNACLE,[,hi,wl]=T.t[2],[,,wu,du]=T.t[3],y=hi,span=du-4
    const front=T.x-(wu/2+1.9),lipX=T.x-(wl/2-.4),pz0=T.z-5.5,pz1=T.z+5.5
    const xi=front-.75,xo=lipX+1.15,top=y+3
    // pergola: ivory posts, brass beams across, two long rails
    for(let z=pz0;z<=pz1+.01;z+=2.75)for(const x of[xo,xi]){box(x,y+.12,z,.42,.24,.42,IV2);box(x,y+1.5,z,.22,3,.22,IV)
      lamp=[front+.3,y+2.5,z,1.2];vine(x+.13,top-.1,z+.13,R(1.2,2.2),[.7,.7],{col:LEAF.wisteria,r:.15,k:.2,fcol:FLOWER.wisteria})}
    for(const x of[xo,xi])box(x,top+.1,T.z,.18,.2,pz1-pz0+.8,BRASS)
    for(let z=pz0;z<=pz1+.01;z+=1.375){box((xo+xi)/2,top+.26,z,xi-xo+.9,.12,.12,IV2)
      lamp=[front+.3,y+2.4,z,1.3];wisteria([xo-.35,top+.3,z],[xi+.35,top+.3,z],{n:9,drops:.9})
      wisteria([xo-.2,top+.35,z+.69],[xi+.2,top+.35,z+.69],{n:9,drops:.6,len:[.4,.9]})}
    for(let k=0;k<8;k++){const z=T.z-span/2+(k+1)*span/8;if(Math.abs(z-T.z)<7)continue
      lamp=[front+.2,y+2.5,z,1.6];const x=front-.6,t=deco(x,y,z,.6,.55);spire(x,t,z,1.9,.42,LEAF.box,2,.012)}
    for(const z of[T.z-span/2+.6,T.z+span/2-.6]){const x=front-1.2;lamp=[x,y+.3,z,2.4]
      const t=lacquer(x,y,z,.95,.6);uplight(x+.34,t,z,.6)
      tree(x,t,z,{h:2.6,crown:.95,squash:.78,leaf:LEAF.ornament,n:18,k:.034,flowers:24,fcol:FLOWER.white,leaves:8})}
  }
  // The Ivory Loggia (308): a standard before each pier of the salon screen, and a pair of
  // cypress flanking the colonnade's north end.
  {const X=HALCYON.x,Z=HALCYON.z,[,hi,w2]=HALCYON.t[2],[,,w3,d3]=HALCYON.t[3],y=hi
    const xo=X-w2/2+1.2,xi=X-w3/2-1.9
    for(let z=Z-d3/2+1+4.2;z<=Z+d3/2-3;z+=4.2){const x=xi-.95;lamp=[xi-.1,y+2.6,z+2.1,1.4]
      const t=deco(x,y,z,.8,.72);ball(x,t,z,.58,1.2,LEAF.box,.011)}
    for(const x of[xo+.9,xi-.6]){const z=Z-d3/2-2.2;lamp=[x,y+3,z+2,1];const t=deco(x,y,z,.7,.66);spire(x,t,z,4.4,.6,LEAF.cypress,1,.013,true)}
  }

  // ══ THE MIDDLE: potted trees, ivy, window boxes ══════════════════════════════════════════════
  // The Crescent's two balconies over the avenue (life.js bay()): an olive beside the couple, and a
  // window box of ivy and geranium under the smoker's window.
  {const F=(x,y,z,yaw)=>{const c=Math.cos(yaw),n=Math.sin(yaw);return(lx,ly,lz)=>[x+lx*c+lz*n,y+ly,z-lx*n+lz*c]}
    let f=F(158.15,24.6,-201.28,Math.atan2(-1,0))
    lamp=[...f(0,1.4,.3),1.6]
    let p=f(-1.32,.08,.5),t=terra(p[0],p[1],p[2],.2,.42)
    tree(p[0],t,p[2],{h:1.55,crown:.55,squash:.8,leaf:LEAF.olive,n:11,k:.04,trunk:.035,lean:[-.05,.04],cr:.5})
    p=f(1.38,.08,.62);t=terra(p[0],p[1],p[2],.13,.26,0x3a4a44);bush(p[0],t,p[2],.2,{flowers:3})
    f=F(123.11,25.3,-196,Math.atan2(1,0))
    lamp=[...f(0,1.3,.3),1.6]
    p=f(-.85,.62,.42);box(p[0],p[1],p[2],.22,.2,.72,WOOD)
    for(let i=0;i<3;i++){const q=f(-1.1+i*.25,.72,.42);bush(q[0],q[1],q[2],.16,{flowers:i==1?2:1,n:3})}
    ivy(f(-1.25,.72,.5),f(-.5,.72,.5),[1,0],{r:.12,drop:.9,every:1.4})
    p=f(.95,.08,.36);t=terra(p[0],p[1],p[2],.14,.32);tree(p[0],t,p[2],{h:.9,crown:.32,leaf:LEAF.bay,n:8,k:.05,trunk:.02,cr:.55})
  }
  // The Hollow's lodgings (hollow.js): ivy on the aged rails, a bay or a fig in a pot on some.
  {const {boxes:hb}=record(hollow)
    hb.forEach((b,i)=>{
      if(b.c!==0x22252c||!near(b.h,.16))return
      const xFace=near(b.w,.9),rail=hb[i+1];if(!rail)return
      const out=xFace?[Math.sign(b.x-174),0]:[0,Math.sign(b.z+262)]
      const L=xFace?b.d:b.w,ry=b.y+.08,tan=xFace?[0,1]:[1,0]
      const at=(s,o)=>[b.x+tan[0]*s+out[0]*o,ry,b.z+tan[1]*s+out[1]*o]
      lamp=[...at(0,-.6).map((v,j)=>j==1?v+1.3:v),1.4]
      const pick=rnd()
      if(pick<.62)ivy(at(-L/2+.1,.42).map((v,j)=>j==1?v+.52:v),at(L/2-.1,.42).map((v,j)=>j==1?v+.52:v),out,{r:.13,drop:.8,every:.9})
      if(pick>.4){const s=(rnd()<.5?-1:1)*(L/2-.3),p=at(s,0),t=terra(p[0],p[1],p[2],.16,.34,rnd()<.5?TERRA:0x3d4a44)
        if(rnd()<.5)tree(p[0],t,p[2],{h:1.25,crown:.42,leaf:LEAF.fig,n:9,k:.04,trunk:.03,cr:.55})
        else tree(p[0],t,p[2],{h:1.4,crown:.36,squash:1.2,leaf:LEAF.bay,n:9,k:.04,trunk:.028,cr:.5})}
      else if(pick<.2){const p=at(L/2-.25,.1);tin(p[0],p[1],p[2],.12,.26);bush(p[0],p[1]+.26,p[2],.18,{flowers:2})}
    })
  }

  // ══ THE DEPTHS: scrappy, improvised, beloved ═══════════════════════════════════════════════
  const {boxes:db,quads:dq}=record(depths)
  const G=-325
  // Tenement balconies: the green box in a pot becomes a real plant; others get a row of tins.
  db.forEach((b,i)=>{
    if(b.c===0x24382a&&near(b.w,.5)&&near(b.h,.45)){lamp=[b.x,b.y+1.2,b.z,1.1]
      bush(b.x,b.y-.2,b.z,.34,{col:LEAF.geranium,flowers:rnd()<.6?4:0,fcol:rnd()<.5?FLOWER.geranium:FLOWER.pink,n:7})}
    if(b.c===0x23252c&&near(b.h,.1)&&(near(b.w,1)||near(b.d,1))){
      const rail=db[i+1],xFace=near(b.w,1),out=xFace?[Math.sign(rail.x-b.x),0]:[0,Math.sign(rail.z-b.z)]
      const hasPot=db.slice(i+1,i+8).some(o=>o.c===0x3a2a22),L=(xFace?b.d:b.w)
      if(hasPot||rnd()<.3)return
      if(near(b.x,-90.5625,.01)&&near(b.z,-160.5,.01))return // this slab sits 15 cm under a neighbour's roof: tins would sink
      const tan=xFace?[0,1]:[1,0],y=b.y+.05;lamp=[b.x-out[0]*.4,y+1.2,b.z-out[1]*.4,1.2]
      for(let j=0;j<3;j++){const s=(j-1)*L*.26+R(-.06,.06),x=b.x+tan[0]*s+out[0]*.3,z=b.z+tan[1]*s+out[1]*.3
        const t=tin(x,y,z,R(.08,.11),R(.16,.24),rnd()<.5?TIN:RUST)
        bush(x,t,z,.15,{flowers:rnd()<.7?2:0,n:3,fcol:rnd()<.7?FLOWER.geranium:FLOWER.pink})}
    }
  })
  // Patience Stair's landings: the landing's rail is a solid iron plate, so the tins are wired to
  // its outer face where the lane can see them, geraniums spilling over; a tomato can on the floor
  // grows tall enough to look over the plate.
  {let k=0
    db.forEach(b=>{if(b.c!==0x2a2622||!near(b.w,1.75)||!near(b.h,.2)||!near(b.d,1.9))return
      const n=k++;if(n===6||n===15||n===22||n%3===0&&n%2===1)return
      const y=b.y+.1,zp=b.z-.92-.03;lamp=[b.x,y+1.6,b.z+.9,1.1]
      const m=2+(n*7%3)
      for(let j=0;j<m;j++){const x=b.x-.62+j*1.24/(m-1||1)*(m>1?1:0)+R(-.05,.05),r=R(.09,.12),z=zp-r-.01
        box(x,y+1.02,zp-.01,.03,.08,.03,RUST) // the wire hook over the plate
        const t=tin(x,y+.74+R(-.05,.03),z,r,R(.2,.26),rnd()<.55?RUST:TIN)
        lamp=[b.x,y+1.9,b.z+.6,.45]
        bush(x,t,z-.02,R(.17,.23),{flowers:rnd()<.8?3:1,n:4,fcol:rnd()<.75?FLOWER.geranium:FLOWER.pink})
        if(rnd()<.6)vine(x,t,z-.08,R(.3,.6),[0,-1],{col:LEAF.geranium,r:.11,k:.35})}
      if(n%4===1){const x=b.x+.45,z=b.z-.55,t=tin(x,y,z,.15,.32,RUST)
        limb([x,t,z],[x+.02,t+1.1,z],.012,.01,[x,t,z],WOOD,.002)
        for(let j=0;j<8;j++){const q=[x+R(-.15,.15),t+.2+j*.13,z+R(-.13,.13)];clump(q,R(.11,.16),[x,q[1],z],[x,t,z],q[1]-t,LEAF.tomato,1,.06)}
        for(let j=0;j<4;j++)clump([x+R(-.12,.12),t+R(.5,1.05),z+R(-.1,.1)],.06,[x,t+.7,z],[x,t,z],.9,FLOWER.tomato,3,.06)}
    })
  }
  // Herbs on the sills of lit rooms: a tin trough and a few tufts, under the warm window.
  {let lastLit=null,count=0
    db.forEach((b,i)=>{
      const q=dq[b.q-1]
      if(b.c!==0x14151a||!near(b.h,.09)||!(near(b.w,.22)||near(b.d,.22))||!q||q.win!==true)return
      if(rnd()>.13||count>26)return
      const e=[q.b[0]-q.a[0],q.b[1]-q.a[1],q.b[2]-q.a[2]],f=[q.d[0]-q.a[0],q.d[1]-q.a[1],q.d[2]-q.a[2]]
      void e;void f
      const xFace=near(b.w,.22),tan=xFace?[0,1]:[1,0],L=(xFace?b.d:b.w)-.3,y=b.y+.045
      const wc=[(q.a[0]+q.c[0])/2,(q.a[1]+q.c[1])/2,(q.a[2]+q.c[2])/2]
      // the sill stands .1 m proud of the wall, the pane .05: that says which way is out
      const n=xFace?[Math.sign(b.x-wc[0]),0,0]:[0,0,Math.sign(b.z-wc[2])]
      lamp=[wc[0]+n[0]*.4,wc[1],wc[2]+n[2]*.4,1.6]
      const x0=b.x+n[0]*.04,z0=b.z+n[2]*.04
      box(x0,y+.07,z0,xFace?.14:L*.8,.14,xFace?L*.8:.14,rnd()<.5?TIN:TERRA)
      const m=Math.max(2,Math.round(L*4))
      for(let j=0;j<m;j++){const s=(j/(m-1)-.5)*L*.7,x=x0+tan[0]*s,z=z0+tan[1]*s
        bush(x,y+.13,z,R(.08,.12),{col:LEAF.herb,n:3,k:.05,height:R(.1,.2)})}
      count++;lastLit=b;void i
    });void lastLit
  }
  // The roof allotment on the tenement over Washing Lane: beds of greens, two tomato canes.
  db.forEach(b=>{if((b.c!==0x24382a&&b.c!==0x2d4030)||!near(b.h,.4)||b.w<.9)return
    const y=b.y+.2;lamp=[b.x+3,y+2.6,b.z+4,1]
    for(let i=0;i<3;i++)for(let j=0;j<4;j++){const x=b.x+(i-1)*b.w*.3,z=b.z+(j-1.5)*b.d*.23
      bush(x,y,z,R(.14,.2),{col:rnd()<.5?LEAF.herb:LEAF.tomato,n:3,k:.04,height:R(.12,.25)})}
    const x=b.x+b.w*.35,z=b.z+b.d*.4
    limb([x,y,z],[x,y+1.1,z],.014,.012,[x,y,z],WOOD,.002)
    for(let j=0;j<7;j++){const q=[x+R(-.15,.15),y+.12+j*.14,z+R(-.13,.13)];clump(q,R(.11,.16),[x,q[1],z],[x,y,z],q[1]-y,LEAF.tomato,1,.04)}
    for(let j=0;j<3;j++)clump([x+R(-.12,.12),y+R(.3,.85),z+R(-.1,.1)],.06,[x,y+.5,z],[x,y,z],.6,FLOWER.tomato,3,.04)
  })
  // Vines spilling down from the gutters over Washing Lane and the Cut.
  for(const [x,y,z,len,out] of[
    [-94.7,G+32.1,-150.8,5.6,[-1,0]],[-94.7,G+32.1,-145.2,3.8,[-1,0]],
    [-107.8,G+31.1,-138.6,4.6,[1,0]],[-107.8,G+31.1,-142.3,2.8,[1,0]],[-107.8,G+25.1,-160.4,6.2,[1,0]],
    [-70.4,G+22.1,-144.6,4.4,[-1,0]],[-84.2,G+23.1,-161.2,3.6,[0,1]]]){
    lamp=[x+out[0]*2,y-len*.5,z+out[1]*2,.28]
    for(let s=0;s<3;s++)vine(x+(out[1]?R(-.5,.5):0),y,z+(out[0]?(s-1)*.42:0),len*R(.45,1),out,{r:.2,k:.3,wander:.5,lean:.3})
    for(let s=0;s<4;s++)clump([x+out[0]*.15+(out[1]?R(-.7,.7):0),y+R(-.05,.15),z+out[1]*.15+(out[0]?R(-.7,.7):0)],R(.22,.3),[x-out[0],y,z-out[1]],[x,y-1,z],1,LEAF.ivy,1,.02)
  }
  // One stubborn tree in Lift Court, growing out of a crack between the paving and the house wall,
  // leaning out toward the lamp; a crate bench under it.
  {const x=-68.4,z=-172.6,y=G+.14;lamp=[-74.6,G+4.3,-168.6,2.4]
    const root=[x,y,z],k=.03
    limb(root,[x-.25,y+2.2,z+.1],.14,.11,root,BARK,k)
    limb([x-.25,y+2.2,z+.1],[x-.9,y+3.9,z+.45],.11,.08,root,BARK,k)
    limb([x-.9,y+3.9,z+.45],[x-1.2,y+5.4,z+.2],.08,.05,root,BARK,k)
    limb([x-.9,y+3.9,z+.45],[x+.3,y+5,z+.9],.06,.035,root,BARK,k)
    limb([x-.25,y+2.2,z+.1],[x+.5,y+3.4,z-.6],.06,.035,root,BARK,k)
    for(const [cx,cy,cz,r,n] of[[-1.2,5.6,.2,1.3,14],[.3,5.1,.9,1,10],[.55,3.7,-.7,.8,8],[-.6,6.3,.4,.9,8]]){
      const C=[x+cx,y+cy,z+cz]
      for(let i=0;i<n;i++){const u=rnd()*2-1,a=rnd()*6.283,s=Math.sqrt(1-u*u),f=.4+.55*rnd()
        const q=[C[0]+Math.cos(a)*s*r*f,C[1]+u*r*.7*f,C[2]+Math.sin(a)*s*r*f]
        clump(q,r*R(.4,.6),C,root,q[1]-y,LEAF.dark,1,k)}
      for(let i=0;i<3;i++)drop(C,r)}
    box(x-.4,G+.4,z+1.1,.9,.5,.5,WOOD)
  }

  // ── falling leaves: a few per garden, torn away only when a gust front passes ────────────────
  for(const c of drops)for(let i=0;i<4;i++){const r=R(.06,.09)
    clump(c,r,[c[0],c[1]-1,c[2]],c,0,rnd()<.5?LEAF.ornament:0x3a2a18,4,0)}

  // ── the mesh ─────────────────────────────────────────────────────────────────────────────────
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(P,3))
  g.setAttribute('anchor',new T.Float32BufferAttribute(AN,4))
  g.setAttribute('corner',new T.Float32BufferAttribute(CO,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(NO,3))
  g.setAttribute('leaf',new T.Float32BufferAttribute(TI,3))
  g.setAttribute('data',new T.Float32BufferAttribute(DA,4))
  g.setAttribute('lamp',new T.Float32BufferAttribute(LA,4))
  g.setIndex(IX)
  const mesh=new T.Mesh(g,foliage(u))
  mesh.frustumCulled=false;mesh.name='greenery'
  const group=new T.Group();group.name='greenery'
  group.add(mesh)
  group.add(assemble(({box:b,glow:gl})=>{boxes.forEach(a=>b(...a));glows.forEach(a=>gl(...a))},u,'ENGINE'))
  scene.add(group)
  group.userData.stats={clumps:CO.length/12,vertices:P.length/3,planters:boxes.length,lights:glows.length,leaves:drops.length*4}
  return group
}

// ── the painted foliage material ─────────────────────────────────────────────────────────────────
export function foliage(u){
  return new T.ShaderMaterial({uniforms:u,side:T.DoubleSide,
  vertexShader:windGLSL+`
  uniform float clock;
  attribute vec4 anchor,data,lamp;
  attribute vec3 corner,leaf;
  varying vec3 world,vN,vTint,vCentre;
  varying vec2 vQ;
  varying vec4 vData,vLamp;
  varying float vGust,vBill;
  void main(){
   vec3 p=position;float r=corner.z;
   vec3 dir=vec3(wind.x,0.,wind.y),side=vec3(-wind.y,0.,wind.x);
   vec3 root=anchor.xyz;float lev=anchor.w,k=data.z;
   float g=windGust(root,clock);
   if(data.y>3.5){
    // a leaf torn loose: born only inside a gust front, carried downwind, falling and turning
    float P=12.,t=fract(clock/P+fract(data.x*7.13))*P,born=clock-t;
    float gs=windGust(root,born),sp=length(windAt(root,born));
    float vis=smoothstep(.62,.8,gs)*smoothstep(0.,.3,t)*(1.-smoothstep(P-3.5,P,t));
    p=root+dir*t*(1.4+2.8*sp)+side*sin(t*1.3+data.x*20.)*(.6+.1*t)
      +vec3(0.,-.42*t+.22*sin(t*2.9+data.x*9.),0.);
    r*=vis*(.75+.25*sin(t*4.1+data.x*30.));
   }else{
    vec3 w=windAt(root,clock);float sp=length(w);
    // big things slow, small things quicker; the gust front adds lean as it passes
    float f=1.7/sqrt(1.+lev*.7);
    float s=sin(clock*f+data.x*6.283)*(.35+.65*g)+.25*sin(clock*f*2.6+data.x*17.);
    float s2=sin(clock*f*.83+data.x*11.)*(.3+.7*g);
    vec3 d;
    if(data.w>.5){
     float a=k*sp*(.5+.4*s+.45*g);
     d=dir*lev*sin(a)+side*lev*k*sp*.4*s2;d.y+=lev*(1.-cos(a));
    }else{
     float bend=k*lev*lev*sp*(.5+.65*g+.45*s);
     d=dir*bend+side*k*lev*lev*sp*.3*s2;d.y-=.5*dot(d,d)/max(lev,.3);
    }
    p+=d;
    // leaves shiver as the front passes; clipped work barely
    if(r>0.)p+=(dir*sin(clock*5.3+data.x*40.)+vec3(0.,.6*cos(clock*6.9+data.x*23.),0.))*r*.12*g*sp*min(1.,k*30.);
   }
   vec4 mv=viewMatrix*vec4(p,1.);
   vec3 wp=p;
   vBill=step(.001,corner.z);
   if(corner.z>0.){
    vec3 Rw=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),Uw=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
    mv.xy+=corner.xy*r;mv.z+=r*.3;
    wp=p+(Rw*corner.x+Uw*corner.y)*r;
   }
   world=wp;vCentre=p;vN=normal;vTint=leaf;vQ=corner.xy;vData=data;vLamp=lamp;vGust=g;
   gl_Position=projectionMatrix*mv;
  }`,
  fragmentShader:noise+seaGLSL+busGLSL+`
  uniform vec3 moon;
  uniform float sightline;
  varying vec3 world,vN,vTint,vCentre;
  varying vec2 vQ;
  varying vec4 vData,vLamp;
  varying float vGust,vBill;
  void main(){
   float style=vData.y,seed=vData.x;
   vec3 N=normalize(vN);
   vec3 V=normalize(cameraPosition-world);
   float dab=1.,edge=0.,rag=0.;vec2 qd=vec2(0.,1.);
   vec3 Rw=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),Uw=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
   vec3 Nc=N;
   if(vBill>.5){
    // A painted clump: a scalloped silhouette, ragged where wild, crisp where clipped.
    vec2 q=vQ;
    // a torn leaf is a single tumbling blade, not a clump
    if(style>3.5){float sa=clock*2.3+seed*20.;q=mat2(cos(sa),-sin(sa),sin(sa),cos(sa))*q;q.y*=2.4;q.x*=1.1;}
    float rr=length(q);
    float a=atan(q.y,q.x)+seed*6.283;
    float clipped=1.-step(.5,abs(style-2.));
    float flower=1.-step(.5,abs(style-3.));
    vec2 jit=vec2(sin(clock*8.3+seed*40.),cos(clock*6.7+seed*23.))*.08*vGust;
    rag=n((q+jit)*mix(6.5,3.5,clipped)+seed*91.)-.5;
    float lob=mix(5.,8.,clipped)+2.*flower;
    float e=rr+mix(.2,.06,clipped)*(.5+.5*sin(a*lob+1.7*sin(a*2.+seed*9.)))+mix(.46,.14,clipped)*rag;
    if(e>.98)discard;
    // wild crowns let the dark through near their edge
    if(clipped<.5&&rr>.45&&n(q*4.7+seed*57.+jit*3.)<.55*(rr-.45))discard;
    float z=sqrt(max(0.,1.-rr*rr));
    vec3 nb=Rw*q.x+Uw*q.y+V*z;
    // the canopy's form leads; each clump only tips it a little
    N=normalize(N+nb*mix(.45,.3,clipped));
    // leaf dabs inside the clump: loaded and dry strokes of the same dark green
    dab=.7+.6*n(q*mix(5.,3.,clipped)+seed*13.+jit*2.);
    edge=smoothstep(.6,.95,e);qd=q/max(rr,1e-3);
   }
   vec3 base=vTint;
   float nv=clamp(dot(N,V),0.,1.),cv=clamp(dot(Nc,V),0.,1.);
   float high=smoothstep(32.,177.,world.y),aloft=smoothstep(200.,330.,world.y);
   float up=clamp(.5+.5*N.y,0.,1.);
   // ink body: value comes from planes and edges, never from a smooth ball
   vec3 c=base*(.26+.24*up)*dab;
   vec3 L=vLamp.xyz-world;float dl=length(L);L/=max(dl,1e-3);
   // Each clump catches light only on the lip that faces it (the top for the sky, the lamp's side
   // for the lamp), so a crown reads as overlapping painted scallops, not a heap of balls.
   float sil=.3+.7*pow(1.-cv,1.3);
   vec2 ls=vec2(dot(L,Rw),dot(L,Uw));ls/=max(length(ls),1e-3);
   float turnSky=vBill>.5?edge*smoothstep(-.1,.75,qd.y)*sil:pow(1.-nv,2.)*up;
   float turnLamp=vBill>.5?edge*smoothstep(-.1,.7,dot(qd,ls))*sil:pow(1.-nv,1.6);
   // the sky's rim: cool off the abyss below, ember from the red ceiling above
   vec3 skyRim=mix(vec3(.05,.15,.2),vec3(.36,.085,.032),high);
   c+=skyRim*turnSky*.8;
   // the moon lays one flat plane on the high gardens
   float mk=dot(N,moon);
   float mplane=smoothstep(.12,.3,mk+.3*(dab-1.)+.2*rag);
   c+=mix(base,vec3(dot(base,vec3(.3,.4,.3))),.35)*vec3(.8,.86,1.)*mplane*(.07+.45*aloft);
   c+=vec3(.07,.09,.12)*mplane*turnSky*aloft;
   // the nearest window or lamp: a warm plane on the lit side, a hot lip where the form turns to it
   float wl=dot(N,L),att=vLamp.w/(1.+.3*dl*dl);
   vec3 warm=mix(vec3(.8,.26,.07),vec3(1.,.58,.24),smoothstep(.1,.6,att));
   float key=smoothstep(.08,.3,wl+.35*(dab-1.)+.25*rag);
   c+=warm*att*(key*.18*dab+turnLamp*smoothstep(-.1,.35,dot(Nc,L))*1.1);
   // flowers keep their colour where light touches them
   if(style>2.5&&style<3.5)c=mix(c,base*(.28+1.2*key*min(att*2.,1.)+.6*mplane*aloft+.5*turnLamp*att)*dab,.82);
   // atmosphere: the same air as the stone (paint.js), so a crown far off sinks into the haze
   float dist=distance(world,cameraPosition);
   vec4 sea=vec4(0.);
   if(cameraPosition.y>290.){
    sea=cloudSea(cameraPosition,(world-cameraPosition)/max(dist,1e-3),dist);
    sea.a*=smoothstep(290.,390.,cameraPosition.y);
   }
   vec2 wall=vec2(world.x+world.z*.83,world.y);
   // clear-air (2026-12-21): above the floor the crowns stand in the same clear air as the towers.
   float floorK=1.-busHighK(world.y);
   float layer=(1.-exp(-.00076*max(0.,dist-80.)))*floorK;
   float mist=wash(vec2(wall.x*.012+clock*.015,world.y*.045+world.z*.003));
   float depth=-world.y+65.*(mist-.5);
   float low=smoothstep(0.,405.,depth),hi=smoothstep(-30.,160.,world.y);
   vec3 fog=mix(vec3(.25,.167,.205),vec3(.62,.092,.052),hi);
   float ridge=smoothstep(45.,175.,world.y)*(1.-smoothstep(590.,900.,dist));
   fog=mix(fog,vec3(.095,.12,.23),ridge*.71);
   fog=mix(fog,vec3(.21,.47,.57),smoothstep(-20.,160.,depth));
   fog=mix(fog,vec3(.49,.69,.73),low*low);
   layer+=(1.-layer)*low*.98*floorK;
   float vapor=smoothstep(.37,.8,mist)*smoothstep(25.,190.,depth)*floorK;
   float shelf=smoothstep(125.,520.,dist)*exp(-.00046*(depth-45.)*(depth-45.))*floorK;
   layer+=(1.-layer)*vapor*.42;
   float opening=smoothstep(150.,320.,depth)*sightline;
   layer*=1.-opening*(.71-.22*mist);
   fog=mix(fog,vec3(.17,.31,.39),opening);
   layer*=mix(1.,smoothstep(6.,150.,dist),smoothstep(45.,200.,-cameraPosition.y));
   vec2 sh=lightShafts(world)*smoothstep(60.,260.,dist)*floorK;
   fog=mix(fog,vec3(.42,.76,.82),sh.x*.6*(1.-hi));layer+=(1.-layer)*sh.x*.32*(1.-hi);
   fog=mix(fog,vec3(.86,.24,.11),sh.y*.4*hi);layer+=(1.-layer)*sh.y*.18*hi;
   float aboveRoofs=smoothstep(280.,470.,cameraPosition.y);
   fog=mix(fog,fog*vec3(.3,.2,.24)+vec3(.025,.008,.012),aboveRoofs*smoothstep(-40.,160.,depth));
   float street=smoothstep(210.,304.,-cameraPosition.y);
   if(street>0.){
    vec3 streetFog=busStreet(dist,(world.y-cameraPosition.y)/max(dist,1e-3)); // r5-air: the shared warm floor air
    fog=mix(fog,streetFog,street);
    layer=mix(layer,1.-exp(-.013*max(dist-11.,0.)),street);
   }
   c=mix(c,vec3(.19,.39,.52),shelf*(.18+.32*mist)*(1.-street));
   c=mix(c,fog,layer);
   c=mix(c,sea.rgb,sea.a);
   c=bus(c,world);
   gl_FragColor=vec4(c,1.);
  }`})
}
