// dump world blocks, circuit, auto graph, places to JSON for planning
import * as T from 'three'
import {writeFileSync} from 'node:fs'
const R='..'
const {architecture}=await import('../../src/architecture.js')
const {nightFlight}=await import('../../src/night-flight.js')
const {autoGraph}=await import('../../src/auto-fly.js')
const {mergePlaces}=await import('../../src/atlas.js')
const {stops}=await import('../../src/stops.js')
const scene=new T.Scene(),{world}=architecture(scene,{clock:{value:0}})
// all big boxes (any orientation) from instanced meshes
scene.updateMatrixWorld(true)
const big=[],m=new T.Matrix4()
scene.traverse(o=>{if(o.isInstancedMesh&&o.geometry.type==='BoxGeometry'){for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);m.premultiply(o.matrixWorld);const e=m.elements;const s=[0,4,8].map(k=>Math.hypot(e[k],e[k+1],e[k+2]));if(s[0]>8&&s[2]>8&&s[1]>8){let p=o,n=[];while(p){if(p.name)n.push(p.name);p=p.parent}big.push({c:[e[12],e[13],e[14]],s,ax:[e[0]/s[0],e[2]/s[0]],who:n.join('<')})}}}})
const guide=nightFlight(),circ=[];for(let i=0;i<110*10;i++){const p=guide(.1).point;circ.push([p.x,p.y,p.z])}
const nodes=autoGraph.nodes.map(n=>n.p)
const legs=[];autoGraph.nodes.forEach(n=>n.links.forEach(j=>{const o=autoGraph.nodes[j%1000];if(o&&o.i>n.i)legs.push([n.p,o.p])}))
const places=mergePlaces(stops).map(p=>({name:p.name??p.id,point:p.point}))
writeFileSync(process.argv[2],JSON.stringify({big,circ,nodes,legs,places}))
console.log(big.length,circ.length,nodes.length,legs.length,places.length)
