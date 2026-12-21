// node test/temporal.mjs
import assert from 'node:assert/strict'
import * as T from 'three'
import {JITTER,PHASES,jittered,markMover} from '../src/temporal.js'
import {createDepthPass} from '../src/depth-pass.js'
import {reverseCamera,depthSpan} from '../src/reverse-z.js'
import {paint} from '../src/paint.js'
import {carveTowers} from '../src/roads.js'

// Jitter: spread over the pixel, centred, and never repeated within a cycle.
assert.equal(JITTER.length,PHASES)
assert.equal(new Set(JITTER.map(String)).size,PHASES)
for(const axis of [0,1]){
 assert.ok(JITTER.every(j=>Math.abs(j[axis])<=.5))
 assert.ok(Math.abs(JITTER.reduce((a,j)=>a+j[axis],0)/PHASES)<.06)
}

// The draw sees the shifted projection and its inverse; everyone else sees the camera's own, even after a throw.
const camera=new T.PerspectiveCamera(59,16/9,.1,1000)
const p=camera.projectionMatrix.clone(),q=camera.projectionMatrixInverse.clone()
const point=new T.Vector3(3,2,-40),plain=point.clone().applyMatrix4(p)
jittered(camera,.25,-.5,1920,1080,()=>{
 const moved=point.clone().applyMatrix4(camera.projectionMatrix)
 // A shift of the picture by -jitter pixels: texel i then holds position i+jitter.
 assert.ok(Math.abs((moved.x-plain.x)*960+.25)<1e-6)
 assert.ok(Math.abs((moved.y-plain.y)*540-.5)<1e-6)
 assert.ok(moved.applyMatrix4(camera.projectionMatrixInverse).distanceTo(point)<1e-6)
})
assert.deepEqual(camera.projectionMatrix,p);assert.deepEqual(camera.projectionMatrixInverse,q)
assert.throws(()=>jittered(camera,.4,.4,100,100,()=>{throw Error('lost')}),/lost/)
assert.deepEqual(camera.projectionMatrix,p);assert.deepEqual(camera.projectionMatrixInverse,q)

// Reversed depth: three re-projects a camera on its first draw, which inside jittered() would drop the
// jitter and leave the old inverse behind. reverseCamera() has done it by then.
{
 const reversed={state:{buffers:{depth:{getReversed:()=>true}}}},c=new T.PerspectiveCamera(59,16/9,.24,4600)
 reverseCamera({state:{buffers:{depth:{getReversed:()=>false}}}},c);assert.equal(c.reversedDepth,false)
 reverseCamera(reversed,c);assert.equal(c.reversedDepth,true)
 const p=c.projectionMatrix.clone(),q=c.projectionMatrixInverse.clone(),at=z=>new T.Vector3(3,2,-z).applyMatrix4(c.projectionMatrix)
 assert.ok(Math.abs(at(.24).z-1)<1e-9&&Math.abs(at(4600).z)<1e-9)
 jittered(c,.25,-.5,1920,1080,()=>{
  assert.ok(Math.abs(at(40).x-point.x/40*p.elements[0]+.25/960)<1e-9)
  assert.ok(at(40).applyMatrix4(c.projectionMatrixInverse).distanceTo(point)<1e-6)
 })
 assert.deepEqual(c.projectionMatrix,p);assert.deepEqual(c.projectionMatrixInverse,q)
 // The shaders' distance from a stored depth, in both conventions.
 const mix=(a,b,t)=>a*(1-t)+b*t
 for(const [renderer,z] of [[reversed,d=>at(d).z],[{},d=>.5+.5*new T.Vector3(0,0,-d).applyMatrix4(new T.PerspectiveCamera(59,16/9,.24,4600).projectionMatrix).z]]){
  const [a,b]=depthSpan(renderer,'r').split(',').map(s=>s==='r.x/r.y'?.24/4600:Number(s))
  for(const d of [.24,3,40,900,4600])assert.ok(Math.abs(.24/mix(a,b,z(d))-d)<d*1e-6)
 }
}

// A mover keeps its colour blending; only alpha tells that it moves.
const solid=new T.ShaderMaterial();markMover(solid)
assert.deepEqual([solid.blending,solid.blendSrc,solid.blendDst,solid.blendSrcAlpha,solid.blendDstAlpha],
 [T.CustomBlending,T.OneFactor,T.ZeroFactor,T.ZeroFactor,T.ZeroFactor])
assert.equal(solid.transparent,false)
const smoke=new T.ShaderMaterial({transparent:true});markMover(smoke)
assert.deepEqual([smoke.blendSrc,smoke.blendDst,smoke.blendSrcAlpha,smoke.blendDstAlpha],
 [T.SrcAlphaFactor,T.OneMinusSrcAlphaFactor,T.ZeroFactor,T.OneMinusSrcAlphaFactor])
const glow=new T.ShaderMaterial({transparent:true,blending:T.AdditiveBlending});markMover(glow)
assert.deepEqual([glow.blendSrc,glow.blendDst,glow.blendDstAlpha],[T.SrcAlphaFactor,T.OneFactor,T.OneMinusSrcAlphaFactor])
const none=new T.ShaderMaterial({transparent:true,blending:T.MultiplyBlending});markMover(none)
assert.equal(none.blending,T.MultiplyBlending)

// The depth pass draws colour with a twin of the material: the flag has to survive that, also when
// a mesh is found to move after its twin was made.
const {tower,scene}=(()=>{
 const scene=new T.Scene(),tower=new T.Mesh(new T.BoxGeometry(),paint({},true,'BUILDING'))
 tower.position.set(-100,-145,-302);scene.add(tower);carveTowers(scene,{})
 return {tower,scene}
})()
let n=0,colour=null
const renderer={autoClearDepth:true,setOpaqueSort(){},render(){if(++n%2===0)colour=tower.material}}
const render=createDepthPass(renderer),view=new T.Camera()
render(scene,view)
assert.notEqual(colour,tower.material);assert.equal(colour.blending,T.NormalBlending)
markMover(tower.material);render(scene,view)
assert.notEqual(colour,tower.material)
assert.deepEqual([colour.blending,colour.blendDst,colour.blendSrcAlpha,colour.blendDstAlpha],[T.CustomBlending,T.ZeroFactor,T.ZeroFactor,T.ZeroFactor])
const twin=colour;render(scene,view);assert.equal(colour,twin)
console.log('Jitter, restoration and mover flags passed')
