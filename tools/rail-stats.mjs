import * as T from 'three'

const {architecture}=await import('../src/architecture.js')
const scene=new T.Scene(),t0=performance.now()
const r=architecture(scene,{clock:{value:0}})
console.log('arch ms',(performance.now()-t0).toFixed(0))
const g=scene.getObjectByName('railway');console.log(g?.userData.stats)
