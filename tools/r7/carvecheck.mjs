// r7-roads: which meshes meet a bore, and whether the carve patched them.
import * as T from 'three'
import {architecture} from '../../src/architecture.js'
import {BORES} from '../../src/roads.js'
const scene=new T.Scene()
architecture(scene,{clock:{value:0}})
scene.updateMatrixWorld(true)
const boxes=BORES.map(b=>{const ex=Math.abs(b.dir[0])*b.hl+Math.abs(b.dir[1])*b.hw,ez=Math.abs(b.dir[1])*b.hl+Math.abs(b.dir[0])*b.hw
 return [b.name,new T.Box3(new T.Vector3(b.c[0]-ex,b.c[1]+b.lo-Math.abs(b.slope)*b.hl,b.c[2]-ez),new T.Vector3(b.c[0]+ex,b.c[1]+b.hi+Math.abs(b.slope)*b.hl,b.c[2]+ez))]})
const box=new T.Box3()
scene.traverse(o=>{
 if(!o.isMesh&&!o.isPoints&&!o.isLine)return
 if(!o.geometry.boundingBox)o.geometry.computeBoundingBox()
 if(o.isInstancedMesh){o.computeBoundingBox();box.copy(o.boundingBox).applyMatrix4(o.matrixWorld)}else box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)
 const hit=boxes.filter(([,b])=>b.intersectsBox(box)).map(([n])=>n)
 if(!hit.length)return
 const m=o.material,path=[];let p=o;while(p){path.push(p.name||p.type);p=p.parent}
 console.log(m?.userData?.roadCarve?'CARVED ':'  --   ',o.userData.roads?'(road)':'',path.slice(0,3).join('<'),m?.type,Object.keys(m?.defines??{}).join(','),'| frustumCulled',o.frustumCulled,'|',[...new Set(hit)].join(','))
})
