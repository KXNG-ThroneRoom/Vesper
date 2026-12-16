// Adaptive render resolution (technical director, 2026-12-15; phone pass by platform QA, same day).
// One ladder of quality levels. Level 0 is the crisp ceiling; each step down shrinks the
// drawing buffer linearly. The browser stretches the canvas with bilinear filtering, so a
// lower level reads as slightly softer paint, never as blocky pixels: the floor keeps at
// least ~0.75 buffer pixels per CSS pixel. 2x MSAA is only spent at level 0 on low-density
// screens (CSS pixel density under 1.4); retina screens get their edge quality from pixels.
//
// Decisions are made on windows of rendered-frame intervals, never on single frames:
//  - a window closes after 36 frames or ~0.9 s of frames (at least 12), so a 15 fps phone
//    decides in about a second instead of two and a half,
//  - compile/upload hitches (far above the running typical interval) are excluded by main.js,
//  - a grace period follows start-up, warm-up, resize, visibility and every level change,
//  - slow windows step down at once (two steps when very slow): fast downscale,
//  - if a step down brings no gain, the bottom level is tried once before giving up: with
//    vsync, one step often cannot cross a 60/30 fps boundary (16.7 -> 33.3 ms) even on a
//    GPU-bound phone. If even the bottom brings nothing, the frame is CPU- or refresh-bound
//    (throttled CPU, iPhone Low Power Mode at 30 Hz): detail is restored and the observed
//    cadence becomes the new baseline, so it is never thrown away,
//  - recovery needs several consecutive good windows; a recovery that fails within five
//    seconds blocks the next attempt for 8 s, then 16, 32, 64 and 120 s (a failed probe on
//    a vsync phone costs a second of 30 fps, so it must stay rare: no flip-flopping).
const LEVELS=[1,.86,.74,.63,.54]
const BOTTOM=LEVELS.length-1
const WINDOW=36,MIN_FRAMES=12,SPAN=900

export function createQuality({coarse=false}={}){
 // Pixel ceiling: desktop/laptop ~3.2 MP (e.g. 1440x900 at density ~1.5), touch ~1.6 MP.
 const budget=coarse?1.6e6:3.2e6,maxDensity=coarse?2.5:2
 let level=0,win=[],span=0,good=0,lastUp=-1e9,skipUntil=0,baseline=0,trial=null,blockedUntil=0,wait=8000,recent=[]
 function size(w,h,dpr){
  const top=Math.min(dpr,maxDensity,Math.sqrt(budget/(w*h)))
  const density=Math.max(top*LEVELS[level],Math.min(top,.75))
  return {width:Math.max(1,Math.round(w*density)),height:Math.max(1,Math.round(h*density)),
   samples:level===0&&!coarse&&top<1.4?2:0,density,level}
 }
 function pause(now,ms){skipUntil=Math.max(skipUntil,now+ms);win=[];span=0;good=0}
 function set(now,to){level=to;good=0;recent=[];pause(now,600);return true}
 // Feed one rendered-frame interval. Returns true when the level changed.
 function sample(now,gap){
  if(now<skipUntil)return false
  win.push(gap);span+=gap
  if(win.length<WINDOW&&!(span>=SPAN&&win.length>=MIN_FRAMES))return false
  win.sort((a,b)=>a-b)
  // Trimmed mean: drop the worst frames of the window (stray GC or input spikes).
  const n=win.length-(win.length>=24?2:1)
  let sum=0;for(let i=0;i<n;i++)sum+=win[i]
  const avg=sum/n;win=[];span=0
  recent.push(avg);if(recent.length>4)recent.shift()
  const slow=Math.max(21,baseline*1.15),fast=Math.max(18.4,baseline*1.02)
  const step=()=>Math.min(BOTTOM,level+(avg>Math.max(34,slow*1.6)?2:1))
  if(trial){
   const t=trial;t.worst=Math.max(t.worst,avg)
   if(t.check!==undefined){
    // Back at the starting level for one window after a slide that ended at the bottom still slow.
    trial=null
    if(avg>t.check*1.15){blockedUntil=Math.max(blockedUntil,now+wait);return set(now,BOTTOM)}
    // The bottom was no faster after all (CPU-bound, noisy): keep detail, remember the cadence.
    baseline=Math.max(baseline,Math.max(avg,t.check)*1.08);good=0;return false
   }
   if(avg>t.avg*.85){
    // No real gain yet. One step may not cross a vsync boundary: try the bottom once.
    if(level<BOTTOM)return set(now,BOTTOM)
    // Even the smallest buffer bought nothing: not GPU-bound here. Restore detail, remember the cadence.
    trial=null;baseline=Math.max(baseline,t.worst*1.08);return set(now,t.from)
   }
   // A real gain. Still slow: keep going down, still judged against where the slide began.
   if(avg>slow){
    if(level<BOTTOM)return set(now,step())
    // At the bottom and still slow: one gain judged on a single noisy window is not proof,
    // so look once more at the starting level before settling here.
    t.check=avg;return set(now,t.from)
   }
   trial=null
  }
  if(avg>slow&&level<BOTTOM){
   if(now-lastUp<5000){blockedUntil=now+wait;wait=Math.min(wait*2,120000)}
   // Judge the gain against the best recent slow window at this level, so window-to-window
   // noise on a CPU-bound device is not mistaken for a win (fast windows from before a
   // thermal slowdown do not count).
   const slowOnes=recent.filter(a=>a>slow)
   trial={from:level,avg:Math.min(...slowOnes),worst:Math.max(...slowOnes)}
   return set(now,step())
  }
  if(avg<fast&&level>0){
   if(++good>=3&&now>=blockedUntil){lastUp=now;return set(now,level-1)}
  }else good=0
  return false
 }
 return {size,sample,pause,get level(){return level}}
}
