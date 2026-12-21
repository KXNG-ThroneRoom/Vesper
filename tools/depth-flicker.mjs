// Depth flicker probe: do far faces a few cm apart swap places as the eye moves?
//   node tools/depth-flicker.mjs <out-dir> [standard|reversed] [--taa] [--drift .02] [--only a,b] [--shots]
// Freezes the clock and slides its own camera sideways a few cm a frame. Far away that is a small
// fraction of a pixel, so real parallax barely registers and what still jumps is depth fighting.
// Per distance band (near < 150 m, mid 150-600, far 600-2000), per 10,000 band pixels per frame:
//   flip   pixels that jump (> 24/255 luma) and jump back
//   jump   pixels that jump between two consecutive frames
//   still  the same with the eye held still (the noise floor)
//   holes  pixels that differ (> 24/255) between the prepass colour twins (EQUAL depth) and the plain
//          colour pass, once, per 10,000 of the frame: a twin that misses its own depth shows here
// By default it reads the scene as drawn (2x MSAA, no jitter); --taa reads the finished picture with
// temporal AA on, after it has settled, and compares frames of the same jitter phase (16 apart, --drift
// metres between them), since the jitter alone makes sub-pixel windows shimmer; 'shimmer' is that, for a still
// eye, far band, from one frame to the next. --shots writes each view, and the same view with the near plane
// at 20 m (<view>-ref): 80 times the 24-bit precision, so it shows which face really is in front.
import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import {readFileSync,writeFileSync,mkdirSync,unlinkSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {startServer} from '../serve.mjs'

const has=k=>process.argv.includes('--'+k),arg=(k,d)=>has(k)?process.argv[process.argv.indexOf('--'+k)+1]:d
const [out='after/depth',mode='reversed']=process.argv.slice(2).filter(a=>!a.startsWith('--'))
const only=arg('only',null)?.split(',')
const VIEWS=[
 // far towers and panels, 600 m to 2 km out
 ['north-high',[0,250,140],[0,-60,-820]],
 ['south-north',[30,180,-840],[0,-40,80]],
 ['west-low',[-430,20,40],[380,-60,-760]],
 ['dive-diag',[380,420,60],[-300,-200,-700]],
 ['terrace',[0,0,-4.36],[0,-20,-300]],
 ['deck',[0,560,-200],[0,420,-700]],
 // paving flush on its deck, bands a few cm proud: held apart by polygon offset
 ['civic-near',[330,100,-430],[287,72,-479]],
 ['civic-dive',[440,420,-230],[287,72,-479]],
 ['civic-far',[-200,470,20],[287,72,-479]],
 // near checks
 ['square',[-60,-100,-120],[-100,-140,-300]],
 ['fountain',[287,80,-437],[287,77,-470]],
 ['street',[-150,-322,-429],[-90,-326,-429]],
].filter(v=>!only||only.includes(v[0]))
const hooks=`
window.__flicker=({VIEWS,FRAMES,DRIFT,TAA,SHOTS})=>{
 tick=()=>{};flying=walking=false;south.visible=true;bird.root.visible=walker.root.visible=false
 const W=1280,H=720,gl=renderer.getContext(),reversed=!!renderer.state.buffers.depth.getReversed()
 renderer.setSize(W,H,false);film.temporal.enabled=TAA;film.resize(W,H,TAA?0:2)
 u.clock.value=30;updateWind(u,30)
 const dist=new T.WebGLRenderTarget(W,H,{depthBuffer:false})
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({depthTest:false,depthWrite:false,
  uniforms:{d:{value:film.frame.depthTexture},r:{value:new T.Vector2()}},
  vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:'uniform highp sampler2D d;uniform vec2 r;varying vec2 st;void main(){float z=texture2D(d,st).r;float c=floor(100.*r.x/mix('+(reversed?'r.x/r.y,1.':'1.,r.x/r.y')+',z)+.5);gl_FragColor=vec4(mod(c,256.),mod(floor(c/256.),256.),floor(c/65536.),255.)/255.;}'}))
 const flat=new T.Camera(),cam=new T.PerspectiveCamera(59,W/H,.24,4600),n=W*H,px=new Uint8Array(4*n),band=new Uint8Array(n)
 const NAMES=['near','mid','far','sky']
 const shot=()=>{film.render(scene,cam)
  if(TAA){renderer.setRenderTarget(null);gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,px)}else renderer.readRenderTargetPixels(film.frame,0,0,W,H,px)
  const l=new Float32Array(n);for(let k=0;k<n;k++)l[k]=.25*px[4*k]+.62*px[4*k+1]+.13*px[4*k+2];return l}
 const png=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d'),im=x.createImageData(W,H);for(let y=0;y<H;y++)for(let i=0;i<W*4;i++)im.data[(H-1-y)*W*4+i]=i%4===3?255:px[y*W*4+i];x.putImageData(im,0,0);return c.toDataURL('image/png')}
 const res=[],shots={}
 for(const [name,eye,at] of VIEWS){
  cam.position.fromArray(eye);cam.lookAt(...at);cam.updateMatrixWorld();heavens.position.copy(cam.position)
  const base=cam.position.clone(),right=new T.Vector3().setFromMatrixColumn(cam.matrixWorld,0)
  film.temporal.reset();for(let i=0;i<(TAA?48:2);i++)shot()
  if(SHOTS){cam.near=20;cam.updateProjectionMatrix();shot();shot();shots[name+'-ref']=png();cam.near=.24;cam.updateProjectionMatrix();film.temporal.reset();for(let i=0;i<(TAA?48:2);i++)shot();shots[name]=png()}
  quad.material.uniforms.r.value.set(cam.near,cam.far)
  renderer.setRenderTarget(dist);renderer.render(quad,flat);renderer.readRenderTargetPixels(dist,0,0,W,H,px);renderer.setRenderTarget(null)
  const count=[0,0,0,0];for(let k=0;k<n;k++){const m=(px[4*k]+256*px[4*k+1]+65536*px[4*k+2])/100;count[band[k]=m<150?0:m<600?1:m<2000?2:3]++}
  const flip=[0,0,0,0],jump=[0,0,0,0],still=[0,0,0,0]
  const L=TAA?16:1,next=()=>{let l;for(let i=0;i<L;i++)l=shot();return l} // L frames on: the same jitter phase
  let a=next(),b=next(),c;for(let k=0;k<n;k++)if(Math.abs(a[k]-b[k])>24)still[band[k]]++
  let shimmer=0;if(TAA){c=shot();for(let k=0;k<n;k++)if(band[k]===2&&Math.abs(c[k]-b[k])>24)shimmer++;for(let i=1;i<L;i++)b=shot()}
  let holes=0
  if(!TAA){film.depth.cutByDepth=false;c=shot();film.depth.cutByDepth=true;for(let k=0;k<n;k++)if(Math.abs(c[k]-b[k])>24)holes++}
  for(let f=1;f<=FRAMES;f++){
   for(let i=1;i<=L;i++){cam.position.copy(base).addScaledVector(right,DRIFT*(f-1+i/L));cam.updateMatrixWorld();heavens.position.copy(cam.position);c=shot()}
   for(let k=0;k<n;k++){const e=Math.abs(c[k]-b[k])>24;if(e){jump[band[k]]++;if(f>1&&Math.abs(a[k]-b[k])>24&&Math.abs(a[k]-c[k])<8)flip[band[k]]++}}
   a=b;b=c
  }
  const r={name,farPx:count[2]};const per=(v,i,d)=>count[i]>2000?+(1e4*v[i]/count[i]/d).toFixed(2):null
  for(const i of [2,1,0]){r[NAMES[i]+'Flip']=per(flip,i,FRAMES-1);r[NAMES[i]+'Jump']=per(jump,i,FRAMES);r[NAMES[i]+'Still']=per(still,i,1)}
  if(TAA)r.shimmer=+(1e4*shimmer/Math.max(1,count[2])).toFixed(2);else r.holes=+(1e4*holes/n).toFixed(2)
  res.push(r)
 }
 return {reversed,res,shots}
}`
const js=(await build({stdin:{contents:readFileSync('src/main.js','utf8')+hooks,resolveDir:resolve('src')},bundle:true,write:false,minify:true,target:'es2020'})).outputFiles[0].text
const name='.depth-'+process.pid+'.html'
writeFileSync(name,readFileSync('src/page.html','utf8').replace('/*house*/',()=>readFileSync('src/house.css','utf8')).replace('/*program*/',()=>js.replaceAll('</script','<\\/script')))
mkdirSync(out,{recursive:true})
const srv=await startServer(process.cwd(),0)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--ignore-gpu-blocklist']})
try{
 const p=await browser.newPage({viewport:{width:1280,height:720}})
 p.on('pageerror',e=>console.log('PAGE',e.message));p.on('console',m=>{if(m.type()==='error')console.log('ERR',m.text().slice(0,400))})
 await p.goto(srv.url+'/'+name+(mode==='standard'?'?depth=standard':''),{timeout:90000,waitUntil:'commit'})
 await p.waitForSelector('canvas[data-ready]',{timeout:90000})
 await p.waitForFunction(()=>window.vesperLight?.done&&window.vesperReflect?.done,null,{timeout:180000}).catch(()=>console.log('bakes not finished'))
 await p.waitForTimeout(800)
 const r=await p.evaluate(o=>__flicker(o),{VIEWS,FRAMES:+arg('frames',has('taa')?10:24),DRIFT:+arg('drift',.02),TAA:has('taa'),SHOTS:has('shots')})
 for(const k in r.shots)writeFileSync(join(out,`${mode}-${k}.png`),Buffer.from(r.shots[k].split(',')[1],'base64'))
 console.log(mode,'reversed',r.reversed,has('taa')?'temporal':'raw','drift',arg('drift',.02))
 console.table(r.res)
 writeFileSync(join(out,`${mode}${has('taa')?'-taa':''}-${arg('drift',.02)}.json`),JSON.stringify(r.res,null,1))
}finally{unlinkSync(name);await Promise.race([browser.close(),new Promise(r=>setTimeout(r,4000))])}
process.exit(0)
