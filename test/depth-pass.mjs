// node test/depth-pass.mjs
import assert from 'node:assert/strict'
import * as T from 'three'
import {paint} from '../src/paint.js'
import {carveTowers} from '../src/roads.js'
import {createDepthPass} from '../src/depth-pass.js'

const scene=new T.Scene(),camera=new T.Camera(),u={}
function add(kind,boxes=true){
 const mesh=new T.Mesh(new T.BoxGeometry(),paint(u,boxes,kind))
 mesh.position.set(-100,-145,-302) // Hotel Bore
 scene.add(mesh)
 return mesh
}
const tower=add('BUILDING'),original=tower.material
original.defines.AVENUE=1
const cloth=add('CLOTH',false),rail=add('RAIL'),glass=add('BUILDING')
glass.material.transparent=true
cloth.layers.set(3)
assert.equal(carveTowers(scene,u),4)
const snapshot=scene.children.map(o=>[o,o.material,o.layers.mask])
function restored(){
 for(const [o,m,mask] of snapshot){
  assert.equal(o.material,m)
  assert.equal(o.layers.mask,mask)
 }
}

let pass,fail,depth,colour
const renderer={autoClearDepth:true,sort:null,setOpaqueSort(f){this.sort=f},render(){
 pass++
 if(pass===1){
  assert.equal(this.autoClearDepth,true)
  for(const o of [cloth,rail,glass])assert.equal(o.layers.mask,0)
  const m=tower.material
  assert.equal(m.colorWrite,false)
  assert.equal(m.uniforms,original.uniforms)
  assert.equal(m.vertexShader,original.vertexShader)
  assert.equal(m.defines.AVENUE,1)
  const stop=m.fragmentShader.indexOf('gl_FragColor=vec4(0.);return;')
  for(const cut of ['if(roadCarved(world))discard;', 'if(avenueCut(world))discard;']){
   const at=m.fragmentShader.indexOf(cut)
   assert.ok(at>=0&&at<stop)
  }
  depth??=m
  assert.equal(m,depth)
 }else{
  assert.equal(this.autoClearDepth,false)
  // far-field: the prepassed tower draws its colour with a twin that tests EQUAL, writes no
  // depth and has the cuts compiled out (CUT_BY_DEPTH); everything else is untouched.
  for(const [o,m,mask] of snapshot){
   assert.equal(o.layers.mask,mask)
   if(o!==tower){assert.equal(o.material,m);continue}
   const c=o.material
   assert.notEqual(c,m)
   assert.equal(c.uniforms,original.uniforms)
   assert.equal(c.vertexShader,original.vertexShader)
   assert.equal(c.fragmentShader,original.fragmentShader)
   assert.equal(c.defines.CUT_BY_DEPTH,1)
   assert.equal(c.defines.AVENUE,1)
   assert.equal(c.depthFunc,T.EqualDepth)
   assert.equal(c.depthWrite,false)
   colour??=c
   assert.equal(c,colour)
   // drawn in the original's place in three's opaque order
   assert.equal(typeof this.sort,'function')
   const item=(mat,id)=>({groupOrder:0,renderOrder:0,z:1,id,material:mat})
   assert.ok(this.sort(item(c,1),item({id:m.id+1},2))<0&&this.sort(item(c,1),item({id:m.id-1},2))>0)
  }
  for(const cut of ['#ifndef CUT_BY_DEPTH\n  if(roadCarved(world))discard;','#if defined(AVENUE)&&!defined(CUT_BY_DEPTH)'])
   assert.ok(original.fragmentShader.includes(cut),cut)
 }
 if(pass===fail)throw Error('injected render failure')
}}
const render=createDepthPass(renderer)
for(fail of [1,2,0]){
 pass=0
 if(fail)assert.throws(()=>render(scene,camera),/injected render failure/)
 else render(scene,camera)
 assert.equal(pass,fail||2)
 restored()
 assert.equal(renderer.sort,null)
 assert.equal(renderer.autoClearDepth,true)
}
// The A/B switch draws the colour pass with the scene's own materials.
render.cutByDepth=false;colour=undefined
{let n=0;const r2={autoClearDepth:true,setOpaqueSort(){throw Error('no twins, no sort')},render(){n++;if(n===2)restored()}};const rd=createDepthPass(r2);rd.cutByDepth=false;rd(scene,camera);assert.equal(n,2)}
console.log('Depth selection, cuts, colour twins, reuse and restoration passed')
