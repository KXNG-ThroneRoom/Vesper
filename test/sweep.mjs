// Landing sweep (feat/courier). node test/sweep.mjs [--step 1] [--tile 40]
// Where can the courier stand, and does what you see match what you stand on?
// For every 1 m cell of the city, seen straight down:
//   drawn  = the first surface the renderer draws (its own shaders, cuts and discards included),
//            read from the depth buffer of an orthographic top-down pass;
//   solid  = the first collision surface (world.cast).
// Two kinds of bad spot, grouped into clusters of touching cells:
//   ghost floor  solid is >1 m above drawn: the courier would stand on air.
//   fall-through drawn is >1.5 m above solid and flat: a surface that looks walkable but isn't solid.
// Writes after/sweep.json (clusters, worst first) and after/sweep.png (map, north up).
import {chromium} from 'playwright-core'
import {writeFileSync,mkdirSync} from 'node:fs'
import {startServer} from '../serve.mjs'

const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i>0?+process.argv[i+1]:d}
const STEP=arg('step',1),TILE=arg('tile',40)
const [X0,X1,Z0,Z1]=(process.argv.includes('--box')?process.argv[process.argv.indexOf('--box')+1].split(',').map(Number):[-440,440,-840,60])
mkdirSync('after',{recursive:true})
const srv=await startServer(process.cwd(),0)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--use-angle=metal']})
const page=await browser.newPage({viewport:{width:640,height:400}})
const errors=[];page.on('pageerror',e=>errors.push(e.message))
await page.goto(srv.url+'/index.html?dev&depth=standard');await page.waitForSelector('canvas[data-ready]',{timeout:90000})
await page.waitForTimeout(3000)
const t0=Date.now()
const result=await page.evaluate(({X0,X1,Z0,Z1,STEP,TILE})=>{
  const {T,scene,renderer,world,south,heavens,bird}=globalThis.__vesper
  south.visible=true;heavens.visible=false;bird.root.visible=false
  // Nothing see-through is walkable: hide transparent draws (litter and birds recycled round the
  // camera, glows, smoke, rain) so they don't stand in for the surface below.
  const hidden=[];scene.traverse(o=>{const m=o.material;if((o.isMesh||o.isPoints)&&o.visible&&m&&(Array.isArray(m)?m.some(x=>x.transparent):m.transparent)){o.visible=false;hidden.push(o)}})
  const N=Math.round(TILE/STEP),TOP=900,FAR=1300
  const cam=new T.OrthographicCamera(-TILE/2,TILE/2,TILE/2,-TILE/2,1,FAR)
  cam.up.set(0,0,-1)
  const depth=new T.DepthTexture(N,N);depth.type=T.UnsignedIntType
  const rt=new T.WebGLRenderTarget(N,N,{depthTexture:depth,depthBuffer:true})
  const out=new T.WebGLRenderTarget(N,N)
  // Pack the depth (0..1) into RGB bytes.
  const pack=new T.ShaderMaterial({uniforms:{d:{value:depth}},
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:'uniform sampler2D d;varying vec2 v;void main(){float z=texture2D(d,v).x;vec3 e=fract(z*vec3(1.,255.,65025.));e-=e.yzz*vec3(1./255.,1./255.,0.);gl_FragColor=vec4(e,1.);}'})
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),pack),qs=new T.Scene();qs.add(quad)
  const qc=new T.Camera()
  const buf=new Uint8Array(N*N*4)
  const a=new T.Vector3(),b=new T.Vector3()
  const W=Math.round((X1-X0)/STEP),H=Math.round((Z1-Z0)/STEP)
  const drawn=new Float32Array(W*H).fill(NaN),solid=new Float32Array(W*H).fill(NaN),flat=new Uint8Array(W*H)
  const bg=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha()
  for(let tz=Z0;tz<Z1;tz+=TILE)for(let tx=X0;tx<X1;tx+=TILE){
    cam.position.set(tx+TILE/2,TOP,tz+TILE/2);cam.lookAt(tx+TILE/2,0,tz+TILE/2);cam.updateMatrixWorld();cam.updateProjectionMatrix()
    renderer.setRenderTarget(rt);renderer.setClearColor(0,1);renderer.clear();renderer.render(scene,cam)
    renderer.setRenderTarget(out);renderer.render(qs,qc);renderer.readRenderTargetPixels(out,0,0,N,N,buf)
    renderer.setRenderTarget(null)
    for(let j=0;j<N;j++)for(let i=0;i<N;i++){
      // Render target row 0 is the bottom of the image: with up=-Z, that is the +Z edge.
      const k=(j*N+i)*4,z01=buf[k]/255+buf[k+1]/65025+buf[k+2]/16581375
      const x=tx+(i+.5)*STEP,z=tz+TILE-(j+.5)*STEP
      const gi=Math.floor((x-X0)/STEP),gj=Math.floor((z-Z0)/STEP)
      if(gi<0||gj<0||gi>=W||gj>=H)continue
      const g=gj*W+gi
      drawn[g]=z01>.9999?NaN:TOP-(1+z01*(FAR-1))
      const h=world.cast(a.set(x,TOP,z),b.set(x,-340,z),.05)
      if(h){solid[g]=TOP+(-340-TOP)*h.t-.05;flat[g]=h.normal.y>=.72?1:0}
    }
  }
  renderer.setClearColor(bg,alpha);heavens.visible=true;hidden.forEach(o=>o.visible=true)
  return {W,H,drawn:Array.from(drawn),solid:Array.from(solid),flat:Array.from(flat)}
},{X0,X1,Z0,Z1,STEP,TILE})
if(process.argv.includes('--probe')){const W=result.W;for(let j=0;j<result.H;j+=8){const row=[];for(let i=0;i<W;i+=8){const g=j*W+i;row.push((result.drawn[g]??NaN).toFixed?.(0)+'/'+(result.solid[g]??NaN).toFixed?.(0))}console.log(row.join(' '))}}
console.log('sweep render',((Date.now()-t0)/1000).toFixed(1)+' s')
const {W,H}=result,drawn=result.drawn.map(v=>v===null?NaN:v),solid=result.solid.map(v=>v===null?NaN:v),flat=result.flat
// Classify cells.
const kind=new Uint8Array(W*H) // 0 ok/none, 1 ghost floor, 2 fall-through
for(let g=0;g<W*H;g++){
  const d=drawn[g],s=solid[g]
  if(Number.isFinite(s)&&flat[g]&&(!Number.isFinite(d)||s>d+1))kind[g]=1
  else if(Number.isFinite(d)&&(!Number.isFinite(s)||d>s+1.5))kind[g]=2
}
// Clusters (4-connected) per kind.
const seen=new Uint8Array(W*H),clusters=[]
for(let g=0;g<W*H;g++){
  if(!kind[g]||seen[g])continue
  const k=kind[g],stack=[g];seen[g]=1
  let n=0,sx=0,sz=0,sy=0,gap=0,minx=1e9,maxx=-1e9,minz=1e9,maxz=-1e9
  while(stack.length){
    const c=stack.pop(),i=c%W,j=(c/W)|0
    n++;const x=X0+(i+.5)*STEP,z=Z0+(j+.5)*STEP;sx+=x;sz+=z
    const top=k===1?solid[c]:drawn[c],low=k===1?(Number.isFinite(drawn[c])?drawn[c]:-325):(Number.isFinite(solid[c])?solid[c]:-325)
    sy+=top;gap+=top-low
    minx=Math.min(minx,x);maxx=Math.max(maxx,x);minz=Math.min(minz,z);maxz=Math.max(maxz,z)
    for(const [di,dj] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const ii=i+di,jj=j+dj;if(ii<0||jj<0||ii>=W||jj>=H)continue
      const q=jj*W+ii;if(!seen[q]&&kind[q]===k){seen[q]=1;stack.push(q)}
    }
  }
  const area=n*STEP*STEP
  if(area<4)continue // lamps, wires, finials: too small to land on
  clusters.push({kind:k===1?'ghost floor':'fall-through',area:+area.toFixed(0),at:[+(sx/n).toFixed(1),+(sy/n).toFixed(1),+(sz/n).toFixed(1)],
    gap:+(gap/n).toFixed(1),box:[minx,maxx,minz,maxz].map(v=>+v.toFixed(0))})
}
clusters.sort((p,q)=>q.area*Math.min(q.gap,20)-p.area*Math.min(p.gap,20))
const sum=k=>clusters.filter(c=>c.kind===k).reduce((s,c)=>s+c.area,0)
const standable=solid.filter((s,g)=>Number.isFinite(s)&&flat[g]).length*STEP*STEP
const summary={cells:W*H,standable_m2:standable,ghost:{clusters:clusters.filter(c=>c.kind==='ghost floor').length,m2:sum('ghost floor')},
  fallThrough:{clusters:clusters.filter(c=>c.kind==='fall-through').length,m2:sum('fall-through')}}
writeFileSync('after/sweep.json',JSON.stringify({summary,bounds:[X0,X1,Z0,Z1],step:STEP,clusters},null,1))
// Map: grey = standable and matching, red = ghost floor, cyan = fall-through, dark = no ground.
const img=await page.evaluate(({W,H,kind,solid})=>{
  const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d'),im=x.createImageData(W,H)
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    const g=j*W+i,o=(j*W+i)*4,s=solid[g],k=kind[g]
    const l=s===null?12:Math.max(30,Math.min(200,90+(s+325)*.12))
    const [r,gg,b]=k===1?[235,40,40]:k===2?[40,220,230]:[l,l,l]
    im.data[o]=r;im.data[o+1]=gg;im.data[o+2]=b;im.data[o+3]=255
  }
  x.putImageData(im,0,0);return c.toDataURL('image/png')
},{W,H,kind:Array.from(kind),solid:result.solid})
writeFileSync('after/sweep.png',Buffer.from(img.split(',')[1],'base64'))
console.log(JSON.stringify(summary))
console.log('worst',JSON.stringify(clusters.slice(0,12)))
if(errors.length)console.log('page errors',errors.slice(0,3))
await browser.close();srv.close?.();process.exit(0)
