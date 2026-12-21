// Courier jobs in the browser (feat/courier). node test/courier.mjs (after node build.mjs)
// Board on the Terrace, strike bills caught by the Eye on the open terrace, the letter read (no tip),
// hot supper delivered fast (tip). Teleports the courier with the ?dev hook; frames to after/courier-*.jpg.
import {chromium} from 'playwright-core'
import {startServer} from '../serve.mjs'
import assert from 'node:assert/strict'
const srv=await startServer(process.cwd(),0)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-gpu','--use-angle=metal']})
const page=await browser.newPage({viewport:{width:1280,height:760}})
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
await page.goto(srv.url+'/index.html?dev');await page.waitForSelector('canvas[data-ready]',{timeout:90000});await page.waitForTimeout(1500)
await page.evaluate(()=>localStorage.removeItem('vesper.courier'))
const shot=n=>page.screenshot({path:'after/courier-'+n+'.jpg',quality:70})
const put=(x,y,z,yaw=0)=>page.evaluate(([x,y,z,yaw])=>{const v=globalThis.__vesper;v.foot.enter(new v.T.Vector3(x,y,z),yaw)},[x,y,z,yaw])
// A new target plays the reveal (camera rises and shows the pillar); any key skips it.
const skip=async()=>{assert.ok(await page.evaluate(()=>globalThis.__vesper.reveal.active),'no reveal for the new target');await page.keyboard.press('Shift');assert.ok(!await page.evaluate(()=>globalThis.__vesper.reveal.active),'a key did not skip the reveal')}
await page.keyboard.press('f');await page.waitForTimeout(500)
await put(-9,-1.64,1.5,Math.PI);await page.waitForTimeout(600)
assert.match(await page.locator('#jobprompt').textContent(),/courier board/);await shot('1-board-prompt')
await page.keyboard.press('e');await page.waitForTimeout(300);await shot('2-board')
await page.locator('#jobcard .board button[data-id="bills"]').click();await page.waitForTimeout(300);await page.waitForTimeout(150);await skip()
console.log('panel',await page.locator('#job').innerText())
await put(-85,-325,-155);await page.waitForTimeout(600);console.log('prompt',await page.locator('#jobprompt').textContent())
await page.keyboard.press('e');await page.waitForTimeout(300);await shot('3-pickup');await page.locator('#jobcard button').first().click();await page.waitForTimeout(150);await skip()
// stand in the open near the belfry and let the eye hunt
await put(0,-1.64,4);
// feat/eye-hunt: it searches, sees him, locks on and heats him; capture is no card and no pause but
// slow motion with a caption, until E puts it away
const stages=new Set()
for(let i=0;i<45&&await page.evaluate(()=>!!globalThis.__vesper.courier.state.job);i++){await page.waitForTimeout(1000);const h=await page.evaluate(()=>globalThis.vesperEye?.hunt);if(h)stages.add(h.state);console.log('t',i,(await page.locator('#job').innerText()).replace(/\n/g,' | '),JSON.stringify(h))}
await page.waitForTimeout(400);await shot('4-hunted')
for(const s of ['search','spotted','locked'])assert.ok(stages.has(s),'the hunt never showed '+s+': '+[...stages])
assert.match(await page.locator('#eyecaught').innerText(),/lost/,'the Eye did not catch the courier in the open')
assert.ok(await page.locator('#jobcard').isHidden(),'capture opened a blocking card')
assert.ok(await page.evaluate(()=>globalThis.vesperSlow()<.6),'capture did not slow the world')
await page.keyboard.press('e');await page.waitForTimeout(1500)
assert.ok(await page.locator('#eyecaught').isHidden(),'E did not put the caption away')
assert.ok(await page.evaluate(()=>globalThis.vesperSlow()>.97),'time did not come back to speed')
const run=async(id,read)=>{
 const j=await page.evaluate(id=>{const v=globalThis.__vesper;return null},id)
 await put(-9,-1.64,1.5);await page.waitForTimeout(300);await page.keyboard.press('e');await page.waitForTimeout(200)
 await page.locator(`#jobcard .board button[data-id="${id}"]`).click();await page.waitForTimeout(150);await skip()
 const pts={letter:[[-100,-325,-158],[208,214.62,-110]],supper:[[-44,-118,-185],[316,350.14,-93]]}[id]
 await put(...pts[0]);await page.waitForTimeout(400);await page.keyboard.press('e');await page.waitForTimeout(200)
 if(read){await page.locator('#jobcard button',{hasText:'Read it'}).click();await page.waitForTimeout(200);await shot('5-letter');await page.locator('#jobcard button').first().click();await page.waitForTimeout(150);await skip()}
 else{await page.locator('#jobcard button').first().click();await page.waitForTimeout(150);await skip()}
 await page.waitForTimeout(2500)
 await put(...pts[1]);await page.waitForTimeout(400);await page.keyboard.press('e');await page.waitForTimeout(300)
 await shot('6-'+id);console.log(id,(await page.locator('#jobcard').innerText()).replace(/\n+/g,' | '))
 await page.locator('#jobcard button').first().click()
}
await run('letter',true);await run('supper',false)
const save=JSON.parse(await page.evaluate(()=>localStorage.getItem('vesper.courier')));assert.equal(save.money,99);assert.deepEqual(save.done,{letter:1,supper:1});assert.equal(save.standing.floor,0)
// Jobs anywhere (J or tap the panel): take one far from the Terrace; the way-mark points at its pickup.
await put(316,350.14,-93);await page.waitForTimeout(400)
assert.ok(await page.locator('#waymark.board').isVisible(),'no mark toward the board without a job')
await page.keyboard.press('j');await page.waitForTimeout(200)
assert.match(await page.locator('#jobcard h2').textContent(),/Dispatch/)
await page.locator('#jobcard .board button[data-id="letter"]').click();await page.waitForTimeout(400);await page.waitForTimeout(150);await skip()
assert.equal(JSON.parse(await page.evaluate(()=>localStorage.getItem('vesper.courier'))).job.id,'letter')
assert.ok(await page.locator('#waymark.pickup').isVisible(),'the mark does not point at the pickup');await shot('7-dispatch-taken')
// Cancel before pickup: a confirm, then free; the job is back on the list.
await page.locator('#job').click();await page.waitForTimeout(200)
await page.locator('#jobcard button',{hasText:'Cancel job'}).click();await page.waitForTimeout(200)
assert.match(await page.locator('#jobcard').innerText(),/costs nothing/)
await page.locator('#jobcard button',{hasText:'Keep the job'}).click();await page.waitForTimeout(200)
assert.equal(JSON.parse(await page.evaluate(()=>localStorage.getItem('vesper.courier'))).job.id,'letter','keep the job lost it')
await page.keyboard.press('j');await page.waitForTimeout(200)
await page.locator('#jobcard button',{hasText:'Cancel job'}).click();await page.locator('#jobcard button',{hasText:'Cancel it'}).click();await page.waitForTimeout(300)
let sv=JSON.parse(await page.evaluate(()=>localStorage.getItem('vesper.courier')));assert.equal(sv.job,null);assert.equal(sv.standing.towers,0)
assert.ok(await page.locator('#waymark.board').isVisible(),'cancel left the old target marked')
// Cancel while carrying: a gentle cost, standing −1, said in the confirm.
await page.keyboard.press('j');await page.waitForTimeout(200);await page.locator('#jobcard .board button[data-id="supper"]').click();await page.waitForTimeout(150);await skip()
await put(-44,-118,-185);await page.waitForTimeout(400);await page.keyboard.press('e');await page.waitForTimeout(200);await page.locator('#jobcard button').first().click();await page.waitForTimeout(500);await page.waitForTimeout(150);await skip()
assert.ok(await page.locator('#waymark.drop').isVisible(),'the mark does not point at the drop')
await page.keyboard.press('j');await page.waitForTimeout(200);await page.locator('#jobcard button',{hasText:'Cancel job'}).click()
assert.match(await page.locator('#jobcard').innerText(),/−1/);await shot('8-cancel-confirm')
await page.locator('#jobcard button',{hasText:'Cancel it'}).click();await page.waitForTimeout(200)
sv=JSON.parse(await page.evaluate(()=>localStorage.getItem('vesper.courier')));assert.equal(sv.job,null);assert.equal(sv.standing.floor,-1);assert.equal(sv.money,99)
assert.deepEqual(errors,[]);console.log('courier ok')
await browser.close();process.exit(0)
