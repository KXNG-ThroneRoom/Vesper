// r5-cloth probe: cast through screen pixels of a posed view and print what wall is hit.
// node tools/cloth-pick.mjs eyeX eyeY eyeZ atX atY atZ px,py px,py ...   (1280x720, fov 59)
import * as T from 'three'
import {architecture} from '../src/architecture.js'
const a=process.argv.slice(2),eye=a.slice(0,3).map(Number),at=a.slice(3,6).map(Number)
const {world}=architecture(new T.Scene(),{})
const cam=new T.PerspectiveCamera(59,1280/720,.1,5000);cam.position.fromArray(eye);cam.lookAt(...at);cam.updateMatrixWorld()
for(const s of a.slice(6)){
 const [px,py]=s.split(',').map(Number),v=new T.Vector3(px/640-1,1-py/360,.5).unproject(cam).sub(cam.position).normalize()
 const end=cam.position.clone().addScaledVector(v,1500),h=world.cast(cam.position,end,.04)
 if(!h){console.log(s,'sky');continue}
 const p=cam.position.clone().addScaledVector(v,1500*h.t)
 console.log(s,'hit',p.toArray().map(Math.round).join(','),'n',h.normal.toArray().map(x=>+x.toFixed(2)).join(','),'d',Math.round(1500*h.t))
}
