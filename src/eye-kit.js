// r6-eye: a small triangle writer for the watching city (src/eye.js, src/billboard.js).
// Everything is written in world space at rest. Each vertex carries:
//   tint  base colour (linear 0..1)
//   info  x part (how the vertex shader moves it), y material, z seed, w flag
//   pivot the point it turns about (parts that turn), or free data for static parts
//   uv    atlas coordinates (dial and boards) or free data
// Parts: 0 static, 1 yaw, 2 ball (pitch then yaw), 3 upper lid, 4 lower lid, 5 hour hand,
//        6 minute hand, 7 pitch pinion (spins with pitch, rides the yaw), 8 yaw pinion (static post).
// Materials: 0 iron, 1 brass, 2 dial, 3 lens, 4 bulb, 5 board face, 6 cable, 7 painted frame, 8 lamp cowl.
import * as T from 'three'

export const PART={still:0,yaw:1,ball:2,lidUp:3,lidDn:4,hour:5,minute:6,pitchGear:7,yawGear:8}
export const MAT={iron:0,brass:1,dial:2,lens:3,bulb:4,board:5,cable:6,frame:7,cowl:8}
export const rgb=c=>[(c>>16&255)/255,(c>>8&255)/255,(c&255)/255]

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]]
const mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const norm=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l]}
export const v3={sub,add,mul,cross,dot,norm}
// Any two unit vectors perpendicular to n.
export function basis(n){
 n=norm(n)
 const a=Math.abs(n[1])<.9?[0,1,0]:[1,0,0]
 const u=norm(cross(a,n)),w=cross(n,u)
 return [u,w,n]
}

export function writer(){
 const P=[],N=[],C=[],I=[],V=[],U=[]
 let style={tint:[.1,.1,.1],part:0,mat:0,seed:0,flag:0,pivot:[0,0,0]}
 const W={
  // Set the current style (merged): W.with({mat:MAT.brass,tint:rgb(0x...)}, () => {...})
  with(s,fn){const old=style;style={...style,...s};fn();style=old},
  get style(){return style},
  vert(p,n,uv=[0,0]){
   P.push(p[0],p[1],p[2]);N.push(n[0],n[1],n[2]);C.push(...style.tint)
   I.push(style.part,style.mat,style.seed,style.flag);V.push(...style.pivot);U.push(uv[0],uv[1])
  },
  // A flat triangle; normal from the winding (a,b,c counter-clockwise seen from the front).
  tri(a,b,c,uv){
   const n=norm(cross(sub(b,a),sub(c,a)))
   W.vert(a,n,uv?.[0]);W.vert(b,n,uv?.[1]);W.vert(c,n,uv?.[2])
  },
  // A triangle with its own vertex normals.
  triN(a,b,c,na,nb,nc,uv){W.vert(a,na,uv?.[0]);W.vert(b,nb,uv?.[1]);W.vert(c,nc,uv?.[2])},
  quad(a,b,c,d,uv){
   W.tri(a,b,c,uv&&[uv[0],uv[1],uv[2]]);W.tri(a,c,d,uv&&[uv[0],uv[2],uv[3]])
  },
  // An oriented box: centre, half sizes along the axes ex, ey, ez (unit vectors).
  box(c,h,ex=[1,0,0],ey=[0,1,0],ez=[0,0,1]){
   const X=mul(ex,h[0]),Y=mul(ey,h[1]),Z=mul(ez,h[2])
   const p=(i,j,k)=>add(add(add(c,mul(X,i)),mul(Y,j)),mul(Z,k))
   const f=[[[1,-1,-1],[1,1,-1],[1,1,1],[1,-1,1]],[[-1,-1,1],[-1,1,1],[-1,1,-1],[-1,-1,-1]],
    [[-1,1,-1],[-1,1,1],[1,1,1],[1,1,-1]],[[-1,-1,1],[-1,-1,-1],[1,-1,-1],[1,-1,1]],
    [[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],[[1,-1,-1],[-1,-1,-1],[-1,1,-1],[1,1,-1]]]
   for(const q of f)W.quad(...q.map(v=>p(...v)))
  },
  // A bar of square section w x w between two points; 'up' picks the roll.
  bar(a,b,w,up=[0,1,0],w2=w){
   const z=norm(sub(b,a)),L=Math.hypot(...sub(b,a))
   let x=cross(up,z);if(Math.hypot(...x)<1e-3)x=cross([1,0,0],z);x=norm(x);const y=cross(z,x)
   W.box(mul(add(a,b),.5),[w/2,w2/2,L/2],x,y,z)
  },
  // A cylinder (or cone frustum) along axis from c; r0 at c, r1 at the far end.
  cyl(c,axis,r0,len,seg=16,r1=r0,caps=true){
   const [u,w,n]=basis(axis),e=add(c,mul(n,len))
   const ring=(o,r,k)=>{const a=k/seg*Math.PI*2;return add(o,add(mul(u,Math.cos(a)*r),mul(w,Math.sin(a)*r)))}
   const slope=(r0-r1)/len
   for(let k=0;k<seg;k++){
    const a0=k/seg*Math.PI*2,a1=(k+1)/seg*Math.PI*2
    const n0=norm(add(add(mul(u,Math.cos(a0)),mul(w,Math.sin(a0))),mul(n,slope)))
    const n1=norm(add(add(mul(u,Math.cos(a1)),mul(w,Math.sin(a1))),mul(n,slope)))
    const p0=ring(c,r0,k),p1=ring(c,r0,k+1),q0=ring(e,r1,k),q1=ring(e,r1,k+1)
    W.triN(p0,p1,q1,n0,n1,n1);W.triN(p0,q1,q0,n0,n1,n0)
    if(caps){if(r0>0)W.tri(c,p1,p0);if(r1>0)W.tri(e,q0,q1)}
   }
  },
  // A flat annulus facing axis.
  ring(c,axis,r0,r1,seg=32,a0=0,a1=Math.PI*2){
   const [u,w]=basis(axis)
   const at=(r,a)=>add(c,add(mul(u,Math.cos(a)*r),mul(w,Math.sin(a)*r)))
   for(let k=0;k<seg;k++){const s=a0+(a1-a0)*k/seg,t=a0+(a1-a0)*(k+1)/seg
    W.quad(at(r0,s),at(r1,s),at(r1,t),at(r0,t))}
  },
  // A toothed gear: disc of radius r (teeth to r+tooth), thickness th, along axis.
  gear(c,axis,r,teeth,th,tooth=r*.12){
   const [u,w,n]=basis(axis),h=mul(n,th/2)
   const pts=[]
   for(let k=0;k<teeth*4;k++){const a=k/(teeth*4)*Math.PI*2,rr=(k%4===1||k%4===2)?r+tooth:r
    pts.push(add(c,add(mul(u,Math.cos(a)*rr),mul(w,Math.sin(a)*rr))))}
   const m=pts.length,f=add(c,h),b=sub(c,h)
   for(let k=0;k<m;k++){const p=pts[k],q=pts[(k+1)%m]
    W.tri(f,add(p,h),add(q,h));W.tri(b,sub(q,h),sub(p,h))
    W.quad(sub(p,h),sub(q,h),add(q,h),add(p,h))}
   // hub and spokes read as a lighter boss
   W.cyl(sub(c,mul(n,th*.9)),n,r*.22,th*1.8,10)
  },
  // A sphere patch: centre, radius, basis [x,y,z]; s in [s0,s1] along x (-1..1), phi around x
  // measured from +z toward +y in [f0,f1]. Smooth normals (outward, or inward with inside=true).
  patch(c,R,B,s0,s1,f0,f1,ns=16,nf=24,inside=false){
   const [ex,ey,ez]=B
   const at=(s,f)=>{const r=Math.sqrt(Math.max(0,1-s*s));return mul(add(add(mul(ex,s),mul(ey,r*Math.sin(f))),mul(ez,r*Math.cos(f))),1)}
   for(let i=0;i<ns;i++)for(let j=0;j<nf;j++){
    // s spaced by angle so the poles are not crowded
    const sa=s=>Math.sin(s),A0=Math.asin(s0),A1=Math.asin(s1)
    const sA=sa(A0+(A1-A0)*i/ns),sB=sa(A0+(A1-A0)*(i+1)/ns)
    const fA=f0+(f1-f0)*j/nf,fB=f0+(f1-f0)*(j+1)/nf
    const d=[at(sA,fA),at(sB,fA),at(sB,fB),at(sA,fB)]
    const p=d.map(q=>add(c,mul(q,R))),nn=inside?d.map(q=>mul(q,-1)):d
    if(inside){W.triN(p[0],p[2],p[1],nn[0],nn[2],nn[1]);W.triN(p[0],p[3],p[2],nn[0],nn[3],nn[2])}
    else{W.triN(p[0],p[1],p[2],nn[0],nn[1],nn[2]);W.triN(p[0],p[2],p[3],nn[0],nn[2],nn[3])}
   }
  },
  // A hanging cable between two points with sag (metres), as a thin square tube.
  cable(a,b,sag,w=.07,n=10){
   let prev=a
   for(let i=1;i<=n;i++){const t=i/n,p=add(add(a,mul(sub(b,a),t)),[0,-4*sag*t*(1-t),0]);W.bar(prev,p,w,[0,1,0]);prev=p}
  },
  geometry(){
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(P,3))
   g.setAttribute('normal',new T.Float32BufferAttribute(N,3))
   g.setAttribute('tint',new T.Float32BufferAttribute(C,3))
   g.setAttribute('info',new T.Float32BufferAttribute(I,4))
   g.setAttribute('pivot',new T.Float32BufferAttribute(V,3))
   g.setAttribute('uv',new T.Float32BufferAttribute(U,2))
   g.computeBoundingSphere()
   return g
  },
  get count(){return P.length/3}
 }
 return W
}

// Additive sprites and the beam: each vertex has a centre (or cone data), a corner and a kind.
// kind 0 beam cone, 1 lens glare, 2 steady halo, 3 board-lamp halo (flickers with its board),
// 4 red warning lamp.
export function sprites(){
 const P=[],K=[],D=[]
 const S={
  halo(c,size,col,kind=2,seed=0,style=0){
   for(const [x,y] of[[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
    P.push(c[0],c[1],c[2]);K.push(x,y,kind,size);D.push(col[0],col[1],col[2],seed*8+style)}
  },
  // The beam: a cone of seg sides, along = 0 at the lens, 1 at the far end. Shaped in the shader.
  cone(seg=28){
   for(let k=0;k<seg;k++){const a0=k/seg*Math.PI*2,a1=(k+1)/seg*Math.PI*2
    for(const [a,l] of[[a0,0],[a1,1],[a0,1],[a0,0],[a1,0],[a1,1]]){P.push(0,0,0);K.push(Math.cos(a),Math.sin(a),0,l);D.push(0,0,0,0)}
    // the far cap (outward), so a beam cut off at a wall is still closed
    for(const [x,y] of[[0,0],[Math.cos(a0),Math.sin(a0)],[Math.cos(a1),Math.sin(a1)]]){P.push(0,0,0);K.push(x,y,0,1);D.push(0,0,0,0)}}
  },
  geometry(){
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.Float32BufferAttribute(P,3))
   g.setAttribute('corner',new T.Float32BufferAttribute(K,4))
   g.setAttribute('colour',new T.Float32BufferAttribute(D,4))
   return g
  }
 }
 return S
}
