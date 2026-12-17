// r7-roads: CPU cost of the roads at boot (node): network, deck batch, traffic, carve, collision.
import * as T from 'three'
const t0=performance.now()
const net=await import('../../src/roads-net.js')
const t1=performance.now();net.network();const t2=performance.now()
const R=await import('../../src/roads.js')
const {assemble}=await import('../../src/batch.js')
const u={clock:{value:0}}
const t3=performance.now();const deck=assemble(R.roads,u,'BUILDING');const t4=performance.now()
const scene=new T.Scene();scene.add(deck)
const t5=performance.now();R.roadTraffic(scene,u);const t6=performance.now()
let tris=0;deck.traverse(o=>{if(o.geometry)tris+=o.geometry.attributes.position.count/3})
console.log(JSON.stringify({import:+(t1-t0).toFixed(1),network:+(t2-t1).toFixed(1),deck:+(t4-t3).toFixed(1),traffic:+(t6-t5).toFixed(1),deckTris:tris,lamps:R.LAMPS.length}))
const {architecture}=await import('../../src/architecture.js')
const s2=new T.Scene(),a0=performance.now();architecture(s2,{clock:{value:0}});console.log('architecture ms',(performance.now()-a0).toFixed(0))
