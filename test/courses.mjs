import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {createPilot} from '../src/pilot.js'
import {createCourse} from '../src/course.js'
import {mergePlaces} from '../src/atlas.js'
import {stops} from '../src/stops.js'
import assert from 'node:assert/strict'
const {world}=architecture(new T.Scene(),{})
const places=mergePlaces(stops)
const failed=[]
let tests=0,slow=0,minArm=20
for(const mode of ['terrace','local']){
 const bird=new T.Group(),camera=new T.PerspectiveCamera(60,1.6,.24,4600),pilot=createPilot(camera,bird,world)
 for(const p of places){
  if(mode==='terrace')pilot.launch()
  const path=createCourse(world)
  const t=performance.now()
  path.set(p,bird.position.toArray())
  slow=Math.max(slow,performance.now()-t)
  const legs=path.steps.length
  if(!path.start(bird.position,pilot)){failed.push([mode,p.name,'no path']);continue}
  let count=0
  while(path.active&&count++<4500){
   const prev=bird.position.clone(),dt=1/30
   if(!pilot.follow(dt,path.advance(dt))){failed.push([mode,p.name,'contact']);break}
   assert.ok(prev.distanceTo(bird.position)<1)
   minArm=Math.min(minArm,camera.position.distanceTo(bird.position))
  }
  if(count>=4500||bird.position.distanceTo(new T.Vector3(...p.point))>38)failed.push([mode,p.name,'missed',legs])
  if(p.look){
   const view=camera.getWorldDirection(new T.Vector3())
   const want=new T.Vector3(...p.look).sub(camera.position).normalize()
   assert.ok(view.dot(want)>.85,p.name+' faces away from its landmark')
  }
  tests++
 }
}
console.log({tests,slow:Math.round(slow),minArm,failed})
assert.equal(failed.length,0)
