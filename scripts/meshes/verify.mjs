// Parse every assets/models/*.glb with the same GLTFLoader + MeshoptDecoder setup the game uses
// and report parts, triangles and the data attributes the shaders need.
import {readFileSync,statSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {OUT} from './lib.mjs'

const NAMES=['glider','blimp','cab','eagle','torchbearer','pedestrian']
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
let total=0,bad=0
for(const name of NAMES){
 const file=OUT+name+'.glb',buf=readFileSync(file),bytes=statSync(file).size;total+=bytes
 const gltf=await new Promise((ok,no)=>loader.parse(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength),'',ok,no))
 gltf.scene.updateMatrixWorld(true)
 const parts=[];let tris=0
 gltf.scene.traverse(o=>{if(!o.isMesh)return
  const g=o.geometry,t=(g.index?g.index.count:g.attributes.position.count)/3;tris+=t
  const missing=['position','normal','color'].filter(a=>!g.getAttribute(a))
  let finite=true;const p=g.attributes.position;for(let i=0;i<p.count;i++)if(!Number.isFinite(p.getX(i)+p.getY(i)+p.getZ(i)))finite=false
  if(missing.length||!finite){bad++;console.error(name,o.name,'missing',missing,'finite',finite)}
  parts.push(`${o.name}:${t}`)})
 console.log(`${name}.glb ${(bytes/1024).toFixed(1)} KB, ${tris} tris, ext ${(gltf.parser.json.extensionsUsed||[]).join('+')}, parts ${parts.join(' ')}`)
}
console.log(`total ${(total/1024).toFixed(1)} KB (budget 500 KB)`)
if(bad||total>=500*1024)process.exit(1)
