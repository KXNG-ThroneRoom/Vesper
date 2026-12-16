// A shared path for the map, the next-turn cue and optional assisted flight.
// Replan only after leaving the path, never in the animation loop's hot path.
import {Vector3,MathUtils} from 'three'
import {planRoute} from './route.js'

export function createCourse(world) {
  const pos=new Vector3(),delta=new Vector3(),to=new Vector3(),next=new Vector3()
  let settle=0
  let steps=[],target=null,retry=0,following=false,arrived=false
  const state={point:new Vector3(),yaw:0,pitch:0,bank:0,speed:0}
  const angle=x=>Math.atan2(Math.sin(x),Math.cos(x))
  const blocked=p=>world.cast(pos,to.fromArray(p),2.45)
  function set(place,from){
    settle=0;target=place;following=false;arrived=false
    steps=place?planRoute(world,from,place.point)||[]:[]
    retry=performance.now()+1800
  }
  function hint(me,now){
    pos.set(me.x,me.y,me.z)
    if(!target||following||arrived)return
    // Skip a corner only if the straightened leg is still clear.
    while(steps.length>1&&!blocked(steps[1]))steps.shift()
    if(now>=retry&&(!steps.length||blocked(steps[0])))set(target,pos.toArray())
  }
  function start(position,pilot){
    set(target,position.toArray())
    if(!steps.length)return false
    state.point.copy(position);state.yaw=pilot.yaw;state.pitch=pilot.pitch
    state.bank=pilot.bank;state.speed=Math.min(18,pilot.speed)
    following=true
    return true
  }
  function advance(dt){
    // Slow into tight bends. Preserving straight swept legs prevents cutting
    // corners through masonry. Look toward the next street just before turning.
    const s=state
    to.fromArray(steps[0]);delta.subVectors(to,s.point)
    const d=delta.length()
    if(steps.length>1&&d<12){
      next.fromArray(steps[1]).sub(to).normalize()
      delta.normalize().lerp(next,(1-d/12)*.65)
    }
    // Approach street scenes facing their lights, even when the last leg was a vertical dive.
    // The camera follows this heading while the swept path stays exactly the same.
    const framing=target.look && steps.length===1 && d<21
    s.gaze=null
    if(framing){
      const gaze=next.fromArray(target.look).sub(to)
      const mix=1-MathUtils.smoothstep(d,3,21)
      // The camera can look farther down than the wings can safely tilt.
      const angleDown=Math.atan2(gaze.y,Math.hypot(gaze.x,gaze.z))
      s.gaze=MathUtils.lerp(s.pitch*.6,Math.max(-1.22,angleDown),mix)
      delta.normalize().lerp(gaze.normalize(),mix)
    }
    const turn=Math.hypot(delta.x,delta.z)>.001?angle(Math.atan2(-delta.x,-delta.z)-s.yaw):0
    const pitch=MathUtils.clamp(Math.atan2(delta.y,Math.hypot(delta.x,delta.z)),-.85,.8)
    s.yaw+=turn*(1-Math.exp(-4*dt))
    s.pitch=MathUtils.damp(s.pitch,pitch,4,dt)
    s.bank=MathUtils.clamp(-turn*.6,-.6,.6)
    const speed=framing?Math.min(15,3+d):Math.min(22,5+1.6*d)*Math.max(.05,Math.cos(turn))
    s.speed=MathUtils.damp(s.speed,speed,6,dt)
    const step=Math.min(d,dt*s.speed)
    if(step>=d){
      s.point.copy(to)
      if(framing&&(settle+=dt)<.65)return s
      steps.shift()
      if(!steps.length){following=false;arrived=true}
    }else s.point.lerp(to,step/d)
    return s
  }
  return {set,start,hint,advance,stop(){following=false},
    get steps(){return steps},get active(){return following},get arrived(){return arrived}}
}
