// Which points at a given height can the eye see? Prints an ASCII plan (x across, z down).
import * as T from 'three'
import {architecture} from '../src/architecture.js'
import {createWorld} from '../src/collision.js'
const scene=new T.Scene();architecture(scene,{clock:{value:0}})
{const k=scene.children.indexOf(scene.getObjectByName('roads-deck'));scene.children.slice(k).forEach(o=>scene.remove(o))}
const w=createWorld(scene)
const eye=new T.Vector3(...(process.argv[2]||'-20,150,-140').split(',').map(Number)),ys=(process.argv[3]||'-110,-150,-200').split(',').map(Number)
const cam=new T.PerspectiveCamera(59,16/9,.3,3000);cam.position.copy(eye);cam.lookAt(new T.Vector3(...(process.argv[4]||'0,-200,-250').split(',').map(Number)));cam.updateMatrixWorld();cam.updateProjectionMatrix()
for(const y of ys){console.log('y',y,'  x -160..300 step 10, z -480..-40 step 10')
 for(let z=-480;z<=-40;z+=10){let row=''
  for(let x=-160;x<=300;x+=10){const p=new T.Vector3(x,y,z),s=p.clone().project(cam)
   if(Math.abs(s.x)>1||Math.abs(s.y)>1||s.z>1){row+=' ';continue}
   const h=w.cast(eye,p,.2);row+=h&&h.t<.995?'.':'#'}
  console.log(String(z).padStart(5),row)}}
