// Browser proof for feat/bump and feat/snap. node tools/bump-shot.mjs (after node build.mjs)
// Walks the courier (held W, the real frame loop) into a person, a fire, a parked cart and a horse in
// the Undercity, with the bump hook and without it, logging positions; then runs him through a washing
// line and saves a frame strip. Frames to after/bump-*.jpg and after/snap-*.jpg.
import {chromium} from 'playwright-core'
import {startServer} from '../serve.mjs'
import {mkdirSync} from 'node:fs'
mkdirSync('after',{recursive:true})
const srv=await startServer(process.cwd(),0)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--use-angle=metal']})
try{
const page=await browser.newPage({viewport:{width:1280,height:760}})
const errors=[];page.on('pageerror',e=>errors.push(e.message))
await page.goto(srv.url+'/index.html?dev');await page.waitForSelector('canvas[data-ready]',{timeout:120000});await page.waitForTimeout(1500)
await page.keyboard.press('f');await page.waitForTimeout(500)

// page helpers: the cost meter wraps the hook; gap() measures the courier's clearance from a shape
await page.evaluate(()=>{const v=globalThis.__vesper
  v.cost={n:0,us:0,max:0}
  v.hook=on=>v.foot.obstacles(on?(...a)=>{const t=performance.now(),r=v.bump.resolve(...a),d=(performance.now()-t)*1000;v.cost.n++;v.cost.us+=d;v.cost.max=Math.max(v.cost.max,d);return r}:null)
  v.gap=(p,s)=>{if(s.box){const qx=Math.max(s.x-s.hx,Math.min(p.x,s.x+s.hx)),qz=Math.max(s.z-s.hz,Math.min(p.z,s.z+s.hz));return Math.hypot(p.x-qx,p.z-qz)-.3}
    const ex=s.bx-s.ax,ez=s.bz-s.az,ll=ex*ex+ez*ez,k=ll>1e-8?Math.max(0,Math.min(1,((p.x-s.ax)*ex+(p.z-s.az)*ez)/ll)):0
    return Math.hypot(p.x-s.ax-ex*k,p.z-s.az-ez*k)-s.r-.3}
  v.nearest=(kinds)=>{let b=null,bd=1e9;for(const s of v.bump.near(v.foot.feet))if(kinds.includes(s.kind)){const d=v.gap(v.foot.feet,s);if(d<bd){bd=d;b=s}}return[b?.kind,bd]}
  v.hook(true)})

const put=(p,yaw,cam)=>page.evaluate(([p,yaw,cam])=>{const v=globalThis.__vesper;v.foot.enter(new v.T.Vector3(...p),yaw,{camYaw:cam,camPitch:-.25})},[p,yaw,cam])
const toward=(from,to)=>Math.atan2(-(to[0]-from[0]),-(to[2]-from[2]))
async function walkInto(name,kinds,start,target,{hook=true,ms=2600,run=false}={}){
  await page.evaluate(on=>globalThis.__vesper.hook(on),hook)
  const y=toward(start,target);await put(start,y,y);await page.waitForTimeout(300)
  if(run)await page.keyboard.down('Shift')
  await page.keyboard.down('w')
  const log=[];let worst=1e9
  for(let t=0;t<ms;t+=200){await page.waitForTimeout(200)
    const r=await page.evaluate(k=>{const v=globalThis.__vesper,f=v.foot.feet;return[f.x,f.y,f.z,...v.nearest(k)]},kinds)
    worst=Math.min(worst,r[4]);log.push(`  t=${(t/1000+.2).toFixed(1)}s feet ${r.slice(0,3).map(v=>v.toFixed(2)).join(', ')}  nearest ${r[3]} gap ${r[4].toFixed(2)} m`)
    if(t===1000)await page.screenshot({path:`after/bump-${name}-${hook?'on':'off'}.jpg`,quality:70})}
  await page.keyboard.up('w');if(run)await page.keyboard.up('Shift')
  console.log(`\n${name} (${hook?'WITH bump':'without bump'}): deepest ${worst.toFixed(2)} m into a ${kinds.join('/')}`)
  for(const l of log)console.log(l)
  return worst
}
const res={}
if(!process.env.SNAP_ONLY){
// Targets found with test/bump.mjs (fixed shapes): a person at a brazier, the brazier, a parked cart.
for(const [name,kinds,start,target] of [
  ['person',['person'],[-316.6,-325,-441.7],[-319.8,-325,-441.7]],
  ['fire',['fire'],[-286.3,-325,-412.4],[-289.5,-325,-412.4]],
  ['cart',['cart'],[-285.4,-325,-391.4],[-288.6,-325,-391.4]]]){
  res[name]=[await walkInto(name,kinds,start,target),await walkInto(name,kinds,start,target,{hook:false})]}
// A horse dray on Long Street: find one about to pass and walk into its horse from the side.
for(const hook of [true,false]){
  const plan=await page.evaluate(()=>{const v=globalThis.__vesper,t=v.u.clock.value+.9
    for(let x=-150;x<-60;x+=2){const p=new v.T.Vector3(x,-325,-427.5)
      for(const s of v.bump.near(p,t))if(s.kind==='dray'&&s.r>.4&&s.r<.5){const hx=(s.ax+s.bx)/2,hz=(s.az+s.bz)/2
        const dx=s.bx-s.ax,dz=s.bz-s.az,l=Math.hypot(dx,dz)||1,nx=-dz/l,nz=dx/l
        for(const sd of[1,-1]){const st=[hx+nx*sd*3.2,-325,hz+nz*sd*3.2],g=v.foot.groundAt(st[0],-324.5,st[2],1,1)
          if(g&&Math.abs(g.y+325)<.3&&!v.world.cast(new v.T.Vector3(st[0],-324,st[2]),new v.T.Vector3(hx,-324,hz),.3))return{st,tg:[hx,-325,hz]}}}}
    return null})
  if(!plan){console.log('no dray found near Long Street now');continue}
  ;(res.horse??=[])[hook?0:1]=await walkInto('horse',['dray','coal'],plan.st,plan.tg,{hook,ms:2000})
  await page.waitForTimeout(400)}
await page.evaluate(()=>globalThis.__vesper.hook(true))
const cost=await page.evaluate(()=>{const c=globalThis.__vesper.cost;return{calls:c.n,meanUs:+(c.us/c.n).toFixed(2),maxUs:+c.max.toFixed(1)}})
console.log('\nbump.resolve in the live frame loop:',JSON.stringify(cost))
}

// ── the washing line ────────────────────────────────────────────────────────────────────────────
const line=await page.evaluate((env)=>{const v=globalThis.__vesper,T=v.T
  let best=null;const all=[]
  for(let i=0;i<v.snap.lines;i++){const L=v.snap.line(i);if(L.broken||L.pieces<3)continue
    const m=[(L.a[0]+L.b[0])/2,(L.a[1]+L.b[1])/2-L.sag,(L.a[2]+L.b[2])/2]
    const ex=L.b[0]-L.a[0],ez=L.b[2]-L.a[2],l=Math.hypot(ex,ez);if(l<4)continue
    const nx=-ez/l,nz=ex/l
    for(const sd of[1,-1]){const st=[m[0]+nx*sd*6,0,m[2]+nz*sd*6],g=v.foot.groundAt(st[0],m[1]-1.4,st[2],1.2,1.6);if(!g)continue
      const g2=v.foot.groundAt(m[0],m[1]-1.4,m[2],1.2,1.6);if(!g2||Math.abs(g2.y-g.y)>.3)continue
      const h=m[1]-g.y;if(h<1.7||h>+(env.MAXH||2.3))continue
      // both sides of the line open (the washing must have somewhere to fall that is really open)
      let shut=false;for(const k of[1,-1])for(const yy of[1.2,3])if(v.world.cast(new T.Vector3(m[0],g.y+yy,m[2]),new T.Vector3(m[0]+nx*k*3.5,g.y+yy,m[2]+nz*k*3.5),.3))shut=true
      if(shut)continue
      if(v.world.cast(new T.Vector3(st[0],g.y+1,st[2]),new T.Vector3(m[0]-nx*sd*3,g.y+1,m[2]-nz*sd*3),.35))continue
      // open ground: the camera's arm behind him and the run beyond stay clear
      if(v.world.cast(new T.Vector3(st[0],g.y+1.5,st[2]),new T.Vector3(st[0]+nx*sd*5,g.y+2.5,st[2]+nz*sd*5),.4))continue
      let open=0;for(let k=0;k<8;k++){const a=k*Math.PI/4;if(!v.world.cast(new T.Vector3(m[0],g.y+1.2,m[2]),new T.Vector3(m[0]+Math.cos(a)*6,g.y+1.2,m[2]+Math.sin(a)*6),.3))open++}
      st[1]=g.y;const c={i,st,tg:[m[0],g.y,m[2]],h,pieces:L.pieces,open,len:l};all.push(c)}}
  all.sort((p,q)=>q.pieces-p.pieces||q.open-p.open);return all[+(env.LINE_RANK||0)]},process.env)
console.log('\nwashing line',JSON.stringify(line))
if(line){
  const y=toward(line.st,line.tg);await put(line.st,y,y+.35);await page.waitForTimeout(500)
  await page.screenshot({path:'after/snap-0-before.jpg',quality:72})
  await page.keyboard.down('Shift');await page.keyboard.down('w')
  // a line overhead takes a leap (Space) as he comes under it
  if(line.h>2.3){for(let k=0;k<60;k++){await page.waitForTimeout(25);const d=await page.evaluate(t=>{const f=globalThis.__vesper.foot.feet;return Math.hypot(f.x-t[0],f.z-t[2])},line.tg);if(d<2.4)break}
    await page.keyboard.press('Space');await page.waitForTimeout(20);await page.evaluate(()=>{globalThis.__vesper.foot.wish=false})}   // a leap, not a take-off
  for(let k=1;k<=12;k++){await page.waitForTimeout(150);if(k===5){await page.keyboard.up('w');await page.keyboard.up('Shift')}
    await page.screenshot({path:`after/snap-${k}.jpg`,quality:72})}
  // turn round to see it lying there
  await page.waitForTimeout(2500)
  const after=await page.evaluate(i=>{const v=globalThis.__vesper;return{broken:v.snap.line(i).broken,total:v.snap.broken}},line.i)
  await page.evaluate(([p,y])=>{const v=globalThis.__vesper;v.foot.enter(new v.T.Vector3(...p),y,{camYaw:y+.35,camPitch:-.62})},[line.st,y]);await page.waitForTimeout(700);await page.screenshot({path:'after/snap-13-settled.jpg',quality:72})
  // nothing left floating: every fallen piece of washing (not the cord) lies within 25 cm of the ground under it
  const lie=await page.evaluate(()=>{const v=globalThis.__vesper,T=v.T;let worst=0,n=0
    v.scene.traverse(o=>{if(o.name!=='snapped-washing')return;const p=o.geometry.attributes.position.array,c=o.geometry.attributes.tint.array
      for(let j=0;j<p.length/3;j++){if(c[j*3]<.06&&c[j*3+1]<.06&&c[j*3+2]<.075)continue;n++
        const h=v.world.cast(new T.Vector3(p[j*3],p[j*3+1]+.3,p[j*3+2]),new T.Vector3(p[j*3],p[j*3+1]-6,p[j*3+2]),.02)
        const above=h?6.3*h.t-.28:6;if(above>worst){worst=above;v.worstAt=[p[j*3],p[j*3+1],p[j*3+2]].map(q=>+q.toFixed(2))}}})
    let cx=0,cy=0,cz=0,m=0;v.scene.traverse(o=>{if(o.name!=='snapped-washing')return;const p=o.geometry.attributes.position.array;for(let j=0;j<p.length;j+=3){cx+=p[j];cy+=p[j+1];cz+=p[j+2];m++}})
    return{vertices:n,highestAboveGround:+worst.toFixed(2),worstAt:v.worstAt,centre:[cx/m,cy/m,cz/m].map(v=>+v.toFixed(2))}})
  console.log('washing on the ground:',JSON.stringify(lie))
  // looking down on where it lies
  await page.evaluate(([c,st])=>{const v=globalThis.__vesper,dx=c[0]-st[0],dz=c[2]-st[2],l=Math.hypot(dx,dz)||1,p=[c[0]-dx/l*3.2,st[1],c[2]-dz/l*3.2],y=Math.atan2(-dx,-dz)
    v.foot.enter(new v.T.Vector3(...p),y,{camYaw:y+.6,camPitch:-.85})},[lie.centre,line.st]);await page.waitForTimeout(700)
  await page.screenshot({path:'after/snap-14-lying.jpg',quality:72})
  console.log('after the run:',JSON.stringify(after))
  const fs=await import('node:fs'),frames=[0,2,3,4,5,6,8,10].map(k=>k?'after/snap-'+k+'.jpg':'after/snap-0-before.jpg').concat(['after/snap-13-settled.jpg','after/snap-14-lying.jpg'])
  const sheet=await browser.newPage({viewport:{width:1600,height:5*270+20}})
  await sheet.setContent('<body style="margin:0;background:#111;display:grid;grid-template-columns:1fr 1fr;gap:4px;padding:4px">'+frames.map(p=>'<img style="width:100%" src="data:image/jpeg;base64,'+fs.readFileSync(p).toString('base64')+'">').join('')+'</body>')
  await sheet.screenshot({path:'after/snap-strip.jpg',quality:75,fullPage:true});await sheet.close()
}
console.log('page errors',errors.length?errors:'none')
console.log('summary deepest (with, without):',JSON.stringify(res))
}finally{await browser.close();srv.close?.()}
process.exit(0)
