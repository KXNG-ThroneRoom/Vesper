// The Eye's hunt in stills (feat/eye-hunt). node tools/eye-hunt-shot.mjs [after build]
// Takes the strike bills through the board and Pump Court, stands the courier on the Terrace facing
// the clock tower and frames each stage to after/hunt-*.jpg: search, spotted, locked, warning; then
// an escape into shade on the avenue deck (open spot A, covered spot B 6 m away); then the capture
// back on the Terrace: no pause, slow motion until the caption is put away. Logs the hunt state,
// heat, the world's time scale and how far the courier walks with W held, during and after.
import {chromium} from 'playwright-core'
import {startServer} from '../serve.mjs'
import {mkdirSync} from 'node:fs'
mkdirSync('after',{recursive:true})
const srv=await startServer(process.cwd(),0)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--use-angle=metal']})
const page=await browser.newPage({viewport:{width:1280,height:760}})
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
await page.goto(srv.url+'/index.html?dev');await page.waitForSelector('canvas[data-ready]',{timeout:90000});await page.waitForTimeout(1500)
await page.evaluate(()=>localStorage.removeItem('vesper.courier'))
const shot=n=>page.screenshot({path:'after/hunt-'+n+'.jpg',quality:72})
const put=(x,y,z,yaw=0)=>page.evaluate(([x,y,z,yaw])=>{const v=globalThis.__vesper;v.foot.enter(new v.T.Vector3(x,y,z),yaw)},[x,y,z,yaw])
const state=()=>page.evaluate(()=>{const v=globalThis.__vesper,j=v.courier.state.job,f=v.foot.feet,c=document.getElementById('eyecaught')
 return {hunt:globalThis.vesperEye?.hunt,heat:j?+j.heat.toFixed(2):null,job:j?.stage||null,hud:document.querySelector('#eyehunt .t')?.textContent,
  caption:!c.hidden&&c.classList.contains('on'),card:!document.getElementById('jobcard').hidden,
  feet:[f.x,f.y,f.z].map(x=>+x.toFixed(2)),scale:+(globalThis.vesperSlow?.()??1).toFixed(2)}})
// wait inside the page (every frame), so no stage is missed between polls
const until=(src,ms=40000)=>page.waitForFunction(src,null,{timeout:ms,polling:'raf'}).then(()=>true,()=>false)
const H='globalThis.vesperEye?.hunt',J='globalThis.__vesper.courier.state.job'
await page.keyboard.press('f');await page.waitForTimeout(500)
await put(-9,-1.64,1.5,Math.PI);await page.waitForTimeout(600)
await page.keyboard.press('e');await page.waitForTimeout(300)
await page.locator('#jobcard .board button[data-id="bills"]').click();await page.waitForTimeout(300)
await put(-85,-325,-155);await page.waitForTimeout(600)
await page.keyboard.press('e');await page.waitForTimeout(300);await page.locator('#jobcard button').first().click()
// the Terrace, facing the tower (yaw 0 looks down -z)
const terrace=[0,-1.64,4],A=[-60,-32,-151],B=[-54,-32,-151]
await put(...terrace,0);await page.waitForTimeout(400)
console.log('1 search',JSON.stringify(await state()));await shot('1-search')
await until(`${H}?.state==='spotted'`);await page.waitForTimeout(300);console.log('2 spotted',JSON.stringify(await state()));await shot('2-spotted')
await until(`${H}?.state==='locked'&&${J}?.heat>.2`);console.log('3 locked',JSON.stringify(await state()));await shot('3-locked')
await until(`${J}?.heat>.72`);console.log('4 warning',JSON.stringify(await state()));await shot('4-warning')
// escape: open ground on the avenue deck, then 6 m into the shade
await put(...A,0);await until(`${H}?.state==='locked'`,8000);await page.waitForTimeout(600);console.log('5a open',JSON.stringify(await state()));await shot('5a-open')
await put(...B,0);await page.waitForTimeout(1200);console.log('5b shade',JSON.stringify(await state()));await shot('5b-shade')
await until(`${H}?.state==='search'`,10000);await page.waitForTimeout(1500);console.log('6 lost him',JSON.stringify(await state()));await shot('6-lost')
// back into the open on the Terrace and let it take him
await put(...terrace,0)
await until(`!${J}`,60000);await page.waitForTimeout(250);const c0=await state();console.log('7 caught',JSON.stringify(c0));await shot('7-caught')
// play goes on in slow motion: walk with W held
await page.keyboard.down('w');await page.waitForTimeout(1500);const a=await state();await shot('8-slowmo-walking');await page.waitForTimeout(1000);const b=await state();await page.keyboard.up('w')
console.log('8 slow-mo: scale',a.scale,'walked',+Math.hypot(b.feet[0]-a.feet[0],b.feet[2]-a.feet[2]).toFixed(2),'m in 1 s; caption',a.caption,'card',a.card)
await page.keyboard.press('e');await page.waitForTimeout(1500)
await page.keyboard.down('s');await page.waitForTimeout(300);const c=await state();await page.waitForTimeout(1000);const d=await state();await page.keyboard.up('s')
console.log('9 dismissed: scale',d.scale,'walked',+Math.hypot(d.feet[0]-c.feet[0],d.feet[2]-c.feet[2]).toFixed(2),'m in 1 s; caption',d.caption);await shot('9-after')
await page.waitForTimeout(4000);console.log('10 released',JSON.stringify(await state()));await shot('10-released')
console.log('errors',JSON.stringify(errors))
await browser.close();process.exit(errors.length?1:0)
