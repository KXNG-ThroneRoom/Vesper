// Floor air check: posed stills on the Undercity floor, from mid-air and down a descent, with
// visibility numbers and frame time per view. Loads over local HTTP (pre-baked assets) and waits
// for the light bake, so two builds compare like for like.
//
//   node tools/floor-air.mjs <out-dir> [--frames 40] [--only name,name]
//
// Per view it writes <name>.jpg and one row in <out-dir>/floor-air.json:
//   ms        median render time of the full frame (film.render + a 1-pixel read to sync), 1280x720
//   luma      mean display luma 0..255
//   rms       luma standard deviation (global contrast)
//   chroma    mean chroma (max-min of rgb, 0..255)
//   hueSpread chroma-weighted circular spread of hue, 0 (one hue) .. 1 (all hues)
//   brown     share of pixels that are low-chroma warm umber (the flat brown wash)
//   edge[d]   mean |luma gradient| per depth bin d = 0-25, 25-60, 60-120, 120-250, 250+ m (detail that survives the air)
// --sweep also flies a 61-frame straight descent from y -120 to -320 over the market and writes
// sweep.json (mean display RGB per frame and the largest frame-to-frame step) plus 5 stills.
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,mkdirSync,unlinkSync} from 'node:fs'
import {build} from 'esbuild'
import {resolve,join} from 'node:path'
import {startServer} from '../serve.mjs'

const argv=process.argv.slice(2)
const out=argv[0]||'after/floor-air'
const arg=(k,d)=>{const i=argv.indexOf('--'+k);return i>0?argv[i+1]:d}
const FRAMES=+arg('frames',40),ONLY=arg('only','')
mkdirSync(out,{recursive:true})

// eye on the street is about 1.7 m over the cobbles (floor G = -325)
const S=-323.3
const views=[
 {name:'market',eye:[-55,S,-342],at:[-58,-321,-410]},
 {name:'washing-lane',eye:[-101,S,-138],at:[-100,-321,-160]},
 {name:'pump-court',eye:[-92,S,-156.5],at:[-60,-321,-156.5]},
 {name:'crucible',eye:[96,S,-366],at:[150,-312,-420]},
 {name:'long-street',eye:[-150,S,-428],at:[0,-320,-428]},
 {name:'courts',eye:[-300,S,-424.5],at:[-170,-321,-424]},
 {name:'look-up',eye:[-60,S,-428],at:[-55,-150,-445]},
 {name:'midair-works',eye:[60,-250,-335],at:[150,-322,-420]},
 {name:'midair-market',eye:[-50,-205,-334],at:[-60,-321,-400]},
 {name:'midair-crucible',eye:[-40,-250,-342],at:[140,-318,-410]},
 {name:'descent-150',eye:[-50,-150,-330],at:[-40,-300,-430]},
 {name:'descent-230',eye:[-50,-230,-340],at:[-40,-320,-430]},
 {name:'descent-280',eye:[-50,-280,-345],at:[-40,-323,-420]},
 {name:'descent-305',eye:[-50,-305,-348],at:[-45,-322,-410]},
 {name:'descent-318',eye:[-52,-318,-350],at:[-50,-320,-410]},
].filter(v=>!ONLY||ONLY.split(',').includes(v.name))

const hooks=`
let __frozen=false
window.pose=(v)=>{
 if(!__frozen){__frozen=true;tick=()=>{};renderer.setPixelRatio(1);renderer.setSize(1280,720,false);film.resize(1280,720,2);camera.aspect=1280/720}
 flying=false;walking=false;bird.root.visible=false;walker.root.visible=false;south.visible=true
 u.clock.value=v.clock??40
 updateWind(u,u.clock.value)
 camera.position.fromArray(v.eye);camera.zoom=1;camera.fov=v.fov??59
 camera.lookAt(new T.Vector3(...v.at));camera.updateProjectionMatrix()
 heavens.position.copy(camera.position)
 film.render(scene,camera)
}
// floorOff(true): the floor air's glows, shafts and mist off (busFloorOn forced to 0 after each update), for cost checks
window.floorOff=(off)=>{
 if(!window.__floorWrap){let U=null;scene.traverse(o=>{const m=o.material;if(!U&&m?.uniforms?.busFloorOn)U=m.uniforms.busFloorOn}) // one shared uniform object
  window.__floorWrap=true;const before=scene.onBeforeRender
  scene.onBeforeRender=function(...a){before?.apply(this,a);if(window.__floorOffNow&&U)U.value=0}}
 window.__floorOffNow=off
}
window.timeIt=(n)=>{
 const gl=renderer.getContext(),px=new Uint8Array(4),t=[]
 for(let i=0;i<n;i++){const a=performance.now();film.render(scene,camera);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);t.push(performance.now()-a)}
 t.sort((a,b)=>a-b);return t[t.length>>1]
}
window.meanRGB=()=>{
 film.render(scene,camera)
 const gl=renderer.getContext(),W=gl.drawingBufferWidth,H=gl.drawingBufferHeight,px=new Uint8Array(W*H*4)
 gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,px);const m=[0,0,0]
 for(let i=0;i<W*H*4;i+=4){m[0]+=px[i];m[1]+=px[i+1];m[2]+=px[i+2]}
 return m.map(v=>+(v/(W*H)).toFixed(2))
}
window.measure=()=>{
 // colour of the final frame and linear depth of the scene, same resolution
 film.render(scene,camera)
 const gl=renderer.getContext(),W=gl.drawingBufferWidth,H=gl.drawingBufferHeight
 const rgb=new Uint8Array(W*H*4);gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,rgb)
 const pack=new T.ShaderMaterial({uniforms:{d:{value:film.frame.depthTexture},cr:{value:new T.Vector2(camera.near,camera.far)}},
  vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:'uniform highp sampler2D d;uniform vec2 cr;varying vec2 v;void main(){float z=texture2D(d,v).x;float m=cr.x/mix(1.,cr.x/cr.y,z);float q=clamp(m/1000.,0.,1.);vec3 e=fract(q*vec3(1.,255.,65025.));e-=e.yzz*vec3(1./255.,1./255.,0.);gl_FragColor=vec4(e,1.);}'})
 const qs=new T.Scene();qs.add(new T.Mesh(new T.PlaneGeometry(2,2),pack))
 const rt=new T.WebGLRenderTarget(film.frame.width,film.frame.height)
 renderer.setRenderTarget(rt);renderer.render(qs,new T.Camera())
 const dw=film.frame.width,dh=film.frame.height,dep=new Uint8Array(dw*dh*4)
 renderer.readRenderTargetPixels(rt,0,0,dw,dh,dep);renderer.setRenderTarget(null);rt.dispose();pack.dispose()
 const L=new Float32Array(W*H),D=new Float32Array(W*H)
 let sl=0,sl2=0,sc=0,brown=0,hx=0,hy=0,hw=0
 for(let i=0;i<W*H;i++){
  const r=rgb[i*4],g=rgb[i*4+1],b=rgb[i*4+2],l=.2126*r+.7152*g+.0722*b;L[i]=l;sl+=l;sl2+=l*l
  const mx=Math.max(r,g,b),mn=Math.min(r,g,b),c=mx-mn;sc+=c
  if(c>4){let h=mx===r?((g-b)/c)%6:mx===g?(b-r)/c+2:(r-g)/c+4;h*=Math.PI/3;hx+=Math.cos(h)*c;hy+=Math.sin(h)*c;hw+=c
   const hd=h*180/Math.PI;if(hd>12&&hd<50&&c<70&&l>18&&l<150&&c/mx<.6&&c/mx>.18)brown++}
  const x=i%W,y=(i/W)|0,j=((y*dh/H|0)*dw+(x*dw/W|0))*4
  D[i]=(dep[j]/255+dep[j+1]/65025+dep[j+2]/16581375)*1000
 }
 const N=W*H,edges=[0,0,0,0,0],cnt=[0,0,0,0,0],bins=[25,60,120,250,1e9]
 for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){
  const i=y*W+x,d=D[i];if(d>950)continue
  const g=Math.abs(L[i+1]-L[i-1])+Math.abs(L[i+W]-L[i-W])
  let k=0;while(d>bins[k])k++
  edges[k]+=g;cnt[k]++
 }
 const m=sl/N
 return {luma:+m.toFixed(1),rms:+Math.sqrt(sl2/N-m*m).toFixed(1),chroma:+(sc/N).toFixed(1),hueSpread:+(1-Math.hypot(hx,hy)/Math.max(hw,1)).toFixed(3),
  brown:+(brown/N).toFixed(3),edge:edges.map((e,k)=>cnt[k]>W*H*.004?+(e/cnt[k]).toFixed(2):null),share:cnt.map(c=>+(c/N).toFixed(2))}
}`
const code=readFileSync('src/main.js','utf8')+hooks
const js=(await build({stdin:{contents:code,resolveDir:resolve('src')},bundle:true,write:false,minify:true,target:'es2020'})).outputFiles[0].text
const pageName='.floor-air.html'
writeFileSync(pageName,readFileSync('src/page.html','utf8').replace('/*house*/',()=>readFileSync('src/house.css','utf8')).replace('/*program*/',()=>js.replaceAll('</script','<\\/script')))

const srv=await startServer(process.cwd(),0)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal']})
const errors=[],rows=[]
try{
 const p=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1})
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
 await p.goto(srv.url+'/'+pageName+'?depth=standard',{timeout:120000})
 await p.waitForSelector('canvas[data-ready]',{timeout:120000})
 await p.waitForFunction(()=>{const d=document.documentElement.dataset,pending=k=>d[k]==='placeholder'
  return !pending('pigment')&&!pending('clouds')&&!pending('spill')&&!pending('rain')&&!pending('smokeDeck')&&!pending('deck')},null,{timeout:60000}).catch(()=>{})
 await p.waitForFunction(()=>window.vesperLight?.done,null,{timeout:240000}).catch(()=>console.log('light bake not done; continuing'))
 await p.waitForTimeout(1500)
 await p.addStyleTag({content:'body>*:not(canvas):not(script){display:none!important}'})
 console.log('canvas',await p.evaluate(()=>document.querySelector('canvas').dataset.quality))
 for(const v of views){
  await p.evaluate(v=>window.pose(v),v)
  await p.evaluate(n=>window.timeIt(n),8) // warm (compiles)
  const ms=await p.evaluate(n=>window.timeIt(n),FRAMES)
  await p.evaluate(v=>window.pose(v),v)
  const m=await p.evaluate(()=>window.measure())
  await p.evaluate(v=>window.pose(v),v)
  await p.screenshot({path:join(out,v.name+'.jpg'),quality:90})
  const row={name:v.name,ms:+ms.toFixed(2),...m};rows.push(row)
  console.log(JSON.stringify(row))
 }
 if(argv.includes('--sweep')){
  const sweep=[]
  for(let i=0;i<=60;i++){
   const k=i/60,y=-120-200*k
   const v={name:'sweep-'+String(i).padStart(2,'0'),eye:[-50-4*k,y,-330-22*k],at:[-45,-321,-410],clock:40}
   await p.evaluate(v=>window.pose(v),v);await p.evaluate(()=>window.timeIt(2))
   const rgb=await p.evaluate(()=>window.meanRGB())
   sweep.push({y:+y.toFixed(1),rgb})
   if(i%15===0){await p.evaluate(v=>window.pose(v),v);await p.screenshot({path:join(out,v.name+'.jpg'),quality:90})}
  }
  let worst=0,at=0
  for(let i=1;i<sweep.length;i++){const d=Math.max(...sweep[i].rgb.map((c,j)=>Math.abs(c-sweep[i-1].rgb[j])));if(d>worst){worst=d;at=sweep[i].y}}
  writeFileSync(join(out,'sweep.json'),JSON.stringify({worstStep:+worst.toFixed(2),at,frames:sweep},null,1))
  console.log('sweep worst step',worst.toFixed(2),'levels at y',at)
 }
}finally{await browser.close();await srv.close();try{unlinkSync(pageName)}catch{}}
writeFileSync(join(out,'floor-air.json'),JSON.stringify(rows,null,1))
if(errors.length){console.error('page errors:',errors.slice(0,10));process.exit(1)}
