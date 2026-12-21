// feat/ornament (2026-12-21): cast and carved statuary for the towers, built at load from code.
//
// The kit: a sculpt is a triangle soup with a role per vertex (0 polished metal, 1 dark stone,
// 2 burnished edge, 3 deep recess, 4 lamp glass). geometry() creases the normals (smooth over
// gentle curves, sharp at Deco arrises), welds, and bakes a cavity term per vertex from a coarse
// voxel occlusion pass (how much of the sky the vertex sees past the sculpt's own forms). The
// metal shader below lays patina where the cavity is deep, polish where it is open.
//
// Every design here is original: stylised civic Art Deco, stepped feather planes and chevrons,
// drawn for this city. Nothing is traced from a real statue or another game's asset.
//
// Material: one ShaderMaterial for cast metal (gold, brass, bronze, verdigris copper, nickel,
// blackened iron by instance tint). Real metal has almost no diffuse: what it shows is what it
// reflects, coloured by the alloy (F0) and brightened at grazing angles (Fresnel). Here it reflects
// the city's own night: the ember horizon, the bruised zenith, the amber of the lamplit streets
// below, and the baked lamp grids (spill) where a lamp stands near. The cavity darkens the alloy
// toward a brown-black patina and roughens it, so recesses hold dark and the planes catch light.
// The colour then goes through bus() like every other city surface: same air, glue and fog.
// Level of detail is in the vertex shader: each instance carries its size, and an instance
// outside its mesh's distance band collapses to nothing before rasterising (no CPU, no lag).
import * as T from 'three'
import {toCreasedNormals,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js'
import {busGLSL} from './bus.js'
import {spillGLSL} from './spill.js'
import {GOLD,goldGLSL} from './gold.js' // the one city gold
import {gloomGLSL} from './stone.js'
import {reflectU,reflectGLSL} from './reflection.js'

const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const TAU=Math.PI*2
export const ROLE={metal:0,stone:1,edge:2,recess:3,lamp:4}

// ── Sculpt: a role-tagged triangle soup ────────────────────────────────────────────────────────
export class Sculpt{
 constructor(crease=36){this.crease=crease;this.P=[];this.R=[]}
 get tris(){return this.P.length/9}
 tri(a,b,c,r){if(Math.hypot(...cross(sub(b,a),sub(c,a)))<1e-12)return;this.P.push(...a,...b,...c);this.R.push(r,r,r)}
 quad(a,b,c,d,r){this.tri(a,b,c,r);this.tri(a,c,d,r)}
 // Flip the triangles from `from` on if, summed, they face the reference point rather than away.
 orient(from,ref){
  let s=0
  for(let t=from;t<this.tris;t++){
   const o=t*9,a=this.P.slice(o,o+3),b=this.P.slice(o+3,o+6),c=this.P.slice(o+6,o+9)
   const m=[(a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3,(a[2]+b[2]+c[2])/3]
   s+=dot(cross(sub(b,a),sub(c,a)),sub(m,ref(m)))
  }
  if(s<0)for(let t=from;t<this.tris;t++){const o=t*9;for(let k=0;k<3;k++){const q=this.P[o+3+k];this.P[o+3+k]=this.P[o+6+k];this.P[o+6+k]=q}}
  return this
 }
 // A THREE geometry (an extrusion, a box), placed by matrix m, in one role.
 geo(g,r,m){
  g=g.index?g.toNonIndexed():g.clone();if(m)g.applyMatrix4(m)
  const p=g.attributes.position.array
  for(let i=0;i<p.length;i+=9)this.tri([p[i],p[i+1],p[i+2]],[p[i+3],p[i+4],p[i+5]],[p[i+6],p[i+7],p[i+8]],r)
  g.dispose();return this
 }
 // Rings of points (each seg+1 long, the last repeating the first) joined in order; caps fan to the
 // ring centroid. ref(m) gives a point inside the solid near m (an axis point) for winding.
 sweep(rings,r,{start=false,end=false,ref}={}){
  const from=this.tris,R=typeof r==='function'?r:()=>r
  for(let i=0;i<rings.length-1;i++)for(let j=0;j<rings[i].length-1;j++)
   this.quad(rings[i][j],rings[i+1][j],rings[i+1][j+1],rings[i][j+1],R(i,j))
  if(ref)this.orient(from,ref)
  const cap=(ring,i)=>{const f=this.tris,n=ring.length-1,c=[0,0,0];for(let j=0;j<n;j++)for(let k=0;k<3;k++)c[k]+=ring[j][k]/n
   for(let j=0;j<n;j++)this.tri(c,ring[j],ring[j+1],R(i,j))
   const o=centroid(rings[i===0?1:i-1]);this.orient(f,()=>o)}
  if(start)cap(rings[0],0)
  if(end)cap(rings[rings.length-1],rings.length-1)
  return this
 }
 transform(m){const v=new T.Vector3();for(let i=0;i<this.P.length;i+=3){v.fromArray(this.P,i).applyMatrix4(m);v.toArray(this.P,i)}
  if(m.determinant()<0)for(let t=0;t<this.tris;t++){const o=t*9;for(let k=0;k<3;k++){const q=this.P[o+3+k];this.P[o+3+k]=this.P[o+6+k];this.P[o+6+k]=q}}
  return this}
 append(o){this.P.push(...o.P);this.R.push(...o.R);return this}
 // Welded, creased, with a baked cavity attribute (1 open sky .. 0 deep recess).
 geometry(){
  let g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(this.P,3))
  g.setAttribute('role',new T.Float32BufferAttribute(this.R,1))
  g=toCreasedNormals(g,this.crease*Math.PI/180)
  g=mergeVertices(g,1e-4)
  g.setAttribute('cavity',new T.Float32BufferAttribute(cavity(g,this.P),1))
  g.computeBoundingSphere();g.computeBoundingBox()
  return g
 }
}
const centroid=r=>{const n=r.length-1,c=[0,0,0];for(let j=0;j<n;j++)for(let k=0;k<3;k++)c[k]+=r[j][k]/n;return c}

// Voxel occlusion: mark the cells the surface passes through, then from each vertex march a
// hemisphere of rays a short way out. The fraction blocked is the cavity.
function cavity(g,soup){
 const box=new T.Box3().setFromBufferAttribute(g.attributes.position)
 const size=box.getSize(new T.Vector3()),span=Math.max(size.x,size.y,size.z)
 const h=Math.max(span/72,.02),o=box.min.clone().subScalar(h*2)
 const nx=Math.ceil(size.x/h)+5,ny=Math.ceil(size.y/h)+5,nz=Math.ceil(size.z/h)+5
 const grid=new Uint8Array(nx*ny*nz),at=(x,y,z)=>{const i=Math.floor((x-o.x)/h),j=Math.floor((y-o.y)/h),k=Math.floor((z-o.z)/h)
  return i<0||j<0||k<0||i>=nx||j>=ny||k>=nz?-1:(k*ny+j)*nx+i}
 for(let t=0;t<soup.length;t+=9){
  const a=soup.slice(t,t+3),b=soup.slice(t+3,t+6),c=soup.slice(t+6,t+9)
  const L=Math.max(Math.hypot(...sub(b,a)),Math.hypot(...sub(c,a)),Math.hypot(...sub(c,b))),n=Math.max(1,Math.ceil(L/(h*.6)))
  for(let i=0;i<=n;i++)for(let j=0;j<=n-i;j++){const u=i/n,v=j/n,w=1-u-v
   const k=at(a[0]*w+b[0]*u+c[0]*v,a[1]*w+b[1]*u+c[1]*v,a[2]*w+b[2]*u+c[2]*v);if(k>=0)grid[k]=1}
 }
 // 18 directions spread over the sphere; those under the surface are skipped per vertex.
 const dirs=[];for(let i=0;i<18;i++){const y=1-(i+.5)/18*2,r=Math.sqrt(1-y*y),a=i*2.39996;dirs.push([Math.cos(a)*r,y,Math.sin(a)*r])}
 const P=g.attributes.position,N=g.attributes.normal,out=new Float32Array(P.count),reach=Math.min(span*.22,h*14)
 for(let v=0;v<P.count;v++){
  const p=[P.getX(v),P.getY(v),P.getZ(v)],n=[N.getX(v),N.getY(v),N.getZ(v)]
  let seen=0,tot=0
  for(const d of dirs){const c=dot(d,n);if(c<.05)continue
   let hit=0
   for(let s=h*1.8;s<reach;s+=h*1.1){const k=at(p[0]+(d[0]*.7+n[0]*.3)*s,p[1]+(d[1]*.7+n[1]*.3)*s,p[2]+(d[2]*.7+n[2]*.3)*s);if(k>=0&&grid[k]){hit=1-s/reach*.6;break}}
   seen+=c*(1-hit);tot+=c}
  // downward faces sit in the sculpt's own shadow and gather grime
  out[v]=Math.max(0,Math.min(1,(tot?seen/tot:1)*(.82+.18*Math.max(0,n[1]+.2))))
 }
 return out
}

// ── Shape helpers ──────────────────────────────────────────────────────────────────────────────
// A bevelled extrusion of a 2D outline in its XY plane, thickness along Z, centred on z=0.
export function slab(pts,depth,bevel=.02,curve=4){
 const s=new T.Shape(pts.map(([x,y])=>new T.Vector2(x,y)))
 const g=new T.ExtrudeGeometry(s,{depth:Math.max(1e-3,depth-2*bevel),bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel,bevelSegments:1,curveSegments:curve})
 g.translate(0,0,-(depth-2*bevel)/2);return g
}
export const rbox=(w,h,d,b=.02)=>slab([[-w/2+b,-h/2+b],[w/2-b,-h/2+b],[w/2-b,h/2-b],[-w/2+b,h/2-b]],d,b)
export const at=(x,y,z,ry=0,rx=0,rz=0,s=1)=>new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,'YXZ')),new T.Vector3(s,s,s))
// A frame from an origin and two directions: the outline's +X runs along u, +Y along v, Z = u×v.
export function frame(o,u,v){
 const U=new T.Vector3(...u).normalize(),V0=new T.Vector3(...v),W=new T.Vector3().crossVectors(U,V0).normalize(),V=new T.Vector3().crossVectors(W,U)
 return new T.Matrix4().makeBasis(U,V,W).setPosition(...o)
}
// Y-axis lathe from rows [y, rx, rz, ox?, oz?, shape?(angle)->k], seg around.
export function lathe(s,rows,seg,r,caps={}){
 const rings=rows.map(([y,rx,rz,ox=0,oz=0,sh])=>Array.from({length:seg+1},(_,j)=>{const a=j/seg*TAU,k=sh?sh(a):1;return[ox+rx*k*Math.cos(a),y,oz+rz*k*Math.sin(a)]}))
 return s.sweep(rings,r,{...caps,ref:m=>{let i=0;while(i<rows.length-2&&rows[i+1][0]<m[1])i++
  const a=rows[i],b=rows[i+1],t=b[0]===a[0]?0:Math.min(1,Math.max(0,(m[1]-a[0])/(b[0]-a[0])))
  return[(a[3]||0)+((b[3]||0)-(a[3]||0))*t,m[1],(a[4]||0)+((b[4]||0)-(a[4]||0))*t]}})
}
// A tube along a polyline of centres with per-point radii (ry up-ish, rz across), seg sides.
export function tube(s,pts,radii,seg,r,{up=[0,1,0],start=true,end=true,shape}={}){
 const rings=pts.map((p,i)=>{
  const a=pts[Math.max(0,i-1)],b=pts[Math.min(pts.length-1,i+1)],t=new T.Vector3(...sub(b,a)).normalize()
  let side=new T.Vector3().crossVectors(t,new T.Vector3(...up));if(side.lengthSq()<1e-6)side.set(0,0,1);side.normalize()
  const nrm=new T.Vector3().crossVectors(side,t).normalize(),[ry,rz]=radii[i]
  return Array.from({length:seg+1},(_,j)=>{const an=j/seg*TAU,k=shape?shape(an,i):1
   return[p[0]+(nrm.x*Math.sin(an)*ry+side.x*Math.cos(an)*rz)*k,p[1]+(nrm.y*Math.sin(an)*ry+side.y*Math.cos(an)*rz)*k,p[2]+(nrm.z*Math.sin(an)*ry+side.z*Math.cos(an)*rz)*k]})
 })
 return s.sweep(rings,r,{start,end,ref:m=>{let best=pts[0],bd=1e9;for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1],d=sub(b,a),l=dot(d,d)||1
  const t=Math.max(0,Math.min(1,dot(sub(m,a),d)/l)),q=[a[0]+d[0]*t,a[1]+d[1]*t,a[2]+d[2]*t],e=dot(sub(m,q),sub(m,q));if(e<bd){bd=e;best=q}}return best}})
}
const sq=p=>a=>1/Math.pow(Math.pow(Math.abs(Math.cos(a)),p)+Math.pow(Math.abs(Math.sin(a)),p),1/p)
// A pointed feather blade, hanging down from its root along -Y, width w, length L.
const blade=(w,L,cut=.7)=>[[-w/2,0],[w/2,0],[w/2,-L+w*cut],[0,-L],[-w/2,-L+w*cut]]

// ── The civic eagle ────────────────────────────────────────────────────────────────────────────
// Upright on a stepped plinth, chest thrust forward in tiers of stepped feathers, head turned in
// profile under a hard brow, hooked beak; the wings raised high behind it in a tall V of stepped
// feather planes, three ranks deep, their lower edges falling in a stair of chevron points; a
// stepped fan of tail to the plinth; talons gripping the front of a gilt cushion.
// Local frame: origin at the plinth's foot, +X the way the chest faces, +Y up, +Z across (the
// head turns toward +Z when look>0). Height about 11.6 units; detail 1 full, 0 a far version.
export function civicEagle({look=1,detail=1}={}){
 const s=new Sculpt(34),M=ROLE.metal,S=ROLE.stone,E=ROLE.edge,D=ROLE.recess
 const hi=detail>.5,seg=hi?14:8
 // plinth: stone in three steps, a burnished band, fluted die, a gilt cushion
 s.geo(rbox(4.2,.5,4.2,.05),S,at(0,.25,0))
 s.geo(rbox(3.9,.16,3.9,.03),E,at(0,.58,0))
 s.geo(rbox(3.5,.9,3.5,.05),S,at(0,1.11,0))
 if(hi)for(const [fx,fz,w,d] of [[1.76,0,.06,3.1],[-1.76,0,.06,3.1],[0,1.76,3.1,.06],[0,-1.76,3.1,.06]])
  for(let k=-3;k<=3;k++){const u=k*.42;s.geo(rbox(fx?w+.04:.16,.66,fz?d+.04:.16,.02),D,at(fx?fx:u,1.11,fz?fz:u))}
 s.geo(rbox(3.8,.18,3.8,.03),E,at(0,1.65,0))
 s.geo(rbox(2.9,.34,2.6,.06),M,at(.05,1.91,0))
 s.geo(rbox(2.3,.24,2.1,.05),M,at(.05,2.2,0))
 const y0=2.32
 // legs: feathered trousers in three stepped tiers, then scaled shanks
 for(const z of [-.48,.48]){
  lathe(s,[[y0+.25,.2,.18,.32,z],[y0+.62,.24,.22,.28,z],[y0+.62,.33,.3,.24,z],[y0+1.,.36,.32,.18,z],[y0+1.,.42,.37,.12,z],[y0+1.45,.46,.4,.04,z],[y0+1.9,.38,.34,-.02,z]],seg,M,{start:false})
  // talons: three forward over the cushion's lip, one back
  for(const k of [-1,0,1]){
   const zz=z+k*.17,curl=[[.42,y0+.25,zz],[.8,y0+.2,zz+k*.05],[1.1,y0+.08,zz+k*.08],[1.24,y0-.12,zz+k*.09],[1.22,y0-.32,zz+k*.09]]
   tube(s,curl,[[.11,.09],[.1,.085],[.085,.07],[.06,.05],[.012,.012]],hi?7:5,k?M:E)
  }
  tube(s,[[.1,y0+.22,z],[-.3,y0+.14,z],[-.52,y0-.02,z],[-.58,y0-.2,z]],[[.1,.085],[.085,.07],[.05,.045],[.01,.01]],hi?7:5,M)
 }
 // body: a spine from the haunch to the neck, chest swelling forward; the front half steps in
 // tiers of feathers (a sawtooth in the radius), the back stays smooth under the wings.
 const spine=t=>[.05+.55*Math.sin(t*Math.PI*.85)-.15*t,y0+1.35+4.35*t]
 const prof=t=>{const c=Math.sin(Math.min(1,t*1.6)*Math.PI*.5);return[.7+.62*c-.78*t*t,.64+.44*c-.58*t*t]}
 const NB=hi?22:12,body=[]
 for(let i=0;i<=NB;i++){
  const t=i/NB,[cx,cy]=spine(t),[rx,rz]=prof(t),tier=0
  body.push(Array.from({length:seg*2+1},(_,j)=>{const a=j/(seg*2)*TAU,ca=Math.cos(a),k=sq(2.6)(a)
   const front=Math.max(0,ca),r=1-tier*front*front
   return[cx+rx*k*ca*r,cy-front*front*tier*1.5,rz*k*Math.sin(a)*r]}))
 }
 s.sweep(body,M,{start:true,ref:m=>{let best=null,bd=1e9;for(let i=0;i<=40;i++){const [a,h]=spine(i/40),d=(a-m[0])**2+(h-m[1])**2;if(d<bd){bd=d;best=[a,h,0]}}return best}})
 // breast plumage: rows of pointed plates shingled down the front, each row overlapping the next
 if(hi)for(let row=0;row<6;row++){const t=.24+row*.1,[cx,cy]=spine(t),[rx,rz]=prof(t),n=9
  for(let i=0;i<n;i++){const a=(i/(n-1)-.5)*2.5+(row%2?.14:0);if(Math.abs(a)<.22||Math.abs(a)>1.3)continue
   const k=sq(2.6)(a),ca=Math.cos(a),sa=Math.sin(a),nr=new T.Vector3(ca/rx,0,sa/rz).normalize()
   const p=[cx+rx*k*ca+nr.x*.05,cy+.16,rz*k*sa+nr.z*.05],u=[-sa*rx,0,ca*rz]
   s.geo(slab(blade(.36,.52,.6),.07,.018),(row+i)%2?M:E,frame(p,u,[nr.x*.35,1,nr.z*.35]))}}
 // the breast's centre ridge: a burnished keel of stacked chevrons
 if(hi)for(let i=0;i<6;i++){const t=.2+i*.11,[cx,cy]=spine(t),[rx]=prof(t),x=cx+rx-.02
  s.geo(slab([[-.34,.14],[0,-.06],[.34,.14],[0,-.2]],.12,.02),i%2?M:E,frame([x,cy,0],[0,0,1],[0,1,0]).multiply(at(0,0,0,0,0,0,1)))}
 // neck ruff: three stepped collars of chevron plates, flaring back
 const [nx,ny]=spine(1)
 for(let k=0;k<3;k++){const n=hi?14:8,rr=.78-k*.13,yy=ny-.4+k*.26
  for(let i=0;i<n;i++){const a=i/n*TAU+(k%2)*Math.PI/n,c=Math.cos(a),sn=Math.sin(a)
   const p=[nx-.06+c*rr*.92,yy,sn*rr],u=[-sn,0,c],v=[c*.35,1,sn*.35]
   s.geo(slab(blade(.4,.6,.6).map(([x,y])=>[x,-y-.1]),.09,.02),k===1?E:M,frame(p,u,v))}}
 // head, turned in profile: built facing +X about the neck top, then yawed by look
 const head=new Sculpt(34),hx=0,hy=0
 const hr=[[-.42,.3,.3],[-.25,.44,.38],[0,.5,.42],[.22,.47,.38],[.42,.38,.3],[.56,.28,.22]]
 head.sweep(hr.map(([x,ry,rz])=>Array.from({length:seg+1},(_,j)=>{const a=j/seg*TAU,k=sq(2.2)(a);return[x,hy+ry*k*Math.sin(a)-(x>.3?(x-.3)*.4:0),rz*k*Math.cos(a)]})),M,{start:true,ref:m=>[m[0],hy,0]})
 // the hooked beak: deep at the root, flattening to a hard downturned point
 const bk=hi?9:6,beak=[]
 for(let i=0;i<=bk;i++){const t=i/bk,x=.48+.78*t-.12*t*t*t,y=hy-.05-.08*t-.5*t*t*t*t,r=(1-t*.92),ry=.27*r,rz=.2*r*(1-.3*t)
  beak.push(Array.from({length:seg+1},(_,j)=>{const a=j/seg*TAU;return[x,y+ry*Math.sin(a)+(Math.sin(a)>0?.04*r:0),rz*Math.cos(a)]}))}
 head.sweep(beak,(i)=>i>bk-4?E:M,{end:true,ref:m=>[m[0],m[1],0]})
 // mouth line (gape) and the brow: a hard plate jutting over each eye, the eye set deep under it
 for(const z of [-1,1]){
  head.geo(slab([[-.32,.0],[.38,.06],[.5,-.02],[.1,-.12],[-.3,-.1]],.08,.02),E,frame([.05,hy+.2,z*.3],[1,0,0],[0,1,z*.55]))
  head.geo(rbox(.16,.1,.06,.02),D,frame([.22,hy+.05,z*.37],[1,0,-z*.4],[0,1,0]))
  head.geo(slab([[0,0],[.62,-.02],[.66,-.07],[0,-.06]],.05,.012),D,frame([.5,hy-.13,z*.17],[1,-.3,0],[0,1,0]))
 }
 // a crest of three swept plates down the nape
 for(let k=0;k<3;k++)head.geo(slab(blade(.28,.6-k*.08,.5),.08,.02),k===1?E:M,frame([-.3-k*.12,hy+.25-k*.14,0],[0,0,1],[.6,1,0]).multiply(at(0,0,0,0,0,Math.PI*.6)))
 head.transform(new T.Matrix4().makeScale(1.32,1.32,1.32).premultiply(new T.Matrix4().makeRotationY(-look*1.15)).premultiply(new T.Matrix4().makeTranslation(nx+.14,ny+.66,0)))
 s.append(head)
 // wings: a burnished leading arm rising up and out; three ranks of stepped blades hanging from
 // it (coverts front, secondaries, primaries back), longest outboard, so their tips fall in a stair
 for(const side of [-1,1]){
  const arm=[[-.25,y0+3.9,side*.55],[-.42,y0+5.0,side*1.35],[-.55,y0+6.35,side*2.3],[-.7,y0+7.65,side*3.15],[-.82,y0+8.75,side*3.75],[-.9,y0+9.35,side*4.05]]
  tube(s,arm,[[.36,.24],[.34,.22],[.3,.2],[.26,.17],[.2,.13],[.05,.04]],hi?8:5,E)
  const at2=(t)=>{const f=t*(arm.length-1),i=Math.min(arm.length-2,Math.floor(f)),u=f-i,a=arm[i],b=arm[i+1];return[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u]}
  const ranks=hi?[{n:7,back:.06,len:[1.05,1.6],w:.68,r:E,from:.08,to:.9},{n:8,back:-.17,len:[2.,3.5],w:.64,r:M,from:.16,to:.96,rib:1},{n:9,back:-.4,len:[2.8,5.3],w:.62,r:M,from:.22,to:1,rib:1}]
   :[{n:6,back:-.1,len:[1.5,3.6],w:.62,r:E,from:.15,to:.97},{n:7,back:-.36,len:[2.4,5.4],w:.6,r:M,from:.24,to:1}]
  ranks.forEach((rk,ri)=>{
   for(let i=0;i<rk.n;i++){
    const t=rk.from+(rk.to-rk.from)*i/(rk.n-1),p=at2(t),L=rk.len[0]+(rk.len[1]-rk.len[0])*Math.pow(i/(rk.n-1),.9)
    // blades hang down and splay outward with the arm; each rank sits a hand behind the last
    const k=.05+.25*t,down=[0,-1,side*k],across=[0,k,side]
    const m=frame([p[0]+rk.back-.02*i,p[1]-.05,p[2]],across,[-down[0],-down[1],-down[2]])
    s.geo(slab(blade(rk.w,L,.75),.1+.04*ri,.025),rk.r,m)
    // a raised burnished rib down each long feather, catching the light in a line
    if(rk.rib)s.geo(slab([[-.035,-.1],[.035,-.1],[.035,-L+rk.w*.8],[0,-L+rk.w*.55],[-.035,-L+rk.w*.8]],.05,.01),E,m.clone().multiply(at(0,0,-side*(.09+.02*ri))))
   }
  })
  // the scapulars: short overlapping plates where the wing meets the back
  if(hi)for(let i=0;i<4;i++)s.geo(slab(blade(.5,.9,.6),.1,.02),i%2?E:M,frame([-.5-i*.04,y0+3.6+i*.3,side*(.45+i*.22)],[0,.25,side],[.2,1,0]))
 }
 // tail: a stepped fan of five blades down the back to the cushion
 for(let i=0;i<5;i++){const a=(i-2)*.18,len=1.9-Math.abs(i-2)*.22
  s.geo(slab(blade(.42,len,.6),.12,.025),i%2?E:M,frame([-.62,y0+1.85,Math.sin(a)*.35],[0,0,1],[.45,1,0]).multiply(at(0,0,0,0,0,a)))}
 return s
}

// A disc outline (n points) of radius r about (cx,cy).
const disc=(r,n=16,cx=0,cy=0)=>Array.from({length:n},(_,i)=>{const a=i/n*TAU;return[cx+Math.cos(a)*r,cy+Math.sin(a)*r]})

// ── The watch owl ──────────────────────────────────────────────────────────────────────────────
// A Deco owl squared off like a newel post: an egg of a body on a stepped plinth, wings folded down
// its flanks in long stepped blades, a breast of chevrons, a broad facial disc with two dished eye
// rings, tufts raised like horns, a short hooked beak. Origin at the plinth foot, +X its gaze.
// Height about 5.4 units.
export function watchOwl({detail=1}={}){
 const s=new Sculpt(34),M=ROLE.metal,S=ROLE.stone,E=ROLE.edge,D=ROLE.recess,hi=detail>.5,seg=hi?16:9
 s.geo(rbox(2.1,.36,2.1,.04),S,at(0,.18,0));s.geo(rbox(1.92,.12,1.92,.02),E,at(0,.42,0));s.geo(rbox(1.7,.34,1.7,.04),S,at(0,.65,0))
 const y0=.82
 lathe(s,[[y0,.5,.55],[y0+.35,.86,.9],[y0+1.1,1.02,1.06],[y0+1.9,.96,1.0],[y0+2.55,.8,.84],[y0+2.8,.74,.78]],seg,M,{start:true})
 // breast chevrons, four rows
 if(hi)for(let r=0;r<4;r++){const y=y0+.7+r*.42,x=1.0-Math.abs(r-1.5)*.04
  for(const z of [-.3,0,.3])s.geo(slab([[-.16,.1],[0,-.06],[.16,.1],[0,-.14]],.06,.012),(r+(z?1:0))%2?E:M,frame([x-Math.abs(z)*.18,y,z+(r%2)*.15-.07],[0,0,1],[0,1,0]))}
 // folded wings: three long stepped blades down each flank
 for(const side of [-1,1])for(let k=0;k<3;k++){
  const L=2.5-k*.45,p=[-.12-k*.22,y0+2.6-k*.18,side*(1.0-k*.05)]
  s.geo(slab(blade(.95-k*.12,L,.6),.12,.025),k===1?E:M,frame(p,[1,0,side*.15],[-.15,1,side*.1]))}
 // head: a squared drum with a flat facial disc
 const hy=y0+2.75
 lathe(s,[[hy,.74,.78,0,0,sq(3)],[hy+.3,.88,.9,0,0,sq(3)],[hy+1.05,.86,.88,0,0,sq(3)],[hy+1.35,.62,.7,0,0,sq(3)]],seg,M,{end:true})
 for(const z of [-.38,.38]){
  s.geo(slab(disc(.42,hi?18:10),.1,.02),E,frame([.86,hy+.68,z],[0,0,1],[0,1,0]))
  s.geo(slab(disc(.3,hi?16:9),.08,.015),D,frame([.93,hy+.68,z],[0,0,1],[0,1,0]))
  s.geo(slab(disc(.12,hi?10:6),.06,.01),E,frame([.98,hy+.68,z],[0,0,1],[0,1,0]))
  // tufts, raised like horns
  s.geo(slab(blade(.34,.8,.5).map(([x,y])=>[x,-y]),.1,.02),M,frame([.15,hy+1.25,z*1.25],[0,0,1],[0,1,0]).multiply(at(0,0,0,0,0,z>0?-.35:.35)))
 }
 tube(s,[[.88,hy+.62,0],[1.1,hy+.5,0],[1.16,hy+.3,0],[1.1,hy+.16,0]],[[.13,.1],[.1,.08],[.06,.05],[.01,.01]],hi?7:5,E)
 // talons over the plinth's lip
 for(const z of [-.32,.32])for(const k of [-1,0,1])tube(s,[[.55,y0+.12,z+k*.1],[.86,y0+.06,z+k*.13],[.98,y0-.08,z+k*.14],[.96,y0-.2,z+k*.14]],[[.07,.06],[.06,.05],[.04,.035],[.008,.008]],5,E)
 return s
}

// ── The corner grotesque ───────────────────────────────────────────────────────────────────────
// A crouched chimera thrust out from a ledge corner over the drop: lion-browed, open-jawed, a
// stepped mane, horns swept back, ribbed wings folded on its back, forepaws clenched on a stepped
// corbel. Origin on the ledge at the corner, +X out along the diagonal, +Y up. Length about 5.6.
export function grotesque({detail=1}={}){
 const s=new Sculpt(32),M=ROLE.metal,E=ROLE.edge,D=ROLE.recess,hi=detail>.5,seg=hi?12:7
 // stepped corbel under it
 s.geo(rbox(2.6,.5,1.9,.04),M,at(.6,.25,0));s.geo(rbox(2.2,.4,1.6,.04),E,at(.9,.7,0));s.geo(rbox(1.6,.3,1.3,.03),M,at(1.3,1.05,0))
 // body: haunch at the wall to a deep chest over the drop
 tube(s,[[-.9,1.3,0],[-.2,1.55,0],[.8,1.75,0],[1.9,1.95,0],[2.8,2.05,0]],[[.6,.62],[.72,.7],[.7,.66],[.78,.7],[.7,.62]],seg,M,{shape:hi?(a)=>1+.05*Math.cos(a*6):undefined})
 // hind legs folded against the haunch
 for(const z of [-.62,.62])tube(s,[[-.6,1.6,z],[-.1,1.0,z*1.05],[-.5,.55,z],[.15,.42,z*.95]],[[.32,.28],[.26,.24],[.2,.2],[.15,.16]],seg,M)
 // forelegs down to clenched paws on the corbel's nose, claws over the edge
 for(const z of [-.45,.45]){
  tube(s,[[2.5,1.8,z],[2.75,1.35,z],[2.7,1.05,z]],[[.3,.28],[.24,.22],[.22,.2]],seg,M)
  if(hi)for(const k of [-1,0,1])tube(s,[[2.72,1.02,z+k*.1],[2.95,.98,z+k*.12],[3.05,.82,z+k*.12],[3.02,.66,z+k*.12]],[[.07,.06],[.06,.05],[.04,.035],[.008,.008]],5,E)
 }
 // neck and stepped mane: three collars of pointed plates flaring back
 tube(s,[[2.7,2.0,0],[3.3,2.35,0],[3.7,2.5,0]],[[.55,.5],[.46,.42],[.4,.38]],seg,M,{start:false,end:false})
 for(let k=0;k<3;k++){const n=hi?12:7,rr=.72-k*.1,x=2.95+k*.25
  for(let i=0;i<n;i++){const a=i/n*TAU+k*.3,c=Math.cos(a),sn=Math.sin(a)
   s.geo(slab(blade(.34,.62,.6),.08,.018),k===1?E:M,frame([x,2.25+k*.08+c*rr,sn*rr],[0,-sn,c],[-.8,c,sn]))}}
 // head: a heavy brow over deep eyes, a short muzzle, jaws open on a dark throat
 const hx=3.75,hy=2.55
 tube(s,[[hx-.25,hy,0],[hx+.15,hy+.05,0],[hx+.5,hy,0],[hx+.82,hy-.1,0]],[[.42,.44],[.46,.46],[.36,.34],[.22,.22]],seg,M,{shape:(a)=>sq(2.4)(a)})
 s.geo(slab([[-.25,0],[.45,.06],[.55,-.05],[-.2,-.12]],.92,.03),E,frame([hx+.05,hy+.34,0],[1,-.12,0],[0,1,0]))
 for(const z of [-.24,.24])s.geo(rbox(.16,.1,.12,.02),D,frame([hx+.35,hy+.2,z],[1,0,0],[0,1,0]))
 tube(s,[[hx+.3,hy-.22,0],[hx+.7,hy-.45,0],[hx+1.0,hy-.6,0]],[[.14,.26],[.1,.2],[.04,.1]],seg,M)
 s.geo(slab([[0,0],[.75,-.15],[.75,-.25],[0,-.3]],.36,.02),D,frame([hx+.25,hy-.1,0],[1,0,0],[0,1,0]))
 for(const z of [-1,1])tube(s,[[hx-.05,hy+.38,z*.25],[hx-.45,hy+.75,z*.45],[hx-1.0,hy+.85,z*.55],[hx-1.4,hy+.7,z*.55]],[[.12,.12],[.1,.1],[.07,.07],[.01,.01]],hi?7:5,E)
 // folded wings: ribbed, stepped, pointing back and up over the haunch
 for(const side of [-1,1]){
  const o=[1.6,2.45,side*.55]
  for(let k=0;k<(hi?4:2);k++)s.geo(slab([[0,0],[.5,0],[-1.9+k*.2,1.3-k*.25],[-2.2+k*.2,1.05-k*.25]],.1,.02),k%2?E:M,frame([o[0]-k*.25,o[1]-k*.12,o[2]+side*k*.06],[1,0,0],[0,1,side*.55]))
 }
 // tail: curls over the ledge back toward the wall
 tube(s,[[-.9,1.3,0],[-1.4,1.0,.2],[-1.3,.55,.45],[-.8,.4,.55]],[[.26,.26],[.2,.2],[.14,.14],[.03,.03]],hi?8:5,M)
 return s
}

// ── The votary ─────────────────────────────────────────────────────────────────────────────────
// A robed figure for a niche: fluted robe falling straight to a stepped base, hands folded at the
// breast on a lamp, a hood drawn up into a crown of seven rays. Faces +X. Height about 6.4.
export function votary({detail=1}={}){
 const s=new Sculpt(36),M=ROLE.metal,E=ROLE.edge,L=ROLE.lamp,hi=detail>.5,seg=hi?24:12
 s.geo(rbox(1.7,.3,1.5,.03),E,at(0,.15,0));s.geo(rbox(1.5,.24,1.3,.03),M,at(0,.42,0))
 const flute=hi?a=>1+.045*Math.cos(a*12):undefined
 lathe(s,[[.54,.62,.56,0,0,flute],[1.6,.58,.52,0,0,flute],[3.2,.55,.48,0,0,flute],[4.25,.66,.52,0,0,flute],[4.75,.62,.46],[4.95,.3,.26]],seg,M,{start:true})
 lathe(s,[[4.85,.32,.28],[5.15,.36,.33],[5.5,.33,.3],[5.72,.16,.16]],hi?14:8,M,{end:true})
 s.geo(slab([[-.4,0],[.4,0],[.34,.72],[0,.86],[-.34,.72]],.12,.02),E,frame([-.18,4.98,0],[0,0,1],[0,1,0]))
 for(let i=0;i<7;i++){const a=(i-3)*.32;s.geo(slab(blade(.16,.7,.5).map(([x,y])=>[x,-y]),.06,.012),i%2?M:E,frame([-.2,5.55,0],[0,0,1],[0,1,0]).multiply(at(0,0,0,0,0,-a)).multiply(at(0,.15,0)))}
 // folded arms (a stepped sleeve band) and the lamp held at the breast
 s.geo(rbox(.34,.38,1.18,.06),M,at(.5,3.95,0));s.geo(rbox(.2,.12,1.24,.03),E,at(.6,3.72,0))
 lathe(s,[[3.78,.05,.05,.7,0],[3.86,.2,.2,.7,0],[4.08,.22,.22,.7,0],[4.2,.1,.1,.7,0]],hi?12:6,L,{start:true,end:true})
 lathe(s,[[4.18,.13,.13,.7,0],[4.26,.06,.06,.7,0]],8,E,{end:true})
 s.geo(rbox(.06,2.6,.28,.02),E,at(.58,2.45,0))
 return s
}

// ── Finial ─────────────────────────────────────────────────────────────────────────────────────
// A crown finial for a tier corner: stepped pedestal, a fluted drum, a lens-shaped knop with four
// fins, a needle. Height about 6.6.
export function finial({detail=1}={}){
 const s=new Sculpt(34),M=ROLE.metal,E=ROLE.edge,S=ROLE.stone,hi=detail>.5,seg=hi?16:8
 const fl=hi?a=>1+.06*Math.cos(a*8):undefined
 s.geo(rbox(1.5,.5,1.5,.04),S,at(0,.25,0));s.geo(rbox(1.25,.14,1.25,.02),E,at(0,.57,0))
 lathe(s,[[.64,.42,.42,0,0,fl],[1.9,.36,.36,0,0,fl],[2.0,.5,.5],[2.15,.5,.5],[2.6,.66,.66],[3.1,.5,.5],[3.3,.18,.18],[5.4,.06,.06],[6.6,.01,.01]],seg,M,{start:true})
 for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;s.geo(slab([[0,0],[.7,0],[.25,1.6],[0,1.9]],.07,.015),E,frame([Math.cos(a)*.3,2.15,Math.sin(a)*.3],[Math.cos(a),0,Math.sin(a)],[0,1,0]))}
 return s
}

// ── Bracket lantern ────────────────────────────────────────────────────────────────────────────
// A wall lantern on a scrolled iron arm: origin on the wall, +X out of it. A hexagonal cage of
// warm glass under a stepped cap and a short spike. Height about 2.4.
export function lantern({detail=1}={}){
 const s=new Sculpt(30),M=ROLE.metal,E=ROLE.edge,L=ROLE.lamp,hi=detail>.5
 s.geo(rbox(.12,.9,.5,.02),M,at(.06,0,0))
 tube(s,[[.1,.25,0],[.55,.3,0],[.95,.45,0],[1.12,.72,0],[1.1,.95,0]],[[.05,.05],[.05,.05],[.045,.045],[.04,.04],[.04,.04]],hi?6:4,M,{up:[0,0,1]})
 tube(s,[[.1,-.3,0],[.6,0,0],[.95,.25,0]],[[.04,.04],[.04,.04],[.03,.03]],hi?6:4,M,{up:[0,0,1]})
 const cx=1.1
 lathe(s,[[-.55,.02,.02,cx],[-.4,.12,.12,cx],[-.3,.26,.26,cx]],6,M,{start:true})
 lathe(s,[[-.3,.24,.24,cx],[.35,.3,.3,cx]],6,L)
 if(hi)for(let i=0;i<6;i++){const a=i/6*TAU;s.geo(rbox(.035,.68,.035,.008),M,at(cx+Math.cos(a)*.27,.02,Math.sin(a)*.27))}
 lathe(s,[[.35,.36,.36,cx],[.45,.36,.36,cx],[.62,.2,.2,cx],[.7,.08,.08,cx],[.95,.01,.01,cx]],6,E,{start:true})
 return s
}

// ── Sunburst crest ─────────────────────────────────────────────────────────────────────────────
// A cast crest for a crown face: a half-sun of rays behind a chevroned shield, over a stepped
// coping. Origin on the wall face at the crest's foot, +X out of the wall. About 5 wide.
export function crest({detail=1}={}){
 const s=new Sculpt(30),M=ROLE.metal,E=ROLE.edge,D=ROLE.recess,hi=detail>.5
 const F=(x,y,o=0)=>frame([o,y,x],[0,0,1],[0,1,0])
 s.geo(slab(disc(2.2,hi?32:16).filter(([,y])=>y>1e-6).concat([[-2.2,0],[2.2,0]]).sort((a,b)=>Math.atan2(a[1],a[0])-Math.atan2(b[1],b[0])),.16,.02),D,F(0,1.1,.08))
 const n=hi?11:7
 for(let i=0;i<n;i++){const a=(i+.5)/n*Math.PI,c=Math.cos(a),sn=Math.sin(a),w=.16
  s.geo(slab([[c*.6-sn*w,sn*.6+c*w],[c*.6+sn*w,sn*.6-c*w],[c*2.15+sn*w*1.6,sn*2.15-c*w*1.6],[c*2.15-sn*w*1.6,sn*2.15+c*w*1.6]],.12,.02),i%2?E:M,F(0,1.1,.22))}
 s.geo(slab([[-.95,-.2],[.95,-.2],[.95,1.0],[0,1.7],[-.95,1.0]],.24,.04),M,F(0,.15,.36))
 for(let k=0;k<3;k++)s.geo(slab([[-.75,.4],[-.75,.2],[0,-.25],[.75,.2],[.75,.4],[0,-.05]],.08,.015),E,F(0,1.2-k*.38,.52))
 s.geo(rbox(.3,.34,4.8,.03),E,at(.2,0,0))
 s.geo(rbox(.4,.22,5.0,.03),M,at(.2,-.25,0))
 return s
}

// ── Shared metal material ──────────────────────────────────────────────────────────────────────
// Alloys as instance tint (linear F0-ish albedo). Gold and brass are both the one city gold
// (src/gold.js), so the eagles, crests and finials match the gilt lines on the towers.
export const ALLOY={gold:GOLD.f0,brass:GOLD.f0,bronze:[.62,.38,.22],verdigris:[.3,.52,.44],nickel:[.62,.62,.6],iron:[.16,.16,.18]}
const VERT=`
 attribute float role,cavity;
 attribute vec4 iTint;
 varying vec3 vW,vN;varying float vRole,vCav;varying vec3 vTint;
 void main(){
  mat4 im=instanceMatrix;
  vec3 org=(modelMatrix*vec4(im[3].xyz,1.)).xyz;
  float d=distance(org,cameraPosition),sz=iTint.a;
  // drawn when BAND_NEAR*size <= distance < BAND_FAR*size
  if(d<float(BAND_NEAR)*sz||d>=float(BAND_FAR)*sz){gl_Position=vec4(2.,2.,2.,1.);return;}
  vec4 w=modelMatrix*im*vec4(position,1.);
  vW=w.xyz;vN=normalize(mat3(modelMatrix)*mat3(im)*normal);
  vRole=role;vCav=cavity;vTint=iTint.rgb;
  gl_Position=projectionMatrix*viewMatrix*w;
 }`
const FRAG=`
 varying vec3 vW,vN;varying float vRole,vCav;varying vec3 vTint;
 uniform vec3 moon;
 uniform sampler2D paper;
 float n(vec2 p){return texture2D(paper,p/256.).r;}
 ${busGLSL}
 ${spillGLSL}
 ${reflectGLSL}
 ${gloomGLSL}
 ${goldGLSL}
 // The moon's shadow map (src/lighting.js bakeMoon): the towers shade the casts too.
 uniform mat4 shadowMatrix;uniform sampler2D shadowMapStatic;uniform float texel;
 float moonOn(vec3 p,vec3 N){
  vec3 uvw=(shadowMatrix*vec4(p+N*.3,1.)).xyz*.5+.5;
  if(texel<=0.||max(abs(uvw.x-.5),abs(uvw.y-.5))>.5)return .35;
  float d=uvw.z-.000105,s=0.;
  for(int i=0;i<4;i++){vec2 o=(vec2(i&1,i>>1)-.5)*texel;s+=step(d,texture2D(shadowMapStatic,uvw.xy+o).x);}
  return s*.25;
 }
 float hh(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
 // What polished metal mirrors in this city at night: a black-violet zenith, the ember sky low
 // down, and at and below the horizon the city itself (towers of lit windows, gilt and floodlit
 // stone, the amber haze of the lamplit streets). Broken into storeys so a turning plane flickers
 // through lit and dark bands the way a mirror carried past a lit facade does. A moon lobe aloft.
 vec3 nightEnv(vec3 r,float y){
  float e=r.y;
  vec3 zen=vec3(.03,.018,.035),sky=vec3(.4,.13,.07),city=vec3(.36,.29,.22),pit=vec3(.34,.24,.15);
  vec3 c=mix(sky,zen,smoothstep(.08,.7,e));
  float az=atan(r.z,r.x);
  vec2 q=vec2(az*6.,e*14.),f=fract(q);vec3 cell=vec3(floor(q),3.);
  float soft=sin(f.x*3.1416)*sin(f.y*3.1416);
  float storeys=.55+.45*soft*hh(cell);
  // a lit window or a floodlit gilt band, now and then: the hot points a polished curve picks up
  float win=smoothstep(.84,.95,hh(cell+7.))*soft*soft*smoothstep(.25,-.05,e);
  c=mix(c,city*storeys,smoothstep(.16,-.06,e))+vec3(1.,.82,.58)*win*1.1;
  c=mix(c,pit,smoothstep(-.35,-.9,e)*(1.-smoothstep(200.,460.,y)));
  c+=vec3(1.,.5,.2)*.3*exp(-abs(e-.06)*16.);                     // the hot line of the horizon
  c+=vec3(.35,.45,.6)*pow(max(dot(r,moon),0.),40.)*smoothstep(200.,480.,y);
  return c;
 }
 void main(){
  vec3 N=normalize(vN);
  vec3 V=normalize(cameraPosition-vW);
  if(dot(N,V)<0.)N=-N;
  float dist=distance(vW,cameraPosition);
  float cav=clamp(vCav,0.,1.),role=vRole;
  vec3 c;
  if(role>.5&&role<1.5){
   // dark dressed stone under the metal: lamp light and a little sky, no shine
   vec3 st=vec3(.03,.034,.05);
   c=st*(.35+.65*cav)*(.6+.4*max(N.y,0.))+st*spill(vW,N)*1.2;
  }else if(role>3.5){
   // lamp glass: a low warm light, the same temperature as every lamp in the city
   c=vec3(1.,.66,.34)*(.55+.25*cav);
  }else{
  #ifdef STONE
   // carved stone in the tower's own colour: sky from above, lamp from below, the cavity's dark
   float deep=step(2.5,role),edge=step(1.5,role)*(1.-deep);
   vec3 alb=vTint*(1.+.3*edge)*(1.-.55*deep);
   float up=max(N.y,0.);
   c=alb*(vec3(.16,.11,.12)*(.25+.75*cav)*(.55+.45*up)+vec3(.5,.14,.07)*.35*up*cav+spill(vW,N)*1.7*(.4+.6*cav));
   c+=vec3(.05,.03,.025)*pow(1.-max(dot(N,V),0.),3.)*cav;            // a dull rim where the stone turns
  #else
   vec3 F0=vTint;
   float edge=step(1.5,role)*(1.-step(2.5,role)),deep=step(2.5,role);
   // patina gathers where the sky cannot reach: brown-black, matte
   float pat=clamp(smoothstep(.38,.92,1.-cav)+.55*deep,0.,1.);
   if(distance(F0,GOLD_F0)<.004){
    // Gold is lit as the gilt on the towers is; burnished edges stay a little sharper.
    reflP=vW;
    c=gold(vW,N,V,goldRough(${GOLD.rough.toFixed(3)}*(1.-.3*edge),dist,fwidth(N)),1.,moonOn(vW,N),pat)*(1.45+.6*edge);
   }else{
   vec3 alloy=mix(F0*(1.+.18*edge),F0*vec3(.2,.15,.11)+vec3(.012,.009,.006),pat);
   float rough=mix(.12,.7,pat);
      vec3 Nn=N;
   vec3 R=reflect(-V,Nn);
   float nv=max(dot(Nn,V),0.);
   vec3 fres=alloy+(1.-alloy)*pow(1.-nv,5.)*(1.-.7*pat);
   // rough metal sees a blurred, dimmer world: blend toward the env along the normal
   vec3 env=mix(nightEnv(R,vW.y),nightEnv(normalize(mix(R,Nn,.6)),vW.y)*.75,rough);
   vec3 lamp=spill(vW,Nn);
   c=env*fres*1.7;
   c+=lamp*alloy*(1.2+2.2*pow(max(dot(R,Nn),0.),2.))*(1.-.5*pat); // lamplight in the polish
   c+=alloy*vec3(.022,.014,.01)*(.4+.6*cav);                        // the faint ambient of a city night
   }
   c*=mix(.35,1.,cav);
  #endif
  }
  gl_FragColor=vec4(bus(c,vW,N),1.);
 }`
// One material per distance band. u: the shared uniform bag (moon, light grids, paper, clock).
// The bag itself is the uniforms object, so light grids the bake swaps in later are seen here too.
export function metalMaterial(u,near=0,far=1e5,stone=false){
 for(const k in reflectU)if(!(k in u))u[k]=reflectU[k]
 return new T.ShaderMaterial({uniforms:u,defines:{BAND_NEAR:near.toFixed(1),BAND_FAR:far.toFixed(1),...(stone?{STONE:1}:{})},vertexShader:VERT,fragmentShader:FRAG,side:T.DoubleSide})
}
// An InstancedMesh of one sculpt: items [{m:Matrix4, tint:[r,g,b], size}] in world space.
export function statueMesh(src,u,items,near=0,far=1e5,stone=false){
 // a view of the sculpt's buffers with this mesh's own instance attribute
 const geo=new T.BufferGeometry();for(const k in src.attributes)geo.setAttribute(k,src.attributes[k]);geo.setIndex(src.index)
 geo.boundingSphere=src.boundingSphere;geo.boundingBox=src.boundingBox
 const mesh=new T.InstancedMesh(geo,metalMaterial(u,near,far,stone),items.length)
 const tint=new Float32Array(items.length*4)
 items.forEach((it,i)=>{mesh.setMatrixAt(i,it.m);tint.set([...it.tint,it.size??1],i*4)})
 geo.setAttribute('iTint',new T.InstancedBufferAttribute(tint,4))
 mesh.computeBoundingSphere();mesh.frustumCulled=items.length<3
 return mesh
}
