// Swept-sphere collision for the glider against the static city.
// Solids are the oriented boxes of every batch; arches, spires and bridge decks are loose triangles.
// Both are convex, so one routine sweeps either: step to the plane facing the nearest point, repeat.
import * as T from 'three'

import {rail,district} from './district.js'
const GROUND=district.ground
// Boxes need this much body to count: longest, middle and thinnest side in metres.
const LONG=2.5,MID=1.2,THIN=.14
// Triangles need this much area and this much width across their longest edge.
const FACE=1.5,WIDTH=.6
// Anything that stays this close inside a larger solid is paint on its surface, not an obstacle.
const SKIN=.75
// Nothing may crowd the opening shot: chase camera (0,2,-2) to pilot (0,0,-10).
const CLEAR=2.4
// The express will run the viaduct's rails. Keep its whole envelope shut: local y -1..12, z ±3.6.
const [rx,ry,rz]=rail.origin
const TRACK={at:[rx,ry+5.5,rz],turn:rail.turn,size:rail.clearance}

// r7-roads: tunnel bores. Oriented boxes the roads cut through towers (src/roads.js fills the list):
// {c, dir:[x,z], hl, hw, slope, lo, hi}. A solid that meets a bore is ignored while the sphere's
// centre is inside it (or within REACH of either mouth, along the bore); the tunnel lining stays solid.
export const voids=[]
// r7-roads: the train loop's bore through the West Tower (x -274..-262, y -42..-26, z -384.5..-329.5),
// in the same form, so the glider can follow the train through it.
voids.push({c:[-268,-42,-357],dir:[0,1],hl:27.5,hw:6,slope:0,lo:0,hi:16})
const REACH=3.2
function inVoid(x,y,z,grow=0){
  for(const v of voids){
    const dx=x-v.c[0],dz=z-v.c[2],s=dx*v.dir[0]+dz*v.dir[1],l=dz*v.dir[0]-dx*v.dir[1]
    if(Math.abs(s)>v.hl+REACH||Math.abs(l)>v.hw+grow)continue
    const y0=v.c[1]+v.slope*s
    if(y>y0+v.lo-grow&&y<y0+v.hi+grow)return true
  }
  return false
}
function meetsVoid(b){
  for(const v of voids){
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
function sweep(near,data,i){
  let t=0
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
function pack(items,stride,bound){
  const data=new Float32Array(items.length*stride),bounds=new Float32Array(items.length*6)
  items.forEach((item,i)=>{
    data.set(item,i*stride)
    for(let k=0;k<3;k++){
      const [lo,hi]=bound(item,k)
      bounds[i*6+k]=lo-.01;bounds[i*6+k+3]=hi+.01
    }
  })
  return {data,query:tree(bounds)}
}
const boxBound=(b,k)=>{
  const r=Math.abs(b[3+k])*b[12]+Math.abs(b[6+k])*b[13]+Math.abs(b[9+k])*b[14]
  return [b[k]-r,b[k]+r]
}
const triBound=(f,k)=>[f[k]+Math.min(0,f[3+k],f[6+k]),f[k]+Math.max(0,f[3+k],f[6+k])]

const volume=b=>b[12]*b[13]*b[14]
// Is the point inside box b grown by the skin?
function holds(b,x,y,z){
  const dx=x-b[0],dy=y-b[1],dz=z-b[2]
  for(let k=0;k<3;k++){
    if(Math.abs(dx*b[3+k*3]+dy*b[4+k*3]+dz*b[5+k*3])>b[12+k]+SKIN)return false
  }
  return true
}
function corners(b){
  const out=[]
  for(let s=0;s<8;s++)for(let k=0;k<3;k++){
    out.push(b[k]+(s&1?1:-1)*b[12]*b[3+k]+(s&2?1:-1)*b[13]*b[6+k]+(s&4?1:-1)*b[14]*b[9+k])
  }
  return out
}
const points=f=>[f[0],f[1],f[2],f[0]+f[3],f[1]+f[4],f[2]+f[5],f[0]+f[6],f[1]+f[7],f[2]+f[8]]

// Does the shape keep clear of the opening shot?
function open(near,item){
  for(let s=0;s<=1;s+=.125){
    const y=2-2*s,z=-2-8*s
    near(item,0,0,y,z)
    if(deep||Math.hypot(qx,qy-y,qz-z)<CLEAR)return false
  }
  return true
}

export function createWorld(scene){
  scene.updateMatrixWorld(true)
  const boxes=[],faces=[],kept=[]
  const m=new T.Matrix4(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),n=new T.Vector3()
  // A unit cube under m is an oriented box. Rails, posts, trims and ornaments are too slight to keep.
  function block(m){
    const e=m.elements,size=[0,4,8].map(k=>Math.hypot(e[k],e[k+1],e[k+2]))
    const [thin,mid,long]=[...size].sort((p,q)=>p-q)
    if(long<LONG||mid<MID||thin<THIN)return
    const box=[e[12],e[13],e[14]]
    size.forEach((s,k)=>box.push(e[k*4]/s,e[k*4+1]/s,e[k*4+2]/s))
    boxes.push(box.concat(size.map(s=>s/2)))
  }
  scene.traverse(o=>{
    if(o.isInstancedMesh){
      if(o.geometry.type!=='BoxGeometry')return
      for(let i=0;i<o.count;i++){
        o.getMatrixAt(i,m)
        block(m.premultiply(o.matrixWorld))
      }
    }else if(o.isMesh&&o.geometry.getAttribute('tint')){
      // Painted quads. The sky, the paving and the halos carry no tint and are passed over.
      // r7-roads: tunnel lining (userData.lining) lies inside the towers: never buried, finer kept.
      const at=o.geometry.getAttribute('position'),lining=!!o.parent?.userData.lining||!!o.userData.lining
      const area=lining?.4:FACE
      for(let i=0;i<at.count;i+=3){
        a.fromBufferAttribute(at,i).applyMatrix4(o.matrixWorld)
        b.fromBufferAttribute(at,i+1).applyMatrix4(o.matrixWorld).sub(a)
        c.fromBufferAttribute(at,i+2).applyMatrix4(o.matrixWorld).sub(a)
        const twice=n.crossVectors(b,c).length()
        if(twice<area*2||twice<WIDTH*Math.max(b.length(),c.length(),b.distanceTo(c)))continue
        const tri=[a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z]
        if(lining&&inVoid(a.x+(b.x+c.x)/3,a.y+(b.y+c.y)/3,a.z+(b.z+c.z)/3,2))kept.push(tri)
        else if(twice>=FACE*2)faces.push(tri)
      }
    }
  })
  block(m.compose(a.fromArray(TRACK.at),new T.Quaternion().setFromAxisAngle(b.set(0,1,0),TRACK.turn),c.fromArray(TRACK.size)))

  // Windows, cornices, floodlight washes, light pools: whatever hugs a larger solid goes.
  const rough=pack(boxes,15,boxBound)
  function buried(pts,self){
    const size=self<0?0:volume(boxes[self])
    let inside=false
    rough.query(pts[0]-SKIN,pts[1]-SKIN,pts[2]-SKIN,pts[0]+SKIN,pts[1]+SKIN,pts[2]+SKIN,j=>{
      const q=boxes[j],v=volume(q)
      if(inside||j===self||v<size||(v===size&&j>self))return
      for(let i=0;i<pts.length;i+=3)if(!holds(q,pts[i],pts[i+1],pts[i+2]))return
      inside=true
    })
    return inside
  }
  const solidList=boxes.filter((q,i)=>!buried(corners(q),i)&&open(nearBox,q))
  const solids=pack(solidList,15,boxBound)
  const shells=pack(faces.filter(f=>!buried(points(f),-1)&&open(nearTri,f)).concat(kept.filter(f=>open(nearTri,f))),9,triBound)
  // r7-roads: solids a bore passes through; a contact with one is dropped inside the bore.
  const carved=voids.length?Uint8Array.from(solidList,meetsVoid):new Uint8Array(solidList.length)
  const intoBox=i=>{
    if(!carved[i])return sweep(nearBox,solids.data,i*15)
    const b0=best,h0=hit,n0=[hx,hy,hz]
    sweep(nearBox,solids.data,i*15)
    if(best!==b0&&inVoid(ox+ux*best,oy+uy*best,oz+uz*best)){best=b0;hit=h0;[hx,hy,hz]=n0}
  }
  const intoTri=i=>sweep(nearTri,shells.data,i*9)

  // Earliest contact of a sphere swept from start to end: {t, normal}, or null if the way is clear.
  function cast(start,end,radius){
    ox=start.x;oy=start.y;oz=start.z
    ux=end.x-ox;uy=end.y-oy;uz=end.z-oz
    const len=Math.hypot(ux,uy,uz)
    if(!(len>0))return null
    ux/=len;uy/=len;uz/=len
    rad=radius;best=len;hit=false
    if(uy<0){
      const t=Math.max(0,(GROUND+rad-oy)/uy)
      if(t<=best){best=t;hit=true;hx=0;hy=1;hz=0}
    }
    const x0=Math.min(ox,end.x)-rad,y0=Math.min(oy,end.y)-rad,z0=Math.min(oz,end.z)-rad
    const x1=Math.max(ox,end.x)+rad,y1=Math.max(oy,end.y)+rad,z1=Math.max(oz,end.z)+rad
    solids.query(x0,y0,z0,x1,y1,z1,intoBox)
    shells.query(x0,y0,z0,x1,y1,z1,intoTri)
    return hit?{t:best/len,normal:new T.Vector3(hx,hy,hz)}:null
  }
  // Preserve the actual tower outlines for the atlas, including rotated blocks.
  const blocks = boxes.filter(b=>b[12]>4 && b[14]>4 && b[13]>14 && Math.abs(b[7])>.98)
  // r6-light: the same solids, raw, for the light bake's shadow rays (src/light-bake.js):
  // boxes 15 floats each (centre, three unit axes, three half sizes), faces 9 (corner a, ab, ac).
  const occluders={boxes:solids.data,faces:shells.data}
  return {cast,blocks,occluders}
}
