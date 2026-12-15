import {architecture} from './architecture.js'
import {district,rail} from './district.js'
import {nightFlight} from './night-flight.js'
import {createPilot} from './pilot.js'
import {createGlider} from './glider.js'
import {steam} from './steam.js'
import {bakeMoon} from './lighting.js'
import {weather} from './weather.js'
import * as T from 'three'
import {assemble} from './batch.js'
import {sky,brush} from './paint.js'
import {makePigment} from './pigment.js'
import {lens} from './lens.js'
import {train} from './viaduct.js'
import {paving} from './terrace.js'
import {createScore} from './score.js'

const $=id=>document.getElementById(id),canvas=$('view')
function error(text){$('problem').hidden=false;$('problem').textContent=text}
const {speed:expressSpeed,run:routeLength}=rail
const u={railFromWorld:{value:new T.Matrix4()},pigment:{value:makePigment()},hotelOrigin:{value:new T.Vector3(...district.hotel)},shadowMatrix:{value:new T.Matrix4()},shadowMapStatic:{value:null},texel:{value:0},
 moon:{value:new T.Vector3(-.75,1,.42).normalize()},sightline:{value:0},nose:{value:39},clock:{value:0},paper:{value:brush()}}
let renderer
try{renderer=new T.WebGLRenderer({canvas,powerPreference:'high-performance'})}
catch(e){error('This view needs WebGL 2. Try opening Vesper.html in Chrome or Safari with hardware acceleration enabled.');throw e}
const scene=new T.Scene(),camera=new T.PerspectiveCamera(59,1,.24,4600)
camera.rotation.order='YXZ'
const film=lens(renderer)
const heavens=sky(u);scene.add(heavens)
const {world,south,track}=architecture(scene,u,()=>bakeMoon(scene,renderer,u))
u.railFromWorld.value.copy(track.matrixWorld).invert()
const bird=createGlider()
bird.root.visible=false
scene.add(bird.root)
const express=assemble(train,u,"ENGINE");track.add(express)
steam(express,u,expressSpeed)
weather(scene,u)
const reflect=paving(scene,renderer,u)
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
let dirty=true
function resize(){
 const w=innerWidth,h=innerHeight
 const scale=Math.min(devicePixelRatio,Math.sqrt(3800000/(w*h)))
 renderer.setSize(Math.round(w*scale),Math.round(h*scale),false)
 film.resize(canvas.width,canvas.height)
 camera.aspect=w/h;dirty=true
}
resize();addEventListener('resize',resize)
const clamp=T.MathUtils.clamp
const help=$('help'), glide=$('glide'),keys=new Set()
if(matchMedia('(pointer:coarse)').matches)help.textContent='Glide to steer  ·  Night flight for a tour with music'
const terraceHint=help.textContent
const pilot=createPilot(camera,bird.root,world)
let guide=null
let flying=false,paused=false,airTime=0
function clearInput(){keys.clear();drag=null}
function toggleFlight(){
 if(!flying){
   flying=true;paused=false;airTime=0
   south.visible=bird.root.visible=true
   pilot.launch()
 }else paused=!paused
 clearInput()
 help.textContent=paused?'Space to resume  ·  R to return':matchMedia('(pointer:coarse)').matches?
  'Drag to steer and climb  ·  Tap Pause to hover':
  'A / D turn  ·  W climb  ·  S dive  ·  Shift boost  ·  B brake  ·  Space pause  ·  R return'
 glide.textContent=paused?'Resume':'Pause'
 if(guide&&!paused)help.textContent='Night flight  ·  Steer to take over  ·  Pause to linger'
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
    boost:keys.has('shift'),brake:keys.has('b')
   }
   if(guide&&(Math.abs(input.turn)+Math.abs(input.climb)>.025||input.brake||input.boost))guide=null
   if(guide&&!pilot.follow(dt,guide(dt)))guide=null
   if(!guide)pilot.update(dt,input)
   else{
     // Glance into the lit rooms of the Oriole and down to the old stalls.
     const {x,y,z}=bird.root.position
     const supper=Math.exp(-((x-171)**2+(z+327)**2+(y-105)**2)/1100)
     const street=Math.exp(-((x+83)**2+(z+180)**2+(y+96)**2)/820)
     camera.rotateY((-.23*supper+.14*street)*Math.min(1,camera.aspect))
     camera.rotateX(-.135*supper-.16*street)
   }
   bird.animate(airTime,pilot.speed,pilot.bank,pilot.pitch)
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
 guide=null
 flying=paused=bird.root.visible=south.visible=false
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
 visit(Number(e.target.value))
 e.target.value=''
 e.target.blur()
}
reset()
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
 const s=1.6/innerHeight/zoom
 yaw=clamp(drag.yaw+(e.clientX-drag.x)*s,-.96,.96)
 pitch=clamp(drag.pitch+(e.clientY-drag.y)*s,-1.46,1.31)
 dirty=true
}
canvas.onlostpointercapture=()=>drag=null
canvas.onwheel=e=>{e.preventDefault();if(flying)return;zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.72,3);dirty=true}
$('home').onclick=reset
const full=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.()
$('full').onclick=full
const play=$('play')
let original,playing=false,lastListen=-Infinity
const right=new T.Vector3(),engine=new T.Vector3(),overhead=new T.Vector3()
const [clubX,clubY,clubZ]=district.club,[marketX,marketY,marketZ]=district.market
function listen(ms){
 if(!playing||!original||ms-lastListen<50)return
 lastListen=ms
 right.set(1,0,0).applyQuaternion(camera.quaternion)
 right.y=0;right.normalize()
 engine.copy(express.position).applyMatrix4(track.matrixWorld)
 const {x,y,z}=camera.position
 overhead.set(x,y+32,z)
 const roof=world.cast(camera.position,overhead,.2)
 const cover=roof?1-T.MathUtils.smoothstep(roof.t,.5,1):0
 original.listen({x,y,z,cover,rightX:right.x,rightZ:right.z,speed:flying&&!paused?pilot.speed:0,
   trainX:engine.x,trainY:engine.y,trainZ:engine.z,clubX,clubY,clubZ,marketX,marketY,marketZ})
}
function pause(){
 playing=false;original?.pause();play.textContent='Music'
}
async function start(){
 $('problem').hidden=true
 playing=true;play.textContent='Mute'
 try{
   original??=createScore()
   lastListen=-Infinity
   await original.play()
   if(playing)listen(performance.now())
 }catch{pause();error('Music unavailable. Check browser audio permissions.')}
}
play.onclick=()=>playing?pause():start()
document.querySelector('nav').onclick=e=>{if(e.target.closest('button'))e.target.closest('button').blur();reveal()}

addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
addEventListener('blur',()=>{clearInput();if(flying&&!paused)toggleFlight()})
addEventListener('keydown',e=>{
 if(e.target===$('places')||e.metaKey||e.ctrlKey||e.altKey)return
 if(!e.repeat)reveal()
 if(e.code==='Space'){
   if(e.target instanceof HTMLButtonElement)return
   e.preventDefault()
   if(!e.repeat)toggleFlight()
   return
 }
 if(e.key==='Escape'&&flying){reset();return}
 const key=e.key.toLowerCase()
 if(flying&&['a','d','w','s','shift','b','arrowup','arrowdown','arrowleft','arrowright'].includes(key)){
   e.preventDefault();keys.add(key);return
 }
 if(e.repeat&&!e.key.startsWith('Arrow'))return
 if(/^[1-9]$/.test(e.key))visit(Number(e.key))
 if(e.key==='ArrowDown')pitch=clamp(pitch-.07/zoom,-1.46,1.31)
 if(e.key==='ArrowUp')pitch=clamp(pitch+.07/zoom,-1.46,1.31)
 if(e.key==='ArrowLeft')yaw=Math.min(.96,yaw+.07/zoom)
 if(e.key==='ArrowRight')yaw=Math.max(-.96,yaw-.07/zoom)
 if(e.key.toLowerCase()==='g')nightRide()
 if(e.key.toLowerCase()==='r')reset()
 if(e.key.toLowerCase()==='f')full()
 if(e.key.toLowerCase()==='m')play.click()
 if(e.key==='+'||e.key==='=')zoom=Math.min(3,zoom*1.15)
 if(e.key==='-')zoom=Math.max(.72,zoom/1.15)
 dirty=true
})
let last=0
reduced.addEventListener("change",()=>{dirty=true})
document.addEventListener("visibilitychange",()=>{
 last=performance.now();dirty=true
 if(playing){
   if(document.hidden)original.pause()
   else start()
 }
})
function tick(ms){
 requestAnimationFrame(tick)
 if(document.hidden||(!dirty&&((reduced.matches&&(!flying||paused))||ms-last<15)))return
 const dt=clamp((ms-last)/1000,0,.15);last=ms
 if(!reduced.matches)u.clock.value+=dt
 const t=u.clock.value
 if(flying)fly(dt)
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
 heavens.position.copy(camera.position)
 express.position.x=u.nose.value=((t*expressSpeed+299)%routeLength)-260
 listen(ms)
 u.sightline.value=T.MathUtils.smoothstep(-camera.rotation.x,1.05,1.41)*T.MathUtils.smoothstep(camera.zoom,1,2.35)
 if(!flying&&(floorView===2||floorView===3))reflect(camera)
 film.render(scene,camera)
 canvas.dataset.ready='yes';dirty=false
}
requestAnimationFrame(tick)
