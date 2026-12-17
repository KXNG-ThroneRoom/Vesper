// r5-cloth probe: bounding boxes of pieces of a kind (rest geometry). node tools/cloth-dump.mjs kind
import * as T from 'three'
import {banners,clothPieces} from '../src/banners.js'
import {architecture} from '../src/architecture.js'
const scene=new T.Scene();architecture(scene,{})
let mesh;scene.traverse(o=>{if(o.name==='cloth')mesh=o})
const P=mesh.geometry.getAttribute('position'),C=mesh.geometry.getAttribute('cloth'),pat=mesh.geometry.getAttribute('pat')
for(const c of clothPieces.filter(c=>c.kind===process.argv[2])){
 const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];let modes=new Set(),des=new Set()
 for(let i=c.from;i<c.to;i++){for(let k=0;k<3;k++){const v=P.getComponent(i,k);lo[k]=Math.min(lo[k],v);hi[k]=Math.max(hi[k],v)}modes.add(C.getW(i));des.add(pat.getZ(i))}
 console.log(c.site,c.centre.join(','),'box',lo.map(Math.round).join(','),'..',hi.map(Math.round).join(','),'modes',[...modes].join('/'),'designs',[...des].join('/'))
}
