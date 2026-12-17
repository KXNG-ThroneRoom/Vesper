import * as T from 'three'
import {architecture} from '../src/architecture.js'
const scene=new T.Scene();const {world}=architecture(scene,{})
const C=new T.Vector3(31,109,-366.8),A=new T.Vector3(),B=new T.Vector3()
function march(o,d,max,step=40){for(let s=0;s<max;s+=step){A.copy(o).addScaledVector(d,s);B.copy(o).addScaledVector(d,Math.min(max,s+step));const h=world.cast(A,B,.01);if(h)return s+h.t*Math.min(step,max-s)}return max}
const P={terrace:[0,0,-8],terraceRail:[0,1,-20],market:[-48,-118,-181],bridge:[-70,-118,-150],loggia:[-55,43,-113],lyric:[144,0,-145.6],hotel:[-85,0,-280],club:[117,77,-270],
glasshouse:[66,-310,-184],washing:[-101,-316,-143],wickyard:[-78,-308,-141],belfryCut:[30,-111,-300],meridian:[78,-150,-252],spur:[29,-140,-150],crescent:[180,40,-130],
orangery:[196,219,-110],avenue:[0,-30,-200],viaduct:[0,-44,-127],tallow:[-63,-67,-114],undercroft:[0,-226,-344],floor0:[20,-320,-250],floorW:[-120,-320,-250]}
for(const [k,p] of Object.entries(P)){const t=new T.Vector3(...p),d=t.clone().sub(C),L=d.length();d.normalize()
 const o=C.clone().addScaledVector(d,4.6),h=march(o,d,L+5)
 const yaw=Math.atan2(d.x,d.z)*57.3,pitch=Math.asin(d.y)*57.3
 console.log(k.padEnd(12),'dist',L.toFixed(0),'hit',h.toFixed(0),h>=L-6?'VISIBLE':'blocked','yaw',yaw.toFixed(0),'pitch',pitch.toFixed(0))}
// window candidates: walls that face the eye squarely at 90-260 m
{let seed=7;const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);const out=[]
 for(let i=0;i<1500;i++){const yaw=(rnd()*2-1)*1.4,pitch=-(.1+rnd()*.7);const d=new T.Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch))
  const o=C.clone().addScaledVector(d,4.6);for(let s=0;s<300;s+=40){A.copy(o).addScaledVector(d,s);B.copy(o).addScaledVector(d,s+40);const h=world.cast(A,B,.01);if(h){const L=s+40*h.t;if(L>90&&L<260&&Math.abs(h.normal.y)<.1&&-h.normal.dot(d)>.8){const p=o.clone().addScaledVector(d,L);out.push([p.toArray().map(Math.round),Math.round(L),(yaw*57.3)|0,(pitch*57.3)|0])}break}}}
 const pick=[];for(const c of out)if(pick.every(q=>Math.hypot(q[0][0]-c[0][0],q[0][1]-c[0][1],q[0][2]-c[0][2])>60))pick.push(c)
 console.log('windows',pick.length);for(const p of pick.slice(0,14))console.log(JSON.stringify(p))}
