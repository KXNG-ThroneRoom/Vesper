// r8: solids that move. The express (src/railway-train.js) is solid car by car wherever it is on the
// District Loop: one oriented box per unit (the engine as body, nose and chimney), placed from the
// scene clock by the same placeUnits the renderer's railCars uniforms use, so the boxes sit where
// the cars are drawn. This replaces the old clearance envelope over the straight (src/collision.js).
//
// movers(world, u) wraps world.cast (not world.still, the city alone). A cast first meets the static
// city; the train is swept only when the ray's bounds reach the train's, and only against the cars
// whose bounds they reach. The pose is refreshed once per clock value (13 boxes, 24 rail lookups).
//
// Not solid (yet): the Overhead's monorail cars swing and bank in their vertex shader
// (src/monorail.js skyPose) by a roll the CPU does not keep, so a CPU box would sit up to about
// a metre off the drawn car.
import {train} from './viaduct.js'
import {UNITS,unitOf,trainAt,placeUnits} from './railway-train.js'
import {sweepBoxes} from './collision.js'

// Layout boxes [unit, x0, x1, y0, y1, half width] in the train's straight layout (nose at x 0,
// rails at y 0, travelling +x), measured from the model itself so they follow any change to it.
// The ground light pools beside the cars (flat quads below the rails) are not body.
function layoutBoxes(){
  const bins=new Map()
  const put=(key,unit,pts)=>{
    let b=bins.get(key)
    if(!b)bins.set(key,b=[unit,Infinity,-Infinity,Infinity,-Infinity,0])
    for(const [x,y,z] of pts){
      b[1]=Math.min(b[1],x);b[2]=Math.max(b[2],x);b[3]=Math.min(b[3],y);b[4]=Math.max(b[4],y);b[5]=Math.max(b[5],Math.abs(z))
    }
  }
  // The engine is tall only at its chimney and short at its nose: three boxes, not one.
  const file=pts=>{
    const cx=pts.reduce((s,p)=>s+p[0],0)/pts.length,unit=unitOf(cx)
    if(unit>0)return put(unit,unit,pts)
    const top=Math.max(...pts.map(p=>p[1])),wide=Math.max(...pts.map(p=>Math.abs(p[2])))
    put(top>9.7&&wide<1.2?'stack':cx>-6.5?'nose':'body',0,pts)
  }
  train({
    box:(x,y,z,w,h,d)=>{
      const pts=[]
      for(let s=0;s<8;s++)pts.push([x+(s&1?.5:-.5)*w,y+(s&2?.5:-.5)*h,z+(s&4?.5:-.5)*d])
      file(pts)
    },
    quad:(a,b,c,d)=>{if([a,b,c,d].some(p=>p[1]>=0))file([a,b,c,d])},
    glow:()=>{}
  })
  return [...bins.values()]
}

let PARTS=null
const M=new Float64Array(16*UNITS.length)
// The train's boxes with its nose s metres along the loop: data gets 15 floats a box (centre, three
// unit axes, three half sizes), lo/hi each box's bounds, all the bounds of the whole train.
export function trainBoxes(s,data,lo,hi,all){
  PARTS??=layoutBoxes()
  placeUnits(s,M)
  all[0]=all[1]=all[2]=Infinity;all[3]=all[4]=all[5]=-Infinity
  PARTS.forEach(([k,x0,x1,y0,y1,hw],i)=>{
    const o=k*16,cx=(x0+x1)/2,cy=(y0+y1)/2,h=[(x1-x0)/2,(y1-y0)/2,hw],d=i*15
    for(let a=0;a<3;a++)data[d+a]=M[o+12+a]+M[o+a]*cx+M[o+4+a]*cy
    for(let a=0;a<3;a++)for(let e=0;e<3;e++)data[d+3+a*3+e]=M[o+a*4+e] // axes: along, up, right
    data.set(h,d+12)
    for(let e=0;e<3;e++){
      const r=Math.abs(M[o+e])*h[0]+Math.abs(M[o+4+e])*h[1]+Math.abs(M[o+8+e])*h[2]
      lo[i*3+e]=data[d+e]-r;hi[i*3+e]=data[d+e]+r
      all[e]=Math.min(all[e],lo[i*3+e]);all[e+3]=Math.max(all[e+3],hi[i*3+e])
    }
  })
  return PARTS.length
}

export function movers(world,u){
  PARTS??=layoutBoxes()
  const n=PARTS.length,at={s:0,v:0}
  const data=new Float32Array(n*15),lo=new Float32Array(n*3),hi=new Float32Array(n*3),all=[0,0,0,0,0,0]
  let posed=NaN
  function pose(t){
    if(t===posed)return
    posed=t
    trainBoxes(trainAt(t,at).s,data,lo,hi,all)
  }
  const box=[0,0,0,0,0,0]
  const reach=i=>!(hi[i*3]<box[0]||lo[i*3]>box[3]||hi[i*3+1]<box[1]||lo[i*3+1]>box[4]||hi[i*3+2]<box[2]||lo[i*3+2]>box[5])
  const base=world.cast
  world.cast=(a,b,r)=>{
    const h=base(a,b,r)
    pose(u.clock?.value??0)
    box[0]=Math.min(a.x,b.x)-r;box[1]=Math.min(a.y,b.y)-r;box[2]=Math.min(a.z,b.z)-r
    box[3]=Math.max(a.x,b.x)+r;box[4]=Math.max(a.y,b.y)+r;box[5]=Math.max(a.z,b.z)+r
    if(box[3]<all[0]||box[0]>all[3]||box[4]<all[1]||box[1]>all[4]||box[5]<all[2]||box[2]>all[5])return h
    const k=sweepBoxes(data,n,a,b,r,reach,h?h.t:1)
    return k||h
  }
  // For tests and tools: the train's boxes at scene time t (15 floats each), and how many.
  world.train={boxes:t=>{pose(t);return data},count:n,parts:PARTS}
  return world.train
}
