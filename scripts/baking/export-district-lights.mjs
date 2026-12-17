// Export the static district for the offline occluded light bake.
//
//   node scripts/baking/export-district-lights.mjs [out.json.gz]
//   (default out: /tmp/vesper-baking/district-lights.json.gz, ~1-2 MB; generated, not committed)
//
// Builds the real district in headless Chrome (src/architecture.js, bundled with esbuild) and
// captures the scene at the exact moment architecture() calls bakeSpill(scene,u): the same
// lamps the CPU bake sees, and the same solids the glider's collision keeps (oriented boxes of
// every batch and the larger painted triangles, with src/collision.js's size thresholds).
// Only lamps and solids that can reach either light grid are written. Output schema:
//   volumes: [{key,size,origin,step}]               the grids, copied from src/spill.js
//   lamps:   flat [x,y,z, r, red,green,blue, power]  world space; radiance attribute as-is
//   boxes:   flat [cx,cy,cz, ax,ay,az, bx,by,bz, cx2,cy2,cz2, hx,hy,hz]  centre, unit axes, half sizes
//   tris:    flat [ax,ay,az, bx,by,bz, cx,cy,cz]     world-space corners
//   reference: {cityLight,laneLight} base64 of the CPU bake (RGB u8, x fastest), so the
//              notebook can prove its unoccluded pass reproduces src/spill.js before occluding
import {mkdirSync, writeFileSync} from 'node:fs'
import {dirname, resolve} from 'node:path'
import {gzipSync} from 'node:zlib'
import {bundle, launch, root} from './lib.mjs'

const out=resolve(process.argv[2]||'/tmp/vesper-baking/district-lights.json.gz')
const spillPath=resolve(root,'src/spill.js')

// Swap architecture.js's `./spill.js` for a shim whose bakeSpill snapshots the scene first.
const capture={name:'capture-spill',setup(b){
 b.onResolve({filter:/^\.\/spill\.js$/},a=>a.importer.endsWith('architecture.js')?{path:'spill',namespace:'capture'}:undefined)
 b.onLoad({filter:/.*/,namespace:'capture'},()=>({resolveDir:root,loader:'js',contents:`
  import {bakeSpill as real} from ${JSON.stringify(spillPath)}
  export * from ${JSON.stringify(spillPath)}
  export function bakeSpill(scene,u){window.__captured=window.__snapshot(scene);real(scene,u);window.__reference=window.__rgb(u)}
 `}))
}}

const script=await bundle(`
 import * as T from 'three'
 import {architecture} from './src/architecture.js'
 import {district} from './src/district.js'
 import {brush} from './src/paint.js'
 import {makePigment} from './src/pigment.js'
 import {volumes} from './src/spill.js'

 // src/collision.js thresholds: boxes need LONG x MID x THIN metres, triangles FACE m² and WIDTH m.
 const LONG=2.5,MID=1.2,THIN=.14,FACE=1.5,WIDTH=.6
 const r3=v=>Math.round(v*1000)/1000,r4=v=>Math.round(v*10000)/10000

 window.__snapshot=scene=>{
  scene.updateMatrixWorld(true)
  // Anything that can touch a grid: its bounds grown by the longest lamp reach (6 cells).
  const reach=volumes.map(({size,origin,step})=>({lo:origin.map(o=>o-6*step),hi:origin.map((o,k)=>o+size[k]*step+6*step)}))
  const near=(lo,hi)=>reach.some(g=>[0,1,2].every(k=>hi[k]>=g.lo[k]&&lo[k]<=g.hi[k]))
  const lamps=[],boxes=[],tris=[],p=new T.Vector3(),m=new T.Matrix4(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),n=new T.Vector3()
  const minStep=Math.min(...volumes.map(v=>v.step))
  let lampsSeen=0
  scene.traverse(o=>{
   const at=o.geometry?.attributes
   if(at?.centerRadius&&at.radiance){
    const L=at.centerRadius,R=at.radiance
    for(let i=0;i<L.count;i++){
     lampsSeen++
     const r=L.getW(i),power=R.getW(i)
     // The loosest of the per-grid filters in spill.js (lampFilter); the bake applies each grid's own.
     if(power<.27||r<minStep*.55||r>32)continue
     p.fromBufferAttribute(L,i).applyMatrix4(o.matrixWorld)
     if(!near([p.x,p.y,p.z],[p.x,p.y,p.z]))continue
     lamps.push(r4(p.x),r4(p.y),r4(p.z),r4(r),r4(R.getX(i)),r4(R.getY(i)),r4(R.getZ(i)),r4(power))
    }
    return
   }
   if(o.isInstancedMesh){
    if(o.geometry.type!=='BoxGeometry')return
    for(let i=0;i<o.count;i++){
     o.getMatrixAt(i,m);m.premultiply(o.matrixWorld)
     const e=m.elements,size=[0,4,8].map(k=>Math.hypot(e[k],e[k+1],e[k+2]))
     const [thin,mid,long]=[...size].sort((x,y)=>x-y)
     if(long<LONG||mid<MID||thin<THIN)continue
     const ext=[0,1,2].map(k=>(Math.abs(e[k])+Math.abs(e[4+k])+Math.abs(e[8+k]))/2)
     if(!near([0,1,2].map(k=>e[12+k]-ext[k]),[0,1,2].map(k=>e[12+k]+ext[k])))continue
     boxes.push(r3(e[12]),r3(e[13]),r3(e[14]))
     size.forEach((s,k)=>boxes.push(r4(e[k*4]/s),r4(e[k*4+1]/s),r4(e[k*4+2]/s)))
     size.forEach(s=>boxes.push(r3(s/2)))
    }
   }else if(o.isMesh&&o.geometry.getAttribute('tint')){
    const P=o.geometry.getAttribute('position')
    for(let i=0;i<P.count;i+=3){
     a.fromBufferAttribute(P,i).applyMatrix4(o.matrixWorld)
     b.fromBufferAttribute(P,i+1).applyMatrix4(o.matrixWorld)
     c.fromBufferAttribute(P,i+2).applyMatrix4(o.matrixWorld)
     const ab=b.clone().sub(a),ac=c.clone().sub(a),twice=n.crossVectors(ab,ac).length()
     if(twice<FACE*2||twice<WIDTH*Math.max(ab.length(),ac.length(),b.distanceTo(c)))continue
     const lo=[0,1,2].map(k=>Math.min(a.getComponent(k),b.getComponent(k),c.getComponent(k)))
     const hi=[0,1,2].map(k=>Math.max(a.getComponent(k),b.getComponent(k),c.getComponent(k)))
     if(!near(lo,hi))continue
     for(const v of [a,b,c])tris.push(r3(v.x),r3(v.y),r3(v.z))
    }
   }
  })
  return {lampsSeen,lamps,boxes,tris}
 }

 // The CPU bake as RGB bytes (alpha is unused), base64 so it rides in the JSON.
 window.__rgb=u=>Object.fromEntries(volumes.map(({key})=>{
  const d=u[key].value.image.data,n=d.length/4,rgb=new Uint8Array(n*3)
  for(let i=0;i<n;i++){rgb[3*i]=d[4*i];rgb[3*i+1]=d[4*i+1];rgb[3*i+2]=d[4*i+2]}
  return [key,rgb]
 }))
 const b64=u8=>{let s='';for(let i=0;i<u8.length;i+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(i,i+0x8000));return btoa(s)}
 window.exportDistrict=()=>{
  const u={beat:()=>null,railFromWorld:{value:new T.Matrix4()},pigment:{value:makePigment()},hotelOrigin:{value:new T.Vector3(...district.hotel)},
   shadowMatrix:{value:new T.Matrix4()},shadowMapStatic:{value:null},texel:{value:0},moon:{value:new T.Vector3(-.75,1,.42).normalize()},
   sightline:{value:0},nose:{value:39},clock:{value:0},wind:{value:new T.Vector3(.92,-.38,.6)},paper:{value:brush()}}
  architecture(new T.Scene(),u,()=>{})
  const c=window.__captured
  if(!c)throw new Error('bakeSpill was never called')
  return JSON.stringify({version:1,source:'scripts/baking/export-district-lights.mjs',
   note:'World-space metres. Grids and lamp shaping mirror src/spill.js (lampFilter, lampShape).',
   volumes,lampFormat:'x,y,z,r,red,green,blue,power',boxFormat:'centre xyz, axis0 xyz, axis1 xyz, axis2 xyz, half sizes xyz',triFormat:'a xyz, b xyz, c xyz',
   counts:{lampsSeen:c.lampsSeen,lamps:c.lamps.length/8,boxes:c.boxes.length/15,tris:c.tris.length/9},
   lamps:c.lamps,boxes:c.boxes,tris:c.tris,
   reference:Object.fromEntries(Object.entries(window.__reference).map(([k,v])=>[k,b64(v)]))})
 }
`,[capture])

const browser=await launch()
try{
 const page=await browser.newPage()
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.setContent('<!doctype html><title>export</title>')
 await page.addScriptTag({content:script})
 const json=await page.evaluate(()=>window.exportDistrict())
 if(errors.length)throw new Error(errors.join('\n'))
 // The reference volumes go in raw and are gzipped with the whole file (mtime 0: reproducible).
 const data=JSON.parse(json)
 const zipped=gzipSync(Buffer.from(json),{level:9})
 mkdirSync(dirname(out),{recursive:true})
 writeFileSync(out,out.endsWith('.gz')?zipped:json)
 console.log(out,((out.endsWith('.gz')?zipped.length:json.length)/1024/1024).toFixed(2)+' MB',data.counts)
}finally{await browser.close()}
