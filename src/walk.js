// Walking (Claude TD, 2026-12-16). First-person, unhurried movement on authored ground.
// Pure module: no DOM. main.js feeds input and applies the camera pose.
// Ground and walls come from the shared collision world (world.cast); each area adds an
// authored footprint so nobody wanders off the lit, composed part of a street.
import * as T from 'three'

export const EYE=1.62
const BODY=.32, STEP=.45, WALK=1.45, STROLL=3.4, TURN=1.5, TILT=1.1
// Authored walkable areas. box: [xmin,xmax,zmin,zmax] footprint on top of the collision ground.
// takeoff: an open-air point checked by test/walk.mjs (glider sphere clear, run ahead clear).
export const AREAS=[
 {id:'terrace',name:'The Terrace',short:'Terrace',place:3,start:[0,-1.63,-1.2],yaw:0,box:[-16.5,16.5,-2.75,11.9],terrace:true},
 {id:'quarter',name:'Old Quarter · tram avenue',short:'Old Quarter',place:1,start:[-1.35,-325,-31],yaw:0,box:[-46,46,-82,16],floor:-312,takeoff:[-2,-306,-42],takeoffYaw:Math.PI/2},
 // The Crescent rondel (src/east.js, centre [174,11.3,-262], r 13), facing the Garnet's marquee to
 // the east. Rondel cabs sweep the north side at r 11.45 (life.js), so the north half keeps to
 // r 9.2; the east edge stops short of the cinema steps.
 {id:'crescent',name:'The Crescent · Garnet marquee',short:'The Crescent',start:[171,11.3,-260],yaw:-Math.PI/2,
  box:[162,182,-274,-250],circle:[174,-262,12,9.2,-258],deck:11.3},
]
export const area=id=>AREAS.find(a=>a.id===id)
// Inside an area's authored footprint (box, and circle when present).
export function inside(a,x,z){
 const [x0,x1,z0,z1]=a.box
 if(x<x0||x>x1||z<z0||z>z1)return false
 if(!a.circle)return true
 const [cx,cz,r,rNorth,zNorth]=a.circle
 return Math.hypot(x-cx,z-cz)<=(z<zNorth?rNorth:r)
}

// Nearest supported area to a point, within reach metres of its footprint (null if none).
export function nearby(p,reach=170){
 let best=null,dist=reach
 for(const a of AREAS){
   const [x0,x1,z0,z1]=a.box
   const dx=Math.max(x0-p.x,0,p.x-x1),dz=Math.max(z0-p.z,0,p.z-z1),dy=Math.abs(p.y-a.start[1])
   const d=Math.hypot(dx,dy,dz)
   if(d<dist){dist=d;best=a}
 }
 return best
}

export function createWalk(world){
 const feet=new T.Vector3(),vel=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),n=new T.Vector3()
 let here=null,yaw=0,pitch=0,bob=0,blocked=0
 const cast=(p,q,r)=>world.cast(p,q,r)
 // Ground under (x,z) within a step of height y; null if there is none (an edge).
 function ground(x,y,z){
   const h=cast(a.set(x,y+STEP+.6,z),b.set(x,y-STEP-.6,z),.2)
   // An authored deck (the rondel's painted disc carries no collision) underlies the footprint.
   const deck=here?.deck
   if(!h&&deck===undefined)return null
   const g=h?Math.max(a.y+(b.y-a.y)*h.t-.2,deck??-Infinity):deck
   return Math.abs(g-y)<=STEP?g:null
 }
 // Sweep the body at knee and chest height; return the free fraction of the move.
 function sweep(from,d){
   let t=1
   for(const k of[.62,1.3]){
     const h=cast(a.set(from.x,from.y+k,from.z),b.set(from.x+d.x,from.y+k,from.z+d.z),BODY)
     if(h&&h.t<t){t=h.t;n.copy(h.normal)}
   }
   return t
 }
 function enter(spot,pose={}){
   here=spot
   feet.fromArray(pose.at||spot.start)
   const g=ground(feet.x,feet.y,feet.z);if(g!==null)feet.y=g
   yaw=pose.yaw??spot.yaw;pitch=pose.pitch??0;vel.set(0,0,0);bob=0;blocked=0
 }
 const move=new T.Vector3(),want=new T.Vector3(),wall=new T.Vector3(),part=new T.Vector3()
 // input: forward, side in [-1,1]; run; turn, tilt in [-1,1] (keys); look {dx,dy} radians.
 function update(dt,input={}){
   if(!here)return
   dt=Math.min(Math.max(+dt||0,0),.1)
   yaw+=(input.turn||0)*TURN*dt+(input.look?.dx||0)
   pitch=T.MathUtils.clamp(pitch+(input.tilt||0)*TILT*dt+(input.look?.dy||0),-1.25,1.48)
   const f=T.MathUtils.clamp(input.forward||0,-1,1),s=T.MathUtils.clamp(input.side||0,-1,1)
   const pace=input.run?STROLL:WALK,len=Math.hypot(f,s)||1
   const sy=Math.sin(yaw),cy=Math.cos(yaw)
   want.set((-sy*f+cy*s)/len*pace*Math.min(1,len),0,(-cy*f-sy*s)/len*pace*Math.min(1,len))
   // Ease in over ~0.4 s and out a little faster: a person, not a camera dolly.
   vel.lerp(want,1-Math.exp(-dt*(want.lengthSq()?5:7)))
   if(vel.lengthSq()<1e-4){vel.set(0,0,0);bob*=Math.exp(-dt*4);return}
   move.copy(vel).multiplyScalar(dt)
   let hit=false
   for(let i=0;i<3&&move.lengthSq()>1e-8;i++){
     const t=sweep(feet,move)
     if(t>=1){step(move);break}
     hit=true
     const ok=Math.max(0,t-.02)
     wall.copy(n)
     step(part.copy(move).multiplyScalar(ok))
     move.multiplyScalar(1-ok)
     wall.y=0;if(wall.lengthSq()<1e-6)break;wall.normalize()
     move.addScaledVector(wall,-move.dot(wall))
   }
   if(hit)blocked=.6
   blocked=Math.max(0,blocked-dt)
   bob+=dt*vel.length()*5.2
 }
 // Accept a horizontal step only onto ground (no edges) and inside the authored footprint.
 function step(d){
   // At an edge, keep whichever axis still lands on ground, so the walker slides along it.
   const dx=d.x,dz=d.z
   if(place(dx,dz)||place(dx,0)||place(0,dz))return true
   blocked=1.2;return false
 }
 const probe=new T.Vector3()
 function place(dx,dz){
   if(!dx&&!dz)return false
   if(sweep(feet,probe.set(dx,0,dz))<1)return false
   const x=feet.x+dx,z=feet.z+dz
   if(!inside(here,x,z)){blocked=1.2;return false}
   const g=ground(x,feet.y,z)
   if(g===null){blocked=1.2;return false}
   feet.set(x,g,z);return true
 }
 // Camera pose. Bob is a few centimetres, gone when standing still.
 function pose(camera){
   const v=Math.min(1,vel.length()/WALK)
   camera.position.set(feet.x,feet.y+EYE+Math.sin(bob)*.022*v,feet.z)
   camera.rotation.set(pitch,yaw,Math.sin(bob*.5)*.003*v,'YXZ')
 }
 // A safe takeoff: rise above the walker if the glider fits there, otherwise the area's own point.
 // Lowest clear height first (a short rise, not a jump), then the heading nearest the gaze.
 function takeoff(clear){
   const low=Math.max(feet.y+EYE+3.2,here.floor??-1e9)
   for(let rise=0;rise<=24;rise+=4){
     const up=[feet.x,low+rise,feet.z]
     if(cast(a.set(feet.x,feet.y+EYE,feet.z),b.fromArray(up),.6))break
     for(const k of[0,1,-1,2,-2,3,-3,4,-4,5,-5,6]){
       const y=yaw+k*Math.PI/6
       if(clear(up,y))return {at:up,yaw:y}
     }
   }
   return here.takeoff?{at:here.takeoff,yaw:here.takeoffYaw??here.yaw}:null
 }
 return {enter,update,pose,takeoff,ground,
   get area(){return here},get feet(){return feet},get yaw(){return yaw},get pitch(){return pitch},
   get moving(){return vel.lengthSq()>1e-4},get blocked(){return blocked>0},leave(){here=null}}
}

// Glider clearance at a takeoff point: open air around it and a clear run ahead.
export function clearForGlider(world,p,yaw){
 const o=new T.Vector3(...p),q=new T.Vector3()
 for(const d of[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]])
   if(world.cast(o,q.set(...d).multiplyScalar(4).add(o),2.4))return false
 return !world.cast(o,q.set(-Math.sin(yaw),0,-Math.cos(yaw)).multiplyScalar(30).add(o),2.4)
}
