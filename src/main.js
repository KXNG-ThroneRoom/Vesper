import {createCourse} from './course.js'
import {architecture} from './architecture.js'
import {district,rail} from './district.js'
import {nightFlight} from './night-flight.js'
import {createPilot,CLING} from './pilot.js' // r5-flight
import {autoFly} from './auto-fly.js'
import {createGlider} from './glider.js'
import {createCourierBody} from './courier-body.js' // feat/courier-body: the skinned courier on foot
import {steam} from './steam.js'
import {bakeMoon} from './lighting.js'
import {weather,setWeather,weatherMode,weatherStep,rainLevel} from './weather.js' // r7-polish: the Rain switch; snow mode
import * as T from 'three'
import {assemble} from './batch.js'
import {sky,brush} from './paint.js'
import {startPigment,loadPigment} from './pigment.js'
import {lens} from './lens.js'
import {train} from './viaduct.js'
import {paving} from './terrace.js'
import {createScore} from './score.js'
import {blimpPosition} from './blimp.js'
import {createQuality} from './quality.js'
import {updateWind} from './wind.js'
import {stops} from './stops.js'
import {createAtlas,mergePlaces,guidance,short} from './atlas.js'
import {AREAS,area as walkArea,clearForGlider} from './walk.js'
import {createBump} from './bump.js' // feat/bump
import {createSnap} from './snap.js' // feat/snap
import {createFoot,groundBelow,HIP,findLaunch,AIR,RUNOUT} from './foot.js'
import {createReveal,createLocator} from './wayfinding.js'
import {initHunt,huntKey} from './eye-hunt.js' // feat/eye-hunt: the hunt's feedback; capture in slow motion
import {slowmo} from './slowmo.js'
import {createAir} from './air.js' // air.js: train wake and dive pressure
import {createCourier,JOBS} from './courier.js' // feat/courier: the delivery jobs // feat/courier: third-person on foot, land and take off anywhere
import {initAssets} from './assets.js'
import {wake} from './smoke.js' // r5-smoke: the glider's wake in the smoke
import {busLink,busSpotUniforms} from './bus.js' // r6-eye
import {eyeWatch,eyeGentle} from './eye.js' // r6-eye; r7-polish: eyeGentle
import {startLightBake} from './light-bake.js' // r6-light: progressive occluded lamp light
import {articulate,poseTrain,trainState,trainNear} from './railway.js' // r7-train: the express on the District Loop
import {createReflection} from './reflection.js' // the city captured once, for glass, bronze and wet stone
import {wantReversed,settleDepth,reverseCamera} from './reverse-z.js' // far panels: depth precision at range
import {createGrapple,GRAPPLE} from './grapple.js' // grapple: H on foot reels straight up into a glide

const $=id=>document.getElementById(id),canvas=$('view')
function error(text){$('problem').hidden=false;$('problem').textContent=text}
const {speed:expressSpeed,run:routeLength}=rail
const u={beat:()=>{try{return original?.beat?.()??null}catch{return null}},railFromWorld:{value:new T.Matrix4()},pigment:{value:startPigment()},hotelOrigin:{value:new T.Vector3(...district.hotel)},shadowMatrix:{value:new T.Matrix4()},shadowMapStatic:{value:null},texel:{value:0},
 moon:{value:new T.Vector3(-.75,1,.42).normalize()},sightline:{value:0},nose:{value:39},clock:{value:0},wind:{value:new T.Vector3(.92,-.38,.6)},paper:{value:brush()}}
let renderer
try{renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance',reversedDepthBuffer:wantReversed()})}
catch(e){error('This view needs WebGL 2. Try opening Vesper.html in Chrome or Safari with hardware acceleration enabled.');throw e}
settleDepth(renderer)
initAssets(renderer)
loadPigment(u.pigment) // Lane 2: over HTTP, swap the 1×1 stand-in for the pre-baked KTX2 sheet
const scene=new T.Scene(),camera=new T.PerspectiveCamera(59,1,.24,4600);reverseCamera(renderer,camera)
camera.rotation.order='YXZ'
const film=lens(renderer)
// QA r3 (compat 2/5): iOS drops the WebGL context of a backgrounded tab under memory pressure.
// Allow restoration (three.js rebuilds its state and re-uploads textures from their data);
// the baked moon shadow lives only on the GPU, so bake it again.
canvas.addEventListener('webglcontextlost',e=>e.preventDefault())
canvas.addEventListener('webglcontextrestored',()=>{try{bakeMoon(scene,renderer,u)}catch{}film.temporal.reset();mirrors?.restart();dirty=true})
let mirrors=null
const heavens=sky(u);scene.add(heavens);heavens.traverse(o=>{o.userData.still=true}) // temporal.js: it rides with the eye, but the sky it shows stays put
const {world,south,track,light,refine}=architecture(scene,u,()=>bakeMoon(scene,renderer,u),{defer:true}) // r6-light: light = lamps + solids for the bake
const still=[...scene.children] // reflection.js: the city before the glider, train and weather join it
u.railFromWorld.value.copy(track.matrixWorld).invert()
world.southSolid.follow=south // r8: the south skyline collides only while it is drawn (hidden on the Terrace, shown in flight and on foot)
const bird=createGlider(u) // r6-glider: lamp light volumes, clock and wind for the glider
bird.root.visible=false
scene.add(bird.root)
const walker=createCourierBody({uniforms:bird.light});walker.root.visible=false;scene.add(walker.root) // feat/courier-body: the body on foot, lit by the glider's lamp light
const express=assemble(train,u,"ENGINE");scene.add(express);articulate(express,u) // r7-train: the cars bend round the loop; their matrices are uniforms
{const before=scene.onBeforeRender;scene.onBeforeRender=function(...a){poseTrain(u,u.clock.value);before?.apply(this,a)}} // r7-train: every render (live or posed) places the train from the clock
steam(express,u,expressSpeed)
weather(scene,u,renderer,[express,bird.root],[south]) // r6-rain: bakes the rain map; the train and glider move, so they are left out; the south city is shown for the bake
const reflect=paving(scene,renderer,u)
// temporal.js: what moves, and the body the camera follows. ?taa=off keeps the single-frame image.
if(/[?&]taa=off\b/.test(location.search))film.temporal.enabled=false
film.temporal.watch(scene,[bird.root,walker.root,express])
film.temporal.hero=()=>bird.root.visible?{root:bird.root,radius:7}:walker.root.visible?{root:walker.root,radius:2.6}:null
busLink(scene);eyeWatch(bird.root,()=>flying) // r6-eye: every bus() material reads the searchlight; the eye keeps its beam off the glider
eyeGentle(bird.root) // r7-polish: the searchlight is only a soft wash on the glider
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let dirty=true
// Drawing-buffer size and MSAA come from the adaptive quality ladder (src/quality.js).
const quality=createQuality({coarse:matchMedia('(pointer:coarse)').matches})
function applySize(){
 const w=innerWidth,h=innerHeight,s=quality.size(w,h,devicePixelRatio||1)
 renderer.setSize(s.width,s.height,false)
 film.resize(canvas.width,canvas.height,film.temporal.enabled?0:s.samples) // temporal.js replaces MSAA
 camera.aspect=w/h;dirty=true
 canvas.dataset.quality=s.level+' '+s.density.toFixed(2)+(film.temporal.enabled?' temporal':s.samples?' msaa':'')
}
function resize(){applySize();quality.pause(performance.now(),1000)}
resize();addEventListener('resize',resize)
// QA r3 (compat 1/5): iOS Safari can report the old innerWidth/innerHeight on the resize that
// follows a rotation; measure again once the rotation has settled.
addEventListener('orientationchange',()=>setTimeout(resize,300))
// Start-up warm-up. Programs compile lazily on first sight, and the glider and the south
// skyline stay hidden until takeoff, so a cold first flight used to stall on compilation,
// GPU pipeline creation and geometry upload. After the first frame, one top-level group at
// a time (glider and south first) is compiled, in parallel where KHR_parallel_shader_compile
// exists, then drawn alone and unculled into a tiny target configured like the frame buffer.
const warmTarget=new T.WebGLRenderTarget(8,8,{samples:film.frame.samples,depthTexture:new T.DepthTexture(8,8,film.frame.depthTexture.type)})
const parallel=renderer.extensions.has('KHR_parallel_shader_compile')
let warmQueue=null,warmItem=null,warmReady=false,warmSince=0
function warmStep(now){
 if(!warmQueue)return
 // Once in flight both groups are already visible and draw in the normal pass.
 if(flying){warmQueue=null;warmItem=null;warmTarget.dispose();canvas.dataset.warm='yes';quality.pause(now,350);return}
 if(!warmItem){
  warmItem=warmQueue.shift()
  if(!warmItem){warmQueue=null;warmTarget.dispose();canvas.dataset.warm='yes';quality.pause(now,800);return}
  warmReady=false;warmSince=now
  renderer.setRenderTarget(warmTarget)
  if(parallel){
   const pending=warmItem
   renderer.compileAsync(pending,camera,scene).then(()=>{if(pending===warmItem)warmReady=true})
  }
  else{renderer.compile(warmItem,camera,scene);warmReady=true}
  renderer.setRenderTarget(null)
  return
 }
 if(!warmReady&&now-warmSince<2500)return
 const shown=scene.children.map(c=>c.visible),culled=[]
 scene.children.forEach(c=>{c.visible=c===warmItem})
 warmItem.traverse(o=>{if(o.frustumCulled){culled.push(o);o.frustumCulled=false}})
 renderer.setRenderTarget(warmTarget);renderer.render(scene,camera);renderer.setRenderTarget(null)
 culled.forEach(o=>{o.frustumCulled=true})
 scene.children.forEach((c,i)=>{c.visible=shown[i]})
 warmItem=null
}
const clamp=T.MathUtils.clamp
const help=$('help'), glide=$('glide'),keys=new Set(),liftPad=$('lift')
if(matchMedia('(pointer:coarse)').matches)help.textContent='Auto fly to explore  ·  Night flight for a tour with music  ·  Walk to stroll  ·  Map to find your way'
const terraceHint=help.textContent
const pilot=createPilot(camera,bird.root,world)
{const a=/[?&]assist=([\w.]+)/.exec(location.search)?.[1];if(a)pilot.assist=a==='off'?0:Math.max(0,Math.min(1.5,+a||0))} // flight feel: ?assist=off (or 0.5) for comparison
const air=createAir(scene,u,{film});pilot.air=air.out.push // air.js hook
let atlas=null
const coursePath=createCourse(world)
let guide=null,auto=null
let flying=false,paused=false,airTime=0
// ROUND 3 (lead): hands-off glides drift out of the district, so Auto fly takes over after a quiet spell
// (6 s before the first touch of a flight, 20 s after). Any steering hands control straight back.
let idle=0,steered=false
let lift=0,slow=false // r5-flight: slow = the touch air-brake button is held
function clearInput(){keys.clear();drag=null;lift=0;slow=false;padF=padT=0;look.dx=look.dy=0} // r5-flight
const flightHelp=()=>coarse()?'Drag to steer  ·  Down to dive, up to pull out  ·  ▲ ▼ rise and sink  ·  Hold Slow to brake': // r5-flight
 'A / D turn  ·  S dive, W pull out  ·  Hold / precise  ·  U or ↓↓ U-turn  ·  E rise  ·  Q sink  ·  Shift boost  ·  C brake  ·  Space pause  ·  F walk  ·  L map' // r5-flight
// r5-flight: on a wall, the next direction pushes off.
const wallHelp=()=>coarse()?'On the wall  ·  Drag left or right to push off along it  ·  Down to kick back  ·  Up to spring away':
 'On the wall  ·  A / D push off left or right  ·  S kick back  ·  W spring up  ·  E / Q climb  ·  Shift for more'
let onWall=false // r5-flight
// flight tune: U, or a quick double tap of ↓ / S, flies a 180° U-turn (src/pilot.js UTURN). The pilot
// checks the room first; if there is none it says so and flight carries on as it was.
let downTap=0
function turnAbout(){
 if(!flying||paused||pilot.clinging)return
 if(auto){coursePath.stop();auto=null;markAuto()}
 guide=null;idle=0;steered=true
 if(pilot.uturn())toggleHelp()
 else{help.textContent='No room to turn about here  ·  climb or slow a little, then try again';help.classList.remove('hide');reveal()}
}
// On foot (src/foot.js, feat/courier): third person, anywhere the city has ground. Land from a glide
// (F, or skim slow over flat ground), walk, and leap or step off an edge back into the air.
const foot=createFoot(world);for(const a of AREAS)if(a.terrace)foot.fence(a.box,[a.start[1]-1,a.start[1]+3]) // the balustrade has no collision
const bump=createBump(scene,()=>u.clock.value);foot.obstacles(bump.resolve) // feat/bump: people, carts, horses and fires on the floor push the courier aside
const snap=createSnap(scene,world) // feat/snap: run or fly into a washing line and it breaks
const walkButton=$('walk'),stroll=$('stroll'),chooser=$('walkto'),veil=$('veil')
let walking=false,padF=0,padT=0,chooserResume=false,soft=null,leap=false,autoGlide=true
const look={dx:0,dy:0}
initHunt(scene,world)
const revealCam=createReveal(camera,world) // a new target: the camera rises and shows it (src/wayfinding.js)
function endReveal(){revealCam.skip();soften();last=performance.now();dirty=true}
let cardResume=false // a card opened mid-glide pauses it, and closing the card glides on
const courier=createCourier(scene,{world,camera,onReveal(p){if(reduced.matches||atlas?.isOpen()||(!flying&&!walking))return;clearInput();soft=null;revealCam.start(p);dirty=true},onCard(open){clearInput()
 if(open){if(flying&&!paused){cardResume=true;toggleFlight()}}else if(cardResume){cardResume=false;if(flying&&paused)toggleFlight()}
 dirty=true}})
const camDir=new T.Vector3()
const walkHelp=()=>coarse()?'On foot  ·  Drag to look  ·  Hold the arrows to walk  ·  Glide to take off':
 'On foot  ·  W A S D walk  ·  Shift run  ·  Drag or arrows to look  ·  Space leap into a glide  ·  H grapple up'
const LAND_REACH=30
// Blend the camera from wherever it is now into the next pose over ~0.9 s (short moves only).
// feat/courier-model: the start pose rides with the courier (an offset from him, not a fixed point,
// so a take-off does not leave the camera behind) and the lens blends too (no FOV pop).
// The offset is taken on the first blended frame, after the hand-over: the glider can open a few
// metres from where the walker stood (the Glide button lifts it 4.5-12 m), and an offset taken
// before that would carry the camera across the gap in one frame.
const subject=()=>walking?foot.feet.clone().setY(foot.feet.y+HIP):flying?bird.root.position.clone():null
// A take-off (carry) also keeps the camera's own speed going at the start: the glider leaves at
// ~20 m/s where the walker was at ~5, and riding the glider from the first frame was a small lurch.
// The start point coasts on the camera's last velocity and hands over to the glider as the blend runs.
function soften(carry=false){soft=reduced.matches?null:{from:camera.position.clone(),p:null,q:camera.quaternion.clone(),fov:camera.fov,t:0,
 v:carry&&camVel.lengthSq()<60*60?camVel.clone():null}}
const softQ=new T.Quaternion(),softV0=new T.Vector3(),camVel=new T.Vector3(),camLast=new T.Vector3()
// Longer moves fade through the night instead of sweeping the camera through walls.
function veiled(go){
 if(reduced.matches){go();return}
 veil.classList.add('on')
 setTimeout(()=>{go();dirty=true;setTimeout(()=>veil.classList.remove('on'),80)},400)
}
function onFoot(){
 if(auto){coursePath.stop();auto=null}
 guide=null
 flying=paused=false;bird.root.visible=false;walker.root.visible=true;south.visible=true;liftPad.hidden=true
 clearInput();camera.zoom=1;zoom=1;bearing=yaw=0
 walking=true;leap=false;foot.wish=false
 if(grappling){grappling=null;grapple.cancel()}
 walkButton.setAttribute('aria-pressed','true');glide.textContent='Glide';markAuto()
 stroll.hidden=!coarse()
 help.textContent=walkHelp();help.classList.remove('hide');reveal()
 last=performance.now();dirty=true
}
// Walk at one of the authored street spots (Places menu, the terrace).
function beginWalk(spot,pose={}){
 hideChooser()
 const far=camera.position.distanceTo(new T.Vector3(...spot.start))>45
 const go=()=>{foot.enter(new T.Vector3(...spot.start),pose.yaw??spot.yaw);autoGlide=true;onFoot()}
 if(far)veiled(go);else{soften();go()}
}
// Come down out of a glide onto the ground below, carrying a little of the speed.
function landHere(){
 const p=bird.root.position,g=groundBelow(world,p,LAND_REACH)
 if(!g)return false
 // flight tune: carry the glide's horizontal speed (capped) and its sink into the drop and run-out
 const hs=Math.min(pilot.speed*Math.cos(pilot.pitch),RUNOUT.MAX),vs=Math.max(-AIR.CAPE,Math.min(0,pilot.speed*Math.sin(pilot.pitch)))
 const v=new T.Vector3(-Math.sin(pilot.yaw)*hs,vs,-Math.cos(pilot.yaw)*hs)
 const camYaw=Math.atan2(camera.position.x-p.x,camera.position.z-p.z)
 soften()
 foot.enter(new T.Vector3(p.x,p.y-HIP,p.z),pilot.yaw,{air:g.d>HIP+.6,v,camYaw});walker.fromGlide()
 autoGlide=false // a chosen landing never reopens the cape by itself
 onFoot()
 return true
}
function endWalk(){
 if(!walking)return
 walking=false;stroll.hidden=true;walkButton.setAttribute('aria-pressed','false');clearInput()
 if(grappling){grappling=null;grapple.cancel()}
 delete canvas.dataset.walk
}
// Open the cape where the courier stands (or falls): hand over to the pilot.
// grapple: optional launch point, pitch and heading; carry=false blends the camera riding with the
// glider instead of coasting on its own speed (at the top of a grapple that speed is straight up
// at ~28 m/s, which carried the camera above him and left him out of frame for ~0.4 s).
function glideFromFoot(atIn,pitchIn,yawIn,carry=true){
 const f=foot.feet,at=atIn||foot.glideAt||[f.x,f.y+HIP,f.z],gy=yawIn??foot.yaw
 let ok=false
 const was=soft;soften(carry) // feat/courier-model: before launchFrom, which moves the camera at once
 // falling: tip a little nose-down; findLaunch cleared the runway at +.12, so fall back to that
 try{ok=!!pilot.launchFrom(at,gy,pitchIn??(foot.state==='air'&&foot.vel.y<0?-.15:.12))||!!pilot.launchFrom(at,gy,.12)}catch{ok=false}
 if(!ok){soft=was;return false}
 foot.wish=false;endWalk()
 flying=true;paused=false;airTime=0;idle=0;steered=true
 south.visible=bird.root.visible=true;walker.root.visible=false
 clearInput();help.textContent=flightHelp();help.classList.remove('hide')
 liftPad.hidden=false;glide.textContent='Pause';markAuto();reveal()
 last=performance.now();dirty=true
 return true
}
// Walk button / F. In the air: land on the ground below if it is near, else offer the streets.
// On foot: leap into a glide. At a view: walk there.
function walkToggle(){
 if(walking){leap=true;return}
 if(atlas.isOpen())return
 if(flying&&!paused&&!guide&&!auto){
   if(landHere())return
   help.textContent='Too high to land  ·  sink with Q to within '+LAND_REACH+' m of a roof or street';help.classList.remove('hide');reveal()
   return
 }
 if(flying){if(landHere())return}
 const spot=!flying&&floorView===1?walkArea('quarter'):!flying&&floorView===3?walkArea('terrace'):null
 if(spot){beginWalk(spot,spot.place===3?{yaw:camera.rotation.y}:{});return}
 chooserResume=flying&&!paused
 if(chooserResume)toggleFlight()
 showChooser()
}
function showChooser(){
 chooser.querySelectorAll('button').forEach(b=>b.remove())
 for(const a of AREAS){
   const b=document.createElement('button');b.textContent=a.name;b.onclick=()=>beginWalk(a);chooser.append(b)
 }
 const x=document.createElement('button');x.textContent=flying?'Keep flying':'Cancel';x.onclick=()=>{hideChooser();if(chooserResume&&flying&&paused)toggleFlight()};chooser.append(x)
 chooser.hidden=false;chooser.querySelector('button').focus()
}
function hideChooser(){if(chooser.hidden)return;chooser.hidden=true;chooserResume=false}
walkButton.onclick=walkToggle
for(const [id,f,t] of [['ahead',1,0],['back',-1,0],['left',0,1],['right',0,-1]]){
 const b=$(id)
 b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);if(f)padF=f;if(t)padT=t}
 b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>{if(f&&padF===f)padF=0;if(t&&padT===t)padT=0}
 b.oncontextmenu=e=>e.preventDefault()
}
const clearAt=(p,y,turns)=>findLaunch(world,p,y,.12,turns)
// Grapple (H, on foot only): the hook goes straight up, the courier is reeled up and opens into a
// glide at the top (src/grapple.js). In the air the key only says where it works.
const grapple=createGrapple(scene),handAt=new T.Vector3()
let grappling=null // {y0, plan} while the hook flies and reels
const handPos=()=>{walker.root.updateMatrixWorld(true);return walker.bones?.handR?walker.bones.handR.getWorldPosition(handAt):handAt.copy(foot.feet).setY(foot.feet.y+1.9)}
function grappleUp(){
 const note=t=>{help.textContent=t;help.classList.remove('hide');reveal()}
 if(!walking){if(flying&&!paused)note('The grapple works on foot  ·  land with F, then H to go straight up');return}
 if(grappling)return
 if(foot.state!=='ground'){note('Grapple from the ground');return}
 const plan=grapple.plan(world,foot.feet,foot.yaw)
 if(!plan.rise){note(plan.reason==='headroom'?'No headroom to grapple here':'No room up there to open the cape  ·  try a more open spot');return}
 clearInput()
 grappling={y0:foot.feet.y,plan}
 grapple.start(plan,handPos())
}
function grappleStep(dt){
 const g=grapple.update(dt,handPos())
 const f=foot.feet
 f.y=grappling.y0+(g?g.rise:0)
 if(g&&g.done){
   const plan=grappling.plan;grappling=null
   if(!glideFromFoot(plan.launch,GRAPPLE.PITCH,plan.launch.yaw,false))foot.enter(f.clone(),foot.yaw,{air:true,v:new T.Vector3(0,6,0),camYaw:foot.camYaw,camPitch:foot.camPitch})
   if(!walking)return
 }
 foot.pose(camera,dt);if(g)camera.rotateX(g.tilt)
 bird.root.position.set(f.x,f.y+HIP,f.z);bird.root.rotation.set(0,foot.yaw,0,'YXZ')
 bird.stand(u.clock.value,{speed:0,phase:foot.phase,air:g&&g.rise>.3?1:0,landed:0})
 walker.root.position.set(f.x,f.y,f.z);walker.root.rotation.set(0,foot.yaw,0)
 walker.update(dt,{speed:0,phase:foot.phase,air:g&&g.rise>.3?1:0,vy:-1,landed:0,open:0,t:u.clock.value,hang:g?g.hang:0})
 canvas.dataset.walk='grapple '+[f.x,f.y,f.z].map(v=>v.toFixed(2)).join(',')+' '+foot.yaw.toFixed(2)
 dirty=true
}
function stroll1(dt){
 if(grappling){grappleStep(dt);return}
 const held=k=>Number(keys.has(k))
 const wantLeap=leap;leap=false
 const ev=foot.update(dt,{forward:held('w')-held('s')+padF,side:held('d')-held('a'),run:keys.has('shift'),
   turn:held('arrowleft')-held('arrowright')+padT,tilt:held('arrowup')-held('arrowdown'),look,
   jump:wantLeap,glide:(wantLeap||foot.wish)&&foot.state==='air'&&foot.vel.y<2.5},(p,y,t)=>(autoGlide||foot.wish)&&clearAt(p,y,t))
 if(wantLeap)foot.wish=true
 if(ev==='landed'){if(foot.wish&&!coarse()){help.textContent='No room to open the cape here  ·  find open air and leap again';help.classList.remove('hide');reveal()}autoGlide=true;foot.wish=false}
 if(ev==='glide'&&glideFromFoot())return
 foot.pose(camera,dt)
 const f=foot.feet
 bird.root.position.set(f.x,f.y+HIP,f.z);bird.root.rotation.set(0,foot.yaw,0,'YXZ')
 bird.stand(u.clock.value,{speed:foot.speed,phase:foot.phase,air:foot.state==='air'?Math.min(1,foot.airT*3):0,landed:foot.landed})
 walker.root.position.set(f.x,f.y,f.z);walker.root.rotation.set(0,foot.yaw,0)
 walker.update(dt,{speed:foot.speed,phase:foot.phase,air:foot.state==='air'?1:0,vy:foot.vel.y,landed:foot.landed,open:foot.wish&&foot.state==='air'?1:0,t:u.clock.value})
 canvas.dataset.walk=foot.state+' '+[f.x,f.y,f.z].map(v=>v.toFixed(2)).join(',')+' '+foot.yaw.toFixed(2)
 dirty=true
}
// Glide button / Auto fly while on foot: open the cape here, or fall back to the Terrace launch.
let walkNote=''
function takeoffFromWalk(){
 const f=foot.feet
 let ok=false
 soften(true) // feat/courier-model: before launchFrom moves the camera
 for(const rise of[4.5,8,12,18,24,30])for(const k of[0,1,-1,2,-2,3,-3,6]){
   const y=foot.yaw+k*Math.PI/6,at=[f.x,f.y+HIP+rise,f.z]
   const q=!ok&&clearAt(at,y);if(q){try{ok=!!pilot.launchFrom(q,y,0)}catch{}}
 }
 endWalk()
 walkNote=ok?'':'No room to open the cape here  ·  gliding from the Terrace  ·  '
 return ok
}
const coarse=()=>matchMedia('(pointer:coarse)').matches
const autoButton=$('auto')
function markAuto(){
 autoButton.setAttribute('aria-pressed',auto?'true':'false')
 if(auto&&flying&&!paused)help.textContent=coarse()?'Auto fly  ·  Drag to take over  ·  Pause to linger':'Auto fly  ·  Steer to take over  ·  Space pause  ·  T stop'
}
// Auto fly: from the terrace it launches, mid-glide or mid-night-flight it takes the
// current pose as is. It never starts the music. Pressing it again hands back the glide.
function autoRide(){
 if(auto){auto=null;coursePath.stop();markAuto();toggleHelp();return}
 const fresh=!flying&&!walking
 guide=null
 if(!flying)toggleFlight()
 else if(paused)toggleFlight()
 if(atlas.target()){
   if(!coursePath.start(bird.root.position,pilot)){
     help.textContent='No clear approach here. Steer into open air and try Auto fly again.'
     help.classList.remove('hide');reveal();return
   }
   auto=coursePath
 }else auto=autoFly(world,{fresh})
 markAuto();help.classList.remove('hide');reveal()
}
function toggleHelp(){
 if(!flying)return
 help.textContent=paused?'Space to resume  ·  R to return':flightHelp()
 help.classList.remove('hide')
}
autoButton.onclick=autoRide
function toggleFlight(){
 if(paused&&coursePath.arrived)atlas.clear()
 hideChooser()
 if(!flying){
   const fromStreet=walking&&takeoffFromWalk()
   flying=true;paused=false;airTime=0;idle=0;steered=false
   south.visible=bird.root.visible=true;walker.root.visible=false
   if(!fromStreet)pilot.launch()
 }else paused=!paused
 clearInput()
 help.textContent=paused?'Space to resume  ·  R to return  ·  F walk':walkNote+flightHelp()
 walkNote=''
 liftPad.hidden=!flying||paused
 glide.textContent=paused?'Resume':'Pause'
 if(guide&&!paused)help.textContent='Night flight  ·  Steer to take over  ·  Pause to linger'
 markAuto()
 help.classList.remove('hide')
 last=performance.now();dirty=true;reveal()
}
glide.onclick=toggleFlight
function nightRide(){
 reset()
 guide=nightFlight()
 toggleFlight()
 if(!playing)start()
 reveal()
}
$('ride').onclick=nightRide
function fly(dt){
 grapple.update(dt,bird.root.position) // grapple: the line whips back in after the launch
 const x=drag?clamp((drag.dx||0)/Math.min(130,innerWidth*.22),-1,1):0
 const y=drag?clamp(-(drag.dy||0)/Math.min(110,innerHeight*.2),-1,1):0
 const held=(a,b)=>Number(keys.has(a)||keys.has(b))
 if(!paused){
   airTime+=dt
   const input={
    turn:x+held('d','arrowright')-held('a','arrowleft'),
    climb:y+held('w','arrowup')-held('s','arrowdown'),
    boost:keys.has('shift'),precise:keys.has('/'), // flight tune: hold / for precision flying (pilot.js PRECISE)
    brake:keys.has('b')||keys.has('c')||slow, // r5-flight: C (and B) air brake, touch Slow
    // Signed vertical: +1 rise (E or ▲ held), -1 sink (Q or ▼ held). Pilot owns the response.
    vertical:clamp(held('e','e')-held('q','q')+lift,-1,1)
   }
   const steering=Math.abs(input.turn)+Math.abs(input.climb)+Math.abs(input.vertical)>.025||input.brake||input.boost||input.precise
   if(steering){idle=0;steered=true}else idle+=dt
   // r5-flight: a long grace while he clings to a wall
   if(!guide&&!auto&&idle>(pilot.clinging?CLING.GRACE:steered?20:6)){idle=0;auto=autoFly(world,{fresh:false});markAuto();help.classList.remove('hide');reveal()}
   if(guide&&steering){guide=null;toggleHelp()}
   if(auto&&steering){coursePath.stop();auto=null;markAuto();toggleHelp()}
   if(guide&&!pilot.follow(dt,guide(dt)))guide=null
   if(auto===coursePath){
     const ok=pilot.follow(dt,coursePath.advance(dt))
     if(!ok||coursePath.arrived){
       coursePath.stop();auto=null;markAuto()
       if(ok)toggleFlight()
       else toggleHelp()
     }
   }else if(auto)pilot.update(dt,auto.steer(dt,bird.root.position,pilot.yaw,pilot.pitch))
   else if(!guide)pilot.update(dt,input)
   else{
     // Glance into the lit rooms of the Oriole and down to the old stalls.
     const {x,y,z}=bird.root.position
     const supper=Math.exp(-((x-171)**2+(z+327)**2+(y-105)**2)/1100)
     const street=Math.exp(-((x+83)**2+(z+180)**2+(y+96)**2)/820)
     camera.rotateY((-.23*supper+.14*street)*Math.min(1,camera.aspect))
     camera.rotateX(-.135*supper-.16*street)
   }
   bird.animate(airTime,pilot.speed,pilot.bank,pilot.pitch)
   // feat/courier: skim slow (brake or sink) over flat ground and the courier steps off onto it.
   if(!guide&&!auto&&!pilot.clinging&&!pilot.turnabout&&(input.brake||input.vertical<0||pilot.speed<12)&&groundBelow(world,bird.root.position,4.8)&&landHere())return
   // r5-flight: show the push-off keys while he clings; restore the flight line after.
   if(pilot.clinging!==onWall){onWall=pilot.clinging;help.textContent=onWall?wallHelp():flightHelp();help.classList.remove('hide');reveal()}
   wake(u,bird.root.position,u.clock.value) // r5-smoke
 }else camera.updateProjectionMatrix()
}
// Fixed overlooks are eye and target points in the same streets the glider visits.
const overlooks={
 5:[-22,-110,-157,-50,-117,-185],
 6:[-24,-50,-66,0,-26,-1],
 7:[83,83,-226,120,77,-270],
 8:[-94,-126,-140,-93,-147,-184],
 9:[-13,38,-311,31,107,-386]
}
let bearing=0
let floorView=3, yaw=0,pitch=0,zoom=1,drag=null
function reset(){
 if(atlas?.target())atlas.clear()
 endWalk();hideChooser()
 guide=auto=null;autoButton.setAttribute('aria-pressed','false')
 flying=paused=bird.root.visible=walker.root.visible=south.visible=false
 liftPad.hidden=true
 clearInput();glide.textContent='Glide';help.textContent=terraceHint
 camera.rotation.set(0,0,0,'YXZ');camera.zoom=1
 floorView=3;bearing=0
 pitch=-.012;yaw=innerWidth/innerHeight<.85?.215:0;zoom=1;dirty=true
}
function visit(place){
 reset()
 floorView=place
 if(overlooks[place]){
   const portrait=camera.aspect<.85
   const [x,y,z,tx,ty,tz]=place===7&&portrait?[83,83,-226,109,77,-269]:overlooks[place]
   south.visible=true
   bearing=Math.atan2(x-tx,z-tz)
   pitch=Math.atan2(ty-y,Math.hypot(x-tx,z-tz))
   yaw=0
 }else if(place!==3){
   yaw=0
   pitch=({1:-.028,2:-.925,4:-.265})[place]
 }
 camera.rotation.set(pitch,bearing+yaw,0,'YXZ')
 help.textContent=$('places').querySelector('option[value="'+place+'"]').textContent
 help.classList.remove('hide')
 reveal()
}
$('places').onchange=e=>{
 const v=e.target.value
 if(v.startsWith('w:'))beginWalk(walkArea(v.slice(2)))
 else visit(Number(v))
 e.target.value=''
 e.target.blur()
}
reset()
// District atlas: opening pauses a live glide and closing resumes it; Auto fly can take the selected course.
const pose=()=>flying?{x:bird.root.position.x,y:bird.root.position.y,z:bird.root.position.z,yaw:pilot.yaw}:
 {x:camera.position.x,y:camera.position.y,z:camera.position.z,yaw:camera.rotation.y}
let atlasResume=false,arrivedAt=0
// Where am I: the nearest named place and the band, at the top of the screen (src/wayfinding.js).
const locator=createLocator([...mergePlaces(stops),...JOBS.flatMap(j=>[j.pickup,j.drop])])
const course=$('course'),courseText=course.querySelector('span'),courseArrow=course.querySelector('i')
atlas=createAtlas({blocks:world.blocks,path:()=>coursePath.steps,root:$('atlas'),places:mergePlaces(stops),pose,
 onOpen(){atlasResume=flying&&!paused;if(atlasResume)toggleFlight();clearInput();$('map').setAttribute('aria-expanded','true')},
 onClose(){clearInput();$('map').setAttribute('aria-expanded','false');if(atlasResume&&flying&&paused)toggleFlight();atlasResume=false;reveal();lastCourse=0},
 onSelect(p){
   if(auto){auto=null;markAuto()}
   if(p)guide=null
   coursePath.set(p,flying?bird.root.position.toArray():district.launch)
   arrivedAt=0;lastCourse=0;dirty=true
   if(!p)course.hidden=true
   if(p&&!flying){help.textContent='Course set for '+short(p.name,30)+'  ·  Glide or choose Auto fly';help.classList.remove('hide')}}})
$('map').onclick=()=>atlas.toggle()
$('course-x').onclick=()=>{atlas.clear();lastCourse=0}
let lastCourse=0
function steerHint(ms){
 if(lastCourse&&ms-lastCourse<120)return
 lastCourse=ms
 const t=atlas.target()
 course.hidden=!t||atlas.isOpen()
 if(!t)return
 const me=pose()
 if(flying)coursePath.hint(me,ms)
 const next=coursePath.steps[0]
 const final=guidance(t,me)
 const g=next?guidance({...t,point:next},me):final
 if(flying&&(coursePath.arrived||(!coursePath.active&&final.arrived&&coursePath.steps.length<=1))){
  if(!arrivedAt)arrivedAt=ms
  courseArrow.style.transform='none';courseArrow.textContent='◆'
  courseText.textContent='Arrived  ·  '+short(t.name,30)+(t.note?'  ·  '+t.note:'')
  if(ms-arrivedAt>6000){atlas.clear();arrivedAt=0;course.hidden=true}
  return
 }
 arrivedAt=0
 courseArrow.textContent='↑';courseArrow.style.transform='rotate('+(-g.rel).toFixed(2)+'rad)'
 const m=g.dist>=1000?(g.dist/1000).toFixed(1)+' km':Math.round(g.dist/5)*5+' m'
 const v=g.vertical==='level'?'level':Math.round(Math.abs(g.dy))+' m '+g.vertical
 const action=coarse()?(g.dy>0?'rise ▲':'sink ▼'):(g.dy>0?'rise E':'sink Q')
 const direction=g.flat<14?'':g.turn+' · '
 const cue=g.vertical==='level'?direction+m:direction+action+' '+Math.abs(Math.round(g.dy))+' m'
 courseText.textContent=short(t.name,22)+'  ·  '+(!flying?'Glide or Auto fly':
   (next?'':'Bearing only · ')+cue+(coursePath.steps.length>1?' · next turn':''))

}
// r5-flight: hold Slow (touch) for the air brake.
{const b=$('slow');b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);slow=true};b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>{slow=false};b.oncontextmenu=e=>e.preventDefault()}
for(const [id,v] of [['rise',1],['sink',-1]]){
 const b=$(id)
 b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);lift=v}
 b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>{if(lift===v)lift=0}
 b.oncontextmenu=e=>e.preventDefault()
}
let timeout
function reveal(){
 const bar=document.querySelector('nav')
 bar.classList.remove('rest'); clearTimeout(timeout)
 timeout=setTimeout(()=>{bar.classList.add('rest');$('help').classList.add('hide')},4800)
}
reveal()
addEventListener('pointermove',reveal)
canvas.onpointerdown=e=>{
 if(revealCam.active){endReveal();return}
 reveal();canvas.setPointerCapture(e.pointerId)
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch}
}
canvas.onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId)return
 if(flying){drag.dx=e.clientX-drag.x;drag.dy=e.clientY-drag.y;return}
 if(walking){
   // Orbit the camera round the courier.
   const s=3.2/innerHeight
   look.dx+=(e.clientX-(drag.lx??drag.x))*s;look.dy+=(e.clientY-(drag.ly??drag.y))*s
   drag.lx=e.clientX;drag.ly=e.clientY;dirty=true;return
 }
 const s=1.6/innerHeight/zoom
 yaw=clamp(drag.yaw+(e.clientX-drag.x)*s,-.96,.96)
 pitch=clamp(drag.pitch+(e.clientY-drag.y)*s,-1.46,1.31)
 dirty=true
}
canvas.onlostpointercapture=()=>drag=null
canvas.onwheel=e=>{e.preventDefault();if(flying||walking)return;zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.72,3);dirty=true}
$('home').onclick=reset
// QA r3 (compat 3/5): iPhone Safari has no element fullscreen (hide the dead button); older iPad
// Safari only has the webkit-prefixed calls.
const page=document.documentElement
const full=()=>document.fullscreenElement||document.webkitFullscreenElement?(document.exitFullscreen||document.webkitExitFullscreen).call(document):(page.requestFullscreen||page.webkitRequestFullscreen)?.call(page)
$('full').onclick=full
if(!(document.fullscreenEnabled||document.webkitFullscreenEnabled))$('full').hidden=true
const play=$('play')
let original,playing=false,lastListen=-Infinity
let soundTried=false // sound setup runs on the first gesture (below), not at boot
const coarsePointer=matchMedia('(pointer:coarse)').matches
// Prepare the silent output device on the first gesture rather than at boot. Device
// negotiation on desktop can block for hundreds of milliseconds and no samples play
// until the visitor asks for music anyway; start() still creates it on demand, and
// browsers requiring a gesture get the second attempt there.
function prepareSound(){
 if(soundTried||coarsePointer)return
 soundTried=true
 try { original=createScore();original?.setBlimp?.(blimpPosition) } catch { soundTried=false /* retry on the first music request */ }
}
for(const type of ['pointerdown','keydown','touchstart'])addEventListener(type,prepareSound,{capture:true,passive:true})
const right=new T.Vector3(),engine=new T.Vector3(),overhead=new T.Vector3()
const [clubX,clubY,clubZ]=district.club,[marketX,marketY,marketZ]=district.market
const tracks=$('tracks')
const music=new Audio()
music.loop=true;music.volume=.65
const refTrack=()=>tracks?.value==='iris'?'private-audio/iris.mp3':tracks?.value==='horns'?'private-audio/horns.mp3':''
function listen(ms){
 if(!playing||!original||refTrack()||ms-lastListen<50)return
 lastListen=ms
 right.set(1,0,0).applyQuaternion(camera.quaternion)
 right.y=0;right.normalize()
 const near=trainNear(camera.position) // r7-train: the train's true position: engine, nearest body point, speed
 engine.set(trainState.x,trainState.y,trainState.z)
 const {x,y,z}=camera.position
 overhead.set(x,y+32,z)
 const roof=world.cast(camera.position,overhead,.2)
 const cover=roof?1-T.MathUtils.smoothstep(roof.t,.5,1):0
 original.listen({x,y,z,cover,rightX:right.x,rightZ:right.z,speed:flying&&!paused?pilot.speed:0,
   trainX:engine.x,trainY:engine.y,trainZ:engine.z,clubX,clubY,clubZ,marketX,marketY,marketZ,
   trainNearX:near[0],trainNearY:near[1],trainNearZ:near[2],trainAlong:trainState.s,trainV:trainState.v,trainHidden:trainState.hidden,rain:rainLevel(), // r7-train; r7-polish: rain
   rush:air.out.rush,whump:air.out.whump,wake:air.out.wake+air.out.bow, // air.js hook
   roadClock:u.clock.value}) // r7-roads: the traffic timetable runs on the scene clock
}
function pause(){
 playing=false;music.pause();original?.pause();play.textContent='Music'
}
async function start(){
 $('problem').hidden=true
 // QA r3 (compat 4/5): on iPhone, Web Audio is silenced by the ring/silent switch unless the
 // page asks for media playback (Safari 16.4+). Must run inside the tap.
 try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
 playing=true;play.textContent='Mute'
 try{
   const ref=refTrack()
   if(ref){
     original?.pause()
     const url=new URL(ref,location.href).href
     if(music.src!==url)music.src=url
     await music.play()
   }else{
     music.pause()
     if(!original){original=createScore();original?.setBlimp?.(blimpPosition)}
     lastListen=-Infinity
     await original.play()
     if(playing)listen(performance.now())
   }
 }catch(e){if(e?.name!=='AbortError'){pause();error(refTrack()?'Audio unavailable. Select Vesper · Original to hear the built-in score.':'Music unavailable. Check browser audio permissions.')}}
}
play.onclick=()=>playing?pause():start()
// r7-polish: the Rain switch (bar button and K). Off empties the air, dries the ground, fades the rain
// sound and skips the rain draws. Snow (bar button and N) is the same switch's other form: the rain
// turns to slow flakes, falls silent and settles on open ground. Rain and Snow are exclusive; pressing
// the lit one turns the weather off. The choice is remembered ('on' is rain, for older saves).
const rainButton=$('rain'),snowButton=$('snow')
function weatherSet(mode,instant=false){
 setWeather(mode,instant);dirty=true
 rainButton.setAttribute('aria-pressed',String(mode==='rain'))
 snowButton.setAttribute('aria-pressed',String(mode==='snow'))
 rainButton.title=(mode==='rain'?'Turn the rain off':'Turn the rain on')+' (K)'
 snowButton.title=(mode==='snow'?'Turn the snow off':'Make it snow')+' (N)'
}
{let saved=null;try{saved=localStorage.getItem('vesper.rain')}catch{};weatherSet(saved==='on'?'rain':saved==='snow'?'snow':'off',true)} // the owner prefers a dry city: rain starts off unless chosen
function weatherToggle(mode){
 const next=weatherMode()===mode?'off':mode;weatherSet(next)
 try{localStorage.setItem('vesper.rain',next==='rain'?'on':next)}catch{}
 help.textContent=next==='rain'?'Rain on  ·  K to stop it':next==='snow'?'Snow  ·  N to stop it':mode==='rain'?'Rain off  ·  K to bring it back':'Snow off  ·  N to bring it back'
 help.classList.remove('hide');reveal()
}
rainButton.onclick=()=>weatherToggle('rain')
snowButton.onclick=()=>weatherToggle('snow')
if(tracks)tracks.onchange=()=>{tracks.blur();pause();start()}
// QA r3 (compat 5/5): after a call, Siri or a return from the background, iOS can leave the
// audio context "interrupted"; resume() only works inside a user gesture. Every tap or key
// while the music is meant to play nudges it (a no-op when it is already running).
let nudged=0
for(const type of ['touchend','click','keydown'])addEventListener(type,()=>{
 if(!playing)return
 const ms=performance.now();if(ms-nudged<1500)return
 nudged=ms
 if(refTrack())music.play().catch(()=>{})
 else if(original)original.play().catch(()=>{})
})
document.querySelector('nav').onclick=e=>{if(e.target.closest('button'))e.target.closest('button').blur();reveal()}
canvas.onclick=()=>tracks?.blur()

addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
addEventListener('blur',()=>{clearInput();if(flying&&!paused)toggleFlight()})
addEventListener('keydown',e=>{
 if(e.metaKey||e.ctrlKey||e.altKey)return
 if(revealCam.active){e.preventDefault();endReveal();return} // any key skips the reveal
 if(huntKey(e))return // feat/eye-hunt: E, Enter or Esc put the capture caption away
 if(courier.busy){if(e.key==='Escape')courier.close();return}
 if(atlas.isOpen()){atlas.key(e);return}
 if(e.target===$('places')||e.target===$('tracks'))return
 if(!chooser.hidden){
   if(e.key==='Escape'){e.preventDefault();chooser.lastElementChild.click()}
   return
 }
 if(!e.repeat)reveal()
 // Tab opens the atlas unless the visitor is tabbing through the bar.
 if((e.key==='Tab'&&!e.target.closest?.('nav'))||(e.key.toLowerCase()==='l'&&!e.repeat)){e.preventDefault();if(!e.repeat)atlas.show();return}
 if(e.key.toLowerCase()==='x'&&atlas.target()){atlas.clear();lastCourse=0;return}
 if(e.code==='Space'){
   if(e.target instanceof HTMLButtonElement)return
   e.preventDefault()
   if(!e.repeat){if(walking)leap=true;else toggleFlight()}
   return
 }
 if(e.key==='Escape'&&(flying||walking)){reset();return}
 const key=e.key.toLowerCase()
 if(key==='f'&&!e.repeat){walkToggle();return}
 if(key==='e'&&walking&&!e.repeat&&courier.interact()){clearInput();return}
 if(key==='j'){if(!e.repeat&&courier.openDispatch())clearInput();return} // jobs anywhere: dispatch slips, cancel
 if(key==='k'){if(!e.repeat)rainButton.click();return} // r7-polish: Rain on/off
 if(key==='n'){if(!e.repeat)snowButton.click();return} // Snow on/off
 if(key==='h'){e.preventDefault();if(!e.repeat)grappleUp();return} // grapple (on foot)
 if(walking&&['a','d','w','s','shift','arrowup','arrowdown','arrowleft','arrowright'].includes(key)){
   e.preventDefault();keys.add(key);dirty=true;return
 }
 if(flying&&!e.repeat&&(key==='u'||((key==='arrowdown'||key==='s')&&performance.now()-downTap<280))){ // flight tune: U-turn
   e.preventDefault();downTap=0;turnAbout();return
 }
 if(flying&&(key==='arrowdown'||key==='s')&&!e.repeat)downTap=performance.now()
 if(flying&&['a','d','w','s','e','q','shift','b','c','/','arrowup','arrowdown','arrowleft','arrowright'].includes(key)){
   e.preventDefault();keys.add(key);return
 }
 if(e.repeat&&!e.key.startsWith('Arrow'))return
 if(/^[1-9]$/.test(e.key))visit(Number(e.key))
 if(e.key==='ArrowDown')pitch=clamp(pitch-.07/zoom,-1.46,1.31)
 if(e.key==='ArrowUp')pitch=clamp(pitch+.07/zoom,-1.46,1.31)
 if(e.key==='ArrowLeft')yaw=Math.min(.96,yaw+.07/zoom)
 if(e.key==='ArrowRight')yaw=Math.max(-.96,yaw-.07/zoom)
 if(e.key.toLowerCase()==='g')nightRide()
 if(e.key.toLowerCase()==='t'&&!e.repeat)autoRide()
 if(e.key.toLowerCase()==='r')reset()
 if(e.key.toLowerCase()==='m')play.click()
 if(e.key==='+'||e.key==='=')zoom=Math.min(3,zoom*1.15)
 if(e.key==='-')zoom=Math.max(.72,zoom/1.15)
 dirty=true
})
let last=0
reduced.addEventListener("change",()=>{dirty=true})
// Round 4: the music no longer cuts out when the window is hidden or covered on a
// computer; it plays on like a record for up to ten minutes, then fades. Phones and
// tablets still pause at once to save battery (iOS would silence it anyway).
let hiddenTimer=0,awayPaused=false
document.addEventListener("visibilitychange",()=>{
 last=performance.now();dirty=true
 quality.pause(last,1500)
 clearTimeout(hiddenTimer)
 if(document.hidden){
   if(!playing)return
   const away=()=>{awayPaused=true;music.pause();original?.pause()}
   if(matchMedia('(pointer:coarse)').matches)away()
   else hiddenTimer=setTimeout(()=>{if(document.hidden&&playing)away()},600000)
 }else if(playing&&(awayPaused||original||refTrack())){awayPaused=false;start()}
})
let typical=1000/60
function tick(ms){
 requestAnimationFrame(tick)
 if(document.hidden)return
 warmStep(ms)
 if(weatherStep())dirty=true // r7-polish: keep drawing while the rain or snow fades in or out (and settled snow melts)
 if(!dirty&&((reduced.matches&&(!flying||paused))||ms-last<15))return
 const gap=ms-last
 // A frame held up by compilation, upload or GC is a hitch, not elapsed flight time:
 // advance one typical frame so the glider, train and clock never jump ahead.
 // The typical interval adapts within a second or two on a device that is simply slow.
 const hitch=gap>Math.max(50,2.5*typical)
 typical+=(Math.min(gap,3*typical,250)-typical)*.08
 const real=clamp((hitch?typical:gap)/1000,0,.15);last=ms
 // feat/eye-hunt: the world can run slow (a capture plays out in slow motion, never a pause)
 const scale=slowmo.step(real),dt=real*scale
 if(scale<1||music.playbackRate!==1){music.preservesPitch=false;music.playbackRate=scale<.999?.55+.45*scale:1}
 if(!hitch&&!warmQueue&&gap<250&&(!reduced.matches||(flying&&!paused))&&quality.sample(ms,gap))applySize()
 if(!reduced.matches)u.clock.value+=dt
 const t=u.clock.value
 updateWind(u,t)
 // the reveal, the camera settling and the location line are the player's view, not the world: real time
 if(revealCam.active){if(!revealCam.step(real))endReveal();dirty=true}
 else if(flying)fly(dt)
 else if(walking)stroll1(dt)
 else{
   const ease=1-Math.exp(-dt*13)
   const blend=reduced.matches||!canvas.dataset.ready?1:ease
   camera.rotation.x+=(pitch-camera.rotation.x)*blend
   camera.rotation.y+=(bearing+yaw-camera.rotation.y)*blend
   camera.zoom+=(zoom-camera.zoom)*blend
   if(overlooks[floorView])camera.position.fromArray(overlooks[floorView])
   else if(floorView===1)camera.position.set(-1.35,-322.46,-33)
   else if(floorView===4)camera.position.set(0,157,15)
   else camera.position.set(0,0,-4.36*T.MathUtils.smoothstep(-camera.rotation.x,.05,.53))
   // A longer lens as the gaze tips up or down keeps verticals from splaying at the frame edge.
   camera.fov=camera.aspect<.85?72:59-6*T.MathUtils.smoothstep(Math.abs(camera.rotation.x),.3,1.1);camera.updateProjectionMatrix()
 }
 {const live=flying&&!paused&&!revealCam.active;air.update(dt,live,pilot,bird.root,{rain:rainLevel(),calm:reduced.matches});if(live&&!reduced.matches)air.view(camera)} // air.js hook
 if(soft){
   soft.t+=real/.9
   const e=T.MathUtils.smootherstep(Math.min(1,soft.t),0,1),at=subject()
   if(at&&!soft.p)soft.p=soft.from.clone().sub(at)
   const start=at&&soft.p?at.add(soft.p):soft.from.clone()
   if(soft.v)start.lerpVectors(softV0.copy(soft.from).addScaledVector(soft.v,Math.min(1,soft.t)*.9),start,e)
   camera.position.lerpVectors(start,camera.position,e)
   camera.fov+=(soft.fov-camera.fov)*(1-e);camera.updateProjectionMatrix()
   // slerp toward a copy: slerpQuaternions(a,b) writes a into this first, and this is b here
   camera.quaternion.slerpQuaternions(soft.q,softQ.copy(camera.quaternion),e)
   if(soft.t>=1)soft=null;dirty=true
 }
 if(real>0)camVel.subVectors(camera.position,camLast).divideScalar(real);camLast.copy(camera.position) // for soften(true)
 heavens.position.copy(camera.position)
 poseTrain(u,t) // r7-train: the express runs the District Loop on its timetable (src/railway-train.js)
 listen(ms)
 steerHint(ms)
 {const p=walking?foot.feet:flying?bird.root.position:camera.position;camera.getWorldDirection(camDir)
  courier.update(dt,{x:p.x,y:p.y,z:p.z,yaw:Math.atan2(-camDir.x,-camDir.z),onFoot:walking&&foot.state==='ground',paused:paused||revealCam.active||(!flying&&!walking)},u.clock.value)
  locator.update(real,p,(flying||walking)&&!revealCam.active&&!courier.busy)
  if((walking||flying)&&!paused&&snap.update(dt,p,walking))dirty=true}
 u.sightline.value=T.MathUtils.smoothstep(-camera.rotation.x,1.05,1.41)*T.MathUtils.smoothstep(camera.zoom,1,2.35)
 if(!flying&&(floorView===2||floorView===3))reflect(camera)
 if(dirty)film.temporal.touch()
 film.render(scene,camera)
 // The rest of the skyline and the atmospheric passes were just drawn. Only
 // the hidden flight groups need an offscreen pass before their first appearance.
 if(!canvas.dataset.ready)warmQueue=[bird.root,walker.root,south]
 canvas.dataset.ready='yes';dirty=film.temporal.settling>0 // a still picture is drawn until the jitter settles
 if(canvas.dataset.warm&&mirrors.step(ms))dirty=true // reflection.js: and until the city has been captured
}
mirrors=createReflection({renderer,draw:film.depth,still,world,sky:heavens,south,spot:busSpotUniforms.busSpotC,samples:()=>film.frame.samples,focus:()=>camera.position,ready:()=>!!window.vesperLight?.done})
requestAnimationFrame(tick)
// Dev hook for tools (test/sweep.mjs): only with ?dev in the address.
if(/[?&]dev\b/.test(location.search))globalThis.__vesper={T,scene,camera,renderer,world,south,heavens,bird,walker,foot,bump,snap,u,courier,reveal:revealCam}
// r6-light: once the first frame is up, re-bake the lamp light with shadow rays in a worker,
// nearest the player first, fading each finished brick in (src/light-bake.js).
requestAnimationFrame(()=>setTimeout(()=>startLightBake(u,renderer,light.lamps,light.occluders(),{focus:()=>camera.position,onChange:()=>{dirty=true}}),0))
// r8: then drop the sealed boxes and part coplanar faces (src/hidden.js, src/zfight.js); nothing visible moves.
requestAnimationFrame(()=>setTimeout(()=>{window.vesperRefine=refine?.();dirty=true},60))
