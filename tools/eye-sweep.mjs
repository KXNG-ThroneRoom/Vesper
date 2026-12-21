// Eye-level ghost sweep (feat/courier). node tools/eye-sweep.mjs [after/eye-sweep.json] [--grid 16] [--box x0,x1,z0,z1]
// Stand at eye height on every standable surface of a grid (all layers), look four ways,
// and find collision that is nearer than anything drawn along the same ray (invisible walls).
import {chromium} from 'playwright-core'
import {writeFileSync,mkdirSync} from 'node:fs'
import {dirname} from 'node:path'
import {startServer} from '../serve.mjs'
const out=process.argv[2]&&!process.argv[2].startsWith('--')?process.argv[2]:'after/eye-sweep.json'
const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i>0?process.argv[i+1]:d}
const GRID=+arg('grid',16)
mkdirSync(dirname(out),{recursive:true})
const [X0,X1,Z0,Z1]=arg('box','-440,440,-840,60').split(',').map(Number)
const srv=await startServer(process.cwd(),0)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--use-angle=metal']})
const page=await browser.newPage({viewport:{width:320,height:200}})
const errors=[];page.on('pageerror',e=>errors.push(e.message))
await page.goto(srv.url+'/index.html?dev');await page.waitForSelector('canvas[data-ready]',{timeout:120000})
await page.waitForTimeout(2500)
const t0=Date.now()
const res=await page.evaluate(({GRID,X0,X1,Z0,Z1})=>{
  const {T,scene,renderer,world,south,heavens,bird,walker}=globalThis.__vesper
  south.visible=true;bird.root.visible=false;if(walker)walker.root.visible=false
  const hidden=[];scene.traverse(o=>{const m=o.material;if((o.isMesh||o.isPoints)&&o.visible&&m&&(Array.isArray(m)?m.some(x=>x.transparent):m.transparent)){o.visible=false;hidden.push(o)}})
  const a=new T.Vector3(),b=new T.Vector3()
  const inside=(x,y,z)=>{for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const h=world.cast(a.set(x,y,z),b.set(x+dx*.3,y,z+dz*.3),.02);if(!h||h.t>.01)return false}return true}
  // Standable layers per column.
  const pts=[]
  for(let x=X0+GRID/2;x<X1;x+=GRID)for(let z=Z0+GRID/2;z<Z1;z+=GRID){
    let y=420
    for(let layer=0;layer<8&&y>-330;layer++){
      const h=world.cast(a.set(x,y,z),b.set(x,-340,z),.05)
      if(!h)break
      const gy=y+(-340-y)*h.t
      if(h.t<1e-4){y-=2;continue} // started inside: step down
      if(h.normal.y>.72&&!inside(x,gy+1.6,z))pts.push([x,gy+1.6,z])
      y=gy-2.5
    }
  }
  const W=40,H=24,NEAR=.24,FAR=400
  const cam=new T.PerspectiveCamera(80,W/H,NEAR,FAR)
  const depth=new T.DepthTexture(W,H);depth.type=T.UnsignedIntType
  const rt=new T.WebGLRenderTarget(W,H,{depthTexture:depth,depthBuffer:true})
  const outT=new T.WebGLRenderTarget(W,H)
  const pack=new T.ShaderMaterial({uniforms:{d:{value:depth}},
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:'uniform sampler2D d;varying vec2 v;void main(){float z=texture2D(d,v).x;vec3 e=fract(z*vec3(1.,255.,65025.));e-=e.yzz*vec3(1./255.,1./255.,0.);gl_FragColor=vec4(e,1.);}'})
  const qs=new T.Scene();qs.add(new T.Mesh(new T.PlaneGeometry(2,2),pack));const qc=new T.Camera()
  const dep=new Uint8Array(W*H*4),ndc=new T.Vector3(),fwd=new T.Vector3()
  const vox=new Map()
  let rays=0,ghosts=0
  for(const p of pts){
    for(let k=0;k<4;k++){
      const ang=k*Math.PI/2
      cam.position.fromArray(p);cam.lookAt(p[0]+Math.sin(ang),p[1]-.15,p[2]-Math.cos(ang));cam.updateMatrixWorld();cam.updateProjectionMatrix()
      renderer.setRenderTarget(rt);renderer.clear();renderer.render(scene,cam)
      renderer.setRenderTarget(outT);renderer.render(qs,qc);renderer.readRenderTargetPixels(outT,0,0,W,H,dep)
      cam.getWorldDirection(fwd)
      for(let j=0;j<H;j++)for(let i=0;i<W;i++){
        const q=(j*W+i)*4,z01=dep[q]/255+dep[q+1]/65025+dep[q+2]/16581375
        ndc.set((i+.5)/W*2-1,(j+.5)/H*2-1,.5).unproject(cam).sub(cam.position).normalize()
        const viewZ=z01>.99999?FAR:NEAR*FAR/(FAR-z01*(FAR-NEAR))
        const drawn=viewZ/ndc.dot(fwd)
        const R=Math.min(drawn,30)
        rays++
        const h=world.cast(a.copy(cam.position),b.copy(cam.position).addScaledVector(ndc,R),.02)
        if(h&&h.t*R<drawn-1.5){
          ghosts++
          const hp=cam.position.clone().addScaledVector(ndc,h.t*R)
          const key=[Math.floor(hp.x/2),Math.floor(hp.y/2),Math.floor(hp.z/2)].join(',')
          const e=vox.get(key)||{n:0,p:hp.toArray(),from:p,gap:0};e.n++;e.gap+=drawn-h.t*R;vox.set(key,e)
        }
      }
    }
  }
  renderer.setRenderTarget(null);hidden.forEach(o=>o.visible=true)
  return {points:pts.length,rays,ghosts,vox:[...vox.entries()].map(([k,e])=>({k,n:e.n,p:e.p.map(v=>+v.toFixed(1)),from:e.from.map(v=>+v.toFixed(1)),gap:+(e.gap/e.n).toFixed(1)}))}
},{GRID,X0,X1,Z0,Z1})
// Cluster voxels (26-connected).
const map=new Map(res.vox.map(v=>[v.k,v])),seen=new Set(),clusters=[]
for(const v of res.vox){
  if(seen.has(v.k))continue
  const st=[v],c={n:0,vox:0,min:[1e9,1e9,1e9],max:[-1e9,-1e9,-1e9],sum:[0,0,0],from:v.from,gap:0};seen.add(v.k)
  while(st.length){const e=st.pop();c.n+=e.n;c.vox++;c.gap+=e.gap*e.n;for(let i=0;i<3;i++){c.min[i]=Math.min(c.min[i],e.p[i]);c.max[i]=Math.max(c.max[i],e.p[i]);c.sum[i]+=e.p[i]}
    const [x,y,z]=e.k.split(',').map(Number)
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){const kk=[x+dx,y+dy,z+dz].join(',');if(!seen.has(kk)&&map.has(kk)){seen.add(kk);st.push(map.get(kk))}}}
  clusters.push({rays:c.n,voxels:c.vox,at:c.sum.map(s=>+(s/c.vox).toFixed(1)),min:c.min.map(v=>+v.toFixed(0)),max:c.max.map(v=>+v.toFixed(0)),gap:+(c.gap/c.n).toFixed(1),seenFrom:c.from})
}
clusters.sort((p,q)=>q.voxels-p.voxels)
const summary={points:res.points,rays:res.rays,ghostRays:res.ghosts,ghostShare:+(res.ghosts/res.rays*100).toFixed(3),clusters:clusters.length,voxels:res.vox.length,seconds:(Date.now()-t0)/1000}
writeFileSync(out,JSON.stringify({summary,clusters},null,1))
console.log(JSON.stringify(summary))
for(const c of clusters.slice(0,25))console.log(JSON.stringify(c))
if(errors.length)console.log('page errors',errors.slice(0,3))
await browser.close();srv.close?.();process.exit(0)
