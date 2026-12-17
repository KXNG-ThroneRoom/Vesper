// r5-cloth probe: map a face. node tools/cloth-face.mjs fromX fromY fromZ dirX dirZ  -> grid of wall distances
// along E (face-relative, -30..30 m) and y (+40..-60 m) from the hit point.
import * as T from 'three'
import {architecture} from '../src/architecture.js'
const [x,y,z,dx,dz,span=30,up=40,down=60]=process.argv.slice(2).map(Number)
const {world}=architecture(new T.Scene(),{})
const A=new T.Vector3(),B=new T.Vector3()
const cast=(p,q)=>{A.fromArray(p);B.fromArray(q);const h=world.cast(A,B,.04);return h?{t:h.t,n:h.normal}:null}
const L=200,h=cast([x,y,z],[x+dx*L,y,z+dz*L])
if(!h){console.log('no hit');process.exit()}
const d0=h.t*L,p=[x+dx*d0,y,z+dz*d0],E=[-dz,0,dx]
console.log('hit',p.map(Math.round),'n',h.n.toArray().map(v=>+v.toFixed(2)),'E',E)
let head='   y\\e '
for(let e=-span;e<=span;e+=span/10)head+=String(Math.round(e)).padStart(4)
console.log(head)
for(let yy=up;yy>=-down;yy-=5){
 let row=String(Math.round(y+yy)).padStart(6)+' '
 for(let e=-span;e<=span;e+=span/10){
  const q=[p[0]+E[0]*e-dx*6,y+yy,p[2]+E[2]*e-dz*6],r=cast(q,[q[0]+dx*20,q[1],q[2]+dz*20])
  row+=r?String(Math.round(r.t*20-6)).padStart(4):'   .'
 }
 console.log(row)
}
