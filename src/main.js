import {createCourse} from './course.js'
import {architecture} from './architecture.js'
import {district,rail} from './district.js'
import {nightFlight} from './night-flight.js'
import {createPilot,CLING} from './pilot.js' // r5-flight
import {autoFly} from './auto-fly.js'
import {createGlider} from './glider.js'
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
import {createWalk,AREAS,area as walkArea,nearby,clearForGlider} from './walk.js'
import {initAssets} from './assets.js'
import {wake} from './smoke.js' // r5-smoke: the glider's wake in the smoke
import {busLink} from './bus.js' // r6-eye
import {eyeWatch,eyeGentle} from './eye.js' // r6-eye; r7-polish: eyeGentle
import {startLightBake} from './light-bake.js' // r6-light: progressive occluded lamp light
import {articulate,poseTrain,trainState,trainNear} from './railway.js' // r7-train: the express on the District Loop

const $=id=>document.getElementById(id),canvas=$('view')
function error(text){$('problem').hidden=false;$('problem').textContent=text}
const {speed:expressSpeed,run:routeLength}=rail
const u={beat:()=>{try{return original?.beat?.()??null}catch{return null}},railFromWorld:{value:new T.Matrix4()},pigment:{value:startPigment()},hotelOrigin:{value:new T.Vector3(...district.hotel)},shadowMatrix:{value:new T.Matrix4()},shadowMapStatic:{value:null},texel:{value:0},
 moon:{value:new T.Vector3(-.75,1,.42).normalize()},sightline:{value:0},nose:{value:39},clock:{value:0},wind:{value:new T.Vector3(.92,-.38,.6)},paper:{value:brush()}}
let renderer
try{renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance'})}
catch(e){error('This view needs WebGL 2. Try opening Vesper.html in Chrome or Safari with hardware acceleration enabled.');throw e}
initAssets(renderer)
loadPigment(u.pigment) // Lane 2: over HTTP, swap the 1×1 stand-in for the pre-baked KTX2 sheet
const scene=new T.Scene(),camera=new T.PerspectiveCamera(59,1,.24,4600)
camera.rotation.order='YXZ'
const film=lens(renderer)
// QA r3 (compat 2/5): iOS drops the WebGL context of a backgrounded tab under memory pressure.
// Allow restoration (three.js rebuilds its state and re-uploads textures from their data);
// the baked moon shadow lives only on the GPU, so bake it again.
canvas.addEventListener('webglcontextlost',e=>e.preventDefault())
canvas.addEventListener('webglcontextrestored',()=>{try{bakeMoon(scene,renderer,u)}catch{}dirty=true})
const heavens=sky(u);scene.add(heavens)
const {world,south,track,light}=architecture(scene,u,()=>bakeMoon(scene,renderer,u)) // r6-light: light = lamps + solids for the bake
u.railFromWorld.value.copy(track.matrixWorld).invert()
const bird=createGlider(u) // r6-glider: lamp light volumes, clock and wind for the glider
bird.root.visible=false
scene.add(bird.root)
const express=assemble(train,u,"ENGINE");scene.add(express);articulate(express,u) // r7-train: the cars bend round the loop; their matrices are uniforms
{const before=scene.onBeforeRender;scene.onBeforeRender=function(...a){poseTrain(u,u.clock.value);before?.apply(this,a)}} // r7-train: every render (live or posed) places the train from the clock
steam(express,u,expressSpeed)
weather(scene,u,renderer,[express,bird.root],[south]) // r6-rain: bakes the rain map; the train and glider move, so they are left out; the south city is shown for the bake
const reflect=paving(scene,renderer,u)
busLink(scene);eyeWatch(bird.root,()=>flying) // r6-eye: every bus() material reads the searchlight; the eye keeps its beam off the glider
eyeGentle(bird.root) // r7-polish: the searchlight is only a soft wash on the glider
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let dirty=true
// Drawing-buffer size and MSAA come from the adaptive quality ladder (src/quality.js).
const quality=createQuality({coarse:matchMedia('(pointer:coarse)').matches})
function applySize(){
 const w=innerWidth,h=innerHeight,s=quality.size(w,h,devicePixelRatio||1)
 renderer.setSize(s.width,s.height,false)
 film.resize(canvas.width,canvas.height,s.samples)
 camera.aspect=w/h;dirty=true
 canvas.dataset.quality=s.level+' '+s.density.toFixed(2)+(s.samples?' msaa':'')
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
const warmTarget=new T.WebGLRenderTarget(8,8,{samples:film.frame.samples})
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
 'A / D turn  ·  S dive, W pull out  ·  E rise  ·  Q sink  ·  Shift boost  ·  C brake  ·  Space pause  ·  F walk  ·  L map' // r5-flight
// r5-flight: on a wall, the next direction pushes off.
const wallHelp=()=>coarse()?'On the wall  ·  Drag left or right to push off along it  ·  Down to kick back  ·  Up to spring away':
 'On the wall  ·  A / D push off left or right  ·  S kick back  ·  W spring up  ·  E / Q climb  ·  Shift for more'
let onWall=false // r5-flight
// Walking (src/walk.js): first-person on authored ground. walking=true replaces both the
// terrace view and flight; the pilot is left untouched until takeoff.
const walker=createWalk(world),walkButton=$('walk'),stroll=$('stroll'),chooser=$('walkto'),veil=$('veil')
let walking=false,padF=0,padT=0,chooserResume=false,soft=null,lastBlock=0
const look={dx:0,dy:0}
const walkHelp=a=>coarse()?a.short+'  ·  Drag to look  ·  Hold the arrows to walk  ·  Glide to take off':
 a.short+'  ·  W A S D walk  ·  Shift a little faster  ·  Drag or arrows to look  ·  Space glide  ·  F stop walking'
// Blend the camera from wherever it is now into the next pose over ~0.9 s (short moves only).
function soften(){soft=reduced.matches?null:{p:camera.position.clone(),q:camera.quaternion.clone(),t:0}}
// Longer moves fade through the night instead of sweeping the camera through walls.
function veiled(go){
 if(reduced.matches){go();return}
 veil.classList.add('on')
 setTimeout(()=>{go();dirty=true;setTimeout(()=>veil.classList.remove('on'),80)},400)
}
function beginWalk(spot,pose={}){
 hideChooser()
 const far=camera.position.distanceTo(new T.Vector3(...spot.start))>45
 const go=()=>{
   if(auto){coursePath.stop();auto=null}
   guide=null
   flying=paused=false;bird.root.visible=false;south.visible=true;liftPad.hidden=true
   clearInput();camera.zoom=1;zoom=1;bearing=yaw=0
   walker.enter(spot,pose);walking=true;floorView=spot.place??0
   walkButton.setAttribute('aria-pressed','true');glide.textContent='Glide';markAuto()
   stroll.hidden=!coarse()
   help.textContent=walkHelp(spot);help.classList.remove('hide');reveal()
   last=performance.now();dirty=true
 }
 if(far)veiled(go);else{soften();go()}
}
function endWalk(){
 if(!walking)return
 walking=false;walker.leave();stroll.hidden=true;walkButton.setAttribute('aria-pressed','false');clearInput()
 delete canvas.dataset.walk
}
function leaveWalk(){
 const spot=walker.area
 // The Crescent has no standing view of its own: fade back to the Terrace.
 if(!spot.place){veiled(reset);return}
 soften();endWalk()
 if(spot.place===3)reset();else visit(spot.place)
}
// Walk button / F. On foot: stop walking. In the air: set down at a supported street close by,
// or pause and offer the choice. Standing at a view: walk there if it is walkable.
function walkToggle(){
 if(walking){leaveWalk();return}
 if(atlas.isOpen())return
 const p=flying?bird.root.position:camera.position
 const spot=flying?nearby(p,170):floorView===1?walkArea('quarter'):floorView===3?walkArea('terrace'):nearby(p,60)
 if(spot){
   if(flying){help.textContent='Setting down  ·  '+spot.name;help.classList.remove('hide')}
   beginWalk(spot,flying?{yaw:pilot.yaw}:spot.place===3?{yaw:camera.rotation.y,pitch:clamp(camera.rotation.x,-.4,.4)}:{})
   return
 }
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
function stroll1(dt){
 const held=k=>Number(keys.has(k))
 walker.update(dt,{forward:held('w')-held('s')+padF,side:held('d')-held('a'),run:keys.has('shift'),
   turn:held('arrowleft')-held('arrowright')+padT,tilt:held('arrowup')-held('arrowdown'),look})
 look.dx=look.dy=0
 walker.pose(camera)
 camera.fov=camera.aspect<.85?70:60;camera.zoom=1;camera.updateProjectionMatrix()
 const ms=performance.now()
 if(walker.blocked&&ms-lastBlock>4000){
   lastBlock=ms;help.textContent=walker.area.short+'  ·  The walkable street ends here';help.classList.remove('hide');reveal()
 }
 const f=walker.feet
 canvas.dataset.walk=walker.area.id+' '+[f.x,f.y,f.z].map(v=>v.toFixed(2)).join(',')+' '+walker.yaw.toFixed(2)+' '+walker.pitch.toFixed(2)
 if(walker.moving||keys.size||padF||padT)dirty=true
}
// Space or Glide on foot: rise to a checked takeoff point and hand over to the pilot there.
// pilot.launchFrom comes with the flight team's pilot; without it, the usual Terrace launch.
let walkNote=''
function takeoffFromWalk(){
 const spot=walker.area
 const t=spot.terrace?null:walker.takeoff((p,y)=>clearForGlider(world,p,y))
 soften();endWalk()
 let ok=false
 if(t&&typeof pilot.launchFrom==='function'){try{ok=!!pilot.launchFrom(t.at,t.yaw,0)}catch{ok=false}}
 walkNote=ok||spot.terrace?'':'No street takeoff in this build  ·  gliding from the Terrace  ·  '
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
 const fresh=!flying&&(!walking||walker.area?.terrace)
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
   south.visible=bird.root.visible=true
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
 const x=drag?clamp((drag.dx||0)/Math.min(130,innerWidth*.22),-1,1):0
 const y=drag?clamp(-(drag.dy||0)/Math.min(110,innerHeight*.2),-1,1):0
 const held=(a,b)=>Number(keys.has(a)||keys.has(b))
 if(!paused){
   airTime+=dt
   const input={
    turn:x+held('d','arrowright')-held('a','arrowleft'),
    climb:y+held('w','arrowup')-held('s','arrowdown'),
    boost:keys.has('shift'),brake:keys.has('b')||keys.has('c')||slow, // r5-flight: C (and B) air brake, touch Slow
    // Signed vertical: +1 rise (E or ▲ held), -1 sink (Q or ▼ held). Pilot owns the response.
    vertical:clamp(held('e','e')-held('q','q')+lift,-1,1)
   }
   const steering=Math.abs(input.turn)+Math.abs(input.climb)+Math.abs(input.vertical)>.025||input.brake||input.boost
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
 flying=paused=bird.root.visible=south.visible=false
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
 reveal();canvas.setPointerCapture(e.pointerId)
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch}
}
canvas.onpointermove=e=>{
 if(!drag||drag.id!==e.pointerId)return
 if(flying){drag.dx=e.clientX-drag.x;drag.dy=e.clientY-drag.y;return}
 if(walking){
   // Grab the view and pull it, like the terrace look: drag down to look up the canyon.
   const s=1.9/innerHeight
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
   if(!e.repeat)toggleFlight()
   return
 }
 if(e.key==='Escape'&&(flying||walking)){reset();return}
 const key=e.key.toLowerCase()
 if(key==='f'&&!e.repeat){walkToggle();return}
 if(key==='k'){if(!e.repeat)rainButton.click();return} // r7-polish: Rain on/off
 if(key==='n'){if(!e.repeat)snowButton.click();return} // Snow on/off
 if(walking&&['a','d','w','s','shift','arrowup','arrowdown','arrowleft','arrowright'].includes(key)){
   e.preventDefault();keys.add(key);dirty=true;return
 }
 if(flying&&['a','d','w','s','e','q','shift','b','c','arrowup','arrowdown','arrowleft','arrowright'].includes(key)){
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
 const dt=clamp((hitch?typical:gap)/1000,0,.15);last=ms
 if(!hitch&&!warmQueue&&gap<250&&(!reduced.matches||(flying&&!paused))&&quality.sample(ms,gap))applySize()
 if(!reduced.matches)u.clock.value+=dt
 const t=u.clock.value
 updateWind(u,t)
 if(flying)fly(dt)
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
 if(soft){
   soft.t+=dt/.9
   const e=T.MathUtils.smootherstep(Math.min(1,soft.t),0,1)
   camera.position.lerpVectors(soft.p,camera.position,e)
   camera.quaternion.slerpQuaternions(soft.q,camera.quaternion,e)
   if(soft.t>=1)soft=null;dirty=true
 }
 heavens.position.copy(camera.position)
 poseTrain(u,t) // r7-train: the express runs the District Loop on its timetable (src/railway-train.js)
 listen(ms)
 steerHint(ms)
 u.sightline.value=T.MathUtils.smoothstep(-camera.rotation.x,1.05,1.41)*T.MathUtils.smoothstep(camera.zoom,1,2.35)
 if(!flying&&(floorView===2||floorView===3))reflect(camera)
 film.render(scene,camera)
 // The rest of the skyline and the atmospheric passes were just drawn. Only
 // the hidden flight groups need an offscreen pass before their first appearance.
 if(!canvas.dataset.ready)warmQueue=[bird.root,south]
 canvas.dataset.ready='yes';dirty=false
}
requestAnimationFrame(tick)
// r6-light: once the first frame is up, re-bake the lamp light with shadow rays in a worker,
// nearest the player first, fading each finished brick in (src/light-bake.js).
requestAnimationFrame(()=>setTimeout(()=>startLightBake(u,renderer,light.lamps,light.occluders(),{focus:()=>camera.position,onChange:()=>{dirty=true}}),0))
