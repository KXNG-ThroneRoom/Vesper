// Adaptive render resolution (technical director, 2026-12-15).
// One ladder of quality levels. Level 0 is the crisp ceiling; each step down shrinks the
// drawing buffer linearly. The browser stretches the canvas with bilinear filtering, so a
// lower level reads as slightly softer paint, never as blocky pixels: the floor keeps at
// least ~0.75 buffer pixels per CSS pixel. 2x MSAA is only spent at level 0 on low-density
// screens (CSS pixel density under 1.4); retina screens get their edge quality from pixels.
//
// Decisions are made on windows of rendered-frame intervals, never on single frames:
//  - compile/upload hitches (far above the running typical interval) are excluded,
//  - a grace period follows start-up, warm-up, resize, visibility and every level change,
//  - slow windows step down at once (two steps when very slow): fast downscale,
//  - recovery needs several consecutive good windows, and a recovery that fails within
//    five seconds doubles the wait before the next attempt (hysteresis, no flip-flopping),
//  - if a step down brings no gain (refresh-capped display, CPU-bound frame) it is undone
//    and the observed cadence becomes the new baseline, so detail is not thrown away.
const LEVELS=[1,.86,.74,.63,.54]
const WINDOW=36

export function createQuality({coarse=false}={}){
 // Pixel ceiling: desktop/laptop ~3.2 MP (e.g. 1440x900 at density ~1.5), touch ~1.6 MP.
 const budget=coarse?1.6e6:3.2e6,maxDensity=coarse?2.5:2
 let level=0,win=[],good=0,hold=3,lastUp=-1e9,skipUntil=0,baseline=0,trial=null
 function size(w,h,dpr){
  const top=Math.min(dpr,maxDensity,Math.sqrt(budget/(w*h)))
  const density=Math.max(top*LEVELS[level],Math.min(top,.75))
  return {width:Math.max(1,Math.round(w*density)),height:Math.max(1,Math.round(h*density)),
   samples:level===0&&!coarse&&top<1.4?2:0,density,level}
 }
 function pause(now,ms){skipUntil=Math.max(skipUntil,now+ms);win=[];good=0}
 // Feed one rendered-frame interval. Returns true when the level changed.
 function sample(now,gap){
  if(now<skipUntil)return false
  win.push(gap)
  if(win.length<WINDOW)return false
  win.sort((a,b)=>a-b)
  // Trimmed mean: drop the two worst frames of the window (stray GC or input spikes).
  let sum=0;for(let i=0;i<WINDOW-2;i++)sum+=win[i]
  const avg=sum/(WINDOW-2);win=[]
  if(trial){
   const t=trial;trial=null
   if(avg>t.avg*.93){
    // Smaller buffer bought nothing: not GPU-bound here. Restore detail, remember the cadence.
    level=t.from;baseline=Math.max(baseline,avg*1.08);pause(now,600);return true
   }
  }
  const slow=Math.max(21,baseline*1.15),fast=Math.max(18.4,baseline*1.02)
  if(avg>slow&&level<LEVELS.length-1){
   if(now-lastUp<5000)hold=Math.min(hold*2,24)
   const from=level
   level=Math.min(LEVELS.length-1,level+(avg>Math.max(34,slow*1.6)?2:1))
   trial={from,avg};good=0;pause(now,600);return true
  }
  if(avg<fast&&level>0){
   if(++good>=hold){level--;good=0;lastUp=now;pause(now,600);return true}
  }else good=0
  return false
 }
 return {size,sample,pause,get level(){return level}}
}
