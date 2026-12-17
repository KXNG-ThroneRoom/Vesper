// Vesper — life. The people and the slow traffic of the mid-city (Life, 2026-12-15).
//
// Everything here is drawn as silhouette first: long coats that flare to the hem, brimmed hats,
// scalloped umbrellas, pontoon-fendered cabs with warm lamps. Figures are small lathes of painted
// quads (no boxes), so they hold a readable outline from the pavement and from glide height.
//
//   life({quad,glow})   static people and waiting cabs; registered with add(life) before the
//                       shadow capture, so they cast shadows. Every triangle is far below the
//                       collision face threshold, so flight is unaffected.
//   traffic(scene,u)    cabs and sedans that move on the scene clock (the same clock as the
//                       lamp-lift). Added after collision capture; one draw call per moving car
//                       plus one shared call for all their lamps. No main.js hook is needed:
//                       poses are refreshed from scene.onBeforeRender.
//   lifeKit(draw)       the figure / umbrella / car builders, for any other module to borrow.
import * as T from 'three'
import {assemble} from './batch.js'
import {halo} from './paint.js'
import * as market from './arcade.js'
import * as streets from './levels.js'
import * as pit from './hollow.js'
import * as high from './crown.js'
import {loadGLB} from './assets.js' // Lane 1: hero meshes
import {heroParts,heroSwapped} from './glider.js'

const TAU=Math.PI*2
const lcg=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const ch=(c,s)=>c>>s&255
const blend=(a,b,k)=>{const f=s=>Math.round(ch(a,s)+(ch(b,s)-ch(a,s))*k);return f(16)<<16|f(8)<<8|f(0)}
const dim=(c,k)=>blend(0,c,k)

// Local frame: +z is the way a person faces, +x the way a car drives. yaw turns about +y
// exactly as Object3D.rotation.y does. lean shears forward with height, roll sideways.
function frame(x,y,z,yaw=0,s=1,lean=0,roll=0){
  const c=Math.cos(yaw),n=Math.sin(yaw)
  return (lx,ly,lz)=>{lz+=lean*ly;lx+=roll*ly;lx*=s;ly*=s;lz*=s;return[x+lx*c+lz*n,y+ly,z-lx*n+lz*c]}
}

// ── Hero meshes (Lane 1, 2026-12-17) ──────────────────────────────────────────────────────────
// assets/models/pedestrian.glb and cab.glb (scripts/meshes/) carry curved bodies whose COLOR_0.r is
// a role id. When a draw is re-run with draw.tri and draw.hero, person() and car() lay those parts
// into the same painted batch instead of their quads, coloured per role from the very same specs,
// with the same rim light and lacquer rules, so the stone material (paint.js, `tint`, `paneId`, the
// ink() patch) shades them exactly as before. The first build is always procedural (frame 0 and
// file://); upgrade() re-runs it with the parts once the files load and swaps the geometry.
const flatCache=new WeakMap()
function flat(g){
  let f=flatCache.get(g);if(f)return f
  const p=g.attributes.position,n=g.attributes.normal,c=g.attributes.color,ix=g.index,count=ix?ix.count:p.count
  const P=new Float32Array(count*3),N=new Float32Array(count*3),role=new Uint8Array(count/3)
  for(let i=0;i<count;i++){const v=ix?ix.getX(i):i
    P[i*3]=p.getX(v);P[i*3+1]=p.getY(v);P[i*3+2]=p.getZ(v);N[i*3]=n.getX(v);N[i*3+1]=n.getY(v);N[i*3+2]=n.getZ(v)
    if(i%3===0)role[i/3]=c?Math.round(c.getX(v)*15):0}
  f={P,N,role,tris:count/3};flatCache.set(g,f);return f
}
// The affine map of a life.js frame F (yaw, scale, lean, roll) as a Matrix4.
function frameMatrix(F){
  const o=F(0,0,0),x=F(1,0,0),y=F(0,1,0),z=F(0,0,1)
  return new T.Matrix4().set(x[0]-o[0],y[0]-o[0],z[0]-o[0],o[0],x[1]-o[1],y[1]-o[1],z[1]-o[1],o[1],x[2]-o[2],y[2]-o[2],z[2]-o[2],o[2],0,0,0,1)
}
// Lay a hero part through tri(), placed by m; paint(role,nx,ny,nz) colours each facet (n: world normal).
function emit(tri,g,m,paint){
  const f=flat(g),e=m.elements,q=new T.Matrix3().getNormalMatrix(m).elements
  const W=(A,i)=>[e[0]*A[i]+e[4]*A[i+1]+e[8]*A[i+2]+e[12],e[1]*A[i]+e[5]*A[i+1]+e[9]*A[i+2]+e[13],e[2]*A[i]+e[6]*A[i+1]+e[10]*A[i+2]+e[14]]
  const Nn=(A,i)=>{const x=q[0]*A[i]+q[3]*A[i+1]+q[6]*A[i+2],y=q[1]*A[i]+q[4]*A[i+1]+q[7]*A[i+2],z=q[2]*A[i]+q[5]*A[i+1]+q[8]*A[i+2],l=Math.hypot(x,y,z)||1;return[x/l,y/l,z/l]}
  for(let t=0;t<f.tris;t++){const o=t*9,a=Nn(f.N,o),b=Nn(f.N,o+3),c=Nn(f.N,o+6)
    const x=a[0]+b[0]+c[0],y=a[1]+b[1]+c[1],z=a[2]+b[2]+c[2],l=Math.hypot(x,y,z)||1
    tri(W(f.P,o),W(f.P,o+3),W(f.P,o+6),paint(f.role[t],x/l,y/l,z/l),a,b,c)}
}
// The rim of lamp colour a facet catches (the rule of lifeKit's Q, for a known normal).
const rimmed=(col,L,nx,ny,nz)=>{if(!L)return col;const k=nx*L.d[0]+ny*L.d[1]+nz*L.d[2]
  return blend(col,L.c,Math.max(Math.min(1,Math.max(0,(k-.62)/.2)),k>.3?.24:0)*L.k)}
// Re-run a draw function into a painted geometry with assemble()'s exact layout (BUILDING kind).
const rgb=c=>[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255]
function gather(run,hero){
  const P=[],N=[],C=[],I=[]
  function quad(a,b,c,d,color,window=false){
    const tint=rgb(color),id=window===true?1+Math.abs(Math.sin(a[0]*4.79+a[1]*1.57+a[2]*.31)):+window||0
    const face=(p,q,r)=>{const cx=r[0]-q[0],cy=r[1]-q[1],cz=r[2]-q[2],ax=p[0]-q[0],ay=p[1]-q[1],az=p[2]-q[2]
      const x=cy*az-cz*ay,y=cz*ax-cx*az,z=cx*ay-cy*ax,l=Math.hypot(x,y,z)||1;return[x/l,y/l,z/l]}
    const n1=face(a,b,c),n2=face(a,c,d),uv=[0,0,1,0,1,1,0,0,1,1,0,1]
    ;[a,b,c,a,c,d].forEach((v,k)=>{P.push(v[0],v[1],v[2]);N.push(...(k<3?n1:n2));C.push(...tint);I.push(uv[k*2],uv[k*2+1],id)})
  }
  function tri(a,b,c,color,na,nb,nc){const tint=rgb(color)
    for(const [v,n] of[[a,na],[b,nb],[c,nc]]){P.push(v[0],v[1],v[2]);N.push(n[0],n[1],n[2]);C.push(...tint);I.push(0,0,0)}}
  run({quad,tri,glow(){},hero})
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(P,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(N,3))
  g.setAttribute('paneId',new T.Float32BufferAttribute(I,3))
  g.setAttribute('tint',new T.Float32BufferAttribute(C,3))
  g.computeBoundingSphere()
  return g
}
let heroLoad=null
const heroes=()=>heroLoad??=Promise.all([loadGLB('models/pedestrian.glb'),loadGLB('models/cab.glb')]).then(([p,c])=>{
  const ped=heroParts(p),cab=heroParts(c);return ped||cab?{ped,cab}:null})
// Swap a painted mesh's geometry for its hero rebuild once the files are in (never on file://).
function upgrade(mesh,run){
  if(!mesh)return
  heroes().then(h=>{if(!h)return
    try{const old=mesh.geometry;mesh.geometry=gather(run,h);old.dispose();heroSwapped('life')}
    catch(e){console.warn('life: hero meshes skipped',e)}})
}
const painted=g=>g.children.find(m=>m.isMesh&&!m.isInstancedMesh&&m.geometry.getAttribute('tint'))
let lifePending=false

export function lifeKit(draw){
  let {quad,glow}=draw
  const {tri}=draw,PED=tri&&draw.hero?.ped,CAB=tri&&draw.hero?.cab
  // A warm plane on the lamp side, shadow on the other: the two-tone of a drawn figure.
  let light=null
  function Q(a,b,c,d,col){
    if(light){
      const ux=d[0]-a[0],uy=d[1]-a[1],uz=d[2]-a[2],vx=b[0]-a[0],vy=b[1]-a[1],vz=b[2]-a[2]
      let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const l=Math.hypot(nx,ny,nz)||1
      const k=(nx*light.d[0]+ny*light.d[1]+nz*light.d[2])/l
      // a hard plane of lamp colour, not a gradient: the facet either catches the light or stays ink
      // (Folk r3) and a thinner kicker on the facets turning away, so a backlit figure keeps a warm edge
      col=blend(col,light.c,Math.max(Math.min(1,Math.max(0,(k-.62)/.2)),k>.3?.24:0)*light.k)
    }
    quad(a,b,c,d,col)
  }
  // Lathe with elliptical sections. rings: [y, rx, rz, ox, oz].
  function tube(F,rings,col,n=8,cap=true){
    const P=rings.map(r=>Array.from({length:n},(_,i)=>{const a=(i+.5)/n*TAU
      return F((r[3]||0)+r[1]*Math.cos(a),r[0],(r[4]||0)+r[2]*Math.sin(a))}))
    for(let j=0;j<P.length-1;j++)for(let i=0;i<n;i++){const k=(i+1)%n
      Q(P[j][i],P[j][k],P[j+1][k],P[j+1][i],typeof col==='function'?col(j,i):col)}
    if(cap){const top=P[P.length-1],r=rings[rings.length-1],c=F(r[3]||0,r[0],r[4]||0)
      for(let i=0;i<n;i+=2)Q(c,top[i],top[(i+1)%n],top[(i+2)%n],typeof col==='function'?col(P.length-1,i):col)}
  }
  // Four-sided limb along a polyline of [x,y,z,r]; the section turns with the limb.
  function limb(F,pts,col){
    const R=pts.map((p,i)=>{const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)]
      let dy=b[1]-a[1],dz=b[2]-a[2];const l=Math.hypot(dy,dz)||1;dy/=l;dz/=l
      const r=p[3];return[F(p[0]+r,p[1],p[2]),F(p[0],p[1]-dz*r,p[2]+dy*r),F(p[0]-r,p[1],p[2]),F(p[0],p[1]+dz*r,p[2]-dy*r)]})
    for(let j=0;j<R.length-1;j++)for(let i=0;i<4;i++)Q(R[j][i],R[j][(i+1)%4],R[j+1][(i+1)%4],R[j+1][i],col)
    const e=R[R.length-1];Q(e[0],e[1],e[2],e[3],col)
  }
  function slab(F,cx,cy,cz,w,h,d,col,bottom=false){
    const x0=cx-w/2,x1=cx+w/2,y0=cy-h/2,y1=cy+h/2,z0=cz-d/2,z1=cz+d/2
    const p=(x,y,z)=>F(x,y,z)
    Q(p(x0,y1,z0),p(x1,y1,z0),p(x1,y1,z1),p(x0,y1,z1),col)
    Q(p(x0,y0,z1),p(x1,y0,z1),p(x1,y1,z1),p(x0,y1,z1),col);Q(p(x1,y0,z0),p(x0,y0,z0),p(x0,y1,z0),p(x1,y1,z0),col)
    Q(p(x1,y0,z1),p(x1,y0,z0),p(x1,y1,z0),p(x1,y1,z1),col);Q(p(x0,y0,z0),p(x0,y0,z1),p(x0,y1,z1),p(x0,y1,z0),col)
    if(bottom)Q(p(x0,y0,z0),p(x1,y0,z0),p(x1,y0,z1),p(x0,y0,z1),col)
  }
  // Flat n-gon facing ±x ('x') or ±z ('z').
  function disc(F,cx,cy,cz,r,axis,col,n=10,ry=r){
    const P=Array.from({length:n},(_,i)=>{const a=i/n*TAU,u=r*Math.cos(a),v=ry*Math.sin(a)
      return axis==='x'?F(cx,cy+v,cz+u):F(cx+u,cy+v,cz)})
    const c=F(cx,cy,cz)
    for(let i=0;i<n;i+=2)quad(c,P[i],P[(i+1)%n],P[(i+2)%n],col)
    return P
  }

  // ── Umbrella: eight ribs, a deep crown and a scalloped hem. From above it is the whole figure. ──
  function umbrella(F,cx,cy,cz,R,col,tx=0,tz=0,hx=cx,hy=cy-.9,hz=cz){
    const n=16,keep=light;light=null
    const ring=(r,y,scallop)=>Array.from({length:n},(_,i)=>{const a=i/n*TAU,rib=i%2===0
      const rr=r*(rib||!scallop?1:.93),px=rr*Math.cos(a),pz=rr*Math.sin(a)
      return F(cx+px,cy+y+(rib||!scallop?0:.045)-tx*px-tz*pz,cz+pz)})
    const top=F(cx,cy+.3,cz),A=ring(R*.34,.255,false),B=ring(R*.72,.14,false),C=ring(R,0,true)
    // two neighbouring panels are wet enough to catch the sky: from above that wedge is what you see
    const w=F(cx,cy,cz),wet=Math.floor(Math.abs(Math.sin(w[0]*12.9898+w[2]*78.233))*8)
    const shade=i=>{const p=(i>>1)%8;return p===wet?blend(col,0x8494ac,.34):p===(wet+1)%8?blend(col,0x8494ac,.17):p%2?col:dim(col,.82)}
    for(let i=0;i<n;i+=2)quad(top,A[i],A[(i+1)%n],A[(i+2)%n],dim(col,.9))
    for(let i=0;i<n;i++){const k=(i+1)%n,s=shade(i+1)
      quad(A[i],A[k],B[k],B[i],s);quad(B[i],B[k],C[k],C[i],s)}
    // ferrule, shaft and the crook of the handle
    const t=.012,f0=F(cx,cy+.3,cz),f1=F(cx,cy+.42,cz)
    quad(F(cx-t,cy+.28,cz),F(cx+t,cy+.28,cz),f1,f1,0x0a0b0f);quad(F(cx,cy+.28,cz-t),F(cx,cy+.28,cz+t),f1,f0,0x0a0b0f)
    const a=[hx,hy,hz],b=[cx,cy+.26,cz]
    quad(F(a[0]-t,a[1],a[2]),F(a[0]+t,a[1],a[2]),F(b[0]+t,b[1],b[2]),F(b[0]-t,b[1],b[2]),0x0a0b0f)
    quad(F(a[0],a[1],a[2]-t),F(a[0],a[1],a[2]+t),F(b[0],b[1],b[2]+t),F(b[0],b[1],b[2]-t),0x0a0b0f)
    light=keep
  }

  // ── Person ──────────────────────────────────────────────────────────────────────────────────
  // sex 'm'|'f'; cut 'coat' (long overcoat) | 'jacket' (working clothes) | 'dress' (wide hem)
  // hat 'fedora'|'cloche'|'cap'|'scarf'|'peaked'|null; pose 'stand'|'walk'|'rail'|'hail'|'smoke'
  // umb: canopy colour or null; share: a wide umbrella held over a companion on that side (±1)
  // rim: {d:[x,y,z] toward the lamp (world), c:colour, k:strength}
  function person(x,y,z,o={}){
    const {yaw=0,s=1,coat=0x14161c,sex='m',cut='coat',hat='fedora',umb=null,pose='stand',lean=0,roll=0,
      rim=null,carry=null,ember=false,n=8,skin=0x3b2b22,share=0,hand=1,collar=false,band=null,step=1}=o
    const f=sex==='f',F=frame(x,y,z,yaw,s*(f?.94:1),lean+(pose==='rail'?.1:pose==='walk'?.045:0),roll)
    const lit=rim?{d:rim.d.map(v=>v/(Math.hypot(...rim.d)||1)),c:rim.c??LAMP,k:rim.k??.6}:null
    light=null
    const walk=pose==='walk',hem=cut==='jacket'?.84:f?.4:.5
    const sh=f?.215:.255,dark=0x0b0c10
    // legs and shoes
    const stride=walk?(step>0?[.2,-.17]:[-.17,.2]):[.03,-.02]
    const HM=PED&&frameMatrix(F),thin=f&&cut!=='jacket'
    const legsG=PED?.get((thin?'legs_f_':'legs_m_')+(walk?(step>0?'a':'b'):'s'))
    const bodyG=PED?.get(f?(cut==='dress'?'dress_f':cut==='coat'?'coat_f':''):(cut==='jacket'?'jacket_m':'coat_m'))
    if(legsG)emit(tri,legsG,HM,r=>r?0x08090c:thin?0x241f1e:dark)
    else[1,-1].forEach((g,i)=>{const fz=stride[i],lr=f&&cut!=='jacket'?.048:.07,lc=f&&cut!=='jacket'?0x241f1e:dark
      limb(F,[[g*.09,hem+.12,0,lr+.012],[g*.095,.42,fz*.5+(walk?.04:0),lr],[g*.1,.07,fz,lr*.8]],lc)
      slab(F,g*.1,.035,fz+.045,.085,.07,f?.2:.25,0x08090c)})
    // the coat: hem flare, pinched waist, sloped shoulders. Only cloth catches the lamp.
    light=lit
    const R=cut==='jacket'?[[.84,.235,.165],[1.0,.2,.135],[1.07,.205,.14],[1.3,.235,.152],[1.43,sh,.14],[1.49,.2,.12],[1.535,.1,.09]]
      :f?[[hem,cut==='dress'?.34:.3,cut==='dress'?.27:.22,0,walk?-.03:0],[.64,.255,.19],[.98,.165,.12],[1.04,.17,.125],[1.27,.2,.14],[1.39,sh,.13],[1.45,.165,.11],[1.5,.085,.08]]
      :[[hem,.26,walk?.2:.175,0,walk?-.035:0],[.74,.225,.155],[1.0,.19,.13],[1.07,.2,.137],[1.3,.238,.152],[1.43,sh,.14],[1.49,.2,.12],[1.535,.1,.09]]
    if(bodyG)emit(tri,bodyG,HM,(r,x,y,z)=>rimmed(r===1?band??dim(coat,.72):r===2?dim(coat,.82):coat,lit,x,y,z))
    else tube(F,R,coat,n)
    if(band!=null&&!(bodyG&&(cut==='coat'))){const w=R[2];tube(F,[[w[0]-.02,w[1]+.012,w[2]+.012],[w[0]+.05,w[1]+.016,w[2]+.014]],band,n,false)}
    const ny=f?1.5:1.535
    if(collar)tube(F,[[ny-.03,.115,.105],[ny+.085,.14,.125,0,-.02]],coat,n,false)
    // arms
    const S=g=>[g*(sh-.015),ny-.115,0,.072],arm=(g,kind)=>{
      const P={hang:[[g*(sh+.03),1.13,-.02,.058],[g*(sh+.02),.86,.04,.045]],
        pocket:[[g*(sh+.06),1.12,-.06,.058],[g*(sh-.04),.95,.07,.05]],
        fore:[[g*(sh+.03),1.14,walk?.13:.02,.058],[g*(sh+.01),.9,walk?.24:.06,.045]],
        aft:[[g*(sh+.03),1.14,-.12,.058],[g*(sh+.02),.9,-.2,.045]],
        umb:[[g*(sh+.045),1.15,.07,.058],[g*.17,1.3,.2,.048]],
        rail:[[g*(sh+.01),1.17,.13,.058],[g*.13,1.1,.36,.048]],
        hail:[[g*(sh+.11),1.56,.05,.058],[g*(sh+.2),1.93,.1,.045]],
        smoke:[[g*(sh+.04),1.15,.08,.058],[g*.09,1.5,.17,.045]],
        carry:[[g*(sh+.03),1.13,0,.058],[g*(sh+.03),.82,.03,.045]]}[kind]
      limb(F,[S(g),...P.map(p=>[p[0],p[1]+(f?-.035:0),p[2],p[3]])],coat)}
    const other=-hand
    let A=walk?(step>0?['fore','aft']:['aft','fore']):pose==='rail'?['rail','rail']:['hang','pocket']
    if(umb!=null)A=['umb',walk?'aft':'pocket']
    else if(pose==='hail')A=['hail','pocket']
    else if(pose==='smoke'||ember)A=['smoke','pocket']
    if(carry&&A[1]!=='rail')A[1]='carry'
    arm(hand,A[0]);arm(other,A[1])
    light=null
    if(carry==='case')slab(F,other*(sh+.035),.6,.03,.075,.27,.38,0x1d130e)
    if(carry==='bag')slab(F,other*(sh+.04),.7,.04,.07,.19,.24,0x3a1418)
    if(carry==='paper')slab(F,other*(sh+.07),1.12,.06,.03,.17,.26,0x4e4a40)
    if(carry==='basket'){slab(F,other*(sh+.05),.64,.04,.2,.17,.3,0x4a3520);slab(F,other*(sh+.05),.74,.04,.17,.05,.26,0x8d8672)}
    // head
    light=lit&&{...lit,k:lit.k*.8}
    const headG=PED?.get('head'),up=HM&&HM.clone().multiply(new T.Matrix4().makeTranslation(0,ny,0))
    if(headG)emit(tri,headG,up,(r,x,y,z)=>rimmed(skin,light,x,y,z))
    else tube(F,[[ny-.02,.05,.055,0,.005],[ny+.05,.086,.096,0,.012],[ny+.14,.092,.106,0,.015],[ny+.215,.08,.09,0,.012],[ny+.255,.035,.04,0,.01]],skin,6)
    light=null
    const hy=ny+.19,hatG=(hat==='fedora'||hat==='cloche'||hat==='cap')&&PED?.get('hat_'+hat)
    if(hatG){const felt=hat==='fedora'?0x0c0d11:hat==='cloche'?o.hatCol??dim(coat,.7):o.hatCol??0x15161b
      const trim=hat==='fedora'?band??0x17181d:hat==='cloche'?dim(felt,.7):0x0c0d11
      emit(tri,hatG,up,r=>r?trim:felt)
    }else if(hat==='fedora'){
      const m=10,brim=Array.from({length:m},(_,i)=>{const a=(i+.5)/m*TAU,c=Math.cos(a),sn=Math.sin(a)
        return[F(.105*c,hy+.01,.012+.115*sn),F(.2*c,hy-.012-.035*Math.max(0,sn)+.02*Math.abs(c),.02+.225*sn)]})
      for(let i=0;i<m;i++){const k=(i+1)%m;Q(brim[i][0],brim[i][1],brim[k][1],brim[k][0],0x0c0d11)}
      tube(F,[[hy,.108,.118,0,.012],[hy+.075,.102,.112,0,.012],[hy+.135,.075,.1,0,.008]],(j)=>j===0&&band!=null?band:0x0c0d11,8)
    }else if(hat==='cloche'){
      tube(F,[[hy-.055,.128,.138,0,.018],[hy-.02,.108,.118,0,.014],[hy+.07,.1,.11,0,.012],[hy+.125,.06,.07,0,.01]],o.hatCol??dim(coat,.7),8)
    }else if(hat==='cap'){
      tube(F,[[hy+.005,.1,.11,0,.012],[hy+.045,.112,.125,0,.02],[hy+.075,.07,.08,0,.01]],o.hatCol??0x15161b,8)
      Q(F(-.085,hy+.012,.09),F(.085,hy+.012,.09),F(.06,hy-.008,.215),F(-.06,hy-.008,.215),0x0c0d11)
    }else if(hat==='peaked'){
      tube(F,[[hy,.098,.108,0,.012],[hy+.05,.1,.11,0,.012],[hy+.085,.125,.135,0,.02],[hy+.1,.11,.12,0,.02]],o.hatCol??coat,8)
      Q(F(-.085,hy+.008,.09),F(.085,hy+.008,.09),F(.065,hy-.025,.2),F(-.065,hy-.025,.2),0x0a0b0e)
    }else if(hat==='scarf'){
      tube(F,[[ny+.0,.1,.105,0,-.005],[ny+.08,.108,.118,0,-.004],[ny+.2,.1,.112,0,.0],[ny+.262,.05,.06,0,.0]],o.hatCol??0x5a2219,8)
    }
    if(ember)glow(...F(hand*.085,ny-.02,.2),.2,0xff8a3c,.95)
    if(umb!=null){
      const big=share?.86:.68,ux=hand*.13+share*.2
      umbrella(F,ux,2.14,.1,big,umb,share*.05,-.07,hand*.17,1.3-(f?.035:0),.2)
    }
    light=null
  }

  // ── Motor car: a lofted streamline body, pontoon fenders, round lamps ──────────────────────────
  // Local +x is forward, the car sits on y=0. Stations: [x, sill, belt, half width, roof, roof half width].
  const BODY=[[-2.32,.47,.6,.3,0,0],[-2.12,.38,.8,.58,0,0],[-1.7,.33,.96,.75,1.03,.45],[-1.05,.3,1.02,.81,1.41,.58],
    [-.35,.3,1.01,.83,1.55,.64],[.3,.3,.99,.82,1.52,.62],[.8,.3,.98,.78,1.0,.6],[1.45,.32,.95,.62,0,0],[1.98,.36,.88,.47,0,0],[2.2,.4,.82,.38,0,0],[2.33,.46,.72,.26,0,0]]
  function car(F,o={}){
    const {body=0x16181d,fender=dim(body,.55),glass=0x1a222b,trim=0x8f8a7a,taxi=false,lamps=true,pool=false,
      roofCol=body,sign=0xffc468}=o
    // (Folk r3) Lacquer, not stone: planes that face the sky carry a cool sheen, undersides sink to
    // ink. Baked per facet, so it holds while the car turns. Lamps and bright trim are left alone.
    const lacquer=(col,ny)=>{if(Math.max(ch(col,16),ch(col,8),ch(col,0))>=150)return col
      const up=Math.abs(ny);return up>.8?blend(col,0x6f7f9c,.13):up>.45?blend(col,0x6f7f9c,.05):up<.12?dim(col,.72):col}
    const carG=CAB?.get('car')
    if(carG){
      // Lane 1: the lofted streamline body (cab.glb), roles painted from this car's spec.
      const m=frameMatrix(F),taxiG=taxi&&CAB.get('taxi')
      const C=[body,dim(body,.8),fender,glass,trim,roofCol,0x060709,taxi?0x8a8068:0x6f6d66,lamps?0xfff1c9:0x6a6457,
        lamps?0xff2a1a:0x4a0c0a,0x08090c,0xc9bf9e,0x0b0c10,sign,0x0b0c10]
      const paintR=(r,x,y)=>lacquer(C[r]??body,y)
      emit(tri,carG,m,paintR);if(taxiG)emit(tri,taxiG,m,paintR)
      if(lamps){for(const z of[1,-1]){glow(...F(2.14,.82,z*.56),1.15,0xffe2a8,1);glow(...F(-2.3,.73,z*.56),.75,0xff3020,.9)}
        if(taxi)glow(...F(-.25,1.68,0),.7,0xffb860,.7)}
      if(pool)quad(F(2.35,.035,-.62),F(2.35,.035,.62),F(11,.035,2.5),F(11,.035,-2.5),0xffd9a0,-1.95)
      return
    }
    const paintQ=quad
    quad=(a,b,c,d,col,w)=>{
      if(w===undefined){
        const ux=d[0]-a[0],uy=d[1]-a[1],uz=d[2]-a[2],vx=b[0]-a[0],vy=b[1]-a[1],vz=b[2]-a[2]
        const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
        col=lacquer(col,ny/(Math.hypot(nx,ny,nz)||1))
      }
      paintQ(a,b,c,d,col,w)}
    try{carBody()}finally{quad=paintQ}
    function carBody(){
    const sec=st=>{const[x,yb,be,hw,yr,hr]=st,top=yr?yr:be+.07,ht=yr?hr:hw*.5
      return z=>[F(x,yb,z*hw*.86),F(x,(yb+be)/2+.03,z*hw),F(x,be,z*hw*.97),F(x,top,z*ht),F(x,top+(yr?.045:.03),0)]}
    for(let i=0;i<BODY.length-1;i++){
      const a=BODY[i],b=BODY[i+1],glazed=a[4]>0&&b[4]>0,screen=glazed&&(i===5||i===2)
      for(const z of[1,-1]){const A=sec(a)(z),B=sec(b)(z)
        quad(A[0],B[0],B[1],A[1],dim(body,.8));quad(A[1],B[1],B[2],A[2],body)
        quad(A[2],B[2],B[3],A[3],glazed?glass:body)
        quad(A[3],B[3],B[4],A[4],screen?glass:glazed?roofCol:body)
        // bright belt line: the one drawn stroke that carries the streamline
        if(i>0&&i<BODY.length-2){const y=.012,p=(S,d)=>[S[2][0],S[2][1]+d,S[2][2]],e=(S,d)=>{const q=p(S,d),m=F(0,0,0),w=F(0,0,z*.012);return[q[0]+w[0]-m[0],q[1],q[2]+w[2]-m[2]]}
          quad(e(A,-.03),e(B,-.03),e(B,y),e(A,y),trim)}
      }
    }
    // nose and tail close the loft
    for(const st of[BODY[0],BODY[BODY.length-1]]){const L=sec(st)(1),Rr=sec(st)(-1),nose=st[0]>0
      for(let k=0;k<3;k++)quad(L[k],Rr[k],Rr[k+1],L[k+1],nose?0x0d0e11:dim(body,.8))
      quad(L[3],Rr[3],L[4],L[4],body)}
    // radiator shell: a prow of dark core behind a waterfall of bright bars, proud of the nose
    {const gz=.25,gx=z=>2.43-1.5*z*z,gt=z=>.94-.5*z*z,bot=.43,n=6,col=Array.from({length:n+1},(_,i)=>-gz+2*gz*i/n)
      for(let i=0;i<n;i++){const a=col[i],b=col[i+1]
        quad(F(gx(a),bot,a),F(gx(b),bot,b),F(gx(b)-.1,gt(b),b*.9),F(gx(a)-.1,gt(a),a*.9),0x08090c)
        quad(F(gx(a)-.1,gt(a),a*.9),F(gx(b)-.1,gt(b),b*.9),F(gx(b)-.55,gt(b)+.035,b*.8),F(gx(a)-.55,gt(a)+.035,a*.8),body)}
      for(let i=0;i<=n;i++){const z=col[i],w=i===0||i===n?.024:.011
        quad(F(gx(z)+.012,bot,z-w),F(gx(z)+.012,bot,z+w),F(gx(z)-.088,gt(z),(z+w)*.9),F(gx(z)-.088,gt(z),(z-w)*.9),trim)}
      for(const g of[-1,1]){const z=g*gz
        quad(F(gx(z),bot,z),F(gx(z)-.1,gt(z),z*.9),F(gx(z)-.6,gt(z),z*1.3),F(gx(z)-.5,bot,z*1.35),dim(body,.8))
        quad(F(gx(z)+.012,bot-.025,z),F(2.442,bot-.025,0),F(2.442,bot+.02,0),F(gx(z)+.012,bot+.02,z),trim)}
      // a fin of bright metal on the hood's centre line, and the strip that runs back from it
      quad(F(2.3,.955,0),F(2.02,.985,0),F(2.04,1.075,0),F(2.04,1.075,0),trim)
      quad(F(2.3,.95,-.012),F(2.3,.95,.012),F(1.5,1.0,.012),F(1.5,1.0,-.012),trim)
      quad(F(.3,1.575,-.018),F(.3,1.575,.018),F(.8,1.055,.018),F(.8,1.055,-.018),body)   // split screen
    }
    // pillars
    for(const i of[3,4,5])for(const z of[1,-1]){const S=sec(BODY[i])(z),w=.035,m=F(0,0,0),e=F(w,0,0),d=[e[0]-m[0],e[2]-m[2]],q=F(0,0,z*.01),g=[q[0]-m[0],q[2]-m[2]]
      const p=(P,sg)=>[P[0]+sg*d[0]+g[0],P[1],P[2]+sg*d[1]+g[1]]
      quad(p(S[2],-1),p(S[2],1),p(S[3],1),p(S[3],-1),body)}
    // pontoon fenders over each wheel, and the wheels they hide
    for(const [wx,len,peak] of[[1.42,1.36,.73],[-1.4,1.5,.76]])for(const z of[1,-1]){
      const m=9,row=Array.from({length:m},(_,i)=>{const u=-1+2*i/(m-1),dx=u*len/2,x=wx+dx-(wx<0?.12*u*u:-.05*u*u)
        const yt=.3+(peak-.3)*Math.sqrt(Math.max(0,1-u*u*.97)),zo=.91-.15*u*u*u*u-.03*u*u
        const arch=Math.abs(dx)<.4?.33+Math.sqrt(.16-dx*dx):.22
        return[F(x,yt,z*.5),F(x,yt+.012,z*zo*.72),F(x,yt-.035,z*zo*.9),F(x,yt-.12,z*zo),F(x,Math.min(yt-.14,Math.max(arch,.2)),z*zo*.99)]})
      for(let i=0;i<m-1;i++){const A=row[i],B=row[i+1]
        quad(A[0],B[0],B[1],A[1],fender);quad(A[1],B[1],B[2],A[2],fender);quad(A[2],B[2],B[3],A[3],dim(fender,.9));quad(A[3],B[3],B[4],A[4],dim(fender,.8))}
      disc(F,wx,.33,z*.83,.33,'z',0x060709,10);disc(F,wx,.33,z*.842,.12,'z',taxi?0x8a8068:0x6f6d66,8)
      const n=10;for(let i=0;i<n;i++){const a=i/n*TAU,b=(i+1)/n*TAU,p=(t,zz)=>F(wx+.33*Math.cos(t),.33+.33*Math.sin(t),z*zz)
        quad(p(a,.62),p(b,.62),p(b,.83),p(a,.83),0x060709)}
    }
    for(const z of[1,-1]){slab(F,.02,.29,z*.76,1.6,.045,.26,fender)}
    // bumpers
    {const B=[[-.82,2.3],[-.45,2.47],[0,2.53],[.45,2.47],[.82,2.3]]
      for(let i=0;i<4;i++){const [a,xa]=B[i],[b,xb]=B[i+1]
        quad(F(xa,.38,a),F(xb,.38,b),F(xb,.47,b),F(xa,.47,a),trim);quad(F(xa,.47,a),F(xb,.47,b),F(xb-.06,.47,b),F(xa-.06,.47,a),trim)}
      for(const z of[-.3,.3])slab(F,2.51,.45,z,.05,.2,.06,trim)}
    slab(F,-2.42,.42,0,.06,.09,1.36,trim)
    for(const z of[1,-1]){
      // bullet headlamps on the catwalk between hood and fender
      const hz=z*.56,hy=.82,ring=(x,r)=>Array.from({length:8},(_,i)=>{const a=(i+.5)/8*TAU;return F(x,hy+r*Math.sin(a),hz+r*Math.cos(a))})
      const R=[[1.48,.02],[1.72,.1],[1.93,.135],[2.02,.142],[2.045,.118]].map(([x,r])=>ring(x,r))
      for(let j=0;j<4;j++)for(let i=0;i<8;i++)quad(R[j][i],R[j][(i+1)%8],R[j+1][(i+1)%8],R[j+1][i],j===3?trim:body)
      const lens=F(2.065,hy,hz);for(let i=0;i<8;i+=2)quad(lens,R[4][i],R[4][(i+1)%8],R[4][(i+2)%8],lamps?0xfff1c9:0x6a6457)
      slab(F,1.9,.67,hz,.12,.14,.07,body)
      quad(F(-2.18,.68,z*.5),F(-2.18,.68,z*.62),F(-2.2,.78,z*.62),F(-2.2,.78,z*.5),lamps?0xff2a1a:0x4a0c0a)
      if(lamps){glow(...F(2.14,.82,z*.56),1.15,0xffe2a8,1);glow(...F(-2.3,.73,z*.56),.75,0xff3020,.9)}
    }
    if(taxi){
      // chequer band and a lit roof lamp: a cab reads as a cab from any height
      for(let k=0;k<16;k++){const x0=-1.6+k*.185,x1=x0+.185,hw=x=>{let j=0;while(j<BODY.length-2&&BODY[j+1][0]<x)j++
          const a=BODY[j],b=BODY[j+1],t=(x-a[0])/(b[0]-a[0]);return(a[3]+(b[3]-a[3])*t)*.985+.012}
        for(const z of[1,-1])quad(F(x0,.84,z*hw(x0)),F(x1,.84,z*hw(x1)),F(x1,.93,z*hw(x1)),F(x0,.93,z*hw(x0)),k%2?0xc9bf9e:0x0b0c10)}
      slab(F,-.25,1.655,0,.3,.13,.44,sign);slab(F,-.25,1.585,0,.36,.03,.5,0x0b0c10)
      if(lamps)glow(...F(-.25,1.68,0),.7,0xffb860,.7)
    }
    // the lamps' reach on the wet road: a wash that dies with distance
    if(pool)quad(F(2.35,.035,-.62),F(2.35,.035,.62),F(11,.035,2.5),F(11,.035,-2.5),0xffd9a0,-1.95)
    }
  }
  return {frame,person,umbrella,car,tube,limb,slab,disc}
}

// Ink. The stone shader breathes cool ambient light into every dark surface, which is right for
// masonry and wrong for a figure: a coat should stay a near-black shape with at most one lit plane.
// This patches only the materials of the groups handed to it (never paint.js itself); if the
// anchor line ever changes, the patch simply does nothing and the figures render as plain stone.
const ANCHOR='c=lightScene(c,tone,world,N,dist,assetP);'
export function ink(group){
  if(lifePending){lifePending=false;upgrade(painted(group),d=>life(d))} // Lane 1: static life gets hero bodies
  group.traverse(o=>{const m=o.material
    if(!m||!m.fragmentShader||!o.geometry?.getAttribute?.('tint')||!m.fragmentShader.includes(ANCHOR))return
    m.fragmentShader=m.fragmentShader.replace(ANCHOR,ANCHOR+`
  {float lifeKeep=smoothstep(.2,.46,max(tone.r,max(tone.g,tone.b)));
  #ifdef PANES
   lifeKeep=max(lifeKeep,step(pane.z,-.5)); // a lamp's wash on the road is light, not cloth
  #endif
   c=mix(c*vec3(.24,.28,.38)+vec3(.0025,.003,.006),c,lifeKeep);
   // (Folk r3) lacquer keeps its own hue under the cool city light: take the light's value, not its grey
   float lifeV=min(dot(c,vec3(.34))/max(dot(tone,vec3(.34)),.02),1.15);
   c=mix(c,tone*lifeV,.7*lifeKeep*(1.-smoothstep(.62,.8,max(tone.r,max(tone.g,tone.b)))));}`)
    // (Folk r3) Cloth and lacquer are not masonry. The stone pass drew ashlar joints, pilaster flutes
    // and verdigris across coats and cab bodies, and the round-2 close brush octave then marbled
    // them at 3-8 m. For these materials only: no stone drawing, and the pigment sheet is held to a
    // quarter weight, so the figures stay in the painted world but read as flat ink shapes.
    for(const [a,b] of[['c=material(baseColor,world,N,dist);','c=mix(tone,baseColor,.6);'],
      ['c=layPigment(c,assetP,assetN,paintScale);','c=mix(c,layPigment(c,assetP,assetN,paintScale),.24);']])
      if(m.fragmentShader.includes(a))m.fragmentShader=m.fragmentShader.replace(a,b)
    m.needsUpdate=true})
  if(!group.name)group.name='life'
  return group
}

// ── Where the avenue runs: the same Hermite sweep as east.js deck() ─────────────────────────────
function sweep(p0,m0,p1,m1,n){
  const P=[]
  for(let i=0;i<=n;i++){const t=i/n,t2=t*t,t3=t2*t
    const h=[2*t3-3*t2+1,t3-2*t2+t,-2*t3+3*t2,t3-t2],d=[6*t2-6*t,3*t2-4*t+1,6*t-6*t2,3*t2-2*t]
    const f=(k,w)=>w[0]*p0[k]+w[1]*m0[k]+w[2]*p1[k]+w[3]*m1[k]
    let tx=f(0,d),tz=f(1,d);const l=Math.hypot(tx,tz);tx/=l;tz/=l
    P.push({x:f(0,h),z:f(1,h),tx,tz,nx:-tz,nz:tx})}
  return P
}
const S1=()=>sweep([121.5,-196],[40,0],[160,-201],[40,0],12)
const S2a=()=>sweep([188,-215],[0,-38],[172.9,-249.55],[3.3,-37.85],12)
const S2b=()=>sweep([161.93,-265.24],[-40.6,-10.9],[140,-294],[0,-42],14)
const S3=()=>sweep([180.25,-272.83],[17,-29.4],[212,-289.5],[0,-34],12)
const atT=(p,o,t=0)=>[p.x+p.nx*o+p.tx*t,p.z+p.nz*o+p.tz*t]
const along=p=>Math.atan2(p.tx,p.tz),across=(p,s=1)=>Math.atan2(s*p.nx,s*p.nz)
const face=(x,z,tx,tz)=>Math.atan2(tx-x,tz-z)

const INK=0x0c0d12,NAVY=0x1b2738,GARNET=0x4a141c,WINE=0x38121a,CREAM=0xc9bd9a,TEAL=0x1c4744,VERM=0x8d2b1d,HONEY=0x9a6c2c
const TOWN=[0x14161c,0x1b1d24,0x22252c,0x2b2230,0x26242a,0x3a1a20,0x2a2228,0x1a2028,0x33291f]
const WORK=[0x1a2236,0x222b44,0x3a2a22,0x2c2838,0x24332f,0x40281c,0x1c1e26]
const LAMP=0xb9783a

// ── Static life ─────────────────────────────────────────────────────────────────────────────────
export function life(draw){
  const K=lifeKit(draw),{person,car,slab}=K,{quad,glow}=draw
  const rnd=lcg(90417),pick=a=>a[rnd()*a.length|0]

  // Two people closer than a umbrella's width: one canopy, held by the taller.
  function couple(x,y,z,yaw,o={}){
    const c=Math.cos(yaw),s=Math.sin(yaw),d=.27
    person(x-d*c,y,z+d*s,{yaw,coat:o.his??0x14161c,hat:'fedora',umb:o.umb===undefined?INK:o.umb,share:1,hand:1,pose:o.pose,rim:o.rim,collar:true,band:o.band})
    person(x+d*c,y,z-d*s,{yaw:yaw+(o.turn??-.12),coat:o.hers??WINE,sex:'f',hat:'cloche',pose:o.pose,rim:o.rim,roll:-.035,s:.97,carry:o.carry})
  }

  // ── The Crescent (y 11): kerb life between the towers ──
  {
    const Y=11.15,a=S1(),b=S2a(),c=S2b(),d=S3()
    const P=(p,o,t)=>atT(p,o,t)
    // the kiosk on the north pavement: a buyer, a woman waiting, a man with the evening paper
    let q=P(a[7],-4.45,1.75);person(q[0],Y,q[1],{yaw:along(a[7])+Math.PI,coat:0x22242b,rim:{d:[-a[7].tx,.3,-a[7].tz]},pose:'smoke',ember:true,collar:true})
    q=P(a[7],-4.6,-1.7);person(q[0],Y,q[1],{yaw:along(a[7]),coat:0x3a1620,sex:'f',hat:'cloche',carry:'bag',rim:{d:[a[7].tx,.3,a[7].tz]}})
    q=P(a[7],-3.55,2.9);person(q[0],Y,q[1],{yaw:across(a[7],-1)+.5,coat:0x2c2a26,carry:'paper',rim:{d:[-a[7].tx,.3,-.6]},lean:-.03})
    // a walker into the rain, a pair coming the other way, a man alone at the parapet
    q=P(a[9],4.45,0);couple(q[0],Y,q[1],along(a[9])+Math.PI,{pose:'walk',umb:INK})
    q=P(a[3],5.22,.3);person(q[0],Y,q[1],{yaw:across(a[3]),coat:0x1a1c22,pose:'rail',collar:true})
    q=P(a[10],-4.3,.4);person(q[0],Y,q[1],{yaw:along(a[10]),sex:'f',coat:0x2b2230,hat:'cloche',umb:GARNET,pose:'walk'})

    // the porte-cochère: a doorman with his umbrella out, a couple just arrived, the cab that brought them
    person(191.3,11,-218.5,{yaw:Math.PI+.5,coat:0x33161c,hat:'peaked',hatCol:0x33161c,band:0xb8893c,umb:INK,hand:-1,rim:{d:[-.3,.3,1],k:.7}})
    couple(188.3,11,-219.5,0,{umb:null,his:0x16181e,hers:0x4a3f30,rim:{d:[0,.25,1],k:.7},carry:'bag',turn:.2})
    person(186.9,11,-218.9,{yaw:.5,coat:0x22252c,hat:'cap',cut:'jacket',carry:'case',rim:{d:[.2,.2,1],k:.7}})
    car(K.frame(185.4,11,-223.4,Math.atan2(-1,.08)),CABS.garnet)

    // two men under the lamp on the long curve, one with a light
    q=P(b[5],4.35,.42);const q2=P(b[5],4.2,-.42)
    person(q[0],Y,q[1],{yaw:face(...q,...q2),coat:0x26242a,collar:true,rim:{d:[b[5].nx,.9,b[5].nz],k:.9},ember:true})
    person(q2[0],Y,q2[1],{yaw:face(...q2,...q),coat:0x1b1d24,hat:'fedora',rim:{d:[b[5].nx,.9,b[5].nz],k:.9},carry:'paper'})
    q=P(b[1],4.3,0);person(q[0],Y,q[1],{yaw:along(b[1]),coat:0x2a2228,umb:NAVY,pose:'walk'})
    q=P(b[9],-4.4,0);person(q[0],Y,q[1],{yaw:along(b[9])+Math.PI,sex:'f',cut:'dress',coat:0x3a1a20,hat:'cloche',umb:CREAM,pose:'walk',carry:'bag'})

    // a couple at the west parapet under one garnet umbrella, looking down into the gorge
    q=P(c[7],-5.2,0);couple(q[0],Y,q[1],across(c[7],-1),{pose:'rail',umb:GARNET,hers:0x2b2230,his:0x15171c,turn:.1})
    q=P(c[11],4.3,0);person(q[0],Y,q[1],{yaw:along(c[11]),coat:0x1a2028,umb:INK,pose:'walk',carry:'case'})
    q=P(c[3],4.4,0);person(q[0],Y,q[1],{yaw:along(c[3])+Math.PI,coat:0x33291f,pose:'walk',collar:true})
    q=P(d[9],3.2,0);person(q[0],Y,q[1],{yaw:along(d[9])+Math.PI,sex:'f',coat:0x26242a,hat:'cloche',umb:CREAM,pose:'walk'})
    q=P(d[4],-3.75,0);person(q[0],Y,q[1],{yaw:across(d[4],-1),coat:0x1b1d24,pose:'rail',ember:true})

    // ── The rondel (y 11.3): the cab rank, the cinema steps, the kiosks ──
    const PY=11.3,cx=174,cz=-262
    for(const [z,spec] of[[-257.1,CABS.ochre],[-265.9,CABS.garnet]])car(K.frame(179.3,PY,z,Math.atan2(1,0)),spec)
    // a driver leans on his cab with a cigarette; a woman crosses to the rank
    person(178.15,PY,-259.5,{yaw:-Math.PI/2-.3,coat:0x2a2622,cut:'jacket',hat:'cap',lean:-.07,ember:true,rim:{d:[1,.4,.2],k:.6}})
    person(176.6,PY,-262.6,{yaw:Math.PI/2+.5,sex:'f',coat:0x2a2228,hat:'cloche',umb:CREAM,pose:'walk',carry:'bag'})
    // the Garnet's steps: the last house is letting out
    const G=11.55,gl={d:[1,.35,0],k:.55,c:0xb07a40}
    person(183.2,G,-263.7,{yaw:.25,coat:0x3a1620,sex:'f',cut:'dress',hat:'cloche',rim:gl,carry:'bag'})
    person(183.75,G,-262.95,{yaw:Math.PI+.35,coat:0x16181d,rim:gl,collar:true})
    person(182.9,G,-258.3,{yaw:-Math.PI/2,coat:0x26242a,rim:gl,pose:'smoke',ember:true})
    couple(183.6,G,-260.6,-Math.PI/2-.2,{umb:null,rim:gl,his:0x1b1d24,hers:0x45392b,turn:.25})
    person(182.6,G,-266.3,{yaw:-Math.PI/2+.4,coat:0x22252c,pose:'hail',rim:gl})
    // kiosk custom
    person(167.75,PY,-258.9,{yaw:face(167.75,-258.9,166.2,-257.5),coat:0x2b2a30,rim:{d:[-1,.3,.8]},carry:'case'})
    person(167.3,PY,-255.5,{yaw:face(167.3,-255.5,166.4,-257.3),coat:0x3a2a24,sex:'f',hat:'cloche',rim:{d:[-.4,.3,-1]},umb:NAVY})
    person(172.25,PY,-270.6,{yaw:face(172.25,-270.6,170.4,-269.7),coat:0x22252c,rim:{d:[-1,.3,.5]},pose:'smoke',ember:true})
    person(166.3,PY,-268.2,{yaw:face(166.3,-268.2,cx-30,cz-20),coat:0x1b1d24,umb:INK,collar:true})
  }

  // ── The Double Street and the Sink: the market's own crowd, placed by arcade.js ──
  {
    const folk=(market.arcadeFolk||[]).map(([x,y,z,coat,brolly])=>({x,y,z,coat,brolly}))
    // keep elbows out of each other's ribs
    for(let i=0;i<folk.length;i++)for(let j=0;j<i;j++){const a=folk[i],b=folk[j]
      if(Math.abs(a.y-b.y)<.5){let dx=a.x-b.x,dz=a.z-b.z,l=Math.hypot(dx,dz)
        if(l<.62){if(l<.01){dx=1;dz=0;l=1};a.x=b.x+dx/l*.62;a.z=b.z+dz/l*.62}}}
    folk.forEach((p,i)=>{
      // whoever stands near someone turns to them; the rest are walking the street
      let mate=null,best=1.7
      for(const o of folk)if(o!==p&&Math.abs(o.y-p.y)<.5){const l=Math.hypot(o.x-p.x,o.z-p.z);if(l<best){best=l;mate=o}}
      const r=rnd(),f=rnd()<.42,ns=p.x>-26&&p.z<-200   // the east strip runs north–south
      const walking=!mate&&r<.62
      const yaw=mate?face(p.x,p.z,mate.x,mate.z)+(rnd()-.5)*.5:walking?(ns?0:Math.PI/2)+(rnd()<.5?Math.PI:0)+(rnd()-.5)*.3:(ns?Math.PI/2:0)+(rnd()<.5?Math.PI:0)+(rnd()-.5)*.6
      const coat=f?pick([0x3a1a20,0x2c2838,0x24332f,0x40281c,0x26242a]):pick(WORK)
      const hat=f?pick(['scarf','scarf','cloche',null]):pick(['cap','cap','cap','fedora',null])
      const carry=rnd()<.4?(f?'basket':pick(['case','paper'])):null
      person(p.x,p.y,p.z,{yaw,coat,sex:f?'f':'m',cut:f?(rnd()<.5?'dress':'coat'):rnd()<.6?'jacket':'coat',hat,
        hatCol:hat==='scarf'?pick([0x5a2219,0x6b5a2e,0x2c4c52,0x8d8672]):undefined,
        umb:p.brolly?pick([VERM,TEAL,INK,INK,HONEY,0x8f8566,NAVY]):null,pose:walking?'walk':mate&&rnd()<.25?'smoke':'stand',
        ember:!!mate&&!p.brolly&&rnd()<.16,carry,s:.93+rnd()*.12,n:6})
    })
  }

  // ── The level streets between the towers (levels.js): each walker keeps the umbrella colour
  // that street gave them, and walks the way the street runs.
  for(const [p,q,c] of streets.levelFolk||[]){
    const dir=rnd()<.5?1:-1,f=rnd()<.45
    person(p[0],p[1],p[2],{yaw:Math.atan2((q[0]-p[0])*dir,(q[2]-p[2])*dir)+(rnd()-.5)*.3,coat:pick(f?[0x3a1620,0x2c2838,0x26242a]:WORK),sex:f?'f':'m',
      cut:f?'coat':rnd()<.5?'jacket':'coat',hat:f?pick(['scarf','cloche']):pick(['cap','fedora']),umb:blend(c,0x101218,.35),pose:rnd()<.75?'walk':'stand',
      carry:rnd()<.4?(f?'basket':'case'):null,s:.94+rnd()*.1,n:6})
  }

  // ── The Hollow's ledges: people on their way home, walking the ledge they stood on.
  for(const [x,y,z,coat,umb,nx,nz] of pit.hollowFolk||[]){const d=rnd()<.5?1:-1
    person(x,y,z,{yaw:Math.atan2(-nz*d,nx*d),coat:blend(coat,0x101218,.3),cut:rnd()<.5?'jacket':'coat',hat:'cap',umb:umb?0x1d2a3a:null,pose:'walk',carry:rnd()<.5?'case':null,n:6})}

  // ── The high rooms (crown.js): guests against the lit glass. No umbrellas up here, no rain.
  for(const [x,y,z,nx,nz,sc] of high.crownFolk||[]){const f=rnd()<.5,turn=(rnd()-.5)*1.6
    person(x+nx*.16,y,z+nz*.16,{yaw:Math.atan2(nx,nz)+(rnd()<.35?Math.PI:0)+turn,s:sc,coat:f?pick([0x2a0f16,0x101216,0x1a1c2a]):0x0d0e12,sex:f?'f':'m',cut:f?'dress':'coat',
      hat:f?(rnd()<.4?'cloche':null):null,pose:rnd()<.3?'smoke':'stand',ember:rnd()<.2,n:6})}

  // ── Thresholds. Where a street meets a tower it gets a mouth, so a cab leaves into the dark
  // and not into a wall. Faces were measured with life-probe.mjs.
  function mouth(x,y,z,nx,nz,w,h,lamp=true){
    const F=K.frame(x,y,z,Math.atan2(nx,nz)),stone=0x1d2433
    quad(F(-w/2,0,.04),F(w/2,0,.04),F(w/2,h,.04),F(-w/2,h,.04),0x020305)
    for(const g of[-1,1]){slab(F,g*(w/2+.3),h/2+.2,.2,.6,h+.4,.4,stone);slab(F,g*(w/2+.3),h+.52,.24,.76,.14,.5,0x7a5a2c)}
    slab(F,0,h+.3,.25,w+1.8,.6,.5,stone);slab(F,0,h+.68,.2,w+1.2,.16,.4,0x7a5a2c);slab(F,0,h+.02,.3,w,.05,.06,0xc8963f)
    if(lamp){slab(F,0,h+1.06,.22,.5,.52,.3,0xffd492);slab(F,0,h+1.4,.22,.72,.12,.42,0x7a5a2c);glow(...F(0,h+1,.5),2.4,0xffc98a,.7)}
  }
  mouth(123.22,11,-196,1,0,6.4,4.3,false);mouth(158.42,11,-201,-1,0,6.4,4.3,false)
  mouth(44.24,-51,-209,1,0,6.6,3.6);mouth(77.91,-51,-209,-1,0,6.6,3.6)
  mouth(130.09,-77,-205.2,1,0,6.8,3.6);mouth(158.41,-77,-208.7,-1,0,6.8,3.6)

  // The west tower's street door on the south pavement: where the fare comes out (see traffic).
  {const F=K.frame(123.22,11.15,-191.45,Math.PI/2),stone=0x1d2433
    quad(F(-.6,0,.05),F(.6,0,.05),F(.6,2.3,.05),F(-.6,2.3,.05),0xf0c080,true)
    for(const g of[-1,1])slab(F,g*.72,1.2,.12,.22,2.5,.24,stone)
    slab(F,0,2.5,.14,1.9,.24,.3,stone);slab(F,0,2.72,.4,2.2,.1,.9,0x7a5a2c);slab(F,0,2.64,.4,2,.06,.8,0xf6d39a)
    glow(...F(0,1.5,.7),2.2,0xffc98a,.5)}

  // ── Two lit rooms above the avenue: a couple out on a balcony, and across the street a man at
  // his open window, smoking. A lit pane, a stone surround, a slab on corbels and a brass rail.
  function bay(x,y,z,nx,nz,w,h,deep){
    const F=K.frame(x,y,z,Math.atan2(nx,nz)),stone=0x232a3a,brass=0x9a7434,W=w+1.3
    quad(F(-w/2,.1,.05),F(w/2,.1,.05),F(w/2,h,.05),F(-w/2,h,.05),0xf3c886,true)
    for(const g of[-1,1])slab(F,g*(w/2+.14),h/2+.1,.1,.28,h+.3,.2,stone)
    slab(F,0,h+.2,.12,w+.9,.3,.26,stone);slab(F,0,h+.42,.1,w+.4,.12,.2,0x7a5a2c)
    slab(F,0,-.02,deep/2,W,.2,deep,0x2a3142,true)
    for(const g of[-1,1]){slab(F,g*(W/2-.35),-.4,deep*.3,.3,.56,deep*.6,stone,true);slab(F,g*(W/2-.35),-.82,deep*.16,.24,.3,deep*.32,stone,true)}
    slab(F,0,-.14,deep+.01,W,.05,.03,0xc8963f)
    slab(F,0,1.02,deep-.05,W,.06,.07,brass)
    for(const g of[-1,1])slab(F,g*(W/2-.03),1.02,deep/2,.06,.06,deep,brass)
    const nb=Math.round(W/.27);for(let i=0;i<=nb;i++)slab(F,-W/2+.04+i*(W-.08)/nb,.55,deep-.05,.03,.9,.03,i%4?0x0b0c10:brass)
    glow(...F(0,h*.5,.6),2.4,0xffc98a,.4)
    return F
  }
  {
    let F=bay(158.15,24.6,-201.28,-1,0,2.2,2.7,1.1),q=F(.05,.08,.68)
    couple(q[0],q[1],q[2],Math.atan2(-1,0),{pose:'rail',umb:null,his:0x121318,hers:0x4a1620,turn:.3,rim:{d:[1,.1,0],k:.75,c:0xb07a40}})
    F=bay(123.11,25.3,-196,1,0,1.5,2.5,.6);q=F(.12,.08,.3)
    person(q[0],q[1],q[2],{yaw:Math.atan2(1,0)-.35,coat:0x16181d,hat:null,pose:'smoke',ember:true,lean:.04,rim:{d:[-1,.1,0],k:.75,c:0xb07a40}})
  }

  // ── The open causeways: a few people crossing between the towers in the rain ──
  {
    // [x0,z0,x1,z1,deck y,half width,from,to,people] — from/to bound the stretch that is open to the air
    for(const [x0,z0,x1,z1,y,half,s0,s1,n] of[[46,-387,46,-469,-44,3.5,3,65,5],[19,-209,109,-209,-51,4,27.5,56.5,4],[104,-202,266,-222,-77,4,28.5,52.5,4]]){
      const L=Math.hypot(x1-x0,z1-z0),ux=(x1-x0)/L,uz=(z1-z0)/L
      for(let i=0;i<n;i++){
        const s=s0+(s1-s0)*(i+.2+.6*rnd())/n,side=rnd()<.5?-1:1,t=side*(half-.75-rnd()*.25)
        const x=x0+ux*s-uz*t,z=z0+uz*s+ux*t,dir=rnd()<.5?1:-1,yaw=Math.atan2(ux*dir,uz*dir),r=rnd()
        if(r<.22)couple(x,y,z,yaw,{pose:'walk',umb:pick([INK,GARNET,NAVY]),hers:pick([0x3a1a20,0x2b2230,0x45392b])})
        else if(r<.36)person(x,y,z,{yaw:Math.atan2(-uz*side,ux*side),coat:pick(TOWN),pose:'rail',collar:true,ember:rnd()<.6})
        else person(x,y,z,{yaw,coat:pick(TOWN),sex:rnd()<.4?'f':'m',hat:rnd()<.4?'cloche':'fedora',umb:rnd()<.75?pick([INK,INK,NAVY,GARNET,CREAM,TEAL]):null,
          pose:'walk',carry:rnd()<.5?'case':null,collar:true})
      }
    }
  }

  // ── The terrace: two people already at the balustrade when you arrive ──
  couple(-5.6,-1.63,-2.6,Math.PI+.12,{pose:'rail',umb:INK,hers:0x4a1620,his:0x101216,turn:.16})
  if(!draw.tri)lifePending=true // the procedural build: ink() will schedule its hero rebuild
}

// ── Moving traffic ──────────────────────────────────────────────────────────────────────────────
// Each lane is a polyline; a car runs it at walking-traffic speed, vanishes into the far tower
// and, after a pause out of sight, comes round again. The rondel's cars circle as one rigid ring.
function lane(pts,y){
  const P=pts.map(([x,z])=>({x,z,s:0}))
  for(let i=1;i<P.length;i++)P[i].s=P[i-1].s+Math.hypot(P[i].x-P[i-1].x,P[i].z-P[i-1].z)
  return {P,y,len:P[P.length-1].s}
}
function straight(x0,z0,x1,z1,y,off,inset=9){
  const L=Math.hypot(x1-x0,z1-z0),ux=(x1-x0)/L,uz=(z1-z0)/L,p=s=>[x0+ux*s-uz*off,z0+uz*s+ux*off]
  return lane([p(-inset),p(L+inset)],y)
}
function curved(P,y,off,inset=9,flip=false){
  const a=P[0],b=P[P.length-1]
  let pts=[[a.x+a.nx*off-a.tx*inset,a.z+a.nz*off-a.tz*inset],...P.map(p=>[p.x+p.nx*off,p.z+p.nz*off]),[b.x+b.nx*off+b.tx*inset,b.z+b.nz*off+b.tz*inset]]
  if(flip)pts=pts.reverse()
  return lane(pts,y)
}
export const CABS={
  garnet:{body:0x561412,fender:0x0b0c10,taxi:true,glass:0x4a3418},
  bottle:{body:0x12332b,fender:0x0b0c10,taxi:true,glass:0x4a3418},
  ochre:{body:0x664512,fender:0x0b0c10,taxi:true,glass:0x4a3418},
  midnight:{body:0x141c2c,trim:0x9aa0a6},
  black:{body:0x121317,trim:0x9aa0a6},
  claret:{body:0x2e1016,trim:0x9a927c}
}
export function traffic(scene,u){
  const lamps=[],movers=[]
  // one car, or several on a ring, as a single painted mesh; its lamps go to the shared halo
  function fleet(build){
    const mine=[]
    const g=assemble(({quad})=>build(lifeKit({quad,glow:(x,y,z,r,c,i=1)=>mine.push([x,y,z,r,c,i])})),u)
    g.children.forEach(m=>m.geometry.computeBoundingSphere());ink(g)
    upgrade(painted(g),d=>build(lifeKit(d)))
    g.name='life-traffic';scene.add(g);return {g,mine}
  }
  const id=frame(0,0,0)
  // Put a group at arc length s on a lane, heading eased through each joint. turn: extra yaw.
  function place(g,L,s,turn=0,dy=0,side=0){
    const P=L.P;s=Math.max(0,Math.min(L.len,s))
    let i=1;while(i<P.length-1&&P[i].s<s)i++
    const a=P[i-1],b=P[i],k=(s-a.s)/(b.s-a.s||1),h=.9
    const j=k>.5?Math.min(P.length-1,i+1):Math.max(1,i-1),a2=P[j-1],b2=P[j]
    const w=k>.5?(k-.5)*h:(.5-k)*h,tx=(b.x-a.x)/(b.s-a.s||1)*(1-w)+(b2.x-a2.x)/(b2.s-a2.s||1)*w,tz=(b.z-a.z)/(b.s-a.s||1)*(1-w)+(b2.z-a2.z)/(b2.s-a2.s||1)*w
    const l=Math.hypot(tx,tz)||1
    g.position.set(a.x+(b.x-a.x)*k-tz/l*side,L.y+dy,a.z+(b.z-a.z)*k+tx/l*side);g.rotation.y=Math.atan2(-tz,tx)+turn
  }
  function runner(L,spec,speed,phase,rest){
    const {g,mine}=fleet(K=>K.car(id,{...spec,pool:true}))
    const period=L.len/speed+rest
    movers.push({g,mine,pose(t){place(g,L,(((t+phase)%period)+period)%period*speed)}})
  }
  // ── The fare. A cab draws up at the Crescent's south kerb and waits with its lamp lit. A couple
  // under one umbrella, and a man a few steps behind, come out of the west tower's street door,
  // walk to it and get in; it pulls away into the east tower. Then the minute begins again.
  // People are two rigid poses swapped at each footfall, with a small bob: one draw call each.
  {
    const s1=S1(),T0=64,kerb=curved(s1,11,2.25,7),stop=26.4
    const cab=fleet(K=>K.car(id,{...CABS.bottle,pool:true}))
    movers.push({...cab,pose(t){const c=((t%T0)+T0)%T0
      place(cab.g,kerb,c<9?stop*(1-(1-c/9)**2):c<37?stop:stop+(kerb.len-stop)*Math.min(1,(c-37)/9)**1.7)}})
    const walker=(build,off,from,sEnd,speed)=>{
      const L=curved(s1,11.15,off,1.2),f=[1,-1].map(st=>fleet(K=>build(K,st))),arrive=from+sEnd/speed,gone=arrive+1.5
      movers.push({g:f[0].g,mine:[],pose(t){const c=((t%T0)+T0)%T0,on=c>=from&&c<gone
        const k=Math.max(0,Math.min(1,(c-arrive)/1.5)),d=Math.min(sEnd,(c-from)*speed)+k*.8,A=Math.floor(d/.68)%2===0
        f[0].g.visible=on&&A;f[1].g.visible=on&&!A
        // the last steps turn off the pavement toward the cab's door
        for(const {g} of f){place(g,L,Math.min(sEnd,(c-from)*speed),Math.PI/2+k*1.2,.03*Math.abs(Math.sin(Math.PI*d/.68)),-k*.8);g.updateMatrixWorld(true)}
      }})
    }
    walker((K,st)=>{K.person(-.27,0,0,{coat:0x121318,umb:INK,share:1,pose:'walk',collar:true,step:st,rim:{d:[-1,.3,-.55],k:.45,c:0x9a5a28}})
      K.person(.27,0,0,{coat:WINE,sex:'f',hat:'cloche',pose:'walk',step:-st,s:.97,carry:'bag',roll:-.03,rim:{d:[-1,.3,-.55],k:.45,c:0x9a5a28}})},4.35,13,19.9,1.3)
    walker((K,st)=>K.person(0,0,0,{coat:0x1b1d24,pose:'walk',carry:'case',step:st,rim:{d:[-1,.3,-.55],k:.45,c:0x9a5a28}}),4.7,15.6,21.3,1.36)
  }
  // ── The rondel (Folk r3). The old ring of three cars circled at r 11.45 straight through the
  // Garnet's steps. Traffic now comes in from the north-east avenue, sweeps the north side of the
  // rondel away from the cinema and leaves by the west avenue: tower to tower, like every other lane.
  const SHOW=170,OUT=20   // a show lets out every SHOW seconds, OUT seconds into the cycle
  const s2b=S2b(),s3=S3()
  const round=(()=>{
    const pts=[],a=s3[s3.length-1],o3=-1.25,o2=1.75,z=s2b[s2b.length-1]
    pts.push([a.x+a.nx*o3+a.tx*7,a.z+a.nz*o3+a.tz*7])
    for(let i=s3.length-1;i>=1;i--)pts.push([s3[i].x+s3[i].nx*o3,s3[i].z+s3[i].nz*o3])
    for(let d=296;d>=206;d-=10){const r=d*Math.PI/180;pts.push([174+11.45*Math.cos(r),-262+11.45*Math.sin(r)])}
    for(let i=1;i<s2b.length;i++)pts.push([s2b[i].x+s2b[i].nx*o2,s2b[i].z+s2b[i].nz*o2])
    pts.push([z.x+z.nx*o2+z.tx*7,z.z+z.nz*o2+z.tz*7])
    return lane(pts,11)
  })()
  // arc length of the lane point nearest (x,z)
  const nearestS=(L,x,z)=>{let best=1e9,at=0
    for(let i=1;i<L.P.length;i++){const p=L.P[i-1],q=L.P[i],n=Math.max(1,Math.ceil((q.s-p.s)/.25))
      for(let j=0;j<=n;j++){const k=j/n,d=Math.hypot(p.x+(q.x-p.x)*k-x,p.z+(q.z-p.z)*k-z);if(d<best){best=d;at=p.s+(q.s-p.s)*k}}}
    return at}
  const cyc=t=>((t%SHOW)+SHOW)%SHOW
  // through traffic, locked to the show clock so it never meets a cab standing for a fare
  for(const [spec,start,speed] of[[CABS.midnight,3,3.7],[CABS.ochre,96,3.5],[CABS.garnet,126,3.9],[CABS.claret,150,3.4]]){
    const {g,mine}=fleet(K=>K.car(id,{...spec,pool:true}))
    movers.push({g,mine,pose(t){const c=cyc(t-start);place(g,round,c*speed);g.position.y=c*speed<round.len?round.y:-4000}})
  }
  // ── The Garnet lets out. A small crowd comes through the doors, crosses the steps and thins away
  // down the three avenues; two parties wait at the north-east kerb with an arm up, and a cab comes
  // for each. Then the square is quiet until the next house. The whole crowd is instanced: ten
  // small meshes (pose × footfall), drawn only while someone is using them.
  {
    const hailAt=p=>{const q=s3[0],sx=q.tx,sz=q.tz;return[q.x+q.nx*p[0]+sx*p[1],q.z+q.nz*p[0]+sz*p[1]]}
    const stopS=nearestS(round,...hailAt([-1.25,5.2]))
    for(const [spec,ta] of[[CABS.bottle,OUT+47],[CABS.ochre,OUT+74]]){
      const {g,mine}=fleet(K=>K.car(id,{...spec,pool:true}))
      movers.push({g,mine,pose(t){const c=cyc(t),k=(c-(ta-11))/11,l=(c-ta-7)/17
        place(g,round,k<1?stopS*(1-(1-Math.max(0,k))**2):l<0?stopS:stopS+(round.len-stopS)*Math.min(1,l)**1.7)
        g.position.y=k>0&&l<1?round.y:-4000}})
    }
    // one flank only: a strip of marquee light down the side of the coat, never a lit back
    const rimBack={d:[1,.3,-.55],k:.42,c:0x9a5a28}
    const KIT={
      m:st=>K=>K.person(0,0,0,{coat:0x15171c,pose:'walk',collar:true,step:st,rim:rimBack}),
      f:st=>K=>K.person(0,0,0,{coat:0x26101a,sex:'f',cut:'dress',hat:'cloche',pose:'walk',step:st,carry:'bag',rim:rimBack}),
      mu:st=>K=>K.person(0,0,0,{coat:0x1a1c22,pose:'walk',umb:INK,step:st,carry:'case',rim:rimBack}),
      fu:st=>K=>K.person(0,0,0,{coat:0x211a26,sex:'f',hat:'cloche',pose:'walk',umb:GARNET,step:st,rim:rimBack}),
      hail:()=>K=>K.person(0,0,0,{coat:0x1b1d24,pose:'hail',collar:true,rim:{d:[-1,.3,.35],k:.4,c:0x9a5a28}}),
      wait:()=>K=>K.person(0,0,0,{coat:0x26101a,sex:'f',hat:'cloche',carry:'bag',rim:{d:[-1,.3,.35],k:.4,c:0x9a5a28}})
    }
    const CAP=16,mesh={}
    for(const [key,make] of Object.entries(KIT))for(const st of key==='hail'||key==='wait'?[1]:[1,-1]){
      const src=assemble(({quad})=>make(st)(lifeKit({quad,glow(){}})),u);ink(src)
      const m0=src.children[0],mat=m0.material
      // the painted material, taught to stand each instance where its matrix says; paint stays on the cloth
      mat.vertexShader=mat.vertexShader.replace('vec4 pos=modelMatrix*vec4(assetP,1.);',
        'worldN=mat3(modelMatrix)*mat3(instanceMatrix)*normal;\n   hue*=instanceColor;\n   vec4 pos=modelMatrix*instanceMatrix*vec4(assetP,1.);')
      const im=new T.InstancedMesh(m0.geometry,mat,CAP)
      im.setColorAt(0,new T.Color(1,1,1));im.count=0;im.visible=false;im.frustumCulled=false;im.name='life-traffic'
      scene.add(im);mesh[key+st]=im
      upgrade(im,d=>make(st)(lifeKit(d)))
    }
    // A way through the square: [x,y,z] points; s is filled in below.
    const way=pts=>{const P=pts.map(([x,y,z])=>({x,y,z,s:0}));for(let i=1;i<P.length;i++)P[i].s=P[i-1].s+Math.hypot(P[i].x-P[i-1].x,P[i].z-P[i-1].z);return P}
    const pave=(S,off,i0,i1)=>{const o=[],d=i1>i0?1:-1;for(let i=i0;i!==i1+d;i+=d)o.push([S[i].x+S[i].nx*off,11.15,S[i].z+S[i].nz*off]);return o}
    const s2a=S2a(),G=11.55,PY=11.3
    const south=way([[187.7,G,-257.6],[184,G,-256.2],[180.75,G,-254.3],[180.2,PY,-254.2],[178.4,PY,-253.2],...pave(s2a,3.5,12,2),[190.1,11.15,-220.6],[190,11.15,-216.3]])
    const west=way([[187.7,G,-260.3],[185.9,G,-258.9],[183.2,G,-259.3],[180.75,G,-261.2],[180.2,PY,-261.2],[177.4,PY,-261.3],[170,PY,-262.7],[163.6,PY,-262.2],...pave(s2b,-3.7,0,14),[136.3,11.15,-296.5]])
    const north=way([[187.7,G,-264.4],[184,G,-266.5],[180.75,G,-269],[180.2,PY,-269.1],[178.7,PY,-270.4],...pave(s3,-2.85,0,12),[209.15,11.15,-292]])
    const kerb=(s,off=-2.75)=>{const h=hailAt([off,s]);return way([[187.7,G,-264.4],[184,G,-266.5],[180.75,G,-269],[180.2,PY,-269.1],[178.7,PY,-270.6],[h[0],11.15,h[1]]])}
    // [way, kind, leaves the door at, pace, drift to one side, coat tint, boards at]
    const C=(r,g,b)=>new T.Color(r,g,b),plain=C(1,1,1),wine=C(1.08,.92,.92),blue=C(.9,.96,1.1),umber=C(1.06,1,.92)
    const folk=[
      [south,'m',0,1.34,.28,plain],[south,'f',0,1.34,-.28,plain],[south,'mu',7.5,1.22,0,blue],[south,'f',13,1.4,.2,umber],[south,'m',19.5,1.5,-.15,umber],
      [west,'fu',2.5,1.2,0,plain],[west,'m',6,1.42,.3,blue],[west,'mu',11,1.3,-.25,plain],[west,'f',11,1.3,.3,wine],[west,'m',22,1.25,0,plain],
      [north,'m',4,1.45,0,umber],[north,'fu',15,1.18,.1,wine],[north,'f',20.5,1.3,-.2,blue],
      [kerb(4.6),'m',1.5,1.3,0,plain,OUT+50],[kerb(5.5),'f',1.5,1.3,0,wine,OUT+51],
      [kerb(7.1),'m',9,1.36,0,blue,OUT+77],[kerb(8),'f',16.5,1.25,0,plain,OUT+78.5]
    ]
    const M=new T.Matrix4(),E=new T.Euler(),Qn=new T.Quaternion(),V=new T.Vector3(),Sc=new T.Vector3()
    const upS3=Math.atan2(s3[0].tx-.35*s3[0].nx,s3[0].tz-.35*s3[0].nz)
    let shown=false
    movers.push({g:new T.Group(),mine:[],pose(t){
      const c=cyc(t)-OUT,live=c>=0&&c<112
      if(!live&&!shown)return
      for(const k in mesh)mesh[k].count=0
      if(live)folk.forEach(([P,kind,t0,pace,side,tint,board],i)=>{
        const len=P[P.length-1].s,d=(c-t0)*pace
        if(d<0||(board==null&&d>=len)||(board!=null&&c+OUT>=board))return
        const dd=Math.min(d,len);let j=1;while(j<P.length-1&&P[j].s<dd)j++
        const a=P[j-1],b=P[j],k=(dd-a.s)/(b.s-a.s||1),tx=(b.x-a.x)/(b.s-a.s||1),tz=(b.z-a.z)/(b.s-a.s||1)
        const stood=d>=len,walk=!stood
        const im=mesh[stood?(kind==='m'||kind==='mu'?'hail1':'wait1'):kind+(Math.floor(d/.68+i*.37)%2?-1:1)]
        if(!im||im.count>=CAP)return
        const sz=.94+.1*((i*7)%5)/4
        V.set(a.x+(b.x-a.x)*k-tz*side,a.y+(b.y-a.y)*k+(walk?.03*Math.abs(Math.sin(Math.PI*(d/.68+i*.37))):0),a.z+(b.z-a.z)*k+tx*side)
        Qn.setFromEuler(E.set(0,stood?upS3:Math.atan2(tx,tz),0))
        M.compose(V,Qn,Sc.set(sz,sz,sz));im.setMatrixAt(im.count,M);im.setColorAt(im.count,tint);im.count++
      })
      shown=false
      for(const k in mesh){const im=mesh[k];im.visible=im.count>0;shown=shown||im.visible
        if(im.visible){im.instanceMatrix.needsUpdate=true;im.instanceColor.needsUpdate=true}}
    }})
  }
  // The Crescent's west reach, tower to tower.
  const s1=S1()
  runner(curved(s1,11,-1.75,7,true),CABS.black,3.2,14,11)
  // The open causeways (the Belfry crossing is a footway: it starts as a ledge, so no cars).
  runner(straight(37.5,-209,84.5,-209,-51,1.8,0),CABS.garnet,4.2,0,6)
  runner(straight(84.5,-209,37.5,-209,-51,1.8,0),CABS.claret,3.8,9,9)
  runner(straight(122.86,-204.33,165.54,-209.6,-77,1.8,0),CABS.black,4.6,11,5)
  runner(straight(165.54,-209.6,122.86,-204.33,-77,1.8,0),CABS.bottle,4.2,30,7)

  // All moving lamps share one additive draw call; centres are rewritten each frame.
  const count=movers.reduce((n,m)=>n+m.mine.length,0)
  const hg=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2));hg.instanceCount=count
  const centres=new Float32Array(count*4),tints=new Float32Array(count*4)
  let k=0;for(const m of movers)for(const [,,,r,c,i] of m.mine){centres[k*4+3]=r;tints.set([(c>>16&255)/255,(c>>8&255)/255,(c&255)/255,i],k*4);k++}
  const centre=new T.InstancedBufferAttribute(centres,4);centre.setUsage(T.DynamicDrawUsage)
  hg.setAttribute('centerRadius',centre);hg.setAttribute('radiance',new T.InstancedBufferAttribute(tints,4))
  const glowMesh=new T.Mesh(hg,halo(u));glowMesh.frustumCulled=false;glowMesh.name='life-traffic';scene.add(glowMesh)

  let last=NaN
  function update(){
    const t=u.clock?.value??0
    if(t===last)return
    last=t
    let k=0
    for(const m of movers){
      m.pose(t);m.g.updateMatrixWorld(true)
      const e=m.g.matrixWorld.elements
      for(const [x,y,z] of m.mine){
        centres[k]=e[0]*x+e[4]*y+e[8]*z+e[12];centres[k+1]=e[1]*x+e[5]*y+e[9]*z+e[13];centres[k+2]=e[2]*x+e[6]*y+e[10]*z+e[14];k+=4}
    }
    centre.needsUpdate=true
  }
  update()
  const before=scene.onBeforeRender
  scene.onBeforeRender=function(...a){update();before?.apply(this,a)}
  return {movers,update}
}
