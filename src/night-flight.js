import {CatmullRomCurve3,Vector3,MathUtils} from 'three'
import {arrival,circuit} from './district.js'

function path(points,closed){
 const curve=new CatmullRomCurve3(points.map(p=>new Vector3(...p)),closed)
 curve.arcLengthDivisions=points.length*80
 const length=curve.getLength()
 return {length,sample(m,out){
   const u=m/length
   return curve.getPointAt(closed?MathUtils.euclideanModulo(u,1):MathUtils.clamp(u,0,1),out)
 }}
}

// Distance along the route, in metres. The same chase camera and wing model
// serve both assisted and manual flight. Steering hands back the current pose.
export function nightFlight(){
 const entry=path(arrival,false),loop=path(circuit,true)
 let distance=-entry.length,speed=18,arriving=true
 const sample=(m,out)=>arriving&&m<0?entry.sample(m+entry.length,out):loop.sample(m,out)
 const a=new Vector3(),b=new Vector3(),c=new Vector3(),point=new Vector3()
 const state={point}
 return dt=>{
   // Look through the turn. Slow before the bends so the pilot has time to bank.
   sample(distance-4,a)
   sample(distance+6,b)
   sample(distance+18,c)
   c.sub(b).normalize()
   b.sub(a).normalize()
   const turn=Math.atan2(b.x*c.z-b.z*c.x,b.x*c.x+b.z*c.z)
   const target=19-9*MathUtils.smoothstep(Math.abs(turn),.08,.86)-2*Math.max(0,b.y)
   speed=MathUtils.damp(speed,target,2,dt)
   distance+=speed*dt
   if(distance>=loop.length){distance-=loop.length;arriving=false}
   sample(distance,point)
   state.speed=speed
   state.bank=MathUtils.clamp(turn*.84,-.68,.68)
   state.pitch=Math.asin(b.y)
   state.yaw=Math.atan2(-b.x,-b.z)
   return state
 }
}
