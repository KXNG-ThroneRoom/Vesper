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

// r8: the express is solid while it moves (src/movers.js) and the old envelope over the straight is
// gone. Wherever the train is on its loop, the guided flight keeps its 3.5 m clearance from every car.
{
 const {trainBoxes}=await import('../src/movers.js'),{LOOP}=await import('../src/railway-path.js')
 const guide=nightFlight(),path=[]
 for(let i=0;i<110*10;i++)path.push(guide(.1).point.clone())
 const n=world.train.count,data=new Float32Array(n*15),lo=new Float32Array(n*3),hi=new Float32Array(n*3),all=[0,0,0,0,0,0]
 const gap=(p,d)=>{let q=0;const dx=p.x-data[d],dy=p.y-data[d+1],dz=p.z-data[d+2]
  for(let k=0;k<3;k++){const l=Math.abs(dx*data[d+3+k*3]+dy*data[d+4+k*3]+dz*data[d+5+k*3])-data[d+12+k];if(l>0)q+=l*l}
  return Math.sqrt(q)}
 let worst=Infinity,where=null
 for(let s=0;s<LOOP.length;s+=2){
  trainBoxes(s,data,lo,hi,all)
  for(const p of path){
   if(p.x<all[0]-40||p.x>all[3]+40||p.y<all[1]-40||p.y>all[4]+40||p.z<all[2]-40||p.z>all[5]+40)continue
   for(let i=0;i<n;i++){const g=gap(p,i*15);if(g<worst){worst=g;where=[s,p.toArray().map(Math.round)]}}
  }
 }
 console.log('guided flight to the train, anywhere on its loop:',worst.toFixed(1),'m at nose s',where[0],'glider',JSON.stringify(where[1]))
 assert.ok(worst>3.5,'The guided flight passes within 3.5 m of the train')
 // a cast straight down onto a car meets it; the same cast where the train is not is clear
 const T0=world.train.boxes(0),c=[T0[45],T0[46],T0[47]]
 const down=(x,y,z)=>world.cast(new T.Vector3(x,y+25,z),new T.Vector3(x,y-1,z),2.4)
 assert.ok(down(...c)?.normal.y>.9,'The train is not solid')
 // the old envelope: over the straight, ahead of the train's nose at clock 0, the air is open now
 const ahead=[c[0]+T0[3]*90,c[1],c[2]+T0[5]*90]
 assert.ok(!down(...ahead),'Something still stands over the rails ahead of the train')
 console.log('train solid: a cast onto car 2 meets its roof; 90 m ahead of the train the rails are open')
}
