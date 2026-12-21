// r8: coplanar faces. Two surfaces in the same plane shimmer against each other (z-fighting) at a
// distance and at grazing angles. separateCoplanar() runs once after the city is built:
//  - a painted triangle lying on a box face (paving on a deck, a pane or a sign on a wall) moves
//    PAINT metres out along that face's normal, so it always lies in front;
//  - where boxes of different colours share a face plane, facing the same way, the smaller face
//    moves out BOX metres for each larger one it overlaps (the box grows on that side), so a trim
//    stands in front of its panel and the panel in front of its wall.
// Deterministic: same city, same moves. The camera's depth range (0.24 m to 4.6 km) resolves about
// 1 mm at 50 m and 1 cm at 200 m, so 1-2 mm would only settle the nearest pairs.
import * as T from 'three'
import {plainBoxes} from './hidden.js'

const PAINT=.02,BOX=.01,TOL=.002,MIN=.25,CELL=16,HUGE=256,I=new T.Matrix4()
// a plane: axis k, facing sign, position in TOL steps, as one number
const key=(k,sg,r)=>((k*2+(sg>0?1:0))*4e6)+r+2e6

export function separateCoplanar(scene){
 scene.updateMatrixWorld(true)
 const stats={boxFaces:0,boxes:0,triangles:0}
 const m=new T.Matrix4(),w=new T.Matrix4(),col=new T.Color()
 // axis-aligned box faces, by plane (key includes the facing sign)
 const faces=new Map(),boxes=[]
 for(const o of plainBoxes(scene)){
  const same=o.matrixWorld.equals(I),IM=o.instanceMatrix.array,IC=o.instanceColor?.array
  for(let i=0;i<o.count;i++){
  let e
  if(same)e=IM.subarray(i*16,i*16+16)
  else{m.fromArray(IM,i*16);w.multiplyMatrices(o.matrixWorld,m);e=w.elements}
  const s0=Math.sqrt(e[0]*e[0]+e[1]*e[1]+e[2]*e[2]),s1=Math.sqrt(e[4]*e[4]+e[5]*e[5]+e[6]*e[6]),s2=Math.sqrt(e[8]*e[8]+e[9]*e[9]+e[10]*e[10])
  if(s0<1e-6||s1<1e-6||s2<1e-6)continue
  // the world axis carried by each local axis (aligned boxes only)
  const map=[0,0,0],S=[s0,s1,s2];let ok=true
  for(let j=0;j<3&&ok;j++){const x=Math.abs(e[j*4])/S[j],y=Math.abs(e[j*4+1])/S[j],zz=Math.abs(e[j*4+2])/S[j]
   map[j]=x>.9999?0:y>.9999?1:zz>.9999?2:-1;ok=map[j]>=0}
  if(!ok||map[0]===map[1]||map[1]===map[2]||map[0]===map[2])continue
  const h=[0,0,0];for(let j=0;j<3;j++)h[map[j]]=S[j]/2
  const c=[e[12],e[13],e[14]]
  const b={o,i,c,h,map,col:IC?((IC[i*3]*1023|0)*1048576+(IC[i*3+1]*1023|0)*1024+(IC[i*3+2]*1023|0)):0,n:boxes.length,seen:0,lift:[[0,0],[0,0],[0,0]]}
  boxes.push(b)
  for(let k=0;k<3;k++)for(const sg of[-1,1]){const f=key(k,sg,Math.round((c[k]+sg*h[k])/TOL));let l=faces.get(f);if(!l)faces.set(f,l=[]);l.push(b)}
 }}
 // A plane's faces on a 2D grid of CELL-metre squares (faces wider than HUGE cells go in one list
 // checked everywhere), so a crowded plane (the floor) is searched locally.
 // Short planes (most) are just scanned.
 const grids=new Map(),LONG=24;let stamp=0
 function gridOf(f,list){
  let G=grids.get(f);if(G)return G
  const g=Math.floor(f/4e6),k=g>>1,o1=(k+1)%3,o2=(k+2)%3
  G=list.length>LONG?{o1,o2,cells:new Map(),huge:[]}:{o1,o2,list:[]};grids.set(f,G)
  return G
 }
 const span=(G,B)=>[Math.floor((B.c[G.o1]-B.h[G.o1])/CELL),Math.floor((B.c[G.o1]+B.h[G.o1])/CELL),Math.floor((B.c[G.o2]-B.h[G.o2])/CELL),Math.floor((B.c[G.o2]+B.h[G.o2])/CELL)]
 function put(G,B){if(G.list){G.list.push(B);return}
  const [a0,a1,b0,b1]=span(G,B)
  if((a1-a0+1)*(b1-b0+1)>HUGE){G.huge.push(B);return}
  for(let x=a0;x<=a1;x++)for(let y=b0;y<=b1;y++){const q=x*65536+y;let l=G.cells.get(q);if(!l)G.cells.set(q,l=[]);l.push(B)}}
 function near(G,x0,x1,y0,y1,visit){
  if(G.list){for(const B of G.list)visit(B);return}
  for(const B of G.huge)visit(B)
  for(let x=Math.floor(x0/CELL);x<=Math.floor(x1/CELL);x++)for(let y=Math.floor(y0/CELL);y<=Math.floor(y1/CELL);y++){const l=G.cells.get(x*65536+y);if(l)for(const B of l)visit(B)}}
 // 1. box against box. Largest face first; each face stands one step (BOX) in front of the highest
 // overlapping larger face of another colour, so a trim is in front of its panel, the panel of its wall.
 for(const [f,list] of faces){
  const G=gridOf(f,list)
  if(list.length<2){put(G,list[0]);continue}
  const g=Math.floor(f/4e6),k=g>>1,side=g&1,{o1,o2}=G,area=B=>B.h[o1]*B.h[o2]
  list.sort((P,Q)=>area(Q)-area(P)||P.n-Q.n)
  for(const A of list){let top=-1;stamp++
   near(G,A.c[o1]-A.h[o1],A.c[o1]+A.h[o1],A.c[o2]-A.h[o2],A.c[o2]+A.h[o2],B=>{
    if(B.seen===stamp||A.col===B.col)return;B.seen=stamp
    const w1=Math.min(A.c[o1]+A.h[o1],B.c[o1]+B.h[o1])-Math.max(A.c[o1]-A.h[o1],B.c[o1]-B.h[o1])
    const w2=Math.min(A.c[o2]+A.h[o2],B.c[o2]+B.h[o2])-Math.max(A.c[o2]-A.h[o2],B.c[o2]-B.h[o2])
    if(w1>0&&w2>0&&w1*w2>MIN)top=Math.max(top,B.lift[k][side])})
   if(top>=0){A.lift[k][side]=Math.min(top+1,6);stats.boxFaces++}
   put(G,A)
  }
 }
 const inv=new T.Matrix3(),d=new T.Vector3()
 for(const b of boxes){
  const L=b.lift;if(!(L[0][0]||L[0][1]||L[1][0]||L[1][1]||L[2][0]||L[2][1]))continue
  const {o,i}=b;o.getMatrixAt(i,m);inv.setFromMatrix4(o.matrixWorld).invert()
  const e=m.elements
  for(let j=0;j<3;j++){const k=b.map[j],lo=L[k][0]*BOX,hi=L[k][1]*BOX;if(!lo&&!hi)continue
   const len=Math.hypot(e[j*4],e[j*4+1],e[j*4+2]),f=(len+lo+hi)/len
   d.set(0,0,0).setComponent(k,(hi-lo)/2).applyMatrix3(inv) // the world-axis shift, in the mesh's frame
   e[j*4]*=f;e[j*4+1]*=f;e[j*4+2]*=f;e[12]+=d.x;e[13]+=d.y;e[14]+=d.z}
  o.setMatrixAt(i,m);o.instanceMatrix.needsUpdate=true;stats.boxes++
 }
 // 2. painted triangles lying on a box face move out along its normal, past any lift of that face
 const W=new T.Matrix4(),pc=[0,0,0]
 scene.traverse(o=>{
  if(!o.isMesh||o.isInstancedMesh||!o.geometry.attributes.tint||o.geometry.isInstancedBufferGeometry)return
  if(o.onBeforeRender!==T.Object3D.prototype.onBeforeRender||o.geometry.index)return
  const pos=o.geometry.attributes.position,A=pos.array,me=W.copy(o.matrixWorld).elements;let moved=0
  inv.setFromMatrix4(o.matrixWorld).invert()
  // world positions: the array itself when the mesh sits at the origin unturned (most do)
  const P=o.matrixWorld.equals(I)?A:new Float32Array(A.length)
  if(P!==A)for(let i=0;i<A.length;i+=3)for(let r=0;r<3;r++)P[i+r]=me[r]*A[i]+me[4+r]*A[i+1]+me[8+r]*A[i+2]+me[12+r]
  for(let t=0,end=pos.count*3;t<end;t+=9){
   const ax=P[t],ay=P[t+1],az=P[t+2],bx=P[t+3]-ax,by=P[t+4]-ay,bz=P[t+5]-az,cx=P[t+6]-ax,cy=P[t+7]-ay,cz=P[t+8]-az
   const nx=by*cz-bz*cy,ny=bz*cx-bx*cz,nz=bx*cy-by*cx,n2=nx*nx+ny*ny+nz*nz;if(n2<1e-12)continue
   const lim=.998*n2,k=nx*nx>lim?0:ny*ny>lim?1:nz*nz>lim?2:-1;if(k<0)continue
   pc[0]=ax+(bx+cx)/3;pc[1]=ay+(by+cy)/3;pc[2]=az+(bz+cz)/3
   const o1=(k+1)%3,o2=(k+2)%3,v=pc[k]/TOL,r=Math.round(v),fr=v-r,alt=fr>.45?r+1:fr<-.45?r-1:r
   let out=0,lift=0,n=0
   for(let sg=-1;sg<=1;sg+=2){let hit=null
    for(let rr=r;!hit;rr=alt){const G=grids.get(key(k,sg,rr))
     if(G)near(G,pc[o1],pc[o1],pc[o2],pc[o2],B=>{if(!hit&&Math.abs(B.c[k]+sg*B.h[k]-pc[k])<=TOL&&Math.abs(pc[o1]-B.c[o1])<B.h[o1]-.01&&Math.abs(pc[o2]-B.c[o2])<B.h[o2]-.01)hit=B})
     if(rr===alt)break}
    if(hit){n++;out=sg;lift=hit.lift[k][sg>0?1:0]}}
   if(n!==1)continue // on no face, or between two boxes meeting face to face (hidden there)
   d.set(0,0,0).setComponent(k,out*(PAINT+lift*BOX)).applyMatrix3(inv)
   for(let q=0;q<9;q+=3){A[t+q]+=d.x;A[t+q+1]+=d.y;A[t+q+2]+=d.z}
   moved++
  }
  if(moved){pos.needsUpdate=true;o.geometry.computeBoundingSphere();stats.triangles+=moved}
 })
 return stats
}
