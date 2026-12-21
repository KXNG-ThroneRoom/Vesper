// Performance and consistency profile (r8 audit, items 4 and 5).
//   node tools/audit/perf.mjs [out=after/audit/perf] [views=tools/audit/views.json] [frames=60]
// Per fixed view: frame time (median / p95, each frame ends in a 1-pixel readPixels so the GPU work is
// counted), draw calls, triangles, programs, and a screenshot. Then the colour of the finished frame is
// split by material family (object-ID pass, tools/audit/inpage.js) into mean luminance, contrast,
// saturation and colour temperature. Boot: architecture() statement timings (instrumented build),
// time to first frame, long tasks, time to the light bake's completion, texture and buffer memory.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {open} from './page.mjs'
const [out='after/audit/perf',viewsFile='tools/audit/views.json',framesArg='60']=process.argv.slice(2)
const views=JSON.parse(readFileSync(viewsFile,'utf8')),FR=+framesArg
mkdirSync(out,{recursive:true})
const longtasks=()=>{window.__long=[];try{new PerformanceObserver(l=>{for(const e of l.getEntries())window.__long.push([Math.round(e.startTime),Math.round(e.duration)])}).observe({type:'longtask',buffered:true})}catch{}}
const A=await open({out,timing:true,initScript:longtasks})
const res={readyMs:A.readyMs,views:[]}
try{
 const p=A.page
 await p.addScriptTag({content:readFileSync('tools/audit/inpage.js','utf8')})
 // boot: architecture statement timings, long tasks, navigation
 res.boot=await p.evaluate(()=>{
  const t=globalThis.__archT||[],steps=[]
  for(let i=1;i<t.length;i++)steps.push({line:t[i-1][0],what:t[i-1][1],ms:+(t[i][2]-t[i-1][2]).toFixed(1)})
  const nav=performance.getEntriesByType('navigation')[0]
  return {architectureMs:t.length?+(t[t.length-1][2]-t[0][2]).toFixed(0):null,archStart:t[0]?.[2],steps:steps.sort((a,b)=>b.ms-a.ms).slice(0,30),
   domInteractive:nav?.domInteractive,longTasks:window.__long.slice(0,20),heapMB:performance.memory?+(performance.memory.usedJSHeapSize/1048576).toFixed(0):null}
 })
 // light bake (it runs in a worker after the first frame; keep the page loop running for it)
 const tb=Date.now()
 try{await p.waitForFunction(()=>window.vesperLight?.done,null,{timeout:240000,polling:500})}catch{}
 res.light=await p.evaluate(()=>{const {stop,...s}=window.vesperLight||{};return {...s,pageMs:Math.round(performance.now())}})
 res.light.waitedMs=Date.now()-tb
 await p.evaluate(()=>window.__freeze())
 // memory: textures (uniform values and material maps) and geometry buffers
 res.memory=await p.evaluate(()=>{
  const {T,scene,renderer,film}=window.__A,tex=new Set(),geo=new Set()
  const bpp=t=>{const ch=t.format===T.RedFormat?1:t.format===T.RGFormat?2:t.format===T.RGBFormat?3:4;const b=t.type===T.FloatType?4:t.type===T.HalfFloatType?2:t.type===T.UnsignedShortType?2:1;return ch*b}
  scene.traverse(o=>{if(o.geometry)geo.add(o.geometry);for(const m of [].concat(o.material||[])){for(const k in m)if(m[k]?.isTexture)tex.add(m[k]);for(const k in (m.uniforms||{})){const v=m.uniforms[k]?.value;if(v?.isTexture)tex.add(v);if(Array.isArray(v))v.forEach(x=>x?.isTexture&&tex.add(x))}}})
  let tb=0;const list=[]
  for(const t of tex){const im=t.image||{};const w=im.width||0,h=im.height||0,d=im.depth||1;let b=w*h*d*bpp(t);if(t.generateMipmaps&&t.minFilter!==T.LinearFilter&&t.minFilter!==T.NearestFilter)b*=4/3;if(t.isCompressedTexture)b=(t.mipmaps||[]).reduce((a,m)=>a+(m.data?.byteLength||0),0);tb+=b;list.push([t.name||t.constructor.name,w,h,d,Math.round(b/1024)])}
  let gb=0;for(const g of geo){for(const a of Object.values(g.attributes))gb+=a.array?.byteLength||0;if(g.index)gb+=g.index.array.byteLength}
  const rt=film.frame.width*film.frame.height*(4+4)
  const info=renderer.info
  return {textures:tex.size,textureMB:+(tb/1048576).toFixed(1),biggest:list.sort((a,b)=>b[4]-a[4]).slice(0,12),geometries:geo.size,geometryMB:+(gb/1048576).toFixed(1),frameTargetMB:+(rt/1048576).toFixed(1),
   info:{geometries:info.memory.geometries,textures:info.memory.textures,programs:info.programs?.length},heapMB:performance.memory?+(performance.memory.usedJSHeapSize/1048576).toFixed(0):null}
 })
 // world.cast cost by ray length (the pilot casts short rays; course.js and auto-fly.js cast to far nodes)
 res.castCost=await p.evaluate(()=>{
  const {T,world}=window.__A,a=new T.Vector3(),b=new T.Vector3(),d=new T.Vector3(),out={}
  for(const len of [5,25,100,300]){let n=0;const t0=performance.now()
   for(let i=0;i<2000;i++){a.set(-60+Math.sin(i)*80,-60+Math.cos(i*.7)*60,-220+Math.sin(i*1.3)*90);d.set(Math.sin(i*2.1),Math.sin(i*.37)*.5,Math.cos(i*2.1)).normalize();b.copy(d).multiplyScalar(len).add(a);if(world.cast(a,b,2.45))n++}
   out[len+' m']={us:+((performance.now()-t0)/2000*1000).toFixed(1),hits:n}}
  return out})
 for(const v of views){
  // a posed eye inside a solid (or within 2 m of one) is nudged to the nearest free point within 40 m
  const nudged=await p.evaluate(v=>{const au=window.__audit;if(au.freeAt(v.eye,2))return null
   for(let rr=4;rr<=40;rr+=4)for(let k=0;k<26;k++){const a=k*2.399,y=(k%5-2)/2,e=[v.eye[0]+Math.cos(a)*rr,v.eye[1]+y*rr*.5,v.eye[2]+Math.sin(a)*rr];if(au.freeAt(e,2))return e}
   return null},v)
  if(nudged){console.log(v.name,'eye moved out of a solid',v.eye,'->',nudged.map(Math.round));v.posedEye=v.eye;v.eye=nudged.map(x=>+x.toFixed(1))}
  const r=await p.evaluate(([v,FR])=>{
   const {T,renderer,film,scene,camera,u}=window.__A,gl=renderer.getContext(),px=new Uint8Array(4)
   window.pose({...v,noRender:true,clock:v.clock??40})
   const free=window.__audit.freeAt(v.eye,1.5)
   renderer.info.autoReset=false
   const times=[];let calls=0,tris=0
   for(let f=0;f<FR+10;f++){
    u.clock.value+=1/60
    renderer.info.reset()
    const t0=performance.now();film.render(scene,camera);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);const dt=performance.now()-t0
    if(f>=10){times.push(dt);calls=renderer.info.render.calls;tris=renderer.info.render.triangles}
   }
   renderer.info.autoReset=true
   times.sort((a,b)=>a-b)
   const q=x=>+times[Math.min(times.length-1,Math.floor(x*times.length))].toFixed(2)
   // colour of the finished frame
   film.render(scene,camera)
   const W=gl.drawingBufferWidth,H=gl.drawingBufferHeight,col=new Uint8Array(W*H*4);gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,col)
   const S=2,w=Math.floor(W/S),h=Math.floor(H/S)
   const cam=camera.clone();cam.aspect=W/H;cam.updateProjectionMatrix()
   const {ids,viewZ}=window.__audit.idPass(cam,w,h)
   const ents=window.__audit.entries
   const fam=e=>{if(!e)return 'sky'
    const p=e.path,d=e.defs
    if(/IVORY/.test(d))return 'civic stone'
    if(/^undercity-life|^labour-life|people|folk|civic-folk|life-traffic|roads-traffic|sky-transit|^Group#29/.test(p))return 'figures + vehicles'
    if(/^undercity|^labour/.test(p))return 'undercity'
    if(/ROADS/.test(d))return 'roads'
    if(/HOTEL/.test(d))return 'hotel'
    if(/RAIL|ENGINE/.test(d))return 'rail + train'
    if(/TERRACE/.test(d))return 'terrace'
    if(/^cloth|^swing|banner/.test(p))return 'cloth'
    if(/^greenery/.test(p))return 'greenery'
    if(/^eye|^blimp|^smoke|^Group#57|^Group#58/.test(p))return 'other'
    if(/BUILDING/.test(d))return 'towers'
    return 'other'}
   const lin=c=>{c/=255;return c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4)}
   const LUT=new Float32Array(256);for(let i=0;i<256;i++)LUT[i]=lin(i)
   const acc={}
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const k=y*w+x,fx=Math.min(W-1,x*S+(S>>1)),fy=Math.min(H-1,y*S+(S>>1)),o=(fy*W+fx)*4
    const f=fam(ents[ids[k]]),R=LUT[col[o]],G=LUT[col[o+1]],B=LUT[col[o+2]]
    const L=.2126*R+.7152*G+.0722*B,mx=Math.max(col[o],col[o+1],col[o+2]),mn=Math.min(col[o],col[o+1],col[o+2]),sat=mx?(mx-mn)/mx:0
    const a=acc[f]||(acc[f]={n:0,L:0,L2:0,sat:0,R:0,G:0,B:0,dist:0});a.n++;a.L+=L;a.L2+=L*L;a.sat+=sat;a.R+=R;a.G+=G;a.B+=B;a.dist+=viewZ[k]>0?viewZ[k]:0
    const t=acc.all||(acc.all={n:0,L:0,L2:0,sat:0,R:0,G:0,B:0,dist:0});t.n++;t.L+=L;t.L2+=L*L;t.sat+=sat;t.R+=R;t.G+=G;t.B+=B
   }
   const cct=(R,G,B)=>{const X=.4124*R+.3576*G+.1805*B,Y=.2126*R+.7152*G+.0722*B,Z=.0193*R+.1192*G+.9505*B,s=X+Y+Z;if(!s)return null;const x=X/s,y=Y/s,n=(x-.332)/(.1858-y);return Math.round(449*n**3+3525*n**2+6823.3*n+5520.33)}
   const stats={}
   for(const [f,a] of Object.entries(acc)){if(a.n<200)continue;const m=a.L/a.n,sd=Math.sqrt(Math.max(0,a.L2/a.n-m*m))
    stats[f]={share:+(a.n/(w*h)).toFixed(3),meanL:+m.toFixed(4),contrast:+(sd/(m+1e-4)).toFixed(3),sat:+(a.sat/a.n).toFixed(3),cct:cct(a.R/a.n,a.G/a.n,a.B/a.n),meanDist:f==='all'?undefined:Math.round(a.dist/a.n)}}
   return {free,ms:{median:q(.5),p95:q(.95),max:+times[times.length-1].toFixed(2)},calls,tris,programs:renderer.info.programs.length,stats}
  },[v,FR])
  await p.evaluate(v=>window.pose({...v,clock:v.clock??40}),v)
  await p.screenshot({path:`${out}/${v.name}.jpg`,quality:85})
  res.views.push({...v,...r})
  console.log(v.name.padEnd(18),'free',r.free,'ms',r.ms.median,'/',r.ms.p95,'calls',r.calls,'tris',(r.tris/1e6).toFixed(2)+'M','L',r.stats.all?.meanL,'cct',r.stats.all?.cct)
 }
 res.programs=await p.evaluate(()=>window.__A.renderer.info.programs.length)
 res.heapEndMB=await p.evaluate(()=>performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):null)
 res.log=A.log
}finally{await A.close()}
writeFileSync(`${out}/perf.json`,JSON.stringify(res,null,1))
console.log('ready',res.readyMs,'ms; architecture',res.boot.architectureMs,'ms; light',JSON.stringify(res.light).slice(0,200))
console.log('memory',JSON.stringify(res.memory).slice(0,600))
