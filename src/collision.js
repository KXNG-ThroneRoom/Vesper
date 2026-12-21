// Swept-sphere collision for the glider against the static city.
// Solids are the oriented boxes of every batch; arches, spires and bridge decks are loose triangles.
// Both are convex, so one routine sweeps either: step to the plane facing the nearest point, repeat.
import * as T from 'three'

import {district} from './district.js'
const GROUND=district.ground
// Boxes need this much body to count: longest, middle and thinnest side in metres.
const LONG=2.5,MID=1.2,THIN=.14
// Triangles need this much area and this much width across their longest edge.
const FACE=1.5,WIDTH=.6
// Anything that stays this close inside a larger solid is paint on its surface, not an obstacle.
const SKIN=.75
// Nothing may crowd the opening shot: chase camera (0,2,-2) to pilot (0,0,-10).
const CLEAR=2.4
// r8: the old straight's clearance envelope (a 480 m solid box over the rails, there whether or not
// a train was) is gone. The express is solid itself, car by car, while it moves (src/movers.js).

// r7-roads: tunnel bores. Oriented boxes the roads cut through towers (src/roads.js fills the list):
// {c, dir:[x,z], hl, hw, slope, lo, hi}. A solid that meets a bore is ignored while the sphere's
// centre is inside it (or within REACH of either mouth, along the bore); the tunnel lining stays solid.
// Optional fields: arch (the top falls by arch*l² across the void, l = offset from its axis),
// reach (overrides REACH), only (the void applies only to solids drawn with that material define,
// e.g. 'AVENUE' for the vaulted tower bases over the tram avenue, src/avenue.js).
export const voids=[]
// r7-roads: the train loop's bore through the West Tower (x -274..-262, y -42..-26, z -384.5..-329.5),
// in the same form, so the glider can follow the train through it.
voids.push({c:[-268,-42,-357],dir:[0,1],hl:27.5,hw:6,slope:0,lo:0,hi:16})
const REACH=3.2
// tag: the solid's tag ('' for most); undefined tests every void (the lining check).
function inVoid(x,y,z,grow=0,tag){
  for(const v of voids){
    if(tag!==undefined&&v.only&&v.only!==tag)continue
    const dx=x-v.c[0],dz=z-v.c[2],s=dx*v.dir[0]+dz*v.dir[1],l=dz*v.dir[0]-dx*v.dir[1]
    if(Math.abs(s)>v.hl+(v.reach??REACH)||Math.abs(l)>v.hw+grow)continue
    const y0=v.c[1]+v.slope*s
    if(y>y0+v.lo-grow&&y<y0+v.hi-(v.arch||0)*l*l+grow)return true
  }
  return false
}
function meetsVoid(b,tag){
  for(const v of voids){
    if(v.only&&v.only!==tag)continue
    const ex=Math.abs(v.dir[0])*v.hl+Math.abs(v.dir[1])*v.hw,ez=Math.abs(v.dir[1])*v.hl+Math.abs(v.dir[0])*v.hw
    const ylo=v.c[1]+v.lo-Math.abs(v.slope)*v.hl,yhi=v.c[1]+v.hi+Math.abs(v.slope)*v.hl
    const [x0,x1]=boxBound(b,0),[y0,y1]=boxBound(b,1),[z0,z1]=boxBound(b,2)
    if(x1>v.c[0]-ex&&x0<v.c[0]+ex&&y1>ylo&&y0<yhi&&z1>v.c[2]-ez&&z0<v.c[2]+ez)return true
  }
  return false
}

// Scratch shared by the sweep: origin, unit heading, radius, best hit so far, nearest point.
let ox,oy,oz,ux,uy,uz,rad,best,hit,hx,hy,hz,qx,qy,qz,deep

// Box: centre, three unit axes, three half sizes. A centre inside is pushed out to the nearest face.
function nearBox(b,i,px,py,pz){
  const dx=px-b[i],dy=py-b[i+1],dz=pz-b[i+2]
  let slack=Infinity,face=0,push=0
  qx=b[i];qy=b[i+1];qz=b[i+2];deep=true
  for(let k=0;k<3;k++){
    const a=i+3+k*3,h=b[i+12+k],d=dx*b[a]+dy*b[a+1]+dz*b[a+2]
    let c=d
    if(d>h){c=h;deep=false}
    else if(d<-h){c=-h;deep=false}
    else if(h-Math.abs(d)<slack){slack=h-Math.abs(d);face=a;push=d<0?-slack:slack}
    qx+=c*b[a];qy+=c*b[a+1];qz+=c*b[a+2]
  }
  if(deep){qx+=push*b[face];qy+=push*b[face+1];qz+=push*b[face+2]}
}

// Triangle: corner a and the edges ab, ac. Nearest point by Voronoi region, as a + ab*v + ac*w.
function nearTri(f,i,px,py,pz){
  const ax=f[i],ay=f[i+1],az=f[i+2],bx=f[i+3],by=f[i+4],bz=f[i+5],cx=f[i+6],cy=f[i+7],cz=f[i+8]
  const x=px-ax,y=py-ay,z=pz-az,bc=bx*cx+by*cy+bz*cz
  const d1=bx*x+by*y+bz*z,d2=cx*x+cy*y+cz*z
  const d3=d1-(bx*bx+by*by+bz*bz),d4=d2-bc,d5=d1-bc,d6=d2-(cx*cx+cy*cy+cz*cz)
  let v=0,w=0
  if(d1<=0&&d2<=0);
  else if(d3>=0&&d4<=d3)v=1
  else if(d6>=0&&d5<=d6)w=1
  else{
    const va=d3*d6-d5*d4,vb=d5*d2-d1*d6,vc=d1*d4-d3*d2
    if(vc<=0&&d1>=0&&d3<=0)v=d1/(d1-d3)
    else if(vb<=0&&d2>=0&&d6<=0)w=d2/(d2-d6)
    else if(va<=0&&d4>=d3&&d5>=d6){w=(d4-d3)/(d4-d3+d5-d6);v=1-w}
    else{const k=1/(va+vb+vc);v=vb*k;w=vc*k}
  }
  qx=ax+bx*v+cx*w;qy=ay+by*v+cy*w;qz=az+bz*v+cz*w;deep=false
}

// A convex shape lies wholly behind the plane through its nearest point, so the sphere may run
// straight to that plane. Flat faces land in one step, edges and corners in a few.
// Heading away from the plane can never hit, which is also what lets a glider leave an overlap.
function sweep(near,data,i,t=0){
  for(let step=0;;step++){
    const px=ox+ux*t,py=oy+uy*t,pz=oz+uz*t
    near(data,i,px,py,pz)
    let nx=px-qx,ny=py-qy,nz=pz-qz
    const d=Math.hypot(nx,ny,nz)
    if(d<1e-9){nx=-ux;ny=-uy;nz=-uz}
    else{const s=(deep?-1:1)/d;nx*=s;ny*=s;nz*=s}
    const gap=(deep?-d:d)-rad,closing=-(nx*ux+ny*uy+nz*uz)
    if(closing<1e-6)return
    if(gap<1e-3||step===15){best=t;hit=true;hx=nx;hy=ny;hz=nz;return}
    t+=gap/closing
    if(t>best)return
  }
}

// Bounding-volume tree over [min xyz, max xyz] sixes. Returns query(min xyz, max xyz, visit).
// Node: bounds, then first and last item for a leaf, or the far child and 0.
function tree(bounds){
  const count=bounds.length/6,order=new Uint32Array(count),list=[],stack=[]
  for(let i=0;i<count;i++)order[i]=i
  function grow(lo,hi){
    const at=list.length,lim=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]
    for(let i=lo;i<hi;i++)for(let k=0,b=order[i]*6;k<3;k++){
      lim[k]=Math.min(lim[k],bounds[b+k]);lim[k+3]=Math.max(lim[k+3],bounds[b+k+3])
    }
    list.push(...lim,lo,hi)
    if(hi-lo<=4)return
    let axis=0
    for(let k=1;k<3;k++)if(lim[k+3]-lim[k]>lim[axis+3]-lim[axis])axis=k
    const centre=lim[axis]+lim[axis+3]
    let mid=lo
    for(let i=lo;i<hi;i++){
      const id=order[i]
      if(bounds[id*6+axis]+bounds[id*6+axis+3]<centre){order[i]=order[mid];order[mid++]=id}
    }
    if(mid===lo||mid===hi)mid=lo+hi>>1
    grow(lo,mid)
    list[at+6]=list.length;list[at+7]=0
    grow(mid,hi)
  }
  if(count)grow(0,count)
  const nodes=new Float32Array(list)
  return(x0,y0,z0,x1,y1,z1,visit)=>{
    if(count)stack.push(0)
    while(stack.length){
      const a=stack.pop()
      if(nodes[a]>x1||nodes[a+3]<x0||nodes[a+1]>y1||nodes[a+4]<y0||nodes[a+2]>z1||nodes[a+5]<z0)continue
      const end=nodes[a+7]
      if(end)for(let i=nodes[a+6];i<end;i++)visit(order[i])
      else stack.push(nodes[a+6],a+8)
    }
  }
}

// Flatten equal-length records and index them by their bounds.
function packBoxes(items){
  const count=items.length,data=new Float32Array(count*15),bounds=new Float32Array(count*6)
  for(let i=0;i<count;i++){
    const b=items[i];data.set(b,i*15)
    for(let k=0;k<3;k++){
      const r=Math.abs(b[3+k])*b[12]+Math.abs(b[6+k])*b[13]+Math.abs(b[9+k])*b[14]
      bounds[i*6+k]=b[k]-r-.01;bounds[i*6+k+3]=b[k]+r+.01
    }
  }
  return {data,query:tree(bounds)}
}
// Faces hold a corner and two edges: bounds as triBound computed them.
function packFaces(items){
  const count=items.length,data=new Float32Array(count*9),bounds=new Float32Array(count*6)
  for(let i=0;i<count;i++){
    const f=items[i];data.set(f,i*9)
    for(let k=0;k<3;k++){
      bounds[i*6+k]=f[k]+Math.min(0,f[3+k],f[6+k])-.01
      bounds[i*6+k+3]=f[k]+Math.max(0,f[3+k],f[6+k])+.01
    }
  }
  return {data,query:tree(bounds)}
}
const boxBound=(b,k)=>{
  const r=Math.abs(b[3+k])*b[12]+Math.abs(b[6+k])*b[13]+Math.abs(b[9+k])*b[14]
  return [b[k]-r,b[k]+r]
}
const triBound=(f,k)=>[f[k]+Math.min(0,f[3+k],f[6+k]),f[k]+Math.max(0,f[3+k],f[6+k])]

const volume=b=>b[12]*b[13]*b[14]
// Is the point inside box b grown by the skin? (explicit axes: the sweep's hot test)
function holds(b,x,y,z){
  const dx=x-b[0],dy=y-b[1],dz=z-b[2]
  if(Math.abs(dx*b[3]+dy*b[4]+dz*b[5])>b[12]+SKIN)return false
  if(Math.abs(dx*b[6]+dy*b[7]+dz*b[8])>b[13]+SKIN)return false
  if(Math.abs(dx*b[9]+dy*b[10]+dz*b[11])>b[14]+SKIN)return false
  return true
}
const points=f=>[f[0],f[1],f[2],f[0]+f[3],f[1]+f[4],f[2]+f[5],f[0]+f[6],f[1]+f[7],f[2]+f[8]]
// sqrt(3)*SKIN rounded up: the farthest a point inside the skin-grown oriented box can sit
// from the plain axis-aligned bounds.
const CULL=1.31
function bqFaceCull(f,bo,A){
  return f[0]<A[bo]-CULL||f[0]>A[bo+3]+CULL||f[1]<A[bo+1]-CULL||f[1]>A[bo+4]+CULL||f[2]<A[bo+2]-CULL||f[2]>A[bo+5]+CULL
}

// The buried test runs once per box and once per painted triangle (hundreds of thousands),
// so it reads the boxes from one flat double array and keeps its state in module scratch:
// no per-shape allocation and no pointer chase through one small array per box.
let bqData=null,bqBoxes=null,bqSelf=-1,bqSize=0,bqFace=null,bqInside=false
function buriedVisit(j){
  if(bqInside)return
  const o=j*15,D=bqData
  if(bqFace){
    // A painted quad: its corners a, a+ab, a+ac must all lie inside candidate j.
    // (Self is -1 and size is 0, so every candidate whose bounds overlap is tested.)
    const f=bqFace
    // Cheap axis-aligned reject first: a corner inside the skin-grown oriented box is always
    // within sqrt(3)*SKIN of the plain AABB, so this can only skip candidates that would fail.
    const bo=j*6,A=bqBoxes
    if(bqFaceCull(f,bo,A))return
    const qx0=D[o],qy0=D[o+1],qz0=D[o+2]
    const x0=D[o+3],x1=D[o+4],x2=D[o+5],y0=D[o+6],y1=D[o+7],y2=D[o+8],z0=D[o+9],z1=D[o+10],z2=D[o+11]
    const hx=D[o+12]+SKIN,hy=D[o+13]+SKIN,hz=D[o+14]+SKIN
    let dx=f[0]-qx0,dy=f[1]-qy0,dz=f[2]-qz0
    if(Math.abs(dx*x0+dy*x1+dz*x2)>hx)return
    if(Math.abs(dx*y0+dy*y1+dz*y2)>hy)return
    if(Math.abs(dx*z0+dy*z1+dz*z2)>hz)return
    dx=f[0]+f[3]-qx0;dy=f[1]+f[4]-qy0;dz=f[2]+f[5]-qz0
    if(Math.abs(dx*x0+dy*x1+dz*x2)>hx)return
    if(Math.abs(dx*y0+dy*y1+dz*y2)>hy)return
    if(Math.abs(dx*z0+dy*z1+dz*z2)>hz)return
    dx=f[0]+f[6]-qx0;dy=f[1]+f[7]-qy0;dz=f[2]+f[8]-qz0
    if(Math.abs(dx*x0+dy*x1+dz*x2)>hx)return
    if(Math.abs(dx*y0+dy*y1+dz*y2)>hy)return
    if(Math.abs(dx*z0+dy*z1+dz*z2)>hz)return
    bqInside=true
    return
  }
  // A box being tested: only larger candidates (or equal volume with a lower index) count.
  if(j===bqSelf)return
  const v=(D[o+12]*D[o+13])*D[o+14]
  if(v<bqSize||(v===bqSize&&j>bqSelf))return
  const s=bqSelf*15
  const c0=D[s],c1=D[s+1],c2=D[s+2],x0=D[s+3],x1=D[s+4],x2=D[s+5],y0=D[s+6],y1=D[s+7],y2=D[s+8],z0=D[s+9],z1=D[s+10],z2=D[s+11],h0=D[s+12],h1=D[s+13],h2=D[s+14]
  const qx0=D[o],qy0=D[o+1],qz0=D[o+2]
  const ax=D[o+3],ay=D[o+4],az=D[o+5],bx=D[o+6],by=D[o+7],bz=D[o+8],cx=D[o+9],cy=D[o+10],cz=D[o+11]
  const hx=D[o+12]+SKIN,hy=D[o+13]+SKIN,hz=D[o+14]+SKIN
  for(let m=0;m<8;m++){
    const a=m&1?1:-1,b=m&2?1:-1,c=m&4?1:-1
    const px=c0+a*h0*x0+b*h1*y0+c*h2*z0,py=c1+a*h0*x1+b*h1*y1+c*h2*z1,pz=c2+a*h0*x2+b*h1*y2+c*h2*z2
    const dx=px-qx0,dy=py-qy0,dz=pz-qz0
    if(Math.abs(dx*ax+dy*ay+dz*az)>hx)return
    if(Math.abs(dx*bx+dy*by+dz*bz)>hy)return
    if(Math.abs(dx*cx+dy*cy+dz*cz)>hz)return
  }
  bqInside=true
}

// Does the shape keep clear of the opening shot?
function open(near,item){
  for(let s=0;s<=1;s+=.125){
    const y=2-2*s,z=-2-8*s
    near(item,0,0,y,z)
    if(deep||Math.hypot(qx,qy-y,qz-z)<CLEAR)return false
  }
  return true
}

// opts.skip: objects whose subtrees are left out (r8: the south skyline gets its own world, so its
// collision can switch with its visibility; architecture.js).
// opts.all: keep boxes of any size (proxy worlds, src/undercity.js: every proxy is meant to be solid).
export function createWorld(scene,opts={}){
  scene.updateMatrixWorld(true)
  const boxes=[],tags=[],faces=[],kept=[]
  const m=new T.Matrix4(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
  // A unit cube under m is an oriented box. Rails, posts, trims and ornaments are too slight to keep.
  function block(e,tag=''){
    const s0=Math.hypot(e[0],e[1],e[2]),s1=Math.hypot(e[4],e[5],e[6]),s2=Math.hypot(e[8],e[9],e[10])
    let thin=s0,mid=s1,long=s2
    if(thin>mid){const t=thin;thin=mid;mid=t}
    if(mid>long){const t=mid;mid=long;long=t}
    if(thin>mid){const t=thin;thin=mid;mid=t}
    if(!opts.all&&(long<LONG||mid<MID||thin<THIN))return
    boxes.push([e[12],e[13],e[14],
      e[0]/s0,e[1]/s0,e[2]/s0,e[4]/s1,e[5]/s1,e[6]/s1,e[8]/s2,e[9]/s2,e[10]/s2,
      s0/2,s1/2,s2/2])
    tags.push(tag)
  }
  const visit=(o,f)=>{if(opts.skip?.has(o))return;f(o);for(const c of o.children)visit(c,f)}
  visit(scene,o=>{
    if(o.isInstancedMesh){
      if(o.geometry.type!=='BoxGeometry')return
      const tag=o.material?.defines?.AVENUE?'AVENUE':''
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,m)
        block(m.premultiply(o.matrixWorld).elements,tag)
      }
    }else if(o.isMesh&&o.geometry.getAttribute('tint')){
      // Painted quads. The sky, the paving and the halos carry no tint and are passed over.
      // r7-roads: tunnel lining (userData.lining) lies inside the towers: never buried, finer kept.
      // Inlined world transform, edges and cross product: this reads every painted vertex once.
      const at=o.geometry.getAttribute('position'),arr=at.array,count=at.count
      const e=o.matrixWorld.elements,lining=!!o.parent?.userData.lining||!!o.userData.lining
      const area=lining?.4:FACE,e3=e[3],e7=e[7],e11=e[11],e15=e[15]
      for(let i=0;i<count;i+=3){
        const j=i*3
        const p0=arr[j],p1=arr[j+1],p2=arr[j+2]
        const q0=arr[j+3],q1=arr[j+4],q2=arr[j+5]
        const r0=arr[j+6],r1=arr[j+7],r2=arr[j+8]
        const w0=1/(e3*p0+e7*p1+e11*p2+e15)
        const ax=(e[0]*p0+e[4]*p1+e[8]*p2+e[12])*w0
        const ay=(e[1]*p0+e[5]*p1+e[9]*p2+e[13])*w0
        const az=(e[2]*p0+e[6]*p1+e[10]*p2+e[14])*w0
        const w1=1/(e3*q0+e7*q1+e11*q2+e15)
        const bx=(e[0]*q0+e[4]*q1+e[8]*q2+e[12])*w1-ax
        const by=(e[1]*q0+e[5]*q1+e[9]*q2+e[13])*w1-ay
        const bz=(e[2]*q0+e[6]*q1+e[10]*q2+e[14])*w1-az
        const w2=1/(e3*r0+e7*r1+e11*r2+e15)
        const cx=(e[0]*r0+e[4]*r1+e[8]*r2+e[12])*w2-ax
        const cy=(e[1]*r0+e[5]*r1+e[9]*r2+e[13])*w2-ay
        const cz=(e[2]*r0+e[6]*r1+e[10]*r2+e[14])*w2-az
        const nx=by*cz-bz*cy,ny=bz*cx-bx*cz,nz=bx*cy-by*cx
        const twice=Math.sqrt(nx*nx+ny*ny+nz*nz)
        if(twice<area*2)continue
        const bl=Math.sqrt(bx*bx+by*by+bz*bz),cl=Math.sqrt(cx*cx+cy*cy+cz*cz)
        const dx=bx-cx,dy=by-cy,dz=bz-cz
        if(twice<WIDTH*Math.max(bl,cl,Math.sqrt(dx*dx+dy*dy+dz*dz)))continue
        const tri=[ax,ay,az,bx,by,bz,cx,cy,cz]
        if(lining&&inVoid(ax+(bx+cx)/3,ay+(by+cy)/3,az+(bz+cz)/3,2))kept.push(tri)
        else if(twice>=FACE*2)faces.push(tri)
      }
    }
  })

  // Windows, cornices, floodlight washes, light pools: whatever hugs a larger solid goes.
  const rough=packBoxes(boxes)
  const flat=new Float64Array(boxes.length*15),aabbs=new Float64Array(boxes.length*6)
  for(let i=0;i<boxes.length;i++){
    const b=boxes[i];flat.set(b,i*15)
    for(let k=0;k<3;k++){
      const r=Math.abs(b[3+k])*b[12]+Math.abs(b[6+k])*b[13]+Math.abs(b[9+k])*b[14]
      aabbs[i*6+k]=b[k]-r;aabbs[i*6+k+3]=b[k]+r
    }
  }
  bqData=flat;bqBoxes=aabbs
  function buriedBox(q,self){
    bqFace=null;bqSelf=self;bqSize=volume(boxes[self]);bqInside=false
    // The query stands on the tested box's -1,-1,-1 corner (the first of corners()), as before.
    const x=q[0]-q[12]*q[3]-q[13]*q[6]-q[14]*q[9],y=q[1]-q[12]*q[4]-q[13]*q[7]-q[14]*q[10],z=q[2]-q[12]*q[5]-q[13]*q[8]-q[14]*q[11]
    rough.query(x-SKIN,y-SKIN,z-SKIN,x+SKIN,y+SKIN,z+SKIN,buriedVisit)
    return bqInside
  }
  function buriedFace(f){
    bqFace=f;bqSelf=-1;bqSize=0;bqInside=false
    rough.query(f[0]-SKIN,f[1]-SKIN,f[2]-SKIN,f[0]+SKIN,f[1]+SKIN,f[2]+SKIN,buriedVisit)
    return bqInside
  }
  const keep=boxes.map((q,i)=>!buriedBox(q,i)&&open(nearBox,q))
  const solidList=boxes.filter((q,i)=>keep[i]),solidTags=tags.filter((t,i)=>keep[i])
  const solids=packBoxes(solidList)
  const shells=packFaces(faces.filter(f=>!buriedFace(f)&&open(nearTri,f)).concat(kept.filter(f=>open(nearTri,f))))
  // r7-roads: solids a bore passes through; a contact with one is dropped inside the bore.
  const carved=Uint8Array.from(solidList,(b,i)=>meetsVoid(b,solidTags[i]))
  const intoBox=i=>{
    if(!carved[i])return sweep(nearBox,solids.data,i*15)
    // A contact inside a bore is dropped, and the sweep goes on from where the sphere leaves the bore.
    const b0=best,h0=hit,n0=[hx,hy,hz],tag=solidTags[i]
    let from=0
    for(;;){
      sweep(nearBox,solids.data,i*15,from)
      if(best===b0)return
      let t=best
      if(!inVoid(ox+ux*t,oy+uy*t,oz+uz*t,0,tag))return
      best=b0;hit=h0;[hx,hy,hz]=n0
      do t+=.25;while(t<b0&&inVoid(ox+ux*t,oy+uy*t,oz+uz*t,0,tag))
      if(t>=b0)return
      from=t
    }
  }
  const intoTri=i=>sweep(nearTri,shells.data,i*9)

  // Earliest contact of a sphere swept from start to end: {t, normal}, or null if the way is clear.
  // Contacts between from and to metres along the ray (the whole ray by default). The sweep always
  // starts at the ray's own origin, so a piece finds exactly the contact the whole ray would.
  function castOne(start,end,radius,from=0,to=Infinity){
    ox=start.x;oy=start.y;oz=start.z
    ux=end.x-ox;uy=end.y-oy;uz=end.z-oz
    const len=Math.hypot(ux,uy,uz)
    if(!(len>0))return null
    ux/=len;uy/=len;uz/=len
    rad=radius;best=Math.min(len,to);hit=false
    if(uy<0){
      const t=Math.max(0,(GROUND+rad-oy)/uy)
      if(t<=best){best=t;hit=true;hx=0;hy=1;hz=0}
    }
    const ax=ox+ux*from,ay=oy+uy*from,az=oz+uz*from,bx=ox+ux*best,by=oy+uy*best,bz=oz+uz*best
    const x0=Math.min(ax,bx)-rad,y0=Math.min(ay,by)-rad,z0=Math.min(az,bz)-rad
    const x1=Math.max(ax,bx)+rad,y1=Math.max(ay,by)+rad,z1=Math.max(az,bz)+rad
    solids.query(x0,y0,z0,x1,y1,z1,intoBox)
    shells.query(x0,y0,z0,x1,y1,z1,intoTri)
    return hit?{t:best/len,normal:new T.Vector3(hx,hy,hz)}:null
  }
  // r8: a long cast's bounding box takes in far more of the tree (10 us at 20 m, 200 us at 300 m),
  // so rays longer than SEG metres are swept in SEG-metre pieces, stopping at the first contact.
  // A contact lies within the radius of its own piece, so the first piece with one holds the
  // earliest contact of the whole ray.
  const SEG=30
  function cast(start,end,radius){
    const len=Math.hypot(end.x-start.x,end.y-start.y,end.z-start.z) // callers pass plain {x,y,z} too
    if(!(len>SEG))return castOne(start,end,radius)
    for(let s=0;s<len;s+=SEG){const h=castOne(start,end,radius,s,s+SEG);if(h)return h}
    return null
  }
  // Preserve the actual tower outlines for the atlas, including rotated blocks.
  const blocks = boxes.filter(b=>b[12]>4 && b[14]>4 && b[13]>14 && Math.abs(b[7])>.98)
  // r6-light: the same solids, raw, for the light bake's shadow rays (src/light-bake.js):
  // boxes 15 floats each (centre, three unit axes, three half sizes), faces 9 (corner a, ab, ac).
  const occluders={boxes:solids.data,faces:shells.data}
  return {cast,castBase:cast,castWhole:castOne,blocks,occluders} // castBase, castWhole: the city alone, in pieces or whole (tests)
}

// r8: one swept sphere against a few oriented boxes that move (src/movers.js), with the same sweep
// and contact as the static solids. data: 15 floats a box (centre, three unit axes, three half
// sizes); use(i) picks the boxes worth sweeping. Contacts beyond `limit` (a fraction of the ray)
// are not looked for. Returns {t, normal} or null, like cast.
export function sweepBoxes(data,count,start,end,radius,use=()=>true,limit=1){
  ox=start.x;oy=start.y;oz=start.z
  ux=end.x-ox;uy=end.y-oy;uz=end.z-oz
  const len=Math.hypot(ux,uy,uz)
  if(!(len>0))return null
  ux/=len;uy/=len;uz/=len
  rad=radius;best=len*Math.min(1,limit);hit=false
  for(let i=0;i<count;i++)if(use(i))sweep(nearBox,data,i*15)
  return hit?{t:best/len,normal:new T.Vector3(hx,hy,hz)}:null
}

// r8: a collision world with a second world layered on it that only counts while on() is true (the
// south skyline, solid only while it is drawn; architecture.js). Same interface as createWorld.
export function layered(base,layer,on){
  const join=(f,g)=>(a,b,r,...rest)=>{
    const h=f(a,b,r,...rest)
    if(!on())return h
    const k=g(a,b,r,...rest)
    return k&&(!h||k.t<h.t)?k:h
  }
  const cat=(p,q)=>{const o=new Float32Array(p.length+q.length);o.set(p);o.set(q,p.length);return o}
  return {cast:join(base.cast,layer.cast),castBase:join(base.castBase,layer.castBase),castWhole:join(base.castWhole,layer.castWhole),
    blocks:base.blocks.concat(layer.blocks),
    occluders:{boxes:cat(base.occluders.boxes,layer.occluders.boxes),faces:cat(base.occluders.faces,layer.occluders.faces)}}
}
