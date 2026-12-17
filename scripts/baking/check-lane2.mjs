// Lane 2 verification: pre-baked KTX2 startup textures and baked light volumes.
//
//   npm run build && node scripts/baking/check-lane2.mjs
//
// 1. assets/textures/*.ktx2 and assets/lighting/manifest.json answer HTTP 200.
// 2. Unit page (served over the same local HTTP origin):
//    - both KTX2 files decode through the shared KTX2Loader + assets/basis transcoder; each is read
//      back from the GPU at mip 0 and compared with the generator's own pixels (PSNR, per-channel
//      mean = no gamma shift, wrap-seam step = no tiling seam);
//    - loadBakedSpill() fetches a baked:true manifest with synthetic gzipped volumes (RGB and RGBA),
//      gunzips and swaps both Data3DTextures, which are then sampled on the GPU voxel by voxel,
//      with gl.getError() === 0.
// 3. index.html over HTTP: both uniforms swap to KTX2, spill stays on the CPU bake (baked:false),
//    zero console errors, WebGL warnings, failed or 4xx/5xx requests.
// 4. index.html over HTTP with the manifest routed to baked:true + synthetic volumes: swaps cleanly.
// 5. Screenshots: HTTP (KTX2) vs file:// (procedural) at six places with reduced motion, against a
//    file:// vs file:// noise floor. Diff images go to /tmp/vesper-baking/compare/.
import assert from 'node:assert/strict'
import {mkdirSync, writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {gzipSync} from 'node:zlib'
import {startServer} from '../../serve.mjs'
import {bundle, launch, root} from './lib.mjs'

const OUT='/tmp/vesper-baking/compare'
mkdirSync(OUT,{recursive:true})
const VOLS={cityLight:{size:[128,144,120],origin:[-448,-336,-686],step:7,channels:3},laneLight:{size:[192,32,224],origin:[-208,-336,-396],step:2,channels:4}}
const voxel=(l,j,k)=>[(l*7+j*3)&255,(j*5+k*11)&255,(k*3+l*13)&255]
function synthetic({size:[w,h,d],channels}){
 const out=new Uint8Array(w*h*d*channels)
 for(let k=0,i=0;k<d;k++)for(let j=0;j<h;j++)for(let l=0;l<w;l++,i+=channels){
  const [r,g,b]=voxel(l,j,k);out[i]=r;out[i+1]=g;out[i+2]=b;if(channels===4)out[i+3]=255
 }
 return gzipSync(out,{level:9})
}
const files=Object.fromEntries(Object.entries(VOLS).map(([k,v])=>[k,synthetic(v)]))
const bakedManifest=JSON.stringify({baked:true,version:1,volumes:Object.fromEntries(Object.entries(VOLS).map(([k,v])=>[k,{file:k+'.bin.gz',size:v.size,origin:v.origin,step:v.step,channels:v.channels}]))})
async function routeBaked(page){
 await page.route(/\/assets\/lighting\/manifest\.json$/,r=>r.fulfill({status:200,contentType:'application/json',body:bakedManifest}))
 await page.route(/\/assets\/lighting\/(cityLight|laneLight)\.bin\.gz$/,r=>r.fulfill({status:200,contentType:'application/octet-stream',body:files[r.request().url().match(/(cityLight|laneLight)/)[1]]}))
}

// Collect everything that should never happen.
function watch(page,origin){
 const problems=[],requests=[]
 page.on('console',m=>{
  const t=m.text()
  if(m.type()==='error'||(m.type()==='warning'&&/WebGL|GL_[A-Z_]+|INVALID_|THREE\./.test(t)))problems.push(m.type()+': '+t.slice(0,300))
 })
 page.on('pageerror',e=>problems.push('pageerror: '+e.message))
 page.on('requestfailed',r=>problems.push('failed: '+r.url().slice(0,120)))
 page.on('response',r=>{requests.push([r.status(),r.url()]);if(r.status()>=400)problems.push('HTTP '+r.status()+' '+r.url())})
 page.on('request',r=>{const u=r.url();if(!/^(file|blob|data):/.test(u)&&!(origin&&u.startsWith(origin+'/')))problems.push('external request '+u.slice(0,80))})
 return {problems,requests}
}
const states=page=>page.evaluate(()=>({...document.documentElement.dataset}))

const unitScript=await bundle(`
 import * as T from 'three'
 import {initAssets,loadKTX2} from './src/assets.js'
 import {pigmentPixels} from './src/pigment.js'
 import {cloudCanvas} from './src/clouds.js'
 import {loadBakedSpill} from './src/spill.js'
 const renderer=new T.WebGLRenderer({canvas:document.createElement('canvas')})
 const gl=renderer.getContext()
 initAssets(renderer)
 const quad=new T.Mesh(new T.PlaneGeometry(2,2)),cam=new T.Camera()
 const vs='void main(){gl_Position=vec4(position.xy,0.,1.);}'
 function draw(material,w,h){
  const rt=new T.WebGLRenderTarget(w,h,{depthBuffer:false})
  quad.material=material;renderer.setRenderTarget(rt);renderer.render(quad,cam);renderer.setRenderTarget(null)
  const px=new Uint8Array(w*h*4);renderer.readRenderTargetPixels(rt,0,0,w,h,px);rt.dispose();material.dispose()
  return px
 }
 // Mip 0, texel centres, no filtering in between: the decoded texels themselves.
 function readTexture(tex,w,h){
  return draw(new T.ShaderMaterial({uniforms:{map:{value:tex},size:{value:new T.Vector2(w,h)}},vertexShader:vs,
   fragmentShader:'uniform sampler2D map;uniform vec2 size;void main(){gl_FragColor=textureLod(map,gl_FragCoord.xy/size,0.);}'}),w,h)
 }
 function compare(got,src,w,h,channels,stride=channels){
  const out={psnr:[],meanSrc:[],meanGot:[],maxErr:[],seamSrc:[],seamGot:[],stepSrc:[],stepGot:[]}
  for(let c=0;c<channels;c++){
   let se=0,ms=0,mg=0,mx=0,ss=0,sg=0,is=0,ig=0
   for(let i=0;i<w*h;i++){const a=src[i*stride+c],b=got[i*4+c],e=b-a;se+=e*e;ms+=a;mg+=b;if(Math.abs(e)>mx)mx=Math.abs(e)}
   // The horizontal wrap: last column against first, versus an ordinary interior column pair.
   for(let y=0;y<h;y++){
    const r=y*w
    ss+=Math.abs(src[(r+w-1)*stride+c]-src[r*stride+c]);sg+=Math.abs(got[(r+w-1)*4+c]-got[r*4+c])
    const m=w>>1;is+=Math.abs(src[(r+m-1)*stride+c]-src[(r+m)*stride+c]);ig+=Math.abs(got[(r+m-1)*4+c]-got[(r+m)*4+c])
   }
   const n=w*h
   out.psnr.push(+(10*Math.log10(255*255/Math.max(1e-9,se/n))).toFixed(2));out.meanSrc.push(+(ms/n).toFixed(2));out.meanGot.push(+(mg/n).toFixed(2))
   out.maxErr.push(mx);out.seamSrc.push(+(ss/h).toFixed(2));out.seamGot.push(+(sg/h).toFixed(2));out.stepSrc.push(+(is/h).toFixed(2));out.stepGot.push(+(ig/h).toFixed(2))
  }
  return out
 }
 window.unitKTX2=async()=>{
  const report={}
  const pig=await loadKTX2('textures/pigment.ktx2'),cld=await loadKTX2('textures/cloudStudy.ktx2')
  for(const [name,tex] of [['pigment',pig],['cloudStudy',cld]]){
   if(!tex)throw new Error(name+': loadKTX2 returned null')
   report[name]={isCompressedTexture:!!tex.isCompressedTexture,width:tex.image.width,height:tex.image.height,mipmaps:tex.mipmaps.length,
    format:tex.format,colorSpace:tex.colorSpace,flipY:tex.flipY}
  }
  pig.colorSpace=T.NoColorSpace;cld.colorSpace=T.NoColorSpace
  Object.assign(report.pigment,compare(readTexture(pig,1024,1024),pigmentPixels(),1024,1024,4))
  const c=cloudCanvas(),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data
  Object.assign(report.cloudStudy,compare(readTexture(cld,3072,768),d,3072,768,3,4))
  report.glError=gl.getError()
  return report
 }
 window.unitSpill=async()=>{
  const blank=()=>{const t=new T.Data3DTexture(new Uint8Array(4),1,1,1);t.needsUpdate=true;return t}
  const u={cityLight:{value:blank()},laneLight:{value:blank()}}
  const before={city:u.cityLight,lane:u.laneLight}
  const swapped=await loadBakedSpill(u)
  const report={swapped,sameUniformObjects:u.cityLight===before.city&&u.laneLight===before.lane,state:document.documentElement.dataset.spill}
  for(const key of ['cityLight','laneLight']){
   const tex=u[key].value,[w,h,d]=[tex.image.width,tex.image.height,tex.image.depth]
   const probes=[]
   for(let i=0;i<64;i++)probes.push(new T.Vector3((i*37)%w,(i*11)%h,(i*53)%d))
   probes[0].set(0,0,0);probes[63].set(w-1,h-1,d-1)
   const px=draw(new T.ShaderMaterial({uniforms:{vol:{value:tex},probes:{value:probes},size:{value:new T.Vector3(w,h,d)}},vertexShader:vs,
    fragmentShader:'precision highp sampler3D;uniform sampler3D vol;uniform vec3 probes[64];uniform vec3 size;void main(){gl_FragColor=texture(vol,(probes[int(gl_FragCoord.x)]+.5)/size);}'}),64,1)
   const got=[],want=[]
   probes.forEach((p,i)=>{got.push([px[4*i],px[4*i+1],px[4*i+2]].join(','));want.push(window.voxel(p.x,p.y,p.z).join(','))})
   report[key]={isData3DTexture:!!tex.isData3DTexture,size:[w,h,d],magFilter:tex.magFilter,minFilter:tex.minFilter,
    probesMatching:got.filter((g,i)=>g===want[i]).length,firstMismatch:got.findIndex((g,i)=>g!==want[i])}
  }
  report.glError=gl.getError()
  return report
 }
`)

const srv=await startServer(root,0)
const browser=await launch()
const summary={}
try{
 // 1. Static assets answer 200 with sizes.
 for(const path of ['/assets/textures/pigment.ktx2','/assets/textures/cloudStudy.ktx2','/assets/lighting/manifest.json','/assets/basis/basis_transcoder.wasm']){
  const res=await fetch(srv.url+path),body=Buffer.from(await res.arrayBuffer())
  assert.equal(res.status,200,path+' -> '+res.status)
  summary[path]={status:res.status,type:res.headers.get('content-type'),bytes:body.length}
 }
 assert.equal(JSON.parse(await (await fetch(srv.url+'/assets/lighting/manifest.json')).text()).baked,false,'committed manifest must say baked:false until a bake lands')

 // 2. Unit page on the same origin.
 {
  const page=await browser.newPage()
  const w=watch(page,srv.url)
  await routeBaked(page)
  await page.route(/\/__lane2_unit\.html$/,r=>r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>lane2</title>'}))
  await page.goto(srv.url+'/__lane2_unit.html')
  await page.evaluate(`window.voxel=${voxel.toString()}`)
  await page.addScriptTag({content:unitScript})
  const ktx=await page.evaluate(()=>window.unitKTX2())
  const spill=await page.evaluate(()=>window.unitSpill())
  summary.unitKTX2=ktx;summary.unitSpill=spill
  for(const [name,r,ch] of [['pigment',ktx.pigment,4],['cloudStudy',ktx.cloudStudy,3]]){
   assert(r.isCompressedTexture&&r.mipmaps>1&&r.flipY===false,name+' decoded as a mipmapped CompressedTexture')
   assert.equal(r.colorSpace===''||r.colorSpace==='srgb-linear',true,name+' is linear (not sRGB): '+r.colorSpace)
   for(let c=0;c<ch;c++){
    assert(r.psnr[c]>=34,`${name} channel ${c} PSNR ${r.psnr[c]}`)
    assert(Math.abs(r.meanGot[c]-r.meanSrc[c])<=1,`${name} channel ${c} mean shift ${r.meanSrc[c]} -> ${r.meanGot[c]} (gamma?)`)
    assert(r.seamGot[c]<=r.seamSrc[c]+Math.max(2,.25*r.stepGot[c]),`${name} channel ${c} wrap seam ${r.seamSrc[c]} -> ${r.seamGot[c]}`)
   }
  }
  assert.equal(ktx.glError,0,'gl.getError after KTX2 readback')
  assert(spill.swapped&&spill.sameUniformObjects&&spill.state==='baked','loadBakedSpill swapped the uniform values in place')
  for(const key of ['cityLight','laneLight']){
   assert(spill[key].isData3DTexture,key+' is a Data3DTexture')
   assert.deepEqual(spill[key].size,VOLS[key].size,key+' size')
   assert.equal(spill[key].probesMatching,64,key+' GPU samples match the synthetic volume (first mismatch '+spill[key].firstMismatch+')')
  }
  assert.equal(spill.glError,0,'gl.getError after 3D texture sampling')
  assert.deepEqual(w.problems,[],'unit page problems')
  await page.close()
 }

 // 3 + 4. The real app over HTTP: as committed (baked:false), then with a baked manifest routed in.
 for(const baked of [false,true]){
  const page=await browser.newPage({viewport:{width:960,height:600}})
  const w=watch(page,srv.url)
  if(baked)await routeBaked(page)
  const t0=Date.now()
  await page.goto(srv.url+'/index.html')
  await page.waitForSelector('canvas[data-ready]',{timeout:30000})
  const ready=Date.now()-t0
  await page.waitForFunction(want=>{const d=document.documentElement.dataset;return d.pigment==='ktx2'&&d.clouds==='ktx2'&&d.spill===want},baked?'baked':'cpu',{timeout:30000})
  await page.waitForTimeout(600)
  const s=await states(page)
  const seen=p=>w.requests.find(([,u])=>u.endsWith(p))?.[0]
  summary[baked?'appBaked':'app']={readyMs:ready,states:s,
   requests:Object.fromEntries(['/assets/textures/pigment.ktx2','/assets/textures/cloudStudy.ktx2','/assets/lighting/manifest.json',
    '/assets/lighting/cityLight.bin.gz','/assets/lighting/laneLight.bin.gz'].map(p=>[p,seen(p)??'not requested']))}
  assert.equal(seen('/assets/textures/pigment.ktx2'),200);assert.equal(seen('/assets/textures/cloudStudy.ktx2'),200);assert.equal(seen('/assets/lighting/manifest.json'),200)
  if(!baked)assert.equal(seen('/assets/lighting/cityLight.bin.gz'),undefined,'no volume fetch while baked:false')
  else{assert.equal(seen('/assets/lighting/cityLight.bin.gz'),200);assert.equal(seen('/assets/lighting/laneLight.bin.gz'),200)}
  await page.screenshot({path:join(OUT,baked?'app-baked-synthetic.png':'app-http.png')})
  assert.deepEqual(w.problems,[],(baked?'baked':'http')+' app problems')
  await page.close()
 }

 // 5. HTTP (KTX2) vs file:// (procedural), with reduced motion so the clock holds still.
 const views=['1','5','6','7','8','9']
 async function shots(url,origin){
  const page=await browser.newPage({viewport:{width:960,height:600},reducedMotion:'reduce'})
  const w=watch(page,origin)
  await page.goto(url)
  await page.waitForSelector('canvas[data-ready]',{timeout:30000})
  await page.waitForFunction(()=>!/placeholder/.test((document.documentElement.dataset.pigment||'')+(document.documentElement.dataset.clouds||'')),null,{timeout:30000})
  await page.addStyleTag({content:'nav,#help,#problem{visibility:hidden!important}'})
  const out={}
  for(const k of views){await page.keyboard.press(k);await page.waitForTimeout(400);out[k]=await page.screenshot({type:'png'})}
  const s=await states(page)
  await page.close()
  assert.deepEqual(w.problems,[],url+' problems')
  return {shots:out,states:s}
 }
 const fileUrl=pathToFileURL(join(root,'Vesper.html')).href
 const http=await shots(srv.url+'/index.html',srv.url),fileA=await shots(fileUrl),fileB=await shots(fileUrl)
 assert.equal(fileA.states.pigment,'procedural');assert.equal(fileA.states.clouds,'procedural');assert.equal(fileA.states.spill,'cpu')
 const cmp=await browser.newPage()
 await cmp.setContent('<!doctype html><title>diff</title>')
 const diff=(a,b,name)=>cmp.evaluate(async ([a,b,name])=>{
  const load=src=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src='data:image/png;base64,'+src})
  const [A,B]=await Promise.all([load(a),load(b)]),w=A.width,h=A.height
  const px=img=>{const c=new OffscreenCanvas(w,h),x=c.getContext('2d');x.drawImage(img,0,0);return x.getImageData(0,0,w,h).data}
  const p=px(A),q=px(B),c=new OffscreenCanvas(w,h),x=c.getContext('2d'),out=x.createImageData(w,h)
  let sum=0,bias=[0,0,0],big=0,max=0
  for(let i=0;i<p.length;i+=4){
   let m=0
   for(let k=0;k<3;k++){const e=p[i+k]-q[i+k];bias[k]+=e;m=Math.max(m,Math.abs(e));sum+=Math.abs(e)}
   if(m>16)big++;max=Math.max(max,m)
   out.data[i]=out.data[i+1]=out.data[i+2]=Math.min(255,m*8);out.data[i+3]=255
  }
  x.putImageData(out,0,0)
  const blob=await c.convertToBlob({type:'image/png'}),buf=new Uint8Array(await blob.arrayBuffer())
  let s='';for(let i=0;i<buf.length;i+=0x8000)s+=String.fromCharCode.apply(null,buf.subarray(i,i+0x8000))
  const n=w*h
  return {name,meanAbs:+(sum/n/3).toFixed(3),bias:bias.map(v=>+(v/n).toFixed(3)),over16pct:+(100*big/n).toFixed(3),max,png:btoa(s)}
 },[a.toString('base64'),b.toString('base64'),name])
 summary.visual={}
 for(const k of views){
  const noise=await diff(fileA.shots[k],fileB.shots[k],'file-vs-file '+k),ktx=await diff(http.shots[k],fileA.shots[k],'http-vs-file '+k)
  writeFileSync(join(OUT,`view${k}-http.png`),http.shots[k]);writeFileSync(join(OUT,`view${k}-file.png`),fileA.shots[k])
  writeFileSync(join(OUT,`view${k}-diff-x8.png`),Buffer.from(ktx.png,'base64'))
  delete noise.png;delete ktx.png
  summary.visual[k]={noise,ktx}
  // KTX2 is lossy, so allow a small difference, but no global shift (gamma) and no visible blotches.
  assert(ktx.meanAbs<=noise.meanAbs+1.5,`view ${k}: mean |diff| ${ktx.meanAbs} vs noise floor ${noise.meanAbs}`)
  assert(ktx.bias.every(b=>Math.abs(b)<=0.75),`view ${k}: brightness bias ${ktx.bias} (gamma shift?)`)
  assert(ktx.over16pct<=noise.over16pct+0.5,`view ${k}: ${ktx.over16pct}% pixels differ by >16 levels`)
 }
 await cmp.close()
 console.log(JSON.stringify(summary,null,1))
 console.log('check-lane2: OK')
}finally{await browser.close();await srv.close()}
