// The tram avenue on the abyss floor (src/strata.js) runs north along x = 0, straight through the
// bases of the towers that stand over it. Those bases are vaulted: one arch, the same all the way
// along, and this module is its single source of truth.
//   paint.js      cuts the arch out of every AVENUE material (the skyline, the south district, the
//                 facade dressing), so the avenue shows through the bases.
//   collision.js  ignores tower solids inside the same arch (a void that applies to AVENUE solids
//                 only), so the avenue that is drawn can be walked. Shops, lamps and kerbs stay solid.
//   lining()      draws the faces the cut lays open (the vault soffit, the springing walls at the
//                 arch's edges, the north end wall) and is gathered as solid lining, so a tower over
//                 the avenue reads as a vaulted base, not a building with no bottom.
// The arch: |x| < HALF, y below CROWN - K x², z north to NORTH (the cut runs on south without end).
import {voids} from './collision.js'

// north: -240 carries the arch on through the base of the tower at (24,-210) (z -234.5..-185.5),
// which stood on the avenue's east tram line, lamps and shopfronts (it was -175, ending short of it).
export const ARCH={half:16,crown:-290,k:.05,north:-240,south:3000}
const {half:HALF,crown:CROWN,k:K,north:NORTH,south:SOUTH}=ARCH
const FLOOR=-326 // the lining stops just under the paving (y -325)
export const archTop=x=>CROWN-K*x*x
const f=v=>(Number.isInteger(v)?v.toFixed(1):String(v))
// GLSL: is this world point inside the arch?
export const archGLSL=`bool avenueCut(vec3 p){return p.y<${f(CROWN)}-${f(K)}*p.x*p.x&&abs(p.x)<${f(HALF)}&&p.z>${f(NORTH)};}`

if(!voids.avenue){
 voids.avenue=true
 // s runs along +z; the top follows the arch (arch: K), no reach past the north end.
 voids.push({c:[0,CROWN,(NORTH+SOUTH)/2],dir:[0,1],hl:(SOUTH-NORTH)/2,hw:HALF,slope:0,lo:-80,hi:0,arch:K,reach:0,only:'AVENUE'})
}

// Lining for every AVENUE box the arch passes through. Boxes are read from the scene (world
// axis-aligned bounds of each instance); the faces are cut on one shared grid, so overlapping boxes
// never draw the same face twice. root: the subtree to read (skip: one subtree left out).
// Returns a draw function for batch.js assemble(), in world coordinates.
export function lining(root,T,skip=null){
 root.updateMatrixWorld(true)
 const m=new T.Matrix4(),c=new T.Color(),unit=new T.Box3(new T.Vector3(-.5,-.5,-.5),new T.Vector3(.5,.5,.5)),bb=new T.Box3()
 const boxes=[],meshes=[]
 const walk=o=>{if(o===skip)return;if(o.isInstancedMesh)meshes.push(o);o.children.forEach(walk)}
 walk(root)
 for(const o of meshes){
  if(!o.material?.defines?.AVENUE||o.material.defines.FACADE)continue
  for(let i=0;i<o.count;i++){
   o.getMatrixAt(i,m);m.premultiply(o.matrixWorld);bb.copy(unit).applyMatrix4(m)
   const x0=Math.max(bb.min.x,-HALF),x1=Math.min(bb.max.x,HALF),z0=Math.max(bb.min.z,NORTH),z1=bb.max.z
   // Outside the arch; or ornament too slight to leave an opening worth lining.
   if(x1<=x0||z1<=z0||bb.max.x-bb.min.x<1.5||bb.max.z-bb.min.z<1.5)continue
   const near=x0<=0&&x1>=0?0:Math.min(Math.abs(x0),Math.abs(x1)) // the box's |x| nearest the crown
   if(bb.min.y>=archTop(near)||bb.max.y<=FLOOR)continue // wholly above the arch, or under the floor
   o.getColorAt?.(i,c)
   const col=o.instanceColor?((c.r*255)<<16|(c.g*255)<<8|(c.b*255)):0x15141f
   boxes.push({x0:bb.min.x,x1:bb.max.x,y0:bb.min.y,y1:bb.max.y,z0:bb.min.z,z1:bb.max.z,col,vol:(bb.max.x-bb.min.x)*(bb.max.y-bb.min.y)*(bb.max.z-bb.min.z)})
  }
 }
 boxes.sort((a,b)=>b.vol-a.vol) // the largest box covering a cell gives it its colour
 const dim=(col,s)=>((col>>16&255)*s)<<16|((col>>8&255)*s)<<8|((col&255)*s)
 // Sorted unique breakpoints, clipped to [lo,hi].
 const cuts=(vals,lo,hi)=>[...new Set(vals.filter(v=>v>lo&&v<hi).concat([lo,hi]).map(v=>+v.toFixed(3)))].sort((a,b)=>a-b)
 return function draw({quad}){
  if(!boxes.length)return
  const zEnd=Math.max(...boxes.map(b=>b.z1))
  const xs=cuts(boxes.flatMap(b=>[b.x0,b.x1]).concat(Array.from({length:2*HALF+1},(_,i)=>i-HALF)),-HALF,HALF)
  const zs=cuts(boxes.flatMap(b=>[b.z0,b.z1]),NORTH,zEnd)
  // Soffit: for each x strip, runs along z of cells whose covering box spans the arch there.
  for(let i=0;i<xs.length-1;i++){
   const u=xs[i],v=xs[i+1],xm=(u+v)/2,ym=archTop(xm)
   let run=null
   const flush=()=>{if(!run)return
    const b=run.b,ya=Math.min(Math.max(archTop(u),b.y0),b.y1),yb=Math.min(Math.max(archTop(v),b.y0),b.y1)
    quad([u,ya,run.z0],[v,yb,run.z0],[v,yb,run.z1],[u,ya,run.z1],dim(b.col,.7));run=null}
   const here=boxes.filter(b=>xm>b.x0&&xm<b.x1&&b.y0<ym&&b.y1>ym)
   for(let j=0;here.length&&j<zs.length-1;j++){
    const zm=(zs[j]+zs[j+1])/2
    const b=here.find(b=>zm>b.z0&&zm<b.z1)
    if(run&&run.b===b&&run.z1===zs[j]){run.z1=zs[j+1];continue}
    flush();if(b)run={b,z0:zs[j],z1:zs[j+1]}
   }
   flush()
  }
  // Springing walls at x = ±HALF (the stone left standing outside the arch) and the north end wall
  // at z = NORTH. Each is a 1D strip of cells; a cell's wall covers the union of its boxes' heights.
  function wall(along,lo,hi,cover,top,emit){
   const ss=cuts(boxes.flatMap(b=>along(b)),lo,hi)
   let run=null
   const flush=()=>{if(run)emit(run.s0,run.s1,run.y0,run.y1,run.col);run=null}
   for(let j=0;j<ss.length-1;j++){
    const sm=(ss[j]+ss[j+1])/2,yTop=top(sm)
    const bs=boxes.filter(b=>cover(b,sm)&&b.y0<yTop&&b.y1>FLOOR)
    const y0=bs.length?Math.max(FLOOR,Math.min(...bs.map(b=>b.y0))):0,y1=bs.length?Math.min(yTop,Math.max(...bs.map(b=>b.y1))):0
    if(run&&bs.length&&run.y0===y0&&run.y1===y1&&run.s1===ss[j]&&run.col===bs[0].col){run.s1=ss[j+1];continue}
    flush();if(bs.length&&y1>y0)run={s0:ss[j],s1:ss[j+1],y0,y1,col:bs[0].col}
   }
   flush()
  }
  const flatTop=()=>archTop(HALF)
  for(const s of [-1,1]){
   const X=s*HALF
   wall(b=>[b.z0,b.z1],NORTH,zEnd,(b,z)=>b.x0<X&&b.x1>X&&z>b.z0&&z<b.z1,flatTop,
    (z0,z1,y0,y1,col)=>s>0?quad([X,y0,z0],[X,y0,z1],[X,y1,z1],[X,y1,z0],dim(col,.85)) // faces -x, into the arch
     :quad([X,y0,z1],[X,y0,z0],[X,y1,z0],[X,y1,z1],dim(col,.85)))
  }
  wall(b=>[b.x0,b.x1].concat(Array.from({length:2*HALF+1},(_,i)=>i-HALF)),-HALF,HALF,(b,x)=>b.z0<NORTH&&b.z1>NORTH&&x>b.x0&&x<b.x1,archTop,
   (x0,x1,y0,y1,col)=>{const t0=Math.min(y1,archTop(x0)),t1=Math.min(y1,archTop(x1))
    quad([x0,y0,NORTH],[x1,y0,NORTH],[x1,Math.max(y0,t1),NORTH],[x0,Math.max(y0,t0),NORTH],dim(col,.85))})
 }
}
