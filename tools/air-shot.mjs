// air.js: frame strips and clips of the air pressure system from the in-game chase camera.
//
//   node tools/air-shot.mjs <out-dir> [train|dive|bench|all] [--http]
//
// train: the courier overtakes the express along a straight, a few metres off its flank: into the
//        wake behind the tail, along the body, then past the nose (bow wave).
// dive:  a nose-dive from high over the district, then a hard pull-out.
// bench: GPU/CPU frame time with the air system active and idle, at the same pose.
// Frames are written as JPEGs (every 2nd sim frame at 60 Hz → 30 fps); ffmpeg joins them.
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,mkdirSync,unlinkSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {build} from 'esbuild'
import {resolve,join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {startServer} from '../serve.mjs'

const args=process.argv.slice(2),http=args.includes('--http')
const [out='after/air',which='all']=args.filter(a=>!a.startsWith('--'))
mkdirSync(out,{recursive:true})

const hooks=`
import {LAP as __LAP} from './railway-train.js'
let __frozen=false,__airOff=false
const __step=(n)=>{for(let i=0;i<n;i++){u.clock.value+=1/60;updateWind(u,u.clock.value);poseTrain(u,u.clock.value);fly(1/60);idle=-1e9
 air.update(1/60,!__airOff,pilot,bird.root,{rain:0});if(!__airOff)air.view(camera)}}
const __render=()=>{heavens.position.copy(camera.position);film.render(scene,camera)}
window.airFreeze=()=>{if(!__frozen){__frozen=true;tick=()=>{}}}
const __start=(at,yaw,pitch)=>{if(!flying)toggleFlight();if(paused)toggleFlight();auto=null;guide=null;idle=-1e9
 const ok=pilot.launchFrom(at,yaw,pitch);auto=null;guide=null;return ok}
// a straight stretch where the express runs at speed with clear air beside it
window.airTrain=(t)=>{
 poseTrain(u,t)
 const dx=trainState.dx,dz=trainState.dz,rx=-dz,rz=dx
 for(const off of[8,9,10,12,14])for(const dyy of[6,4,8,3.5,10])for(const side of[1,-1]){
  const y=trainState.y+dyy,o=side*off
  const A=new T.Vector3(trainState.x+dx*130+rx*o,y,trainState.z+dz*130+rz*o)
  const B=new T.Vector3(trainState.x-dx*90+rx*o,y,trainState.z-dz*90+rz*o)
  if(world.cast(A,B,2.4))continue
  u.clock.value=t
  if(!__start(A.toArray(),Math.atan2(dx,dz),0))continue
  return {t,off,dyy,side,train:[trainState.x,trainState.y,trainState.z],v:trainState.v}
 }
 return null
}
window.airDive=(from,yaw)=>{__start(from,yaw,-.2);return true}
window.airStep=(n,ks)=>{keys.clear();for(const k of ks||[])keys.add(k);__step(n);__render()
 const s=air.state(),p=bird.root.position
 return {pos:p.toArray().map(v=>+v.toFixed(1)),speed:+pilot.speed.toFixed(1),pitch:+pilot.pitch.toFixed(2),fov:+camera.fov.toFixed(1),
  train:+s.train.toFixed(2),bow:+s.bow.toFixed(2),wake:+s.wake.toFixed(2),press:+s.press.toFixed(2),dance:+s.dance.toFixed(2),whump:+s.whump.toFixed(2),
  drop:Math.round(s.drop),push:s.push.map(v=>+v.toFixed(2)),cpu:+air.out.cost.toFixed(3),near:trainNear(p).map(Math.round)}}
// GPU timing: render n frames at the current pose and wait for the GPU each time
window.airBench=(n,off)=>{
 const gl=renderer.getContext(),px=new Uint8Array(4),times=[]
 if(off){film.air.lens.value.set(0,0);air.streaks.visible=air.scraps.visible=false}
 for(let i=0;i<n;i++){const t0=performance.now();film.render(scene,camera);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);times.push(performance.now()-t0)}
 times.sort((a,b)=>a-b);return {median:+times[n>>1].toFixed(2),p10:+times[n/10|0].toFixed(2)}
}
window.airDebug=()=>{const g=air.streaks.geometry,p=g.attributes.position.array,c=camera.position,o=[];for(let i=0;i<5;i++)o.push([p[i*12]-c.x,p[i*12+1]-c.y,p[i*12+2]-c.z].map(v=>+v.toFixed(1)));
 const v=new T.Vector3(p[0],p[1],p[2]).project(camera);
 return {vis:air.streaks.visible,op:air.streaks.material.uniforms.opacity.value,inScene:!!air.streaks.parent,o,ndc:v.toArray(),layers:air.streaks.layers.mask}}
window.airSet=(press,dance,vis)=>{film.air.lens.value.set(press,dance);air.streaks.visible=air.scraps.visible=!!vis}
window.airCpu=(n)=>{const t0=performance.now();for(let i=0;i<n;i++)air.update(1/60,true,pilot,bird.root,{});return (performance.now()-t0)/n}
`
const code=readFileSync('src/main.js','utf8')+hooks
const js=(await build({stdin:{contents:code,resolveDir:resolve('src')},bundle:true,write:false,minify:true,target:'es2020'})).outputFiles[0].text
const pageName=http?'.air-shot.html':join(out,'_air.html')
writeFileSync(pageName,readFileSync('src/page.html','utf8').replace('/*house*/',()=>readFileSync('src/house.css','utf8')).replace('/*program*/',()=>js.replaceAll('</script','<\\/script')))

const srv=http?await startServer(process.cwd(),0):null
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal']})
const errors=[]
async function clip(p,name,steps,every=2){
 mkdirSync(join(out,name),{recursive:true})
 let f=0;const log=[]
 for(const [n,ks] of steps){
  for(let i=0;i<n;i+=every){
   const s=await p.evaluate(([k,ks])=>window.airStep(k,ks),[every,ks])
   await p.screenshot({path:join(out,name,String(f).padStart(4,'0')+'.jpg'),quality:85})
   log.push({f,...s});f++
  }
 }
 writeFileSync(join(out,name+'.json'),JSON.stringify(log))
 execFileSync('ffmpeg',['-y','-loglevel','error','-framerate','30','-i',join(out,name,'%04d.jpg'),'-c:v','libx264','-pix_fmt','yuv420p','-crf','20',join(out,name+'.mp4')])
 return log
}
try{
 const p=await browser.newPage({viewport:{width:1280,height:720}})
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,200))})
 await p.goto(http?srv.url+'/'+pageName:pathToFileURL(resolve(pageName)).href,{waitUntil:'commit',timeout:120000})
 await p.waitForSelector('canvas[data-ready]',{timeout:120000})
 await p.waitForTimeout(3000)
 await p.addStyleTag({content:'nav,#help,#atlas,#course,#lift,#hint,#where,#locator{display:none!important}'})
 await p.evaluate(()=>window.airFreeze());await p.waitForTimeout(200)
 if(which==='train'||which==='all'){
  const info=await p.evaluate(()=>window.airTrain(102.5));console.log('train setup',JSON.stringify(info))
  if(info){
   // cruise head-on past the express along its flank, then on through its wake
   if(process.env.AIRDBG){await p.evaluate(()=>window.airStep(150,[]));console.log(JSON.stringify(await p.evaluate(()=>window.airDebug())));await p.screenshot({path:join(out,"dbg.jpg")})}else{
   const log=await clip(p,'train',[[900,[]]])
   for(const s of log.filter((_,i)=>i%10===0))console.log(JSON.stringify(s))
  }}
 }
 if(which==='dive'||which==='all'||which==='both'){
  await p.evaluate(()=>window.airDive([-300,760,-700],-Math.PI/2))
  const log=await clip(p,'dive',[[40,[]],[560,['s']],[160,['w']],[160,[]]])
  for(const s of log.filter((_,i)=>i%10===0))console.log(JSON.stringify(s))
 }
 if(which==='bench'||which==='all'||which==='both'){
  await p.evaluate(()=>window.airDive([-60,560,-300],0))
  await p.evaluate(()=>window.airStep(200,['s']))
  const r={cpuActive:await p.evaluate(()=>window.airCpu(300)),off:[],full:[]}
  // interleaved rounds: the post pass and particles off, then fully on (dance and pressure at 1)
  for(let k=0;k<6;k++){
   await p.evaluate(()=>window.airSet(0,0,false));r.off.push((await p.evaluate(()=>window.airBench(40,true))).median)
   await p.evaluate(()=>window.airSet(1,1,true));r.full.push((await p.evaluate(()=>window.airBench(40,false))).median)
  }
  const med=v=>v.slice().sort((x,y)=>x-y)[v.length>>1];r.offMedian=med(r.off);r.fullMedian=med(r.full)
  console.log('bench',JSON.stringify(r))
 }
}finally{await browser.close();if(srv){await srv.close();try{unlinkSync(pageName)}catch{}}}
if(errors.length){console.error('page errors:',errors.slice(0,10))}
