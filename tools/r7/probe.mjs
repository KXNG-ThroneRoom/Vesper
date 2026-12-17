// r7-roads: solid intervals along lines through the city (roads removed).
//   node tools/r7/probe.mjs lines.json   lines: [{name,a:[x,y,z],b:[x,y,z]}]
// Prints, per line, the stretches (metres from a) that lie inside solids, found by casting a
// thin sphere forward (entries) and backward (exits) in 1 m steps.
import * as T from 'three'
import {readFileSync} from 'node:fs'
import {architecture} from '../../src/architecture.js'
import {createWorld} from '../../src/collision.js'
const lines=JSON.parse(readFileSync(process.argv[2],'utf8'))
const scene=new T.Scene()
architecture(scene,{clock:{value:0}})
if(!process.env.KEEP){const r=scene.getObjectByName('roads-deck');if(r)r.parent.remove(r)}
const world=createWorld(scene)
const A=new T.Vector3(),B=new T.Vector3()
for(const L of lines){
 const a=new T.Vector3(...L.a),b=new T.Vector3(...L.b),len=a.distanceTo(b),n=Math.ceil(len),ev=[]
 for(let i=0;i<n;i++){
  A.lerpVectors(a,b,i/n);B.lerpVectors(a,b,(i+1)/n)
  const f=world.cast(A,B,.05);if(f)ev.push([(i+f.t)*len/n,'in'])
  const r=world.cast(B,A,.05);if(r)ev.push([(i+1-r.t)*len/n,'out'])
 }
 ev.sort((p,q)=>p[0]-q[0])
 const runs=[];for(const [s] of ev){const r=runs[runs.length-1];if(r&&s-r[1]<=1.05)r[1]=s;else runs.push([s,s])}
 console.log(L.name.padEnd(30),len.toFixed(0)+'m:',runs.map(([a,b])=>'['+a.toFixed(1)+'..'+b.toFixed(1)+']').join(' ')||'clear')
}
