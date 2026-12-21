// The Eye's hunt, measured (feat/eye-hunt). node tools/eye-hunt-probe.mjs [after build]
// Takes the strike bills, stands the courier at a few places in sight of the clock tower and logs,
// every 0.25 s: the beam's angle off the courier (deg, cone half-angle ~3.2), whether the eye has a
// clear line from its lens, the job's heat and the hunt state (vesperEye.hunt when present).
import {chromium} from 'playwright-core'
import {startServer} from '../serve.mjs'
const srv=await startServer(process.cwd(),0)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--use-angle=metal']})
const page=await browser.newPage({viewport:{width:1280,height:760}})
page.on('pageerror',e=>console.log('ERR',e.message))
await page.goto(srv.url+'/index.html?dev');await page.waitForSelector('canvas[data-ready]',{timeout:90000});await page.waitForTimeout(1500)
await page.evaluate(()=>localStorage.removeItem('vesper.courier'))
const put=(x,y,z,yaw=0)=>page.evaluate(([x,y,z,yaw])=>{const v=globalThis.__vesper;v.foot.enter(new v.T.Vector3(x,y,z),yaw)},[x,y,z,yaw])
await page.keyboard.press('f');await page.waitForTimeout(500)
const spots=process.argv[2]?JSON.parse(process.argv[2]):[
 ['terrace, facing the tower',[0,-1.64,4],Math.PI],
 ['drop, under the tower',[30,-325,-353],Math.PI],
 ['floor 150 m south of the tower',[30,-325,-215],Math.PI],
]
for(const [name,p,yaw] of spots){
 await page.evaluate(()=>{const c=globalThis.__vesper.courier;c.close?.();const s=c.state;s.job={id:'bills',stage:'carry',t:0,heat:0,read:false}})
 await put(...p,yaw);await page.waitForTimeout(200)
 console.log('\n##',name,await page.evaluate(()=>globalThis.__vesper.foot.feet.toArray().map(v=>+v.toFixed(1))))
 for(let i=0;i<40;i++){
  const r=await page.evaluate(()=>{
   const v=globalThis.__vesper,E=globalThis.vesperEye,f=v.foot.feet,C=[31,109,-366.8]
   const d=[Math.sin(E.yaw)*Math.cos(E.pitch),Math.sin(E.pitch),Math.cos(E.yaw)*Math.cos(E.pitch)]
   const q=[f.x-C[0],f.y+1-C[1],f.z-C[2]],l=Math.hypot(...q)
   const ang=Math.acos(Math.min(1,(q[0]*d[0]+q[1]*d[1]+q[2]*d[2])/l))*180/Math.PI
   const s=v.courier.state.job
   const want=[Math.atan2(q[0],q[2]),Math.atan2(q[1],Math.hypot(q[0],q[2]))]
   return {ang:+ang.toFixed(1),heat:s?+s.heat.toFixed(2):'—',lost:!s,want:want.map(x=>+x.toFixed(2)),aim:[E.yaw,E.pitch],hunt:E.hunt,card:!document.getElementById('jobcard').hidden,toast:document.getElementById('eyecap')?.textContent||''}
  })
  console.log((i*.25).toFixed(2),JSON.stringify(r))
  if(r.lost)break
  await page.waitForTimeout(250)
 }
}
await browser.close();process.exit(0)
