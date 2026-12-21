// Flight assist clips: short flights from the in-game chase camera, with the helps on and off.
//
//   node tools/assist-shot.mjs <out-dir> <shots.json> [--http]
//
// shots.json: [{name, from:[x,y,z], yaw, pitch?, assist? (1, 0; default 1), keys:[[frames,["a","shift"]]...],
//               every? (sim frames a picture, default 4), sheet? (pictures in the contact strip, default 8),
//               set? (inject {press,dance} into the lens, for a still look), calm? (reduced motion)}]
// Writes <name>.mp4 (30 fps at every=2, slower motion above that), <name>.jpg (the strip) and <name>.json.
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync,mkdirSync,unlinkSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {build} from 'esbuild'
import {resolve,join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {startServer} from '../serve.mjs'

const args=process.argv.slice(2),http=args.includes('--http'),[out,file]=args.filter(a=>!a.startsWith('--'))
if(!file){console.error('usage: node tools/assist-shot.mjs <out-dir> <shots.json> [--http]');process.exit(2)}
const shots=JSON.parse(readFileSync(file,'utf8'));mkdirSync(out,{recursive:true})
const hooks=`
let __on=false
window.freeze=()=>{if(!__on){__on=true;tick=()=>{}}}
window.begin=(s)=>{if(!flying)toggleFlight();if(paused)toggleFlight();auto=null;guide=null;idle=-1e9;soft=null
 pilot.assist=s.assist??1;const ok=pilot.launchFrom(s.from,s.yaw,s.pitch??0);auto=null;guide=null;return ok}
window.step=(n,ks,s)=>{keys.clear();for(const k of ks)keys.add(k)
 for(let i=0;i<n;i++){u.clock.value+=1/60;updateWind(u,u.clock.value);poseTrain(u,u.clock.value);fly(1/60);idle=-1e9;air.update(1/60,true,pilot,bird.root,{rain:0,calm:!!s.calm});if(!s.calm)air.view(camera)}
 if(s.set)film.air.lens.value.set(s.set.press,s.set.dance)
 heavens.position.copy(camera.position);film.render(scene,camera)
 const a=air.state(),h=pilot.assisting
 return {pos:pilot.position.toArray().map(v=>+v.toFixed(1)),v:+pilot.speed.toFixed(0),bank:+pilot.bank.toFixed(2),roll:+pilot.body.roll.toFixed(2),knife:+h.knife.toFixed(2),kind:h.kind,side:+h.v.length().toFixed(1),graze:!!bird.root.userData.graze,cling:pilot.clinging,drop:Math.round(a.drop),press:+a.press.toFixed(2),dance:+a.dance.toFixed(2)}}
`
const js=(await build({stdin:{contents:readFileSync('src/main.js','utf8')+hooks,resolveDir:resolve('src')},bundle:true,write:false,minify:true,target:'es2020'})).outputFiles[0].text
const page=http?'.assist-shot.html':join(out,'_assist.html')
writeFileSync(page,readFileSync('src/page.html','utf8').replace('/*house*/',()=>readFileSync('src/house.css','utf8')).replace('/*program*/',()=>js.replaceAll('</script','<\\/script')))
const srv=http?await startServer(process.cwd(),0):null
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--ignore-gpu-blocklist','--use-angle=metal']})
const errors=[]
try{
 const p=await browser.newPage({viewport:{width:960,height:540}})
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))})
 await p.goto(http?srv.url+'/'+page:pathToFileURL(resolve(page)).href,{waitUntil:'commit',timeout:120000})
 await p.waitForSelector('canvas[data-ready]',{timeout:120000});await p.waitForTimeout(2500)
 await p.addStyleTag({content:'nav,#help,#atlas,#course,#lift,#hint,#where,#locator{display:none!important}'})
 await p.evaluate(()=>window.freeze());await p.waitForTimeout(200)
 for(const s of shots){
  const dir=join(out,s.name),every=s.every??4,log=[];mkdirSync(dir,{recursive:true})
  if(!await p.evaluate(s=>window.begin(s),s)){console.log(s.name,'launch refused');continue}
  let f=0
  for(const [n,ks] of s.keys)for(let i=0;i<n;i+=every){
   const r=await p.evaluate(([k,ks,s])=>window.step(k,ks,s),[every,ks,s])
   if(f<(s.skip??0)){f++;continue}
   await p.screenshot({path:join(dir,String(log.length).padStart(4,'0')+'.jpg'),quality:86});log.push(r);f++
  }
  writeFileSync(join(out,s.name+'.json'),JSON.stringify(log))
  execFileSync('ffmpeg',['-y','-loglevel','error','-framerate',String(s.fps??20),'-i',join(dir,'%04d.jpg'),'-c:v','libx264','-pix_fmt','yuv420p','-crf','20',join(out,s.name+'.mp4')])
  const k=s.sheet??8,step=Math.max(1,Math.floor(log.length/k))
  execFileSync('ffmpeg',['-y','-loglevel','error','-i',join(dir,'%04d.jpg'),'-vf',`select='not(mod(n\\,${step}))',scale=480:-1,tile=4x${Math.ceil(k/4)}`,'-frames:v','1',join(out,s.name+'.jpg')])
  console.log(s.name,log.length,'pictures');log.filter((_,i)=>i%step===0).forEach(r=>console.log('  ',JSON.stringify(r)))
 }
}finally{await browser.close();if(srv){await srv.close();try{unlinkSync(page)}catch{}}}
if(errors.length)console.error('page errors:',errors.slice(0,8))
