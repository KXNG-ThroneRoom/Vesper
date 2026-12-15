// Run with node test/flight.mjs after placing or moving district geometry.
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {createPilot} from '../src/pilot.js'
import {nightFlight} from '../src/night-flight.js'

const scene=new T.Scene()
const {world}=architecture(scene,{})
for(const [fps,aspect] of [[10,1.6],[30,.5],[60,1.6]]){
 const camera=new T.PerspectiveCamera(60,aspect,.24,4600),bird=new T.Group()
 const pilot=createPilot(camera,bird,world),guide=nightFlight()
 const dt=1/fps
 // Include the join from the end of the circuit back to the railway.
 for(let i=0;i<110*fps;i++){
   const pose=guide(dt)
   const where=()=>`${i/fps}s at ${pose.point.toArray().map(Math.round)}`
   if(world.cast(bird.position,pose.point,3.5))assert.fail('Flight clearance at '+where())
   if(!pilot.follow(dt,pose))assert.fail('Lost circuit at '+where())
   assert.ok(camera.position.distanceTo(bird.position)>5,'Obstructed chase camera at '+where())
 }
 const before=bird.position.clone()
 pilot.update(dt,{turn:.5,climb:.2})
 assert.ok(bird.position.distanceTo(before)<6,'Jump on manual takeover')
}
console.log('Night flight clears the district and hands off to manual flight.')
